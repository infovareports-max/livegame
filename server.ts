import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import crypto from 'crypto';
import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { WebSocket, WebSocketServer } from 'ws';
import { GameEngine } from './server/gameEngine';
import type {
  AdminEmpireMutation,
  ClientWsMessage,
  RealmSnapshot,
  ServerWsMessage,
} from './src/shared/gameTypes';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface ClientConnection {
  ws: WebSocket;
  roomId: string | null;
  sessionToken: string | null;
  empireId: string | null;
  msgCountWindow: number;
  windowStart: number;
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '64kb' }));

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });
  const connections = new Set<ClientConnection>();

  // Server-side Admin Credential & Session State (never stored client-side)
  let claimedAdminCredential: { salt: string; hashHex: string } | null = null;
  const adminSessions = new Map<string, number>(); // token -> expiresAt
  const adminClaimTokens = new Map<string, number>(); // single-use claim token -> expiresAt

  function isEnvPasswordConfigured(): boolean {
    return Boolean(process.env.ADMIN_PASSWORD && process.env.ADMIN_PASSWORD.trim().length > 0);
  }

  function verifyAdminPassword(candidate: string): boolean {
    const envPass = process.env.ADMIN_PASSWORD?.trim();
    if (envPass && envPass.length > 0) {
      const a = crypto.createHash('sha256').update(candidate).digest();
      const b = crypto.createHash('sha256').update(envPass).digest();
      return crypto.timingSafeEqual(a, b);
    }
    if (!claimedAdminCredential) return false;
    const derived = crypto.scryptSync(candidate, claimedAdminCredential.salt, 64);
    const expected = Buffer.from(claimedAdminCredential.hashHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  }

  function issueAdminSessionToken(): string {
    const token = crypto.randomBytes(32).toString('hex');
    adminSessions.set(token, Date.now() + 12 * 60 * 60 * 1000);
    return token;
  }

  function requireAdminBearer(req: Request, res: Response, next: NextFunction): void {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Admin authorization required.' });
      return;
    }
    const token = authHeader.slice('Bearer '.length).trim();
    const expiresAt = adminSessions.get(token);
    if (!expiresAt || Date.now() > expiresAt) {
      adminSessions.delete(token);
      res.status(401).json({ error: 'Admin session expired. Please sign in again.' });
      return;
    }
    next();
  }

  function sendToSocket(ws: WebSocket, msg: ServerWsMessage): void {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
    }
  }

  let lastBroadcastTime = 0;

  const engine = new GameEngine({
    onBroadcastSnapshot: (roomId: string, snapshot: RealmSnapshot) => {
      const now = Date.now();
      if (now - lastBroadcastTime < 450) return;
      const payload = JSON.stringify({ type: 'realm:sync', payload: snapshot } satisfies ServerWsMessage);
      for (const conn of connections) {
        if (conn.roomId === roomId && conn.ws.readyState === WebSocket.OPEN) {
          conn.ws.send(payload);
        }
      }
    },
    onEmpireEvent: (roomId, empireId, event) => {
      const payload = JSON.stringify({ type: 'game:event', payload: event } satisfies ServerWsMessage);
      for (const conn of connections) {
        if (conn.roomId === roomId && conn.empireId === empireId && conn.ws.readyState === WebSocket.OPEN) {
          conn.ws.send(payload);
        }
      }
    },
  });

  // Periodic authoritative tick (250ms) and throttled broadcast (500ms)
  setInterval(() => {
    const now = Date.now();
    engine.tickAllRooms();
    if (now - lastBroadcastTime >= 450) {
      lastBroadcastTime = now;
    }
  }, 250);

  // Public Health & Room Discovery
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, rooms: engine.getRoomSummaries().length });
  });

  app.get('/api/rooms', (_req, res) => {
    res.json({ rooms: engine.getRoomSummaries() });
  });

  // Admin Authentication Routes
  app.get('/api/admin/status', (_req, res) => {
    const envConfigured = isEnvPasswordConfigured();
    res.json({
      passwordConfigured: envConfigured || Boolean(claimedAdminCredential),
      bootstrapRequired: !envConfigured && !claimedAdminCredential,
    });
  });

  app.post('/api/admin/bootstrap', (req, res) => {
    if (isEnvPasswordConfigured() || claimedAdminCredential) {
      res.status(409).json({ error: 'Admin password is already configured.' });
      return;
    }
    const password = typeof req.body?.password === 'string' ? req.body.password.trim() : '';
    if (password.length < 6 || password.length > 128) {
      res.status(400).json({ error: 'Choose an admin password between 6 and 128 characters.' });
      return;
    }
    const salt = crypto.randomBytes(16).toString('hex');
    const hashHex = crypto.scryptSync(password, salt, 64).toString('hex');
    claimedAdminCredential = { salt, hashHex };
    const token = issueAdminSessionToken();
    res.json({ token });
  });

  app.post('/api/admin/login', (req, res) => {
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!password) {
      res.status(400).json({ error: 'Admin password is required.' });
      return;
    }
    if (!verifyAdminPassword(password)) {
      res.status(403).json({ error: 'Invalid admin password.' });
      return;
    }
    const token = issueAdminSessionToken();
    res.json({ token });
  });

  // Protected Admin Command Routes
  app.get('/api/admin/overview', requireAdminBearer, (req, res) => {
    const roomId = typeof req.query.roomId === 'string' ? req.query.roomId : undefined;
    res.json(engine.getAdminOverview(roomId));
  });

  app.post('/api/admin/mutate', requireAdminBearer, (req, res) => {
    const roomId = typeof req.body?.roomId === 'string' ? req.body.roomId : 'VALORIA-1';
    const empireId = typeof req.body?.empireId === 'string' ? req.body.empireId : '';
    const mutation = (req.body?.mutation || {}) as AdminEmpireMutation;

    if (!empireId) {
      res.status(400).json({ error: 'Target empireId is required.' });
      return;
    }
    const result = engine.adminModifyEmpire(roomId, empireId, mutation);
    if (result.error) {
      res.status(404).json({ error: result.error });
      return;
    }
    res.json({ ok: true, overview: engine.getAdminOverview(roomId) });
  });

  app.post('/api/admin/claim-citadel', requireAdminBearer, (_req, res) => {
    const claimToken = crypto.randomBytes(24).toString('hex');
    adminClaimTokens.set(claimToken, Date.now() + 2 * 60 * 1000);
    res.json({ claimToken });
  });

  // Server-Side Gemini AI Tactical Strategist & Realm Analyst Routes
  app.post('/api/ai/strategist', async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Gemini API key is not configured in Settings -> Secrets yet.',
      });
      return;
    }
    const roomId = typeof req.body?.roomId === 'string' ? req.body.roomId : 'VALORIA-1';
    const empireId = typeof req.body?.empireId === 'string' ? req.body.empireId : '';
    const question =
      typeof req.body?.question === 'string' ? req.body.question.slice(0, 300).trim() : '';

    const contextJson = engine.getEmpireBriefingContext(roomId, empireId);
    if (!contextJson) {
      res.status(404).json({ error: 'Active Citadel not found in realm.' });
      return;
    }

    try {
      const prompt = question
        ? `Commander's Question: "${question}"\n\nLive Empire Telemetry:\n${contextJson}`
        : `Provide a concise, high-impact tactical war-council briefing based on this live Empire Telemetry:\n${contextJson}`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction:
            'You are the Grand War Tactician of Crown & Wyrm (an Ice & Fire medieval strategy game). Respond in 3-4 crisp, actionable bullet points covering economy/Keep priority, troop counter balance (Infantry > Cavalry > Archers > Infantry), Hero/Dragon synergy, and immediate map conquest or gathering targets. Keep total response under 160 words.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });

      res.json({ advice: response.text || 'Hold the ramparts and gather iron before advancing.' });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'AI War Tactician unavailable.';
      res.status(502).json({ error: msg });
    }
  });

  app.post('/api/ai/realm-briefing', requireAdminBearer, async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Gemini API key is not configured in Settings -> Secrets yet.',
      });
      return;
    }
    const roomId = typeof req.body?.roomId === 'string' ? req.body.roomId : 'VALORIA-1';
    const overview = engine.getAdminOverview(roomId);
    const compactSummary = {
      roomId: overview.roomId,
      activeBattles: overview.activeBattles,
      activeMarches: overview.activeMarches,
      empires: overview.empires.map((e) => ({
        name: e.name,
        isAI: e.isAI,
        isAdminEmpire: e.isAdminEmpire,
        keepLevel: e.keepLevel,
        powerScore: e.powerScore,
        dragonLevel: e.dragonLevel,
        kills: e.kills,
      })),
    };

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Analyze this live multiplayer realm snapshot and summarize balance, top threats, and admin recommendations:\n${JSON.stringify(compactSummary)}`,
        config: {
          systemInstruction:
            'You are the Realm Operations Analyst for Crown & Wyrm. Give a concise 4-bullet executive analysis for the game admin covering player vs AI warlord progression, Admin Citadel automation health, and any resource or combat tuning recommendations. Keep under 170 words.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });
      res.json({ briefing: response.text || 'Realm telemetry nominal.' });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'AI Realm Analyst unavailable.';
      res.status(502).json({ error: msg });
    }
  });

  // WebSocket Real-Time Handler
  wss.on('connection', (ws) => {
    const conn: ClientConnection = {
      ws,
      roomId: null,
      sessionToken: null,
      empireId: null,
      msgCountWindow: 0,
      windowStart: Date.now(),
    };
    connections.add(conn);

    ws.on('message', (rawData) => {
      const now = Date.now();
      if (now - conn.windowStart > 2000) {
        conn.windowStart = now;
        conn.msgCountWindow = 0;
      }
      conn.msgCountWindow += 1;
      if (conn.msgCountWindow > 25) {
        sendToSocket(ws, { type: 'error', payload: { message: 'Command rate limit exceeded. Slow down.' } });
        return;
      }

      let msg: ClientWsMessage;
      try {
        msg = JSON.parse(rawData.toString()) as ClientWsMessage;
      } catch {
        sendToSocket(ws, { type: 'error', payload: { message: 'Malformed command frame.' } });
        return;
      }

      if (!msg || typeof msg.type !== 'string') return;

      if (msg.type === 'room:join') {
        let claimAdminCitadel = false;
        if (msg.payload.adminClaimToken) {
          const exp = adminClaimTokens.get(msg.payload.adminClaimToken);
          if (exp && Date.now() <= exp) {
            claimAdminCitadel = true;
            adminClaimTokens.delete(msg.payload.adminClaimToken);
          }
        }

        const result = engine.joinRoom({
          ...msg.payload,
          claimAdminCitadel,
        });
        conn.roomId = result.room.roomId;
        conn.sessionToken = result.sessionToken;
        conn.empireId = result.playerEmpireId;

        sendToSocket(ws, {
          type: 'room:joined',
          payload: {
            sessionToken: result.sessionToken,
            playerEmpireId: result.playerEmpireId,
            snapshot: engine.getSnapshot(result.room),
          },
        });
        return;
      }

      if (!conn.roomId || !conn.sessionToken) {
        sendToSocket(ws, { type: 'error', payload: { message: 'Join a realm room first.' } });
        return;
      }

      const auth = engine.getEmpireBySession(conn.roomId, conn.sessionToken);
      if (!auth) {
        sendToSocket(ws, { type: 'error', payload: { message: 'Session expired. Rejoin realm.' } });
        return;
      }

      const { room, empire } = auth;
      let err: string | null = null;

      switch (msg.type) {
        case 'building:upgrade':
          err = engine.upgradeBuilding(room, empire, msg.payload.buildingId);
          break;
        case 'building:instant':
          err = engine.instantFinishBuilding(room, empire, msg.payload.buildingId);
          break;
        case 'troop:train':
          err = engine.trainTroops(room, empire, msg.payload.troopType, msg.payload.count);
          break;
        case 'tech:research':
          err = engine.researchTech(room, empire, msg.payload.techId);
          break;
        case 'hero:recruit':
          err = engine.recruitHero(room, empire, msg.payload.heroId);
          break;
        case 'hero:tavern_summon':
          err = engine.tavernSummon(room, empire, msg.payload.useScroll);
          break;
        case 'hero:upgrade':
          err = engine.upgradeHero(room, empire, msg.payload.heroId);
          break;
        case 'empire:choose_class':
          err = engine.chooseClass(room, empire, msg.payload.empireClass);
          break;
        case 'empire:toggle_autopilot':
          err = engine.toggleAutoPilot(room, empire, msg.payload.enabled);
          break;
        case 'dragon:empower':
          err = engine.empowerDragon(room, empire);
          break;
        case 'dragon:switch_aspect':
          err = engine.switchDragonAspect(room, empire, msg.payload.aspect);
          break;
        case 'dragon:shout':
          err = engine.activateDragonShout(room, empire, msg.payload.shout);
          break;
        case 'quest:claim':
          err = engine.claimQuest(room, empire, msg.payload.questId);
          break;
        case 'march:dispatch':
          err = engine.dispatchMarch(room, empire, msg.payload);
          break;
        case 'march:recall':
          err = engine.recallMarch(room, empire, msg.payload.marchId);
          break;
        case 'rally:create':
          err = engine.createRally(room, empire, msg.payload);
          break;
        case 'rally:join':
          err = engine.joinRally(room, empire, msg.payload);
          break;
        case 'battle:cast_skill':
          err = engine.castBattleSkill(room, empire, msg.payload.battleId, msg.payload.heroId);
          break;
        case 'alliance:create':
          err = engine.createAlliance(room, empire, msg.payload);
          break;
        case 'alliance:join':
          err = engine.joinAlliance(room, empire, msg.payload.allianceId);
          break;
        case 'alliance:leave':
          err = engine.leaveAlliance(room, empire);
          break;
        case 'chat:send':
          err = engine.sendChat(room, empire, msg.payload);
          break;
        default:
          err = 'Unsupported action.';
      }

      if (err) {
        sendToSocket(ws, { type: 'error', payload: { message: err } });
      } else {
        const snapPayload = JSON.stringify({
          type: 'realm:sync',
          payload: engine.getSnapshot(room),
        } satisfies ServerWsMessage);
        for (const c of connections) {
          if (c.roomId === room.roomId && c.ws.readyState === WebSocket.OPEN) {
            c.ws.send(snapPayload);
          }
        }
      }
    });

    ws.on('close', () => {
      connections.delete(conn);
    });
  });

  // Mount Vite middleware in development or static dist in production
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const PORT = 3000;
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Crown & Wyrm server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
