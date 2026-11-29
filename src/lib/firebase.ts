import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  getDatabase,
  onDisconnect,
  ref as rtdbRef,
  serverTimestamp as rtdbServerTimestamp,
  set as rtdbSet,
  type Database,
} from 'firebase/database';
import {
  collection,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  ADMIN_EMAIL,
  BUILDING_CONFIGS,
  CITADEL_GRID_SIZE,
  createDefaultDailyQuests,
  DEFAULT_BUILDING_LAYOUT,
  getDailyDateKey,
  HERO_CONFIGS,
  STARTING_DIAMONDS,
  type AiAccessRequestRecord,
  type BuildingId,
  type CitadelSlotCoord,
  type DailyQuestProgress,
  type Empire,
  type HeroId,
  type SavedProfilePayload,
} from '../shared/gameTypes';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

const configuredRtdbUrl =
  (firebaseConfig as { databaseURL?: string }).databaseURL?.trim() ||
  (typeof import.meta !== 'undefined' &&
  typeof (import.meta as { env?: Record<string, string | undefined> }).env?.VITE_FIREBASE_DATABASE_URL === 'string'
    ? (import.meta as { env?: Record<string, string | undefined> }).env!.VITE_FIREBASE_DATABASE_URL!.trim()
    : '');

export const rtdb: Database | null = configuredRtdbUrl
  ? getDatabase(app, configuredRtdbUrl)
  : null;

export function getRtdbConnectionInfo(): { configured: boolean; databaseUrl: string | null } {
  return {
    configured: Boolean(rtdb),
    databaseUrl: configuredRtdbUrl || null,
  };
}

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export function isAdminEmail(email?: string | null): boolean {
  return Boolean(email && email.toLowerCase() === ADMIN_EMAIL);
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function formatFirestoreSyncError(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  try {
    const parsed = JSON.parse(raw) as Partial<FirestoreErrorInfo>;
    if (parsed && typeof parsed.error === 'string' && parsed.error.length > 0) {
      return parsed.error.slice(0, 180);
    }
  } catch {
    // Not JSON-wrapped
  }
  return raw.slice(0, 180) || 'Unable to sync empire profile to Firestore';
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

export function watchAuthState(cb: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth, cb);
}

export async function getFreshIdToken(): Promise<string | null> {
  if (!auth.currentUser) return null;
  return auth.currentUser.getIdToken();
}

export async function signInWithGoogleGmail(): Promise<User> {
  try {
    const cred = await signInWithPopup(auth, googleProvider);
    await ensureUserAccountDoc(cred.user);
    return cred.user;
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.includes('auth/unauthorized-domain')) {
      throw new Error(
        `Domain "${window.location.hostname}" is not yet authorized in Firebase Console -> Authentication -> Settings -> Authorized domains.`
      );
    }
    throw error;
  }
}

export async function signOutGoogle(): Promise<void> {
  await signOut(auth);
}

export async function ensureUserAccountDoc(user: User): Promise<void> {
  if (!user.uid || !user.email) return;
  const userPath = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    let snap;
    try {
      snap = await getDocFromServer(ref);
    } catch {
      snap = await getDoc(ref);
    }
    const cleanName = (user.displayName || user.email.split('@')[0] || 'Sovereign').slice(0, 40);
    const existingData = snap.exists() ? snap.data() : null;
    const hasValidCreatedAt = Boolean(
      existingData?.createdAt &&
        typeof (existingData.createdAt as { toMillis?: unknown }).toMillis === 'function'
    );
    const hasValidRole = existingData?.role === 'player' || existingData?.role === 'admin';
    if (!snap.exists() || !hasValidCreatedAt || !hasValidRole || existingData?.uid !== user.uid) {
      await setDoc(ref, {
        uid: user.uid,
        email: user.email.slice(0, 180),
        displayName: cleanName,
        role: isAdminEmail(user.email) ? 'admin' : 'player',
        createdAt: hasValidCreatedAt ? existingData!.createdAt : serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        displayName: cleanName,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
}

function sanitizeBuildingLayout(raw: unknown): Record<string, CitadelSlotCoord> {
  const out: Record<string, CitadelSlotCoord> = {};
  const src = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  for (const key of Object.keys(BUILDING_CONFIGS) as BuildingId[]) {
    const def = DEFAULT_BUILDING_LAYOUT[key];
    const candidate = src[key] as { gx?: unknown; gy?: unknown } | undefined;
    const gx = candidate && typeof candidate.gx === 'number' && Number.isFinite(candidate.gx)
      ? Math.max(0, Math.min(CITADEL_GRID_SIZE - 1, Math.floor(candidate.gx)))
      : def.gx;
    const gy = candidate && typeof candidate.gy === 'number' && Number.isFinite(candidate.gy)
      ? Math.max(0, Math.min(CITADEL_GRID_SIZE - 1, Math.floor(candidate.gy)))
      : def.gy;
    out[key] = { gx, gy };
  }
  return out;
}

function safeInt(
  value: unknown,
  fallback = 0,
  min = 0,
  max = Number.MAX_SAFE_INTEGER
): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.floor(n)));
}

