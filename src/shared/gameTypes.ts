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
  | 'tradeCenter'
  | 'hospital'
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
  | 'ignis'
  | 'lyra'
  | 'evelyn';

export type HeroRarity = 'Rare' | 'Epic' | 'Legendary';
export type SkillRange = 'Short' | 'Medium' | 'Long';
export type EmpireClass = 'none' | 'farmer' | 'raider' | 'trader';
export type DragonAspect = 'fire' | 'ice';
export type DragonShoutType = 'wyrmfire_fury' | 'glacial_bastion' | 'sky_terror';
export type BiomeId = 'frost' | 'ashfire' | 'emerald' | 'heartland';

export type MissionType =
  | 'ATTACK'
  | 'GATHER'
  | 'SCOUT'
  | 'RALLY_STRIKE'
  | 'REINFORCE'
  | 'TRADE_CARAVAN'
  | 'BOSS_STRIKE';

export type TileType =
  | 'PLAINS'
  | 'CITADEL'
  | 'FARM_NODE'
  | 'TIMBER_NODE'
  | 'IRON_NODE'
  | 'GOLD_NODE'
  | 'SANCTUARY'
  | 'TRADE_OUTPOST'
  | 'IMPERIAL_THRONE';

export type ResourceBag = Record<ResourceType, number>;
export type TroopBag = Record<TroopType, number>;

export interface EmpireInventory {
  targetedTeleports: number;
  randomTeleports: number;
  shields8h: number;
  shields24h: number;
  speedups: number;
}

export interface WallTrapBag {
  caltrops: number;
  fireOil: number;
  ballistae: number;
}

export interface ForgedGearState {
  weaponLevel: number;
  armorLevel: number;
  relicLevel: number;
}

export interface CitadelSlotCoord {
  gx: number;
  gy: number;
}

export const CITADEL_GRID_SIZE = 12;

export type DailyQuestMetricKey =
  | 'upgradesCompleted'
  | 'troopsTrained'
  | 'marchesSent'
  | 'resourcesGathered'
  | 'bossOrPvpBattles'
  | 'tradeActions';

export interface DailyQuestProgress {
  dateKey: string; // YYYY-MM-DD (UTC)
  upgradesCompleted: number;
  troopsTrained: number;
  marchesSent: number;
  resourcesGathered: number;
  bossOrPvpBattles: number;
  tradeActions: number;
  claimedIds: string[];
}

export interface VictoryCelebration {
  id: string;
  kind: 'battle' | 'boss' | 'quest' | 'upgrade' | 'hero';
  title: string;
  subtitle: string;
  rewardsText: string;
  mapX?: number;
  mapY?: number;
}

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
  cards: number;
  stars: number;
  assignedMarchId: string | null;
}

export interface TavernSummonResult {
  id: string;
  heroId: HeroId;
  heroName: string;
  rarity: HeroRarity;
  isFullUnlock: boolean;
  cardsAwarded: number;
  totalCards: number;
  requiredCards: number;
  bonusMedals: number;
  isPity: boolean;
  pityCounter: number;
  luckRollPct: number;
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
  diamonds: number;
  starterDiamondsGranted: boolean;
  shieldUntil: number;
  inventory: EmpireInventory;
  scrolls: number; // Tavern recruitment scrolls
  crystals: number; // Dragon crystals
  medals: number; // Wisdom medals for hero promotions
  relicShards: number; // Dropped by World Boss Dragons for Forge Relics
  honorPoints: number;
  bossDamageTotal: number;
  buildings: Record<BuildingId, BuildingState>;
  buildingLayout: Record<BuildingId, CitadelSlotCoord>;
  research: Record<TechId, number>;
  activeResearch: { techId: TechId; finishAt: number } | null;
  troops: TroopBag;
  woundedTroops: TroopBag;
  wallTraps: WallTrapBag;
  forgedGear: ForgedGearState;
  heroes: Record<HeroId, HeroState>;
  tavernPity: number;
  dragon: DragonState;
  allianceId: string | null;
  wallHp: number;
  maxWallHp: number;
  powerScore: number;
  kills: number;
  claimedQuests: string[];
  dailyQuests: DailyQuestProgress;
  lastUpdated: number;
}

