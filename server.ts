import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import crypto from 'crypto';
import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { WebSocket, WebSocketServer } from 'ws';
import firebaseConfig from './firebase-applet-config.json';
import { GameEngine } from './server/gameEngine';
import {
  ADMIN_EMAIL,
  type AdminEmpireMutation,
  type ClientWsMessage,
  type RealmSnapshot,
  type ServerWsMessage,
} from './src/shared/gameTypes';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const firebaseAdminApp = getApps().length
  ? getApp()
  : initializeApp({ projectId: firebaseConfig.projectId });
const firebaseAuth = getAuth(firebaseAdminApp);

interface AuthenticatedRequest extends Request {
  firebaseUser?: DecodedIdToken;
}

interface ClientConnection {
  ws: WebSocket;
  roomId: string | null;
  sessionToken: string | null;
  empireId: string | null;
  msgCountWindow: number;
  windowStart: number;
}

// Derive a stable HMAC signing key for AI entitlement grants without exposing secrets
const EPHEMERAL_FALLBACK_KEY = crypto.randomBytes(32).toString('hex');
function getAiGrantSigningKey(): Buffer {
  const base =
    process.env.SESSION_SIGNING_SECRET?.trim() ||
    (process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'
      ? process.env.GEMINI_API_KEY
      : '') ||
    EPHEMERAL_FALLBACK_KEY;
  return crypto.createHash('sha256').update(`crown-wyrm-ai-grant:${base}`).digest();
}

function signAiGrantToken(uid: string, email: string): string {
  return crypto
    .createHmac('sha256', getAiGrantSigningKey())
    .update(`${uid}:${email.toLowerCase().trim()}:approved`)
    .digest('hex');
}

function verifyAiGrantToken(uid: string, email: string, candidate: unknown): boolean {
  if (typeof candidate !== 'string' || candidate.length !== 64) return false;
  const expected = signAiGrantToken(uid, email);
  const a = Buffer.from(candidate, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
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

async function verifyBearerIdToken(req: Request): Promise<DecodedIdToken | null> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) return null;
  try {
    const decoded = await firebaseAuth.verifyIdToken(token);
    if (!decoded.email_verified || !decoded.email) return null;
    return decoded;
  } catch {
    return null;
  }
}

async function requireVerifiedUser(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const decoded = await verifyBearerIdToken(req);
  if (!decoded) {
    res.status(401).json({ error: 'Please sign in with a verified Google account.' });
    return;
  }
  req.firebaseUser = decoded;
  next();
}

