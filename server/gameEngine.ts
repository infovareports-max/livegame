import crypto from 'crypto';
import {
  ActiveBattle,
  ActiveWeatherZone,
  AdminEmpireMutation,
  Alliance,
  BANNER_COLORS,
  BattleReport,
  BountyContract,
  BUILDING_CONFIGS,
  BuildingId,
  ChatMessage,
  CITADEL_GRID_SIZE,
  CitadelSlotCoord,
  createDefaultDailyQuests,
  DAILY_QUESTS,
  DailyQuestMetricKey,
  DEFAULT_BUILDING_LAYOUT,
  DragonAspect,
  DragonShoutType,
  EmperorDecree,
  Empire,
  EmpireClass,
  getBuildingUpgradeCost,
  getBuildingUpgradeSeconds,
  getDailyDateKey,
  getDragonEmpowerCost,
  getGearCraftCost,
  getHeroStarPromoteCost,
  getHeroUpgradeCost,
  getTechCost,
  getTradeExchangeRatio,
  HERO_CONFIGS,
  HeroId,
  HeroRarity,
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
  SHOP_ITEMS,
  ShopItemId,
  SOVEREIGN_QUESTS,
  STARTING_DIAMONDS,
  TAVERN_PITY_LIMIT,
  TavernSummonResult,
  TECH_CONFIGS,
  TechId,
  THRONE_COORD,
  TileType,
  totalTroops,
  TradeOffer,
  TRAP_CONFIGS,
  TROOP_CONFIGS,
  TroopBag,
  TroopType,
  VictoryCelebration,
  WallTrapBag,
  WorldBoss,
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
  lastWorldTickAt: number;
  aiBatchCursor: number;
  tiles: Map<string, MapTile>; // Sparse spatial tiles keyed by "x,y"
  empires: Map<string, Empire>;
  sessions: Map<string, string>;
  marches: Map<string, March>;
  rallies: Map<string, Rally>;
  battles: Map<string, ActiveBattle>;
  alliances: Map<string, Alliance>;
  tradeOffers: Map<string, TradeOffer>;
  worldBosses: Map<string, WorldBoss>;
  weatherZones: ActiveWeatherZone[];
  bounties: Map<string, BountyContract>;
  activeDecree: EmperorDecree | null;
  chat: ChatMessage[];
  reports: BattleReport[];
  scoutReports: ScoutReport[];
}

export interface DispatchListener {
  onBroadcastSnapshot: (roomId: string, snapshot: RealmSnapshot) => void;
  onEmpireEvent: (
    roomId: string,
    empireId: string,
    event: {
      kind: 'info' | 'warning' | 'battle' | 'victory';
      title: string;
      detail: string;
      celebration?: VictoryCelebration;
      summonResult?: TavernSummonResult;
    }
  ) => void;
}