export interface SavedProfilePayload {
  uid: string;
  displayName: string;
  bannerColor: string;
  roomId: string;
  empireClass: EmpireClass;
  mapX: number;
  mapY: number;
  keepLevel: number;
  powerScore: number;
  kills: number;
  diamonds: number;
  starterDiamondsGranted: boolean;
  shieldUntil: number;
  scrolls: number;
  crystals: number;
  medals: number;
  relicShards: number;
  honorPoints: number;
  bossDamageTotal: number;
  dragonLevel: number;
  dragonAspect: DragonAspect;
  resources: ResourceBag;
  troops: TroopBag;
  woundedTroops: TroopBag;
  wallTraps: WallTrapBag;
  inventory: EmpireInventory;
  forgedGear: ForgedGearState;
  buildingLevels: Record<string, number>;
  buildingLayout: Record<string, CitadelSlotCoord>;
  researchLevels: Record<string, number>;
  unlockedHeroes: string[];
  heroCards: Record<string, number>;
  heroStars: Record<string, number>;
  tavernPity: number;
  claimedQuests: string[];
  dailyQuests: DailyQuestProgress;
  profileSeal?: string;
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
  addDiamonds?: number;
  addScrolls?: number;
  addCrystals?: number;
  addMedals?: number;
  addRelicShards?: number;
  addTroops?: Partial<TroopBag>;
  setTroops?: Partial<TroopBag>;
  keepLevel?: number;
  dragonLevel?: number;
  dragonAspect?: DragonAspect;
  unlockAllHeroes?: boolean;
  repairWalls?: boolean;
  grantShieldHours?: number;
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
  bossId?: string | null;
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

export interface BattleRoundFx {
  timestamp: number;
  round: number;
  atkDmg: number;
  defDmg: number;
  dragonBreathDmg: number;
  skillHeroId: HeroId | null;
  skillSide: 'attacker' | 'defender' | null;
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
  lastRoundFx?: BattleRoundFx;
  resolved: boolean;
  winnerSide: 'attacker' | 'defender' | null;
}

export interface AntiCheatIncident {
  id: string;
  timestamp: number;
  roomId: string;
  empireId: string;
  uid: string | null;
  category: 'TAMPERED_SEAL' | 'REPLAY_SEQ' | 'RATE_BURST' | 'BOUNDS_EXPLOIT' | 'ORIGIN_REJECTED';
  severity: 'warn' | 'high' | 'critical';
  detail: string;
  actionTaken: string;
}

export interface AdminSecuritySnapshot {
  e2eeActiveConnections: number;
  totalActiveConnections: number;
  quarantinedEmpires: Array<{
    empireId: string;
    uid: string | null;
    strikes: number;
    quarantinedAt: number;
    reason: string;
  }>;
  strikeLedger: Array<{
    key: string;
    strikes: number;
    lastReason: string;
    updatedAt: number;
  }>;
  incidents: AntiCheatIncident[];
  signingKeyMode: 'persistent_env' | 'ephemeral_dev';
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

export interface TradeOffer {
  id: string;
  sellerEmpireId: string;
  sellerName: string;
  sellerX: number;
  sellerY: number;
  offerResource: ResourceType;
  offerAmount: number;
  wantResource: ResourceType;
  wantAmount: number;
  createdAt: number;
}

export interface WorldBoss {
  id: string;
  name: string;
  aspect: DragonAspect;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  level: number;
  rewardDiamonds: number;
  rewardRelicShards: number;
  spawnedAt: number;
}

export interface ActiveWeatherZone {
  id: string;
  kind: 'frost_blizzard' | 'ashfire_storm';
  label: string;
  x: number;
  y: number;
  radius: number;
  expiresAt: number;
}

export interface BountyContract {
  id: string;
  targetEmpireId: string;
  targetName: string;
  placedByEmpireId: string;
  placedByName: string;
  rewardGold: number;
  createdAt: number;
}

export interface EmperorDecree {
  id: string;
  type: 'harvest_festival' | 'imperial_tax' | 'forced_march';
  title: string;
  description: string;
  issuedBy: string;
  expiresAt: number;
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
  tradeOffers: TradeOffer[];
  worldBosses: WorldBoss[];
  weatherZones: ActiveWeatherZone[];
  bounties: BountyContract[];
  activeDecree: EmperorDecree | null;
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

export const MAP_SIZE = 1000; // 1 km × 1 km (1 unit = 1m)
export const THRONE_COORD = 500;
export const STARTING_DIAMONDS = 1000;
export const ADMIN_EMAIL = 'infovareports@gmail.com';

export function getBiomeAt(x: number, y: number): BiomeId {
  const dx = x - THRONE_COORD;
  const dy = y - THRONE_COORD;
  if (Math.hypot(dx, dy) < 130) return 'heartland';
  if (y < 420 && x < 580) return 'frost';
  if (x >= 560 && y >= 320) return 'ashfire';
  return 'emerald';
}

export function getBiomeLabel(biome: BiomeId): string {
  if (biome === 'heartland') return 'Imperial Heartland';
  if (biome === 'frost') return 'Glacial Frostlands';
  if (biome === 'ashfire') return 'Ashen Wyrmlands';
  return 'Emerald Valleys';
}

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
  heroLyra: '/src/assets/images/hero_valkyrie_lyra_1795945590115.jpg',
  heroEvelyn: '/src/assets/images/hero_lady_evelyn_1795945591231.jpg',
  buildingBarracks: '/src/assets/images/building_barracks_art_1795845418390.jpg',
  buildingAcademy: '/src/assets/images/building_academy_art_1795845418219.jpg',
  buildingEconomy: '/src/assets/images/building_economy_art_1795845419121.jpg',
  mapThrone: '/src/assets/images/map_throne_citadel_1795845418440.jpg',
  mapCastle: '/src/assets/images/map_castle_emblem_1795845419040.jpg',
} as const;

export type ShopItemId =
  | 'targeted_teleport'
  | 'random_teleport'
  | 'shield_8h'
  | 'shield_24h'
  | 'resource_chest'
  | 'speedup_pack'
  | 'tavern_scroll'
  | 'dragon_crystals'
  | 'heal_pack';

export interface ShopItemConfig {
  id: ShopItemId;
  name: string;
  category: 'relocation' | 'resources' | 'warfare';
  priceDiamonds: number;
  summary: string;
}

export const SHOP_ITEMS: ShopItemConfig[] = [
  {
    id: 'targeted_teleport',
    name: 'Targeted Citadel Teleport',
    category: 'relocation',
    priceDiamonds: 250,
    summary: 'Relocate your Citadel to any open coordinate across the 1 km × 1 km map.',
  },
  {
    id: 'random_teleport',
    name: 'Random Realm Teleport',
    category: 'relocation',
    priceDiamonds: 120,
    summary: 'Instantly warp your Citadel to an open tactical sector in the realm.',
  },
  {
    id: 'shield_8h',
    name: '8-Hour Peace Shield',
    category: 'relocation',
    priceDiamonds: 150,
    summary: 'Raises a visible 3D Imperial Barrier protecting your Citadel from enemy sieges for 8 hours.',
  },
  {
    id: 'shield_24h',
    name: '24-Hour Peace Shield',
    category: 'relocation',
    priceDiamonds: 380,
    summary: 'Raises an extended 24-hour glowing dome shield around your Citadel walls.',
  },
  {
    id: 'resource_chest',
    name: 'Imperial Supply Chest',
    category: 'resources',
    priceDiamonds: 100,
    summary: 'Grants +2,500 Food, +2,500 Timber, +2,000 Iron, and +1,800 Gold immediately.',
  },
  {
    id: 'speedup_pack',
    name: 'Royal Construction Speedup',
    category: 'resources',
    priceDiamonds: 80,
    summary: 'Adds +1 Speedup Token to instantly finish active upgrades or hasten timers.',
  },
  {
    id: 'tavern_scroll',
    name: 'Tavern Hero Scroll',
    category: 'warfare',
    priceDiamonds: 140,
    summary: 'Grants +1 Recruitment Scroll to summon Rare, Epic, or Legendary Heroes.',
  },
  {
    id: 'dragon_crystals',
    name: 'Wyrm Crystal Cache',
    category: 'warfare',
    priceDiamonds: 160,
    summary: 'Grants +35 Dragon Crystals & +25 Wisdom Medals for Wyrm Shouts and promotions.',
  },
  {
    id: 'heal_pack',
    name: 'Field Surgeon Relief',
    category: 'warfare',
    priceDiamonds: 110,
    summary: 'Instantly heals all wounded troops in your Citadel Hospital and restores +800 Wall HP.',
  },
];

export const TRAP_CONFIGS = {
  caltrops: {
    id: 'caltrops' as const,
    name: 'Iron Caltrops',
    effect: 'Shreds charging Cavalry & Infantry before walls',
    cost: { food: 10, timber: 20, iron: 35, gold: 15 },
    power: 16,
  },
  fireOil: {
    id: 'fireOil' as const,
    name: 'Wyrmfire Oil',
    effect: 'Pours blazing pitch on besieging Infantry frontlines',
    cost: { food: 15, timber: 35, iron: 20, gold: 25 },
    power: 22,
  },
  ballistae: {
    id: 'ballistae' as const,
    name: 'Rampart Ballistae',
    effect: 'Heavy bolts that snipe Siege Rams & Longbowmen',
    cost: { food: 10, timber: 55, iron: 45, gold: 35 },
    power: 32,
  },
};

export function getGearCraftCost(currentLevel: number): { gold: number; iron: number; relicShards: number } {
  const mult = Math.pow(1.45, currentLevel);
  return {
    gold: Math.round(350 * mult),
    iron: Math.round(300 * mult),
    relicShards: Math.max(2, Math.round(3 * (currentLevel + 1))),
  };
}

export interface BuildingConfig {
  id: BuildingId;
  name: string;
  district: 'core' | 'military' | 'economy';
  description: string;
  maxLevel: number;
  baseCost: ResourceBag;
  baseBuildSeconds: number;
  effectPerLevel: string;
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
    mapPos: { x: 52, y: 50 },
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
    mapPos: { x: 41, y: 74 },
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
    mapPos: { x: 49, y: 86 },
  },
  watchtower: {
    id: 'watchtower',
    name: 'Watchtower',
    district: 'core',
    description: 'Detects incoming hostile marches early, constructs Wall Defense Traps, and bolsters defense.',
    maxLevel: 20,
    baseCost: { food: 100, timber: 140, iron: 110, gold: 80 },
    baseBuildSeconds: 5,
    effectPerLevel: '+8% Citadel defense & Wall Traps capacity',
    mapPos: { x: 11, y: 56 },
  },
  tradeCenter: {
    id: 'tradeCenter',
    name: 'Trade Center',
    district: 'economy',
    description: 'Exchange Food, Timber, Iron, and Gold with improved rates and dispatch P2P Trade Caravans.',
    maxLevel: 20,
    baseCost: { food: 120, timber: 160, iron: 110, gold: 130 },
    baseBuildSeconds: 5,
    effectPerLevel: 'Reduces market exchange tax & unlocks Trade Caravans',
    mapPos: { x: 66, y: 61 },
  },
  hospital: {
    id: 'hospital',
    name: 'Citadel Hospital',
    district: 'military',
    description: 'Recovers up to 45% of battle casualties as wounded troops ready to be healed back into service.',
    maxLevel: 20,
    baseCost: { food: 130, timber: 140, iron: 120, gold: 100 },
    baseBuildSeconds: 5,
    effectPerLevel: '+3% Casualty Recovery & lowers healing cost',
    mapPos: { x: 35, y: 59 },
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
    mapPos: { x: 19, y: 39 },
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
    mapPos: { x: 22, y: 74 },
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
    mapPos: { x: 75, y: 76 },
  },
};

export const DEFAULT_BUILDING_LAYOUT: Record<BuildingId, CitadelSlotCoord> = {
  keep: { gx: 5, gy: 5 },
  eyrie: { gx: 5, gy: 2 },
  academy: { gx: 8, gy: 2 },
  tavern: { gx: 9, gy: 4 },
  barracks: { gx: 2, gy: 3 },
  archery: { gx: 1, gy: 5 },
  stables: { gx: 2, gy: 7 },
  watchtower: { gx: 1, gy: 9 },
  hospital: { gx: 4, gy: 8 },
  classGuild: { gx: 6, gy: 8 },
  allianceHall: { gx: 5, gy: 10 },
  tradeCenter: { gx: 8, gy: 7 },
  granary: { gx: 3, gy: 10 },
  lumberyard: { gx: 9, gy: 9 },
  foundry: { gx: 10, gy: 6 },
  treasury: { gx: 8, gy: 10 },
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

export const HERO_CARD_UNLOCK_BY_RARITY: Record<HeroRarity, number> = {
  Rare: 15,
  Epic: 30,
  Legendary: 50,
};

export const TAVERN_PITY_LIMIT = 12;

export const HARD_SUMMON_ODDS = [
  { label: 'Legendary Direct Hero', chancePct: 0.8, rarity: 'Legendary' as HeroRarity, detail: 'Instant Hero Unlock' },
  { label: 'Legendary Hero Cards (+5)', chancePct: 1.5, rarity: 'Legendary' as HeroRarity, detail: '+5 Legendary Cards' },
  { label: 'Epic Direct Hero', chancePct: 3.5, rarity: 'Epic' as HeroRarity, detail: 'Instant Hero Unlock' },
  { label: 'Epic Hero Cards (+4)', chancePct: 11.5, rarity: 'Epic' as HeroRarity, detail: '+4 Epic Cards' },
  { label: 'Rare Hero Cards (+5)', chancePct: 47.0, rarity: 'Rare' as HeroRarity, detail: '+5 Rare Cards' },
  { label: 'Shard & Wisdom Pack (+2 Cards)', chancePct: 35.7, rarity: 'Rare' as HeroRarity, detail: '+2 Cards · +15 Medals' },
] as const;

export function getHeroStarPromoteCost(currentStars: number): { cards: number; medals: number } {
  const safe = Math.max(1, Math.min(5, Math.floor(currentStars)));
  return {
    cards: 15 + safe * 15,
    medals: 20 + safe * 20,
  };
}

export interface HeroConfig {
  id: HeroId;
  name: string;
  title: string;
  gender: 'female' | 'male';
  rarity: HeroRarity;
  cardCost: number;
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
    gender: 'male',
    rarity: 'Rare',
    cardCost: 15,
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
    gender: 'male',
    rarity: 'Rare',
    cardCost: 15,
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
    gender: 'female',
    rarity: 'Epic',
    cardCost: 30,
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
    gender: 'female',
    rarity: 'Epic',
    cardCost: 30,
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
  evelyn: {
    id: 'evelyn',
    name: 'Lady Evelyn',
    title: 'Frostblade Duchess',
    gender: 'female',
    rarity: 'Epic',
    cardCost: 30,
    skillRange: 'Medium',
    specialty: 'Frost Vanguard & Wall Precision',
    portrait: ARTWORK_PATHS.heroEvelyn,
    unlockKeepLevel: 2,
    recruitCost: { food: 350, timber: 300, iron: 360, gold: 480 },
    passiveBonus: '+24% Infantry & Archer Crit Damage',
    skillName: 'Glacial Tempest',
    skillDescription: 'Slices enemy formations with shimmering frost blades and weakens defenses.',
    skillCooldownSeconds: 9,
  },
  lyra: {
    id: 'lyra',
    name: 'Valkyrie Lyra',
    title: 'Empress of Crimson Dawn',
    gender: 'female',
    rarity: 'Legendary',
    cardCost: 50,
    skillRange: 'Medium',
    specialty: 'Sunfire Cavalry & Royal Guard',
    portrait: ARTWORK_PATHS.heroLyra,
    unlockKeepLevel: 3,
    recruitCost: { food: 480, timber: 360, iron: 520, gold: 740 },
    passiveBonus: '+34% All Legion Attack & +20% Wyrm Fury',
    skillName: 'Solar Valkyrie Descent',
    skillDescription: 'Strikes the battlefield in golden winged light, dealing massive radiant damage.',
    skillCooldownSeconds: 9,
  },
  blackPrince: {
    id: 'blackPrince',
    name: 'Black Prince Vane',
    title: 'Reign of Chaos Conqueror',
    gender: 'male',
    rarity: 'Legendary',
    cardCost: 50,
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
    gender: 'male',
    rarity: 'Legendary',
    cardCost: 50,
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
    gender: 'female',
    rarity: 'Legendary',
    cardCost: 50,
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
    gender: 'male',
    rarity: 'Legendary',
    cardCost: 50,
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
    gender: 'male',
    rarity: 'Legendary',
    cardCost: 50,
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
  diamonds: number;
  heroCards: number;
}

export const SOVEREIGN_QUESTS: SovereignQuest[] = [
  {
    id: 'q_keep_2',
    title: 'Raise the Citadel Keep',
    description: 'Upgrade your Castle Keep to Level 2 or higher.',
    rewardText: '+2 Scrolls · +5 Hero Cards · +100 Diamonds',
    scrolls: 2,
    crystals: 25,
    medals: 10,
    gold: 200,
    diamonds: 100,
    heroCards: 5,
  },
  {
    id: 'q_class',
    title: 'Choose Your Sovereign Class',
    description: 'Select Farmer, Raider, or Trader at the Class Guild.',
    rewardText: '+2 Scrolls · +5 Hero Cards · +100 Diamonds',
    scrolls: 2,
    crystals: 15,
    medals: 20,
    gold: 250,
    diamonds: 100,
    heroCards: 5,
  },
  {
    id: 'q_army_400',
    title: 'Assemble an Imperial Legion',
    description: 'Reach 400+ total troops in your Citadel garrison.',
    rewardText: '+3 Scrolls · +8 Hero Cards · +150 Diamonds',
    scrolls: 3,
    crystals: 30,
    medals: 25,
    gold: 300,
    diamonds: 150,
    heroCards: 8,
  },
  {
    id: 'q_dragon_2',
    title: 'Awaken the Wyrm',
    description: 'Empower your War Dragon to Tier 2 at the Dragon Altar.',
    rewardText: '+3 Scrolls · +8 Hero Cards · +150 Diamonds',
    scrolls: 3,
    crystals: 40,
    medals: 30,
    gold: 350,
    diamonds: 150,
    heroCards: 8,
  },
  {
    id: 'q_heroes_3',
    title: 'Council of Heroes',
    description: 'Unlock at least 3 Hero Commanders via Hero Cards or Tavern Summons.',
    rewardText: '+4 Scrolls · +12 Hero Cards · +200 Diamonds',
    scrolls: 4,
    crystals: 35,
    medals: 50,
    gold: 500,
    diamonds: 200,
    heroCards: 12,
  },
];

export interface DailyQuestDef {
  id: string;
  title: string;
  description: string;
  metric: DailyQuestMetricKey;
  target: number;
  rewardText: string;
  diamonds: number;
  scrolls: number;
  crystals: number;
  medals: number;
  gold: number;
  heroCards: number;
}

export const DAILY_QUESTS: DailyQuestDef[] = [
  {
    id: 'dq_upgrade',
    title: 'Master Architect',
    description: 'Start or finish 2 Citadel building upgrades today.',
    metric: 'upgradesCompleted',
    target: 2,
    rewardText: '+80 Diamonds · +3 Hero Cards · +1 Scroll',
    diamonds: 80,
    scrolls: 1,
    crystals: 10,
    medals: 10,
    gold: 300,
    heroCards: 3,
  },
  {
    id: 'dq_train',
    title: 'Drill the Legions',
    description: 'Train 50 or more troops across Barracks, Stables, or Archery.',
    metric: 'troopsTrained',
    target: 50,
    rewardText: '+75 Diamonds · +3 Hero Cards · +15 Crystals',
    diamonds: 75,
    scrolls: 0,
    crystals: 15,
    medals: 12,
    gold: 250,
    heroCards: 3,
  },
  {
    id: 'dq_march',
    title: 'Realm Expedition',
    description: 'Dispatch 2 marches onto the 3D World Map.',
    metric: 'marchesSent',
    target: 2,
    rewardText: '+70 Diamonds · +3 Hero Cards · +15 Medals',
    diamonds: 70,
    scrolls: 0,
    crystals: 12,
    medals: 15,
    gold: 250,
    heroCards: 3,
  },
  {
    id: 'dq_gather',
    title: 'Imperial Harvest',
    description: 'Gather 600+ total resources from World Map resource veins.',
    metric: 'resourcesGathered',
    target: 600,
    rewardText: '+90 Diamonds · +4 Hero Cards · +1 Scroll',
    diamonds: 90,
    scrolls: 1,
    crystals: 15,
    medals: 15,
    gold: 400,
    heroCards: 4,
  },
  {
    id: 'dq_trade',
    title: 'Merchant Guild Accord',
    description: 'Complete 1 Market Exchange or Trade Caravan deal.',
    metric: 'tradeActions',
    target: 1,
    rewardText: '+65 Diamonds · +2 Hero Cards · +10 Crystals',
    diamonds: 65,
    scrolls: 0,
    crystals: 10,
    medals: 10,
    gold: 350,
    heroCards: 2,
  },
  {
    id: 'dq_combat',
    title: 'Blood & Dragonfire',
    description: 'Engage 1 PvP/Sanctuary battle or strike a World Boss Dragon.',
    metric: 'bossOrPvpBattles',
    target: 1,
    rewardText: '+120 Diamonds · +6 Hero Cards · +2 Scrolls',
    diamonds: 120,
    scrolls: 2,
    crystals: 30,
    medals: 25,
    gold: 500,
    heroCards: 6,
  },
];

export function getDailyDateKey(nowMs = Date.now()): string {
  return new Date(nowMs).toISOString().slice(0, 10);
}

export function createDefaultDailyQuests(dateKey = getDailyDateKey()): DailyQuestProgress {
  return {
    dateKey,
    upgradesCompleted: 0,
    troopsTrained: 0,
    marchesSent: 0,
    resourcesGathered: 0,
    bossOrPvpBattles: 0,
    tradeActions: 0,
    claimedIds: [],
  };
}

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

export function getTradeExchangeRatio(tradeCenterLevel: number, empireClass: EmpireClass): number {
  const base = 0.72 + Math.min(0.22, tradeCenterLevel * 0.015);
  return Math.min(0.96, base + (empireClass === 'trader' ? 0.08 : 0));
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
  | { type: 'building:instant'; payload: { buildingId: BuildingId; useSpeedup?: boolean } }
  | { type: 'building:move'; payload: { buildingId: BuildingId; gx: number; gy: number } }
  | { type: 'building:reset_layout'; payload: Record<string, never> }
  | { type: 'troop:train'; payload: { troopType: TroopType; count: number } }
  | { type: 'tech:research'; payload: { techId: TechId } }
  | { type: 'hero:recruit'; payload: { heroId: HeroId } }
  | { type: 'hero:unlock_cards'; payload: { heroId: HeroId } }
  | { type: 'hero:promote_star'; payload: { heroId: HeroId } }
  | { type: 'hero:tavern_summon'; payload: { useScroll: boolean } }
  | { type: 'hero:upgrade'; payload: { heroId: HeroId } }
  | { type: 'empire:choose_class'; payload: { empireClass: EmpireClass } }
  | { type: 'empire:toggle_autopilot'; payload: { enabled: boolean } }
  | {
      type: 'empire:teleport';
      payload: { mode: 'targeted' | 'random'; targetX?: number; targetY?: number };
    }
  | {
      type: 'empire:activate_shield';
      payload: { duration: '8h' | '24h'; useInventory: boolean };
    }
  | { type: 'shop:buy'; payload: { itemId: ShopItemId; quantity: number } }
  | {
      type: 'trade:exchange';
      payload: { fromResource: ResourceType; toResource: ResourceType; amount: number };
    }
  | {
      type: 'trade:post_offer';
      payload: {
        offerResource: ResourceType;
        offerAmount: number;
        wantResource: ResourceType;
        wantAmount: number;
      };
    }
  | { type: 'trade:accept_offer'; payload: { offerId: string } }
  | { type: 'trade:cancel_offer'; payload: { offerId: string } }
  | { type: 'hospital:heal'; payload: { troopType: TroopType | 'all' } }
  | { type: 'traps:build'; payload: { trapType: keyof WallTrapBag; count: number } }
  | { type: 'gear:craft'; payload: { slot: 'weapon' | 'armor' | 'relic' } }
  | {
      type: 'imperial:decree';
      payload: { decreeType: 'harvest_festival' | 'imperial_tax' | 'forced_march' };
    }
  | { type: 'imperial:bounty'; payload: { targetEmpireId: string; rewardGold: number } }
  | { type: 'dragon:empower'; payload: Record<string, never> }
  | { type: 'dragon:switch_aspect'; payload: { aspect: DragonAspect } }
  | { type: 'dragon:shout'; payload: { shout: DragonShoutType } }
  | { type: 'quest:claim'; payload: { questId: string } }
  | { type: 'quest:claim_daily'; payload: { questId: string } }
  | {
      type: 'march:dispatch';
      payload: {
        targetX: number;
        targetY: number;
        missionType: MissionType;
        heroId: HeroId | null;
        attachDragon: boolean;
        troops: TroopBag;
        bossId?: string;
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
        profileSeal: string;
        snapshot: RealmSnapshot;
      };
    }
  | { type: 'realm:sync'; payload: RealmSnapshot }
  | { type: 'profile:seal'; payload: { seal: string } }
  | {
      type: 'game:event';
      payload: {
        kind: 'info' | 'warning' | 'battle' | 'victory';
        title: string;
        detail: string;
        celebration?: VictoryCelebration;
        summonResult?: TavernSummonResult;
      };
    }
  | { type: 'error'; payload: { message: string } };