function safeNum(value: unknown, fallback = 0, min = 0): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, n);
}

function sanitizeDailyQuests(raw: unknown): DailyQuestProgress {
  const today = getDailyDateKey();
  const base = createDefaultDailyQuests(today);
  if (!raw || typeof raw !== 'object') return base;
  const src = raw as Record<string, unknown>;
  const dateKey =
    typeof src.dateKey === 'string' && src.dateKey.trim().length >= 8
      ? src.dateKey.trim().slice(0, 16)
      : '';
  if (dateKey !== today) {
    return base;
  }
  const claimed = Array.isArray(src.claimedIds)
    ? src.claimedIds.filter((id): id is string => typeof id === 'string').slice(0, 10)
    : [];
  return {
    dateKey: today,
    upgradesCompleted: safeInt(src.upgradesCompleted, 0, 0),
    troopsTrained: safeInt(src.troopsTrained, 0, 0),
    marchesSent: safeInt(src.marchesSent, 0, 0),
    resourcesGathered: safeInt(src.resourcesGathered, 0, 0),
    bossOrPvpBattles: safeInt(src.bossOrPvpBattles, 0, 0),
    tradeActions: safeInt(src.tradeActions, 0, 0),
    claimedIds: claimed,
  };
}

function hydrateProfileDoc(uid: string, d: Record<string, unknown>): SavedProfilePayload {
  const res = (d.resources as Record<string, unknown>) || {};
  const trp = (d.troops as Record<string, unknown>) || {};
  const wnd = (d.woundedTroops as Record<string, unknown>) || {};
  const trpWall = (d.wallTraps as Record<string, unknown>) || {};
  const inv = (d.inventory as Record<string, unknown>) || {};
  const gear = (d.forgedGear as Record<string, unknown>) || {};

  const alreadyGranted = d.starterDiamondsGranted === true;
  const rawDiamonds = typeof d.diamonds === 'number' ? d.diamonds : 0;
  const diamonds = alreadyGranted
    ? Math.max(0, Math.floor(rawDiamonds))
    : Math.max(STARTING_DIAMONDS, Math.floor(rawDiamonds) + STARTING_DIAMONDS);

  const rawMapX = typeof d.mapX === 'number' && Number.isFinite(d.mapX) ? Math.floor(d.mapX) : 500;
  const rawMapY = typeof d.mapY === 'number' && Number.isFinite(d.mapY) ? Math.floor(d.mapY) : 500;

  return {
    uid: String(d.uid || uid),
    displayName: String(d.displayName || 'Sovereign Lord').slice(0, 30),
    bannerColor: String(d.bannerColor || '#D4AF37'),
    roomId: String(d.roomId || 'VALORIA-1'),
    empireClass: (d.empireClass as SavedProfilePayload['empireClass']) || 'none',
    mapX: Math.max(0, Math.min(999, rawMapX)),
    mapY: Math.max(0, Math.min(999, rawMapY)),
    keepLevel: Number(d.keepLevel || 1),
    powerScore: Number(d.powerScore || 0),
    kills: Number(d.kills || 0),
    diamonds,
    starterDiamondsGranted: true,
    shieldUntil: Number(d.shieldUntil || 0),
    scrolls: Number(d.scrolls ?? 3),
    crystals: Number(d.crystals ?? 40),
    medals: Number(d.medals ?? 25),
    relicShards: Number(d.relicShards ?? 0),
    honorPoints: Number(d.honorPoints ?? 0),
    bossDamageTotal: Number(d.bossDamageTotal ?? 0),
    dragonLevel: Number(d.dragonLevel || 1),
    dragonAspect: d.dragonAspect === 'ice' ? 'ice' : 'fire',
    resources: {
      food: Number(res.food ?? 1500),
      timber: Number(res.timber ?? 1500),
      iron: Number(res.iron ?? 1200),
      gold: Number(res.gold ?? 1000),
    },
    troops: {
      infantry: Number(trp.infantry ?? 150),
      cavalry: Number(trp.cavalry ?? 90),
      archers: Number(trp.archers ?? 110),
      siege: Number(trp.siege ?? 25),
    },
    woundedTroops: {
      infantry: Number(wnd.infantry ?? 0),
      cavalry: Number(wnd.cavalry ?? 0),
      archers: Number(wnd.archers ?? 0),
      siege: Number(wnd.siege ?? 0),
    },
    wallTraps: {
      caltrops: Number(trpWall.caltrops ?? 0),
      fireOil: Number(trpWall.fireOil ?? 0),
      ballistae: Number(trpWall.ballistae ?? 0),
    },
    inventory: {
      targetedTeleports: Number(inv.targetedTeleports ?? 1),
      randomTeleports: Number(inv.randomTeleports ?? 2),
      shields8h: Number(inv.shields8h ?? 1),
      shields24h: Number(inv.shields24h ?? 0),
      speedups: Number(inv.speedups ?? 2),
    },
    forgedGear: {
      weaponLevel: Number(gear.weaponLevel ?? 0),
      armorLevel: Number(gear.armorLevel ?? 0),
      relicLevel: Number(gear.relicLevel ?? 0),
    },
    buildingLevels: (d.buildingLevels as Record<string, number>) || {},
    buildingLayout: sanitizeBuildingLayout(d.buildingLayout),
    researchLevels: (d.researchLevels as Record<string, number>) || {},
    unlockedHeroes: Array.isArray(d.unlockedHeroes) ? (d.unlockedHeroes as string[]) : ['aldric'],
    heroCards: sanitizeHeroIntMap(d.heroCards, 0, 999),
    heroStars: sanitizeHeroIntMap(d.heroStars, 1, 5),
    tavernPity: safeInt(d.tavernPity, 0, 0, 20),
    claimedQuests: Array.isArray(d.claimedQuests) ? (d.claimedQuests as string[]) : [],
    dailyQuests: sanitizeDailyQuests(d.dailyQuests),
    profileSeal: typeof d.profileSeal === 'string' ? d.profileSeal.slice(0, 128) : '',
  };
}

