export type ResourceType = 'food' | 'timber' | 'iron' | 'gold';

export type TroopType = 'infantry' | 'cavalry' | 'archers' | 'siege';

export type BuildingId =
  | 'keep'
  | 'tavern'
  | 'eyrie'
  | 'classGuild'
  | 'academy'
  | 'allianceHall'
  | 'watchtower'
  | 'barracks'
  | 'stables'
  | 'archery'
  | 'granary'
  | 'lumberyard'
  | 'foundry'
  | 'treasury';

export type TechId =
  | 'phalanx'
  | 'stirrups'
  | 'bodkin'
  | 'siegecraft'
  | 'logistics'
  | 'draconicBond';

export type HeroId =
  | 'aldric'
  | 'cael'
  | 'seraphina'
  | 'rozen'
  | 'blackPrince'
  | 'lionheart'
  | 'beastQueen'
  | 'immortal'
  | 'ignis';

export type HeroRarity = 'Rare' | 'Epic' | 'Legendary';
export type SkillRange = 'Short' | 'Medium' | 'Long';
export type EmpireClass = 'none' | 'farmer' | 'raider' | 'trader';
export type DragonAspect = 'fire' | 'ice';
export type DragonShoutType = 'wyrmfire_fury' | 'glacial_bastion' | 'sky_terror';

export type MissionType =
  | 'ATTACK'
  | 'GATHER'
  | 'SCOUT'
  | 'RALLY_STRIKE'
  | 'REINFORCE';

export type TileType =
  | 'PLAINS'
  | 'CITADEL'
  | 'FARM_NODE'
  | 'TIMBER_NODE'
  | 'IRON_NODE'
  | 'GOLD_NODE'
  | 'SANCTUARY'
  | 'IMPERIAL_THRONE';

export type ResourceBag = Record<ResourceType, number>;
export type TroopBag = Record<TroopType, number>;

export interface BuildingState {
  id: BuildingId;
  level: number;
  upgradingUntil: number | null;
}

export interface HeroState {
  id: HeroId;
  unlocked: boolean;
  level: number;
  xp: number;
  assignedMarchId: string | null;
}

export interface DragonState {
  name: string;
  aspect: DragonAspect;
  level: number;
  breathCharge: number; // 0 to 100
  assignedMarchId: string | null;
  activeShout: { type: DragonShoutType; label: string; expiresAt: number } | null;
  shoutCooldownUntil: number;
}

export interface Empire {
  id: string;
  uid?: string | null;
  name: string;
  bannerColor: string;
  isAI: boolean;
  isAdminEmpire?: boolean;
  autoPilot?: boolean;
  lastAutoAction?: string;
  x: number;
  y: number;
  empireClass: EmpireClass;
  resources: ResourceBag;
  productionRates: ResourceBag; // per second
  scrolls: number; // Tavern recruitment scrolls
  crystals: number; // Dragon crystals
  medals: number; // Wisdom medals for hero promotions
  buildings: Record<BuildingId, BuildingState>;
  research: Record<TechId, number>;
  activeResearch: { techId: TechId; finishAt: number } | null;
  troops: TroopBag;
  heroes: Record<HeroId, HeroState>;
  dragon: DragonState;
  allianceId: string | null;
  wallHp: number;
  maxWallHp: number;
  powerScore: number;
  kills: number;
  claimedQuests: string[];
  lastUpdated: number;
}

export interface SavedProfilePayload {
  uid: string;
  displayName: string;
  bannerColor: string;
  roomId: string;
  empireClass: EmpireClass;
  keepLevel: number;
  powerScore: number;
  kills: number;
  scrolls: number;
  crystals: number;
  medals: number;
  dragonLevel: number;
  dragonAspect: DragonAspect;
  resources: ResourceBag;
  troops: TroopBag;
  buildingLevels: Record<string, number>;
  researchLevels: Record<string, number>;
  unlockedHeroes: string[];
  claimedQuests: string[];
}

export type AiAccessStatus = 'none' | 'pending' | 'approved' | 'rejected';

export interface AiAccessRequestRecord {
  uid: string;
  email: string;
  displayName: string;
  status: 'pending' | 'approved' | 'rejected';
  reason: string;
  grantToken: string;
  reviewedByEmail: string;
}

