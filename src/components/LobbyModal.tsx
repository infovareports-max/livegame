import type { User } from 'firebase/auth';
import {
  CheckCircle2,
  Crown,
  Loader2,
  LogOut,
  Mail,
  ShieldCheck,
  Swords,
  UserPlus,
  Users,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import type { JoinRealmOptions } from '../hooks/useGameSocket';
import {
  getFreshIdToken,
  isAdminEmail,
  loadSavedPlayerProfile,
  signInWithGoogleGmail,
  signOutGoogle,
} from '../lib/firebase';
import {
  ARTWORK_PATHS,
  BANNER_COLORS,
  RoomSummary,
  SavedProfilePayload,
  totalTroops,
} from '../shared/gameTypes';
import { ResilientImage } from './ResilientImage';

interface LobbyModalProps {
  connected: boolean;
  authUser: User | null;
  onJoinRealm: (
    roomId: string,
    playerName: string,
    bannerColor: string,
    opts: JoinRealmOptions
  ) => void;
}

export function LobbyModal({ connected, authUser, onJoinRealm }: LobbyModalProps) {
  const [playerName, setPlayerName] = useState('Lord Valen');
  const [roomId, setRoomId] = useState('VALORIA-1');
  const [bannerColor, setBannerColor] = useState<string>(BANNER_COLORS[0].hex);
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [savedProfile, setSavedProfile] = useState<SavedProfilePayload | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [entering, setEntering] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const isVerifiedUser = Boolean(authUser && authUser.emailVerified && authUser.email);
  const isVerifiedAdmin = Boolean(isVerifiedUser && isAdminEmail(authUser?.email));

  useEffect(() => {
    let active = true;
    const loadRooms = async () => {
      try {
        const res = await fetch('/api/rooms');
        if (!res.ok) return;
        const data = (await res.json()) as { rooms: RoomSummary[] };
        if (active && Array.isArray(data.rooms)) {
          setRooms(data.rooms);
        }
      } catch {
        // Ignore transient fetch errors
      }
    };
    void loadRooms();
    const timer = setInterval(loadRooms, 4000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  const loadProfileForUser = useCallback(async (user: User) => {
    setProfileLoading(true);
    setProfileError(null);
    try {
      const profile = await loadSavedPlayerProfile(user.uid);
      if (profile) {
        setSavedProfile(profile);
        setPlayerName(profile.displayName);
        setRoomId(profile.roomId || 'VALORIA-1');
        setBannerColor(profile.bannerColor || BANNER_COLORS[0].hex);
      } else {
        setSavedProfile(null);
        if (isAdminEmail(user.email)) {
          setPlayerName('Sovereign Citadel');
        } else if (user.displayName) {
          setPlayerName(user.displayName.slice(0, 22));
        }
      }
    } catch {
      setProfileError('Failed to fetch cloud empire save. Retry before entering so progress is never overwritten.');
    } finally {
      setProfileLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!authUser) {
      setSavedProfile(null);
      setProfileLoading(false);
      setProfileError(null);
      return;
    }
    void loadProfileForUser(authUser);
  }, [authUser, loadProfileForUser]);

  const handleGoogleAuth = async () => {
    setAuthError(null);
    setAuthBusy(true);
    try {
      await signInWithGoogleGmail();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google Sign-In failed.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    setAuthError(null);
    setProfileError(null);
    await signOutGoogle();
    setSavedProfile(null);
  };

  const enterRealm = async (claimAdminCitadel = false) => {
    if (!connected || !authUser || !isVerifiedUser || profileLoading || profileError) return;
    setAuthError(null);
    setEntering(true);
    try {
      const idToken = await getFreshIdToken();
      if (!idToken) {
        setAuthError('Please sign in with Google/Gmail before entering the realm.');
        return;
      }
      onJoinRealm(
        roomId.trim() || 'VALORIA-1',
        playerName.trim() || (claimAdminCitadel ? 'Sovereign Citadel' : 'Sovereign Lord'),
        bannerColor,
        {
          idToken,
          firebaseUid: authUser.uid,
          savedProfile: savedProfile ?? undefined,
          claimAdminCitadel: claimAdminCitadel && isVerifiedAdmin,
        }
      );
    } catch {
      setAuthError('Could not verify account session. Please sign in again.');
    } finally {
      setEntering(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await enterRealm(isVerifiedAdmin);
  };

  return (
    <div className="min-h-dvh bg-[#0B0D12] flex items-center justify-center p-3 sm:p-4 md:p-8">
      <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 border border-[#D4AF37]/25 bg-[#151A24] rounded-xl overflow-hidden shadow-2xl">
        {/* Left Visual Key Art Column */}
        <div className="lg:col-span-6 relative min-h-[210px] sm:min-h-[280px] lg:min-h-[580px] flex flex-col justify-end">
          <ResilientImage
            src={ARTWORK_PATHS.citadelKeep}
            alt="Imperial Citadel Fortress at Dusk"
            className="absolute inset-0 w-full h-full object-cover"
            fallbackLabel="Citadel of Valoria"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0B0D12] via-[#0B0D12]/65 to-transparent" />
          <div className="relative z-10 p-4 sm:p-6 md:p-8 space-y-2.5">
            <p className="text-xs text-[#D4AF37] font-medium tracking-wider">
              Real-Time Multiplayer Imperial Warfare
            </p>
            <h1 className="font-display text-2xl sm:text-3xl md:text-4xl font-bold text-[#ECE6D8] leading-tight">
              Crown &amp; Wyrm
            </h1>
            <p className="text-xs sm:text-sm text-[#ECE6D8]/80 leading-relaxed max-w-md">
              Raise your fortified 3D Citadel, awaken your Ice &amp; Fire War Dragon, trade across regional outposts, and command real-time legions across a vast 1 km × 1 km (1000×1000m) realm.
            </p>
            <div className="pt-1 flex flex-wrap items-center gap-2.5 text-[11px] sm:text-xs text-[#989EA9]">
              <span className="text-[#67E8F9] font-medium">+1,000 Starting Diamonds</span>
              <span aria-hidden="true">·</span>
              <span>1 km × 1 km 3D Map</span>
              <span aria-hidden="true">·</span>
              <span>Cross-Device Sync</span>
            </div>
          </div>
        </div>

        {/* Right Sovereign Entry Form */}
        <div className="lg:col-span-6 p-4 sm:p-6 md:p-8 flex flex-col justify-between bg-[#151A24]">
          <div className="space-y-4">
            <div>
              <h2 className="font-display text-lg sm:text-xl font-semibold text-[#ECE6D8]">
                {isVerifiedUser ? 'Enter Your Sovereign Citadel' : 'Sign Up or Sign In to Play'}
              </h2>
              <p className="text-xs sm:text-sm text-[#989EA9] mt-0.5">
                {isVerifiedUser
                  ? 'Your Sovereign profile is verified and ready for real-time realm deployment.'
                  : 'Create a new Sovereign profile or sign in with your Gmail account before entering the map.'}
              </p>
            </div>

            {/* Mandatory Authentication / Sign Up Gate */}
            <div className="p-3.5 sm:p-4 rounded-xl bg-[#0B0D12] border border-[#D4AF37]/25 space-y-3">
              {isVerifiedUser && authUser ? (
                <>
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <CheckCircle2 className="w-4 h-4 text-[#10B981] shrink-0" />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[#ECE6D8] truncate flex items-center gap-1.5">
                          <span>{authUser.displayName || 'Gmail Sovereign'}</span>
                          {isVerifiedAdmin && (
                            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[#D4AF37]/20 text-[10px] font-bold text-[#F0CF65]">
                              <ShieldCheck className="w-2.5 h-2.5" />
                              ADMIN
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-[#989EA9] truncate">{authUser.email}</div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleSignOut()}
                      className="px-2.5 py-1.5 rounded bg-[#151A24] hover:bg-[#1C2230] border border-white/10 text-[11px] text-[#989EA9] hover:text-[#ECE6D8] flex items-center gap-1 shrink-0 cursor-pointer"
                    >
                      <LogOut className="w-3 h-3" />
                      Sign Out
                    </button>
                  </div>

                  {profileLoading ? (
                    <div className="pt-2 border-t border-white/10 flex items-center gap-2 text-[11px] text-[#989EA9]">
                      <Loader2 className="w-3 h-3 animate-spin" />
                      Loading saved cloud Citadel...
                    </div>
                  ) : profileError ? (
                    <div className="pt-2 border-t border-white/10 flex items-center justify-between gap-2 text-[11px] text-[#FCA5A5]">
                      <span>{profileError}</span>
                      <button
                        type="button"
                        onClick={() => authUser && void loadProfileForUser(authUser)}
                        className="px-2.5 py-1 rounded bg-[#151A24] border border-white/15 text-[#ECE6D8] hover:border-[#D4AF37] shrink-0 cursor-pointer"
                      >
                        Retry
                      </button>
                    </div>
                  ) : savedProfile ? (
                    <div className="pt-2 border-t border-white/10 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#989EA9]">
                      <span className="text-[#10B981] font-medium">Saved Empire Loaded</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        Keep <strong className="font-mono-num text-[#ECE6D8]">Lv.{savedProfile.keepLevel}</strong>
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        Power{' '}
                        <strong className="font-mono-num text-[#D4AF37]">
                          {savedProfile.powerScore.toLocaleString()}
                        </strong>
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        Troops{' '}
                        <strong className="font-mono-num text-[#ECE6D8]">
                          {totalTroops(savedProfile.troops).toLocaleString()}
                        </strong>
                      </span>
                    </div>
                  ) : (
                    <p className="pt-2 border-t border-white/10 text-[11px] text-[#10B981]">
                      New Sovereign account ready (+1,000 Starting Diamonds) — your Citadel progress saves automatically after joining.
                    </p>
                  )}
                </>
              ) : (
                <div className="space-y-3">
                  <div className="space-y-1">
                    <div className="text-xs font-semibold text-[#ECE6D8]">
                      Account Required Before Entering the Realm
                    </div>
                    <p className="text-[11px] text-[#989EA9] leading-relaxed">
                      New players can sign up in one click with Google (Gmail) to create a persistent Citadel, Heroes, and War Dragon. Returning players automatically restore their saved empire.
                    </p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={authBusy}
                      onClick={() => void handleGoogleAuth()}
                      className="px-3.5 py-2.5 rounded-lg bg-[#D4AF37] hover:bg-[#F0CF65] text-xs font-semibold text-[#0B0D12] flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      {authBusy ? 'Connecting...' : 'New User Sign Up'}
                    </button>
                    <button
                      type="button"
                      disabled={authBusy}
                      onClick={() => void handleGoogleAuth()}
                      className="px-3.5 py-2.5 rounded-lg bg-[#151A24] hover:bg-[#1C2230] border border-[#D4AF37]/45 text-xs font-semibold text-[#ECE6D8] flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <Mail className="w-3.5 h-3.5 text-[#D4AF37]" />
                      {authBusy ? 'Connecting...' : 'Sign In with Gmail'}
                    </button>
                  </div>
                </div>
              )}
              {authError && (
                <p className="text-[11px] text-[#FCA5A5] bg-[#DC2626]/15 border border-[#DC2626]/35 rounded-lg px-2.5 py-1.5">
                  {authError}
                </p>
              )}
            </div>

            {isVerifiedUser ? (
              <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
                <div className="space-y-1.5">
                  <label htmlFor="sovereign-name" className="block text-xs font-medium text-[#ECE6D8]">
                    Sovereign Name
                  </label>
                  <input
                    id="sovereign-name"
                    type="text"
                    maxLength={22}
                    value={playerName}
                    onChange={(e) => setPlayerName(e.target.value)}
                    placeholder="Enter ruler title..."
                    className="w-full px-3.5 py-2.5 bg-[#0B0D12] border border-white/10 rounded-lg text-sm text-[#ECE6D8] focus:outline-none focus:border-[#D4AF37]"
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <span className="block text-xs font-medium text-[#ECE6D8]">Imperial Banner Crest</span>
                  <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
                    {BANNER_COLORS.map((color) => {
                      const selected = bannerColor === color.hex;
                      return (
                        <button
                          key={color.id}
                          type="button"
                          onClick={() => setBannerColor(color.hex)}
                          className={`py-2 px-1.5 sm:px-2 rounded-lg border text-xs font-medium transition-colors flex flex-col items-center gap-1.5 cursor-pointer ${
                            selected
                              ? 'border-[#D4AF37] bg-[#1C2230] text-[#ECE6D8]'
                              : 'border-white/10 bg-[#0B0D12] text-[#989EA9] hover:border-white/25'
                          }`}
                        >
                          <span
                            className="w-4 h-4 rounded-sm border border-white/20"
                            style={{ backgroundColor: color.hex }}
                          />
                          <span className="truncate w-full text-center text-[10px] sm:text-[11px]">
                            {color.label.split(' ')[1]}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="realm-code" className="block text-xs font-medium text-[#ECE6D8]">
                    Realm Room Code
                  </label>
                  <input
                    id="realm-code"
                    type="text"
                    maxLength={20}
                    value={roomId}
                    onChange={(e) => setRoomId(e.target.value.toUpperCase())}
                    placeholder="e.g. VALORIA-1"
                    className="w-full px-3.5 py-2.5 bg-[#0B0D12] border border-white/10 rounded-lg text-sm font-mono-num text-[#ECE6D8] focus:outline-none focus:border-[#D4AF37]"
                    required
                  />
                </div>

                {/* Active Realms Quick Pick */}
                {rooms.length > 0 && (
                  <div className="space-y-1.5">
                    <span className="block text-xs font-medium text-[#989EA9]">Active Realm Servers</span>
                    <div className="space-y-1.5 max-h-28 overflow-y-auto pr-1">
                      {rooms.map((rm) => {
                        const active = roomId === rm.roomId;
                        return (
                          <button
                            key={rm.roomId}
                            type="button"
                            onClick={() => setRoomId(rm.roomId)}
                            className={`w-full flex items-center justify-between px-3 py-2 rounded-lg border text-left text-xs transition-colors cursor-pointer ${
                              active
                                ? 'border-[#D4AF37] bg-[#1C2230]'
                                : 'border-white/10 bg-[#0B0D12] hover:border-white/20'
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <Crown className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
                              <span className="font-mono-num font-semibold text-[#ECE6D8]">
                                {rm.roomId}
                              </span>
                              <span className="text-[#989EA9] truncate">
                                Throne: {rm.throneHolder}
                              </span>
                            </div>
                            <div className="flex items-center gap-2.5 shrink-0 font-mono-num text-[#989EA9]">
                              <span className="flex items-center gap-1">
                                <Users className="w-3 h-3" /> {rm.humanCount}+{rm.aiCount}AI
                              </span>
                              {rm.activeBattles > 0 && (
                                <span className="flex items-center gap-1 text-[#DC2626]">
                                  <Swords className="w-3 h-3" /> {rm.activeBattles}
                                </span>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={!connected || entering || profileLoading || Boolean(profileError)}
                  className="w-full py-3 px-6 rounded-lg bg-[#D4AF37] hover:bg-[#F0CF65] disabled:opacity-50 text-[#0B0D12] font-semibold text-sm transition-colors whitespace-nowrap cursor-pointer"
                >
                  {!connected
                    ? 'Connecting to Server...'
                    : profileLoading
                      ? 'Loading Cloud Save...'
                      : entering
                        ? 'Entering Realm...'
                        : isVerifiedAdmin
                          ? savedProfile
                            ? 'Resume Saved Admin Citadel'
                            : 'Enter as Admin Citadel'
                          : savedProfile
                            ? 'Resume Saved Empire'
                            : 'Create Citadel & Enter Realm'}
                </button>
              </form>
            ) : (
              <div className="p-4 rounded-xl bg-[#0B0D12]/60 border border-white/10 text-xs text-[#989EA9] leading-relaxed">
                Sign up or sign in above to claim <strong className="text-[#67E8F9]">1,000 Starting Diamonds</strong>, customize your Sovereign Name, and deploy your 3D Citadel onto the live 1 km × 1 km realm map.
              </div>
            )}
          </div>

          <p className="text-[11px] text-[#989EA9] pt-4 border-t border-white/10 mt-5">
            Share your Realm Room Code with friends to battle together on desktop or mobile.
          </p>
        </div>
      </div>
    </div>
  );
}
