import { Award, CheckCircle2, Clock, Crown, Flame, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  DAILY_QUESTS,
  Empire,
  getDailyDateKey,
  SOVEREIGN_QUESTS,
  totalTroops,
} from '../shared/gameTypes';

interface QuestsPanelModalProps {
  empire: Empire;
  onClaimDailyQuest: (questId: string) => void;
  onClaimQuest: (questId: string) => void;
  onClose: () => void;
}

function getUtcResetCountdown(): string {
  const now = new Date();
  const nextUtcMidnight = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate() + 1,
    0,
    0,
    0
  );
  const diffSec = Math.max(0, Math.floor((nextUtcMidnight - now.getTime()) / 1000));
  const h = String(Math.floor(diffSec / 3600)).padStart(2, '0');
  const m = String(Math.floor((diffSec % 3600) / 60)).padStart(2, '0');
  const s = String(diffSec % 60).padStart(2, '0');
  return `${h}:${m}:${s}`;
}

export function QuestsPanelModal({
  empire,
  onClaimDailyQuest,
  onClaimQuest,
  onClose,
}: QuestsPanelModalProps) {
  const [tab, setTab] = useState<'daily' | 'campaign'>('daily');
  const [countdown, setCountdown] = useState(() => getUtcResetCountdown());

  useEffect(() => {
    const t = setInterval(() => setCountdown(getUtcResetCountdown()), 1000);
    return () => clearInterval(t);
  }, []);

  const todayKey = getDailyDateKey();
  const dq =
    empire.dailyQuests && empire.dailyQuests.dateKey === todayKey
      ? empire.dailyQuests
      : {
          dateKey: todayKey,
          upgradesCompleted: 0,
          troopsTrained: 0,
          marchesSent: 0,
          resourcesGathered: 0,
          bossOrPvpBattles: 0,
          tradeActions: 0,
          claimedIds: [],
        };

  const unlockedHeroCount = Object.values(empire.heroes).filter((h) => h.unlocked).length;

  const isCampaignReady = (qId: string): boolean => {
    if (qId === 'q_keep_2') return empire.buildings.keep.level >= 2;
    if (qId === 'q_class') return empire.empireClass !== 'none';
    if (qId === 'q_army_400') return totalTroops(empire.troops) >= 400;
    if (qId === 'q_dragon_2') return empire.dragon.level >= 2;
    if (qId === 'q_heroes_3') return unlockedHeroCount >= 3;
    return false;
  };

  const dailyReadyCount = DAILY_QUESTS.filter(
    (q) => !dq.claimedIds.includes(q.id) && dq[q.metric] >= q.target
  ).length;
  const campaignReadyCount = SOVEREIGN_QUESTS.filter(
    (q) => !empire.claimedQuests.includes(q.id) && isCampaignReady(q.id)
  ).length;

  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-3 sm:p-5">
      <div className="w-full max-w-3xl max-h-[88dvh] rounded-2xl bg-[#10131B] border border-[#D4AF37]/40 shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between gap-3 bg-[#151A24]">
          <div>
            <h2 className="font-display text-lg font-bold text-[#F0CF65] flex items-center gap-2">
              <Award className="w-5 h-5 text-[#D4AF37]" />
              Imperial Quests &amp; Daily Mandates
            </h2>
            <p className="text-xs text-[#989EA9] flex items-center gap-1.5 mt-0.5">
              <Clock className="w-3.5 h-3.5 text-[#38BDF8]" />
              Daily Quests reset in{' '}
              <span className="font-mono-num text-[#ECE6D8] font-semibold">{countdown} UTC</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close quests modal"
            className="p-1.5 rounded-lg bg-[#0B0D12] border border-white/10 text-[#989EA9] hover:text-[#ECE6D8] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tab Selector */}
        <div className="px-5 pt-3 flex items-center gap-2 border-b border-white/10 bg-[#0B0D12]">
          <button
            type="button"
            onClick={() => setTab('daily')}
            className={`px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors flex items-center gap-1.5 cursor-pointer ${
              tab === 'daily'
                ? 'border-[#D4AF37] text-[#F0CF65]'
                : 'border-transparent text-[#989EA9] hover:text-[#ECE6D8]'
            }`}
          >
            <Flame className="w-3.5 h-3.5" />
            Daily Quests
            {dailyReadyCount > 0 && (
              <span className="px-1.5 py-0.5 rounded bg-[#10B981] text-[#0B0D12] text-[10px] font-mono-num font-bold">
                {dailyReadyCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setTab('campaign')}
            className={`px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors flex items-center gap-1.5 cursor-pointer ${
              tab === 'campaign'
                ? 'border-[#D4AF37] text-[#F0CF65]'
                : 'border-transparent text-[#989EA9] hover:text-[#ECE6D8]'
            }`}
          >
            <Crown className="w-3.5 h-3.5" />
            Sovereign Campaign
            {campaignReadyCount > 0 && (
              <span className="px-1.5 py-0.5 rounded bg-[#D4AF37] text-[#0B0D12] text-[10px] font-mono-num font-bold">
                {campaignReadyCount}
              </span>
            )}
          </button>
        </div>

        {/* Quest List */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-3 flex-1">
          {tab === 'daily' ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {DAILY_QUESTS.map((q) => {
                const progress = dq[q.metric] ?? 0;
                const claimed = dq.claimedIds.includes(q.id);
                const ready = !claimed && progress >= q.target;
                const pct = Math.min(100, Math.round((progress / q.target) * 100));

                return (
                  <div
                    key={q.id}
                    className={`p-4 rounded-xl border flex flex-col justify-between gap-3 ${
                      ready
                        ? 'bg-[#151A24] border-[#10B981]/60'
                        : 'bg-[#151A24] border-white/10'
                    }`}
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-sm font-semibold text-[#ECE6D8]">{q.title}</h3>
                        <span className="font-mono-num text-[11px] text-[#D4AF37]">
                          {Math.min(progress, q.target)}/{q.target}
                        </span>
                      </div>
                      <p className="text-xs text-[#989EA9]">{q.description}</p>
                      <div className="h-1.5 rounded-full bg-[#0B0D12] overflow-hidden">
                        <div
                          className={`h-full transition-all duration-300 ${
                            claimed || ready ? 'bg-[#10B981]' : 'bg-[#D4AF37]'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/10">
                      <span className="text-[11px] font-mono-num text-[#7DD3FC]">
                        {q.rewardText}
                      </span>
                      {claimed ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#10B981] shrink-0">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Claimed
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={!ready}
                          onClick={() => onClaimDailyQuest(q.id)}
                          className="px-3 py-1.5 rounded-lg bg-[#10B981] hover:bg-[#059669] disabled:opacity-35 text-[#0B0D12] text-xs font-semibold shrink-0 cursor-pointer"
                        >
                          {ready ? 'Claim' : 'In Progress'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {SOVEREIGN_QUESTS.map((q) => {
                const claimed = empire.claimedQuests.includes(q.id);
                const ready = !claimed && isCampaignReady(q.id);
                return (
                  <div
                    key={q.id}
                    className={`p-4 rounded-xl border flex flex-col justify-between gap-3 ${
                      ready
                        ? 'bg-[#151A24] border-[#D4AF37]/60'
                        : 'bg-[#151A24] border-white/10'
                    }`}
                  >
                    <div className="space-y-1">
                      <h3 className="text-sm font-semibold text-[#ECE6D8]">{q.title}</h3>
                      <p className="text-xs text-[#989EA9]">{q.description}</p>
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/10">
                      <span className="text-[11px] font-mono-num text-[#D4AF37]">
                        {q.rewardText}
                      </span>
                      {claimed ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#10B981] shrink-0">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Claimed
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={!ready}
                          onClick={() => onClaimQuest(q.id)}
                          className="px-3 py-1.5 rounded-lg bg-[#D4AF37] hover:bg-[#F0CF65] disabled:opacity-35 text-[#0B0D12] text-xs font-semibold shrink-0 cursor-pointer"
                        >
                          {ready ? 'Claim' : 'Locked'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