function sanitizeHeroIntMap(raw: unknown, fallback: number, maxVal: number): Record<string, number> {
  const out: Record<string, number> = {};
  const src = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  for (const hId of Object.keys(HERO_CONFIGS) as HeroId[]) {
    out[hId] = safeInt(src[hId], fallback, fallback === 1 ? 1 : 0, maxVal);
  }
  return out;
}

export function empireToSavedProfile(
  uid: string,
  roomId: string,
  empire: Empire,
  profileSeal = ''
): SavedProfilePayload {
  const buildingLevels: Record<string, number> = {};
  for (const [k, b] of Object.entries(empire.buildings || {}).slice(0, 20)) {
    buildingLevels[k] = safeInt(b?.level, 1, 1, 25);
  }
  const buildingLayout = sanitizeBuildingLayout(empire.buildingLayout);
  const researchLevels: Record<string, number> = {};
  for (const [k, lvl] of Object.entries(empire.research || {}).slice(0, 12)) {
    researchLevels[k] = safeInt(lvl, 0, 0, 10);
  }
  const allHeroKeys = Object.keys(HERO_CONFIGS) as HeroId[];
  const unlockedHeroes = allHeroKeys
    .filter((id) => empire.heroes?.[id]?.unlocked)
    .slice(0, 15);
  const heroCards: Record<string, number> = {};
  const heroStars: Record<string, number> = {};
  for (const hId of allHeroKeys) {
    heroCards[hId] = safeInt(empire.heroes?.[hId]?.cards, 0, 0, 999);
    heroStars[hId] = safeInt(empire.heroes?.[hId]?.stars, 1, 1, 5);
  }

  const cleanDisplayName =
    String(empire.name || '').trim().slice(0, 30) || 'Sovereign Lord';
  const rawBanner = String(empire.bannerColor || '').trim().slice(0, 16);
  const cleanBannerColor = rawBanner.length >= 4 ? rawBanner : '#D4AF37';
  const cleanRoomId =
    String(roomId || '')
      .toUpperCase()
      .replace(/[^A-Z0-9-]/g, '')
      .slice(0, 24) || 'VALORIA-1';
  const cleanEmpireClass =
    empire.empireClass === 'farmer' ||
    empire.empireClass === 'raider' ||
    empire.empireClass === 'trader'
      ? empire.empireClass
      : 'none';
  const cleanDragonAspect = empire.dragon?.aspect === 'ice' ? 'ice' : 'fire';

  return {
    uid,
    displayName: cleanDisplayName,
    bannerColor: cleanBannerColor,
    roomId: cleanRoomId,
    empireClass: cleanEmpireClass,
    mapX: safeInt(empire.x, 500, 0, 999),
    mapY: safeInt(empire.y, 500, 0, 999),
    keepLevel: safeInt(empire.buildings?.keep?.level, 1, 1, 25),
    powerScore: safeInt(empire.powerScore, 0, 0),
    kills: safeInt(empire.kills, 0, 0),
    diamonds: safeInt(empire.diamonds, STARTING_DIAMONDS, 0, 10000000),
    starterDiamondsGranted: true,
    shieldUntil: safeInt(empire.shieldUntil, 0, 0),
    scrolls: safeInt(empire.scrolls, 0, 0),
    crystals: safeInt(empire.crystals, 0, 0),
    medals: safeInt(empire.medals, 0, 0),
    relicShards: safeInt(empire.relicShards, 0, 0),
    honorPoints: safeInt(empire.honorPoints, 0, 0),
    bossDamageTotal: safeInt(empire.bossDamageTotal, 0, 0),
    dragonLevel: safeInt(empire.dragon?.level, 1, 1, 15),
    dragonAspect: cleanDragonAspect,
    resources: {
      food: Math.round(safeNum(empire.resources?.food, 0, 0)),
      timber: Math.round(safeNum(empire.resources?.timber, 0, 0)),
      iron: Math.round(safeNum(empire.resources?.iron, 0, 0)),
      gold: Math.round(safeNum(empire.resources?.gold, 0, 0)),
    },
    troops: {
      infantry: safeInt(empire.troops?.infantry, 0, 0),
      cavalry: safeInt(empire.troops?.cavalry, 0, 0),
      archers: safeInt(empire.troops?.archers, 0, 0),
      siege: safeInt(empire.troops?.siege, 0, 0),
    },
    woundedTroops: {
      infantry: safeInt(empire.woundedTroops?.infantry, 0, 0),
      cavalry: safeInt(empire.woundedTroops?.cavalry, 0, 0),
      archers: safeInt(empire.woundedTroops?.archers, 0, 0),
      siege: safeInt(empire.woundedTroops?.siege, 0, 0),
    },
    wallTraps: {
      caltrops: safeInt(empire.wallTraps?.caltrops, 0, 0),
      fireOil: safeInt(empire.wallTraps?.fireOil, 0, 0),
      ballistae: safeInt(empire.wallTraps?.ballistae, 0, 0),
    },
    inventory: {
      targetedTeleports: safeInt(empire.inventory?.targetedTeleports, 0, 0),
      randomTeleports: safeInt(empire.inventory?.randomTeleports, 0, 0),
      shields8h: safeInt(empire.inventory?.shields8h, 0, 0),
      shields24h: safeInt(empire.inventory?.shields24h, 0, 0),
      speedups: safeInt(empire.inventory?.speedups, 0, 0),
    },
    forgedGear: {
      weaponLevel: safeInt(empire.forgedGear?.weaponLevel, 0, 0, 10),
      armorLevel: safeInt(empire.forgedGear?.armorLevel, 0, 0, 10),
      relicLevel: safeInt(empire.forgedGear?.relicLevel, 0, 0, 10),
    },
    buildingLevels,
    buildingLayout,
    researchLevels,
    unlockedHeroes,
    heroCards,
    heroStars,
    tavernPity: safeInt(empire.tavernPity, 0, 0, 20),
    claimedQuests: Array.isArray(empire.claimedQuests)
      ? empire.claimedQuests.filter((q): q is string => typeof q === 'string').slice(0, 20)
      : [],
    dailyQuests: sanitizeDailyQuests(empire.dailyQuests),
    profileSeal: typeof profileSeal === 'string' ? profileSeal.slice(0, 128) : '',
  };
}