export interface AdminEmpireMutation {
  addResources?: Partial<ResourceBag>;
  setResources?: Partial<ResourceBag>;
  addScrolls?: number;
  addCrystals?: number;
  addMedals?: number;
  addTroops?: Partial<TroopBag>;
  setTroops?: Partial<TroopBag>;
  keepLevel?: number;
  dragonLevel?: number;
  dragonAspect?: DragonAspect;
  unlockAllHeroes?: boolean;
  repairWalls?: boolean;
  autoPilot?: boolean;
  triggerAutoStep?: boolean;
}

export interface MapTile {
  x: number;
  y: number;
  type: TileType;
  label: string;
  level: number;
  ownerEmpireId: string | null;
  ownerAllianceId: string | null;
  resourceRemaining: number;
  garrison: TroopBag;
  buffText?: string;
}

export interface March {
  id: string;
  empireId: string;
  empireName: string;
  bannerColor: string;
  allianceId: string | null;
  originX: number;
  originY: number;
  targetX: number;
  targetY: number;
  departedAt: number;
  arrivesAt: number;
  returning: boolean;
  missionType: MissionType;
  heroId: HeroId | null;
  dragonAttached: boolean;
  dragonAspect: DragonAspect;
  troops: TroopBag;
  cargo: ResourceBag;
  rallyId: string | null;
}

export interface Rally {
  id: string;
  allianceId: string;
  allianceTag: string;
  leaderEmpireId: string;
  leaderName: string;
  targetX: number;
  targetY: number;
  targetLabel: string;
  createdAt: number;
  launchAt: number;
  launched: boolean;
  participants: Array<{
    empireId: string;
    empireName: string;
    heroId: HeroId | null;
    dragonAttached: boolean;
    troops: TroopBag;
  }>;
}

export interface BattleParticipantSide {
  empireId: string;
  name: string;
  bannerColor: string;
  allianceTag: string | null;
  heroId: HeroId | null;
  heroLevel: number;
  dragonLevel: number;
  dragonAspect: DragonAspect;
  skillCooldownUntil: number;
  skillActiveUntil: number;
  skillName: string;
  initialTroops: TroopBag;
  currentTroops: TroopBag;
  hp: number;
  maxHp: number;
}

export interface BattleLogEntry {
  timestamp: number;
  text: string;
  kind: 'clash' | 'skill' | 'dragon' | 'victory';
}

export interface ActiveBattle {
  id: string;
  x: number;
  y: number;
  locationLabel: string;
  startedAt: number;
  round: number;
  attacker: BattleParticipantSide;
  defender: BattleParticipantSide;
  logs: BattleLogEntry[];
  resolved: boolean;
  winnerSide: 'attacker' | 'defender' | null;
}

export interface BattleReport {
  id: string;
  timestamp: number;
  x: number;
  y: number;
  locationLabel: string;
  attackerId: string;
  attackerName: string;
  defenderId: string;
  defenderName: string;
  winnerSide: 'attacker' | 'defender';
  attackerLosses: TroopBag;
  defenderLosses: TroopBag;
  loot: ResourceBag;
  territoryCaptured: boolean;
  summary: string;
}

export interface ScoutReport {
  id: string;
  timestamp: number;
  viewerEmpireId: string;
  targetX: number;
  targetY: number;
  targetName: string;
  wallHp: number;
  resources: ResourceBag;
  troops: TroopBag;
  dragonLevel: number;
}

export interface Alliance {
  id: string;
  name: string;
  tag: string;
  motto: string;
  color: string;
  leaderEmpireId: string;
  memberIds: string[];
  territoryCount: number;
}

export interface ChatMessage {
  id: string;
  timestamp: number;
  channel: 'realm' | 'alliance';
  allianceId: string | null;
  senderId: string;
  senderName: string;
  senderTag: string | null;
  text: string;
}

export interface RealmSnapshot {
  roomId: string;
  serverTime: number;
  mapSize: number;
  tiles: MapTile[];
  empires: Empire[];
  marches: March[];
  rallies: Rally[];
  battles: ActiveBattle[];
  alliances: Alliance[];
  chat: ChatMessage[];
  reports: BattleReport[];
  scoutReports: ScoutReport[];
}

export interface RoomSummary {
  roomId: string;
  humanCount: number;
  aiCount: number;
  throneHolder: string;
  activeBattles: number;
}

// ============================================================================
// Static Definitions & Balance Formulas
// ============================================================================

export const MAP_SIZE = 96;
export const ADMIN_EMAIL = 'infovareports@gmail.com';

