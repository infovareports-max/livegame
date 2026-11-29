import crypto from 'crypto';
import {
  BUILDING_CONFIGS,
  CITADEL_GRID_SIZE,
  HERO_CONFIGS,
  MAP_SIZE,
  SHOP_ITEMS,
  STARTING_DIAMONDS,
  TECH_CONFIGS,
  type AdminSecuritySnapshot,
  type AntiCheatIncident,
  type BuildingId,
  type ClientWsMessage,
  type Empire,
  type HeroId,
  type SavedProfilePayload,
  type ShopItemId,
  type TechId,
} from '../src/shared/gameTypes';

const EPHEMERAL_FALLBACK = crypto.randomBytes(32).toString('hex');

const VALID_BUILDING_IDS = new Set<string>(Object.keys(BUILDING_CONFIGS));
const VALID_HERO_IDS = new Set<string>(Object.keys(HERO_CONFIGS));
const VALID_TECH_IDS = new Set<string>(Object.keys(TECH_CONFIGS));
const VALID_SHOP_IDS = new Set<string>(SHOP_ITEMS.map((i) => i.id));
const VALID_RESOURCE_TYPES = new Set<string>(['food', 'timber', 'iron', 'gold']);
const VALID_TROOP_TYPES = new Set<string>(['infantry', 'cavalry', 'archers', 'siege']);

function getProfileSigningSecret(): { key: Buffer; mode: 'persistent_env' | 'ephemeral_dev' } {
  const envSecret = process.env.SESSION_SIGNING_SECRET?.trim();
  if (envSecret && envSecret.length >= 16) {
    return {
      key: crypto.createHash('sha256').update(`crown-wyrm-seal-v1:${envSecret}`).digest(),
      mode: 'persistent_env',
    };
  }
  const geminiFallback =
    process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'
      ? process.env.GEMINI_API_KEY
      : '';
  if (geminiFallback) {
    return {
      key: crypto.createHash('sha256').update(`crown-wyrm-seal-v1:${geminiFallback}`).digest(),
      mode: 'persistent_env',
    };
  }
  return {
    key: crypto.createHash('sha256').update(`crown-wyrm-seal-v1:${EPHEMERAL_FALLBACK}`).digest(),
    mode: 'ephemeral_dev',
  };
}

function stableMapString(rec: Record<string, number> | undefined): string {
  if (!rec || typeof rec !== 'object') return '';
  return Object.keys(rec)
    .sort()
    .map((k) => `${k}:${Math.max(0, Math.floor(Number(rec[k] || 0)))}`)
    .join(',');
}

function canonicalSealInputFromSaved(uid: string, p: SavedProfilePayload): string {
  const heroes = Array.isArray(p.unlockedHeroes) ? [...p.unlockedHeroes].sort().join(',') : '';
  const quests = Array.isArray(p.claimedQuests) ? [...p.claimedQuests].sort().join(',') : '';
  const daily = p.dailyQuests;
  const dailyStr = daily
    ? `${daily.dateKey}:${daily.upgradesCompleted}:${daily.troopsTrained}:${daily.marchesSent}:${daily.resourcesGathered}:${daily.bossOrPvpBattles}:${daily.tradeActions}:${[...(daily.claimedIds || [])].sort().join(',')}`
    : '';
  return [
    uid,
    p.roomId,
    Math.floor(p.keepLevel),
    Math.floor(p.diamonds),
    p.starterDiamondsGranted ? '1' : '0',
    Math.floor(p.scrolls),
    Math.floor(p.crystals),
    Math.floor(p.medals),
    Math.floor(p.relicShards),
    Math.floor(p.dragonLevel),
    p.dragonAspect,
    Math.floor(p.resources?.food || 0),
    Math.floor(p.resources?.timber || 0),
    Math.floor(p.resources?.iron || 0),
    Math.floor(p.resources?.gold || 0),
    Math.floor(p.troops?.infantry || 0),
    Math.floor(p.troops?.cavalry || 0),
    Math.floor(p.troops?.archers || 0),
    Math.floor(p.troops?.siege || 0),
    Math.floor(p.forgedGear?.weaponLevel || 0),
    Math.floor(p.forgedGear?.armorLevel || 0),
    Math.floor(p.forgedGear?.relicLevel || 0),
    stableMapString(p.buildingLevels),
    stableMapString(p.researchLevels),
    heroes,
    stableMapString(p.heroCards),
    stableMapString(p.heroStars),
    Math.floor(p.tavernPity || 0),
    quests,
    dailyStr,
  ].join('|');
}

