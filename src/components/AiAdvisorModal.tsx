import type { User } from 'firebase/auth';
import {
  Brain,
  CheckCircle2,
  Clock,
  Loader2,
  Lock,
  Mail,
  RefreshCw,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import {
  getFreshIdToken,
  getMyAiAccessRequest,
  submitAiAccessRequest,
  subscribeMyAiAccessRequest,
} from '../lib/firebase';
import { ADMIN_EMAIL, type AiAccessRequestRecord } from '../shared/gameTypes';

interface AiAdvisorModalProps {
  authUser: User;
  isAdminUser: boolean;
  roomId: string;
  empireId: string;
  empireName: string;
  onClose: () => void;
}

const QUICK_PROMPTS = [
  'What should I upgrade or train next?',
  'Best troop counter & hero synergy for my army?',
  'How do I prepare to capture a Sanctuary or Throne?',
];

export function AiAdvisorModal({
  authUser,
  isAdminUser,
  roomId,
  empireId,
  empireName,
  onClose,
}: AiAdvisorModalProps) {
  const [checkingAccess, setCheckingAccess] = useState(!isAdminUser);
  const [accessRecord, setAccessRecord] = useState<AiAccessRequestRecord | null>(null);
  const [requestReason, setRequestReason] = useState(
    'Please unlock AI War Tactician for my Citadel strategy planning.'
  );
  const [submittingRequest, setSubmittingRequest] = useState(false);
  const [requestNotice, setRequestNotice] = useState<string | null>(null);

  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [advice, setAdvice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadAccessStatus = useCallback(async () => {
    if (isAdminUser) {
      setCheckingAccess(false);
      return;
    }
    setCheckingAccess(true);
    setError(null);
    try {
      const rec = await getMyAiAccessRequest(authUser.uid);
      setAccessRecord(rec);
    } catch {
      setError('Could not check AI Tactician approval status.');
    } finally {
      setCheckingAccess(false);
    }
  }, [authUser.uid, isAdminUser]);

  useEffect(() => {
    if (isAdminUser) {
      setCheckingAccess(false);
      return;
    }
    setCheckingAccess(true);
    setError(null);
    const unsub = subscribeMyAiAccessRequest(
      authUser.uid,
      (rec) => {
        setAccessRecord(rec);
        setCheckingAccess(false);
      },
      () => {
        setError('Could not verify AI Tactician approval status.');
        setCheckingAccess(false);
      }
    );
    return () => unsub();
  }, [authUser.uid, isAdminUser]);

  const isUnlocked =
    isAdminUser || Boolean(accessRecord?.status === 'approved' && accessRecord.grantToken);

  const handleRequestUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingRequest(true);
    setRequestNotice(null);
    setError(null);
    try {
      await submitAiAccessRequest(authUser, empireName, requestReason);
      await loadAccessStatus();
      setRequestNotice(
        `Request logged! You can also tap "Send Mail to Admin" below to notify ${ADMIN_EMAIL} directly.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit unlock request.');
    } finally {
      setSubmittingRequest(false);
    }
  };

  const askTactician = async (promptText: string) => {
    setLoading(true);
    setError(null);
    try {
      const idToken = await getFreshIdToken();
      if (!idToken) {
        setError('Please sign in with Google/Gmail to consult the AI War Tactician.');
        return;
      }
      const res = await fetch('/api/ai/strategist', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          roomId,
          empireId,
          question: promptText.trim(),
          grantToken: accessRecord?.grantToken || '',
        }),
      });
      const data = (await res.json()) as { advice?: string; error?: string };
      if (!res.ok) {
        setError(data.error || 'AI War Tactician is currently unavailable.');
        return;
      }
      setAdvice(data.advice || 'No tactical counsel returned.');
    } catch {
      setError('Unable to reach the War Council server.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmitQuery = (e: React.FormEvent) => {
    e.preventDefault();
    void askTactician(question);
  };

  const mailSubject = encodeURIComponent(
    `Crown & Wyrm — AI Tactician Unlock Request (${empireName})`
  );
  const mailBody = encodeURIComponent(
    `Hello Admin,\n\nPlease unlock the AI War Tactician feature for my Crown & Wyrm account:\n\n` +
      `• Sovereign Name: ${empireName}\n` +
      `• Gmail Account: ${authUser.email || 'Unknown'}\n` +
      `• User UID: ${authUser.uid}\n` +
      `• Realm Room: ${roomId}\n` +
      `• Reason: ${requestReason}\n\nThank you!`
  );
  const mailtoHref = `mailto:${ADMIN_EMAIL}?subject=${mailSubject}&body=${mailBody}`;

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
      <div className="w-full max-w-xl bg-[#151A24] border border-[#38BDF8]/40 rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[90dvh]">
        <div className="px-4 sm:px-5 py-3.5 sm:py-4 bg-[#10131B] border-b border-white/10 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-2 rounded-lg bg-[#38BDF8]/15 border border-[#38BDF8]/35 text-[#38BDF8]">
              <Brain className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-sm sm:text-base font-bold text-[#ECE6D8] truncate">
                Grand War Tactician
              </h2>
              <p className="text-[11px] text-[#989EA9] truncate">
                Live strategic counsel for {empireName} ({roomId})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close AI Advisor"
            className="p-1.5 rounded-lg hover:bg-white/10 text-[#989EA9] hover:text-[#ECE6D8] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 sm:p-5 space-y-4 overflow-y-auto flex-1">
          {checkingAccess ? (
            <div className="py-10 flex flex-col items-center justify-center gap-2 text-xs text-[#989EA9]">
              <Loader2 className="w-5 h-5 animate-spin text-[#38BDF8]" />
              <span>Verifying AI Tactician clearance...</span>
            </div>
          ) : !isUnlocked ? (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-[#0B0D12] border border-[#D4AF37]/30 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#ECE6D8]">
                    {accessRecord?.status === 'pending' ? (
                      <Clock className="w-4 h-4 text-[#F59E0B]" />
                    ) : (
                      <Lock className="w-4 h-4 text-[#D4AF37]" />
                    )}
                    <span>
                      {accessRecord?.status === 'pending'
                        ? 'AI Access Request Pending Approval'
                        : accessRecord?.status === 'rejected'
                          ? 'Previous Request Declined'
                          : 'Admin Approval Required'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void loadAccessStatus()}
                    className="px-2.5 py-1 rounded bg-[#151A24] hover:bg-[#1C2230] border border-white/10 text-[11px] text-[#989EA9] hover:text-[#ECE6D8] flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" />
                    Refresh
                  </button>
                </div>

                <p className="text-xs text-[#989EA9] leading-relaxed">
                  The AI War Tactician is reserved for players approved by the Realm Admin (
                  <strong className="text-[#ECE6D8]">{ADMIN_EMAIL}</strong>). Submit a request below or send a quick mail to ask Admin to unlock this feature for{' '}
                  <span className="text-[#D4AF37]">{authUser.email}</span>.
                </p>

                {accessRecord?.status === 'pending' && (
                  <div className="px-3 py-2 rounded-lg bg-[#F59E0B]/10 border border-[#F59E0B]/35 text-[11px] text-[#FCD34D]">
                    Your request is queued for review. Once approved by {ADMIN_EMAIL}, tap Refresh above to start using AI Tactician.
                  </div>
                )}
              </div>

              {accessRecord?.status !== 'pending' && (
                <form onSubmit={(e) => void handleRequestUnlock(e)} className="space-y-2.5">
                  <label htmlFor="ai-unlock-reason" className="block text-xs font-medium text-[#ECE6D8]">
                    Request Note for Admin
                  </label>
                  <textarea
                    id="ai-unlock-reason"
                    rows={3}
                    maxLength={240}
                    value={requestReason}
                    onChange={(e) => setRequestReason(e.target.value)}
                    placeholder="Briefly explain why you'd like AI Tactician unlocked..."
                    className="w-full px-3.5 py-2.5 rounded-lg bg-[#0B0D12] border border-white/10 text-xs text-[#ECE6D8] focus:outline-none focus:border-[#D4AF37]"
                  />
                  <button
                    type="submit"
                    disabled={submittingRequest}
                    className="w-full py-2.5 px-4 rounded-lg bg-[#D4AF37] hover:bg-[#F0CF65] disabled:opacity-50 text-[#0B0D12] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {submittingRequest ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    )}
                    {accessRecord?.status === 'rejected'
                      ? 'Re-Submit Unlock Request'
                      : 'Submit Unlock Request to Admin'}
                  </button>
                </form>
              )}

              <a
                href={mailtoHref}
                className="w-full py-2.5 px-4 rounded-lg bg-[#10131B] hover:bg-[#1C2230] border border-[#38BDF8]/40 text-[#38BDF8] text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
              >
                <Mail className="w-3.5 h-3.5" />
                Send Mail to Admin ({ADMIN_EMAIL})
              </a>

              {requestNotice && (
                <div className="p-3 rounded-lg bg-[#10B981]/15 border border-[#10B981]/40 text-xs text-[#10B981]">
                  {requestNotice}
                </div>
              )}

              {error && (
                <div className="p-3 rounded-lg bg-[#DC2626]/15 border border-[#DC2626]/40 text-xs text-[#FCA5A5]">
                  {error}
                </div>
              )}
            </div>
          ) : (
            <>
              <div className="space-y-2">
                <span className="block text-[11px] font-medium text-[#989EA9]">
                  Quick Council Queries
                </span>
                <div className="flex flex-wrap gap-2">
                  {QUICK_PROMPTS.map((q) => (
                    <button
                      key={q}
                      type="button"
                      disabled={loading}
                      onClick={() => {
                        setQuestion(q);
                        void askTactician(q);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-[#0B0D12] hover:bg-[#1C2230] border border-white/10 hover:border-[#38BDF8]/45 text-[11px] text-[#ECE6D8] text-left transition-colors cursor-pointer disabled:opacity-50"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>

              <form onSubmit={handleSubmitQuery} className="flex gap-2">
                <input
                  type="text"
                  maxLength={300}
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  placeholder="Ask about builds, troop counters, or conquest..."
                  className="flex-1 px-3.5 py-2.5 rounded-lg bg-[#0B0D12] border border-white/10 text-xs sm:text-sm text-[#ECE6D8] focus:outline-none focus:border-[#38BDF8]"
                />
                <button
                  type="submit"
                  disabled={loading}
                  className="px-4 py-2.5 rounded-lg bg-[#38BDF8] hover:bg-[#7DD3FC] disabled:opacity-50 text-[#0B0D12] text-xs font-semibold flex items-center gap-1.5 shrink-0 cursor-pointer"
                >
                  {loading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Send className="w-3.5 h-3.5" />
                  )}
                  Consult
                </button>
              </form>

              {error && (
                <div className="p-3.5 rounded-lg bg-[#DC2626]/15 border border-[#DC2626]/40 text-xs text-[#FCA5A5]">
                  {error}
                </div>
              )}

              {advice && (
                <div className="p-4 rounded-xl bg-[#0B0D12] border border-[#D4AF37]/30 space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#D4AF37]">
                    <Sparkles className="w-3.5 h-3.5" />
                    Tactical Briefing
                  </div>
                  <div className="text-xs sm:text-sm text-[#ECE6D8] leading-relaxed whitespace-pre-line">
                    {advice}
                  </div>
                </div>
              )}

              {!advice && !error && !loading && (
                <div className="p-4 rounded-xl bg-[#0B0D12]/60 border border-white/10 text-xs text-[#989EA9] leading-relaxed">
                  Ask a question above or tap <strong className="text-[#ECE6D8]">Consult</strong> for an instant War Council analysis tailored to your current Keep level, Dragon tier, troops, and resources.
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