export const BANNER_COLORS = [
  { id: 'gold', label: 'Imperial Gold', hex: '#D4AF37' },
  { id: 'crimson', label: 'Scarlet Legion', hex: '#DC2626' },
  { id: 'emerald', label: 'Emerald Crown', hex: '#10B981' },
  { id: 'cobalt', label: 'Sapphire Guard', hex: '#3B82F6' },
  { id: 'amber', label: 'Bronze Wyrm', hex: '#F59E0B' },
] as const;

export const ARTWORK_PATHS = {
  citadelKeep: '/src/assets/images/citadel_keep_artwork_1795702230814.jpg',
  citadelInsideCity: '/src/assets/images/citadel_inside_city_1795846512506.jpg',
  warDragon: '/src/assets/images/war_dragon_portrait_1795702232100.jpg',
  heroAldric: '/src/assets/images/hero_marshal_aldric_1795702232876.jpg',
  heroSeraphina: '/src/assets/images/hero_valkyrie_seraphina_1795702232724.jpg',
  heroCael: '/src/assets/images/hero_tactician_cael_1795702233504.jpg',
  heroBlackPrince: '/src/assets/images/hero_black_prince_1795846514489.jpg',
  heroLionheart: '/src/assets/images/hero_lionheart_1795846514340.jpg',
  heroBeastQueen: '/src/assets/images/hero_beast_queen_1795846514612.jpg',
  heroImmortal: '/src/assets/images/hero_immortal_zhou_1795846515697.jpg',
  heroRozen: '/src/assets/images/hero_rozen_mage_1795846515195.jpg',
  heroIgnis: '/src/assets/images/hero_archmage_ignis_1795846516679.jpg',
  buildingBarracks: '/src/assets/images/building_barracks_art_1795845418390.jpg',
  buildingAcademy: '/src/assets/images/building_academy_art_1795845418219.jpg',
  buildingEconomy: '/src/assets/images/building_economy_art_1795845419121.jpg',
  mapThrone: '/src/assets/images/map_throne_citadel_1795845418440.jpg',
  mapCastle: '/src/assets/images/map_castle_emblem_1795845419040.jpg',
} as const;

export interface BuildingConfig {
  id: BuildingId;
  name: string;
  district: 'core' | 'military' | 'economy';
  description: string;
  maxLevel: number;
  baseCost: ResourceBag;
  baseBuildSeconds: number;
  effectPerLevel: string;
  // Percentage coordinates on the Inside-Castle aerial city map
  mapPos: { x: number; y: number };
}