export function empireToCanonicalSavedForSeal(
  uid: string,
  roomId: string,
  emp: Empire
): SavedProfilePayload {
  const buildingLevels: Record<string, number> = {};
  for (const k of Object.keys(BUILDING_CONFIGS) as BuildingId[]) {
    buildingLevels[k] = Math.max(1, Math.floor(emp.buildings[k]?.level ?? 1));
  }
  const researchLevels: Record<string, number> = {};
  for (const k of Object.keys(TECH_CONFIGS) as TechId[]) {
    researchLevels[k] = Math.max(0, Math.floor(emp.research[k] ?? 0));
  }
  const heroCards: Record<string, number> = {};
  const heroStars: Record<string, number> = {};
  const unlockedHeroes: string[] = [];
  for (const hId of Object.keys(HERO_CONFIGS) as HeroId[]) {
    const h = emp.heroes[hId];
    if (h?.unlocked) unlockedHeroes.push(hId);
    heroCards[hId] = Math.max(0, Math.floor(h?.cards ?? 0));
    heroStars[hId] = Math.max(1, Math.min(5, Math.floor(h?.stars ?? 1)));
  }

  return {
    uid,
    displayName: emp.name,
    bannerColor: emp.bannerColor,
    roomId,
    empireClass: emp.empireClass,
    mapX: Math.floor(emp.x),
    mapY: Math.floor(emp.y),
    keepLevel: Math.floor(emp.buildings.keep.level),
    powerScore: Math.floor(emp.powerScore),
    kills: Math.floor(emp.kills),
    diamonds: Math.floor(emp.diamonds),
    starterDiamondsGranted: Boolean(emp.starterDiamondsGranted),
    shieldUntil: Math.floor(emp.shieldUntil),
    scrolls: Math.floor(emp.scrolls),
    crystals: Math.floor(emp.crystals),
    medals: Math.floor(emp.medals),
    relicShards: Math.floor(emp.relicShards),
    honorPoints: Math.floor(emp.honorPoints),
    bossDamageTotal: Math.floor(emp.bossDamageTotal),
    dragonLevel: Math.floor(emp.dragon.level),
    dragonAspect: emp.dragon.aspect,
    resources: {
      food: Math.round(emp.resources.food),
      timber: Math.round(emp.resources.timber),
      iron: Math.round(emp.resources.iron),
      gold: Math.round(emp.resources.gold),
    },
    troops: { ...emp.troops },
    woundedTroops: { ...emp.woundedTroops },
    wallTraps: { ...emp.wallTraps },
    inventory: { ...emp.inventory },
    forgedGear: { ...emp.forgedGear },
    buildingLevels,
    buildingLayout: { ...emp.buildingLayout },
    researchLevels,
    unlockedHeroes,
    heroCards,
    heroStars,
    tavernPity: Math.max(0, Math.floor(emp.tavernPity ?? 0)),
    claimedQuests: [...emp.claimedQuests],
    dailyQuests: { ...emp.dailyQuests, claimedIds: [...emp.dailyQuests.claimedIds] },
  };
}

export class AntiCheatEngine {
  private incidents: AntiCheatIncident[] = [];
  private strikes = new Map<string, { strikes: number; lastReason: string; updatedAt: number }>();
  private quarantined = new Map<
    string,
    { empireId: string; uid: string | null; strikes: number; quarantinedAt: number; reason: string }
  >();

  public getSigningKeyMode(): 'persistent_env' | 'ephemeral_dev' {
    return getProfileSigningSecret().mode;
  }

  public signProfileSeal(uid: string, profile: SavedProfilePayload): string {
    const { key } = getProfileSigningSecret();
    return crypto
      .createHmac('sha256', key)
      .update(canonicalSealInputFromSaved(uid, profile))
      .digest('hex');
  }

