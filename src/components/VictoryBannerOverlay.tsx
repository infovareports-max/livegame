import { Award, Crown, Flame, Skull, Sparkles, Swords, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { VictoryCelebration } from '../shared/gameTypes';

interface VictoryBannerOverlayProps {
  celebration: VictoryCelebration | null;
  onDismiss: () => void;
}

export function VictoryBannerOverlay({ celebration, onDismiss }: VictoryBannerOverlayProps) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!celebration) {
      setVisible(false);
      return;
    }
    const raf = requestAnimationFrame(() => setVisible(true));
    const timer = setTimeout(() => {
      setVisible(false);
      setTimeout(onDismiss, 220);
    }, 4800);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(timer);
    };
  }, [celebration, onDismiss]);

  if (!celebration) return null;

  const isBoss = celebration.kind === 'boss';
  const isQuest = celebration.kind === 'quest';
  const isUpgrade = celebration.kind === 'upgrade';
  const isHero = celebration.kind === 'hero';

  const Icon = isBoss
    ? Skull
    : isQuest
      ? Award
      : isUpgrade
        ? Crown
        : isHero
          ? Sparkles
          : Swords;

  const accentBorder = isBoss
    ? 'border-[#F59E0B]'
    : isQuest
      ? 'border-[#10B981]'
      : 'border-[#D4AF37]';

  const iconBg = isBoss
    ? 'bg-[#DC2626]/20 border-[#F59E0B]/60 text-[#F59E0B]'
    : isQuest
      ? 'bg-[#10B981]/20 border-[#10B981]/60 text-[#10B981]'
      : 'bg-[#D4AF37]/20 border-[#D4AF37]/60 text-[#F0CF65]';

  return (
    <div
      className="fixed top-20 inset-x-0 flex justify-center px-3 pointer-events-none z-50"
      role="status"
      aria-live="polite"
    >
      <div
        className={`pointer-events-auto relative overflow-hidden w-full max-w-md rounded-2xl bg-[#10131B] border-2 ${accentBorder} shadow-2xl px-5 py-4 transition-all duration-300 motion-reduce:transition-none ${
          visible ? 'opacity-100 translate-y-0 scale-100' : 'opacity-0 -translate-y-4 scale-95'
        }`}
      >
        {/* Subtle Heraldic Radial Sheen */}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#D4AF37]/10 via-[#F0CF65]/15 to-[#D4AF37]/10 pointer-events-none"
        />

        <div className="relative flex items-start gap-3.5">
          <div
            className={`w-11 h-11 rounded-xl border flex items-center justify-center shrink-0 ${iconBg}`}
          >
            <Icon className="w-6 h-6" />
          </div>

          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-[#D4AF37]">
                <Flame className="w-3 h-3" />
                <span>Sovereign Triumph</span>
              </div>
              <button
                type="button"
                onClick={onDismiss}
                aria-label="Close victory banner"
                className="text-[#989EA9] hover:text-[#ECE6D8] p-0.5 rounded cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <h3 className="font-display text-base sm:text-lg font-bold text-[#F0CF65] leading-tight">
              {celebration.title}
            </h3>
            <p className="text-xs text-[#ECE6D8] leading-snug">{celebration.subtitle}</p>
            {celebration.rewardsText && (
              <p className="text-[11px] font-mono-num font-semibold text-[#10B981] pt-0.5">
                {celebration.rewardsText}
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