async function requireAdminUser(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const decoded = await verifyBearerIdToken(req);
  if (!decoded) {
    res.status(401).json({ error: 'Sign in with Google to verify admin identity.' });
    return;
  }
  if (!decoded.email_verified || decoded.email?.toLowerCase() !== ADMIN_EMAIL) {
    res.status(403).json({
      error: `Admin access is restricted strictly to ${ADMIN_EMAIL}.`,
    });
    return;
  }
  req.firebaseUser = decoded;
  next();
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '64kb' }));

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });
  const connections = new Set<ClientConnection>();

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

  const worldStatePath =
    process.env.WORLD_STATE_PATH?.trim() || path.join(__dirname, '.data', 'realm-state.json');

  function loadPersistedWorldState(): void {
    try {
      if (fs.existsSync(worldStatePath)) {
        const raw = fs.readFileSync(worldStatePath, 'utf8');
        const parsed = JSON.parse(raw) as unknown;
        const count = engine.importWorldState(parsed);
        if (count > 0) {
          console.log(`Restored ${count} realm room(s) from ${worldStatePath}`);
        }
      }
    } catch (err) {
      console.warn('Could not load saved realm snapshot:', err instanceof Error ? err.message : err);
    }
  }

  function savePersistedWorldState(): void {
    try {
      const dir = path.dirname(worldStatePath);
      fs.mkdirSync(dir, { recursive: true });
      const tmp = `${worldStatePath}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(engine.exportWorldState()), 'utf8');
      fs.renameSync(tmp, worldStatePath);
    } catch {
      // Safe no-op on ephemeral or read-only filesystems; Firestore remains source of truth for accounts
    }
  }

  loadPersistedWorldState();

  // Periodic authoritative tick (250ms) and throttled broadcast (500ms)
  setInterval(() => {
    const now = Date.now();
    engine.tickAllRooms();
    if (now - lastBroadcastTime >= 450) {
      lastBroadcastTime = now;
    }
  }, 250);

  // Periodic atomic realm state snapshot (every 25s) + graceful shutdown flush
  setInterval(() => {
    savePersistedWorldState();
  }, 25000);

  const flushAndExit = () => {
    savePersistedWorldState();
    process.exit(0);
  };
  process.once('SIGTERM', flushAndExit);
  process.once('SIGINT', flushAndExit);

  // Public Health & Room Discovery (uncached for Cloudflare Cron Keepalive + Render health checks)
  const handleHealth = (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    if (req.method === 'HEAD') {
      res.status(200).end();
      return;
    }
    res.json({
      ok: true,
      status: 'awake',
      uptimeSec: Math.round(process.uptime()),
      rooms: engine.getRoomSummaries().length,
      worldStatePersisted: fs.existsSync(worldStatePath),
      firestoreDatabaseId: firebaseConfig.firestoreDatabaseId,
      timestamp: new Date().toISOString(),
    });
  };
  app.get('/api/health', handleHealth);
  app.head('/api/health', handleHealth);

  app.get('/api/rooms', (_req, res) => {
    res.json({ rooms: engine.getRoomSummaries() });
  });

  // Protected Admin Command Routes (Restricted strictly to verified infovareports@gmail.com)
  app.get('/api/admin/overview', requireAdminUser, (req, res) => {
    const roomId = typeof req.query.roomId === 'string' ? req.query.roomId : undefined;
    res.json(engine.getAdminOverview(roomId));
  });

  app.post('/api/admin/mutate', requireAdminUser, (req, res) => {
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

  app.post('/api/admin/ai-grant', requireAdminUser, (req, res) => {
    const targetUid = typeof req.body?.targetUid === 'string' ? req.body.targetUid.trim() : '';
    const targetEmail = typeof req.body?.targetEmail === 'string' ? req.body.targetEmail.trim() : '';
    const status = req.body?.status === 'approved' ? 'approved' : 'rejected';

    if (!targetUid || !targetEmail || targetUid.length > 128 || targetEmail.length > 180) {
      res.status(400).json({ error: 'Valid targetUid and targetEmail are required.' });
      return;
    }

    const grantToken = status === 'approved' ? signAiGrantToken(targetUid, targetEmail) : '';
    res.json({ ok: true, status, grantToken });
  });

  // Server-Side Gemini AI Tactical Strategist (Requires Verified Auth + Admin Approval or Admin Email)
  app.post('/api/ai/strategist', requireVerifiedUser, async (req: AuthenticatedRequest, res) => {
    const caller = req.firebaseUser;
    if (!caller || !caller.email) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    const isCallerAdmin = caller.email.toLowerCase() === ADMIN_EMAIL;
    if (!isCallerAdmin && !verifyAiGrantToken(caller.uid, caller.email, req.body?.grantToken)) {
      res.status(403).json({
        error: `AI War Tactician is locked. Request unlock approval from Admin (${ADMIN_EMAIL}).`,
      });
      return;
    }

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

  app.post('/api/ai/realm-briefing', requireAdminUser, async (req, res) => {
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

    ws.on('message', async (rawData) => {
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
        const rawIdToken = typeof msg.payload?.idToken === 'string' ? msg.payload.idToken.trim() : '';
        if (!rawIdToken) {
          sendToSocket(ws, {
            type: 'error',
            payload: { message: 'Please sign up or sign in with Google before entering the realm.' },
          });
          return;
        }

        let decoded: DecodedIdToken;
        try {
          decoded = await firebaseAuth.verifyIdToken(rawIdToken);
          if (!decoded.email_verified || !decoded.email) {
            throw new Error('Unverified email');
          }
        } catch {
          sendToSocket(ws, {
            type: 'error',
            payload: { message: 'Account verification expired or invalid. Please sign in again.' },
          });
          return;
        }

        const isAdminCaller = decoded.email.toLowerCase() === ADMIN_EMAIL;
        const claimAdminCitadel = Boolean(msg.payload.claimAdminCitadel && isAdminCaller);

        const result = engine.joinRoom({
          roomId: msg.payload.roomId,
          playerName: msg.payload.playerName,
          bannerColor: msg.payload.bannerColor,
          sessionToken: msg.payload.sessionToken,
          firebaseUid: decoded.uid,
          savedProfile: msg.payload.savedProfile,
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
          err = engine.instantFinishBuilding(room, empire, msg.payload.buildingId, msg.payload.useSpeedup);
          break;
        case 'building:move':
          err = engine.moveBuilding(room, empire, msg.payload.buildingId, msg.payload.gx, msg.payload.gy);
          break;
        case 'building:reset_layout':
          err = engine.resetBuildingLayout(room, empire);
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
        case 'empire:teleport':
          err = engine.teleportEmpire(room, empire, msg.payload);
          break;
        case 'empire:activate_shield':
          err = engine.activateShield(room, empire, msg.payload);
          break;
        case 'shop:buy':
          err = engine.buyShopItem(room, empire, msg.payload.itemId, msg.payload.quantity);
          break;
        case 'trade:exchange':
          err = engine.exchangeResources(room, empire, msg.payload);
          break;
        case 'trade:post_offer':
          err = engine.postTradeOffer(room, empire, msg.payload);
          break;
        case 'trade:accept_offer':
          err = engine.acceptTradeOffer(room, empire, msg.payload.offerId);
          break;
        case 'trade:cancel_offer':
          err = engine.cancelTradeOffer(room, empire, msg.payload.offerId);
          break;
        case 'hospital:heal':
          err = engine.healWoundedTroops(room, empire, msg.payload.troopType);
          break;
        case 'traps:build':
          err = engine.buildWallTraps(room, empire, msg.payload.trapType, msg.payload.count);
          break;
        case 'gear:craft':
          err = engine.craftGear(room, empire, msg.payload.slot);
          break;
        case 'imperial:decree':
          err = engine.issueEmperorDecree(room, empire, msg.payload.decreeType);
          break;
        case 'imperial:bounty':
          err = engine.placeBounty(room, empire, msg.payload.targetEmpireId, msg.payload.rewardGold);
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
        case 'quest:claim_daily':
          err = engine.claimDailyQuest(room, empire, msg.payload.questId);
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

  const PORT = Number(process.env.PORT) || 3000;
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Crown & Wyrm server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