  public signEmpireSeal(uid: string, roomId: string, emp: Empire): string {
    return this.signProfileSeal(uid, empireToCanonicalSavedForSeal(uid, roomId, emp));
  }

  public verifyProfileSeal(
    uid: string,
    profile: SavedProfilePayload
  ): 'valid' | 'legacy_unsealed' | 'tampered' {
    const rawSeal = typeof profile.profileSeal === 'string' ? profile.profileSeal.trim() : '';
    if (!rawSeal) return 'legacy_unsealed';
    if (rawSeal.length !== 64 || !/^[a-f0-9]{64}$/i.test(rawSeal)) {
      return 'tampered';
    }
    const expected = this.signProfileSeal(uid, profile);
    const a = Buffer.from(rawSeal.toLowerCase(), 'utf8');
    const b = Buffer.from(expected, 'utf8');
    if (a.length !== b.length) return 'tampered';
    return crypto.timingSafeEqual(a, b) ? 'valid' : 'tampered';
  }

  public clampUntrustedSavedProfile(
    uid: string,
    profile: SavedProfilePayload,
    aggressiveReset: boolean
  ): SavedProfilePayload {
    const safeKeep = aggressiveReset
      ? 1
      : Math.max(1, Math.min(25, Math.floor(Number(profile.keepLevel || 1))));
    const capRes = aggressiveReset ? 3000 : safeKeep * 50000;
    const capTroops = aggressiveReset ? 400 : safeKeep * 2500;
    const capDiamonds = aggressiveReset ? STARTING_DIAMONDS : 15000;

    const cleanBuildings: Record<string, number> = {};
    for (const key of Object.keys(BUILDING_CONFIGS) as BuildingId[]) {
      const maxL = BUILDING_CONFIGS[key].maxLevel;
      cleanBuildings[key] = aggressiveReset
        ? 1
        : Math.max(1, Math.min(maxL, Math.floor(Number(profile.buildingLevels?.[key] || 1))));
    }

    const cleanResearch: Record<string, number> = {};
    for (const key of Object.keys(TECH_CONFIGS) as TechId[]) {
      const maxL = TECH_CONFIGS[key].maxLevel;
      cleanResearch[key] = aggressiveReset
        ? 0
        : Math.max(0, Math.min(maxL, Math.floor(Number(profile.researchLevels?.[key] || 0))));
    }

    const cleanCards: Record<string, number> = {};
    const cleanStars: Record<string, number> = {};
    for (const key of Object.keys(HERO_CONFIGS) as HeroId[]) {
      cleanCards[key] = aggressiveReset
        ? 0
        : Math.max(0, Math.min(250, Math.floor(Number(profile.heroCards?.[key] || 0))));
      cleanStars[key] = aggressiveReset
        ? 1
        : Math.max(1, Math.min(5, Math.floor(Number(profile.heroStars?.[key] || 1))));
    }

    return {
      ...profile,
      uid,
      keepLevel: safeKeep,
      diamonds: Math.max(0, Math.min(capDiamonds, Math.floor(Number(profile.diamonds || STARTING_DIAMONDS)))),
      scrolls: Math.max(0, Math.min(aggressiveReset ? 3 : 80, Math.floor(Number(profile.scrolls || 0)))),
      crystals: Math.max(0, Math.min(aggressiveReset ? 40 : 1200, Math.floor(Number(profile.crystals || 0)))),
      medals: Math.max(0, Math.min(aggressiveReset ? 25 : 1200, Math.floor(Number(profile.medals || 0)))),
      relicShards: Math.max(0, Math.min(aggressiveReset ? 0 : 400, Math.floor(Number(profile.relicShards || 0)))),
      dragonLevel: aggressiveReset
        ? 1
        : Math.max(1, Math.min(15, Math.floor(Number(profile.dragonLevel || 1)))),
      resources: {
        food: Math.max(0, Math.min(capRes, Math.floor(Number(profile.resources?.food || 1500)))),
        timber: Math.max(0, Math.min(capRes, Math.floor(Number(profile.resources?.timber || 1500)))),
        iron: Math.max(0, Math.min(capRes, Math.floor(Number(profile.resources?.iron || 1200)))),
        gold: Math.max(0, Math.min(capRes, Math.floor(Number(profile.resources?.gold || 1000)))),
      },
      troops: {
        infantry: Math.max(0, Math.min(capTroops, Math.floor(Number(profile.troops?.infantry || 150)))),
        cavalry: Math.max(0, Math.min(capTroops, Math.floor(Number(profile.troops?.cavalry || 90)))),
        archers: Math.max(0, Math.min(capTroops, Math.floor(Number(profile.troops?.archers || 110)))),
        siege: Math.max(0, Math.min(capTroops, Math.floor(Number(profile.troops?.siege || 25)))),
      },
      buildingLevels: cleanBuildings,
      researchLevels: cleanResearch,
      unlockedHeroes: aggressiveReset
        ? ['aldric']
        : (Array.isArray(profile.unlockedHeroes) ? profile.unlockedHeroes : ['aldric']).filter((h) =>
            VALID_HERO_IDS.has(h)
          ),
      heroCards: cleanCards,
      heroStars: cleanStars,
      tavernPity: Math.max(0, Math.min(12, Math.floor(Number(profile.tavernPity || 0)))),
    };
  }