export const BUILDING_CONFIGS: Record<BuildingId, BuildingConfig> = {
  keep: {
    id: 'keep',
    name: 'Castle Keep',
    district: 'core',
    description: 'Seat of sovereignty. Unlocks higher building tiers, march slots, and wall strength.',
    maxLevel: 25,
    baseCost: { food: 180, timber: 220, iron: 160, gold: 120 },
    baseBuildSeconds: 7,
    effectPerLevel: '+600 Wall HP & unlocks max building tiers',
    mapPos: { x: 52, y: 52 },
  },
  eyrie: {
    id: 'eyrie',
    name: 'Dragon Altar',
    district: 'core',
    description: 'Volcanic Ice & Fire shrine. Awaken Wyrms, switch Frost/Fire aspect, and cast Dragon Shouts.',
    maxLevel: 25,
    baseCost: { food: 220, timber: 160, iron: 200, gold: 160 },
    baseBuildSeconds: 9,
    effectPerLevel: '+12% Dragon Breath power & Dragon Shouts',
    mapPos: { x: 46, y: 19 },
  },
  tavern: {
    id: 'tavern',
    name: 'The Tavern',
    district: 'core',
    description: 'Recruit Rare, Epic, and Legendary Ice & Fire Heroes using Recruitment Scrolls or Gold.',
    maxLevel: 20,
    baseCost: { food: 130, timber: 170, iron: 120, gold: 140 },
    baseBuildSeconds: 6,
    effectPerLevel: 'Summons new Heroes & grants bonus Wisdom Medals',
    mapPos: { x: 76, y: 37 },
  },
  academy: {
    id: 'academy',
    name: 'War Academy',
    district: 'core',
    description: 'Research military tactics, siege engineering, and dragon-bonding doctrines.',
    maxLevel: 25,
    baseCost: { food: 140, timber: 180, iron: 140, gold: 150 },
    baseBuildSeconds: 8,
    effectPerLevel: '+6% research speed & unlocks doctrines',
    mapPos: { x: 63, y: 25 },
  },
  classGuild: {
    id: 'classGuild',
    name: 'Class Guild',
    district: 'core',
    description: 'Choose your Sovereign Class (Farmer, Raider, or Trader) for empire-wide specialization.',
    maxLevel: 15,
    baseCost: { food: 110, timber: 140, iron: 110, gold: 120 },
    baseBuildSeconds: 6,
    effectPerLevel: 'Amplifies Farmer, Raider, or Trader class mastery',
    mapPos: { x: 41, y: 72 },
  },
  allianceHall: {
    id: 'allianceHall',
    name: 'Alliance Hall',
    district: 'core',
    description: 'Coordinate coalition rallies and expand coalition garrison capacity.',
    maxLevel: 20,
    baseCost: { food: 120, timber: 160, iron: 120, gold: 110 },
    baseBuildSeconds: 6,
    effectPerLevel: '+15% Rally capacity & coalition speed',
    mapPos: { x: 49, y: 84 },
  },
  watchtower: {
    id: 'watchtower',
    name: 'Watchtower',
    district: 'core',
    description: 'Detects incoming hostile marches early and bolsters Citadel garrison defense.',
    maxLevel: 20,
    baseCost: { food: 100, timber: 140, iron: 110, gold: 80 },
    baseBuildSeconds: 5,
    effectPerLevel: '+8% Citadel defense & scout accuracy',
    mapPos: { x: 11, y: 56 },
  },
  barracks: {
    id: 'barracks',
    name: 'Royal Barracks',
    district: 'military',
    description: 'Trains disciplined Shieldmen Infantry who counter Cavalry charges.',
    maxLevel: 25,
    baseCost: { food: 110, timber: 130, iron: 100, gold: 60 },
    baseBuildSeconds: 5,
    effectPerLevel: '+10% Infantry training yield',
    mapPos: { x: 31, y: 29 },
  },
  stables: {
    id: 'stables',
    name: 'Knights Stables',
    district: 'military',
    description: 'Breeds armored Lancer Cavalry to flank and shatter Archer lines.',
    maxLevel: 25,
    baseCost: { food: 130, timber: 120, iron: 110, gold: 75 },
    baseBuildSeconds: 5,
    effectPerLevel: '+10% Cavalry training yield',
    mapPos: { x: 24, y: 49 },
  },
  archery: {
    id: 'archery',
    name: 'Archery Range',
    district: 'military',
    description: 'Equips Longbowmen and Siege Rams to rain arrows on Infantry and breach walls.',
    maxLevel: 25,
    baseCost: { food: 100, timber: 150, iron: 90, gold: 70 },
    baseBuildSeconds: 5,
    effectPerLevel: '+10% Archer & Siege output',
    mapPos: { x: 19, y: 41 },
  },
  granary: {
    id: 'granary',
    name: 'Wheat Farms',
    district: 'economy',
    description: 'Cultivates harvests to sustain large armies and feed your War Dragon.',
    maxLevel: 25,
    baseCost: { food: 70, timber: 110, iron: 60, gold: 40 },
    baseBuildSeconds: 4,
    effectPerLevel: '+8 Food/sec production',
    mapPos: { x: 24, y: 72 },
  },
  lumberyard: {
    id: 'lumberyard',
    name: 'Timber Mill',
    district: 'economy',
    description: 'Mills seasoned oak and pine for fortifications and siege rams.',
    maxLevel: 25,
    baseCost: { food: 90, timber: 80, iron: 70, gold: 40 },
    baseBuildSeconds: 4,
    effectPerLevel: '+8 Timber/sec production',
    mapPos: { x: 86, y: 66 },
  },
  foundry: {
    id: 'foundry',
    name: 'Iron Foundry',
    district: 'economy',
    description: 'Smelts high-carbon steel for plate armor, lances, and arrowheads.',
    maxLevel: 25,
    baseCost: { food: 100, timber: 110, iron: 70, gold: 50 },
    baseBuildSeconds: 5,
    effectPerLevel: '+7 Iron/sec production',
    mapPos: { x: 88, y: 48 },
  },
  treasury: {
    id: 'treasury',
    name: 'Gold Treasury',
    district: 'economy',
    description: 'Collects realm taxes and mints gold sovereigns for heroes and research.',
    maxLevel: 25,
    baseCost: { food: 110, timber: 110, iron: 100, gold: 60 },
    baseBuildSeconds: 5,
    effectPerLevel: '+6 Gold/sec production',
    mapPos: { x: 73, y: 74 },
  },
};