export async function loadSavedPlayerProfile(uid: string): Promise<SavedProfilePayload | null> {
  if (!auth.currentUser || auth.currentUser.uid !== uid) return null;
  const path = `playerProfiles/${uid}`;
  const ref = doc(db, 'playerProfiles', uid);
  try {
    let snap;
    try {
      snap = await getDocFromServer(ref);
    } catch {
      snap = await getDoc(ref);
    }
    if (!snap.exists()) return null;
    return hydrateProfileDoc(uid, snap.data());
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

// Serialize concurrent Firestore profile saves per UID so overlapping flushes
// never race getDocFromServer() + setDoc(createdAt: serverTimestamp()).
const saveQueueByUid = new Map<string, Promise<void>>();

export async function saveEmpireProfileToFirestore(
  uid: string,
  roomId: string,
  empire: Empire,
  profileSeal = ''
): Promise<void> {
  if (!uid || !auth.currentUser || auth.currentUser.uid !== uid || !auth.currentUser.emailVerified) {
    return;
  }

  const prev = saveQueueByUid.get(uid) ?? Promise.resolve();
  const run = prev
    .catch(() => {
      // Previous write error must not block subsequent saves
    })
    .then(async () => {
      const path = `playerProfiles/${uid}`;
      const ref = doc(db, 'playerProfiles', uid);
      const payload = empireToSavedProfile(uid, roomId, empire, profileSeal);

      try {
        let existing;
        try {
          existing = await getDocFromServer(ref);
        } catch {
          existing = await getDoc(ref);
        }
        const existingData = existing.exists() ? existing.data() : null;
        const hasValidCreatedAt = Boolean(
          existingData?.createdAt &&
            typeof (existingData.createdAt as { toMillis?: unknown }).toMillis === 'function'
        );
        const expectedKeys = new Set([...Object.keys(payload), 'createdAt', 'updatedAt']);
        const hasUnexpectedLegacyKeys = Boolean(
          existingData && Object.keys(existingData).some((k) => !expectedKeys.has(k))
        );
        const hasValidUid = existingData?.uid === uid;

        if (!existing.exists() || !hasValidCreatedAt || !hasValidUid || hasUnexpectedLegacyKeys) {
          await setDoc(ref, {
            ...payload,
            createdAt: hasValidCreatedAt ? existingData!.createdAt : serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          await updateDoc(ref, {
            ...payload,
            updatedAt: serverTimestamp(),
          });
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, path);
      }
    });

  saveQueueByUid.set(uid, run);
  try {
    await run;
  } finally {
    if (saveQueueByUid.get(uid) === run) {
      saveQueueByUid.delete(uid);
    }
  }
}

export async function listAllSavedProfilesAsAdmin(): Promise<SavedProfilePayload[]> {
  const path = 'playerProfiles';
  const current = auth.currentUser;
  if (!current || !current.emailVerified || !isAdminEmail(current.email)) {
    throw new Error(`Sign in with verified admin Gmail (${ADMIN_EMAIL}) to inspect saved accounts.`);
  }
  try {
    const snap = await getDocs(collection(db, path));
    return snap.docs.map((docSnap) => hydrateProfileDoc(docSnap.id, docSnap.data()));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function getMyAiAccessRequest(uid: string): Promise<AiAccessRequestRecord | null> {
  if (!auth.currentUser || auth.currentUser.uid !== uid) return null;
  const path = `aiAccessRequests/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'aiAccessRequests', uid));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      uid: String(d.uid || uid),
      email: String(d.email || ''),
      displayName: String(d.displayName || 'Sovereign'),
      status:
        d.status === 'approved' || d.status === 'rejected' ? d.status : 'pending',
      reason: String(d.reason || ''),
      grantToken: String(d.grantToken || ''),
      reviewedByEmail: String(d.reviewedByEmail || ''),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function submitAiAccessRequest(
  user: User,
  displayName: string,
  reason: string
): Promise<void> {
  if (!user.uid || !user.email || !user.emailVerified) {
    throw new Error('Please sign in with a verified Google/Gmail account first.');
  }
  const path = `aiAccessRequests/${user.uid}`;
  const ref = doc(db, 'aiAccessRequests', user.uid);
  const cleanDisplay = (displayName || user.displayName || user.email.split('@')[0] || 'Sovereign').slice(0, 40);
  const cleanReason = (reason || 'Requesting AI War Tactician unlock for my empire.').slice(0, 240);

  try {
    const existing = await getDoc(ref);
    if (!existing.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        email: user.email.slice(0, 180),
        displayName: cleanDisplay,
        status: 'pending',
        reason: cleanReason,
        grantToken: '',
        reviewedByEmail: '',
        requestedAt: serverTimestamp(),
        reviewedAt: serverTimestamp(),
      });
    } else if (existing.data().status === 'rejected') {
      await updateDoc(ref, {
        displayName: cleanDisplay,
        reason: cleanReason,
        status: 'pending',
        grantToken: '',
        reviewedByEmail: '',
        requestedAt: serverTimestamp(),
        reviewedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function listAllAiAccessRequestsAsAdmin(): Promise<AiAccessRequestRecord[]> {
  const path = 'aiAccessRequests';
  const current = auth.currentUser;
  if (!current || !current.emailVerified || !isAdminEmail(current.email)) {
    throw new Error(`Sign in with verified admin Gmail (${ADMIN_EMAIL}) to inspect AI requests.`);
  }
  try {
    const snap = await getDocs(collection(db, path));
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        uid: String(d.uid || docSnap.id),
        email: String(d.email || ''),
        displayName: String(d.displayName || 'Sovereign'),
        status:
          d.status === 'approved' || d.status === 'rejected' ? d.status : 'pending',
        reason: String(d.reason || ''),
        grantToken: String(d.grantToken || ''),
        reviewedByEmail: String(d.reviewedByEmail || ''),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function updateAiAccessRequestAsAdmin(
  record: {
    uid: string;
    email: string;
    displayName: string;
    reason: string;
  },
  status: 'approved' | 'rejected',
  grantToken: string
): Promise<void> {
  const current = auth.currentUser;
  if (!current || !current.emailVerified || !isAdminEmail(current.email)) {
    throw new Error('Only the verified admin can review AI access requests.');
  }
  const path = `aiAccessRequests/${record.uid}`;
  const ref = doc(db, 'aiAccessRequests', record.uid);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: record.uid,
        email: record.email.slice(0, 180),
        displayName: record.displayName.slice(0, 40) || 'Sovereign',
        status,
        reason: record.reason.slice(0, 240) || 'Admin decision',
        grantToken: status === 'approved' ? grantToken.slice(0, 128) : '',
        reviewedByEmail: ADMIN_EMAIL,
        requestedAt: serverTimestamp(),
        reviewedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        status,
        grantToken: status === 'approved' ? grantToken.slice(0, 128) : '',
        reviewedByEmail: ADMIN_EMAIL,
        reviewedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeAllSavedProfilesAsAdmin(
  onData: (profiles: SavedProfilePayload[]) => void,
  onError: (err: Error) => void
): () => void {
  const path = 'playerProfiles';
  const current = auth.currentUser;
  if (!current || !current.emailVerified || !isAdminEmail(current.email)) {
    onError(new Error(`Sign in with verified admin Gmail (${ADMIN_EMAIL}) to subscribe.`));
    return () => {};
  }
  return onSnapshot(
    collection(db, path),
    (snap) => {
      onData(snap.docs.map((docSnap) => hydrateProfileDoc(docSnap.id, docSnap.data())));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export function subscribeMyAiAccessRequest(
  uid: string,
  onData: (record: AiAccessRequestRecord | null) => void,
  onError?: (err: Error) => void
): () => void {
  if (!auth.currentUser || auth.currentUser.uid !== uid) {
    return () => {};
  }
  const path = `aiAccessRequests/${uid}`;
  return onSnapshot(
    doc(db, 'aiAccessRequests', uid),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const d = snap.data();
      onData({
        uid: String(d.uid || uid),
        email: String(d.email || ''),
        displayName: String(d.displayName || 'Sovereign'),
        status: d.status === 'approved' || d.status === 'rejected' ? d.status : 'pending',
        reason: String(d.reason || ''),
        grantToken: String(d.grantToken || ''),
        reviewedByEmail: String(d.reviewedByEmail || ''),
      });
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export function subscribeAllAiAccessRequestsAsAdmin(
  onData: (records: AiAccessRequestRecord[]) => void,
  onError: (err: Error) => void
): () => void {
  const path = 'aiAccessRequests';
  const current = auth.currentUser;
  if (!current || !current.emailVerified || !isAdminEmail(current.email)) {
    onError(new Error(`Sign in with verified admin Gmail (${ADMIN_EMAIL}) to subscribe.`));
    return () => {};
  }
  return onSnapshot(
    collection(db, path),
    (snap) => {
      onData(
        snap.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            uid: String(d.uid || docSnap.id),
            email: String(d.email || ''),
            displayName: String(d.displayName || 'Sovereign'),
            status: d.status === 'approved' || d.status === 'rejected' ? d.status : 'pending',
            reason: String(d.reason || ''),
            grantToken: String(d.grantToken || ''),
            reviewedByEmail: String(d.reviewedByEmail || ''),
          };
        })
      );
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

const presenceBoundUids = new Set<string>();

export async function syncRealtimePresenceAndSnapshot(
  uid: string,
  roomId: string,
  empire: Empire
): Promise<void> {
  if (!rtdb || !uid || !auth.currentUser || auth.currentUser.uid !== uid) return;
  try {
    const presencePath = rtdbRef(rtdb, `presence/${uid}`);
    if (!presenceBoundUids.has(uid)) {
      presenceBoundUids.add(uid);
      void onDisconnect(presencePath).remove().catch(() => {});
    }
    await rtdbSet(presencePath, {
      uid,
      displayName: String(empire.name || 'Sovereign').slice(0, 30),
      roomId,
      mapX: Math.floor(empire.x),
      mapY: Math.floor(empire.y),
      online: true,
      lastSeen: rtdbServerTimestamp(),
    });
    await rtdbSet(rtdbRef(rtdb, `empireSnapshots/${uid}`), {
      uid,
      displayName: String(empire.name || 'Sovereign').slice(0, 30),
      roomId,
      keepLevel: Math.floor(empire.buildings?.keep?.level || 1),
      powerScore: Math.floor(empire.powerScore || 0),
      diamonds: Math.floor(empire.diamonds || 0),
      mapX: Math.floor(empire.x),
      mapY: Math.floor(empire.y),
      updatedAt: rtdbServerTimestamp(),
    });
  } catch {
    // Non-blocking optional RTDB mirror
  }
}

export interface DatabaseCheckItem {
  name: string;
  status: 'ok' | 'warn' | 'error';
  detail: string;
}

export async function runDatabaseHealthDiagnostics(): Promise<{
  projectId: string;
  firestoreDatabaseId: string;
  checks: DatabaseCheckItem[];
}> {
  const checks: DatabaseCheckItem[] = [];
  const current = auth.currentUser;

  if (!current || !current.emailVerified) {
    checks.push({
      name: 'Firebase Auth Session',
      status: 'error',
      detail: 'No verified Google user signed in.',
    });
  } else {
    checks.push({
      name: 'Firebase Auth Session',
      status: 'ok',
      detail: `Verified ${current.email} (UID ${current.uid.slice(0, 8)}…)`,
    });
  }

  // 1. Live Firestore Server Read Check
  if (current) {
    try {
      const userSnap = await getDocFromServer(doc(db, 'users', current.uid));
      const profileSnap = await getDocFromServer(doc(db, 'playerProfiles', current.uid));
      checks.push({
        name: 'Firestore Cloud Database',
        status: 'ok',
        detail: `Connected to ${firebaseConfig.firestoreDatabaseId} (users doc: ${userSnap.exists() ? 'present' : 'new'}, profile doc: ${profileSnap.exists() ? 'present' : 'not saved yet'}).`,
      });
    } catch (err) {
      checks.push({
        name: 'Firestore Cloud Database',
        status: 'error',
        detail: formatFirestoreSyncError(err),
      });
    }
  }

  // 2. Admin Collection Query Check
  if (current && isAdminEmail(current.email)) {
    try {
      const [profilesSnap, reqSnap] = await Promise.all([
        getDocs(collection(db, 'playerProfiles')),
        getDocs(collection(db, 'aiAccessRequests')),
      ]);
      checks.push({
        name: 'Firestore Admin Lists & Rules',
        status: 'ok',
        detail: `Read ${profilesSnap.size} saved player profile(s) & ${reqSnap.size} AI request(s).`,
      });
    } catch (err) {
      checks.push({
        name: 'Firestore Admin Lists & Rules',
        status: 'error',
        detail: formatFirestoreSyncError(err),
      });
    }
  }

  // 3. Real-Time Database Status (Firestore onSnapshot + Optional Firebase RTDB)
  const rtdbInfo = getRtdbConnectionInfo();
  checks.push({
    name: 'Real-Time Database Sync',
    status: rtdbInfo.configured ? 'ok' : 'warn',
    detail: rtdbInfo.configured
      ? `Firestore onSnapshot streams active + Firebase RTDB connected (${rtdbInfo.databaseUrl}).`
      : 'Firestore real-time onSnapshot + WebSockets active. Optional Firebase RTDB awaits VITE_FIREBASE_DATABASE_URL in Firebase Console.',
  });

  // 4. Express Backend & Ephemeral Disk Snapshot Check
  try {
    const res = await fetch('/api/health', { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const body = (await res.json()) as {
      ok?: boolean;
      uptimeSec?: number;
      rooms?: number;
      worldStatePersisted?: boolean;
    };
    checks.push({
      name: 'Backend Server & Keepalive',
      status: body.ok ? 'ok' : 'error',
      detail: `Awake (${body.uptimeSec ?? 0}s uptime) · ${body.rooms ?? 0} active room(s) · Local snapshot ${body.worldStatePersisted ? 'saved' : 'pending'}.`,
    });
  } catch (err) {
    checks.push({
      name: 'Backend Server & Keepalive',
      status: 'error',
      detail: err instanceof Error ? err.message : 'Health endpoint unreachable.',
    });
  }

  return {
    projectId: firebaseConfig.projectId,
    firestoreDatabaseId: firebaseConfig.firestoreDatabaseId,
    checks,
  };
}