  public validateClientCommand(msg: ClientWsMessage): string | null {
    if (!msg || typeof msg !== 'object' || typeof msg.type !== 'string') {
      return 'Invalid command payload.';
    }
    const p = (msg as { payload?: unknown }).payload;
    if (!p || typeof p !== 'object') {
      return 'Missing command payload.';
    }
    const rec = p as Record<string, unknown>;

    const isIntInRange = (val: unknown, min: number, max: number) =>
      typeof val === 'number' && Number.isFinite(val) && Number.isInteger(val) && val >= min && val <= max;

    switch (msg.type) {
      case 'building:upgrade':
      case 'building:instant':
        if (!VALID_BUILDING_IDS.has(String(rec.buildingId))) return 'Invalid building identifier.';
        return null;
      case 'building:move':
        if (!VALID_BUILDING_IDS.has(String(rec.buildingId))) return 'Invalid building identifier.';
        if (!isIntInRange(rec.gx, 0, CITADEL_GRID_SIZE - 1) || !isIntInRange(rec.gy, 0, CITADEL_GRID_SIZE - 1)) {
          return 'Citadel slot coordinates out of bounds.';
        }
        return null;
      case 'troop:train':
        if (!VALID_TROOP_TYPES.has(String(rec.troopType))) return 'Invalid troop category.';
        if (!isIntInRange(rec.count, 1, 5000)) return 'Troop training batch must be between 1 and 5,000.';
        return null;
      case 'tech:research':
        if (!VALID_TECH_IDS.has(String(rec.techId))) return 'Invalid research doctrine.';
        return null;
      case 'hero:recruit':
      case 'hero:unlock_cards':
      case 'hero:promote_star':
      case 'hero:upgrade':
        if (!VALID_HERO_IDS.has(String(rec.heroId))) return 'Invalid Hero Commander identifier.';
        return null;
      case 'shop:buy':
        if (!VALID_SHOP_IDS.has(String(rec.itemId as ShopItemId))) return 'Invalid Imperial Store item.';
        if (!isIntInRange(rec.quantity, 1, 100)) return 'Store purchase quantity must be 1–100.';
        return null;
      case 'trade:exchange':
        if (!VALID_RESOURCE_TYPES.has(String(rec.fromResource)) || !VALID_RESOURCE_TYPES.has(String(rec.toResource))) {
          return 'Invalid trade resource type.';
        }
        if (!isIntInRange(rec.amount, 1, 500000)) return 'Trade amount out of valid bounds.';
        return null;
      case 'trade:post_offer':
        if (!VALID_RESOURCE_TYPES.has(String(rec.offerResource)) || !VALID_RESOURCE_TYPES.has(String(rec.wantResource))) {
          return 'Invalid offer resource.';
        }
        if (!isIntInRange(rec.offerAmount, 1, 500000) || !isIntInRange(rec.wantAmount, 1, 500000)) {
          return 'Trade offer amounts must be 1–500,000.';
        }
        return null;
      case 'traps:build':
        if (!['caltrops', 'fireOil', 'ballistae'].includes(String(rec.trapType))) return 'Invalid wall trap type.';
        if (!isIntInRange(rec.count, 1, 2000)) return 'Wall trap count must be 1–2,000.';
        return null;
      case 'empire:teleport':
        if (rec.mode === 'targeted') {
          if (!isIntInRange(rec.targetX, 0, MAP_SIZE - 1) || !isIntInRange(rec.targetY, 0, MAP_SIZE - 1)) {
            return 'Teleport coordinates out of 1000×1000 map bounds.';
          }
        }
        return null;
      case 'march:dispatch':
        if (!isIntInRange(rec.targetX, 0, MAP_SIZE - 1) || !isIntInRange(rec.targetY, 0, MAP_SIZE - 1)) {
          return 'March target out of 1000×1000 map bounds.';
        }
        if (rec.heroId !== null && rec.heroId !== undefined && !VALID_HERO_IDS.has(String(rec.heroId))) {
          return 'Invalid march hero.';
        }
        return null;
      default:
        return null;
    }
  }