export interface TroopConfig {
  id: TroopType;
  name: string;
  role: string;
  counteredBy: string;
  strongAgainst: string;
  attack: number;
  defense: number;
  hp: number;
  speed: number;
  carry: number;
  cost: ResourceBag;
  power: number;
}

export const TROOP_CONFIGS: Record<TroopType, TroopConfig> = {
  infantry: {
    id: 'infantry',
    name: 'Shieldmen',
    role: 'Frontline Phalanx',
    strongAgainst: 'Cavalry (+35%)',
    counteredBy: 'Archers',
    attack: 14,
    defense: 22,
    hp: 95,
    speed: 1.0,
    carry: 18,
    cost: { food: 12, timber: 8, iron: 10, gold: 4 },
    power: 12,
  },
  cavalry: {
    id: 'cavalry',
    name: 'Lancers',
    role: 'Shock Flankers',
    strongAgainst: 'Archers (+35%)',
    counteredBy: 'Infantry',
    attack: 22,
    defense: 15,
    hp: 85,
    speed: 1.45,
    carry: 24,
    cost: { food: 16, timber: 10, iron: 12, gold: 7 },
    power: 15,
  },
  archers: {
    id: 'archers',
    name: 'Longbowmen',
    role: 'Ranged Volley',
    strongAgainst: 'Infantry (+35%)',
    counteredBy: 'Cavalry',
    attack: 24,
    defense: 10,
    hp: 70,
    speed: 1.15,
    carry: 14,
    cost: { food: 10, timber: 16, iron: 8, gold: 6 },
    power: 14,
  },
  siege: {
    id: 'siege',
    name: 'Siege Rams',
    role: 'Wall Breachers',
    strongAgainst: 'Citadel Walls (+60%)',
    counteredBy: 'Cavalry & Archers',
    attack: 30,
    defense: 12,
    hp: 120,
    speed: 0.78,
    carry: 45,
    cost: { food: 14, timber: 28, iron: 20, gold: 12 },
    power: 22,
  },
};

export interface HeroConfig {
  id: HeroId;
  name: string;
  title: string;
  rarity: HeroRarity;
  skillRange: SkillRange;
  specialty: string;
  portrait: string;
  unlockKeepLevel: number;
  recruitCost: ResourceBag;
  passiveBonus: string;
  skillName: string;
  skillDescription: string;
  skillCooldownSeconds: number;
}

