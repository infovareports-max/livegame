import crypto from 'crypto';
import {
  ActiveBattle,
  AdminEmpireMutation,
  Alliance,
  BANNER_COLORS,
  BattleReport,
  BUILDING_CONFIGS,
  BuildingId,
  ChatMessage,
  DragonAspect,
  DragonShoutType,
  Empire,
  EmpireClass,
  getBuildingUpgradeCost,
  getBuildingUpgradeSeconds,
  getDragonEmpowerCost,
  getHeroUpgradeCost,
  getTechCost,
  HERO_CONFIGS,
  HeroId,
  MAP_SIZE,
  MapTile,
  March,
  MissionType,
  Rally,
  RealmSnapshot,
  ResourceBag,
  ResourceType,
  RoomSummary,
  SavedProfilePayload,
  ScoutReport,
  SOVEREIGN_QUESTS,
  TECH_CONFIGS,
  TechId,
  TileType,
  totalTroops,
  TROOP_CONFIGS,
  TroopBag,
  TroopType,
} from '../src/shared/gameTypes';

const RESOURCE_KEYS: ResourceType[] = ['food', 'timber', 'iron', 'gold'];
const TROOP_KEYS: TroopType[] = ['infantry', 'cavalry', 'archers', 'siege'];
const BUILDING_KEYS = Object.keys(BUILDING_CONFIGS) as BuildingId[];
const TECH_KEYS = Object.keys(TECH_CONFIGS) as TechId[];
const HERO_KEYS = Object.keys(HERO_CONFIGS) as HeroId[];

interface RoomState {
  roomId: string;
  createdAt: number;
  lastTickAt: number;
  lastCombatTickAt: number;
  lastAiTickAt: number;
  tiles: MapTile[];
  empires: Map<string, Empire>;
  sessions: Map<string, string>; // sessionToken -> empireId
  marches: Map<string, March>;
  rallies: Map<string, Rally>;
  battles: Map<string, ActiveBattle>;
  alliances: Map<string, Alliance>;
  chat: ChatMessage[];
  reports: BattleReport[];
  scoutReports: ScoutReport[];
}

export interface DispatchListener {
  onBroadcastSnapshot: (roomId: string, snapshot: RealmSnapshot) => void;
  onEmpireEvent: (
    roomId: string,
    empireId: string,
    event: { kind: 'info' | 'warning' | 'battle' | 'victory'; title: string; detail: string }
  ) => void;
}