function tileKey(x: number, y: number): string {
  return `${x},${y}`;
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
      const throne = this.getTile(room, THRONE_COORD, THRONE_COORD);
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
    const room: RoomState = {
      roomId: cleanId,
      createdAt: now,
      lastTickAt: now,
      lastCombatTickAt: now,
      lastAiTickAt: now,
      lastWorldTickAt: now,
      aiBatchCursor: 0,
      tiles: new Map<string, MapTile>(),
      empires: new Map(),
      sessions: new Map(),
      marches: new Map(),
      rallies: new Map(),
      battles: new Map(),
      alliances: new Map(),
      tradeOffers: new Map(),
      worldBosses: new Map(),
      weatherZones: [],
      bounties: new Map(),
      activeDecree: null,
      chat: [],
      reports: [],
      scoutReports: [],
    };

    this.populateMapFeatures(room);
    this.seedAiWarlords(room);
    this.seedWorldBossesAndWeather(room);
    this.seedInitialTradeOffers(room);
    this.rooms.set(cleanId, room);
    return room;
  }

  private getTile(room: RoomState, x: number, y: number): MapTile | undefined {
    if (x < 0 || y < 0 || x >= MAP_SIZE || y >= MAP_SIZE) return undefined;
    return room.tiles.get(tileKey(x, y));
  }

  private getTileOrPlains(room: RoomState, x: number, y: number): MapTile | undefined {
    if (x < 0 || y < 0 || x >= MAP_SIZE || y >= MAP_SIZE) return undefined;
    const existing = room.tiles.get(tileKey(x, y));
    if (existing) return existing;
    return {
      x,
      y,
      type: 'PLAINS',
      label: `Sector (${x}m, ${y}m)`,
      level: 1,
      ownerEmpireId: null,
      ownerAllianceId: null,
      resourceRemaining: 0,
      garrison: emptyTroops(),
    };
  }

  private setTile(room: RoomState, tile: MapTile): void {
    room.tiles.set(tileKey(tile.x, tile.y), tile);
  }

  private populateMapFeatures(room: RoomState): void {
    this.setTile(room, {
      x: THRONE_COORD,
      y: THRONE_COORD,
      type: 'IMPERIAL_THRONE',
      label: 'Imperial Throne of Ice & Fire',
      level: 15,
      ownerEmpireId: null,
      ownerAllianceId: null,
      resourceRemaining: 0,
      garrison: { infantry: 420, cavalry: 280, archers: 300, siege: 100 },
      buffText: '+30% All Resource Output & Emperor Decrees',
    });

    // 12 Ancient Sanctuaries spread across the 1 km x 1 km Ice & Fire realm
    const sanctuaries: Array<{ x: number; y: number; label: string; buffText: string }> = [
      { x: 240, y: 240, label: 'Frostpeak Citadel', buffText: '+20% Glacial Defense & Armor' },
      { x: 760, y: 240, label: 'Wyrmfire Altar', buffText: '+25% Dragon & Hero Skill Fury' },
      { x: 240, y: 760, label: 'Sovereign Granary Keep', buffText: '+30% Empire Resource Yield' },
      { x: 760, y: 760, label: 'Ironbound Bastion', buffText: '+20% Legion Attack Power' },
      { x: 500, y: 180, label: 'Northwatch Stronghold', buffText: '+18% March & Rally Speed' },
      { x: 500, y: 820, label: 'Sunstone Treasury', buffText: '+35% Gold & Crystal Output' },
      { x: 180, y: 500, label: 'Emerald Rampart', buffText: '+20% Cavalry & Gather Yield' },
      { x: 820, y: 500, label: 'Obsidian Spire', buffText: '+25% Siege & Archer Power' },
      { x: 370, y: 370, label: 'Glacier Gate', buffText: '+15% All Garrison Defense' },
      { x: 630, y: 370, label: 'Cinder Bastion', buffText: '+18% Fire Wyrm Fury' },
      { x: 370, y: 630, label: 'Verdant Keep', buffText: '+20% Harvest Yield' },
      { x: 630, y: 630, label: 'Valyrian Vault', buffText: '+25% Gold Minting' },
    ];
    for (const s of sanctuaries) {
      this.setTile(room, {
        x: s.x,
        y: s.y,
        type: 'SANCTUARY',
        label: s.label,
        level: 8,
        ownerEmpireId: null,
        ownerAllianceId: null,
        resourceRemaining: 0,
        garrison: { infantry: 140, cavalry: 95, archers: 115, siege: 30 },
        buffText: s.buffText,
      });
    }

    // 4 Grand Trade Outposts radiating from the Heartland
    const outposts = [
      { x: 360, y: 500, label: 'Westgate Trade Bazaar' },
      { x: 640, y: 500, label: 'Ashport Caravan Hub' },
      { x: 500, y: 360, label: 'Frostbridge Exchange' },
      { x: 500, y: 640, label: 'Goldcrown Caravanserai' },
    ];
    for (const o of outposts) {
      this.setTile(room, {
        x: o.x,
        y: o.y,
        type: 'TRADE_OUTPOST',
        label: o.label,
        level: 6,
        ownerEmpireId: null,
        ownerAllianceId: null,
        resourceRemaining: 0,
        garrison: { infantry: 80, cavalry: 60, archers: 60, siege: 10 },
        buffText: 'Realm Market Hub · +15% Caravan Gold',
      });
    }

    // 180 Rich Resource Veins distributed across 1000x1000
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
    while (placed < 180 && attempts < 2400) {
      attempts++;
      const x = 40 + Math.floor(nextRand() * (MAP_SIZE - 80));
      const y = 40 + Math.floor(nextRand() * (MAP_SIZE - 80));
      if (this.getTile(room, x, y)) continue;
      if (dist(x, y, THRONE_COORD, THRONE_COORD) < 35) continue;

      let nearLandmark = false;
      for (const t of room.tiles.values()) {
        if (dist(x, y, t.x, t.y) < 22) {
          nearLandmark = true;
          break;
        }
      }
      if (nearLandmark) continue;

      const spec = nodeTypes[placed % nodeTypes.length];
      const d = dist(x, y, THRONE_COORD, THRONE_COORD);
      const level = Math.min(8, Math.max(1, Math.round(9 - d / 75)));
      this.setTile(room, {
        x,
        y,
        type: spec.type,
        label: `${spec.label} Lv.${level}`,
        level,
        ownerEmpireId: null,
        ownerAllianceId: null,
        resourceRemaining: 1400 + level * 900,
        garrison: emptyTroops(),
      });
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

    const dawnAlliance: Alliance = {
      id: uid('al'),
      name: 'Silver Dawn',
      tag: 'DAWN',
      motto: 'Merchants, knights, and sky-wyrms in covenant.',
      color: '#3B82F6',
      leaderEmpireId: '',
      memberIds: [],
      territoryCount: 0,
    };

    room.alliances.set(ironAlliance.id, ironAlliance);
    room.alliances.set(ashAlliance.id, ashAlliance);
    room.alliances.set(vanguardAlliance.id, vanguardAlliance);
    room.alliances.set(dawnAlliance.id, dawnAlliance);

    const alliancesList = [ironAlliance, ashAlliance, vanguardAlliance, dawnAlliance];
    const botNames = [
      'Lord Malakor', 'Duchess Vespera', 'Sir Mordred', 'Warchief Kaelen',
      'Baroness Lyra', 'General Ignar', 'Sir Gareth', 'Lady Astrid',
      'Count Orlov', 'Magister Thalor', 'Duke Fenris', 'Valkyrie Isolde',
      'Jarlsen Frost', 'Commander Raze', 'Lady Evelyn', 'Lord Draven',
      'Marshal Torin', 'Highlord Vance', 'Baroness Nyx', 'Sir Cassian',
      'Warden Solis', 'Lady Freyja', 'Lord Zephyr', 'Captain Roland',
      'Archduke Cinder', 'Dame Ravenna', 'Warlord Thrain', 'Marquis Alaric',
    ];

    // Seed 28 AI Warlords across the 1 km x 1 km map
    let seed = 9191;
    const nextRand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    for (let i = 0; i < botNames.length; i++) {
      const alliance = alliancesList[i % alliancesList.length];
      const angle = (i / botNames.length) * Math.PI * 2 + nextRand() * 0.28;
      const radius = 150 + (i % 4) * 85 + Math.floor(nextRand() * 45);
      let bx = Math.max(70, Math.min(MAP_SIZE - 70, Math.round(THRONE_COORD + Math.cos(angle) * radius)));
      let by = Math.max(70, Math.min(MAP_SIZE - 70, Math.round(THRONE_COORD + Math.sin(angle) * radius)));

      while (this.getTile(room, bx, by)) {
        bx = Math.max(70, Math.min(MAP_SIZE - 70, bx + 18));
        by = Math.max(70, Math.min(MAP_SIZE - 70, by + 14));
      }

      const powerTier = (i % 3) + 1;
      const emp = this.createEmpireObject({
        id: uid('emp'),
        name: botNames[i],
        bannerColor: alliance.color,
        isAI: true,
        x: bx,
        y: by,
        allianceId: alliance.id,
        starterTier: powerTier,
      });
      if (i % 5 === 0) {
        emp.shieldUntil = Date.now() + 2 * 3600 * 1000;
      }

      this.setTile(room, {
        x: emp.x,
        y: emp.y,
        type: 'CITADEL',
        label: `${emp.name}'s Citadel`,
        level: emp.buildings.keep.level,
        ownerEmpireId: emp.id,
        ownerAllianceId: emp.allianceId,
        resourceRemaining: 0,
        garrison: emptyTroops(),
      });

      if (!alliance.leaderEmpireId) {
        alliance.leaderEmpireId = emp.id;
      }
      alliance.memberIds.push(emp.id);
      room.empires.set(emp.id, emp);
      this.recalculateEmpireStats(room, emp);
    }

    // Spawn the Dedicated Autonomous Admin Citadel near the Imperial Heartlands
    const adminCitadel = this.createEmpireObject({
      id: 'admin_sovereign',
      name: 'Sovereign Citadel',
      bannerColor: '#D4AF37',
      isAI: false,
      x: 560,
      y: 560,
      allianceId: null,
      starterTier: 3,
    });
    adminCitadel.isAdminEmpire = true;
    adminCitadel.autoPilot = true;
    adminCitadel.empireClass = 'raider';
    adminCitadel.diamonds = 5000;
    adminCitadel.resources = { food: 6500, timber: 6500, iron: 6000, gold: 5500 };
    adminCitadel.scrolls = 5;
    adminCitadel.crystals = 140;
    adminCitadel.medals = 90;
    adminCitadel.dragon.level = 3;
    adminCitadel.dragon.name = 'Obsidian Sovereign Wyrm';
    adminCitadel.heroes.seraphina.unlocked = true;
    adminCitadel.heroes.lionheart.unlocked = true;
    adminCitadel.troops = { infantry: 320, cavalry: 220, archers: 240, siege: 60 };
    adminCitadel.lastAutoAction = 'Autonomous Garrison Initialized';

    this.setTile(room, {
      x: adminCitadel.x,
      y: adminCitadel.y,
      type: 'CITADEL',
      label: `${adminCitadel.name} (Admin)`,
      level: adminCitadel.buildings.keep.level,
      ownerEmpireId: adminCitadel.id,
      ownerAllianceId: null,
      resourceRemaining: 0,
      garrison: emptyTroops(),
      buffText: 'Automated Sovereign Admin Citadel',
    });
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
      text: 'The 1 km × 1 km (1000×1000) 3D Realm of Ice & Fire has awakened with 28 Warlords, Trade Outposts, World Boss Dragons, and 1,000 Starting Diamonds!',
    });
  }

  private seedWorldBossesAndWeather(room: RoomState): void {
    const now = Date.now();
    const bossSpecs: Array<{ name: string; aspect: DragonAspect; x: number; y: number; level: number }> = [
      { name: 'Glacial Leviathan Skadi', aspect: 'ice', x: 290, y: 210, level: 8 },
      { name: 'Volcanic Dreadwing Balerion', aspect: 'fire', x: 720, y: 290, level: 10 },
      { name: 'Obsidian Elder Vaelor', aspect: 'fire', x: 710, y: 710, level: 12 },
      { name: 'Rimefrost Hydra Boreas', aspect: 'ice', x: 260, y: 690, level: 9 },
    ];
    for (const b of bossSpecs) {
      const maxHp = 4500 + b.level * 1200;
      const boss: WorldBoss = {
        id: uid('boss'),
        name: b.name,
        aspect: b.aspect,
        x: b.x,
        y: b.y,
        hp: maxHp,
        maxHp,
        level: b.level,
        rewardDiamonds: 45 + b.level * 4,
        rewardRelicShards: 4 + Math.floor(b.level / 2),
        spawnedAt: now,
      };
      room.worldBosses.set(boss.id, boss);
    }

    room.weatherZones = [
      {
        id: uid('wx'),
        kind: 'frost_blizzard',
        label: 'Northern Frost Blizzard',
        x: 280,
        y: 260,
        radius: 110,
        expiresAt: now + 240000,
      },
      {
        id: uid('wx'),
        kind: 'ashfire_storm',
        label: 'Ashen Wyrmfire Tempest',
        x: 730,
        y: 620,
        radius: 115,
        expiresAt: now + 240000,
      },
      {
        id: uid('wx'),
        kind: 'frost_blizzard',
        label: 'Heartland Rime Front',
        x: 420,
        y: 380,
        radius: 85,
        expiresAt: now + 180000,
      },
    ];
  }

  private seedInitialTradeOffers(room: RoomState): void {
    const bots = Array.from(room.empires.values()).filter((e) => e.isAI).slice(0, 4);
    const pairs: Array<{ off: ResourceType; offAmt: number; want: ResourceType; wantAmt: number }> = [
      { off: 'iron', offAmt: 800, want: 'food', wantAmt: 750 },
      { off: 'timber', offAmt: 1000, want: 'gold', wantAmt: 620 },
      { off: 'gold', offAmt: 600, want: 'iron', wantAmt: 850 },
      { off: 'food', offAmt: 1200, want: 'timber', wantAmt: 950 },
    ];
    bots.forEach((bot, idx) => {
      const p = pairs[idx % pairs.length];
      const offer: TradeOffer = {
        id: uid('trd'),
        sellerEmpireId: bot.id,
        sellerName: bot.name,
        sellerX: bot.x,
        sellerY: bot.y,
        offerResource: p.off,
        offerAmount: p.offAmt,
        wantResource: p.want,
        wantAmount: p.wantAmt,
        createdAt: Date.now(),
      };
      room.tradeOffers.set(offer.id, offer);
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

    const heroes = {} as Empire['heroes'];
    for (const hId of HERO_KEYS) {
      heroes[hId] = {
        id: hId,
        unlocked: hId === 'aldric' || (opts.isAI && (hId === 'seraphina' || hId === 'blackPrince' || hId === 'lyra')),
        level: 1,
        xp: 0,
        cards: hId === 'aldric' ? 5 : 0,
        stars: 1,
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

    const buildingLayout = {} as Record<BuildingId, CitadelSlotCoord>;
    for (const key of BUILDING_KEYS) {
      buildingLayout[key] = { ...DEFAULT_BUILDING_LAYOUT[key] };
    }

    return {
      id: opts.id,
      name: opts.name,
      bannerColor: opts.bannerColor,
      isAI: opts.isAI,
      x: opts.x,
      y: opts.y,
      empireClass: opts.isAI ? 'raider' : 'none',
      resources: { food: 1800, timber: 1800, iron: 1400, gold: 1200 },
      productionRates: { food: 16, timber: 16, iron: 13, gold: 10 },
      diamonds: opts.isAI ? 200 : STARTING_DIAMONDS,
      starterDiamondsGranted: true,
      shieldUntil: 0,
      inventory: {
        targetedTeleports: opts.isAI ? 0 : 1,
        randomTeleports: opts.isAI ? 0 : 2,
        shields8h: opts.isAI ? 0 : 1,
        shields24h: 0,
        speedups: opts.isAI ? 0 : 2,
      },
      scrolls: opts.isAI ? 0 : 3,
      crystals: opts.isAI ? 20 : 40,
      medals: opts.isAI ? 10 : 25,
      relicShards: opts.isAI ? 2 : 4,
      honorPoints: 0,
      bossDamageTotal: 0,
      buildings,
      buildingLayout,
      research,
      activeResearch: null,
      troops,
      woundedTroops: emptyTroops(),
      wallTraps: { caltrops: opts.isAI ? lvl * 8 : 10, fireOil: opts.isAI ? lvl * 4 : 5, ballistae: 0 },
      forgedGear: { weaponLevel: 0, armorLevel: 0, relicLevel: 0 },
      heroes,
      tavernPity: 0,
      dragon: {
        name: opts.isAI ? 'Ashfang Wyrm' : 'Frostfire Wyrm',
        aspect: opts.x < 500 && opts.y < 500 ? 'ice' : 'fire',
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
      dailyQuests: createDefaultDailyQuests(getDailyDateKey()),
      lastUpdated: Date.now(),
    };
  }

  private findFreeSpawnCoordinate(room: RoomState, minClearance = 24): { x: number; y: number } {
    for (let attempt = 0; attempt < 600; attempt++) {
      const x = 70 + Math.floor(Math.random() * (MAP_SIZE - 140));
      const y = 70 + Math.floor(Math.random() * (MAP_SIZE - 140));
      if (this.getTile(room, x, y)) continue;
      if (dist(x, y, THRONE_COORD, THRONE_COORD) < 48) continue;

      let tooClose = false;
      for (const emp of room.empires.values()) {
        if (dist(x, y, emp.x, emp.y) < minClearance) {
          tooClose = true;
          break;
        }
      }
      if (tooClose) continue;
      for (const t of room.tiles.values()) {
        if (t.type !== 'CITADEL' && dist(x, y, t.x, t.y) < 10) {
          tooClose = true;
          break;
        }
      }
      if (!tooClose) return { x, y };
    }
    return { x: 220, y: 500 };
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
    if (saved.woundedTroops) {
      emp.woundedTroops = {
        infantry: Math.max(0, Math.floor(Number(saved.woundedTroops.infantry || 0))),
        cavalry: Math.max(0, Math.floor(Number(saved.woundedTroops.cavalry || 0))),
        archers: Math.max(0, Math.floor(Number(saved.woundedTroops.archers || 0))),
        siege: Math.max(0, Math.floor(Number(saved.woundedTroops.siege || 0))),
      };
    }
    if (saved.wallTraps) {
      emp.wallTraps = {
        caltrops: Math.max(0, Math.floor(Number(saved.wallTraps.caltrops || 0))),
        fireOil: Math.max(0, Math.floor(Number(saved.wallTraps.fireOil || 0))),
        ballistae: Math.max(0, Math.floor(Number(saved.wallTraps.ballistae || 0))),
      };
    }
    if (saved.inventory) {
      emp.inventory = {
        targetedTeleports: Math.max(0, Math.floor(Number(saved.inventory.targetedTeleports ?? 1))),
        randomTeleports: Math.max(0, Math.floor(Number(saved.inventory.randomTeleports ?? 2))),
        shields8h: Math.max(0, Math.floor(Number(saved.inventory.shields8h ?? 1))),
        shields24h: Math.max(0, Math.floor(Number(saved.inventory.shields24h ?? 0))),
        speedups: Math.max(0, Math.floor(Number(saved.inventory.speedups ?? 2))),
      };
    }
    if (saved.forgedGear) {
      emp.forgedGear = {
        weaponLevel: Math.max(0, Math.min(10, Math.floor(Number(saved.forgedGear.weaponLevel || 0)))),
        armorLevel: Math.max(0, Math.min(10, Math.floor(Number(saved.forgedGear.armorLevel || 0)))),
        relicLevel: Math.max(0, Math.min(10, Math.floor(Number(saved.forgedGear.relicLevel || 0)))),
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
    if (saved.heroCards && typeof saved.heroCards === 'object') {
      for (const hId of HERO_KEYS) {
        const rawCards = Number(saved.heroCards[hId] ?? emp.heroes[hId].cards);
        if (Number.isFinite(rawCards)) {
          emp.heroes[hId].cards = Math.max(0, Math.min(999, Math.floor(rawCards)));
        }
      }
    }
    if (saved.heroStars && typeof saved.heroStars === 'object') {
      for (const hId of HERO_KEYS) {
        const rawStars = Number(saved.heroStars[hId] ?? emp.heroes[hId].stars);
        if (Number.isFinite(rawStars)) {
          emp.heroes[hId].stars = Math.max(1, Math.min(5, Math.floor(rawStars)));
        }
      }
    }
    if (typeof saved.tavernPity === 'number' && Number.isFinite(saved.tavernPity)) {
      emp.tavernPity = Math.max(0, Math.min(TAVERN_PITY_LIMIT, Math.floor(saved.tavernPity)));
    }
    if (saved.buildingLayout) {
      for (const key of BUILDING_KEYS) {
        const slot = saved.buildingLayout[key];
        if (
          slot &&
          typeof slot.gx === 'number' &&
          typeof slot.gy === 'number' &&
          Number.isFinite(slot.gx) &&
          Number.isFinite(slot.gy)
        ) {
          emp.buildingLayout[key] = {
            gx: Math.max(0, Math.min(CITADEL_GRID_SIZE - 1, Math.floor(slot.gx))),
            gy: Math.max(0, Math.min(CITADEL_GRID_SIZE - 1, Math.floor(slot.gy))),
          };
        }
      }
    }
    if (Array.isArray(saved.claimedQuests)) {
      emp.claimedQuests = saved.claimedQuests.slice(0, 20);
    }
    if (saved.dailyQuests) {
      const today = getDailyDateKey();
      if (saved.dailyQuests.dateKey === today) {
        emp.dailyQuests = {
          dateKey: today,
          upgradesCompleted: Math.max(0, Math.floor(Number(saved.dailyQuests.upgradesCompleted || 0))),
          troopsTrained: Math.max(0, Math.floor(Number(saved.dailyQuests.troopsTrained || 0))),
          marchesSent: Math.max(0, Math.floor(Number(saved.dailyQuests.marchesSent || 0))),
          resourcesGathered: Math.max(0, Math.floor(Number(saved.dailyQuests.resourcesGathered || 0))),
          bossOrPvpBattles: Math.max(0, Math.floor(Number(saved.dailyQuests.bossOrPvpBattles || 0))),
          tradeActions: Math.max(0, Math.floor(Number(saved.dailyQuests.tradeActions || 0))),
          claimedIds: Array.isArray(saved.dailyQuests.claimedIds)
            ? saved.dailyQuests.claimedIds.slice(0, 10)
            : [],
        };
      } else {
        emp.dailyQuests = createDefaultDailyQuests(today);
      }
    }

    const granted = Boolean(saved.starterDiamondsGranted);
    const baseDiamonds = Math.max(0, Math.floor(Number(saved.diamonds ?? 0)));
    emp.diamonds = granted ? baseDiamonds : Math.max(STARTING_DIAMONDS, baseDiamonds + STARTING_DIAMONDS);
    emp.starterDiamondsGranted = true;
    emp.shieldUntil = Math.max(0, Math.floor(Number(saved.shieldUntil ?? 0)));

    emp.scrolls = Math.max(0, Math.floor(Number(saved.scrolls ?? emp.scrolls)));
    emp.crystals = Math.max(0, Math.floor(Number(saved.crystals ?? emp.crystals)));
    emp.medals = Math.max(0, Math.floor(Number(saved.medals ?? emp.medals)));
    emp.relicShards = Math.max(0, Math.floor(Number(saved.relicShards ?? emp.relicShards)));
    emp.honorPoints = Math.max(0, Math.floor(Number(saved.honorPoints ?? emp.honorPoints)));
    emp.bossDamageTotal = Math.max(0, Math.floor(Number(saved.bossDamageTotal ?? emp.bossDamageTotal)));
    emp.kills = Math.max(0, Math.floor(Number(saved.kills ?? emp.kills)));
    emp.dragon.level = Math.max(1, Math.min(15, Math.floor(Number(saved.dragonLevel || 1))));
    emp.dragon.aspect = saved.dragonAspect === 'ice' ? 'ice' : 'fire';
    emp.dragon.name = emp.dragon.aspect === 'ice' ? 'Glacial Frost Wyrm' : 'Obsidian Fire Wyrm';
  }

  private ensureDailyQuestsCurrent(emp: Empire, now = Date.now()): void {
    const today = getDailyDateKey(now);
    if (!emp.dailyQuests || emp.dailyQuests.dateKey !== today) {
      emp.dailyQuests = createDefaultDailyQuests(today);
    }
  }

  private incrementDailyMetric(emp: Empire, key: DailyQuestMetricKey, delta = 1): void {
    if (emp.isAI || delta <= 0) return;
    this.ensureDailyQuestsCurrent(emp);
    emp.dailyQuests[key] = Math.max(0, Math.floor((emp.dailyQuests[key] || 0) + delta));
  }

  private isCoordinateFreeForCitadel(room: RoomState, x: number, y: number, selfId: string): boolean {
    if (!Number.isFinite(x) || !Number.isFinite(y) || x < 8 || y < 8 || x >= MAP_SIZE - 8 || y >= MAP_SIZE - 8) {
      return false;
    }
    if (dist(x, y, THRONE_COORD, THRONE_COORD) < 22) return false;
    const tile = this.getTile(room, x, y);
    if (tile && tile.ownerEmpireId !== selfId) return false;
    for (const other of room.empires.values()) {
      if (other.id !== selfId && dist(x, y, other.x, other.y) < 8) return false;
    }
    return true;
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

    if (payload.claimAdminCitadel) {
      const adminEmp = room.empires.get('admin_sovereign');
      if (adminEmp) {
        const sessionToken = crypto.randomBytes(24).toString('hex');
        const wasBoundToUid = Boolean(adminEmp.uid);
        if (payload.firebaseUid) adminEmp.uid = payload.firebaseUid;
        if (payload.savedProfile && !wasBoundToUid) {
          this.applySavedProfile(adminEmp, payload.savedProfile);
          const sx = Math.floor(Number(payload.savedProfile.mapX));
          const sy = Math.floor(Number(payload.savedProfile.mapY));
          if (
            Number.isFinite(sx) &&
            Number.isFinite(sy) &&
            (sx !== adminEmp.x || sy !== adminEmp.y) &&
            this.isCoordinateFreeForCitadel(room, sx, sy, adminEmp.id)
          ) {
            room.tiles.delete(tileKey(adminEmp.x, adminEmp.y));
            adminEmp.x = sx;
            adminEmp.y = sy;
          }
        }
        adminEmp.name = cleanName || adminEmp.name;
        adminEmp.bannerColor = validColor;
        this.setTile(room, {
          x: adminEmp.x,
          y: adminEmp.y,
          type: 'CITADEL',
          label: `${adminEmp.name} (Admin)`,
          level: adminEmp.buildings.keep.level,
          ownerEmpireId: adminEmp.id,
          ownerAllianceId: adminEmp.allianceId,
          resourceRemaining: 0,
          garrison: emptyTroops(),
          buffText: 'Automated Sovereign Admin Citadel',
        });
        room.sessions.set(sessionToken, adminEmp.id);
        this.recalculateEmpireStats(room, adminEmp);
        return { sessionToken, playerEmpireId: adminEmp.id, room };
      }
    }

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

    let spawn = this.findFreeSpawnCoordinate(room);
    const empireId = uid('emp');
    if (payload.savedProfile) {
      const sx = Math.floor(Number(payload.savedProfile.mapX));
      const sy = Math.floor(Number(payload.savedProfile.mapY));
      if (Number.isFinite(sx) && Number.isFinite(sy) && this.isCoordinateFreeForCitadel(room, sx, sy, empireId)) {
        spawn = { x: sx, y: sy };
      }
    }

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

    this.setTile(room, {
      x: spawn.x,
      y: spawn.y,
      type: 'CITADEL',
      label: `${empire.name}'s Citadel`,
      level: empire.buildings.keep.level,
      ownerEmpireId: empire.id,
      ownerAllianceId: null,
      resourceRemaining: 0,
      garrison: emptyTroops(),
    });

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
      text: `${empire.name} raised a fortified Citadel at (${empire.x}, ${empire.y}) with 1,000 Diamonds!`,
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
    const now = Date.now();
    if (room.activeDecree && now >= room.activeDecree.expiresAt) {
      room.activeDecree = null;
    }
    return {
      roomId: room.roomId,
      serverTime: now,
      mapSize: MAP_SIZE,
      tiles: Array.from(room.tiles.values()),
      empires: Array.from(room.empires.values()),
      marches: Array.from(room.marches.values()),
      rallies: Array.from(room.rallies.values()),
      battles: Array.from(room.battles.values()),
      alliances: Array.from(room.alliances.values()),
      tradeOffers: Array.from(room.tradeOffers.values()).slice(-30),
      worldBosses: Array.from(room.worldBosses.values()),
      weatherZones: room.weatherZones.filter((w) => w.expiresAt > now),
      bounties: Array.from(room.bounties.values()).slice(-20),
      activeDecree: room.activeDecree,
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

    if (room.activeDecree && room.activeDecree.expiresAt > Date.now()) {
      if (room.activeDecree.type === 'harvest_festival') ecoMult += 0.25;
      if (room.activeDecree.type === 'imperial_tax') goldMult += 0.35;
    }

    for (const tile of room.tiles.values()) {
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
        const starMult = 1 + Math.max(0, (h.stars || 1) - 1) * 0.25;
        heroPower += Math.round((260 + h.level * 170) * rarityMult * starMult);
      }
    }
    const trapPower =
      emp.wallTraps.caltrops * TRAP_CONFIGS.caltrops.power +
      emp.wallTraps.fireOil * TRAP_CONFIGS.fireOil.power +
      emp.wallTraps.ballistae * TRAP_CONFIGS.ballistae.power;
    const gearPower =
      (emp.forgedGear.weaponLevel + emp.forgedGear.armorLevel + emp.forgedGear.relicLevel) * 240;
    const dragonPower = 450 + emp.dragon.level * 340;
    emp.powerScore = buildingPower + techPower + troopPower + heroPower + dragonPower + trapPower + gearPower;

    const tile = this.getTile(room, emp.x, emp.y);
    if (tile) {
      tile.level = emp.buildings.keep.level;
    }
  }

  // ==========================================================================
  // Store, Teleportation, Peace Shield, Trade Center, Hospital, Traps & Forge
  // ==========================================================================

  public buyShopItem(room: RoomState, emp: Empire, itemId: ShopItemId, rawQty: number): string | null {
    const item = SHOP_ITEMS.find((i) => i.id === itemId);
    if (!item) return 'Unknown Imperial Store item.';
    const qty = Math.max(1, Math.min(20, Math.floor(Number(rawQty || 1))));
    const totalDiamonds = item.priceDiamonds * qty;

    if (emp.diamonds < totalDiamonds) {
      return `Need ${totalDiamonds} Diamonds (you have ${emp.diamonds}).`;
    }
    emp.diamonds -= totalDiamonds;

    switch (item.id) {
      case 'targeted_teleport':
        emp.inventory.targetedTeleports += qty;
        break;
      case 'random_teleport':
        emp.inventory.randomTeleports += qty;
        break;
      case 'shield_8h':
        emp.inventory.shields8h += qty;
        break;
      case 'shield_24h':
        emp.inventory.shields24h += qty;
        break;
      case 'speedup_pack':
        emp.inventory.speedups += qty;
        break;
      case 'resource_chest':
        emp.resources.food += 2500 * qty;
        emp.resources.timber += 2500 * qty;
        emp.resources.iron += 2000 * qty;
        emp.resources.gold += 1800 * qty;
        break;
      case 'tavern_scroll':
        emp.scrolls += qty;
        break;
      case 'dragon_crystals':
        emp.crystals += 35 * qty;
        emp.medals += 25 * qty;
        break;
      case 'heal_pack': {
        for (const k of TROOP_KEYS) {
          emp.troops[k] += emp.woundedTroops[k];
          emp.woundedTroops[k] = 0;
        }
        emp.wallHp = Math.min(emp.maxWallHp, emp.wallHp + 800 * qty);
        break;
      }
    }

    this.recalculateEmpireStats(room, emp);
    if (!emp.isAI) {
      this.listener.onEmpireEvent(room.roomId, emp.id, {
        kind: 'victory',
        title: 'Store Purchase Complete',
        detail: `Acquired ${qty}× ${item.name} for ${totalDiamonds} Diamonds.`,
      });
    }
    return null;
  }

  public teleportEmpire(
    room: RoomState,
    emp: Empire,
    payload: { mode: 'targeted' | 'random'; targetX?: number; targetY?: number }
  ): string | null {
    const activeBattle = Array.from(room.battles.values()).some(
      (b) => !b.resolved && (b.attacker.empireId === emp.id || b.defender.empireId === emp.id)
    );
    if (activeBattle) {
      return 'Cannot teleport your Citadel while engaged in an active battle.';
    }

    let destX = 0;
    let destY = 0;

    if (payload.mode === 'targeted') {
      const tx = Math.floor(Number(payload.targetX));
      const ty = Math.floor(Number(payload.targetY));
      if (!Number.isFinite(tx) || !Number.isFinite(ty) || tx < 8 || ty < 8 || tx >= MAP_SIZE - 8 || ty >= MAP_SIZE - 8) {
        return 'Choose a coordinate inside the playable realm (8..991).';
      }
      if (this.getTile(room, tx, ty)) {
        return 'Target sector is already occupied by a Citadel, Sanctuary, or Resource Vein.';
      }
      if (dist(tx, ty, THRONE_COORD, THRONE_COORD) < 22) {
        return 'Cannot teleport onto the Imperial Throne perimeter.';
      }
      for (const other of room.empires.values()) {
        if (other.id !== emp.id && dist(tx, ty, other.x, other.y) < 8) {
          return 'Too close to another Citadel. Leave at least 8m clearance.';
        }
      }

      if (emp.inventory.targetedTeleports >= 1) {
        emp.inventory.targetedTeleports -= 1;
      } else if (emp.diamonds >= 250) {
        emp.diamonds -= 250;
      } else {
        return 'Need 1 Targeted Teleport token or 250 Diamonds from the Store.';
      }
      destX = tx;
      destY = ty;
    } else {
      if (emp.inventory.randomTeleports >= 1) {
        emp.inventory.randomTeleports -= 1;
      } else if (emp.diamonds >= 120) {
        emp.diamonds -= 120;
      } else {
        return 'Need 1 Random Teleport token or 120 Diamonds from the Store.';
      }
      const coord = this.findFreeSpawnCoordinate(room, 16);
      destX = coord.x;
      destY = coord.y;
    }

    // Relocate sparse Citadel tile
    const oldTile = this.getTile(room, emp.x, emp.y);
    room.tiles.delete(tileKey(emp.x, emp.y));

    emp.x = destX;
    emp.y = destY;

    this.setTile(room, {
      x: destX,
      y: destY,
      type: 'CITADEL',
      label: oldTile?.label || `${emp.name}'s Citadel`,
      level: emp.buildings.keep.level,
      ownerEmpireId: emp.id,
      ownerAllianceId: emp.allianceId,
      resourceRemaining: 0,
      garrison: emptyTroops(),
      buffText: oldTile?.buffText,
    });

    // Update any returning marches to return to the newly teleported Citadel
    for (const march of room.marches.values()) {
      if (march.empireId === emp.id && march.returning) {
        march.targetX = destX;
        march.targetY = destY;
      }
    }

    this.recalculateEmpireStats(room, emp);
    if (!emp.isAI) {
      this.listener.onEmpireEvent(room.roomId, emp.id, {
        kind: 'info',
        title: 'Citadel Relocated',
        detail: `${emp.name} teleported to (${destX}, ${destY}).`,
      });
    }
    return null;
  }

  public activateShield(
    room: RoomState,
    emp: Empire,
    payload: { duration: '8h' | '24h'; useInventory: boolean }
  ): string | null {
    const is24 = payload.duration === '24h';
    const durationMs = is24 ? 24 * 3600 * 1000 : 8 * 3600 * 1000;
    const diamondPrice = is24 ? 380 : 150;

    if (payload.useInventory) {
      if (is24) {
        if (emp.inventory.shields24h < 1) return 'No 24h Peace Shields in inventory.';
        emp.inventory.shields24h -= 1;
      } else {
        if (emp.inventory.shields8h < 1) return 'No 8h Peace Shields in inventory.';
        emp.inventory.shields8h -= 1;
      }
    } else {
      if (emp.diamonds < diamondPrice) {
        return `Need ${diamondPrice} Diamonds for a ${payload.duration} Peace Shield.`;
      }
      emp.diamonds -= diamondPrice;
    }

    const now = Date.now();
    emp.shieldUntil = Math.max(now, emp.shieldUntil) + durationMs;

    if (!emp.isAI) {
      this.listener.onEmpireEvent(room.roomId, emp.id, {
        kind: 'victory',
        title: 'Imperial Peace Shield Raised',
        detail: `A glowing 3D barrier now guards your Citadel for ${payload.duration}.`,
      });
    }
    return null;
  }

  public exchangeResources(
    room: RoomState,
    emp: Empire,
    payload: { fromResource: ResourceType; toResource: ResourceType; amount: number }
  ): string | null {
    if (!RESOURCE_KEYS.includes(payload.fromResource) || !RESOURCE_KEYS.includes(payload.toResource)) {
      return 'Invalid resource selection.';
    }
    if (payload.fromResource === payload.toResource) {
      return 'Select two different resource types to exchange.';
    }
    const amt = Math.floor(Number(payload.amount));
    if (!Number.isFinite(amt) || amt < 50 || amt > 100000) {
      return 'Exchange between 50 and 100,000 units at a time.';
    }
    if (emp.resources[payload.fromResource] < amt) {
      return `Insufficient ${payload.fromResource} in treasury.`;
    }

    const ratio = getTradeExchangeRatio(emp.buildings.tradeCenter.level, emp.empireClass);
    const received = Math.max(1, Math.round(amt * ratio));

    emp.resources[payload.fromResource] -= amt;
    emp.resources[payload.toResource] += received;
    this.incrementDailyMetric(emp, 'tradeActions', 1);
    this.recalculateEmpireStats(room, emp);

    if (!emp.isAI) {
      this.listener.onEmpireEvent(room.roomId, emp.id, {
        kind: 'info',
        title: 'Market Exchange Settled',
        detail: `Converted ${amt.toLocaleString()} ${payload.fromResource} -> ${received.toLocaleString()} ${payload.toResource} (${Math.round(ratio * 100)}% rate).`,
      });
    }
    return null;
  }

  public postTradeOffer(
    room: RoomState,
    emp: Empire,
    payload: {
      offerResource: ResourceType;
      offerAmount: number;
      wantResource: ResourceType;
      wantAmount: number;
    }
  ): string | null {
    if (!RESOURCE_KEYS.includes(payload.offerResource) || !RESOURCE_KEYS.includes(payload.wantResource)) {
      return 'Invalid trade resource.';
    }
    if (payload.offerResource === payload.wantResource) {
      return 'Offered and requested resources must differ.';
    }
    const offerAmt = Math.floor(Number(payload.offerAmount));
    const wantAmt = Math.floor(Number(payload.wantAmount));
    if (!Number.isFinite(offerAmt) || offerAmt < 50 || offerAmt > 100000) {
      return 'Offer amount must be between 50 and 100,000.';
    }
    if (!Number.isFinite(wantAmt) || wantAmt < 50 || wantAmt > 100000) {
      return 'Requested amount must be between 50 and 100,000.';
    }
    const myOpenOffers = Array.from(room.tradeOffers.values()).filter(
      (o) => o.sellerEmpireId === emp.id
    ).length;
    if (myOpenOffers >= 3) {
      return 'Maximum 3 active market listings per Citadel.';
    }
    if (emp.resources[payload.offerResource] < offerAmt) {
      return `Insufficient ${payload.offerResource} to escrow listing.`;
    }

    emp.resources[payload.offerResource] -= offerAmt;
    const offer: TradeOffer = {
      id: uid('trd'),
      sellerEmpireId: emp.id,
      sellerName: emp.name,
      sellerX: emp.x,
      sellerY: emp.y,
      offerResource: payload.offerResource,
      offerAmount: offerAmt,
      wantResource: payload.wantResource,
      wantAmount: wantAmt,
      createdAt: Date.now(),
    };
    room.tradeOffers.set(offer.id, offer);
    this.incrementDailyMetric(emp, 'tradeActions', 1);
    return null;
  }

  public acceptTradeOffer(room: RoomState, buyer: Empire, offerId: string): string | null {
    const offer = room.tradeOffers.get(offerId);
    if (!offer) return 'Trade listing is no longer available.';
    if (offer.sellerEmpireId === buyer.id) return 'Cannot accept your own listing.';
    if (buyer.resources[offer.wantResource] < offer.wantAmount) {
      return `Need ${offer.wantAmount} ${offer.wantResource} to fulfill this trade.`;
    }

    const seller = room.empires.get(offer.sellerEmpireId);
    buyer.resources[offer.wantResource] -= offer.wantAmount;
    if (seller) {
      seller.resources[offer.wantResource] += offer.wantAmount;
    }

    room.tradeOffers.delete(offer.id);
    this.incrementDailyMetric(buyer, 'tradeActions', 1);

    // Spawn an animated 3D Trade Caravan carrying the goods back to the buyer
    const now = Date.now();
    const cargo = emptyResources();
    cargo[offer.offerResource] = offer.offerAmount;
    const distance = Math.max(2, dist(offer.sellerX, offer.sellerY, buyer.x, buyer.y));
    const travelMs = Math.max(3000, Math.min(9000, Math.round(distance * 30)));
    const caravan: March = {
      id: uid('car'),
      empireId: buyer.id,
      empireName: `${buyer.name} Caravan`,
      bannerColor: '#10B981',
      allianceId: buyer.allianceId,
      originX: offer.sellerX,
      originY: offer.sellerY,
      targetX: buyer.x,
      targetY: buyer.y,
      departedAt: now,
      arrivesAt: now + travelMs,
      returning: true,
      missionType: 'TRADE_CARAVAN',
      heroId: null,
      dragonAttached: false,
      dragonAspect: buyer.dragon.aspect,
      troops: emptyTroops(),
      cargo,
      rallyId: null,
    };
    room.marches.set(caravan.id, caravan);

    if (!buyer.isAI) {
      this.listener.onEmpireEvent(room.roomId, buyer.id, {
        kind: 'info',
        title: 'Trade Caravan Dispatched',
        detail: `Your caravan is bringing ${offer.offerAmount} ${offer.offerResource} from ${offer.sellerName}.`,
      });
    }
    return null;
  }

  public cancelTradeOffer(room: RoomState, emp: Empire, offerId: string): string | null {
    const offer = room.tradeOffers.get(offerId);
    if (!offer || offer.sellerEmpireId !== emp.id) return 'Listing not found.';
    emp.resources[offer.offerResource] += offer.offerAmount;
    room.tradeOffers.delete(offer.id);
    return null;
  }

  public healWoundedTroops(room: RoomState, emp: Empire, troopType: TroopType | 'all'): string | null {
    const targets: TroopType[] = troopType === 'all' ? TROOP_KEYS : [troopType];
    const discount = Math.max(0.25, 0.45 - emp.buildings.hospital.level * 0.01);
    const totalCost = emptyResources();
    let totalToHeal = 0;

    for (const t of targets) {
      const count = emp.woundedTroops[t] || 0;
      if (count <= 0) continue;
      totalToHeal += count;
      const cfg = TROOP_CONFIGS[t];
      totalCost.food += Math.round(cfg.cost.food * count * discount);
      totalCost.timber += Math.round(cfg.cost.timber * count * discount);
      totalCost.iron += Math.round(cfg.cost.iron * count * discount);
      totalCost.gold += Math.round(cfg.cost.gold * count * discount);
    }

    if (totalToHeal <= 0) return 'No wounded troops in your Citadel Hospital.';
    if (!hasEnoughResources(emp.resources, totalCost)) {
      return 'Insufficient resources to heal wounded troops.';
    }

    deductResources(emp.resources, totalCost);
    for (const t of targets) {
      emp.troops[t] += emp.woundedTroops[t];
      emp.woundedTroops[t] = 0;
    }
    this.recalculateEmpireStats(room, emp);
    return null;
  }

  public buildWallTraps(
    room: RoomState,
    emp: Empire,
    trapType: keyof WallTrapBag,
    rawCount: number
  ): string | null {
    const cfg = TRAP_CONFIGS[trapType];
    if (!cfg) return 'Unknown defense trap.';
    const count = Math.floor(Number(rawCount));
    if (!Number.isFinite(count) || count < 1 || count > 100) {
      return 'Construct between 1 and 100 traps at a time.';
    }
    const cap = 40 + emp.buildings.watchtower.level * 25;
    const currentTotal = emp.wallTraps.caltrops + emp.wallTraps.fireOil + emp.wallTraps.ballistae;
    if (currentTotal + count > cap) {
      return `Wall trap capacity (${cap}) reached. Upgrade Watchtower for more slots.`;
    }
    const cost: ResourceBag = {
      food: cfg.cost.food * count,
      timber: cfg.cost.timber * count,
      iron: cfg.cost.iron * count,
      gold: cfg.cost.gold * count,
    };
    if (!hasEnoughResources(emp.resources, cost)) {
      return `Insufficient resources for ${count} ${cfg.name}.`;
    }
    deductResources(emp.resources, cost);
    emp.wallTraps[trapType] += count;
    this.recalculateEmpireStats(room, emp);
    return null;
  }

  public craftGear(room: RoomState, emp: Empire, slot: 'weapon' | 'armor' | 'relic'): string | null {
    const currentLevel =
      slot === 'weapon'
        ? emp.forgedGear.weaponLevel
        : slot === 'armor'
          ? emp.forgedGear.armorLevel
          : emp.forgedGear.relicLevel;
    if (currentLevel >= 10) return 'This Imperial Gear slot is at Masterwork Lv.10.';

    const cost = getGearCraftCost(currentLevel);
    if (emp.resources.gold < cost.gold || emp.resources.iron < cost.iron) {
      return `Need ${cost.iron} Iron and ${cost.gold} Gold to forge.`;
    }
    if (emp.relicShards < cost.relicShards) {
      return `Need ${cost.relicShards} Relic Shards (hunt World Boss Dragons on the map).`;
    }

    emp.resources.gold -= cost.gold;
    emp.resources.iron -= cost.iron;
    emp.relicShards -= cost.relicShards;

    if (slot === 'weapon') emp.forgedGear.weaponLevel += 1;
    else if (slot === 'armor') emp.forgedGear.armorLevel += 1;
    else emp.forgedGear.relicLevel += 1;

    this.recalculateEmpireStats(room, emp);
    if (!emp.isAI) {
      this.listener.onEmpireEvent(room.roomId, emp.id, {
        kind: 'victory',
        title: 'Forge Upgrade Complete',
        detail: `Imperial ${slot.toUpperCase()} forged to Tier ${currentLevel + 1}!`,
      });
    }
    return null;
  }

  public issueEmperorDecree(
    room: RoomState,
    emp: Empire,
    decreeType: 'harvest_festival' | 'imperial_tax' | 'forced_march'
  ): string | null {
    const throne = this.getTile(room, THRONE_COORD, THRONE_COORD);
    const holdsThrone =
      throne?.ownerEmpireId === emp.id ||
      (emp.allianceId && throne?.ownerAllianceId === emp.allianceId) ||
      Boolean(emp.isAdminEmpire);

    if (!holdsThrone) {
      return 'Only the Sovereign holding the Imperial Throne (or Admin) may issue Realm Decrees.';
    }

    const now = Date.now();
    const specs = {
      harvest_festival: {
        title: 'Imperial Harvest Festival',
        description: '+25% Food, Timber, Iron & Gold production realm-wide for 10 minutes.',
      },
      imperial_tax: {
        title: 'Imperial Crown Levy',
        description: '+35% Gold Minting rate across the realm for 10 minutes.',
      },
      forced_march: {
        title: 'Royal Forced March',
        description: '+25% Legion March Speed across the 1 km × 1 km realm for 10 minutes.',
      },
    };
    const chosen = specs[decreeType];
    if (!chosen) return 'Invalid decree type.';

    room.activeDecree = {
      id: uid('dec'),
      type: decreeType,
      title: chosen.title,
      description: chosen.description,
      issuedBy: emp.name,
      expiresAt: now + 600000,
    };

    for (const e of room.empires.values()) {
      this.recalculateEmpireStats(room, e);
    }

    room.chat.push({
      id: uid('msg'),
      timestamp: now,
      channel: 'realm',
      allianceId: null,
      senderId: 'system',
      senderName: 'Imperial Herald',
      senderTag: 'DECREE',
      text: `${emp.name} proclaimed "${chosen.title}": ${chosen.description}`,
    });
    if (room.chat.length > 80) room.chat.shift();
    return null;
  }

  public placeBounty(
    room: RoomState,
    emp: Empire,
    targetEmpireId: string,
    rawGold: number
  ): string | null {
    const target = room.empires.get(targetEmpireId);
    if (!target) return 'Target Citadel not found.';
    if (target.id === emp.id) return 'Cannot place a bounty on yourself.';
    const rewardGold = Math.floor(Number(rawGold));
    if (!Number.isFinite(rewardGold) || rewardGold < 200 || rewardGold > 50000) {
      return 'Bounty reward must be between 200 and 50,000 Gold.';
    }
    if (emp.resources.gold < rewardGold) {
      return `Insufficient Gold to fund a ${rewardGold}G bounty.`;
    }
    emp.resources.gold -= rewardGold;
    const bounty: BountyContract = {
      id: uid('bnt'),
      targetEmpireId: target.id,
      targetName: target.name,
      placedByEmpireId: emp.id,
      placedByName: emp.name,
      rewardGold,
      createdAt: Date.now(),
    };
    room.bounties.set(bounty.id, bounty);
    return null;
  }

  // ==========================================================================
  // Core Player & AI Mutations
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
    this.incrementDailyMetric(emp, 'upgradesCompleted', 1);
    return null;
  }

  public moveBuilding(
    _room: RoomState,
    emp: Empire,
    buildingId: BuildingId,
    rawGx: number,
    rawGy: number
  ): string | null {
    if (!(buildingId in emp.buildings)) return 'Unknown Citadel structure.';
    const gx = Math.floor(Number(rawGx));
    const gy = Math.floor(Number(rawGy));
    if (!Number.isFinite(gx) || !Number.isFinite(gy) || gx < 0 || gy < 0 || gx >= CITADEL_GRID_SIZE || gy >= CITADEL_GRID_SIZE) {
      return `Placement must stay inside the ${CITADEL_GRID_SIZE}×${CITADEL_GRID_SIZE} Citadel courtyard.`;
    }
    const prev = emp.buildingLayout[buildingId] || { ...DEFAULT_BUILDING_LAYOUT[buildingId] };
    // Swap gracefully if another structure already sits on (gx, gy)
    for (const otherId of BUILDING_KEYS) {
      if (otherId === buildingId) continue;
      const otherPos = emp.buildingLayout[otherId];
      if (otherPos && otherPos.gx === gx && otherPos.gy === gy) {
        emp.buildingLayout[otherId] = { gx: prev.gx, gy: prev.gy };
        break;
      }
    }
    emp.buildingLayout[buildingId] = { gx, gy };
    return null;
  }

  public resetBuildingLayout(_room: RoomState, emp: Empire): string | null {
    for (const key of BUILDING_KEYS) {
      emp.buildingLayout[key] = { ...DEFAULT_BUILDING_LAYOUT[key] };
    }
    return null;
  }

  public instantFinishBuilding(
    room: RoomState,
    emp: Empire,
    buildingId: BuildingId,
    useSpeedup?: boolean
  ): string | null {
    const b = emp.buildings[buildingId];
    if (!b || !b.upgradingUntil) return 'No active upgrade on that structure.';
    if (useSpeedup) {
      if (emp.inventory.speedups < 1) return 'No Speedup tokens in inventory.';
      emp.inventory.speedups -= 1;
    } else {
      const remainingSec = Math.max(1, Math.ceil((b.upgradingUntil - Date.now()) / 1000));
      const goldCost = Math.max(20, remainingSec * 8);
      if (emp.resources.gold < goldCost) {
        return `Need ${goldCost} Gold to hasten construction.`;
      }
      emp.resources.gold -= goldCost;
    }
    b.upgradingUntil = null;
    b.level += 1;
    if (buildingId === 'keep') {
      emp.wallHp = Math.min(emp.maxWallHp + 600, emp.wallHp + 600);
      emp.scrolls += 1;
      if (!emp.isAI) {
        this.listener.onEmpireEvent(room.roomId, emp.id, {
          kind: 'victory',
          title: `Castle Keep Reached Lv.${b.level}!`,
          detail: 'Citadel fortifications strengthened and +1 Tavern Scroll awarded.',
          celebration: {
            id: uid('cel'),
            kind: 'upgrade',
            title: `CITADEL KEEP LV.${b.level}`,
            subtitle: `${emp.name}'s bastion towers higher over the realm`,
            rewardsText: '+600 Max Wall HP · +1 Tavern Scroll',
            mapX: emp.x,
            mapY: emp.y,
          },
        });
      }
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
    this.incrementDailyMetric(emp, 'troopsTrained', count);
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

  private pickRandomHeroByRarity(rarity?: HeroRarity): HeroId {
    const pool = rarity
      ? HERO_KEYS.filter((id) => HERO_CONFIGS[id].rarity === rarity)
      : HERO_KEYS;
    const candidates = pool.length > 0 ? pool : HERO_KEYS;
    return candidates[crypto.randomInt(0, candidates.length)];
  }

  private awardRandomHeroCards(
    emp: Empire,
    totalCards: number,
    lockedBias = true
  ): Array<{ heroId: HeroId; name: string; count: number }> {
    const gains = new Map<HeroId, number>();
    const locked = HERO_KEYS.filter((id) => !emp.heroes[id].unlocked);
    for (let i = 0; i < totalCards; i++) {
      let picked: HeroId;
      if (lockedBias && locked.length > 0 && crypto.randomInt(0, 100) < 70) {
        picked = locked[crypto.randomInt(0, locked.length)];
      } else {
        const roll = crypto.randomInt(0, 100);
        const rarity: HeroRarity = roll < 12 ? 'Legendary' : roll < 42 ? 'Epic' : 'Rare';
        picked = this.pickRandomHeroByRarity(rarity);
      }
      emp.heroes[picked].cards = Math.min(999, (emp.heroes[picked].cards || 0) + 1);
      gains.set(picked, (gains.get(picked) || 0) + 1);
    }
    return Array.from(gains.entries()).map(([heroId, count]) => ({
      heroId,
      name: HERO_CONFIGS[heroId].name,
      count,
    }));
  }

  public unlockHeroByCards(room: RoomState, emp: Empire, heroId: HeroId): string | null {
    const hero = emp.heroes[heroId];
    const cfg = HERO_CONFIGS[heroId];
    if (!hero || !cfg) return 'Unknown Hero Commander.';
    if (hero.unlocked) return `${cfg.name} is already unlocked.`;
    if (hero.cards < cfg.cardCost) {
      return `Need ${cfg.cardCost} ${cfg.name} Cards to unlock (you have ${hero.cards}). Complete Quests or Summon in The Tavern!`;
    }
    hero.cards -= cfg.cardCost;
    hero.unlocked = true;
    hero.stars = Math.max(1, hero.stars || 1);
    this.recalculateEmpireStats(room, emp);

    if (!emp.isAI) {
      this.listener.onEmpireEvent(room.roomId, emp.id, {
        kind: 'victory',
        title: `${cfg.name} Unlocked via Hero Cards!`,
        detail: `${cfg.rarity} Commander joined your roster using ${cfg.cardCost} Hero Cards.`,
        celebration: {
          id: uid('cel'),
          kind: 'hero',
          title: `${cfg.name.toUpperCase()} AWAKENED`,
          subtitle: `${cfg.rarity} Commander · ${cfg.title}`,
          rewardsText: cfg.passiveBonus,
        },
      });
    }
    return null;
  }

  public promoteHeroStar(room: RoomState, emp: Empire, heroId: HeroId): string | null {
    const hero = emp.heroes[heroId];
    const cfg = HERO_CONFIGS[heroId];
    if (!hero || !cfg) return 'Unknown Hero Commander.';
    if (!hero.unlocked) return `Unlock ${cfg.name} with Hero Cards first.`;
    const curStars = Math.max(1, hero.stars || 1);
    if (curStars >= 5) return `${cfg.name} has already reached maximum 5-Star Sovereign Rank.`;
    const cost = getHeroStarPromoteCost(curStars);
    if (hero.cards < cost.cards) {
      return `Need ${cost.cards} ${cfg.name} Cards to promote to ${curStars + 1}★ (have ${hero.cards}).`;
    }
    if (emp.medals < cost.medals) {
      return `Need ${cost.medals} Wisdom Medals to promote ${cfg.name} (have ${emp.medals}).`;
    }
    hero.cards -= cost.cards;
    emp.medals -= cost.medals;
    hero.stars = curStars + 1;
    this.recalculateEmpireStats(room, emp);

    if (!emp.isAI) {
      this.listener.onEmpireEvent(room.roomId, emp.id, {
        kind: 'victory',
        title: `${cfg.name} Ascended to ${hero.stars}★!`,
        detail: `+25% Hero Combat & Power multiplier unlocked.`,
      });
    }
    return null;
  }

  public recruitHero(room: RoomState, emp: Empire, heroId: HeroId): string | null {
    const hero = emp.heroes[heroId];
    const cfg = HERO_CONFIGS[heroId];
    if (!hero || !cfg) return 'Unknown Hero Commander.';
    if (hero.unlocked) return `${cfg.name} is already under your banner.`;
    if (hero.cards < cfg.cardCost) {
      return `${cfg.name} requires ${cfg.cardCost} Hero Cards to unlock (you have ${hero.cards}). Collect cards from Daily Quests, Sovereign Quests & Tavern Summons.`;
    }
    if (emp.buildings.keep.level < cfg.unlockKeepLevel) {
      return `Requires Castle Keep Level ${cfg.unlockKeepLevel} to command ${cfg.name}.`;
    }
    if (!hasEnoughResources(emp.resources, cfg.recruitCost)) {
      return `Insufficient resources to muster ${cfg.name}.`;
    }
    deductResources(emp.resources, cfg.recruitCost);
    hero.cards -= cfg.cardCost;
    hero.unlocked = true;
    hero.stars = Math.max(1, hero.stars || 1);
    this.recalculateEmpireStats(room, emp);
    if (!emp.isAI) {
      this.listener.onEmpireEvent(room.roomId, emp.id, {
        kind: 'victory',
        title: `${cfg.name} Mustered!`,
        detail: `${cfg.rarity} Commander pledged loyalty using ${cfg.cardCost} Cards.`,
        celebration: {
          id: uid('cel'),
          kind: 'hero',
          title: `${cfg.name.toUpperCase()} UNLOCKED`,
          subtitle: `${cfg.rarity} Commander · ${cfg.title}`,
          rewardsText: cfg.passiveBonus,
        },
      });
    }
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

    const nextPity = (emp.tavernPity || 0) + 1;
    const isPity = nextPity >= TAVERN_PITY_LIMIT;

    // Hard-Luck Server-Side Cryptographic Odds (0 .. 9999 = 100.00%)
    const roll = crypto.randomInt(0, 10000);
    const luckRollPct = Number((roll / 100).toFixed(2));

    let pickedHeroId: HeroId;
    let isFullUnlock = false;
    let cardsAwarded = 0;
    let bonusMedals = 0;

    const grantUnlockOrFallbackCards = (rarity: HeroRarity, fallbackCards: number, medals: number) => {
      const lockedPool = HERO_KEYS.filter((id) => !emp.heroes[id].unlocked && HERO_CONFIGS[id].rarity === rarity);
      if (lockedPool.length > 0) {
        pickedHeroId = lockedPool[crypto.randomInt(0, lockedPool.length)];
        emp.heroes[pickedHeroId].unlocked = true;
        emp.heroes[pickedHeroId].stars = Math.max(1, emp.heroes[pickedHeroId].stars || 1);
        isFullUnlock = true;
        cardsAwarded = 0;
        bonusMedals = medals;
      } else {
        pickedHeroId = this.pickRandomHeroByRarity(rarity);
        emp.heroes[pickedHeroId].cards = Math.min(999, emp.heroes[pickedHeroId].cards + fallbackCards);
        cardsAwarded = fallbackCards;
        bonusMedals = medals + 10;
      }
    };

    if (isPity) {
      emp.tavernPity = 0;
      const pityRoll = crypto.randomInt(0, 100);
      if (pityRoll < 35) {
        grantUnlockOrFallbackCards('Legendary', 12, 30);
      } else {
        grantUnlockOrFallbackCards('Epic', 10, 20);
      }
    } else if (roll < 80) {
      // 0.80% Legendary Direct Hero
      emp.tavernPity = 0;
      grantUnlockOrFallbackCards('Legendary', 10, 30);
    } else if (roll < 230) {
      // 1.50% Legendary Cards (+5)
      emp.tavernPity = nextPity;
      pickedHeroId = this.pickRandomHeroByRarity('Legendary');
      cardsAwarded = 5;
      bonusMedals = 12;
      emp.heroes[pickedHeroId].cards = Math.min(999, emp.heroes[pickedHeroId].cards + cardsAwarded);
    } else if (roll < 580) {
      // 3.50% Epic Direct Hero
      emp.tavernPity = 0;
      grantUnlockOrFallbackCards('Epic', 8, 20);
    } else if (roll < 1730) {
      // 11.50% Epic Cards (+4)
      emp.tavernPity = nextPity;
      pickedHeroId = this.pickRandomHeroByRarity('Epic');
      cardsAwarded = 4;
      bonusMedals = 8;
      emp.heroes[pickedHeroId].cards = Math.min(999, emp.heroes[pickedHeroId].cards + cardsAwarded);
    } else if (roll < 6430) {
      // 47.00% Rare Cards (+5)
      emp.tavernPity = nextPity;
      pickedHeroId = this.pickRandomHeroByRarity('Rare');
      cardsAwarded = 5;
      bonusMedals = 6;
      emp.heroes[pickedHeroId].cards = Math.min(999, emp.heroes[pickedHeroId].cards + cardsAwarded);
    } else {
      // 35.70% Shard & Wisdom Pack (+2 Cards + 15 Medals)
      emp.tavernPity = nextPity;
      const rRoll = crypto.randomInt(0, 100);
      pickedHeroId = this.pickRandomHeroByRarity(rRoll < 30 ? 'Epic' : 'Rare');
      cardsAwarded = 2;
      bonusMedals = 15;
      emp.heroes[pickedHeroId].cards = Math.min(999, emp.heroes[pickedHeroId].cards + cardsAwarded);
    }

    emp.medals += bonusMedals;
    const cfg = HERO_CONFIGS[pickedHeroId!];
    const heroState = emp.heroes[pickedHeroId!];
    this.recalculateEmpireStats(room, emp);

    const summonResult: TavernSummonResult = {
      id: uid('sum'),
      heroId: cfg.id,
      heroName: cfg.name,
      rarity: cfg.rarity,
      isFullUnlock,
      cardsAwarded,
      totalCards: heroState.cards,
      requiredCards: cfg.cardCost,
      bonusMedals,
      isPity,
      pityCounter: emp.tavernPity,
      luckRollPct,
    };

    if (!emp.isAI) {
      this.listener.onEmpireEvent(room.roomId, emp.id, {
        kind: isFullUnlock || cfg.rarity === 'Legendary' ? 'victory' : 'info',
        title: isFullUnlock
          ? `${isPity ? 'Pity ' : ''}Hero Summoned: ${cfg.name}!`
          : `Drawn +${cardsAwarded} ${cfg.name} Cards`,
        detail: isFullUnlock
          ? `${cfg.rarity} Commander pledged loyalty! (+${bonusMedals} Wisdom Medals)`
          : `${cfg.name} (${cfg.rarity}): ${heroState.cards}/${cfg.cardCost} Cards · +${bonusMedals} Medals (Pity ${emp.tavernPity}/${TAVERN_PITY_LIMIT})`,
        summonResult,
        celebration: isFullUnlock
          ? {
              id: uid('cel'),
              kind: 'hero',
              title: `${cfg.name.toUpperCase()} SUMMONED`,
              subtitle: `${cfg.rarity} Commander · ${isPity ? 'Pity Guarantee' : `Lucky ${luckRollPct}% Roll`}`,
              rewardsText: `${cfg.passiveBonus} · +${bonusMedals} Medals`,
            }
          : undefined,
      });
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
    if (!emp.isAI) {
      this.listener.onEmpireEvent(room.roomId, emp.id, {
        kind: 'victory',
        title: `War Dragon Ascended to Tier ${emp.dragon.level}`,
        detail: `${emp.dragon.name} roars across the Citadel ramparts!`,
        celebration: {
          id: uid('cel'),
          kind: 'upgrade',
          title: `WYRM TIER ${emp.dragon.level} AWAKENED`,
          subtitle: emp.dragon.name,
          rewardsText: '+340 Dragon Power · Full Wyrm Breath Charged',
        },
      });
    }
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
    emp.diamonds += quest.diamonds;
    const cardDrops = this.awardRandomHeroCards(emp, quest.heroCards || 5);
    const cardSummary = cardDrops.map((d) => `+${d.count} ${d.name}`).join(', ');
    this.recalculateEmpireStats(room, emp);

    if (!emp.isAI) {
      this.listener.onEmpireEvent(room.roomId, emp.id, {
        kind: 'victory',
        title: `Quest Complete: ${quest.title}`,
        detail: `Claimed ${quest.rewardText} (${cardSummary})`,
        celebration: {
          id: uid('cel'),
          kind: 'quest',
          title: 'SOVEREIGN QUEST COMPLETE',
          subtitle: quest.title,
          rewardsText: `${quest.rewardText} (${cardSummary})`,
        },
      });
    }
    return null;
  }

  public claimDailyQuest(room: RoomState, emp: Empire, questId: string): string | null {
    this.ensureDailyQuestsCurrent(emp);
    if (emp.dailyQuests.claimedIds.includes(questId)) {
      return 'Daily quest reward already claimed today.';
    }
    const def = DAILY_QUESTS.find((q) => q.id === questId);
    if (!def) return 'Unknown daily quest.';

    const currentProgress = Number(emp.dailyQuests[def.metric] || 0);
    if (currentProgress < def.target) {
      return `Progress ${currentProgress}/${def.target} — complete the objective first.`;
    }

    emp.dailyQuests.claimedIds.push(questId);
    emp.diamonds += def.diamonds;
    emp.scrolls += def.scrolls;
    emp.crystals += def.crystals;
    emp.medals += def.medals;
    emp.resources.gold += def.gold;
    const cardDrops = this.awardRandomHeroCards(emp, def.heroCards || 3);
    const cardSummary = cardDrops.map((d) => `+${d.count} ${d.name}`).join(', ');
    this.recalculateEmpireStats(room, emp);

    if (!emp.isAI) {
      this.listener.onEmpireEvent(room.roomId, emp.id, {
        kind: 'victory',
        title: `Daily Quest Claimed: ${def.title}`,
        detail: `Claimed ${def.rewardText} (${cardSummary})`,
        celebration: {
          id: uid('cel'),
          kind: 'quest',
          title: 'DAILY BOUNTY CLAIMED',
          subtitle: def.title,
          rewardsText: `${def.rewardText} (${cardSummary})`,
        },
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
      bossId?: string;
    }
  ): string | null {
    const now = Date.now();
    let tx = Math.floor(Number(payload.targetX));
    let ty = Math.floor(Number(payload.targetY));

    if (payload.missionType === 'BOSS_STRIKE') {
      const boss = payload.bossId ? room.worldBosses.get(payload.bossId) : null;
      if (!boss) return 'World Boss Dragon has already fallen or departed.';
      tx = boss.x;
      ty = boss.y;
    }

    const tile = this.getTileOrPlains(room, tx, ty);
    if (!tile) return 'Invalid target coordinates.';
    if (tx === emp.x && ty === emp.y) return 'Cannot march onto your own Citadel.';

    // Peace Shield Guard for Attacks on Citadels
    if (payload.missionType === 'ATTACK' && tile.type === 'CITADEL' && tile.ownerEmpireId) {
      const targetEmp = room.empires.get(tile.ownerEmpireId);
      if (targetEmp && targetEmp.shieldUntil > now) {
        return `${targetEmp.name} is protected by an active Imperial Peace Shield.`;
      }
      if (emp.shieldUntil > now) {
        emp.shieldUntil = 0;
        if (!emp.isAI) {
          this.listener.onEmpireEvent(room.roomId, emp.id, {
            kind: 'warning',
            title: 'Peace Shield Dropped',
            detail: 'Launching a siege against a rival Citadel deactivated your Peace Shield.',
          });
        }
      }
    }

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
    const decreeSpeedBonus =
      room.activeDecree?.type === 'forced_march' && room.activeDecree.expiresAt > now ? 1.25 : 1.0;
    const techSpeedBonus = 1 + (emp.research.logistics ?? 0) * 0.1;

    // 1000x1000 map travel pace (~16-24 meters per second scaled cleanly so cross-map marches feel brisk)
    const tilesPerSec = 18 * minSpeed * heroSpeedBonus * shoutSpeedBonus * decreeSpeedBonus * techSpeedBonus;
    const travelMs = Math.max(2500, Math.min(28000, Math.round((distance / tilesPerSec) * 1000)));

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
      bossId: payload.bossId ?? null,
    };

    room.marches.set(march.id, march);
    this.incrementDailyMetric(emp, 'marchesSent', 1);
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
    const tile = this.getTileOrPlains(room, tx, ty);
    if (!tile) return 'Invalid target tile.';

    if (tile.type === 'CITADEL' && tile.ownerEmpireId) {
      const targetEmp = room.empires.get(tile.ownerEmpireId);
      if (targetEmp && targetEmp.shieldUntil > Date.now()) {
        return `${targetEmp.name} is guarded by an active Peace Shield.`;
      }
      if (emp.shieldUntil > Date.now()) {
        emp.shieldUntil = 0;
      }
    }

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
        infantry: Math.floor(ally.troops.infantry * 0.35),
        cavalry: Math.floor(ally.troops.cavalry * 0.35),
        archers: Math.floor(ally.troops.archers * 0.35),
        siege: Math.floor(ally.troops.siege * 0.35),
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
      if (rally.participants.length >= 4) break;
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

    const relicBoost = 1 + emp.forgedGear.relicLevel * 0.06;
    const dragonMult = (1 + (side.dragonLevel > 0 ? side.dragonLevel * 0.12 : 0)) * relicBoost;
    const heroStars = Math.max(1, emp.heroes[heroId]?.stars || 1);
    const rankScale = 1 + (side.heroLevel - 1) * 0.14 + (heroStars - 1) * 0.18;

    let fxAtkDmg = 0;
    let fxDefDmg = 0;

    if (heroId === 'aldric' || heroId === 'lionheart' || heroId === 'rozen') {
      const healPct = heroId === 'rozen' ? 0.18 : 0.15;
      const healAmount = Math.round(side.maxHp * healPct * rankScale);
      side.hp = Math.min(side.maxHp, side.hp + healAmount);
      if (heroId === 'rozen') {
        const burn = Math.round(280 * rankScale * dragonMult);
        enemy.hp = Math.max(0, enemy.hp - burn);
        if (isAttacker) fxAtkDmg = burn;
        else fxDefDmg = burn;
      }
      battle.logs.push({
        timestamp: now,
        kind: 'skill',
        text: `${cfg.name} invoked ${cfg.skillName} (+${healAmount} Morale & Shielding)!`,
      });
    } else if (heroId === 'seraphina' || heroId === 'ignis' || heroId === 'lyra') {
      const baseMult = heroId === 'lyra' ? 520 : 460;
      const burst = Math.round((baseMult + side.dragonLevel * 190) * rankScale * dragonMult);
      enemy.hp = Math.max(0, enemy.hp - burst);
      if (heroId === 'lyra') {
        side.hp = Math.min(side.maxHp, side.hp + Math.round(side.maxHp * 0.08));
      }
      if (isAttacker) fxAtkDmg = burst;
      else fxDefDmg = burst;
      battle.logs.push({
        timestamp: now,
        kind: 'dragon',
        text: `${cfg.name} unleashed ${cfg.skillName} for ${burst} searing damage!`,
      });
    } else {
      const baseStrike = heroId === 'evelyn' ? 590 : 540;
      const strike = Math.round(baseStrike * rankScale * relicBoost);
      enemy.hp = Math.max(0, enemy.hp - strike);
      if (isAttacker) fxAtkDmg = strike;
      else fxDefDmg = strike;
      battle.logs.push({
        timestamp: now,
        kind: 'skill',
        text: `${cfg.name} executed ${cfg.skillName}, shattering enemy ranks for ${strike} damage!`,
      });
    }

    battle.lastRoundFx = {
      timestamp: now,
      round: battle.round,
      atkDmg: fxAtkDmg,
      defDmg: fxDefDmg,
      dragonBreathDmg: 0,
      skillHeroId: heroId,
      skillSide: isAttacker ? 'attacker' : 'defender',
    };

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

      if (now - room.lastAiTickAt >= 4500) {
        room.lastAiTickAt = now;
        this.tickAiWarlords(room, now);
        this.tickAdminCitadels(room, now);
      }

      if (now - room.lastWorldTickAt >= 12000) {
        room.lastWorldTickAt = now;
        this.tickWorldBossesAndWeather(room, now);
      }

      this.listener.onBroadcastSnapshot(room.roomId, this.getSnapshot(room));
    }
  }

  private tickWorldBossesAndWeather(room: RoomState, now: number): void {
    // Gently roam World Boss Dragons
    for (const boss of room.worldBosses.values()) {
      boss.x = Math.max(90, Math.min(MAP_SIZE - 90, boss.x + Math.round((Math.random() - 0.5) * 14)));
      boss.y = Math.max(90, Math.min(MAP_SIZE - 90, boss.y + Math.round((Math.random() - 0.5) * 14)));
    }

    // Rotate expired weather zones
    room.weatherZones = room.weatherZones.filter((w) => w.expiresAt > now);
    while (room.weatherZones.length < 3) {
      const isFrost = Math.random() < 0.5;
      room.weatherZones.push({
        id: uid('wx'),
        kind: isFrost ? 'frost_blizzard' : 'ashfire_storm',
        label: isFrost ? 'Glacial Frost Blizzard' : 'Volcanic Ashfire Storm',
        x: 150 + Math.floor(Math.random() * 700),
        y: 150 + Math.floor(Math.random() * 700),
        radius: 90 + Math.floor(Math.random() * 35),
        expiresAt: now + 220000,
      });
    }
  }

  private tickEconomyAndTimers(room: RoomState, now: number, dtSec: number): void {
    for (const emp of room.empires.values()) {
      for (const r of RESOURCE_KEYS) {
        emp.resources[r] = Math.min(9999999, emp.resources[r] + emp.productionRates[r] * dtSec);
      }

      if (emp.shieldUntil > 0 && now >= emp.shieldUntil) {
        emp.shieldUntil = 0;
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
              kind: b.id === 'keep' ? 'victory' : 'info',
              title: b.id === 'keep' ? `Castle Keep Reached Lv.${b.level}!` : 'Construction Complete',
              detail: `${BUILDING_CONFIGS[b.id].name} reached Level ${b.level}.`,
              celebration:
                b.id === 'keep'
                  ? {
                      id: uid('cel'),
                      kind: 'upgrade',
                      title: `CITADEL KEEP LV.${b.level}`,
                      subtitle: `${emp.name}'s bastion expands`,
                      rewardsText: '+600 Max Wall HP · +1 Scroll · +10 Crystals',
                      mapX: emp.x,
                      mapY: emp.y,
                    }
                  : undefined,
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
      const travelMs = Math.max(3000, Math.min(25000, Math.round((distance / 18) * 1000)));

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
              title: march.missionType === 'TRADE_CARAVAN' ? 'Trade Caravan Arrived' : 'Legion Returned',
              detail: `Delivered ${Math.round(march.cargo.food)}F · ${Math.round(march.cargo.timber)}T · ${Math.round(march.cargo.iron)}I · ${Math.round(march.cargo.gold)}G.`,
            });
          }
        }
        room.marches.delete(march.id);
        continue;
      }

      if (!emp) {
        room.marches.delete(march.id);
        continue;
      }

      if (march.missionType === 'BOSS_STRIKE') {
        this.resolveBossStrikeArrival(room, emp, march, now);
        continue;
      }

      const tile = this.getTileOrPlains(room, march.targetX, march.targetY);
      if (!tile) {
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

  private resolveBossStrikeArrival(room: RoomState, emp: Empire, march: March, now: number): void {
    const boss = march.bossId ? room.worldBosses.get(march.bossId) : null;
    if (!boss) {
      this.reverseMarch(march, emp, now);
      return;
    }

    let power = 0;
    for (const k of TROOP_KEYS) {
      power += march.troops[k] * TROOP_CONFIGS[k].attack;
    }
    const weaponBoost = 1 + emp.forgedGear.weaponLevel * 0.05;
    const dragonBoost = march.dragonAttached ? 1 + emp.dragon.level * 0.14 : 1;
    const dmg = Math.max(150, Math.round(power * 0.65 * weaponBoost * dragonBoost));

    boss.hp = Math.max(0, boss.hp - dmg);
    emp.bossDamageTotal += dmg;
    emp.honorPoints += Math.max(5, Math.round(dmg / 80));
    this.incrementDailyMetric(emp, 'bossOrPvpBattles', 1);

    // Boss counter-wounds ~12% of legion into hospital
    for (const k of TROOP_KEYS) {
      const wounded = Math.floor(march.troops[k] * 0.12);
      march.troops[k] -= wounded;
      emp.woundedTroops[k] += wounded;
    }

    march.cargo.gold += Math.min(800, 140 + Math.round(dmg / 12));

    if (boss.hp <= 0) {
      emp.diamonds += boss.rewardDiamonds;
      emp.relicShards += boss.rewardRelicShards;
      emp.medals += 20;
      emp.crystals += 25;
      const bossCardDrops = this.awardRandomHeroCards(emp, 4);
      const bossCardSummary = bossCardDrops.map((d) => `+${d.count} ${d.name}`).join(', ');

      room.chat.push({
        id: uid('msg'),
        timestamp: now,
        channel: 'realm',
        allianceId: null,
        senderId: 'system',
        senderName: 'Imperial Herald',
        senderTag: 'BOSS SLAIN',
        text: `${emp.name} slew ${boss.name} and claimed +${boss.rewardDiamonds} Diamonds, +${boss.rewardRelicShards} Relic Shards & +4 Hero Cards!`,
      });
      if (room.chat.length > 80) room.chat.shift();

      if (!emp.isAI) {
        this.listener.onEmpireEvent(room.roomId, emp.id, {
          kind: 'victory',
          title: `Slain: ${boss.name}!`,
          detail: `Looted +${boss.rewardDiamonds} Diamonds, +${boss.rewardRelicShards} Relic Shards & +4 Hero Cards (${bossCardSummary})!`,
          celebration: {
            id: uid('cel'),
            kind: 'boss',
            title: 'WORLD BOSS SLAIN',
            subtitle: `${boss.name} fell before your legion`,
            rewardsText: `+${boss.rewardDiamonds} Diamonds · +4 Hero Cards (${bossCardSummary})`,
            mapX: boss.x,
            mapY: boss.y,
          },
        });
      }

      // Respawn a fresh World Boss elsewhere on the 1km x 1km map
      room.worldBosses.delete(boss.id);
      const isIce = Math.random() < 0.5;
      const lvl = Math.min(15, boss.level + 1);
      const maxHp = 4800 + lvl * 1300;
      const replacement: WorldBoss = {
        id: uid('boss'),
        name: isIce ? 'Frostcrown Wyrmking' : 'Pyreheart Colossus',
        aspect: isIce ? 'ice' : 'fire',
        x: 120 + Math.floor(Math.random() * 760),
        y: 120 + Math.floor(Math.random() * 760),
        hp: maxHp,
        maxHp,
        level: lvl,
        rewardDiamonds: 45 + lvl * 4,
        rewardRelicShards: 4 + Math.floor(lvl / 2),
        spawnedAt: now,
      };
      room.worldBosses.set(replacement.id, replacement);
    } else {
      emp.relicShards += 1;
      const bossChipCard = this.awardRandomHeroCards(emp, 1);
      if (!emp.isAI) {
        this.listener.onEmpireEvent(room.roomId, emp.id, {
          kind: 'battle',
          title: `Struck ${boss.name}`,
          detail: `Dealt ${dmg.toLocaleString()} dmg (${boss.hp.toLocaleString()} HP left). Found +1 Relic Shard & +1 ${bossChipCard[0]?.name ?? 'Hero'} Card!`,
        });
      }
    }

    this.recalculateEmpireStats(room, emp);
    this.reverseMarch(march, emp, now);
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
      this.incrementDailyMetric(emp, 'resourcesGathered', harvest);

      if (tile.type === 'FARM_NODE') march.cargo.food += harvest;
      if (tile.type === 'TIMBER_NODE') march.cargo.timber += harvest;
      if (tile.type === 'IRON_NODE') march.cargo.iron += harvest;
      if (tile.type === 'GOLD_NODE') march.cargo.gold += harvest;

      if (tile.resourceRemaining <= 0) {
        tile.resourceRemaining = 1200 + tile.level * 800;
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
    } else if (sameAlliance && (tile.type === 'SANCTUARY' || tile.type === 'IMPERIAL_THRONE' || tile.type === 'TRADE_OUTPOST')) {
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
    if (defenderEmp && defenderEmp.shieldUntil > now) {
      if (!attackerEmp.isAI) {
        this.listener.onEmpireEvent(room.roomId, attackerEmp.id, {
          kind: 'warning',
          title: 'Peace Shield Blocked Siege',
          detail: `${defenderEmp.name} raised a Peace Shield before your legion arrived.`,
        });
      }
      this.reverseMarch(march, attackerEmp, now);
      return;
    }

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

    const atkArmorGear = attackerEmp.forgedGear.armorLevel * 0.04;
    let atkHp = this.computeLegionMaxHp(march.troops, atkArmorGear);

    // Preemptive Wall Trap Damage against attacking siege
    let trapDamageMsg = '';
    if (defenderEmp) {
      const trapVolley =
        defenderEmp.wallTraps.caltrops * 8 +
        defenderEmp.wallTraps.fireOil * 14 +
        defenderEmp.wallTraps.ballistae * 22;
      if (trapVolley > 0) {
        const applied = Math.min(Math.round(atkHp * 0.28), trapVolley);
        atkHp = Math.max(80, atkHp - applied);
        defenderEmp.wallTraps.caltrops = Math.floor(defenderEmp.wallTraps.caltrops * 0.85);
        defenderEmp.wallTraps.fireOil = Math.floor(defenderEmp.wallTraps.fireOil * 0.85);
        defenderEmp.wallTraps.ballistae = Math.floor(defenderEmp.wallTraps.ballistae * 0.85);
        trapDamageMsg = ` Rampart Traps inflicted ${applied} preemptive damage!`;
      }
    }

    const wallBonus = defenderEmp ? Math.min(0.45, defenderEmp.wallHp / 10000) : 0.15;
    const defArmorGear = defenderEmp ? defenderEmp.forgedGear.armorLevel * 0.04 : 0;
    const defShoutBonus =
      defenderEmp?.dragon.activeShout?.type === 'glacial_bastion' ? 0.3 : 0;
    const defHp = this.computeLegionMaxHp(defenderTroops, wallBonus + defShoutBonus + defArmorGear);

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
        maxHp: Math.max(atkHp, this.computeLegionMaxHp(march.troops, atkArmorGear)),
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
          text: `${march.empireName} engaged ${defenderEmp ? defenderEmp.name : tile.label} at (${tile.x}, ${tile.y})!${trapDamageMsg}`,
        },
      ],
      resolved: false,
      winnerSide: null,
    };

    room.battles.set(battle.id, battle);
    room.marches.delete(march.id);
    this.incrementDailyMetric(attackerEmp, 'bossOrPvpBattles', 1);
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

    const heroStars = side.heroId && emp?.heroes[side.heroId] ? emp.heroes[side.heroId].stars || 1 : 1;
    const heroBonus = 1 + side.heroLevel * 0.06 + (heroStars - 1) * 0.12;
    const dragonBonus = 1 + side.dragonLevel * 0.08;
    const gearBonus = emp ? 1 + emp.forgedGear.weaponLevel * 0.04 : 1.0;
    const classBonus = emp?.empireClass === 'raider' ? 1.2 : 1.0;
    const shoutBonus = emp?.dragon.activeShout?.type === 'wyrmfire_fury' ? 1.25 : 1.0;

    let skillActiveMult = 1;
    if (now < opp.skillActiveUntil && (opp.heroId === 'aldric' || opp.heroId === 'lionheart')) {
      skillActiveMult *= 0.55;
    }

    return Math.max(
      35,
      Math.round(raw * heroBonus * dragonBonus * gearBonus * classBonus * shoutBonus * skillActiveMult)
    );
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

      let dragonBreathDmg = 0;
      if (battle.round % 4 === 0 && battle.attacker.dragonLevel > 0) {
        dragonBreathDmg = 150 + battle.attacker.dragonLevel * 65;
        battle.defender.hp = Math.max(0, battle.defender.hp - dragonBreathDmg);
        const wyrmTitle =
          battle.attacker.dragonAspect === 'ice' ? 'Glacial Frost Wyrm' : 'Obsidian Fire Wyrm';
        battle.logs.push({
          timestamp: now,
          kind: 'dragon',
          text: `${wyrmTitle} unleashed ${
            battle.attacker.dragonAspect === 'ice' ? 'Frost Breath' : 'Wyrmfire'
          } for ${dragonBreathDmg} damage!`,
        });
      }

      const prevSkillRecent =
        battle.lastRoundFx?.skillHeroId && now - battle.lastRoundFx.timestamp < 850
          ? {
              skillHeroId: battle.lastRoundFx.skillHeroId,
              skillSide: battle.lastRoundFx.skillSide,
            }
          : { skillHeroId: null, skillSide: null };

      battle.lastRoundFx = {
        timestamp: now,
        round: battle.round,
        atkDmg,
        defDmg,
        dragonBreathDmg,
        skillHeroId: prevSkillRecent.skillHeroId,
        skillSide: prevSkillRecent.skillSide,
      };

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

    // Recover wounded troops into Hospital (25% for attacker, 35% + hospital lvl for defender)
    if (atkEmp) {
      const atkHospitalRate = Math.min(0.4, 0.2 + atkEmp.buildings.hospital.level * 0.015);
      for (const k of TROOP_KEYS) {
        atkEmp.woundedTroops[k] += Math.floor(atkLosses[k] * atkHospitalRate);
      }
    }
    if (defEmp) {
      const defHospitalRate = Math.min(0.6, 0.35 + defEmp.buildings.hospital.level * 0.02);
      for (const k of TROOP_KEYS) {
        defEmp.woundedTroops[k] += Math.floor(defLosses[k] * defHospitalRate);
      }
    }

    const loot = emptyResources();
    let territoryCaptured = false;
    let cardLootCount = 0;

    if (attackerWon && atkEmp) {
      atkEmp.kills += totalTroops(defLosses);
      atkEmp.honorPoints += Math.max(10, Math.round(totalTroops(defLosses) * 0.3));
      atkEmp.crystals += 8;
      atkEmp.medals += 5;
      for (const k of TROOP_KEYS) atkEmp.troops[k] += battle.attacker.currentTroops[k];

      if (defEmp) {
        cardLootCount = 1;
        this.awardRandomHeroCards(atkEmp, 1);
        const raidPct = atkEmp.empireClass === 'raider' ? 0.3 : 0.22;
        for (const r of RESOURCE_KEYS) {
          const stolen = Math.round(defEmp.resources[r] * raidPct);
          defEmp.resources[r] -= stolen;
          loot[r] = stolen;
        }
        addResources(atkEmp.resources, loot);
        defEmp.wallHp = Math.max(200, Math.round(defEmp.wallHp * 0.65));

        // Claim active Bounty Contracts on the defeated defender
        for (const bounty of Array.from(room.bounties.values())) {
          if (bounty.targetEmpireId === defEmp.id) {
            atkEmp.resources.gold += bounty.rewardGold;
            loot.gold += bounty.rewardGold;
            room.bounties.delete(bounty.id);
          }
        }
      } else if (
        tile &&
        (tile.type === 'SANCTUARY' || tile.type === 'IMPERIAL_THRONE' || tile.type === 'TRADE_OUTPOST')
      ) {
        tile.ownerEmpireId = atkEmp.id;
        tile.ownerAllianceId = atkEmp.allianceId;
        tile.garrison = { infantry: 40, cavalry: 25, archers: 35, siege: 0 };
        territoryCaptured = true;
        atkEmp.scrolls += 1;
        cardLootCount = 2;
        this.awardRandomHeroCards(atkEmp, 2);
        if (tile.type === 'IMPERIAL_THRONE') {
          atkEmp.diamonds += 50;
        }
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
      defEmp.honorPoints += Math.max(8, Math.round(totalTroops(atkLosses) * 0.25));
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
      const totalLoot = Math.round(loot.food + loot.timber + loot.iron + loot.gold);
      const cardTag = cardLootCount > 0 ? ` · +${cardLootCount} Hero Card${cardLootCount > 1 ? 's' : ''}` : '';
      this.listener.onEmpireEvent(room.roomId, atkEmp.id, {
        kind: attackerWon ? 'victory' : 'warning',
        title: attackerWon ? 'Battle Victory' : 'Legion Defeated',
        detail: report.summary,
        celebration: attackerWon
          ? {
              id: uid('cel'),
              kind: 'battle',
              title: territoryCaptured ? 'TERRITORY CONQUERED' : 'GLORIOUS VICTORY',
              subtitle: report.summary,
              rewardsText: territoryCaptured
                ? `+1 Scroll · +8 Crystals${cardTag} · Banner Raised`
                : `+${totalLoot.toLocaleString()} Loot · +8 Crystals · +5 Medals${cardTag}`,
              mapX: battle.x,
              mapY: battle.y,
            }
          : undefined,
      });
    }
    if (defEmp && !defEmp.isAI) {
      this.listener.onEmpireEvent(room.roomId, defEmp.id, {
        kind: !attackerWon ? 'victory' : 'warning',
        title: !attackerWon ? 'Citadel Defended' : 'Walls Breached',
        detail: report.summary,
        celebration: !attackerWon
          ? {
              id: uid('cel'),
              kind: 'battle',
              title: 'CITADEL DEFENSE HELD',
              subtitle: report.summary,
              rewardsText: `+${Math.max(8, Math.round(totalTroops(atkLosses) * 0.25))} Honor Points`,
              mapX: battle.x,
              mapY: battle.y,
            }
          : undefined,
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
    for (const tile of room.tiles.values()) {
      if (
        tile.ownerAllianceId &&
        (tile.type === 'SANCTUARY' ||
          tile.type === 'IMPERIAL_THRONE' ||
          tile.type === 'TRADE_OUTPOST' ||
          tile.type === 'CITADEL')
      ) {
        const al = room.alliances.get(tile.ownerAllianceId);
        if (al) al.territoryCount += 1;
      }
    }
  }

  private tickAiWarlords(room: RoomState, now: number): void {
    const aiEmpires = Array.from(room.empires.values()).filter((e) => e.isAI);
    if (aiEmpires.length === 0) return;

    // Process 10 AI warlords per cycle smoothly so 28 bots stay active with low CPU overhead
    const batchSize = Math.min(10, aiEmpires.length);
    const resourceTiles: MapTile[] = [];
    const sanctuaries: MapTile[] = [];
    for (const t of room.tiles.values()) {
      if (
        t.type === 'FARM_NODE' ||
        t.type === 'TIMBER_NODE' ||
        t.type === 'IRON_NODE' ||
        t.type === 'GOLD_NODE'
      ) {
        resourceTiles.push(t);
      } else if (t.type === 'SANCTUARY') {
        sanctuaries.push(t);
      }
    }

    for (let i = 0; i < batchSize; i++) {
      const idx = (room.aiBatchCursor + i) % aiEmpires.length;
      const ai = aiEmpires[idx];

      // Heal wounded if any
      if (totalTroops(ai.woundedTroops) > 15) {
        this.healWoundedTroops(room, ai, 'all');
      }

      const candidates: BuildingId[] = ['granary', 'lumberyard', 'foundry', 'treasury', 'keep', 'barracks', 'tradeCenter', 'hospital'];
      const pickB = candidates[Math.floor(Math.random() * candidates.length)];
      if (ai.buildings[pickB].level < 8 && !ai.buildings[pickB].upgradingUntil) {
        this.upgradeBuilding(room, ai, pickB);
      }

      if (totalTroops(ai.troops) < 620) {
        const tPick = TROOP_KEYS[Math.floor(Math.random() * TROOP_KEYS.length)];
        this.trainTroops(room, ai, tPick, 18);
      }

      const activeMarches = Array.from(room.marches.values()).filter((m) => m.empireId === ai.id).length;
      if (activeMarches >= 1 || totalTroops(ai.troops) < 90) continue;

      const roll = Math.random();
      if (roll < 0.65 && resourceTiles.length > 0) {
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
      } else if (roll < 0.85 && now - room.createdAt > 25000) {
        const contestable = sanctuaries.filter((s) => s.ownerAllianceId !== ai.allianceId);
        if (contestable.length > 0) {
          const target = contestable[Math.floor(Math.random() * contestable.length)];
          this.dispatchMarch(room, ai, {
            targetX: target.x,
            targetY: target.y,
            missionType: 'ATTACK',
            heroId: ai.heroes.aldric.unlocked && !ai.heroes.aldric.assignedMarchId ? 'aldric' : null,
            attachDragon: !ai.dragon.assignedMarchId,
            troops: {
              infantry: Math.floor(ai.troops.infantry * 0.5),
              cavalry: Math.floor(ai.troops.cavalry * 0.5),
              archers: Math.floor(ai.troops.archers * 0.5),
              siege: Math.floor(ai.troops.siege * 0.5),
            },
          });
        }
      } else if (room.worldBosses.size > 0 && now - room.createdAt > 40000) {
        const boss = Array.from(room.worldBosses.values())[0];
        this.dispatchMarch(room, ai, {
          targetX: boss.x,
          targetY: boss.y,
          missionType: 'BOSS_STRIKE',
          heroId: null,
          attachDragon: false,
          bossId: boss.id,
          troops: {
            infantry: Math.floor(ai.troops.infantry * 0.3),
            cavalry: Math.floor(ai.troops.cavalry * 0.3),
            archers: Math.floor(ai.troops.archers * 0.3),
            siege: 0,
          },
        });
      }
    }

    room.aiBatchCursor = (room.aiBatchCursor + batchSize) % aiEmpires.length;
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

    if (emp.wallHp < emp.maxWallHp) {
      emp.wallHp = Math.min(emp.maxWallHp, emp.wallHp + 200);
      actionsTaken.push('Repaired Citadel Walls');
    }
    if (totalTroops(emp.woundedTroops) > 10) {
      this.healWoundedTroops(room, emp, 'all');
      actionsTaken.push('Healed Wounded at Hospital');
    }

    const underSiege = Array.from(room.battles.values()).some(
      (b) => !b.resolved && b.defender.empireId === emp.id
    );
    if (underSiege && now >= emp.dragon.shoutCooldownUntil && emp.crystals >= 10) {
      this.activateDragonShout(room, emp, 'glacial_bastion');
      actionsTaken.push('Activated Glacial Bastion Defense');
    }

    const buildOrder: BuildingId[] = [
      'keep', 'granary', 'lumberyard', 'foundry', 'treasury',
      'tradeCenter', 'hospital', 'watchtower', 'academy', 'barracks',
      'stables', 'archery', 'eyrie', 'tavern',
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

    if (totalTroops(emp.troops) < 1600) {
      const minTroop = TROOP_KEYS.reduce(
        (best, cur) => (emp.troops[cur] < emp.troops[best] ? cur : best),
        'infantry' as TroopType
      );
      const err = this.trainTroops(room, emp, minTroop, 25);
      if (!err) {
        actionsTaken.push(`Trained 25 ${TROOP_CONFIGS[minTroop].name}`);
      }
    }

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

    const activeMarches = Array.from(room.marches.values()).filter((m) => m.empireId === emp.id).length;
    if (activeMarches < 2 && totalTroops(emp.troops) >= 160) {
      const veins = Array.from(room.tiles.values())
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
      diamonds: emp.diamonds,
      relicShards: emp.relicShards,
      shieldUntil: emp.shieldUntil,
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
    if (typeof mutation.addDiamonds === 'number' && Number.isFinite(mutation.addDiamonds)) {
      emp.diamonds = Math.max(0, Math.min(10000000, Math.floor(emp.diamonds + mutation.addDiamonds)));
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
    if (typeof mutation.addRelicShards === 'number' && Number.isFinite(mutation.addRelicShards)) {
      emp.relicShards = Math.max(0, Math.floor(emp.relicShards + mutation.addRelicShards));
    }
    if (typeof mutation.grantShieldHours === 'number' && Number.isFinite(mutation.grantShieldHours)) {
      const hrs = Math.max(0, Math.min(72, mutation.grantShieldHours));
      emp.shieldUntil = hrs === 0 ? 0 : Math.max(Date.now(), emp.shieldUntil) + hrs * 3600 * 1000;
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
      diamonds: emp.diamonds,
      shielded: emp.shieldUntil > Date.now(),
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

  // ==========================================================================
  // World State Snapshot Export / Import (Survives Warm & Disk-Backed Restarts)
  // ==========================================================================

  public exportWorldState(): Record<string, unknown> {
    const roomsOut: Array<Record<string, unknown>> = [];
    for (const room of this.rooms.values()) {
      // Return active march troops cleanly in serialized copy without disrupting live room
      roomsOut.push({
        roomId: room.roomId,
        createdAt: room.createdAt,
        aiBatchCursor: room.aiBatchCursor,
        tiles: Array.from(room.tiles.values()),
        empires: Array.from(room.empires.values()),
        alliances: Array.from(room.alliances.values()),
        tradeOffers: Array.from(room.tradeOffers.values()),
        worldBosses: Array.from(room.worldBosses.values()),
        weatherZones: room.weatherZones,
        bounties: Array.from(room.bounties.values()),
        activeDecree: room.activeDecree,
        chat: room.chat.slice(-60),
        reports: room.reports.slice(-30),
        scoutReports: room.scoutReports.slice(-20),
      });
    }
    return {
      version: 1,
      savedAt: Date.now(),
      rooms: roomsOut,
    };
  }

  public importWorldState(raw: unknown): number {
    if (!raw || typeof raw !== 'object') return 0;
    const obj = raw as { rooms?: unknown[] };
    if (!Array.isArray(obj.rooms) || obj.rooms.length === 0) return 0;

    let restoredRooms = 0;
    const now = Date.now();
    for (const item of obj.rooms) {
      if (!item || typeof item !== 'object') continue;
      const r = item as Record<string, unknown>;
      const roomId = typeof r.roomId === 'string' && r.roomId ? r.roomId : 'VALORIA-1';
      const tilesArr = Array.isArray(r.tiles) ? (r.tiles as MapTile[]) : [];
      const empiresArr = Array.isArray(r.empires) ? (r.empires as Empire[]) : [];
      if (tilesArr.length === 0 || empiresArr.length === 0) continue;

      const room: RoomState = {
        roomId,
        createdAt: Number(r.createdAt || now),
        lastTickAt: now,
        lastCombatTickAt: now,
        lastAiTickAt: now,
        lastWorldTickAt: now,
        aiBatchCursor: Math.max(0, Math.floor(Number(r.aiBatchCursor || 0))),
        tiles: new Map<string, MapTile>(),
        empires: new Map<string, Empire>(),
        sessions: new Map<string, string>(),
        marches: new Map<string, March>(),
        rallies: new Map<string, Rally>(),
        battles: new Map<string, ActiveBattle>(),
        alliances: new Map<string, Alliance>(),
        tradeOffers: new Map<string, TradeOffer>(),
        worldBosses: new Map<string, WorldBoss>(),
        weatherZones: Array.isArray(r.weatherZones) ? (r.weatherZones as ActiveWeatherZone[]) : [],
        bounties: new Map<string, BountyContract>(),
        activeDecree: (r.activeDecree as EmperorDecree | null) || null,
        chat: Array.isArray(r.chat) ? (r.chat as ChatMessage[]).slice(-60) : [],
        reports: Array.isArray(r.reports) ? (r.reports as BattleReport[]).slice(-30) : [],
        scoutReports: Array.isArray(r.scoutReports) ? (r.scoutReports as ScoutReport[]).slice(-20) : [],
      };

      for (const t of tilesArr) {
        if (t && typeof t.x === 'number' && typeof t.y === 'number') {
          room.tiles.set(tileKey(t.x, t.y), t);
        }
      }
      for (const emp of empiresArr) {
        if (!emp || !emp.id) continue;
        // Ensure all new heroes/card fields exist on restored empires and clear stale march assignments
        if (!emp.heroes) emp.heroes = {} as Empire['heroes'];
        for (const hId of HERO_KEYS) {
          if (!emp.heroes[hId]) {
            emp.heroes[hId] = {
              id: hId,
              unlocked: hId === 'aldric',
              level: 1,
              xp: 0,
              cards: hId === 'aldric' ? 5 : 0,
              stars: 1,
              assignedMarchId: null,
            };
          } else {
            emp.heroes[hId].assignedMarchId = null;
            if (typeof emp.heroes[hId].cards !== 'number') emp.heroes[hId].cards = 0;
            if (typeof emp.heroes[hId].stars !== 'number') emp.heroes[hId].stars = 1;
          }
        }
        if (typeof emp.tavernPity !== 'number') emp.tavernPity = 0;
        if (emp.dragon) emp.dragon.assignedMarchId = null;
        if (!emp.buildingLayout) {
          emp.buildingLayout = { ...DEFAULT_BUILDING_LAYOUT };
        }
        if (!emp.dailyQuests || emp.dailyQuests.dateKey !== getDailyDateKey(now)) {
          emp.dailyQuests = createDefaultDailyQuests(getDailyDateKey(now));
        }
        room.empires.set(emp.id, emp);
      }
      if (Array.isArray(r.alliances)) {
        for (const al of r.alliances as Alliance[]) {
          if (al && al.id) room.alliances.set(al.id, al);
        }
      }
      if (Array.isArray(r.tradeOffers)) {
        for (const off of r.tradeOffers as TradeOffer[]) {
          if (off && off.id) room.tradeOffers.set(off.id, off);
        }
      }
      if (Array.isArray(r.worldBosses)) {
        for (const b of r.worldBosses as WorldBoss[]) {
          if (b && b.id) room.worldBosses.set(b.id, b);
        }
      }
      if (Array.isArray(r.bounties)) {
        for (const bnt of r.bounties as BountyContract[]) {
          if (bnt && bnt.id) room.bounties.set(bnt.id, bnt);
        }
      }
      this.rooms.set(roomId, room);
      restoredRooms += 1;
    }
    return restoredRooms;
  }
}