export const HERO_CONFIGS: Record<HeroId, HeroConfig> = {
  aldric: {
    id: 'aldric',
    name: 'Marshal Aldric',
    title: 'Bastion of the Iron Gate',
    rarity: 'Rare',
    skillRange: 'Short',
    specialty: 'Infantry & Siege Defense',
    portrait: ARTWORK_PATHS.heroAldric,
    unlockKeepLevel: 1,
    recruitCost: { food: 0, timber: 0, iron: 0, gold: 0 },
    passiveBonus: '+18% Infantry & Siege Armor',
    skillName: 'Iron Shield Wall',
    skillDescription: 'Fortifies legion armor by 45% and heals frontline troops for 6s.',
    skillCooldownSeconds: 9,
  },
  cael: {
    id: 'cael',
    name: 'Tactician Cael',
    title: 'Master of Blackfeather',
    rarity: 'Rare',
    skillRange: 'Long',
    specialty: 'Archers & March Tempo',
    portrait: ARTWORK_PATHS.heroCael,
    unlockKeepLevel: 1,
    recruitCost: { food: 220, timber: 300, iron: 200, gold: 280 },
    passiveBonus: '+22% Archer Attack & +20% March Speed',
    skillName: 'Blackfeather Volley',
    skillDescription: 'Unleashes armor-piercing longbow volleys that shred enemy frontlines.',
    skillCooldownSeconds: 8,
  },
  seraphina: {
    id: 'seraphina',
    name: 'General Seraphina',
    title: 'Scion of Wyrmfire',
    rarity: 'Epic',
    skillRange: 'Medium',
    specialty: 'Dragon Synergy & Cavalry',
    portrait: ARTWORK_PATHS.heroSeraphina,
    unlockKeepLevel: 1,
    recruitCost: { food: 320, timber: 240, iron: 320, gold: 380 },
    passiveBonus: '+20% Cavalry Attack & Dragon Fury',
    skillName: 'Dragonfire Barrage',
    skillDescription: 'Calls searing Wyrmfire across enemy ranks, dealing heavy AoE damage.',
    skillCooldownSeconds: 10,
  },
  rozen: {
    id: 'rozen',
    name: 'Rozen the Enchantress',
    title: 'Sovereign of Ice & Flame',
    rarity: 'Epic',
    skillRange: 'Long',
    specialty: 'Legion Healing & Hybrid Magic',
    portrait: ARTWORK_PATHS.heroRozen,
    unlockKeepLevel: 2,
    recruitCost: { food: 340, timber: 280, iron: 280, gold: 450 },
    passiveBonus: '+16% All Troops HP & Frost/Fire Aura',
    skillName: 'Frostfire Renewal',
    skillDescription: 'Restores 18% Legion Morale while scorching opposing ranks.',
    skillCooldownSeconds: 10,
  },
  blackPrince: {
    id: 'blackPrince',
    name: 'Black Prince Vane',
    title: 'Reign of Chaos Conqueror',
    rarity: 'Legendary',
    skillRange: 'Medium',
    specialty: 'Cavalry Blitz & Territory Siege',
    portrait: ARTWORK_PATHS.heroBlackPrince,
    unlockKeepLevel: 2,
    recruitCost: { food: 450, timber: 350, iron: 500, gold: 650 },
    passiveBonus: '+32% Cavalry Shock & +25% March Speed',
    skillName: 'Obsidian Blitz',
    skillDescription: 'Devastating armored cavalry cleave dealing massive burst damage.',
    skillCooldownSeconds: 9,
  },
  lionheart: {
    id: 'lionheart',
    name: 'Lionheart Cedric',
    title: 'Crusader King',
    rarity: 'Legendary',
    skillRange: 'Short',
    specialty: 'Unbreakable Infantry Phalanx',
    portrait: ARTWORK_PATHS.heroLionheart,
    unlockKeepLevel: 2,
    recruitCost: { food: 500, timber: 400, iron: 550, gold: 680 },
    passiveBonus: '+35% Infantry Defense & +15% Counter Damage',
    skillName: 'Royal Aegis',
    skillDescription: 'Grants near-invulnerability for 5s and rallies wounded Shieldmen.',
    skillCooldownSeconds: 10,
  },
  beastQueen: {
    id: 'beastQueen',
    name: 'Beast Queen Freya',
    title: 'Huntress of the Frost Peaks',
    rarity: 'Legendary',
    skillRange: 'Long',
    specialty: 'Frost Archers & Ambush',
    portrait: ARTWORK_PATHS.heroBeastQueen,
    unlockKeepLevel: 3,
    recruitCost: { food: 420, timber: 560, iron: 360, gold: 700 },
    passiveBonus: '+36% Archer Damage & +20% Gather Yield',
    skillName: 'Glacial Arrowstorm',
    skillDescription: 'Freezes enemy vanguard momentum and deals heavy piercing hail damage.',
    skillCooldownSeconds: 9,
  },
  immortal: {
    id: 'immortal',
    name: 'The Immortal Zhou',
    title: 'Undying Dragon General',
    rarity: 'Legendary',
    skillRange: 'Short',
    specialty: 'All-Troop Command & Counterstrike',
    portrait: ARTWORK_PATHS.heroImmortal,
    unlockKeepLevel: 3,
    recruitCost: { food: 520, timber: 440, iron: 580, gold: 760 },
    passiveBonus: '+26% All Legion Attack & Defense',
    skillName: 'Imperial Dragon Cleave',
    skillDescription: 'Strikes enemy ranks twice and reflects 25% incoming damage.',
    skillCooldownSeconds: 9,
  },
  ignis: {
    id: 'ignis',
    name: 'Archmage Ignis',
    title: 'Lord of Volcanic Siege',
    rarity: 'Legendary',
    skillRange: 'Long',
    specialty: 'Siege Bombardment & Wyrmfire',
    portrait: ARTWORK_PATHS.heroIgnis,
    unlockKeepLevel: 4,
    recruitCost: { food: 460, timber: 540, iron: 520, gold: 820 },
    passiveBonus: '+45% Siege Attack & +25% Dragon Damage',
    skillName: 'Cataclysmic Meteor',
    skillDescription: 'Rains molten siege fire onto fortifications and defending armies.',
    skillCooldownSeconds: 11,
  },
};

export interface TechConfig {
  id: TechId;
  name: string;
  branch: 'military' | 'empire';
  maxLevel: number;
  baseCost: ResourceBag;
  baseSeconds: number;
  effectText: string;
}

