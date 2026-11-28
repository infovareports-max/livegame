import { Brain, Loader2, Send, Sparkles, X } from 'lucide-react';
import { useState } from 'react';

interface AiAdvisorModalProps {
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
  roomId,
  empireId,
  empireName,
  onClose,
}: AiAdvisorModalProps) {
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [advice, setAdvice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const askTactician = async (promptText: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/ai/strategist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          roomId,
          empireId,
          question: promptText.trim(),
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

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void askTactician(question);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
      <div className="w-full max-w-xl bg-[#151A24] border border-[#38BDF8]/40 rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="px-5 py-4 bg-[#10131B] border-b border-white/10 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-2 rounded-lg bg-[#38BDF8]/15 border border-[#38BDF8]/35 text-[#38BDF8]">
              <Brain className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-base font-bold text-[#ECE6D8] truncate">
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

        <div className="p-5 space-y-4 overflow-y-auto flex-1">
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

          <form onSubmit={handleSubmit} className="flex gap-2">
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
              {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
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
        </div>
      </div>
    </div>
  );
}
