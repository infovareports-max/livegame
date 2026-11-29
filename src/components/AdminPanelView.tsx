import type { User } from 'firebase/auth';
import {
  Bot,
  Brain,
  Castle,
  CheckCircle2,
  Cpu,
  Crown,
  Database,
  Flame,
  Loader2,
  Lock,
  Play,
  RefreshCw,
  Shield,
  ShieldAlert,
  Snowflake,
  Sparkles,
  Swords,
  Users,
  Wrench,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import {
  type DatabaseCheckItem,
  getFreshIdToken,
  isAdminEmail,
  listAllAiAccessRequestsAsAdmin,
  listAllSavedProfilesAsAdmin,
  runDatabaseHealthDiagnostics,
  subscribeAllAiAccessRequestsAsAdmin,
  subscribeAllSavedProfilesAsAdmin,
  updateAiAccessRequestAsAdmin,
} from '../lib/firebase';
import {
  ADMIN_EMAIL,
  AdminEmpireMutation,
  AdminSecuritySnapshot,
  AiAccessRequestRecord,
  Alliance,
  BattleReport,
  DragonAspect,
  EmpireClass,
  HERO_CONFIGS,
  ResourceBag,
  RoomSummary,
  SavedProfilePayload,
  totalTroops,
  TroopBag,
} from '../shared/gameTypes';

interface AdminEmpireSummary {
  id: string;
  uid: string | null;
  name: string;
  bannerColor: string;
  isAI: boolean;
  isAdminEmpire: boolean;
  autoPilot: boolean;
  lastAutoAction: string;
  x: number;
  y: number;
  empireClass: EmpireClass;
  keepLevel: number;
  powerScore: number;
  kills: number;
  wallHp: number;
  maxWallHp: number;
  diamonds?: number;
  relicShards?: number;
  shieldUntil?: number;
  scrolls: number;
  crystals: number;
  medals: number;
  dragonLevel: number;
  dragonAspect: DragonAspect;
  resources: ResourceBag;
  troops: TroopBag;
  unlockedHeroes: number;
  allianceTag: string | null;
}

interface AdminOverviewResponse {
  rooms: RoomSummary[];
  roomId: string;
  mapSize: number;
  activeBattles: number;
  activeMarches: number;
  alliances: Alliance[];
  empires: AdminEmpireSummary[];
  recentReports: BattleReport[];
}

interface AdminPanelViewProps {
  currentRoomId?: string;
  authUser: User | null;
  onClaimAdminCitadel: (roomId: string) => void;
}

export function AdminPanelView({
  currentRoomId,
  authUser,
  onClaimAdminCitadel,
}: AdminPanelViewProps) {
  const isVerifiedAdminGmail = Boolean(
    authUser?.emailVerified && isAdminEmail(authUser?.email)
  );

  const [selectedRoomId, setSelectedRoomId] = useState<string>(currentRoomId || 'VALORIA-1');
  const [overview, setOverview] = useState<AdminOverviewResponse | null>(null);
  const [loadingOverview, setLoadingOverview] = useState(false);
  const [subTab, setSubTab] = useState<'live' | 'firestore' | 'ai_requests' | 'security'>('live');
  const [selectedEmpireId, setSelectedEmpireId] = useState<string>('admin_sovereign');
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [mutating, setMutating] = useState(false);

  // Security & Anti-Cheat State
  const [securitySnapshot, setSecuritySnapshot] = useState<AdminSecuritySnapshot | null>(null);
  const [securityLoading, setSecurityLoading] = useState(false);

  // Custom Workbench Inputs
  const [customGold, setCustomGold] = useState('5000');
  const [customFood, setCustomFood] = useState('5000');
  const [customTimber, setCustomTimber] = useState('5000');
  const [customIron, setCustomIron] = useState('5000');
  const [customTroops, setCustomTroops] = useState('250');
  const [customKeepLevel, setCustomKeepLevel] = useState('10');
  const [customDragonLevel, setCustomDragonLevel] = useState('5');

  // AI Analyst
  const [aiBriefing, setAiBriefing] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);

  // Firestore Saved Profiles & Diagnostics
  const [firestoreProfiles, setFirestoreProfiles] = useState<SavedProfilePayload[]>([]);
  const [firestoreLoading, setFirestoreLoading] = useState(false);
  const [firestoreError, setFirestoreError] = useState<string | null>(null);
  const [diagLoading, setDiagLoading] = useState(false);
  const [diagResult, setDiagResult] = useState<{
    projectId: string;
    firestoreDatabaseId: string;
    checks: DatabaseCheckItem[];
  } | null>(null);

  // AI Unlock Requests Queue
  const [aiRequests, setAiRequests] = useState<AiAccessRequestRecord[]>([]);
  const [aiRequestsLoading, setAiRequestsLoading] = useState(false);
  const [aiRequestsError, setAiRequestsError] = useState<string | null>(null);
  const [manualUid, setManualUid] = useState('');
  const [manualEmail, setManualEmail] = useState('');
  const [manualName, setManualName] = useState('');

  const fetchOverview = useCallback(
    async (roomToLoad: string) => {
      if (!isVerifiedAdminGmail) return;
      const idToken = await getFreshIdToken();
      if (!idToken) return;
      setLoadingOverview(true);
      try {
        const res = await fetch(
          `/api/admin/overview?roomId=${encodeURIComponent(roomToLoad)}`,
          {
            headers: { Authorization: `Bearer ${idToken}` },
          }
        );
        if (!res.ok) return;
        const data = (await res.json()) as AdminOverviewResponse;
        setOverview(data);
        if (!data.empires.some((e) => e.id === selectedEmpireId)) {
          const fallback =
            data.empires.find((e) => e.isAdminEmpire)?.id || data.empires[0]?.id || '';
          setSelectedEmpireId(fallback);
        }
      } finally {
        setLoadingOverview(false);
      }
    },
    [isVerifiedAdminGmail, selectedEmpireId]
  );

  useEffect(() => {
    if (!isVerifiedAdminGmail) return;
    void fetchOverview(selectedRoomId);
    const timer = setInterval(() => {
      void fetchOverview(selectedRoomId);
    }, 5000);
    return () => clearInterval(timer);
  }, [isVerifiedAdminGmail, selectedRoomId, fetchOverview]);

  const loadFirestoreProfiles = useCallback(async () => {
    if (!isVerifiedAdminGmail) {
      setFirestoreError(null);
      setFirestoreProfiles([]);
      return;
    }
    setFirestoreLoading(true);
    setFirestoreError(null);
    try {
      const profiles = await listAllSavedProfilesAsAdmin();
      setFirestoreProfiles(profiles);
    } catch (err) {
      setFirestoreError(
        err instanceof Error
          ? err.message
          : `Sign in with verified admin Gmail (${ADMIN_EMAIL}) to inspect Firestore accounts.`
      );
    } finally {
      setFirestoreLoading(false);
    }
  }, [isVerifiedAdminGmail]);

  const loadAiRequests = useCallback(async () => {
    if (!isVerifiedAdminGmail) {
      setAiRequests([]);
      setAiRequestsError(null);
      return;
    }
    setAiRequestsLoading(true);
    setAiRequestsError(null);
    try {
      const rows = await listAllAiAccessRequestsAsAdmin();
      setAiRequests(rows);
    } catch (err) {
      setAiRequestsError(
        err instanceof Error ? err.message : 'Unable to load AI unlock requests from Firestore.'
      );
    } finally {
      setAiRequestsLoading(false);
    }
  }, [isVerifiedAdminGmail]);

  const runDiagnostics = useCallback(async () => {
    setDiagLoading(true);
    try {
      const report = await runDatabaseHealthDiagnostics();
      setDiagResult(report);
    } finally {
      setDiagLoading(false);
    }
  }, []);

  const loadSecuritySnapshot = useCallback(async () => {
    if (!isVerifiedAdminGmail) return;
    const idToken = await getFreshIdToken();
    if (!idToken) return;
    setSecurityLoading(true);
    try {
      const res = await fetch('/api/admin/security', {
        headers: { Authorization: `Bearer ${idToken}` },
      });
      if (!res.ok) return;
      const data = (await res.json()) as AdminSecuritySnapshot;
      setSecuritySnapshot(data);
    } finally {
      setSecurityLoading(false);
    }
  }, [isVerifiedAdminGmail]);

  const handleSecurityAction = async (
    action: 'quarantine' | 'unquarantine' | 'clear_incidents',
    empireId?: string
  ) => {
    const idToken = await getFreshIdToken();
    if (!idToken) return;
    setMutating(true);
    try {
      const res = await fetch('/api/admin/security/action', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ action, empireId }),
      });
      if (!res.ok) return;
      const data = (await res.json()) as { ok?: boolean; snapshot?: AdminSecuritySnapshot };
      if (data.snapshot) setSecuritySnapshot(data.snapshot);
      setActionMessage(`Security action applied: ${action}`);
    } finally {
      setMutating(false);
    }
  };

  useEffect(() => {
    if (!isVerifiedAdminGmail) return;
    if (subTab === 'firestore') {
      setFirestoreLoading(true);
      setFirestoreError(null);
      void runDiagnostics();
      const unsub = subscribeAllSavedProfilesAsAdmin(
        (profiles) => {
          setFirestoreProfiles(profiles);
          setFirestoreLoading(false);
          setFirestoreError(null);
        },
        (err) => {
          setFirestoreError(err.message);
          setFirestoreLoading(false);
        }
      );
      return () => unsub();
    }
    if (subTab === 'ai_requests') {
      setAiRequestsLoading(true);
      setAiRequestsError(null);
      const unsub = subscribeAllAiAccessRequestsAsAdmin(
        (rows) => {
          setAiRequests(rows);
          setAiRequestsLoading(false);
          setAiRequestsError(null);
        },
        (err) => {
          setAiRequestsError(err.message);
          setAiRequestsLoading(false);
        }
      );
      return () => unsub();
    }
    if (subTab === 'security') {
      void loadSecuritySnapshot();
      const t = setInterval(() => void loadSecuritySnapshot(), 5000);
      return () => clearInterval(t);
    }
  }, [isVerifiedAdminGmail, subTab, runDiagnostics, loadSecuritySnapshot]);

  const applyMutation = async (
    targetEmpireId: string,
    mutation: AdminEmpireMutation,
    label: string
  ) => {
    const idToken = await getFreshIdToken();
    if (!idToken) return;
    setMutating(true);
    setActionMessage(null);
    try {
      const res = await fetch('/api/admin/mutate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          roomId: selectedRoomId,
          empireId: targetEmpireId,
          mutation,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        overview?: AdminOverviewResponse;
      };
      if (!res.ok) {
        setActionMessage(data.error || 'Mutation failed.');
        return;
      }
      if (data.overview) setOverview(data.overview);
      setActionMessage(`Applied: ${label}`);
    } catch {
      setActionMessage('Network error applying mutation.');
    } finally {
      setMutating(false);
    }
  };

  const handleReviewAiRequest = async (
    record: { uid: string; email: string; displayName: string; reason: string },
    status: 'approved' | 'rejected'
  ) => {
    const idToken = await getFreshIdToken();
    if (!idToken) return;
    setMutating(true);
    setAiRequestsError(null);
    setActionMessage(null);
    try {
      let grantToken = '';
      if (status === 'approved') {
        const res = await fetch('/api/admin/ai-grant', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({
            targetUid: record.uid,
            targetEmail: record.email,
            status: 'approved',
          }),
        });
        const data = (await res.json()) as { grantToken?: string; error?: string };
        if (!res.ok || !data.grantToken) {
          setAiRequestsError(data.error || 'Could not generate signed AI grant token.');
          return;
        }
        grantToken = data.grantToken;
      }

      await updateAiAccessRequestAsAdmin(record, status, grantToken);
      setActionMessage(
        `${status === 'approved' ? 'Approved' : 'Rejected'} AI Tactician for ${record.email}`
      );
      await loadAiRequests();
    } catch (err) {
      setAiRequestsError(
        err instanceof Error ? err.message : 'Failed to update AI unlock request.'
      );
    } finally {
      setMutating(false);
    }
  };

  const handleManualAiGrant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualUid.trim() || !manualEmail.trim()) return;
    await handleReviewAiRequest(
      {
        uid: manualUid.trim(),
        email: manualEmail.trim(),
        displayName: manualName.trim() || manualEmail.trim().split('@')[0] || 'Sovereign',
        reason: 'Approved directly via Admin email/UID grant',
      },
      'approved'
    );
    setManualUid('');
    setManualEmail('');
    setManualName('');
  };

  const handleGenerateAiBriefing = async () => {
    const idToken = await getFreshIdToken();
    if (!idToken) return;
    setAiLoading(true);
    setActionMessage(null);
    try {
      const res = await fetch('/api/ai/realm-briefing', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ roomId: selectedRoomId }),
      });
      const data = (await res.json()) as { briefing?: string; error?: string };
      if (!res.ok) {
        setAiBriefing(data.error || 'AI Realm Analyst unavailable.');
        return;
      }
      setAiBriefing(data.briefing || 'Telemetry nominal.');
    } catch {
      setAiBriefing('Failed to reach AI Realm Analyst.');
    } finally {
      setAiLoading(false);
    }
  };

  if (!isVerifiedAdminGmail) {
    return (
      <div className="flex-1 overflow-y-auto bg-[#0B0D12] p-4 sm:p-8 flex items-center justify-center">
        <div className="w-full max-w-md bg-[#151A24] border border-[#DC2626]/40 rounded-xl p-6 shadow-2xl space-y-3 text-center">
          <div className="mx-auto w-10 h-10 rounded-lg bg-[#DC2626]/15 border border-[#DC2626]/40 text-[#FCA5A5] flex items-center justify-center">
            <Lock className="w-5 h-5" />
          </div>
          <h1 className="font-display text-lg font-bold text-[#ECE6D8]">
            Restricted Sovereign Command
          </h1>
          <p className="text-xs text-[#989EA9] leading-relaxed">
            Imperial Admin Command is locked exclusively to the verified administrator account ({ADMIN_EMAIL}).
          </p>
        </div>
      </div>
    );
  }

  const selectedEmpire =
    overview?.empires.find((e) => e.id === selectedEmpireId) || overview?.empires[0] || null;
  const adminCitadel = overview?.empires.find((e) => e.isAdminEmpire) || null;
  const humanCount = overview?.empires.filter((e) => !e.isAI && !e.isAdminEmpire).length ?? 0;
  const aiCount = overview?.empires.filter((e) => e.isAI).length ?? 0;
  const pendingAiCount = aiRequests.filter((r) => r.status === 'pending').length;

  return (
    <div className="flex-1 overflow-y-auto bg-[#0B0D12] p-3 sm:p-4 md:p-6 space-y-5">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/10">
        <div>
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-[#D4AF37]" />
            <h1 className="font-display text-lg sm:text-xl md:text-2xl font-bold text-[#ECE6D8]">
              Imperial Admin Command Center
            </h1>
          </div>
          <p className="text-xs text-[#989EA9] mt-0.5">
            Authenticated as {authUser?.email} — manage live realms, Firestore accounts, and AI unlock approvals.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {overview && overview.rooms.length > 0 && (
            <select
              value={selectedRoomId}
              onChange={(e) => setSelectedRoomId(e.target.value)}
              aria-label="Select Realm Room"
              className="px-3 py-2 rounded-lg bg-[#151A24] border border-white/15 text-xs font-mono-num text-[#ECE6D8] focus:outline-none focus:border-[#D4AF37]"
            >
              {overview.rooms.map((rm) => (
                <option key={rm.roomId} value={rm.roomId}>
                  {rm.roomId} ({rm.humanCount}P + {rm.aiCount}AI)
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            onClick={() => void fetchOverview(selectedRoomId)}
            className="px-3 py-2 rounded-lg bg-[#151A24] hover:bg-[#1C2230] border border-white/15 text-xs text-[#ECE6D8] flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingOverview ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => onClaimAdminCitadel(selectedRoomId)}
            disabled={mutating}
            className="px-3.5 py-2 rounded-lg bg-[#D4AF37] hover:bg-[#F0CF65] text-[#0B0D12] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Crown className="w-3.5 h-3.5" />
            Play Admin Citadel
          </button>
        </div>
      </div>

      {/* KPI Metrics Row */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="p-3.5 rounded-xl bg-[#151A24] border border-white/10">
          <div className="text-[11px] text-[#989EA9] flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-[#38BDF8]" />
            Human Sovereigns
          </div>
          <div className="font-mono-num text-xl font-bold text-[#ECE6D8] mt-1">{humanCount}</div>
        </div>
        <div className="p-3.5 rounded-xl bg-[#151A24] border border-white/10">
          <div className="text-[11px] text-[#989EA9] flex items-center gap-1.5">
            <Bot className="w-3.5 h-3.5 text-[#F59E0B]" />
            AI Warlords
          </div>
          <div className="font-mono-num text-xl font-bold text-[#ECE6D8] mt-1">{aiCount}</div>
        </div>
        <div className="p-3.5 rounded-xl bg-[#151A24] border border-white/10">
          <div className="text-[11px] text-[#989EA9] flex items-center gap-1.5">
            <Swords className="w-3.5 h-3.5 text-[#DC2626]" />
            Live Clashes / Marches
          </div>
          <div className="font-mono-num text-xl font-bold text-[#ECE6D8] mt-1">
            {overview?.activeBattles ?? 0} / {overview?.activeMarches ?? 0}
          </div>
        </div>
        <div className="p-3.5 rounded-xl bg-[#151A24] border border-white/10">
          <div className="text-[11px] text-[#989EA9] flex items-center gap-1.5">
            <Castle className="w-3.5 h-3.5 text-[#D4AF37]" />
            Realm Scale
          </div>
          <div className="font-mono-num text-xl font-bold text-[#D4AF37] mt-1">
            {overview?.mapSize ?? 1000}×{overview?.mapSize ?? 1000}
          </div>
        </div>
        <div className="p-3.5 rounded-xl bg-[#151A24] border border-[#10B981]/30 col-span-2 lg:col-span-1">
          <div className="text-[11px] text-[#989EA9] flex items-center gap-1.5">
            <Cpu className="w-3.5 h-3.5 text-[#10B981]" />
            Admin Auto-Pilot
          </div>
          <div className="flex items-center justify-between gap-2 mt-1">
            <span
              className={`font-mono-num text-sm font-bold ${
                adminCitadel?.autoPilot ? 'text-[#10B981]' : 'text-[#989EA9]'
              }`}
            >
              {adminCitadel?.autoPilot ? 'ACTIVE' : 'PAUSED'}
            </span>
            {adminCitadel && (
              <button
                type="button"
                onClick={() =>
                  void applyMutation(
                    adminCitadel.id,
                    { autoPilot: !adminCitadel.autoPilot },
                    `Auto-Pilot ${!adminCitadel.autoPilot ? 'ON' : 'OFF'}`
                  )
                }
                className="px-2 py-1 rounded bg-[#0B0D12] border border-white/15 text-[11px] text-[#ECE6D8] hover:border-[#D4AF37] cursor-pointer"
              >
                Toggle
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Admin Citadel Automation Status + AI Realm Operations Analyst */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {adminCitadel && (
          <div className="lg:col-span-5 p-4 rounded-xl bg-[#151A24] border border-[#D4AF37]/30 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Crown className="w-4 h-4 text-[#D4AF37]" />
                <h2 className="font-display text-sm font-bold text-[#ECE6D8]">
                  {adminCitadel.name} ({adminCitadel.x}, {adminCitadel.y})
                </h2>
              </div>
              <span className="font-mono-num text-xs text-[#D4AF37]">
                Keep Lv.{adminCitadel.keepLevel} · Power {adminCitadel.powerScore.toLocaleString()}
              </span>
            </div>
            <p className="text-xs text-[#989EA9] bg-[#0B0D12] px-3 py-2 rounded-lg border border-white/10">
              Latest Autonomous Action:{' '}
              <span className="text-[#10B981] font-medium">
                {adminCitadel.lastAutoAction || 'Standby'}
              </span>
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={mutating}
                onClick={() =>
                  void applyMutation(
                    adminCitadel.id,
                    { triggerAutoStep: true },
                    'Triggered immediate Auto-Pilot cycle'
                  )
                }
                className="px-3 py-1.5 rounded-lg bg-[#10B981] hover:bg-[#059669] text-[#0B0D12] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                Run Auto-Pilot Step Now
              </button>
              <button
                type="button"
                onClick={() => setSelectedEmpireId(adminCitadel.id)}
                className="px-3 py-1.5 rounded-lg bg-[#0B0D12] border border-[#D4AF37]/35 text-xs text-[#D4AF37] hover:bg-[#1C2230] cursor-pointer"
              >
                Inspect in Workbench
              </button>
            </div>
          </div>
        )}

        <div className="lg:col-span-7 p-4 rounded-xl bg-[#151A24] border border-[#38BDF8]/30 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Brain className="w-4 h-4 text-[#38BDF8]" />
              <h2 className="font-display text-sm font-bold text-[#ECE6D8]">
                AI Realm Operations Analyst
              </h2>
            </div>
            <button
              type="button"
              disabled={aiLoading}
              onClick={() => void handleGenerateAiBriefing()}
              className="px-3.5 py-1.5 rounded-lg bg-[#38BDF8] hover:bg-[#7DD3FC] disabled:opacity-50 text-[#0B0D12] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              {aiLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
              Analyze Live Realm
            </button>
          </div>
          <div className="p-3 rounded-lg bg-[#0B0D12] border border-white/10 text-xs text-[#ECE6D8] leading-relaxed whitespace-pre-line min-h-[68px]">
            {aiBriefing ||
              'Click "Analyze Live Realm" to generate an AI operations summary of human players, AI Warlord balance, and Admin Citadel progression.'}
          </div>
        </div>
      </div>

      {/* Main Two-Column Monitor + Manipulation Workbench */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Left: Live Empires, Firestore Accounts & AI Unlock Requests */}
        <div className="xl:col-span-7 bg-[#151A24] border border-white/10 rounded-xl overflow-hidden flex flex-col">
          <div className="px-4 py-3 bg-[#10131B] border-b border-white/10 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setSubTab('live')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  subTab === 'live'
                    ? 'bg-[#D4AF37] text-[#0B0D12]'
                    : 'bg-[#151A24] text-[#989EA9] hover:text-[#ECE6D8]'
                }`}
              >
                Live Empires ({overview?.empires.length ?? 0})
              </button>
              <button
                type="button"
                onClick={() => setSubTab('firestore')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                  subTab === 'firestore'
                    ? 'bg-[#D4AF37] text-[#0B0D12]'
                    : 'bg-[#151A24] text-[#989EA9] hover:text-[#ECE6D8]'
                }`}
              >
                <Database className="w-3.5 h-3.5" />
                Firestore Accounts
              </button>
              <button
                type="button"
                onClick={() => setSubTab('ai_requests')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                  subTab === 'ai_requests'
                    ? 'bg-[#38BDF8] text-[#0B0D12]'
                    : 'bg-[#151A24] text-[#989EA9] hover:text-[#ECE6D8]'
                }`}
              >
                <Brain className="w-3.5 h-3.5" />
                AI Unlock Requests {pendingAiCount > 0 ? `(${pendingAiCount})` : ''}
              </button>
              <button
                type="button"
                onClick={() => setSubTab('security')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                  subTab === 'security'
                    ? 'bg-[#10B981] text-[#0B0D12]'
                    : 'bg-[#151A24] text-[#989EA9] hover:text-[#ECE6D8]'
                }`}
              >
                <Lock className="w-3.5 h-3.5" />
                Security &amp; Anti-Cheat
              </button>
            </div>
          </div>

          {subTab === 'live' && (
            <div className="divide-y divide-white/10 max-h-[540px] overflow-y-auto">
              {(overview?.empires || []).map((emp) => {
                const selected = selectedEmpire?.id === emp.id;
                const army = totalTroops(emp.troops);
                return (
                  <button
                    key={emp.id}
                    type="button"
                    onClick={() => setSelectedEmpireId(emp.id)}
                    className={`w-full px-4 py-3 text-left flex flex-wrap items-center justify-between gap-3 transition-colors cursor-pointer ${
                      selected ? 'bg-[#1C2230]' : 'hover:bg-[#10131B]/60'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="w-3 h-3 rounded-sm shrink-0 border border-white/20"
                        style={{ backgroundColor: emp.bannerColor }}
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[#ECE6D8] flex items-center gap-1.5 flex-wrap">
                          <span className="truncate">{emp.name}</span>
                          {emp.isAdminEmpire && (
                            <span className="text-[10px] font-bold text-[#F0CF65]">[ADMIN]</span>
                          )}
                          {emp.isAI && (
                            <span className="text-[10px] text-[#989EA9]">[AI BOT]</span>
                          )}
                          {emp.allianceTag && (
                            <span className="text-[10px] text-[#10B981]">[{emp.allianceTag}]</span>
                          )}
                        </div>
                        <div className="text-[11px] font-mono-num text-[#989EA9]">
                          ({emp.x}, {emp.y}) · Keep Lv.{emp.keepLevel} · Wyrm T{emp.dragonLevel} ·{' '}
                          {emp.unlockedHeroes}/{Object.keys(HERO_CONFIGS).length} Heroes
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-4 text-[11px] font-mono-num shrink-0">
                      <div className="text-right">
                        <div className="text-[#D4AF37] font-semibold">
                          {emp.powerScore.toLocaleString()} Pwr
                        </div>
                        <div className="text-[#989EA9]">{army.toLocaleString()} Troops</div>
                      </div>
                      <div className="text-right hidden sm:block">
                        <div className="text-[#ECE6D8]">
                          {Math.floor(emp.resources.gold).toLocaleString()} Gold
                        </div>
                        <div className="text-[#989EA9]">{emp.kills} Kills</div>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {subTab === 'firestore' && (
            <div className="p-4 space-y-3 max-h-[540px] overflow-y-auto">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-[#10B981] font-medium">
                  Live Firestore Stream · Verified Admin ({authUser?.email})
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void runDiagnostics()}
                    className="px-2.5 py-1 rounded bg-[#0B0D12] border border-[#38BDF8]/40 text-[11px] text-[#38BDF8] hover:border-[#38BDF8] flex items-center gap-1 cursor-pointer"
                  >
                    <Database className="w-3 h-3" />
                    Test Connections
                  </button>
                  <button
                    type="button"
                    onClick={() => void loadFirestoreProfiles()}
                    className="px-2.5 py-1 rounded bg-[#0B0D12] border border-white/15 text-[11px] text-[#ECE6D8] hover:border-[#D4AF37] flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw className={`w-3 h-3 ${firestoreLoading ? 'animate-spin' : ''}`} />
                    Reload
                  </button>
                </div>
              </div>

              {diagResult && (
                <div className="p-3 rounded-lg bg-[#0B0D12] border border-[#D4AF37]/25 space-y-2">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-[#ECE6D8]">
                      Central Database Health ({diagResult.projectId})
                    </span>
                    {diagLoading && <Loader2 className="w-3 h-3 animate-spin text-[#D4AF37]" />}
                  </div>
                  <div className="space-y-1.5">
                    {diagResult.checks.map((c) => (
                      <div key={c.name} className="flex items-start gap-2 text-[11px]">
                        <span
                          className={`mt-0.5 font-semibold shrink-0 ${
                            c.status === 'ok'
                              ? 'text-[#10B981]'
                              : c.status === 'warn'
                                ? 'text-[#F59E0B]'
                                : 'text-[#FCA5A5]'
                          }`}
                        >
                          [{c.status.toUpperCase()}]
                        </span>
                        <div className="min-w-0">
                          <span className="font-semibold text-[#ECE6D8]">{c.name}: </span>
                          <span className="text-[#989EA9] break-words">{c.detail}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              {firestoreLoading && (
                <p className="text-xs text-[#989EA9] flex items-center gap-2">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Querying Firestore playerProfiles...
                </p>
              )}
              {firestoreError && (
                <div className="p-3 rounded-lg bg-[#DC2626]/15 border border-[#DC2626]/40 text-xs text-[#FCA5A5]">
                  {firestoreError}
                </div>
              )}
              {!firestoreLoading && !firestoreError && firestoreProfiles.length === 0 && (
                <p className="text-xs text-[#989EA9]">
                  No cloud-saved player profiles recorded yet. Players who sign up with Gmail appear here once they enter a realm.
                </p>
              )}
              {firestoreProfiles.map((p) => (
                <div
                  key={p.uid}
                  className="p-3 rounded-lg bg-[#0B0D12] border border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-[#ECE6D8] truncate">{p.displayName}</div>
                    <div className="text-[11px] font-mono-num text-[#989EA9]">
                      Room {p.roomId} · Keep Lv.{p.keepLevel} · Wyrm T{p.dragonLevel} ·{' '}
                      {p.unlockedHeroes.length}/{Object.keys(HERO_CONFIGS).length} Heroes
                    </div>
                    <div className="text-[10px] font-mono-num text-[#989EA9]/80 truncate">
                      UID: {p.uid}
                    </div>
                  </div>
                  <div className="text-right font-mono-num">
                    <div className="text-[#D4AF37] font-semibold">
                      {p.powerScore.toLocaleString()} Power
                    </div>
                    <div className="text-[11px] text-[#989EA9]">
                      {Math.floor(p.resources.gold).toLocaleString()} Gold ·{' '}
                      {totalTroops(p.troops).toLocaleString()} Troops
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {subTab === 'ai_requests' && (
            <div className="p-4 space-y-4 max-h-[540px] overflow-y-auto">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#ECE6D8]">
                  Player AI Tactician Requests
                </span>
                <button
                  type="button"
                  onClick={() => void loadAiRequests()}
                  className="px-2.5 py-1 rounded bg-[#0B0D12] border border-white/15 text-[11px] text-[#ECE6D8] hover:border-[#38BDF8] flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw className={`w-3 h-3 ${aiRequestsLoading ? 'animate-spin' : ''}`} />
                  Reload
                </button>
              </div>

              {aiRequestsError && (
                <div className="p-3 rounded-lg bg-[#DC2626]/15 border border-[#DC2626]/40 text-xs text-[#FCA5A5]">
                  {aiRequestsError}
                </div>
              )}

              {aiRequestsLoading && (
                <p className="text-xs text-[#989EA9] flex items-center gap-2">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Loading AI unlock requests...
                </p>
              )}

              {!aiRequestsLoading && aiRequests.length === 0 && (
                <p className="text-xs text-[#989EA9]">
                  No AI unlock requests submitted yet. Players can request access inside the AI Tactician modal or email {ADMIN_EMAIL}.
                </p>
              )}

              <div className="space-y-2.5">
                {aiRequests.map((req) => (
                  <div
                    key={req.uid}
                    className="p-3 rounded-lg bg-[#0B0D12] border border-white/10 space-y-2 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-semibold text-[#ECE6D8] truncate">
                          {req.displayName}{' '}
                          <span className="text-[#989EA9] font-normal">({req.email})</span>
                        </div>
                        <div className="text-[10px] font-mono-num text-[#989EA9]">
                          UID: {req.uid}
                        </div>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                          req.status === 'approved'
                            ? 'bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/35'
                            : req.status === 'rejected'
                              ? 'bg-[#DC2626]/15 text-[#FCA5A5] border border-[#DC2626]/35'
                              : 'bg-[#F59E0B]/15 text-[#FCD34D] border border-[#F59E0B]/35'
                        }`}
                      >
                        {req.status}
                      </span>
                    </div>
                    {req.reason && (
                      <p className="text-[11px] text-[#989EA9] italic">&ldquo;{req.reason}&rdquo;</p>
                    )}
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        disabled={mutating || req.status === 'approved'}
                        onClick={() => void handleReviewAiRequest(req, 'approved')}
                        className="px-3 py-1.5 rounded bg-[#10B981] hover:bg-[#059669] disabled:opacity-40 text-[#0B0D12] text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Approve &amp; Issue Token
                      </button>
                      <button
                        type="button"
                        disabled={mutating || req.status === 'rejected'}
                        onClick={() => void handleReviewAiRequest(req, 'rejected')}
                        className="px-3 py-1.5 rounded bg-[#DC2626]/20 hover:bg-[#DC2626]/35 disabled:opacity-40 border border-[#DC2626]/40 text-[#FCA5A5] text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        Reject / Revoke
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Direct Email / UID Grant Form */}
              <form
                onSubmit={(e) => void handleManualAiGrant(e)}
                className="p-3 rounded-xl bg-[#0B0D12] border border-[#38BDF8]/30 space-y-2.5"
              >
                <div className="text-xs font-semibold text-[#38BDF8]">
                  Direct Unlock by User UID &amp; Gmail (From Email Requests)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                  <input
                    type="text"
                    required
                    value={manualUid}
                    onChange={(e) => setManualUid(e.target.value)}
                    placeholder="User UID"
                    className="px-2.5 py-2 rounded bg-[#151A24] border border-white/10 font-mono-num text-[#ECE6D8]"
                  />
                  <input
                    type="email"
                    required
                    value={manualEmail}
                    onChange={(e) => setManualEmail(e.target.value)}
                    placeholder="Player Gmail"
                    className="px-2.5 py-2 rounded bg-[#151A24] border border-white/10 text-[#ECE6D8]"
                  />
                  <input
                    type="text"
                    value={manualName}
                    onChange={(e) => setManualName(e.target.value)}
                    placeholder="Sovereign Name (optional)"
                    className="px-2.5 py-2 rounded bg-[#151A24] border border-white/10 text-[#ECE6D8]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={mutating}
                  className="px-3.5 py-1.5 rounded-lg bg-[#38BDF8] hover:bg-[#7DD3FC] text-[#0B0D12] text-xs font-semibold cursor-pointer"
                >
                  Grant AI Access Directly
                </button>
              </form>
            </div>
          )}

          {subTab === 'security' && (
            <div className="p-4 space-y-4 max-h-[540px] overflow-y-auto">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#10B981] flex items-center gap-1.5">
                  <ShieldAlert className="w-4 h-4" />
                  End-to-End Encryption &amp; Authoritative Anti-Cheat Telemetry
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={mutating}
                    onClick={() => void handleSecurityAction('clear_incidents')}
                    className="px-2.5 py-1 rounded bg-[#0B0D12] border border-white/15 text-[11px] text-[#ECE6D8] hover:border-[#DC2626] cursor-pointer"
                  >
                    Clear Log
                  </button>
                  <button
                    type="button"
                    onClick={() => void loadSecuritySnapshot()}
                    className="px-2.5 py-1 rounded bg-[#0B0D12] border border-white/15 text-[11px] text-[#ECE6D8] hover:border-[#10B981] flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw className={`w-3 h-3 ${securityLoading ? 'animate-spin' : ''}`} />
                    Refresh
                  </button>
                </div>
              </div>

              {securitySnapshot ? (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                    <div className="p-3 rounded-lg bg-[#0B0D12] border border-white/10">
                      <div className="text-[#989EA9] text-[11px]">E2EE Active Tunnels</div>
                      <div className="font-mono-num text-base font-bold text-[#10B981] mt-0.5">
                        {securitySnapshot.e2eeActiveConnections} / {securitySnapshot.totalActiveConnections}
                      </div>
                    </div>
                    <div className="p-3 rounded-lg bg-[#0B0D12] border border-white/10">
                      <div className="text-[#989EA9] text-[11px]">HMAC Profile Seal Key</div>
                      <div className="font-mono-num text-xs font-semibold text-[#D4AF37] mt-1">
                        {securitySnapshot.signingKeyMode === 'persistent_env'
                          ? 'Persistent Env Key'
                          : 'Ephemeral Dev Key'}
                      </div>
                    </div>
                    <div className="p-3 rounded-lg bg-[#0B0D12] border border-white/10">
                      <div className="text-[#989EA9] text-[11px]">Quarantined Empires</div>
                      <div className="font-mono-num text-base font-bold text-[#FCA5A5] mt-0.5">
                        {securitySnapshot.quarantinedEmpires.length}
                      </div>
                    </div>
                  </div>

                  {/* Quarantined Empires */}
                  {securitySnapshot.quarantinedEmpires.length > 0 && (
                    <div className="space-y-2">
                      <h3 className="text-xs font-semibold text-[#FCA5A5]">Quarantined Accounts</h3>
                      {securitySnapshot.quarantinedEmpires.map((q) => (
                        <div
                          key={q.empireId}
                          className="p-3 rounded-lg bg-[#DC2626]/10 border border-[#DC2626]/40 flex flex-wrap items-center justify-between gap-2 text-xs"
                        >
                          <div>
                            <div className="font-mono-num font-semibold text-[#ECE6D8]">{q.empireId}</div>
                            <div className="text-[11px] text-[#989EA9]">
                              {q.strikes} strikes · {q.reason}
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={mutating}
                            onClick={() => void handleSecurityAction('unquarantine', q.empireId)}
                            className="px-3 py-1 rounded bg-[#10B981] text-[#0B0D12] text-[11px] font-semibold cursor-pointer"
                          >
                            Unquarantine
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Strike Ledger */}
                  {securitySnapshot.strikeLedger.length > 0 && (
                    <div className="space-y-2">
                      <h3 className="text-xs font-semibold text-[#F59E0B]">Active Strike Ledger</h3>
                      <div className="space-y-1.5">
                        {securitySnapshot.strikeLedger.map((s) => (
                          <div
                            key={s.key}
                            className="p-2.5 rounded-lg bg-[#0B0D12] border border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs"
                          >
                            <div>
                              <span className="font-mono-num font-semibold text-[#ECE6D8]">{s.key}</span>
                              <span className="text-[#F59E0B] ml-2 font-mono-num">({s.strikes} strikes)</span>
                              <div className="text-[11px] text-[#989EA9]">{s.lastReason}</div>
                            </div>
                            <button
                              type="button"
                              disabled={mutating}
                              onClick={() => void handleSecurityAction('quarantine', s.key)}
                              className="px-2.5 py-1 rounded bg-[#DC2626]/20 border border-[#DC2626]/40 text-[#FCA5A5] text-[11px] font-semibold cursor-pointer"
                            >
                              Quarantine
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Anti-Cheat Incident Feed */}
                  <div className="space-y-2">
                    <h3 className="text-xs font-semibold text-[#ECE6D8]">
                      Recent Security &amp; Anti-Cheat Incidents ({securitySnapshot.incidents.length})
                    </h3>
                    {securitySnapshot.incidents.length === 0 ? (
                      <p className="text-xs text-[#989EA9]">
                        Zero tampering, replay, rate-burst, or origin violations detected.
                      </p>
                    ) : (
                      <div className="space-y-1.5">
                        {securitySnapshot.incidents.slice(0, 25).map((inc) => (
                          <div
                            key={inc.id}
                            className="p-2.5 rounded-lg bg-[#0B0D12] border border-white/10 text-[11px] space-y-0.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className={`font-bold ${
                                  inc.severity === 'critical'
                                    ? 'text-[#FCA5A5]'
                                    : inc.severity === 'high'
                                      ? 'text-[#F59E0B]'
                                      : 'text-[#38BDF8]'
                                }`}
                              >
                                [{inc.category}] {inc.empireId}
                              </span>
                              <span className="font-mono-num text-[#989EA9]">
                                {new Date(inc.timestamp).toLocaleTimeString()}
                              </span>
                            </div>
                            <div className="text-[#ECE6D8]">{inc.detail}</div>
                            <div className="text-[#989EA9]">Action: {inc.actionTaken}</div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <p className="text-xs text-[#989EA9]">Loading security telemetry...</p>
              )}
            </div>
          )}
        </div>

        {/* Right: Empire Manipulation Workbench */}
        <div className="xl:col-span-5 bg-[#151A24] border border-[#D4AF37]/30 rounded-xl p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Wrench className="w-4 h-4 text-[#D4AF37]" />
              <h2 className="font-display text-sm font-bold text-[#ECE6D8]">
                Manipulation Workbench
              </h2>
            </div>
            {selectedEmpire && (
              <span className="text-xs font-semibold text-[#D4AF37] truncate max-w-[180px]">
                {selectedEmpire.name}
              </span>
            )}
          </div>

          {actionMessage && (
            <div className="px-3 py-2 rounded-lg bg-[#10B981]/15 border border-[#10B981]/40 text-xs text-[#10B981]">
              {actionMessage}
            </div>
          )}

          {selectedEmpire ? (
            <div className="space-y-4 text-xs">
              {/* Live Stockpile Snapshot */}
              <div className="grid grid-cols-5 gap-2 p-3 rounded-lg bg-[#0B0D12] border border-white/10 font-mono-num text-center">
                <div>
                  <div className="text-[10px] text-[#989EA9]">Food</div>
                  <div className="font-semibold text-[#ECE6D8]">
                    {Math.floor(selectedEmpire.resources.food).toLocaleString()}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-[#989EA9]">Timber</div>
                  <div className="font-semibold text-[#ECE6D8]">
                    {Math.floor(selectedEmpire.resources.timber).toLocaleString()}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-[#989EA9]">Iron</div>
                  <div className="font-semibold text-[#ECE6D8]">
                    {Math.floor(selectedEmpire.resources.iron).toLocaleString()}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-[#989EA9]">Gold</div>
                  <div className="font-semibold text-[#D4AF37]">
                    {Math.floor(selectedEmpire.resources.gold).toLocaleString()}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-[#67E8F9]">Diamonds</div>
                  <div className="font-semibold text-[#67E8F9]">
                    {Math.floor(selectedEmpire.diamonds ?? 0).toLocaleString()}
                  </div>
                </div>
              </div>

              {/* One-Click Boosts */}
              <div className="space-y-2">
                <span className="block text-[11px] font-medium text-[#989EA9]">
                  Quick Grants
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={mutating}
                    onClick={() =>
                      void applyMutation(
                        selectedEmpire.id,
                        { addResources: { gold: 10000 } },
                        '+10,000 Gold'
                      )
                    }
                    className="py-2 px-3 rounded-lg bg-[#0B0D12] hover:bg-[#1C2230] border border-[#D4AF37]/35 text-[#D4AF37] font-semibold cursor-pointer"
                  >
                    +10,000 Gold
                  </button>
                  <button
                    type="button"
                    disabled={mutating}
                    onClick={() =>
                      void applyMutation(
                        selectedEmpire.id,
                        { addDiamonds: 1000 },
                        '+1,000 Diamonds'
                      )
                    }
                    className="py-2 px-3 rounded-lg bg-[#0B0D12] hover:bg-[#1C2230] border border-[#06B6D4]/40 text-[#67E8F9] font-semibold cursor-pointer"
                  >
                    +1,000 Diamonds
                  </button>
                  <button
                    type="button"
                    disabled={mutating}
                    onClick={() =>
                      void applyMutation(
                        selectedEmpire.id,
                        { addResources: { food: 10000, timber: 10000, iron: 10000, gold: 10000 } },
                        '+10,000 All Resources'
                      )
                    }
                    className="py-2 px-3 rounded-lg bg-[#0B0D12] hover:bg-[#1C2230] border border-white/15 text-[#ECE6D8] font-semibold cursor-pointer"
                  >
                    +10k All Resources
                  </button>
                  <button
                    type="button"
                    disabled={mutating}
                    onClick={() =>
                      void applyMutation(
                        selectedEmpire.id,
                        { addTroops: { infantry: 500, cavalry: 500, archers: 500, siege: 150 } },
                        '+1,650 Mixed Troops'
                      )
                    }
                    className="py-2 px-3 rounded-lg bg-[#0B0D12] hover:bg-[#1C2230] border border-white/15 text-[#ECE6D8] font-semibold cursor-pointer"
                  >
                    +500 Troops Each
                  </button>
                  <button
                    type="button"
                    disabled={mutating}
                    onClick={() =>
                      void applyMutation(
                        selectedEmpire.id,
                        { addScrolls: 10, addCrystals: 50, addMedals: 50, addRelicShards: 10 },
                        '+10 Scrolls, +50 Crystals, +50 Medals, +10 Shards'
                      )
                    }
                    className="py-2 px-3 rounded-lg bg-[#0B0D12] hover:bg-[#1C2230] border border-[#38BDF8]/35 text-[#38BDF8] font-semibold cursor-pointer"
                  >
                    +Scrolls &amp; Shards
                  </button>
                  <button
                    type="button"
                    disabled={mutating}
                    onClick={() =>
                      void applyMutation(
                        selectedEmpire.id,
                        { grantShieldHours: 24 },
                        '+24h Peace Shield'
                      )
                    }
                    className="py-2 px-3 rounded-lg bg-[#0B0D12] hover:bg-[#1C2230] border border-[#10B981]/35 text-[#10B981] font-semibold cursor-pointer"
                  >
                    +24h Peace Shield
                  </button>
                </div>
              </div>

              {/* Manual Resource Injector */}
              <div className="p-3 rounded-lg bg-[#0B0D12] border border-white/10 space-y-2.5">
                <span className="block text-[11px] font-medium text-[#989EA9]">
                  Custom Resource Injection (Add or Set Exact)
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <label className="space-y-1">
                    <span className="text-[10px] text-[#989EA9]">Food</span>
                    <input
                      type="number"
                      value={customFood}
                      onChange={(e) => setCustomFood(e.target.value)}
                      className="w-full px-2 py-1.5 rounded bg-[#151A24] border border-white/10 font-mono-num text-[#ECE6D8]"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[10px] text-[#989EA9]">Timber</span>
                    <input
                      type="number"
                      value={customTimber}
                      onChange={(e) => setCustomTimber(e.target.value)}
                      className="w-full px-2 py-1.5 rounded bg-[#151A24] border border-white/10 font-mono-num text-[#ECE6D8]"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[10px] text-[#989EA9]">Iron</span>
                    <input
                      type="number"
                      value={customIron}
                      onChange={(e) => setCustomIron(e.target.value)}
                      className="w-full px-2 py-1.5 rounded bg-[#151A24] border border-white/10 font-mono-num text-[#ECE6D8]"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[10px] text-[#D4AF37]">Gold</span>
                    <input
                      type="number"
                      value={customGold}
                      onChange={(e) => setCustomGold(e.target.value)}
                      className="w-full px-2 py-1.5 rounded bg-[#151A24] border border-[#D4AF37]/30 font-mono-num text-[#D4AF37]"
                    />
                  </label>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={mutating}
                    onClick={() =>
                      void applyMutation(
                        selectedEmpire.id,
                        {
                          addResources: {
                            food: Number(customFood) || 0,
                            timber: Number(customTimber) || 0,
                            iron: Number(customIron) || 0,
                            gold: Number(customGold) || 0,
                          },
                        },
                        'Added custom resources'
                      )
                    }
                    className="py-1.5 px-3 rounded bg-[#D4AF37] hover:bg-[#F0CF65] text-[#0B0D12] font-semibold cursor-pointer"
                  >
                    Add Amounts
                  </button>
                  <button
                    type="button"
                    disabled={mutating}
                    onClick={() =>
                      void applyMutation(
                        selectedEmpire.id,
                        {
                          setResources: {
                            food: Number(customFood) || 0,
                            timber: Number(customTimber) || 0,
                            iron: Number(customIron) || 0,
                            gold: Number(customGold) || 0,
                          },
                        },
                        'Set exact resources'
                      )
                    }
                    className="py-1.5 px-3 rounded bg-[#151A24] hover:bg-[#1C2230] border border-white/15 text-[#ECE6D8] font-semibold cursor-pointer"
                  >
                    Set Exact Values
                  </button>
                </div>
              </div>

              {/* Keep, Dragon, Troops & Heroes */}
              <div className="grid grid-cols-3 gap-2">
                <div className="p-2.5 rounded-lg bg-[#0B0D12] border border-white/10 space-y-1.5">
                  <span className="text-[10px] text-[#989EA9]">Keep Lv (1-25)</span>
                  <input
                    type="number"
                    min={1}
                    max={25}
                    value={customKeepLevel}
                    onChange={(e) => setCustomKeepLevel(e.target.value)}
                    className="w-full px-2 py-1 rounded bg-[#151A24] border border-white/10 font-mono-num text-[#ECE6D8]"
                  />
                  <button
                    type="button"
                    disabled={mutating}
                    onClick={() =>
                      void applyMutation(
                        selectedEmpire.id,
                        { keepLevel: Number(customKeepLevel) || 1 },
                        `Keep Lv.${customKeepLevel}`
                      )
                    }
                    className="w-full py-1 rounded bg-[#D4AF37]/20 text-[#D4AF37] font-semibold cursor-pointer"
                  >
                    Set Keep
                  </button>
                </div>

                <div className="p-2.5 rounded-lg bg-[#0B0D12] border border-white/10 space-y-1.5">
                  <span className="text-[10px] text-[#989EA9]">Wyrm Tier (1-15)</span>
                  <input
                    type="number"
                    min={1}
                    max={15}
                    value={customDragonLevel}
                    onChange={(e) => setCustomDragonLevel(e.target.value)}
                    className="w-full px-2 py-1 rounded bg-[#151A24] border border-white/10 font-mono-num text-[#ECE6D8]"
                  />
                  <button
                    type="button"
                    disabled={mutating}
                    onClick={() =>
                      void applyMutation(
                        selectedEmpire.id,
                        { dragonLevel: Number(customDragonLevel) || 1 },
                        `Dragon Tier ${customDragonLevel}`
                      )
                    }
                    className="w-full py-1 rounded bg-[#F59E0B]/20 text-[#F59E0B] font-semibold cursor-pointer"
                  >
                    Set Wyrm
                  </button>
                </div>

                <div className="p-2.5 rounded-lg bg-[#0B0D12] border border-white/10 space-y-1.5">
                  <span className="text-[10px] text-[#989EA9]">+Troops Each</span>
                  <input
                    type="number"
                    min={1}
                    value={customTroops}
                    onChange={(e) => setCustomTroops(e.target.value)}
                    className="w-full px-2 py-1 rounded bg-[#151A24] border border-white/10 font-mono-num text-[#ECE6D8]"
                  />
                  <button
                    type="button"
                    disabled={mutating}
                    onClick={() => {
                      const n = Math.max(0, Number(customTroops) || 0);
                      void applyMutation(
                        selectedEmpire.id,
                        { addTroops: { infantry: n, cavalry: n, archers: n, siege: Math.ceil(n / 4) } },
                        `+${n} Troops`
                      );
                    }}
                    className="w-full py-1 rounded bg-[#10B981]/20 text-[#10B981] font-semibold cursor-pointer"
                  >
                    Add Army
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={mutating}
                  onClick={() =>
                    void applyMutation(
                      selectedEmpire.id,
                      { unlockAllHeroes: true },
                      `Unlocked all ${Object.keys(HERO_CONFIGS).length} Heroes`
                    )
                  }
                  className="py-2 px-3 rounded-lg bg-[#0B0D12] hover:bg-[#1C2230] border border-white/15 text-[#ECE6D8] font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[#D4AF37]" />
                  Unlock All {Object.keys(HERO_CONFIGS).length} Heroes
                </button>
                <button
                  type="button"
                  disabled={mutating}
                  onClick={() =>
                    void applyMutation(selectedEmpire.id, { repairWalls: true }, 'Repaired Walls 100%')
                  }
                  className="py-2 px-3 rounded-lg bg-[#0B0D12] hover:bg-[#1C2230] border border-white/15 text-[#ECE6D8] font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Shield className="w-3.5 h-3.5 text-[#10B981]" />
                  Repair Walls 100%
                </button>
                <button
                  type="button"
                  disabled={mutating}
                  onClick={() =>
                    void applyMutation(selectedEmpire.id, { dragonAspect: 'fire' }, 'Fire Aspect')
                  }
                  className="py-2 px-3 rounded-lg bg-[#0B0D12] hover:bg-[#1C2230] border border-[#F59E0B]/35 text-[#F59E0B] font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Flame className="w-3.5 h-3.5" />
                  Fire Wyrm Aspect
                </button>
                <button
                  type="button"
                  disabled={mutating}
                  onClick={() =>
                    void applyMutation(selectedEmpire.id, { dragonAspect: 'ice' }, 'Ice Aspect')
                  }
                  className="py-2 px-3 rounded-lg bg-[#0B0D12] hover:bg-[#1C2230] border border-[#38BDF8]/35 text-[#38BDF8] font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Snowflake className="w-3.5 h-3.5" />
                  Ice Wyrm Aspect
                </button>
              </div>
            </div>
          ) : (
            <p className="text-xs text-[#989EA9]">Select an Empire on the left to inspect or edit.</p>
          )}
        </div>
      </div>
    </div>
  );
}