export const TECH_CONFIGS: Record<TechId, TechConfig> = {
  phalanx: {
    id: 'phalanx',
    name: 'Steel Phalanx',
    branch: 'military',
    maxLevel: 5,
    baseCost: { food: 180, timber: 140, iron: 220, gold: 160 },
    baseSeconds: 8,
    effectText: '+8% Infantry Attack & Defense per level',
  },
  stirrups: {
    id: 'stirrups',
    name: 'Heavy Stirrups',
    branch: 'military',
    maxLevel: 5,
    baseCost: { food: 200, timber: 160, iron: 200, gold: 180 },
    baseSeconds: 8,
    effectText: '+8% Cavalry Attack & Speed per level',
  },
  bodkin: {
    id: 'bodkin',
    name: 'Bodkin Broadheads',
    branch: 'military',
    maxLevel: 5,
    baseCost: { food: 160, timber: 240, iron: 160, gold: 170 },
    baseSeconds: 8,
    effectText: '+9% Archer Piercing Damage per level',
  },
  siegecraft: {
    id: 'siegecraft',
    name: 'Bastion Siegecraft',
    branch: 'military',
    maxLevel: 5,
    baseCost: { food: 180, timber: 260, iron: 240, gold: 200 },
    baseSeconds: 9,
    effectText: '+12% Siege Wall Damage per level',
  },
  logistics: {
    id: 'logistics',
    name: 'Imperial Logistics',
    branch: 'empire',
    maxLevel: 5,
    baseCost: { food: 150, timber: 150, iron: 120, gold: 140 },
    baseSeconds: 7,
    effectText: '+10% March Speed & Gather Rate per level',
  },
  draconicBond: {
    id: 'draconicBond',
    name: 'Draconic Covenant',
    branch: 'empire',
    maxLevel: 5,
    baseCost: { food: 220, timber: 180, iron: 220, gold: 250 },
    baseSeconds: 10,
    effectText: '+15% War Dragon Combat Power per level',
  },
};

export interface SovereignQuest {
  id: string;
  title: string;
  description: string;
  rewardText: string;
  scrolls: number;
  crystals: number;
  medals: number;
  gold: number;
}

export const SOVEREIGN_QUESTS: SovereignQuest[] = [
  {
    id: 'q_keep_2',
    title: 'Raise the Citadel Keep',
    description: 'Upgrade your Castle Keep to Level 2 or higher.',
    rewardText: '+2 Scrolls · +25 Crystals · +200 Gold',
    scrolls: 2,
    crystals: 25,
    medals: 10,
    gold: 200,
  },
  {
    id: 'q_class',
    title: 'Choose Your Sovereign Class',
    description: 'Select Farmer, Raider, or Trader at the Class Guild.',
    rewardText: '+2 Scrolls · +20 Medals · +250 Gold',
    scrolls: 2,
    crystals: 15,
    medals: 20,
    gold: 250,
  },
  {
    id: 'q_army_400',
    title: 'Assemble an Imperial Legion',
    description: 'Reach 400+ total troops in your Citadel garrison.',
    rewardText: '+3 Scrolls · +30 Crystals · +300 Gold',
    scrolls: 3,
    crystals: 30,
    medals: 25,
    gold: 300,
  },
  {
    id: 'q_dragon_2',
    title: 'Awaken the Wyrm',
    description: 'Empower your War Dragon to Tier 2 at the Dragon Altar.',
    rewardText: '+3 Scrolls · +40 Crystals · +350 Gold',
    scrolls: 3,
    crystals: 40,
    medals: 30,
    gold: 350,
  },
  {
    id: 'q_heroes_3',
    title: 'Council of Heroes',
    description: 'Unlock at least 3 Hero Commanders via The Tavern or direct recruitment.',
    rewardText: '+4 Scrolls · +50 Medals · +500 Gold',
    scrolls: 4,
    crystals: 35,
    medals: 50,
    gold: 500,
  },
];

export function getBuildingUpgradeCost(id: BuildingId, currentLevel: number): ResourceBag {
  const cfg = BUILDING_CONFIGS[id];
  const mult = Math.pow(1.36, currentLevel - 1);
  return {
    food: Math.round(cfg.baseCost.food * mult),
    timber: Math.round(cfg.baseCost.timber * mult),
    iron: Math.round(cfg.baseCost.iron * mult),
    gold: Math.round(cfg.baseCost.gold * mult),
  };
}