function uid(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(5).toString('hex')}`;
}

function emptyResources(): ResourceBag {
  return { food: 0, timber: 0, iron: 0, gold: 0 };
}

function emptyTroops(): TroopBag {
  return { infantry: 0, cavalry: 0, archers: 0, siege: 0 };
}

function sanitizeText(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[\r\n\t]+/g, ' ').trim().slice(0, maxLen);
}

function hasEnoughResources(bag: ResourceBag, cost: ResourceBag): boolean {
  return (
    bag.food >= cost.food &&
    bag.timber >= cost.timber &&
    bag.iron >= cost.iron &&
    bag.gold >= cost.gold
  );
}

function deductResources(bag: ResourceBag, cost: ResourceBag): void {
  bag.food = Math.max(0, bag.food - cost.food);
  bag.timber = Math.max(0, bag.timber - cost.timber);
  bag.iron = Math.max(0, bag.iron - cost.iron);
  bag.gold = Math.max(0, bag.gold - cost.gold);
}

function addResources(bag: ResourceBag, delta: ResourceBag): void {
  bag.food += delta.food;
  bag.timber += delta.timber;
  bag.iron += delta.iron;
  bag.gold += delta.gold;
}

function dist(x1: number, y1: number, x2: number, y2: number): number {
  return Math.hypot(x2 - x1, y2 - y1);
}

export class GameEngine {
  private rooms = new Map<string, RoomState>();
  private listener: DispatchListener;

  constructor(listener: DispatchListener) {
    this.listener = listener;
    this.getOrCreateRoom('VALORIA-1');
  }

  public getRoomSummaries(): RoomSummary[] {
    const out: RoomSummary[] = [];
    for (const room of this.rooms.values()) {
      let humanCount = 0;
      let aiCount = 0;
      for (const emp of room.empires.values()) {
        if (emp.isAI) aiCount++;
        else humanCount++;
      }
      const center = Math.floor(MAP_SIZE / 2);
      const throne = this.getTile(room, center, center);
      let throneHolder = 'Imperial Guard';
      if (throne?.ownerAllianceId) {
        const al = room.alliances.get(throne.ownerAllianceId);
        if (al) throneHolder = `[${al.tag}] ${al.name}`;
      } else if (throne?.ownerEmpireId) {
        const emp = room.empires.get(throne.ownerEmpireId);
        if (emp) throneHolder = emp.name;
      }
      out.push({
        roomId: room.roomId,
        humanCount,
        aiCount,
        throneHolder,
        activeBattles: Array.from(room.battles.values()).filter((b) => !b.resolved).length,
      });
    }
    return out;
  }

  public getOrCreateRoom(rawRoomId: string): RoomState {
    const cleanId =
      sanitizeText(rawRoomId, 20)
        .toUpperCase()
        .replace(/[^A-Z0-9-]/g, '') || 'VALORIA-1';
    const existing = this.rooms.get(cleanId);
    if (existing) return existing;

    const now = Date.now();
    const tiles: MapTile[] = [];
    for (let y = 0; y < MAP_SIZE; y++) {
      for (let x = 0; x < MAP_SIZE; x++) {
        tiles.push({
          x,
          y,
          type: 'PLAINS',
          label: `Sector (${x}, ${y})`,
          level: 1,
          ownerEmpireId: null,
          ownerAllianceId: null,
          resourceRemaining: 0,
          garrison: emptyTroops(),
        });
      }
    }

    const room: RoomState = {
      roomId: cleanId,
      createdAt: now,
      lastTickAt: now,
      lastCombatTickAt: now,
      lastAiTickAt: now,
      tiles,
      empires: new Map(),
      sessions: new Map(),
      marches: new Map(),
      rallies: new Map(),
      battles: new Map(),
      alliances: new Map(),
      chat: [],
      reports: [],
      scoutReports: [],
    };

    this.populateMapFeatures(room);
    this.seedAiWarlords(room);
    this.rooms.set(cleanId, room);
    return room;
  }

  private getTile(room: RoomState, x: number, y: number): MapTile | undefined {
    if (x < 0 || y < 0 || x >= MAP_SIZE || y >= MAP_SIZE) return undefined;
    return room.tiles[y * MAP_SIZE + x];
  }

  private populateMapFeatures(room: RoomState): void {
    const center = Math.floor(MAP_SIZE / 2); // (48, 48)
    const throne = this.getTile(room, center, center);
    if (throne) {
      throne.type = 'IMPERIAL_THRONE';
      throne.label = 'Imperial Throne of Ice & Fire';
      throne.level = 15;
      throne.garrison = { infantry: 380, cavalry: 250, archers: 270, siege: 90 };
      throne.buffText = '+30% All Resource Output & Realm Sovereignty';
    }

    // 8 Ancient Sanctuaries across the 96x96 Ice & Fire Provinces
    const sanctuaries: Array<{ x: number; y: number; label: string; buffText: string }> = [
      { x: 24, y: 24, label: 'Frostpeak Citadel', buffText: '+20% Glacial Defense & Armor' },
      { x: 72, y: 24, label: 'Wyrmfire Altar', buffText: '+25% Dragon & Hero Skill Fury' },
      { x: 24, y: 72, label: 'Sovereign Granary Keep', buffText: '+30% Empire Resource Yield' },
      { x: 72, y: 72, label: 'Ironbound Bastion', buffText: '+20% Legion Attack Power' },
      { x: 48, y: 18, label: 'Northwatch Stronghold', buffText: '+18% March & Rally Speed' },
      { x: 48, y: 78, label: 'Sunstone Treasury', buffText: '+35% Gold & Crystal Output' },
      { x: 18, y: 48, label: 'Emerald Rampart', buffText: '+20% Cavalry & Gather Yield' },
      { x: 78, y: 48, label: 'Obsidian Spire', buffText: '+25% Siege & Archer Power' },
    ];
    for (const s of sanctuaries) {
      const tile = this.getTile(room, s.x, s.y);
      if (tile) {
        tile.type = 'SANCTUARY';
        tile.label = s.label;
        tile.level = 8;
        tile.garrison = { infantry: 140, cavalry: 95, archers: 115, siege: 30 };
        tile.buffText = s.buffText;
      }
    }

    // 340 Rich Resource Veins across the 96x96 map
    const nodeTypes: Array<{ type: TileType; label: string }> = [
      { type: 'FARM_NODE', label: 'Fertile Wheatland' },
      { type: 'TIMBER_NODE', label: 'Ancient Pinewood' },
      { type: 'IRON_NODE', label: 'Basalt Iron Vein' },
      { type: 'GOLD_NODE', label: 'Imperial Gold Seam' },
    ];

    let placed = 0;
    let seed = 4242;
    const nextRand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    let attempts = 0;
    while (placed < 340 && attempts < 3600) {
      attempts++;
      const x = Math.floor(nextRand() * MAP_SIZE);
      const y = Math.floor(nextRand() * MAP_SIZE);
      const tile = this.getTile(room, x, y);
      if (!tile || tile.type !== 'PLAINS') continue;
      if (dist(x, y, center, center) < 4) continue;
      const spec = nodeTypes[placed % nodeTypes.length];
      const level = Math.min(7, Math.max(1, Math.round(8 - dist(x, y, center, center) / 8)));
      tile.type = spec.type;
      tile.label = `${spec.label} Lv.${level}`;
      tile.level = level;
      tile.resourceRemaining = 800 + level * 600;
      placed++;
    }
  }

  private seedAiWarlords(room: RoomState): void {
    const ironAlliance: Alliance = {
      id: uid('al'),
      name: 'Iron Crown',
      tag: 'IRON',
      motto: 'Hold the frozen ramparts against all usurpers.',
      color: '#DC2626',
      leaderEmpireId: '',
      memberIds: [],
      territoryCount: 0,
    };

    const ashAlliance: Alliance = {
      id: uid('al'),
      name: 'Ashen Wyrms',
      tag: 'ASH',
      motto: 'By dragonfire and steel, the realm burns.',
      color: '#F59E0B',
      leaderEmpireId: '',
      memberIds: [],
      territoryCount: 0,
    };

    const vanguardAlliance: Alliance = {
      id: uid('al'),
      name: 'Frostfang Vanguard',
      tag: 'FANG',
      motto: 'Unity beneath the glacial star.',
      color: '#10B981',
      leaderEmpireId: '',
      memberIds: [],
      territoryCount: 0,
    };

    room.alliances.set(ironAlliance.id, ironAlliance);
    room.alliances.set(ashAlliance.id, ashAlliance);
    room.alliances.set(vanguardAlliance.id, vanguardAlliance);

    const aiSpecs = [
      { name: 'Lord Malakor', x: 14, y: 15, color: '#DC2626', alliance: ironAlliance, powerTier: 2 },
      { name: 'Duchess Vespera', x: 18, y: 78, color: '#DC2626', alliance: ironAlliance, powerTier: 2 },
      { name: 'Sir Mordred', x: 12, y: 48, color: '#DC2626', alliance: ironAlliance, powerTier: 1 },
      { name: 'Warchief Kaelen', x: 78, y: 15, color: '#F59E0B', alliance: ashAlliance, powerTier: 2 },
      { name: 'Baroness Lyra', x: 78, y: 78, color: '#F59E0B', alliance: ashAlliance, powerTier: 2 },
      { name: 'General Ignar', x: 84, y: 46, color: '#F59E0B', alliance: ashAlliance, powerTier: 1 },
      { name: 'Sir Gareth', x: 36, y: 14, color: '#10B981', alliance: vanguardAlliance, powerTier: 1 },
      { name: 'Lady Astrid', x: 60, y: 82, color: '#10B981', alliance: vanguardAlliance, powerTier: 2 },
      { name: 'Count Orlov', x: 34, y: 66, color: '#3B82F6', alliance: vanguardAlliance, powerTier: 2 },
      { name: 'Magister Thalor', x: 65, y: 32, color: '#DC2626', alliance: ironAlliance, powerTier: 2 },
    ];

    for (const spec of aiSpecs) {
      const emp = this.createEmpireObject({
        id: uid('emp'),
        name: spec.name,
        bannerColor: spec.color,
        isAI: true,
        x: spec.x,
        y: spec.y,
        allianceId: spec.alliance.id,
        starterTier: spec.powerTier,
      });

      const tile = this.getTile(room, emp.x, emp.y);
      if (tile) {
        tile.type = 'CITADEL';
        tile.label = `${emp.name}'s Citadel`;
        tile.level = emp.buildings.keep.level;
        tile.ownerEmpireId = emp.id;
        tile.ownerAllianceId = emp.allianceId;
      }

      if (!spec.alliance.leaderEmpireId) {
        spec.alliance.leaderEmpireId = emp.id;
      }
      spec.alliance.memberIds.push(emp.id);
      room.empires.set(emp.id, emp);
      this.recalculateEmpireStats(room, emp);
    }

    // Spawn the Dedicated Autonomous Admin Citadel near the Imperial Heartlands
    const adminCitadel = this.createEmpireObject({
      id: 'admin_sovereign',
      name: 'Sovereign Citadel',
      bannerColor: '#D4AF37',
      isAI: false,
      x: 56,
      y: 56,
      allianceId: null,
      starterTier: 3,
    });
    adminCitadel.isAdminEmpire = true;
    adminCitadel.autoPilot = true;
    adminCitadel.empireClass = 'raider';
    adminCitadel.resources = { food: 4500, timber: 4500, iron: 4000, gold: 3500 };
    adminCitadel.scrolls = 5;
    adminCitadel.crystals = 120;
    adminCitadel.medals = 80;
    adminCitadel.dragon.level = 3;
    adminCitadel.dragon.name = 'Obsidian Sovereign Wyrm';
    adminCitadel.heroes.seraphina.unlocked = true;
    adminCitadel.heroes.lionheart.unlocked = true;
    adminCitadel.troops = { infantry: 280, cavalry: 190, archers: 210, siege: 50 };
    adminCitadel.lastAutoAction = 'Autonomous Garrison Initialized';

    const adminTile = this.getTile(room, adminCitadel.x, adminCitadel.y);
    if (adminTile) {
      adminTile.type = 'CITADEL';
      adminTile.label = `${adminCitadel.name} (Admin)`;
      adminTile.level = adminCitadel.buildings.keep.level;
      adminTile.ownerEmpireId = adminCitadel.id;
      adminTile.ownerAllianceId = null;
      adminTile.buffText = 'Automated Sovereign Admin Citadel';
    }
    room.empires.set(adminCitadel.id, adminCitadel);
    this.recalculateEmpireStats(room, adminCitadel);

    room.chat.push({
      id: uid('msg'),
      timestamp: Date.now(),
      channel: 'realm',
      allianceId: null,
      senderId: 'system',
      senderName: 'Imperial Herald',
      senderTag: 'REALM',
      text: 'The 96×96 Reign of Ice & Fire has begun! The Sovereign Admin Citadel patrols (56, 56) while the Imperial Throne awaits at (48, 48).',
    });
  }

  private createEmpireObject(opts: {
    id: string;
    name: string;
    bannerColor: string;
    isAI: boolean;
    x: number;
    y: number;
    allianceId: string | null;
    starterTier: number;
  }): Empire {
    const lvl = opts.starterTier;
    const buildings = {} as Record<BuildingId, { id: BuildingId; level: number; upgradingUntil: null }>;
    for (const key of BUILDING_KEYS) {
      buildings[key] = {
        id: key,
        level: key === 'keep' || key === 'granary' || key === 'lumberyard' ? lvl : 1,
        upgradingUntil: null,
      };
    }

    const research = {} as Record<TechId, number>;
    for (const key of TECH_KEYS) {
      research[key] = 0;
    }

    const heroes = {} as Record<HeroId, { id: HeroId; unlocked: boolean; level: number; xp: number; assignedMarchId: null }>;
    for (const hId of HERO_KEYS) {
      heroes[hId] = {
        id: hId,
        unlocked: hId === 'aldric' || (opts.isAI && (hId === 'seraphina' || hId === 'blackPrince')),
        level: 1,
        xp: 0,
        assignedMarchId: null,
      };
    }

    const troops: TroopBag = opts.isAI
      ? {
          infantry: 95 + lvl * 45,
          cavalry: 60 + lvl * 30,
          archers: 80 + lvl * 35,
          siege: 15 + lvl * 8,
        }
      : {
          infantry: 150,
          cavalry: 90,
          archers: 110,
          siege: 25,
        };

    return {
      id: opts.id,
      name: opts.name,
      bannerColor: opts.bannerColor,
      isAI: opts.isAI,
      x: opts.x,
      y: opts.y,
      empireClass: opts.isAI ? 'raider' : 'none',
      resources: { food: 1500, timber: 1500, iron: 1200, gold: 1000 },
      productionRates: { food: 14, timber: 14, iron: 11, gold: 9 },
      scrolls: opts.isAI ? 0 : 3,
      crystals: opts.isAI ? 20 : 40,
      medals: opts.isAI ? 10 : 25,
      buildings,
      research,
      activeResearch: null,
      troops,
      heroes,
      dragon: {
        name: opts.isAI ? 'Ashfang Wyrm' : 'Frostfire Wyrm',
        aspect: opts.x < 32 && opts.y < 32 ? 'ice' : 'fire',
        level: opts.isAI ? lvl : 1,
        breathCharge: 75,
        assignedMarchId: null,
        activeShout: null,
        shoutCooldownUntil: 0,
      },
      allianceId: opts.allianceId,
      wallHp: 1200 + lvl * 600,
      maxWallHp: 1200 + lvl * 600,
      powerScore: 0,
      kills: 0,
      claimedQuests: [],
      lastUpdated: Date.now(),
    };
  }

  private findFreeSpawnCoordinate(room: RoomState): { x: number; y: number } {
    const center = Math.floor(MAP_SIZE / 2);
    for (let attempt = 0; attempt < 450; attempt++) {
      const x = 6 + Math.floor(Math.random() * (MAP_SIZE - 12));
      const y = 6 + Math.floor(Math.random() * (MAP_SIZE - 12));
      const tile = this.getTile(room, x, y);
      if (!tile || tile.type !== 'PLAINS') continue;
      if (dist(x, y, center, center) < 10) continue;

      let tooClose = false;
      for (const emp of room.empires.values()) {
        if (dist(x, y, emp.x, emp.y) < 7) {
          tooClose = true;
          break;
        }
      }
      if (!tooClose) return { x, y };
    }
    return { x: 30, y: 48 };
  }

  private applySavedProfile(emp: Empire, saved: SavedProfilePayload): void {
    if (saved.empireClass && ['none', 'farmer', 'raider', 'trader'].includes(saved.empireClass)) {
      emp.empireClass = saved.empireClass;
    }
    if (saved.resources) {
      emp.resources = {
        food: Math.max(0, Number(saved.resources.food || 0)),
        timber: Math.max(0, Number(saved.resources.timber || 0)),
        iron: Math.max(0, Number(saved.resources.iron || 0)),
        gold: Math.max(0, Number(saved.resources.gold || 0)),
      };
    }
    if (saved.troops) {
      emp.troops = {
        infantry: Math.max(0, Math.floor(Number(saved.troops.infantry || 0))),
        cavalry: Math.max(0, Math.floor(Number(saved.troops.cavalry || 0))),
        archers: Math.max(0, Math.floor(Number(saved.troops.archers || 0))),
        siege: Math.max(0, Math.floor(Number(saved.troops.siege || 0))),
      };
    }
    if (saved.buildingLevels) {
      for (const key of BUILDING_KEYS) {
        const lvl = Number(saved.buildingLevels[key] || 1);
        if (Number.isFinite(lvl) && lvl >= 1 && lvl <= BUILDING_CONFIGS[key].maxLevel) {
          emp.buildings[key].level = Math.floor(lvl);
        }
      }
    }
    if (saved.researchLevels) {
      for (const key of TECH_KEYS) {
        const lvl = Number(saved.researchLevels[key] || 0);
        if (Number.isFinite(lvl) && lvl >= 0 && lvl <= TECH_CONFIGS[key].maxLevel) {
          emp.research[key] = Math.floor(lvl);
        }
      }
    }
    if (Array.isArray(saved.unlockedHeroes)) {
      for (const hId of saved.unlockedHeroes) {
        if (hId in emp.heroes) {
          emp.heroes[hId as HeroId].unlocked = true;
        }
      }
    }
    if (Array.isArray(saved.claimedQuests)) {
      emp.claimedQuests = saved.claimedQuests.slice(0, 20);
    }
    emp.scrolls = Math.max(0, Math.floor(Number(saved.scrolls ?? emp.scrolls)));
    emp.crystals = Math.max(0, Math.floor(Number(saved.crystals ?? emp.crystals)));
    emp.medals = Math.max(0, Math.floor(Number(saved.medals ?? emp.medals)));
    emp.kills = Math.max(0, Math.floor(Number(saved.kills ?? emp.kills)));
    emp.dragon.level = Math.max(1, Math.min(15, Math.floor(Number(saved.dragonLevel || 1))));
    emp.dragon.aspect = saved.dragonAspect === 'ice' ? 'ice' : 'fire';
    emp.dragon.name = emp.dragon.aspect === 'ice' ? 'Glacial Frost Wyrm' : 'Obsidian Fire Wyrm';
  }

  public joinRoom(payload: {
    roomId: string;
    playerName: string;
    bannerColor: string;
    sessionToken?: string;
    firebaseUid?: string;
    savedProfile?: SavedProfilePayload;
    claimAdminCitadel?: boolean;
  }): { sessionToken: string; playerEmpireId: string; room: RoomState } {
    const room = this.getOrCreateRoom(payload.roomId);
    const cleanName = sanitizeText(payload.playerName, 22) || 'Sovereign Lord';
    const validColor = BANNER_COLORS.some((c) => c.hex === payload.bannerColor)
      ? payload.bannerColor
      : BANNER_COLORS[0].hex;

    // 1. Authorized Admin Citadel Claim
    if (payload.claimAdminCitadel) {
      const adminEmp = room.empires.get('admin_sovereign');
      if (adminEmp) {
        const sessionToken = crypto.randomBytes(24).toString('hex');
        if (payload.firebaseUid) adminEmp.uid = payload.firebaseUid;
        adminEmp.name = cleanName || adminEmp.name;
        adminEmp.bannerColor = validColor;
        const tile = this.getTile(room, adminEmp.x, adminEmp.y);
        if (tile) tile.label = `${adminEmp.name} (Admin)`;
        room.sessions.set(sessionToken, adminEmp.id);
        this.recalculateEmpireStats(room, adminEmp);
        return { sessionToken, playerEmpireId: adminEmp.id, room };
      }
    }

    // 2. Existing Session Token Reconnect
    if (payload.sessionToken) {
      const existingEmpId = room.sessions.get(payload.sessionToken);
      if (existingEmpId && room.empires.has(existingEmpId)) {
        const emp = room.empires.get(existingEmpId)!;
        emp.name = cleanName;
        emp.bannerColor = validColor;
        if (payload.firebaseUid) emp.uid = payload.firebaseUid;
        const tile = this.getTile(room, emp.x, emp.y);
        if (tile) tile.label = emp.isAdminEmpire ? `${emp.name} (Admin)` : `${emp.name}'s Citadel`;
        return { sessionToken: payload.sessionToken, playerEmpireId: existingEmpId, room };
      }
    }

    // 3. Reconnect by authenticated Firebase UID if already spawned in this room
    if (payload.firebaseUid) {
      for (const emp of room.empires.values()) {
        if (!emp.isAI && emp.uid === payload.firebaseUid) {
          const sessionToken = crypto.randomBytes(24).toString('hex');
          emp.name = cleanName;
          emp.bannerColor = validColor;
          const tile = this.getTile(room, emp.x, emp.y);
          if (tile) tile.label = emp.isAdminEmpire ? `${emp.name} (Admin)` : `${emp.name}'s Citadel`;
          room.sessions.set(sessionToken, emp.id);
          return { sessionToken, playerEmpireId: emp.id, room };
        }
      }
    }

    const spawn = this.findFreeSpawnCoordinate(room);
    const empireId = uid('emp');
    const sessionToken = crypto.randomBytes(24).toString('hex');

    const empire = this.createEmpireObject({
      id: empireId,
      name: cleanName,
      bannerColor: validColor,
      isAI: false,
      x: spawn.x,
      y: spawn.y,
      allianceId: null,
      starterTier: 1,
    });
    empire.uid = payload.firebaseUid || null;

    if (payload.savedProfile) {
      this.applySavedProfile(empire, payload.savedProfile);
    }

    const tile = this.getTile(room, spawn.x, spawn.y);
    if (tile) {
      tile.type = 'CITADEL';
      tile.label = `${empire.name}'s Citadel`;
      tile.level = empire.buildings.keep.level;
      tile.ownerEmpireId = empire.id;
      tile.ownerAllianceId = null;
    }

    room.empires.set(empire.id, empire);
    room.sessions.set(sessionToken, empire.id);
    this.recalculateEmpireStats(room, empire);

    room.chat.push({
      id: uid('msg'),
      timestamp: Date.now(),
      channel: 'realm',
      allianceId: null,
      senderId: 'system',
      senderName: 'Imperial Herald',
      senderTag: 'REALM',
      text: `${empire.name} raised a fortified Citadel at (${empire.x}, ${empire.y}).`,
    });
    if (room.chat.length > 80) room.chat.shift();

    return { sessionToken, playerEmpireId: empire.id, room };
  }

  public getEmpireBySession(roomId: string, sessionToken: string): { room: RoomState; empire: Empire } | null {
    const cleanRoomId =
      sanitizeText(roomId, 20)
        .toUpperCase()
        .replace(/[^A-Z0-9-]/g, '') || 'VALORIA-1';
    const room = this.rooms.get(cleanRoomId);
    if (!room) return null;
    const empId = room.sessions.get(sessionToken);
    if (!empId) return null;
    const empire = room.empires.get(empId);
    if (!empire) return null;
    return { room, empire };
  }

  public getSnapshot(room: RoomState): RealmSnapshot {
    return {
      roomId: room.roomId,
      serverTime: Date.now(),
      mapSize: MAP_SIZE,
      tiles: room.tiles,
      empires: Array.from(room.empires.values()),
      marches: Array.from(room.marches.values()),
      rallies: Array.from(room.rallies.values()),
      battles: Array.from(room.battles.values()),
      alliances: Array.from(room.alliances.values()),
      chat: room.chat.slice(-50),
      reports: room.reports.slice(-30),
      scoutReports: room.scoutReports.slice(-20),
    };
  }

  public recalculateEmpireStats(room: RoomState, emp: Empire): void {
    const granaryBonus = emp.buildings.granary.level * 8;
    const lumberBonus = emp.buildings.lumberyard.level * 8;
    const foundryBonus = emp.buildings.foundry.level * 7;
    const mintBonus = emp.buildings.treasury.level * 6;

    let ecoMult = emp.empireClass === 'farmer' ? 1.35 : 1.0;
    let goldMult = emp.empireClass === 'trader' ? 1.4 : 1.0;

    for (const tile of room.tiles) {
      const heldByPlayer =
        tile.ownerEmpireId === emp.id ||
        (emp.allianceId && tile.ownerAllianceId === emp.allianceId);
      if (!heldByPlayer) continue;
      if (tile.type === 'IMPERIAL_THRONE') ecoMult += 0.3;
      if (tile.type === 'SANCTUARY' && tile.label.includes('Granary')) ecoMult += 0.3;
      if (tile.type === 'SANCTUARY' && tile.label.includes('Treasury')) goldMult += 0.35;
    }

    emp.productionRates = {
      food: Math.round((9 + granaryBonus) * ecoMult),
      timber: Math.round((9 + lumberBonus) * ecoMult),
      iron: Math.round((7 + foundryBonus) * ecoMult),
      gold: Math.round((6 + mintBonus) * ecoMult * goldMult),
    };

    emp.maxWallHp = 1200 + emp.buildings.keep.level * 600 + emp.buildings.watchtower.level * 220;
    if (emp.wallHp > emp.maxWallHp) emp.wallHp = emp.maxWallHp;

    let buildingPower = 0;
    for (const b of Object.values(emp.buildings)) {
      buildingPower += b.level * 120;
    }
    let techPower = 0;
    for (const lvl of Object.values(emp.research)) {
      techPower += lvl * 180;
    }
    let troopPower = 0;
    for (const t of TROOP_KEYS) {
      troopPower += emp.troops[t] * TROOP_CONFIGS[t].power;
    }
    for (const march of room.marches.values()) {
      if (march.empireId === emp.id) {
        for (const t of TROOP_KEYS) {
          troopPower += march.troops[t] * TROOP_CONFIGS[t].power;
        }
      }
    }
    let heroPower = 0;
    for (const h of Object.values(emp.heroes)) {
      if (h.unlocked) {
        const rarityMult =
          HERO_CONFIGS[h.id].rarity === 'Legendary'
            ? 1.5
            : HERO_CONFIGS[h.id].rarity === 'Epic'
              ? 1.25
              : 1.0;
        heroPower += Math.round((260 + h.level * 170) * rarityMult);
      }
    }
    const dragonPower = 450 + emp.dragon.level * 340;
    emp.powerScore = buildingPower + techPower + troopPower + heroPower + dragonPower;

    const tile = this.getTile(room, emp.x, emp.y);
    if (tile) {
      tile.level = emp.buildings.keep.level;
    }
  }

  // ==========================================================================
  // Player & AI Mutations
  // ==========================================================================

  public upgradeBuilding(room: RoomState, emp: Empire, buildingId: BuildingId): string | null {
    const b = emp.buildings[buildingId];
    const cfg = BUILDING_CONFIGS[buildingId];
    if (!b || !cfg) return 'Unknown building.';
    if (b.upgradingUntil) return `${cfg.name} is already under construction.`;
    if (b.level >= cfg.maxLevel) return `${cfg.name} is already at maximum level.`;
    if (buildingId !== 'keep' && b.level >= emp.buildings.keep.level + 2) {
      return `Upgrade Castle Keep to Lv.${b.level - 1} before raising ${cfg.name} higher.`;
    }

    const cost = getBuildingUpgradeCost(buildingId, b.level);
    if (!hasEnoughResources(emp.resources, cost)) {
      return `Insufficient resources to upgrade ${cfg.name}.`;
    }

    deductResources(emp.resources, cost);
    const secs = getBuildingUpgradeSeconds(buildingId, b.level);
    b.upgradingUntil = Date.now() + secs * 1000;
    return null;
  }

  public instantFinishBuilding(room: RoomState, emp: Empire, buildingId: BuildingId): string | null {
    const b = emp.buildings[buildingId];
    if (!b || !b.upgradingUntil) return 'No active upgrade on that structure.';
    const remainingSec = Math.max(1, Math.ceil((b.upgradingUntil - Date.now()) / 1000));
    const goldCost = Math.max(20, remainingSec * 8);
    if (emp.resources.gold < goldCost) {
      return `Need ${goldCost} Gold to hasten construction.`;
    }
    emp.resources.gold -= goldCost;
    b.upgradingUntil = null;
    b.level += 1;
    if (buildingId === 'keep') {
      emp.wallHp = Math.min(emp.maxWallHp + 600, emp.wallHp + 600);
      emp.scrolls += 1;
    }
    this.recalculateEmpireStats(room, emp);
    return null;
  }

  public trainTroops(room: RoomState, emp: Empire, troopType: TroopType, rawCount: number): string | null {
    const cfg = TROOP_CONFIGS[troopType];
    if (!cfg) return 'Invalid troop unit.';
    const count = Math.floor(Number(rawCount));
    if (!Number.isFinite(count) || count < 1 || count > 200) {
      return 'Train between 1 and 200 units at a time.';
    }

    const cost: ResourceBag = {
      food: cfg.cost.food * count,
      timber: cfg.cost.timber * count,
      iron: cfg.cost.iron * count,
      gold: cfg.cost.gold * count,
    };
    if (!hasEnoughResources(emp.resources, cost)) {
      return `Insufficient resources to train ${count} ${cfg.name}.`;
    }

    deductResources(emp.resources, cost);
    emp.troops[troopType] += count;
    this.recalculateEmpireStats(room, emp);
    return null;
  }

  public researchTech(room: RoomState, emp: Empire, techId: TechId): string | null {
    const cfg = TECH_CONFIGS[techId];
    if (!cfg) return 'Unknown doctrine.';
    if (emp.activeResearch) return 'Another doctrine is already being researched.';
    const currentLevel = emp.research[techId] ?? 0;
    if (currentLevel >= cfg.maxLevel) return `${cfg.name} is mastered.`;

    const cost = getTechCost(techId, currentLevel);
    if (!hasEnoughResources(emp.resources, cost)) {
      return `Insufficient resources to research ${cfg.name}.`;
    }

    deductResources(emp.resources, cost);
    const speedBonus = 1 + emp.buildings.academy.level * 0.06;
    const secs = Math.max(3, Math.round((cfg.baseSeconds * Math.pow(1.25, currentLevel)) / speedBonus));
    emp.activeResearch = {
      techId,
      finishAt: Date.now() + secs * 1000,
    };
    return null;
  }

  public recruitHero(room: RoomState, emp: Empire, heroId: HeroId): string | null {
    const hero = emp.heroes[heroId];
    const cfg = HERO_CONFIGS[heroId];
    if (!hero || !cfg) return 'Unknown Hero Commander.';
    if (hero.unlocked) return `${cfg.name} is already under your banner.`;
    if (emp.buildings.keep.level < cfg.unlockKeepLevel) {
      return `Requires Castle Keep Level ${cfg.unlockKeepLevel} to unlock ${cfg.name}.`;
    }
    if (!hasEnoughResources(emp.resources, cfg.recruitCost)) {
      return `Insufficient resources to recruit ${cfg.name}.`;
    }
    deductResources(emp.resources, cfg.recruitCost);
    hero.unlocked = true;
    this.recalculateEmpireStats(room, emp);
    return null;
  }

  public tavernSummon(room: RoomState, emp: Empire, useScroll: boolean): string | null {
    if (useScroll) {
      if (emp.scrolls < 1) return 'No Recruitment Scrolls available.';
      emp.scrolls -= 1;
    } else {
      const goldCost = 350;
      if (emp.resources.gold < goldCost) return `Need ${goldCost} Gold for a Tavern Summon.`;
      emp.resources.gold -= goldCost;
    }

    const lockedHeroes = HERO_KEYS.filter((id) => !emp.heroes[id].unlocked);
    if (lockedHeroes.length > 0) {
      const picked = lockedHeroes[Math.floor(Math.random() * lockedHeroes.length)];
      emp.heroes[picked].unlocked = true;
      const cfg = HERO_CONFIGS[picked];
      this.recalculateEmpireStats(room, emp);
      if (!emp.isAI) {
        this.listener.onEmpireEvent(room.roomId, emp.id, {
          kind: 'victory',
          title: 'Hero Recruited at The Tavern!',
          detail: `${cfg.name} (${cfg.rarity}) pledged loyalty to your Citadel!`,
        });
      }
    } else {
      emp.medals += 25;
      if (!emp.isAI) {
        this.listener.onEmpireEvent(room.roomId, emp.id, {
          kind: 'info',
          title: 'Tavern Wisdom Medals',
          detail: 'All 9 Heroes are unlocked! Gained +25 Wisdom Medals for Hero promotions.',
        });
      }
    }
    return null;
  }

  public upgradeHero(room: RoomState, emp: Empire, heroId: HeroId): string | null {
    const hero = emp.heroes[heroId];
    const cfg = HERO_CONFIGS[heroId];
    if (!hero || !cfg) return 'Unknown Hero Commander.';
    if (!hero.unlocked) return `Unlock ${cfg.name} first.`;
    if (hero.level >= 20) return `${cfg.name} has reached maximum command rank.`;
    const cost = getHeroUpgradeCost(hero.level);
    if (!hasEnoughResources(emp.resources, cost)) {
      return `Insufficient resources to promote ${cfg.name}.`;
    }
    deductResources(emp.resources, cost);
    hero.level += 1;
    this.recalculateEmpireStats(room, emp);
    return null;
  }

  public chooseClass(room: RoomState, emp: Empire, empireClass: EmpireClass): string | null {
    if (!['farmer', 'raider', 'trader'].includes(empireClass)) {
      return 'Invalid Sovereign Class.';
    }
    emp.empireClass = empireClass;
    this.recalculateEmpireStats(room, emp);
    if (!emp.isAI) {
      this.listener.onEmpireEvent(room.roomId, emp.id, {
        kind: 'info',
        title: 'Sovereign Class Chosen',
        detail: `You embraced the ${empireClass.toUpperCase()} doctrine.`,
      });
    }
    return null;
  }

  public empowerDragon(room: RoomState, emp: Empire): string | null {
    if (emp.dragon.level >= 15) return 'Your War Dragon has reached Elder Sovereign tier.';
    const cost = getDragonEmpowerCost(emp.dragon.level);
    if (!hasEnoughResources(emp.resources, cost)) {
      return 'Insufficient resources to empower the War Dragon.';
    }
    deductResources(emp.resources, cost);
    emp.dragon.level += 1;
    emp.dragon.breathCharge = 100;
    this.recalculateEmpireStats(room, emp);
    return null;
  }

  public switchDragonAspect(room: RoomState, emp: Empire, aspect: DragonAspect): string | null {
    if (aspect !== 'fire' && aspect !== 'ice') return 'Invalid Dragon Aspect.';
    emp.dragon.aspect = aspect;
    emp.dragon.name = aspect === 'ice' ? 'Glacial Frost Wyrm' : 'Obsidian Fire Wyrm';
    this.recalculateEmpireStats(room, emp);
    return null;
  }

  public activateDragonShout(room: RoomState, emp: Empire, shout: DragonShoutType): string | null {
    const now = Date.now();
    if (now < emp.dragon.shoutCooldownUntil) {
      const wait = Math.ceil((emp.dragon.shoutCooldownUntil - now) / 1000);
      return `Dragon Shout recharging (${wait}s remaining).`;
    }
    if (emp.crystals < 10) return 'Requires 10 Dragon Crystals to unleash a Dragon Shout.';
    emp.crystals -= 10;

    const labels: Record<DragonShoutType, string> = {
      wyrmfire_fury: 'Wyrmfire Fury (+25% Legion Attack)',
      glacial_bastion: 'Glacial Bastion (+30% Citadel Defense)',
      sky_terror: 'Sky Terror (+25% March Speed & Crit)',
    };
    emp.dragon.activeShout = {
      type: shout,
      label: labels[shout],
      expiresAt: now + 60000,
    };
    emp.dragon.shoutCooldownUntil = now + 75000;
    if (!emp.isAI) {
      this.listener.onEmpireEvent(room.roomId, emp.id, {
        kind: 'battle',
        title: 'Dragon Shout Unleashed!',
        detail: `${labels[shout]} active for 60 seconds.`,
      });
    }
    return null;
  }

  public claimQuest(room: RoomState, emp: Empire, questId: string): string | null {
    if (emp.claimedQuests.includes(questId)) return 'Quest reward already claimed.';
    const quest = SOVEREIGN_QUESTS.find((q) => q.id === questId);
    if (!quest) return 'Unknown quest.';

    const unlockedCount = HERO_KEYS.filter((h) => emp.heroes[h].unlocked).length;
    let eligible = false;
    if (questId === 'q_keep_2') eligible = emp.buildings.keep.level >= 2;
    else if (questId === 'q_class') eligible = emp.empireClass !== 'none';
    else if (questId === 'q_army_400') eligible = totalTroops(emp.troops) >= 400;
    else if (questId === 'q_dragon_2') eligible = emp.dragon.level >= 2;
    else if (questId === 'q_heroes_3') eligible = unlockedCount >= 3;

    if (!eligible) return 'Quest milestone not yet completed.';

    emp.claimedQuests.push(questId);
    emp.scrolls += quest.scrolls;
    emp.crystals += quest.crystals;
    emp.medals += quest.medals;
    emp.resources.gold += quest.gold;
    this.recalculateEmpireStats(room, emp);

    if (!emp.isAI) {
      this.listener.onEmpireEvent(room.roomId, emp.id, {
        kind: 'victory',
        title: `Quest Complete: ${quest.title}`,
        detail: `Claimed ${quest.rewardText}`,
      });
    }
    return null;
  }

  public dispatchMarch(
    room: RoomState,
    emp: Empire,
    payload: {
      targetX: number;
      targetY: number;
      missionType: MissionType;
      heroId: HeroId | null;
      attachDragon: boolean;
      troops: TroopBag;
    }
  ): string | null {
    const tx = Math.floor(Number(payload.targetX));
    const ty = Math.floor(Number(payload.targetY));
    const tile = this.getTile(room, tx, ty);
    if (!tile) return 'Invalid target coordinates.';
    if (tx === emp.x && ty === emp.y) return 'Cannot march onto your own Citadel.';

    const activeMarchCount = Array.from(room.marches.values()).filter(
      (m) => m.empireId === emp.id
    ).length;
    const maxMarches = 2 + Math.floor(emp.buildings.keep.level / 2);
    if (activeMarchCount >= maxMarches) {
      return `Maximum active marches (${maxMarches}) reached. Upgrade Castle Keep for more slots.`;
    }

    const cleanTroops = emptyTroops();
    if (payload.missionType === 'SCOUT') {
      cleanTroops.cavalry = Math.min(emp.troops.cavalry, 5);
      if (cleanTroops.cavalry === 0 && totalTroops(emp.troops) === 0) {
        return 'Train at least a few troops before sending scouts.';
      }
    } else {
      for (const k of TROOP_KEYS) {
        const req = Math.max(0, Math.floor(Number(payload.troops[k] || 0)));
        if (req > emp.troops[k]) {
          return `Not enough ${TROOP_CONFIGS[k].name} in garrison.`;
        }
        cleanTroops[k] = req;
      }
      if (totalTroops(cleanTroops) < 1) {
        return 'Select at least 1 troop to march.';
      }
    }

    let heroId: HeroId | null = null;
    if (payload.heroId) {
      const hero = emp.heroes[payload.heroId];
      if (!hero || !hero.unlocked) return 'Selected hero is not unlocked.';
      if (hero.assignedMarchId) return `${HERO_CONFIGS[payload.heroId].name} is already commanding a march.`;
      heroId = payload.heroId;
    }

    let dragonAttached = false;
    if (payload.attachDragon) {
      if (emp.dragon.assignedMarchId) return 'Your War Dragon is already deployed on another march.';
      dragonAttached = true;
    }

    for (const k of TROOP_KEYS) {
      emp.troops[k] -= cleanTroops[k];
    }

    const marchId = uid('m');
    if (heroId) emp.heroes[heroId].assignedMarchId = marchId;
    if (dragonAttached) emp.dragon.assignedMarchId = marchId;

    const distance = Math.max(1, dist(emp.x, emp.y, tx, ty));
    let minSpeed = 1.45;
    if (payload.missionType === 'SCOUT') {
      minSpeed = 2.8;
    } else {
      for (const k of TROOP_KEYS) {
        if (cleanTroops[k] > 0) {
          minSpeed = Math.min(minSpeed, TROOP_CONFIGS[k].speed);
        }
      }
    }
    const heroSpeedBonus =
      heroId === 'blackPrince' ? 1.25 : heroId === 'cael' ? 1.2 : 1.0;
    const shoutSpeedBonus =
      emp.dragon.activeShout?.type === 'sky_terror' ? 1.25 : 1.0;
    const techSpeedBonus = 1 + (emp.research.logistics ?? 0) * 0.1;
    const tilesPerSec = 1.65 * minSpeed * heroSpeedBonus * shoutSpeedBonus * techSpeedBonus;
    const travelMs = Math.max(2500, Math.round((distance / tilesPerSec) * 1000));

    const now = Date.now();
    const march: March = {
      id: marchId,
      empireId: emp.id,
      empireName: emp.name,
      bannerColor: emp.bannerColor,
      allianceId: emp.allianceId,
      originX: emp.x,
      originY: emp.y,
      targetX: tx,
      targetY: ty,
      departedAt: now,
      arrivesAt: now + travelMs,
      returning: false,
      missionType: payload.missionType,
      heroId,
      dragonAttached,
      dragonAspect: emp.dragon.aspect,
      troops: cleanTroops,
      cargo: emptyResources(),
      rallyId: null,
    };

    room.marches.set(march.id, march);
    return null;
  }

  public recallMarch(room: RoomState, emp: Empire, marchId: string): string | null {
    const march = room.marches.get(marchId);
    if (!march || march.empireId !== emp.id) return 'March not found.';
    if (march.returning) return 'March is already returning home.';

    const now = Date.now();
    const totalDur = Math.max(1000, march.arrivesAt - march.departedAt);
    const elapsed = Math.min(totalDur, Math.max(200, now - march.departedAt));
    const progress = elapsed / totalDur;
    const curX = march.originX + (march.targetX - march.originX) * progress;
    const curY = march.originY + (march.targetY - march.originY) * progress;

    march.originX = curX;
    march.originY = curY;
    march.targetX = emp.x;
    march.targetY = emp.y;
    march.departedAt = now;
    march.arrivesAt = now + Math.max(1500, Math.round(elapsed));
    march.returning = true;
    return null;
  }

  public createRally(
    room: RoomState,
    emp: Empire,
    payload: {
      targetX: number;
      targetY: number;
      prepSeconds: number;
      heroId: HeroId | null;
      attachDragon: boolean;
      troops: TroopBag;
    }
  ): string | null {
    if (!emp.allianceId) return 'Join or create an Alliance before calling a Rally.';
    const alliance = room.alliances.get(emp.allianceId);
    if (!alliance) return 'Alliance not found.';

    const tx = Math.floor(Number(payload.targetX));
    const ty = Math.floor(Number(payload.targetY));
    const tile = this.getTile(room, tx, ty);
    if (!tile) return 'Invalid target tile.';

    const cleanTroops = emptyTroops();
    for (const k of TROOP_KEYS) {
      const req = Math.max(0, Math.floor(Number(payload.troops[k] || 0)));
      if (req > emp.troops[k]) return `Insufficient ${TROOP_CONFIGS[k].name} for rally.`;
      cleanTroops[k] = req;
    }
    if (totalTroops(cleanTroops) < 10) return 'Commit at least 10 troops to lead an Alliance Rally.';

    let heroId: HeroId | null = null;
    if (payload.heroId) {
      const hero = emp.heroes[payload.heroId];
      if (!hero || !hero.unlocked || hero.assignedMarchId) {
        return 'Hero unavailable for rally.';
      }
      heroId = payload.heroId;
    }

    const rallyId = uid('ral');
    for (const k of TROOP_KEYS) emp.troops[k] -= cleanTroops[k];
    if (heroId) emp.heroes[heroId].assignedMarchId = rallyId;
    const dragonAttached = Boolean(payload.attachDragon && !emp.dragon.assignedMarchId);
    if (dragonAttached) emp.dragon.assignedMarchId = rallyId;

    const prep = [10, 15, 30].includes(payload.prepSeconds) ? payload.prepSeconds : 15;
    const now = Date.now();
    const rally: Rally = {
      id: rallyId,
      allianceId: alliance.id,
      allianceTag: alliance.tag,
      leaderEmpireId: emp.id,
      leaderName: emp.name,
      targetX: tx,
      targetY: ty,
      targetLabel: tile.label,
      createdAt: now,
      launchAt: now + prep * 1000,
      launched: false,
      participants: [
        {
          empireId: emp.id,
          empireName: emp.name,
          heroId,
          dragonAttached,
          troops: cleanTroops,
        },
      ],
    };

    room.rallies.set(rally.id, rally);

    room.chat.push({
      id: uid('msg'),
      timestamp: now,
      channel: 'alliance',
      allianceId: alliance.id,
      senderId: emp.id,
      senderName: emp.name,
      senderTag: alliance.tag,
      text: `Called an Alliance Rally against ${tile.label} (${tx}, ${ty}) — launching in ${prep}s!`,
    });

    for (const memberId of alliance.memberIds) {
      if (memberId === emp.id) continue;
      const ally = room.empires.get(memberId);
      if (!ally || !ally.isAI) continue;
      const commit: TroopBag = {
        infantry: Math.floor(ally.troops.infantry * 0.45),
        cavalry: Math.floor(ally.troops.cavalry * 0.45),
        archers: Math.floor(ally.troops.archers * 0.45),
        siege: Math.floor(ally.troops.siege * 0.45),
      };
      if (totalTroops(commit) >= 15) {
        for (const k of TROOP_KEYS) ally.troops[k] -= commit[k];
        rally.participants.push({
          empireId: ally.id,
          empireName: ally.name,
          heroId: null,
          dragonAttached: false,
          troops: commit,
        });
      }
    }

    return null;
  }

  public joinRally(
    room: RoomState,
    emp: Empire,
    payload: { rallyId: string; heroId: HeroId | null; troops: TroopBag }
  ): string | null {
    const rally = room.rallies.get(payload.rallyId);
    if (!rally || rally.launched) return 'Rally has already departed or expired.';
    if (!emp.allianceId || emp.allianceId !== rally.allianceId) {
      return 'You can only join rallies within your own Alliance.';
    }
    if (rally.participants.some((p) => p.empireId === emp.id)) {
      return 'You have already committed a legion to this Rally.';
    }

    const cleanTroops = emptyTroops();
    for (const k of TROOP_KEYS) {
      const req = Math.max(0, Math.floor(Number(payload.troops[k] || 0)));
      if (req > emp.troops[k]) return `Insufficient ${TROOP_CONFIGS[k].name}.`;
      cleanTroops[k] = req;
    }
    if (totalTroops(cleanTroops) < 5) return 'Commit at least 5 troops to join.';

    for (const k of TROOP_KEYS) emp.troops[k] -= cleanTroops[k];
    rally.participants.push({
      empireId: emp.id,
      empireName: emp.name,
      heroId: null,
      dragonAttached: false,
      troops: cleanTroops,
    });
    return null;
  }

  public castBattleSkill(room: RoomState, emp: Empire, battleId: string, heroId: HeroId): string | null {
    const battle = room.battles.get(battleId);
    if (!battle || battle.resolved) return 'Battle has already concluded.';

    const isAttacker = battle.attacker.empireId === emp.id;
    const isDefender = battle.defender.empireId === emp.id;
    if (!isAttacker && !isDefender) return 'You do not command a side in this battle.';

    const side = isAttacker ? battle.attacker : battle.defender;
    const enemy = isAttacker ? battle.defender : battle.attacker;
    if (!side.heroId || side.heroId !== heroId) {
      return 'That Hero Commander is not leading this battle.';
    }

    const now = Date.now();
    if (now < side.skillCooldownUntil) {
      const wait = Math.ceil((side.skillCooldownUntil - now) / 1000);
      return `Skill on cooldown (${wait}s remaining).`;
    }

    const cfg = HERO_CONFIGS[heroId];
    side.skillCooldownUntil = now + cfg.skillCooldownSeconds * 1000;
    side.skillActiveUntil = now + 5500;

    const dragonMult = 1 + (side.dragonLevel > 0 ? side.dragonLevel * 0.12 : 0);
    const rankScale = 1 + (side.heroLevel - 1) * 0.14;

    if (heroId === 'aldric' || heroId === 'lionheart' || heroId === 'rozen') {
      const healPct = heroId === 'rozen' ? 0.18 : 0.15;
      const healAmount = Math.round(side.maxHp * healPct * rankScale);
      side.hp = Math.min(side.maxHp, side.hp + healAmount);
      if (heroId === 'rozen') {
        const burn = Math.round(280 * rankScale * dragonMult);
        enemy.hp = Math.max(0, enemy.hp - burn);
      }
      battle.logs.push({
        timestamp: now,
        kind: 'skill',
        text: `${cfg.name} invoked ${cfg.skillName} (+${healAmount} Morale & Shielding)!`,
      });
    } else if (heroId === 'seraphina' || heroId === 'ignis') {
      const burst = Math.round((460 + side.dragonLevel * 190) * rankScale * dragonMult);
      enemy.hp = Math.max(0, enemy.hp - burst);
      battle.logs.push({
        timestamp: now,
        kind: 'dragon',
        text: `${cfg.name} unleashed ${cfg.skillName} for ${burst} searing damage!`,
      });
    } else {
      const strike = Math.round(540 * rankScale);
      enemy.hp = Math.max(0, enemy.hp - strike);
      battle.logs.push({
        timestamp: now,
        kind: 'skill',
        text: `${cfg.name} executed ${cfg.skillName}, shattering enemy ranks for ${strike} damage!`,
      });
    }

    if (battle.logs.length > 24) battle.logs.shift();
    return null;
  }

  public createAlliance(
    room: RoomState,
    emp: Empire,
    payload: { name: string; tag: string; motto: string; color: string }
  ): string | null {
    if (emp.allianceId) return 'Leave your current Alliance first.';
    const name = sanitizeText(payload.name, 26);
    const tag = sanitizeText(payload.tag, 4)
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '');
    const motto = sanitizeText(payload.motto, 80) || 'Honor, frost, and dragonfire.';
    if (name.length < 3) return 'Alliance name must be at least 3 characters.';
    if (tag.length < 2) return 'Alliance tag must be 2–4 alphanumeric characters.';

    for (const al of room.alliances.values()) {
      if (al.tag === tag || al.name.toLowerCase() === name.toLowerCase()) {
        return 'An Alliance with that name or tag already exists.';
      }
    }

    const validColor = BANNER_COLORS.some((c) => c.hex === payload.color)
      ? payload.color
      : emp.bannerColor;

    const alliance: Alliance = {
      id: uid('al'),
      name,
      tag,
      motto,
      color: validColor,
      leaderEmpireId: emp.id,
      memberIds: [emp.id],
      territoryCount: 0,
    };

    room.alliances.set(alliance.id, alliance);
    emp.allianceId = alliance.id;
    const tile = this.getTile(room, emp.x, emp.y);
    if (tile) tile.ownerAllianceId = alliance.id;
    this.recalculateTerritoryCounts(room);
    return null;
  }

  public joinAlliance(room: RoomState, emp: Empire, allianceId: string): string | null {
    if (emp.allianceId) return 'Leave your current Alliance first.';
    const alliance = room.alliances.get(allianceId);
    if (!alliance) return 'Alliance not found.';
    alliance.memberIds.push(emp.id);
    emp.allianceId = alliance.id;
    const tile = this.getTile(room, emp.x, emp.y);
    if (tile) tile.ownerAllianceId = alliance.id;
    this.recalculateTerritoryCounts(room);
    return null;
  }

  public leaveAlliance(room: RoomState, emp: Empire): string | null {
    if (!emp.allianceId) return 'You are not in an Alliance.';
    const alliance = room.alliances.get(emp.allianceId);
    if (alliance) {
      alliance.memberIds = alliance.memberIds.filter((id) => id !== emp.id);
      if (alliance.memberIds.length === 0) {
        room.alliances.delete(alliance.id);
      } else if (alliance.leaderEmpireId === emp.id) {
        alliance.leaderEmpireId = alliance.memberIds[0];
      }
    }
    emp.allianceId = null;
    const tile = this.getTile(room, emp.x, emp.y);
    if (tile) tile.ownerAllianceId = null;
    this.recalculateTerritoryCounts(room);
    return null;
  }

  public sendChat(
    room: RoomState,
    emp: Empire,
    payload: { channel: 'realm' | 'alliance'; text: string }
  ): string | null {
    const clean = sanitizeText(payload.text, 220);
    if (!clean) return 'Message cannot be empty.';
    if (payload.channel === 'alliance' && !emp.allianceId) {
      return 'Join an Alliance to send Alliance chat.';
    }
    const al = emp.allianceId ? room.alliances.get(emp.allianceId) : null;
    room.chat.push({
      id: uid('msg'),
      timestamp: Date.now(),
      channel: payload.channel,
      allianceId: payload.channel === 'alliance' ? emp.allianceId : null,
      senderId: emp.id,
      senderName: emp.name,
      senderTag: al ? al.tag : null,
      text: clean,
    });
    if (room.chat.length > 80) room.chat.shift();
    return null;
  }

  // ==========================================================================
  // Simulation Loop (250ms tick)
  // ==========================================================================

  public tickAllRooms(): void {
    const now = Date.now();
    for (const room of this.rooms.values()) {
      const dtSec = Math.min(2, Math.max(0.05, (now - room.lastTickAt) / 1000));
      room.lastTickAt = now;

      this.tickEconomyAndTimers(room, now, dtSec);
      this.tickRallies(room, now);
      this.tickMarches(room, now);

      if (now - room.lastCombatTickAt >= 1000) {
        room.lastCombatTickAt = now;
        this.tickBattles(room, now);
      }

      if (now - room.lastAiTickAt >= 5000) {
        room.lastAiTickAt = now;
        this.tickAiWarlords(room, now);
        this.tickAdminCitadels(room, now);
      }

      this.listener.onBroadcastSnapshot(room.roomId, this.getSnapshot(room));
    }
  }

  private tickEconomyAndTimers(room: RoomState, now: number, dtSec: number): void {
    for (const emp of room.empires.values()) {
      for (const r of RESOURCE_KEYS) {
        emp.resources[r] = Math.min(999999, emp.resources[r] + emp.productionRates[r] * dtSec);
      }

      if (emp.dragon.activeShout && now >= emp.dragon.activeShout.expiresAt) {
        emp.dragon.activeShout = null;
      }

      if (emp.dragon.breathCharge < 100) {
        const chargeRate = 3.5 + emp.buildings.eyrie.level * 0.7;
        emp.dragon.breathCharge = Math.min(100, emp.dragon.breathCharge + chargeRate * dtSec);
      }

      let changed = false;
      for (const b of Object.values(emp.buildings)) {
        if (b.upgradingUntil && now >= b.upgradingUntil) {
          b.upgradingUntil = null;
          b.level += 1;
          changed = true;
          if (b.id === 'keep' && !emp.isAI) {
            emp.scrolls += 1;
            emp.crystals += 10;
          }
          if (!emp.isAI) {
            this.listener.onEmpireEvent(room.roomId, emp.id, {
              kind: 'info',
              title: 'Construction Complete',
              detail: `${BUILDING_CONFIGS[b.id].name} reached Level ${b.level}.`,
            });
          }
        }
      }

      if (emp.activeResearch && now >= emp.activeResearch.finishAt) {
        const techId = emp.activeResearch.techId;
        emp.activeResearch = null;
        emp.research[techId] = (emp.research[techId] ?? 0) + 1;
        changed = true;
        if (!emp.isAI) {
          this.listener.onEmpireEvent(room.roomId, emp.id, {
            kind: 'info',
            title: 'Doctrine Mastered',
            detail: `${TECH_CONFIGS[techId].name} is now Level ${emp.research[techId]}.`,
          });
        }
      }

      if (changed) {
        this.recalculateEmpireStats(room, emp);
      }
    }
  }

  private tickRallies(room: RoomState, now: number): void {
    for (const rally of room.rallies.values()) {
      if (rally.launched || now < rally.launchAt) continue;
      rally.launched = true;

      const leader = room.empires.get(rally.leaderEmpireId);
      if (!leader) continue;

      const combinedTroops = emptyTroops();
      let leadHero: HeroId | null = null;
      let leadDragon = false;
      for (const p of rally.participants) {
        for (const k of TROOP_KEYS) combinedTroops[k] += p.troops[k];
        if (p.empireId === leader.id) {
          leadHero = p.heroId;
          leadDragon = p.dragonAttached;
        }
      }

      const distance = Math.max(1, dist(leader.x, leader.y, rally.targetX, rally.targetY));
      const travelMs = Math.max(3000, Math.round((distance / 1.65) * 1000));

      const marchId = uid('m');
      if (leadHero && leader.heroes[leadHero]) leader.heroes[leadHero].assignedMarchId = marchId;
      if (leadDragon) leader.dragon.assignedMarchId = marchId;

      const march: March = {
        id: marchId,
        empireId: leader.id,
        empireName: `[${rally.allianceTag}] ${leader.name} (Rally)`,
        bannerColor: leader.bannerColor,
        allianceId: rally.allianceId,
        originX: leader.x,
        originY: leader.y,
        targetX: rally.targetX,
        targetY: rally.targetY,
        departedAt: now,
        arrivesAt: now + travelMs,
        returning: false,
        missionType: 'RALLY_STRIKE',
        heroId: leadHero,
        dragonAttached: leadDragon,
        dragonAspect: leader.dragon.aspect,
        troops: combinedTroops,
        cargo: emptyResources(),
        rallyId: rally.id,
      };
      room.marches.set(march.id, march);
    }
  }

  private tickMarches(room: RoomState, now: number): void {
    for (const march of Array.from(room.marches.values())) {
      if (now < march.arrivesAt) continue;

      const emp = room.empires.get(march.empireId);
      if (march.returning) {
        if (emp) {
          for (const k of TROOP_KEYS) emp.troops[k] += march.troops[k];
          addResources(emp.resources, march.cargo);
          if (march.heroId && emp.heroes[march.heroId]?.assignedMarchId === march.id) {
            emp.heroes[march.heroId].assignedMarchId = null;
          }
          if (march.dragonAttached && emp.dragon.assignedMarchId === march.id) {
            emp.dragon.assignedMarchId = null;
          }
          this.recalculateEmpireStats(room, emp);
          const hasCargo = RESOURCE_KEYS.some((r) => march.cargo[r] > 0);
          if (!emp.isAI && hasCargo) {
            this.listener.onEmpireEvent(room.roomId, emp.id, {
              kind: 'info',
              title: 'Legion Returned',
              detail: `Brought back ${Math.round(march.cargo.food)}F · ${Math.round(march.cargo.timber)}T · ${Math.round(march.cargo.iron)}I · ${Math.round(march.cargo.gold)}G.`,
            });
          }
        }
        room.marches.delete(march.id);
        continue;
      }

      const tile = this.getTile(room, march.targetX, march.targetY);
      if (!tile || !emp) {
        this.reverseMarch(march, emp, now);
        continue;
      }

      if (march.missionType === 'SCOUT') {
        this.resolveScoutArrival(room, emp, march, tile, now);
        continue;
      }

      if (march.missionType === 'GATHER') {
        this.resolveGatherArrival(room, emp, march, tile, now);
        continue;
      }

      if (march.missionType === 'REINFORCE') {
        this.resolveReinforceArrival(room, emp, march, tile, now);
        continue;
      }

      this.resolveAttackArrival(room, emp, march, tile, now);
    }
  }

  private reverseMarch(march: March, emp: Empire | undefined, now: number): void {
    const dur = Math.max(2000, march.arrivesAt - march.departedAt);
    march.originX = march.targetX;
    march.originY = march.targetY;
    march.targetX = emp ? emp.x : march.originX;
    march.targetY = emp ? emp.y : march.originY;
    march.departedAt = now;
    march.arrivesAt = now + dur;
    march.returning = true;
  }

  private resolveScoutArrival(
    room: RoomState,
    emp: Empire,
    march: March,
    tile: MapTile,
    now: number
  ): void {
    const targetEmp = tile.ownerEmpireId ? room.empires.get(tile.ownerEmpireId) : null;
    const report: ScoutReport = {
      id: uid('sct'),
      timestamp: now,
      viewerEmpireId: emp.id,
      targetX: tile.x,
      targetY: tile.y,
      targetName: targetEmp ? targetEmp.name : tile.label,
      wallHp: targetEmp ? Math.round(targetEmp.wallHp) : 0,
      resources: targetEmp ? { ...targetEmp.resources } : emptyResources(),
      troops: targetEmp ? { ...targetEmp.troops } : { ...tile.garrison },
      dragonLevel: targetEmp ? targetEmp.dragon.level : 0,
    };
    room.scoutReports.push(report);
    if (room.scoutReports.length > 30) room.scoutReports.shift();
    if (!emp.isAI) {
      this.listener.onEmpireEvent(room.roomId, emp.id, {
        kind: 'info',
        title: 'Scout Report Ready',
        detail: `Reconnaissance completed on ${report.targetName} (${tile.x}, ${tile.y}).`,
      });
    }
    this.reverseMarch(march, emp, now);
  }

  private resolveGatherArrival(
    room: RoomState,
    emp: Empire,
    march: March,
    tile: MapTile,
    now: number
  ): void {
    const isResourceNode =
      tile.type === 'FARM_NODE' ||
      tile.type === 'TIMBER_NODE' ||
      tile.type === 'IRON_NODE' ||
      tile.type === 'GOLD_NODE';

    if (isResourceNode && tile.resourceRemaining > 0) {
      let carryCap = 0;
      for (const k of TROOP_KEYS) carryCap += march.troops[k] * TROOP_CONFIGS[k].carry;
      const classMult = emp.empireClass === 'farmer' ? 1.25 : 1.0;
      const gatherMult = (1 + (emp.research.logistics ?? 0) * 0.1) * classMult;
      const harvest = Math.min(tile.resourceRemaining, Math.round(carryCap * gatherMult));
      tile.resourceRemaining -= harvest;

      if (tile.type === 'FARM_NODE') march.cargo.food += harvest;
      if (tile.type === 'TIMBER_NODE') march.cargo.timber += harvest;
      if (tile.type === 'IRON_NODE') march.cargo.iron += harvest;
      if (tile.type === 'GOLD_NODE') march.cargo.gold += harvest;

      if (tile.resourceRemaining <= 0) {
        tile.resourceRemaining = 700 + tile.level * 500;
      }
    }
    this.reverseMarch(march, emp, now);
  }

  private resolveReinforceArrival(
    room: RoomState,
    emp: Empire,
    march: March,
    tile: MapTile,
    now: number
  ): void {
    const sameAlliance =
      tile.ownerEmpireId === emp.id ||
      (emp.allianceId && tile.ownerAllianceId === emp.allianceId);
    if (sameAlliance && tile.type === 'CITADEL' && tile.ownerEmpireId) {
      const targetEmp = room.empires.get(tile.ownerEmpireId);
      if (targetEmp) {
        for (const k of TROOP_KEYS) targetEmp.troops[k] += march.troops[k];
        this.recalculateEmpireStats(room, targetEmp);
        march.troops = emptyTroops();
      }
    } else if (sameAlliance && (tile.type === 'SANCTUARY' || tile.type === 'IMPERIAL_THRONE')) {
      for (const k of TROOP_KEYS) tile.garrison[k] += march.troops[k];
      march.troops = emptyTroops();
    }
    this.reverseMarch(march, emp, now);
  }

  private computeLegionMaxHp(troops: TroopBag, extraArmorBonus = 0): number {
    let hp = 0;
    for (const k of TROOP_KEYS) {
      hp += troops[k] * TROOP_CONFIGS[k].hp;
    }
    return Math.max(100, Math.round(hp * (1 + extraArmorBonus)));
  }

  private resolveAttackArrival(
    room: RoomState,
    attackerEmp: Empire,
    march: March,
    tile: MapTile,
    now: number
  ): void {
    if (
      tile.ownerEmpireId === attackerEmp.id ||
      (attackerEmp.allianceId && tile.ownerAllianceId === attackerEmp.allianceId)
    ) {
      this.reverseMarch(march, attackerEmp, now);
      return;
    }

    const defenderEmp = tile.ownerEmpireId ? room.empires.get(tile.ownerEmpireId) : null;
    const defenderTroops = defenderEmp
      ? { ...defenderEmp.troops }
      : { ...tile.garrison };

    if (totalTroops(defenderTroops) <= 0 && !defenderEmp) {
      tile.ownerEmpireId = attackerEmp.id;
      tile.ownerAllianceId = attackerEmp.allianceId;
      this.recalculateTerritoryCounts(room);
      this.recalculateEmpireStats(room, attackerEmp);
      this.reverseMarch(march, attackerEmp, now);
      return;
    }

    if (defenderEmp) {
      defenderEmp.troops = emptyTroops();
    } else {
      tile.garrison = emptyTroops();
    }

    const attackerTag = attackerEmp.allianceId
      ? room.alliances.get(attackerEmp.allianceId)?.tag ?? null
      : null;
    const defenderTag =
      defenderEmp?.allianceId
        ? room.alliances.get(defenderEmp.allianceId)?.tag ?? null
        : tile.ownerAllianceId
          ? room.alliances.get(tile.ownerAllianceId)?.tag ?? null
          : null;

    const atkHeroCfg = march.heroId ? HERO_CONFIGS[march.heroId] : HERO_CONFIGS.aldric;
    const atkHeroLvl = march.heroId ? attackerEmp.heroes[march.heroId]?.level ?? 1 : 1;

    let defHeroId: HeroId | null = null;
    let defHeroLvl = 1;
    if (defenderEmp) {
      for (const h of Object.values(defenderEmp.heroes)) {
        if (h.unlocked && !h.assignedMarchId) {
          defHeroId = h.id;
          defHeroLvl = h.level;
          break;
        }
      }
    }
    const defHeroCfg = defHeroId ? HERO_CONFIGS[defHeroId] : HERO_CONFIGS.aldric;

    const atkHp = this.computeLegionMaxHp(march.troops);
    const wallBonus = defenderEmp ? Math.min(0.45, defenderEmp.wallHp / 10000) : 0.15;
    const defShoutBonus =
      defenderEmp?.dragon.activeShout?.type === 'glacial_bastion' ? 0.3 : 0;
    const defHp = this.computeLegionMaxHp(defenderTroops, wallBonus + defShoutBonus);

    const battle: ActiveBattle = {
      id: uid('bat'),
      x: tile.x,
      y: tile.y,
      locationLabel: tile.label,
      startedAt: now,
      round: 0,
      attacker: {
        empireId: attackerEmp.id,
        name: march.empireName,
        bannerColor: attackerEmp.bannerColor,
        allianceTag: attackerTag,
        heroId: march.heroId ?? 'aldric',
        heroLevel: atkHeroLvl,
        dragonLevel: march.dragonAttached ? attackerEmp.dragon.level : 0,
        dragonAspect: attackerEmp.dragon.aspect,
        skillCooldownUntil: 0,
        skillActiveUntil: 0,
        skillName: atkHeroCfg.skillName,
        initialTroops: { ...march.troops },
        currentTroops: { ...march.troops },
        hp: atkHp,
        maxHp: atkHp,
      },
      defender: {
        empireId: defenderEmp ? defenderEmp.id : 'neutral_guard',
        name: defenderEmp ? defenderEmp.name : `${tile.label} Garrison`,
        bannerColor: defenderEmp ? defenderEmp.bannerColor : '#94A3B8',
        allianceTag: defenderTag,
        heroId: defHeroId,
        heroLevel: defHeroLvl,
        dragonLevel: defenderEmp && !defenderEmp.dragon.assignedMarchId ? defenderEmp.dragon.level : 0,
        dragonAspect: defenderEmp ? defenderEmp.dragon.aspect : 'ice',
        skillCooldownUntil: 0,
        skillActiveUntil: 0,
        skillName: defHeroCfg.skillName,
        initialTroops: { ...defenderTroops },
        currentTroops: { ...defenderTroops },
        hp: defHp,
        maxHp: defHp,
      },
      logs: [
        {
          timestamp: now,
          kind: 'clash',
          text: `${march.empireName} engaged ${defenderEmp ? defenderEmp.name : tile.label} at (${tile.x}, ${tile.y})!`,
        },
      ],
      resolved: false,
      winnerSide: null,
    };

    room.battles.set(battle.id, battle);
    room.marches.delete(march.id);
    if (march.heroId && attackerEmp.heroes[march.heroId]?.assignedMarchId === march.id) {
      attackerEmp.heroes[march.heroId].assignedMarchId = null;
    }
    if (march.dragonAttached && attackerEmp.dragon.assignedMarchId === march.id) {
      attackerEmp.dragon.assignedMarchId = null;
    }

    if (!attackerEmp.isAI) {
      this.listener.onEmpireEvent(room.roomId, attackerEmp.id, {
        kind: 'battle',
        title: 'Battle Engaged',
        detail: `Your legion clashed at ${tile.label}! Open Live Battle Command to cast Hero Skills.`,
      });
    }
    if (defenderEmp && !defenderEmp.isAI) {
      this.listener.onEmpireEvent(room.roomId, defenderEmp.id, {
        kind: 'warning',
        title: 'Citadel Under Attack!',
        detail: `${attackerEmp.name} is besieging your walls!`,
      });
    }
  }

  private computeSideDps(
    room: RoomState,
    side: ActiveBattle['attacker'],
    opp: ActiveBattle['attacker'],
    isAttackingTile: boolean,
    now: number
  ): number {
    let raw = 0;
    const emp = room.empires.get(side.empireId);
    const totalOpp = Math.max(1, totalTroops(opp.currentTroops));

    for (const k of TROOP_KEYS) {
      const count = side.currentTroops[k];
      if (count <= 0) continue;
      let unitAtk = TROOP_CONFIGS[k].attack;

      if (k === 'infantry') {
        const oppCavShare = opp.currentTroops.cavalry / totalOpp;
        unitAtk *= 1 + oppCavShare * 0.35;
        if (emp) unitAtk *= 1 + (emp.research.phalanx ?? 0) * 0.08;
      } else if (k === 'cavalry') {
        const oppArchShare = opp.currentTroops.archers / totalOpp;
        unitAtk *= 1 + oppArchShare * 0.35;
        if (emp) unitAtk *= 1 + (emp.research.stirrups ?? 0) * 0.08;
      } else if (k === 'archers') {
        const oppInfShare = opp.currentTroops.infantry / totalOpp;
        unitAtk *= 1 + oppInfShare * 0.35;
        if (emp) unitAtk *= 1 + (emp.research.bodkin ?? 0) * 0.09;
      } else if (k === 'siege') {
        if (isAttackingTile) unitAtk *= 1.6;
        if (emp) unitAtk *= 1 + (emp.research.siegecraft ?? 0) * 0.12;
      }

      raw += count * unitAtk * 0.22;
    }

    const heroBonus = 1 + side.heroLevel * 0.06;
    const dragonBonus = 1 + side.dragonLevel * 0.08;
    const classBonus = emp?.empireClass === 'raider' ? 1.2 : 1.0;
    const shoutBonus = emp?.dragon.activeShout?.type === 'wyrmfire_fury' ? 1.25 : 1.0;

    let skillActiveMult = 1;
    if (now < opp.skillActiveUntil && (opp.heroId === 'aldric' || opp.heroId === 'lionheart')) {
      skillActiveMult *= 0.55;
    }

    return Math.max(35, Math.round(raw * heroBonus * dragonBonus * classBonus * shoutBonus * skillActiveMult));
  }

  private tickBattles(room: RoomState, now: number): void {
    for (const battle of Array.from(room.battles.values())) {
      if (battle.resolved) {
        if (now - battle.startedAt > 120000) {
          room.battles.delete(battle.id);
        }
        continue;
      }

      battle.round += 1;
      const atkDmg = this.computeSideDps(room, battle.attacker, battle.defender, true, now);
      const defDmg = this.computeSideDps(room, battle.defender, battle.attacker, false, now);

      battle.defender.hp = Math.max(0, battle.defender.hp - atkDmg);
      battle.attacker.hp = Math.max(0, battle.attacker.hp - defDmg);

      if (battle.round % 4 === 0 && battle.attacker.dragonLevel > 0) {
        const breath = 150 + battle.attacker.dragonLevel * 65;
        battle.defender.hp = Math.max(0, battle.defender.hp - breath);
        const wyrmTitle =
          battle.attacker.dragonAspect === 'ice' ? 'Glacial Frost Wyrm' : 'Obsidian Fire Wyrm';
        battle.logs.push({
          timestamp: now,
          kind: 'dragon',
          text: `${wyrmTitle} unleashed ${
            battle.attacker.dragonAspect === 'ice' ? 'Frost Breath' : 'Wyrmfire'
          } for ${breath} damage!`,
        });
      }

      const atkRatio = battle.attacker.hp / Math.max(1, battle.attacker.maxHp);
      const defRatio = battle.defender.hp / Math.max(1, battle.defender.maxHp);
      for (const k of TROOP_KEYS) {
        battle.attacker.currentTroops[k] = Math.round(battle.attacker.initialTroops[k] * atkRatio);
        battle.defender.currentTroops[k] = Math.round(battle.defender.initialTroops[k] * defRatio);
      }

      if (battle.round % 2 === 1) {
        battle.logs.push({
          timestamp: now,
          kind: 'clash',
          text: `Round ${battle.round}: Attackers dealt ${atkDmg} dmg · Defenders dealt ${defDmg} dmg.`,
        });
      }
      if (battle.logs.length > 24) battle.logs.shift();

      const defEmp = room.empires.get(battle.defender.empireId);
      if (defEmp?.isAI && battle.defender.heroId && now >= battle.defender.skillCooldownUntil) {
        this.castBattleSkill(room, defEmp, battle.id, battle.defender.heroId);
      }

      if (battle.defender.hp <= 0 || battle.attacker.hp <= 0) {
        this.concludeBattle(room, battle, now);
      }
    }
  }

  private concludeBattle(room: RoomState, battle: ActiveBattle, now: number): void {
    battle.resolved = true;
    const attackerWon = battle.defender.hp <= 0 && battle.attacker.hp > 0;
    battle.winnerSide = attackerWon ? 'attacker' : 'defender';

    const atkEmp = room.empires.get(battle.attacker.empireId);
    const defEmp = room.empires.get(battle.defender.empireId);
    const tile = this.getTile(room, battle.x, battle.y);

    const atkLosses = emptyTroops();
    const defLosses = emptyTroops();
    for (const k of TROOP_KEYS) {
      atkLosses[k] = Math.max(0, battle.attacker.initialTroops[k] - battle.attacker.currentTroops[k]);
      defLosses[k] = Math.max(0, battle.defender.initialTroops[k] - battle.defender.currentTroops[k]);
    }

    const loot = emptyResources();
    let territoryCaptured = false;

    if (attackerWon && atkEmp) {
      atkEmp.kills += totalTroops(defLosses);
      atkEmp.crystals += 8;
      atkEmp.medals += 5;
      for (const k of TROOP_KEYS) atkEmp.troops[k] += battle.attacker.currentTroops[k];

      if (defEmp) {
        const raidPct = atkEmp.empireClass === 'raider' ? 0.3 : 0.22;
        for (const r of RESOURCE_KEYS) {
          const stolen = Math.round(defEmp.resources[r] * raidPct);
          defEmp.resources[r] -= stolen;
          loot[r] = stolen;
        }
        addResources(atkEmp.resources, loot);
        defEmp.wallHp = Math.max(200, Math.round(defEmp.wallHp * 0.65));
      } else if (tile && (tile.type === 'SANCTUARY' || tile.type === 'IMPERIAL_THRONE')) {
        tile.ownerEmpireId = atkEmp.id;
        tile.ownerAllianceId = atkEmp.allianceId;
        tile.garrison = { infantry: 40, cavalry: 25, archers: 35, siege: 0 };
        territoryCaptured = true;
        atkEmp.scrolls += 1;
        this.recalculateTerritoryCounts(room);

        room.chat.push({
          id: uid('msg'),
          timestamp: now,
          channel: 'realm',
          allianceId: null,
          senderId: 'system',
          senderName: 'Imperial Herald',
          senderTag: 'CONQUEST',
          text: `${atkEmp.name} conquered ${tile.label} at (${tile.x}, ${tile.y})!`,
        });
      }
    } else if (defEmp) {
      defEmp.kills += totalTroops(atkLosses);
      for (const k of TROOP_KEYS) defEmp.troops[k] += battle.defender.currentTroops[k];
    } else if (tile) {
      for (const k of TROOP_KEYS) tile.garrison[k] += battle.defender.currentTroops[k];
    }

    if (atkEmp) this.recalculateEmpireStats(room, atkEmp);
    if (defEmp) this.recalculateEmpireStats(room, defEmp);

    battle.logs.push({
      timestamp: now,
      kind: 'victory',
      text: attackerWon
        ? `Victory! ${battle.attacker.name} shattered the defense at ${battle.locationLabel}.`
        : `Defense Held! ${battle.defender.name} repelled the assault.`,
    });

    const report: BattleReport = {
      id: uid('rep'),
      timestamp: now,
      x: battle.x,
      y: battle.y,
      locationLabel: battle.locationLabel,
      attackerId: battle.attacker.empireId,
      attackerName: battle.attacker.name,
      defenderId: battle.defender.empireId,
      defenderName: battle.defender.name,
      winnerSide: battle.winnerSide,
      attackerLosses: atkLosses,
      defenderLosses: defLosses,
      loot,
      territoryCaptured,
      summary: attackerWon
        ? `${battle.attacker.name} defeated ${battle.defender.name} at ${battle.locationLabel}.`
        : `${battle.defender.name} successfully defended ${battle.locationLabel}.`,
    };

    room.reports.push(report);
    if (room.reports.length > 40) room.reports.shift();

    if (atkEmp && !atkEmp.isAI) {
      this.listener.onEmpireEvent(room.roomId, atkEmp.id, {
        kind: attackerWon ? 'victory' : 'warning',
        title: attackerWon ? 'Battle Victory' : 'Legion Defeated',
        detail: report.summary,
      });
    }
    if (defEmp && !defEmp.isAI) {
      this.listener.onEmpireEvent(room.roomId, defEmp.id, {
        kind: !attackerWon ? 'victory' : 'warning',
        title: !attackerWon ? 'Citadel Defended' : 'Walls Breached',
        detail: report.summary,
      });
    }

    setTimeout(() => {
      room.battles.delete(battle.id);
    }, 6000);
  }

  private recalculateTerritoryCounts(room: RoomState): void {
    for (const al of room.alliances.values()) {
      al.territoryCount = 0;
    }
    for (const tile of room.tiles) {
      if (
        tile.ownerAllianceId &&
        (tile.type === 'SANCTUARY' || tile.type === 'IMPERIAL_THRONE' || tile.type === 'CITADEL')
      ) {
        const al = room.alliances.get(tile.ownerAllianceId);
        if (al) al.territoryCount += 1;
      }
    }
  }

  private tickAiWarlords(room: RoomState, now: number): void {
    const aiEmpires = Array.from(room.empires.values()).filter((e) => e.isAI);
    if (aiEmpires.length === 0) return;

    for (const ai of aiEmpires) {
      const candidates: BuildingId[] = ['granary', 'lumberyard', 'foundry', 'treasury', 'keep', 'barracks'];
      const pickB = candidates[Math.floor(Math.random() * candidates.length)];
      if (ai.buildings[pickB].level < 6 && !ai.buildings[pickB].upgradingUntil) {
        this.upgradeBuilding(room, ai, pickB);
      }

      if (totalTroops(ai.troops) < 550) {
        const tPick = TROOP_KEYS[Math.floor(Math.random() * TROOP_KEYS.length)];
        this.trainTroops(room, ai, tPick, 15);
      }

      const activeMarches = Array.from(room.marches.values()).filter((m) => m.empireId === ai.id).length;
      if (activeMarches >= 1 || totalTroops(ai.troops) < 80) continue;

      const roll = Math.random();
      if (roll < 0.62) {
        const resourceTiles = room.tiles.filter(
          (t) =>
            t.type === 'FARM_NODE' ||
            t.type === 'TIMBER_NODE' ||
            t.type === 'IRON_NODE' ||
            t.type === 'GOLD_NODE'
        );
        if (resourceTiles.length > 0) {
          const target = resourceTiles[Math.floor(Math.random() * resourceTiles.length)];
          this.dispatchMarch(room, ai, {
            targetX: target.x,
            targetY: target.y,
            missionType: 'GATHER',
            heroId: null,
            attachDragon: false,
            troops: {
              infantry: Math.floor(ai.troops.infantry * 0.35),
              cavalry: Math.floor(ai.troops.cavalry * 0.35),
              archers: 0,
              siege: 0,
            },
          });
        }
      } else if (roll < 0.85 && now - room.createdAt > 25000) {
        const sanctuaries = room.tiles.filter(
          (t) => t.type === 'SANCTUARY' && t.ownerAllianceId !== ai.allianceId
        );
        if (sanctuaries.length > 0) {
          const target = sanctuaries[Math.floor(Math.random() * sanctuaries.length)];
          this.dispatchMarch(room, ai, {
            targetX: target.x,
            targetY: target.y,
            missionType: 'ATTACK',
            heroId: ai.heroes.aldric.unlocked && !ai.heroes.aldric.assignedMarchId ? 'aldric' : null,
            attachDragon: !ai.dragon.assignedMarchId,
            troops: {
              infantry: Math.floor(ai.troops.infantry * 0.55),
              cavalry: Math.floor(ai.troops.cavalry * 0.55),
              archers: Math.floor(ai.troops.archers * 0.55),
              siege: Math.floor(ai.troops.siege * 0.5),
            },
          });
        }
      }
    }
  }

  public toggleAutoPilot(room: RoomState, emp: Empire, enabled: boolean): string | null {
    if (!emp.isAdminEmpire) return 'Auto-Pilot automation is exclusive to the Sovereign Admin Citadel.';
    emp.autoPilot = Boolean(enabled);
    emp.lastAutoAction = emp.autoPilot ? 'Auto-Pilot Engaged' : 'Manual Sovereign Control';
    return null;
  }

  private tickAdminCitadels(room: RoomState, now: number): void {
    for (const emp of room.empires.values()) {
      if (!emp.isAdminEmpire || !emp.autoPilot) continue;
      this.runAdminAutoPilotStep(room, emp, now);
    }
  }

  public runAdminAutoPilotStep(room: RoomState, emp: Empire, now = Date.now()): string {
    const actionsTaken: string[] = [];

    if (emp.empireClass === 'none') {
      emp.empireClass = 'raider';
      actionsTaken.push('Set Raider Doctrine');
    }

    // 1. Repair defenses if damaged & trigger Glacial Bastion if besieged
    if (emp.wallHp < emp.maxWallHp) {
      emp.wallHp = Math.min(emp.maxWallHp, emp.wallHp + 200);
      actionsTaken.push('Repaired Citadel Walls');
    }
    const underSiege = Array.from(room.battles.values()).some(
      (b) => !b.resolved && b.defender.empireId === emp.id
    );
    if (underSiege && now >= emp.dragon.shoutCooldownUntil && emp.crystals >= 10) {
      this.activateDragonShout(room, emp, 'glacial_bastion');
      actionsTaken.push('Activated Glacial Bastion Defense');
    }

    // 2. Auto-upgrade buildings (Keep, Economy, Defense, Military, Academy)
    const buildOrder: BuildingId[] = [
      'keep',
      'granary',
      'lumberyard',
      'foundry',
      'treasury',
      'watchtower',
      'academy',
      'barracks',
      'stables',
      'archery',
      'eyrie',
      'tavern',
    ];
    for (const bId of buildOrder) {
      const b = emp.buildings[bId];
      if (!b.upgradingUntil && b.level < 12) {
        const err = this.upgradeBuilding(room, emp, bId);
        if (!err) {
          actionsTaken.push(`Upgrading ${BUILDING_CONFIGS[bId].name}`);
          break;
        }
      }
    }

    // 3. Auto-research Academy doctrines
    if (!emp.activeResearch) {
      for (const tId of TECH_KEYS) {
        if ((emp.research[tId] ?? 0) < TECH_CONFIGS[tId].maxLevel) {
          const err = this.researchTech(room, emp, tId);
          if (!err) {
            actionsTaken.push(`Researching ${TECH_CONFIGS[tId].name}`);
            break;
          }
        }
      }
    }

    // 4. Auto-train balanced garrison defense
    if (totalTroops(emp.troops) < 1600) {
      const minTroop = TROOP_KEYS.reduce((best, cur) =>
        emp.troops[cur] < emp.troops[best] ? cur : best
      , 'infantry' as TroopType);
      const err = this.trainTroops(room, emp, minTroop, 25);
      if (!err) {
        actionsTaken.push(`Trained 25 ${TROOP_CONFIGS[minTroop].name}`);
      }
    }

    // 5. Auto-empower War Dragon & Tavern Summon when scrolls available
    if (emp.dragon.level < 10) {
      const err = this.empowerDragon(room, emp);
      if (!err) actionsTaken.push(`Empowered Wyrm to Tier ${emp.dragon.level}`);
    }
    if (emp.scrolls >= 1) {
      const hasLocked = HERO_KEYS.some((id) => !emp.heroes[id].unlocked);
      if (hasLocked) {
        const err = this.tavernSummon(room, emp, true);
        if (!err) actionsTaken.push('Tavern Summoned Hero');
      }
    }

    // 6. Auto-dispatch up to 2 gathering marches to nearby Resource Veins
    const activeMarches = Array.from(room.marches.values()).filter((m) => m.empireId === emp.id).length;
    if (activeMarches < 2 && totalTroops(emp.troops) >= 160) {
      const veins = room.tiles
        .filter(
          (t) =>
            t.type === 'FARM_NODE' ||
            t.type === 'TIMBER_NODE' ||
            t.type === 'IRON_NODE' ||
            t.type === 'GOLD_NODE'
        )
        .sort((a, b) => dist(emp.x, emp.y, a.x, a.y) - dist(emp.x, emp.y, b.x, b.y));
      if (veins.length > 0) {
        const target = veins[Math.floor(Math.random() * Math.min(8, veins.length))];
        const err = this.dispatchMarch(room, emp, {
          targetX: target.x,
          targetY: target.y,
          missionType: 'GATHER',
          heroId: null,
          attachDragon: false,
          troops: {
            infantry: Math.min(emp.troops.infantry, 40),
            cavalry: Math.min(emp.troops.cavalry, 35),
            archers: 0,
            siege: 0,
          },
        });
        if (!err) {
          actionsTaken.push(`Gathering ${target.label} (${target.x},${target.y})`);
        }
      }
    }

    if (actionsTaken.length > 0) {
      emp.lastAutoAction = actionsTaken.slice(0, 2).join(' · ');
    } else {
      emp.lastAutoAction = 'Patrolling & Accumulating Supplies';
    }
    this.recalculateEmpireStats(room, emp);
    return emp.lastAutoAction;
  }

  // ==========================================================================
  // Admin Panel Monitoring & Manipulation APIs
  // ==========================================================================

  public getAdminOverview(requestedRoomId?: string) {
    const summaries = this.getRoomSummaries();
    const targetRoomId =
      requestedRoomId && this.rooms.has(requestedRoomId)
        ? requestedRoomId
        : summaries[0]?.roomId || 'VALORIA-1';
    const room = this.getOrCreateRoom(targetRoomId);
    const empires = Array.from(room.empires.values()).map((emp) => ({
      id: emp.id,
      uid: emp.uid ?? null,
      name: emp.name,
      bannerColor: emp.bannerColor,
      isAI: emp.isAI,
      isAdminEmpire: Boolean(emp.isAdminEmpire),
      autoPilot: Boolean(emp.autoPilot),
      lastAutoAction: emp.lastAutoAction ?? '',
      x: emp.x,
      y: emp.y,
      empireClass: emp.empireClass,
      keepLevel: emp.buildings.keep.level,
      powerScore: emp.powerScore,
      kills: emp.kills,
      wallHp: Math.round(emp.wallHp),
      maxWallHp: emp.maxWallHp,
      scrolls: emp.scrolls,
      crystals: emp.crystals,
      medals: emp.medals,
      dragonLevel: emp.dragon.level,
      dragonAspect: emp.dragon.aspect,
      resources: { ...emp.resources },
      troops: { ...emp.troops },
      unlockedHeroes: HERO_KEYS.filter((h) => emp.heroes[h].unlocked).length,
      allianceTag: emp.allianceId ? room.alliances.get(emp.allianceId)?.tag ?? null : null,
    }));

    return {
      rooms: summaries,
      roomId: room.roomId,
      mapSize: MAP_SIZE,
      activeBattles: Array.from(room.battles.values()).filter((b) => !b.resolved).length,
      activeMarches: room.marches.size,
      alliances: Array.from(room.alliances.values()),
      empires,
      recentReports: room.reports.slice(-10).reverse(),
    };
  }

  public adminModifyEmpire(
    roomId: string,
    empireId: string,
    mutation: AdminEmpireMutation
  ): { error?: string; empire?: Empire } {
    const cleanRoomId =
      sanitizeText(roomId, 20)
        .toUpperCase()
        .replace(/[^A-Z0-9-]/g, '') || 'VALORIA-1';
    const room = this.rooms.get(cleanRoomId);
    if (!room) return { error: 'Realm room not found.' };
    const emp = room.empires.get(empireId);
    if (!emp) return { error: 'Empire not found in room.' };

    if (mutation.addResources) {
      for (const r of RESOURCE_KEYS) {
        const val = Number(mutation.addResources[r] || 0);
        if (Number.isFinite(val)) {
          emp.resources[r] = Math.max(0, Math.min(99999999, emp.resources[r] + val));
        }
      }
    }
    if (mutation.setResources) {
      for (const r of RESOURCE_KEYS) {
        if (mutation.setResources[r] !== undefined) {
          const val = Number(mutation.setResources[r]);
          if (Number.isFinite(val)) {
            emp.resources[r] = Math.max(0, Math.min(99999999, val));
          }
        }
      }
    }
    if (typeof mutation.addScrolls === 'number' && Number.isFinite(mutation.addScrolls)) {
      emp.scrolls = Math.max(0, Math.floor(emp.scrolls + mutation.addScrolls));
    }
    if (typeof mutation.addCrystals === 'number' && Number.isFinite(mutation.addCrystals)) {
      emp.crystals = Math.max(0, Math.floor(emp.crystals + mutation.addCrystals));
    }
    if (typeof mutation.addMedals === 'number' && Number.isFinite(mutation.addMedals)) {
      emp.medals = Math.max(0, Math.floor(emp.medals + mutation.addMedals));
    }
    if (mutation.addTroops) {
      for (const t of TROOP_KEYS) {
        const val = Number(mutation.addTroops[t] || 0);
        if (Number.isFinite(val)) {
          emp.troops[t] = Math.max(0, Math.floor(emp.troops[t] + val));
        }
      }
    }
    if (mutation.setTroops) {
      for (const t of TROOP_KEYS) {
        if (mutation.setTroops[t] !== undefined) {
          const val = Number(mutation.setTroops[t]);
          if (Number.isFinite(val)) {
            emp.troops[t] = Math.max(0, Math.floor(val));
          }
        }
      }
    }
    if (typeof mutation.keepLevel === 'number' && Number.isFinite(mutation.keepLevel)) {
      emp.buildings.keep.level = Math.max(1, Math.min(25, Math.floor(mutation.keepLevel)));
      emp.buildings.keep.upgradingUntil = null;
    }
    if (typeof mutation.dragonLevel === 'number' && Number.isFinite(mutation.dragonLevel)) {
      emp.dragon.level = Math.max(1, Math.min(15, Math.floor(mutation.dragonLevel)));
    }
    if (mutation.dragonAspect === 'fire' || mutation.dragonAspect === 'ice') {
      emp.dragon.aspect = mutation.dragonAspect;
      emp.dragon.name = mutation.dragonAspect === 'ice' ? 'Glacial Frost Wyrm' : 'Obsidian Fire Wyrm';
    }
    if (mutation.unlockAllHeroes) {
      for (const hId of HERO_KEYS) {
        emp.heroes[hId].unlocked = true;
      }
    }
    if (mutation.repairWalls) {
      this.recalculateEmpireStats(room, emp);
      emp.wallHp = emp.maxWallHp;
    }
    if (typeof mutation.autoPilot === 'boolean') {
      emp.autoPilot = mutation.autoPilot;
      emp.lastAutoAction = mutation.autoPilot ? 'Auto-Pilot Enabled by Admin' : 'Manual Mode';
    }
    if (mutation.triggerAutoStep) {
      this.runAdminAutoPilotStep(room, emp, Date.now());
    }

    this.recalculateEmpireStats(room, emp);
    this.listener.onBroadcastSnapshot(room.roomId, this.getSnapshot(room));
    return { empire: emp };
  }

  public getEmpireBriefingContext(roomId: string, empireId: string): string | null {
    const cleanRoomId =
      sanitizeText(roomId, 20)
        .toUpperCase()
        .replace(/[^A-Z0-9-]/g, '') || 'VALORIA-1';
    const room = this.rooms.get(cleanRoomId);
    if (!room) return null;
    const emp = room.empires.get(empireId);
    if (!emp) return null;

    const unlockedHeroes = HERO_KEYS.filter((h) => emp.heroes[h].unlocked).map(
      (h) => `${HERO_CONFIGS[h].name} (Lv.${emp.heroes[h].level}, ${HERO_CONFIGS[h].rarity})`
    );
    const nearbyRivals = Array.from(room.empires.values())
      .filter((o) => o.id !== emp.id)
      .map((o) => ({
        name: o.name,
        isAI: o.isAI,
        dist: Math.round(dist(emp.x, emp.y, o.x, o.y)),
        power: o.powerScore,
      }))
      .sort((a, b) => a.dist - b.dist)
      .slice(0, 4);

    return JSON.stringify({
      empireName: emp.name,
      coords: [emp.x, emp.y],
      empireClass: emp.empireClass,
      keepLevel: emp.buildings.keep.level,
      powerScore: emp.powerScore,
      resources: emp.resources,
      productionRates: emp.productionRates,
      troops: emp.troops,
      dragon: { level: emp.dragon.level, aspect: emp.dragon.aspect },
      unlockedHeroes,
      research: emp.research,
      nearbyRivals,
      activeBattles: Array.from(room.battles.values()).filter((b) => !b.resolved).length,
    });
  }
}
