import type { User } from 'firebase/auth';
import {
  CheckCircle2,
  Crown,
  LogOut,
  Mail,
  ShieldAlert,
  Swords,
  Users,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type { JoinRealmOptions } from '../hooks/useGameSocket';
import {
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
    opts?: JoinRealmOptions
  ) => void;
  onOpenAdminPanel: () => void;
}

export function LobbyModal({
  connected,
  authUser,
  onJoinRealm,
  onOpenAdminPanel,
}: LobbyModalProps) {
  const [playerName, setPlayerName] = useState('Lord Valen');
  const [roomId, setRoomId] = useState('VALORIA-1');
  const [bannerColor, setBannerColor] = useState<string>(BANNER_COLORS[0].hex);
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [savedProfile, setSavedProfile] = useState<SavedProfilePayload | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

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
    loadRooms();
    const timer = setInterval(loadRooms, 4000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    let active = true;
    if (!authUser) {
      setSavedProfile(null);
      return;
    }
    const fetchProfile = async () => {
      try {
        const profile = await loadSavedPlayerProfile(authUser.uid);
        if (!active) return;
        if (profile) {
          setSavedProfile(profile);
          setPlayerName(profile.displayName);
          setRoomId(profile.roomId || 'VALORIA-1');
          setBannerColor(profile.bannerColor || BANNER_COLORS[0].hex);
        } else if (authUser.displayName) {
          setPlayerName(authUser.displayName.slice(0, 22));
        }
      } catch {
        // Keep form defaults if profile hasn't been created yet
      }
    };
    void fetchProfile();
    return () => {
      active = false;
    };
  }, [authUser]);

  const handleGoogleSignIn = async () => {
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
    await signOutGoogle();
    setSavedProfile(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!connected) return;
    onJoinRealm(
      roomId.trim() || 'VALORIA-1',
      playerName.trim() || 'Sovereign Lord',
      bannerColor,
      authUser
        ? {
            firebaseUid: authUser.uid,
            savedProfile: savedProfile ?? undefined,
          }
        : undefined
    );
  };

  return (
    <div className="min-h-screen bg-[#0B0D12] flex items-center justify-center p-3 sm:p-4 md:p-8">
      <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 border border-[#D4AF37]/25 bg-[#151A24] rounded-xl overflow-hidden shadow-2xl">
        {/* Left Visual Key Art Column */}
        <div className="lg:col-span-6 relative min-h-[240px] sm:min-h-[300px] lg:min-h-[580px] flex flex-col justify-end">
          <ResilientImage
            src={ARTWORK_PATHS.citadelKeep}
            alt="Imperial Citadel Fortress at Dusk"
            className="absolute inset-0 w-full h-full object-cover"
            fallbackLabel="Citadel of Valoria"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0B0D12] via-[#0B0D12]/60 to-transparent" />
          <div className="relative z-10 p-5 sm:p-6 md:p-8 space-y-3">
            <p className="text-xs text-[#D4AF37] font-medium tracking-wider">
              Real-Time Multiplayer Imperial Warfare
            </p>
            <h1 className="font-display text-2xl sm:text-3xl md:text-4xl font-bold text-[#ECE6D8] leading-tight">
              Crown &amp; Wyrm
            </h1>
            <p className="text-xs sm:text-sm text-[#ECE6D8]/80 leading-relaxed max-w-md">
              Raise your fortified Citadel, awaken your Ice &amp; Fire War Dragon, coordinate Alliance rallies, and command real-time legions across a vast 96×96 realm.
            </p>
            <div className="pt-1 flex flex-wrap items-center gap-2.5 text-[11px] sm:text-xs text-[#989EA9]">
              <span>Cloud Profile Sync</span>
              <span aria-hidden="true">·</span>
              <span>AI War Tactician</span>
              <span aria-hidden="true">·</span>
              <span>Autonomous Sovereign Citadel</span>
            </div>
          </div>
        </div>

        {/* Right Sovereign Entry Form */}
        <div className="lg:col-span-6 p-5 sm:p-6 md:p-8 flex flex-col justify-between bg-[#151A24]">
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-lg sm:text-xl font-semibold text-[#ECE6D8]">
                  Claim Your Sovereign Citadel
                </h2>
                <p className="text-xs sm:text-sm text-[#989EA9] mt-0.5">
                  Sign in with Gmail to persist your empire across sessions or join directly.
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenAdminPanel}
                className="px-2.5 py-1.5 rounded-lg bg-[#0B0D12] hover:bg-[#1C2230] border border-[#D4AF37]/35 text-[11px] font-medium text-[#D4AF37] flex items-center gap-1 shrink-0 cursor-pointer"
              >
                <ShieldAlert className="w-3.5 h-3.5" />
                Admin
              </button>
            </div>

            {/* Gmail Profile Persistence Card */}
            <div className="p-3.5 rounded-xl bg-[#0B0D12] border border-white/10 space-y-2.5">
              {authUser ? (
                <>
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <CheckCircle2 className="w-4 h-4 text-[#10B981] shrink-0" />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[#ECE6D8] truncate">
                          {authUser.displayName || 'Gmail Sovereign'}
                        </div>
                        <div className="text-[11px] text-[#989EA9] truncate">{authUser.email}</div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleSignOut}
                      className="px-2.5 py-1 rounded bg-[#151A24] hover:bg-[#1C2230] border border-white/10 text-[11px] text-[#989EA9] hover:text-[#ECE6D8] flex items-center gap-1 shrink-0 cursor-pointer"
                    >
                      <LogOut className="w-3 h-3" />
                      Sign Out
                    </button>
                  </div>
                  {savedProfile ? (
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
                    <p className="text-[11px] text-[#989EA9]">
                      New Gmail profile ready — your Citadel stats will auto-save to the cloud.
                    </p>
                  )}
                </>
              ) : (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="space-y-0.5">
                    <div className="text-xs font-semibold text-[#ECE6D8]">
                      Save Empire Stats with Gmail
                    </div>
                    <p className="text-[11px] text-[#989EA9]">
                      Sign in with Google to save Keep level, Heroes, Dragons &amp; Resources.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={authBusy}
                    onClick={handleGoogleSignIn}
                    className="px-3.5 py-2 rounded-lg bg-[#151A24] hover:bg-[#1C2230] border border-[#D4AF37]/45 text-xs font-semibold text-[#ECE6D8] flex items-center justify-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-50"
                  >
                    <Mail className="w-3.5 h-3.5 text-[#D4AF37]" />
                    {authBusy ? 'Connecting...' : 'Sign in with Gmail'}
                  </button>
                </div>
              )}
              {authError && <p className="text-[11px] text-[#DC2626]">{authError}</p>}
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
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
                disabled={!connected}
                className="w-full py-3 px-6 rounded-lg bg-[#D4AF37] hover:bg-[#F0CF65] disabled:opacity-50 text-[#0B0D12] font-semibold text-sm transition-colors whitespace-nowrap cursor-pointer"
              >
                {connected
                  ? savedProfile
                    ? 'Resume Saved Empire'
                    : 'Enter Realm'
                  : 'Connecting to Server...'}
              </button>
            </form>
          </div>

          <p className="text-[11px] text-[#989EA9] pt-4 border-t border-white/10 mt-5">
            Share your Realm Room Code with friends to battle together on desktop or mobile.
          </p>
        </div>
      </div>
    </div>
  );
}