export function getBuildingUpgradeSeconds(id: BuildingId, currentLevel: number): number {
  const cfg = BUILDING_CONFIGS[id];
  return Math.round(cfg.baseBuildSeconds * Math.pow(1.24, currentLevel - 1));
}

export function getTechCost(id: TechId, currentLevel: number): ResourceBag {
  const cfg = TECH_CONFIGS[id];
  const mult = Math.pow(1.42, currentLevel);
  return {
    food: Math.round(cfg.baseCost.food * mult),
    timber: Math.round(cfg.baseCost.timber * mult),
    iron: Math.round(cfg.baseCost.iron * mult),
    gold: Math.round(cfg.baseCost.gold * mult),
  };
}

export function getHeroUpgradeCost(level: number): ResourceBag {
  const mult = Math.pow(1.32, level - 1);
  return {
    food: Math.round(120 * mult),
    timber: Math.round(90 * mult),
    iron: Math.round(110 * mult),
    gold: Math.round(140 * mult),
  };
}

export function getDragonEmpowerCost(level: number): ResourceBag {
  const mult = Math.pow(1.4, level - 1);
  return {
    food: Math.round(200 * mult),
    timber: Math.round(100 * mult),
    iron: Math.round(160 * mult),
    gold: Math.round(180 * mult),
  };
}

export function totalTroops(bag: TroopBag): number {
  return bag.infantry + bag.cavalry + bag.archers + bag.siege;
}

// ============================================================================
// WebSocket Protocol Contracts
// ============================================================================

export type ClientWsMessage =
  | {
      type: 'room:join';
      payload: {
        roomId: string;
        playerName: string;
        bannerColor: string;
        sessionToken?: string;
        idToken: string;
        firebaseUid?: string;
        savedProfile?: SavedProfilePayload;
        claimAdminCitadel?: boolean;
      };
    }
  | { type: 'building:upgrade'; payload: { buildingId: BuildingId } }
  | { type: 'building:instant'; payload: { buildingId: BuildingId } }
  | { type: 'troop:train'; payload: { troopType: TroopType; count: number } }
  | { type: 'tech:research'; payload: { techId: TechId } }
  | { type: 'hero:recruit'; payload: { heroId: HeroId } }
  | { type: 'hero:tavern_summon'; payload: { useScroll: boolean } }
  | { type: 'hero:upgrade'; payload: { heroId: HeroId } }
  | { type: 'empire:choose_class'; payload: { empireClass: EmpireClass } }
  | { type: 'empire:toggle_autopilot'; payload: { enabled: boolean } }
  | { type: 'dragon:empower'; payload: Record<string, never> }
  | { type: 'dragon:switch_aspect'; payload: { aspect: DragonAspect } }
  | { type: 'dragon:shout'; payload: { shout: DragonShoutType } }
  | { type: 'quest:claim'; payload: { questId: string } }
  | {
      type: 'march:dispatch';
      payload: {
        targetX: number;
        targetY: number;
        missionType: MissionType;
        heroId: HeroId | null;
        attachDragon: boolean;
        troops: TroopBag;
      };
    }
  | { type: 'march:recall'; payload: { marchId: string } }
  | {
      type: 'rally:create';
      payload: {
        targetX: number;
        targetY: number;
        prepSeconds: number;
        heroId: HeroId | null;
        attachDragon: boolean;
        troops: TroopBag;
      };
    }
  | {
      type: 'rally:join';
      payload: {
        rallyId: string;
        heroId: HeroId | null;
        troops: TroopBag;
      };
    }
  | { type: 'battle:cast_skill'; payload: { battleId: string; heroId: HeroId } }
  | {
      type: 'alliance:create';
      payload: { name: string; tag: string; motto: string; color: string };
    }
  | { type: 'alliance:join'; payload: { allianceId: string } }
  | { type: 'alliance:leave'; payload: Record<string, never> }
  | {
      type: 'chat:send';
      payload: { channel: 'realm' | 'alliance'; text: string };
    };

export type ServerWsMessage =
  | {
      type: 'room:joined';
      payload: {
        sessionToken: string;
        playerEmpireId: string;
        snapshot: RealmSnapshot;
      };
    }
  | { type: 'realm:sync'; payload: RealmSnapshot }
  | {
      type: 'game:event';
      payload: {
        kind: 'info' | 'warning' | 'battle' | 'victory';
        title: string;
        detail: string;
      };
    }
  | { type: 'error'; payload: { message: string } };
