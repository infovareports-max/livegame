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
  collection,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  ADMIN_EMAIL,
  type AiAccessRequestRecord,
  type Empire,
  type HeroId,
  type SavedProfilePayload,
} from '../shared/gameTypes';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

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
    const snap = await getDoc(ref);
    const cleanName = (user.displayName || user.email.split('@')[0] || 'Sovereign').slice(0, 40);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        email: user.email.slice(0, 180),
        displayName: cleanName,
        role: isAdminEmail(user.email) ? 'admin' : 'player',
        createdAt: serverTimestamp(),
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

export async function loadSavedPlayerProfile(uid: string): Promise<SavedProfilePayload | null> {
  if (!auth.currentUser || auth.currentUser.uid !== uid) return null;
  const path = `playerProfiles/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'playerProfiles', uid));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      uid: String(d.uid || uid),
      displayName: String(d.displayName || 'Sovereign Lord').slice(0, 30),
      bannerColor: String(d.bannerColor || '#D4AF37'),
      roomId: String(d.roomId || 'VALORIA-1'),
      empireClass: d.empireClass || 'none',
      keepLevel: Number(d.keepLevel || 1),
      powerScore: Number(d.powerScore || 0),
      kills: Number(d.kills || 0),
      scrolls: Number(d.scrolls ?? 3),
      crystals: Number(d.crystals ?? 40),
      medals: Number(d.medals ?? 25),
      dragonLevel: Number(d.dragonLevel || 1),
      dragonAspect: d.dragonAspect === 'ice' ? 'ice' : 'fire',
      resources: {
        food: Number(d.resources?.food ?? 1500),
        timber: Number(d.resources?.timber ?? 1500),
        iron: Number(d.resources?.iron ?? 1200),
        gold: Number(d.resources?.gold ?? 1000),
      },
      troops: {
        infantry: Number(d.troops?.infantry ?? 150),
        cavalry: Number(d.troops?.cavalry ?? 90),
        archers: Number(d.troops?.archers ?? 110),
        siege: Number(d.troops?.siege ?? 25),
      },
      buildingLevels: (d.buildingLevels as Record<string, number>) || {},
      researchLevels: (d.researchLevels as Record<string, number>) || {},
      unlockedHeroes: Array.isArray(d.unlockedHeroes) ? (d.unlockedHeroes as string[]) : ['aldric'],
      claimedQuests: Array.isArray(d.claimedQuests) ? (d.claimedQuests as string[]) : [],
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveEmpireProfileToFirestore(
  uid: string,
  roomId: string,
  empire: Empire
): Promise<void> {
  if (!uid || !auth.currentUser || auth.currentUser.uid !== uid || !auth.currentUser.emailVerified) {
    return;
  }
  const path = `playerProfiles/${uid}`;
  const ref = doc(db, 'playerProfiles', uid);

  const buildingLevels: Record<string, number> = {};
  for (const [k, b] of Object.entries(empire.buildings)) {
    buildingLevels[k] = Math.max(1, Math.min(25, Math.floor(b.level)));
  }
  const researchLevels: Record<string, number> = {};
  for (const [k, lvl] of Object.entries(empire.research)) {
    researchLevels[k] = Math.max(0, Math.min(10, Math.floor(lvl)));
  }
  const unlockedHeroes = (Object.keys(empire.heroes) as HeroId[])
    .filter((id) => empire.heroes[id]?.unlocked)
    .slice(0, 9);

  const payload = {
    uid,
    displayName: empire.name.slice(0, 30) || 'Sovereign Lord',
    bannerColor: empire.bannerColor.slice(0, 16) || '#D4AF37',
    roomId: roomId.replace(/[^A-Z0-9-]/g, '').slice(0, 24) || 'VALORIA-1',
    empireClass: empire.empireClass,
    keepLevel: Math.max(1, Math.min(25, Math.floor(empire.buildings.keep.level))),
    powerScore: Math.max(0, Math.floor(empire.powerScore)),
    kills: Math.max(0, Math.floor(empire.kills)),
    scrolls: Math.max(0, Math.floor(empire.scrolls)),
    crystals: Math.max(0, Math.floor(empire.crystals)),
    medals: Math.max(0, Math.floor(empire.medals)),
    dragonLevel: Math.max(1, Math.min(15, Math.floor(empire.dragon.level))),
    dragonAspect: empire.dragon.aspect,
    resources: {
      food: Math.max(0, Math.round(empire.resources.food)),
      timber: Math.max(0, Math.round(empire.resources.timber)),
      iron: Math.max(0, Math.round(empire.resources.iron)),
      gold: Math.max(0, Math.round(empire.resources.gold)),
    },
    troops: {
      infantry: Math.max(0, Math.floor(empire.troops.infantry)),
      cavalry: Math.max(0, Math.floor(empire.troops.cavalry)),
      archers: Math.max(0, Math.floor(empire.troops.archers)),
      siege: Math.max(0, Math.floor(empire.troops.siege)),
    },
    buildingLevels,
    researchLevels,
    unlockedHeroes,
    claimedQuests: empire.claimedQuests.slice(0, 20),
  };

  try {
    const existing = await getDoc(ref);
    if (!existing.exists()) {
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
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
}

export async function listAllSavedProfilesAsAdmin(): Promise<SavedProfilePayload[]> {
  const path = 'playerProfiles';
  const current = auth.currentUser;
  if (!current || !current.emailVerified || !isAdminEmail(current.email)) {
    throw new Error(`Sign in with verified admin Gmail (${ADMIN_EMAIL}) to inspect saved accounts.`);
  }
  try {
    const snap = await getDocs(collection(db, path));
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        uid: String(d.uid || docSnap.id),
        displayName: String(d.displayName || 'Unknown'),
        bannerColor: String(d.bannerColor || '#D4AF37'),
        roomId: String(d.roomId || 'VALORIA-1'),
        empireClass: d.empireClass || 'none',
        keepLevel: Number(d.keepLevel || 1),
        powerScore: Number(d.powerScore || 0),
        kills: Number(d.kills || 0),
        scrolls: Number(d.scrolls || 0),
        crystals: Number(d.crystals || 0),
        medals: Number(d.medals || 0),
        dragonLevel: Number(d.dragonLevel || 1),
        dragonAspect: d.dragonAspect === 'ice' ? 'ice' : 'fire',
        resources: {
          food: Number(d.resources?.food || 0),
          timber: Number(d.resources?.timber || 0),
          iron: Number(d.resources?.iron || 0),
          gold: Number(d.resources?.gold || 0),
        },
        troops: {
          infantry: Number(d.troops?.infantry || 0),
          cavalry: Number(d.troops?.cavalry || 0),
          archers: Number(d.troops?.archers || 0),
          siege: Number(d.troops?.siege || 0),
        },
        buildingLevels: (d.buildingLevels as Record<string, number>) || {},
        researchLevels: (d.researchLevels as Record<string, number>) || {},
        unlockedHeroes: Array.isArray(d.unlockedHeroes) ? (d.unlockedHeroes as string[]) : [],
        claimedQuests: Array.isArray(d.claimedQuests) ? (d.claimedQuests as string[]) : [],
      };
    });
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