  public isQuarantined(empireId: string | null, uid: string | null): string | null {
    if (empireId && this.quarantined.has(empireId)) {
      return this.quarantined.get(empireId)!.reason;
    }
    if (uid) {
      for (const entry of this.quarantined.values()) {
        if (entry.uid === uid) return entry.reason;
      }
    }
    return null;
  }

  public recordIncident(params: {
    roomId: string;
    empireId: string;
    uid: string | null;
    category: AntiCheatIncident['category'];
    severity: AntiCheatIncident['severity'];
    detail: string;
    actionTaken: string;
    strikeWeight?: number;
  }): boolean {
    const now = Date.now();
    const incident: AntiCheatIncident = {
      id: `ac_${now.toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
      timestamp: now,
      roomId: params.roomId,
      empireId: params.empireId,
      uid: params.uid,
      category: params.category,
      severity: params.severity,
      detail: params.detail.slice(0, 220),
      actionTaken: params.actionTaken.slice(0, 120),
    };
    this.incidents.unshift(incident);
    if (this.incidents.length > 150) {
      this.incidents.length = 150;
    }

    const weight = params.strikeWeight ?? (params.severity === 'critical' ? 5 : params.severity === 'high' ? 3 : 1);
    const key = params.uid || params.empireId || 'unknown';
    const prev = this.strikes.get(key) ?? { strikes: 0, lastReason: '', updatedAt: now };
    const nextStrikes = prev.strikes + weight;
    this.strikes.set(key, {
      strikes: nextStrikes,
      lastReason: params.detail.slice(0, 140),
      updatedAt: now,
    });

    if (nextStrikes >= 10 && params.empireId && params.empireId !== 'anonymous') {
      this.quarantined.set(params.empireId, {
        empireId: params.empireId,
        uid: params.uid,
        strikes: nextStrikes,
        quarantinedAt: now,
        reason: `Auto-quarantined (${nextStrikes} strikes): ${params.detail.slice(0, 100)}`,
      });
      return true;
    }
    return false;
  }

  public quarantineEmpire(empireId: string, uid: string | null, reason: string): void {
    const now = Date.now();
    const key = uid || empireId;
    const st = this.strikes.get(key)?.strikes ?? 10;
    this.quarantined.set(empireId, {
      empireId,
      uid,
      strikes: Math.max(10, st),
      quarantinedAt: now,
      reason: reason.slice(0, 160),
    });
  }

  public unquarantineEmpire(empireId: string, uid?: string | null): void {
    this.quarantined.delete(empireId);
    this.strikes.delete(empireId);
    if (uid) this.strikes.delete(uid);
  }

  public clearAllIncidents(): void {
    this.incidents = [];
  }

  public getSnapshot(e2eeActiveConnections: number, totalActiveConnections: number): AdminSecuritySnapshot {
    return {
      e2eeActiveConnections,
      totalActiveConnections,
      quarantinedEmpires: Array.from(this.quarantined.values()),
      strikeLedger: Array.from(this.strikes.entries())
        .map(([key, v]) => ({ key, ...v }))
        .sort((a, b) => b.updatedAt - a.updatedAt)
        .slice(0, 30),
      incidents: this.incidents.slice(0, 60),
      signingKeyMode: this.getSigningKeyMode(),
    };
  }
}
