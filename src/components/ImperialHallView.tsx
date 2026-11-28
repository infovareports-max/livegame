import { Award, Coins, Crown, Flame, Skull, Target, Trophy } from 'lucide-react';
import { useState } from 'react';
import { Empire, RealmSnapshot, THRONE_COORD } from '../shared/gameTypes';

interface ImperialHallViewProps {
  snapshot: RealmSnapshot;
  playerEmpire: Empire;
  onIssueDecree: (decreeType: 'harvest_festival' | 'imperial_tax' | 'forced_march') => void;
  onPlaceBounty: (targetEmpireId: string, rewardGold: number) => void;
}

export function ImperialHallView({
  snapshot,
  playerEmpire,
  onIssueDecree,
  onPlaceBounty,
}: ImperialHallViewProps) {
  const [sortBy, setSortBy] = useState<'power' | 'kills' | 'honor' | 'boss'>('power');
  const [bountyTargetId, setBountyTargetId] = useState<string>('');
  const [bountyGold, setBountyGold] = useState<number>(400);

  const throneTile = snapshot.tiles.find(
    (t) => t.x === THRONE_COORD && t.y === THRONE_COORD
  );
  const throneHolder = throneTile?.ownerEmpireId
    ? snapshot.empires.find((e) => e.id === throneTile.ownerEmpireId) ?? null
    : null;

  const canIssueDecree =
    Boolean(playerEmpire.isAdminEmpire) ||
    throneTile?.ownerEmpireId === playerEmpire.id ||
    Boolean(
      playerEmpire.allianceId && throneTile?.ownerAllianceId === playerEmpire.allianceId
    );

  const sortedEmpires = [...snapshot.empires].sort((a, b) => {
    if (sortBy === 'kills') return b.kills - a.kills;
    if (sortBy === 'honor') return b.honorPoints - a.honorPoints;
    if (sortBy === 'boss') return b.bossDamageTotal - a.bossDamageTotal;
    return b.powerScore - a.powerScore;
  });

  const rivalTargets = snapshot.empires.filter((e) => e.id !== playerEmpire.id);

  const handleBountySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const tid = bountyTargetId || rivalTargets[0]?.id;
    if (!tid) return;
    onPlaceBounty(tid, bountyGold);
  };

  return (
    <div className="flex-1 overflow-y-auto p-4 sm:p-6">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Imperial Throne & Emperor Decrees */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="p-5 rounded-2xl bg-[#151A24] border border-[#D4AF37]/35 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#0B0D12] border border-[#D4AF37]/50 flex items-center justify-center">
                <Crown className="w-5 h-5 text-[#F0CF65]" />
              </div>
              <div>
                <p className="text-[11px] uppercase tracking-wider text-[#D4AF37]">
                  Seat of Sovereignty (500, 500)
                </p>
                <h2 className="font-display text-lg font-bold text-[#ECE6D8]">
                  {throneHolder ? throneHolder.name : 'Neutral Imperial Guard'}
                </h2>
              </div>
            </div>

            {snapshot.activeDecree && snapshot.activeDecree.expiresAt > Date.now() ? (
              <div className="p-3.5 rounded-xl bg-[#0B0D12] border border-[#D4AF37]/40 space-y-1 text-xs">
                <div className="font-semibold text-[#F0CF65]">
                  Active Decree: {snapshot.activeDecree.title}
                </div>
                <p className="text-[#989EA9]">{snapshot.activeDecree.description}</p>
                <p className="text-[11px] text-[#989EA9] font-mono-num pt-1">
                  Issued by {snapshot.activeDecree.issuedBy}
                </p>
              </div>
            ) : (
              <p className="text-xs text-[#989EA9]">
                No Emperor Decree is currently active. Capture the Imperial Throne at (500, 500) to proclaim realm-wide buffs!
              </p>
            )}

            <div className="space-y-2">
              <div className="text-xs font-semibold text-[#ECE6D8]">Proclaim Decree</div>
              {(
                [
                  {
                    id: 'harvest_festival',
                    label: 'Harvest Festival (+25% All Output)',
                  },
                  {
                    id: 'imperial_tax',
                    label: 'Crown Levy (+35% Gold Minting)',
                  },
                  {
                    id: 'forced_march',
                    label: 'Forced March (+25% Legion Speed)',
                  },
                ] as const
              ).map((dec) => (
                <button
                  key={dec.id}
                  type="button"
                  disabled={!canIssueDecree}
                  onClick={() => onIssueDecree(dec.id)}
                  className="w-full py-2 px-3 rounded-lg bg-[#0B0D12] hover:bg-[#1C2230] disabled:opacity-40 border border-[#D4AF37]/30 text-left text-xs font-medium text-[#ECE6D8] cursor-pointer"
                >
                  {dec.label}
                </button>
              ))}
            </div>
          </div>

          {/* Realm Bounty Board */}
          <div className="lg:col-span-2 p-5 rounded-2xl bg-[#10131B] border border-white/10 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-base font-bold text-[#ECE6D8] flex items-center gap-2">
                  <Target className="w-4 h-4 text-[#DC2626]" />
                  Realm Gold Bounty Contracts
                </h2>
                <p className="text-xs text-[#989EA9]">
                  Place Gold bounties on rival Warlords. Any Sovereign who defeats their Citadel claims the Gold + Honor!
                </p>
              </div>
            </div>

            <form onSubmit={handleBountySubmit} className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <select
                value={bountyTargetId || rivalTargets[0]?.id || ''}
                onChange={(e) => setBountyTargetId(e.target.value)}
                className="px-3 py-2 rounded-lg bg-[#151A24] border border-white/15 text-xs text-[#ECE6D8]"
              >
                {rivalTargets.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.name} ({emp.x}, {emp.y}) · Pow {emp.powerScore}
                  </option>
                ))}
              </select>
              <input
                type="number"
                min={200}
                max={50000}
                step={100}
                value={bountyGold}
                onChange={(e) => setBountyGold(Number(e.target.value))}
                className="px-3 py-2 rounded-lg bg-[#151A24] border border-white/15 text-xs font-mono-num text-[#F0CF65]"
              />
              <button
                type="submit"
                disabled={playerEmpire.resources.gold < bountyGold}
                className="py-2 px-4 rounded-lg bg-[#DC2626] hover:bg-[#EF4444] disabled:opacity-40 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Coins className="w-3.5 h-3.5" />
                Post {bountyGold}G Bounty
              </button>
            </form>

            <div className="space-y-2 max-h-44 overflow-y-auto">
              {snapshot.bounties.length === 0 ? (
                <p className="text-xs text-[#989EA9] py-4 text-center">
                  No active bounty contracts posted in this realm.
                </p>
              ) : (
                snapshot.bounties.map((b) => (
                  <div
                    key={b.id}
                    className="px-3.5 py-2.5 rounded-xl bg-[#151A24] border border-[#DC2626]/30 flex items-center justify-between text-xs"
                  >
                    <div>
                      <span className="font-semibold text-[#ECE6D8]">
                        Target: {b.targetName}
                      </span>
                      <span className="text-[#989EA9] ml-2">Posted by {b.placedByName}</span>
                    </div>
                    <span className="font-mono-num font-bold text-[#F0CF65]">
                      +{b.rewardGold.toLocaleString()} Gold
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Global Sovereign Leaderboard */}
        <div className="p-5 rounded-2xl bg-[#10131B] border border-white/10 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-base font-bold text-[#ECE6D8] flex items-center gap-2">
              <Trophy className="w-4 h-4 text-[#D4AF37]" />
              Imperial Sovereign Rankings ({sortedEmpires.length} Citadels)
            </h2>
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'power', label: 'Power', icon: Flame },
                  { id: 'kills', label: 'Kills', icon: Skull },
                  { id: 'honor', label: 'Honor', icon: Award },
                  { id: 'boss', label: 'Boss Dmg', icon: Target },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setSortBy(tab.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 cursor-pointer ${
                      sortBy === tab.id
                        ? 'bg-[#D4AF37] text-[#0B0D12] font-semibold'
                        : 'bg-[#151A24] text-[#989EA9] hover:text-[#ECE6D8] border border-white/10'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-white/10 text-[#989EA9]">
                  <th className="py-2 pr-3">#</th>
                  <th className="py-2 pr-3">Sovereign</th>
                  <th className="py-2 pr-3">Coords</th>
                  <th className="py-2 pr-3">Keep</th>
                  <th className="py-2 pr-3">Power</th>
                  <th className="py-2 pr-3">Kills</th>
                  <th className="py-2 pr-3">Honor</th>
                  <th className="py-2">Boss Damage</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {sortedEmpires.slice(0, 30).map((emp, idx) => {
                  const isMe = emp.id === playerEmpire.id;
                  return (
                    <tr
                      key={emp.id}
                      className={isMe ? 'bg-[#D4AF37]/10 text-[#F0CF65]' : 'text-[#ECE6D8]'}
                    >
                      <td className="py-2.5 pr-3 font-mono-num">{idx + 1}</td>
                      <td className="py-2.5 pr-3 font-semibold">
                        {emp.name}{' '}
                        {emp.isAdminEmpire ? (
                          <span className="text-[10px] text-[#10B981]">★ ADMIN</span>
                        ) : emp.isAI ? (
                          <span className="text-[10px] text-[#989EA9]">(Warlord)</span>
                        ) : null}
                      </td>
                      <td className="py-2.5 pr-3 font-mono-num text-[#989EA9]">
                        ({emp.x}, {emp.y})
                      </td>
                      <td className="py-2.5 pr-3 font-mono-num">Lv.{emp.buildings.keep.level}</td>
                      <td className="py-2.5 pr-3 font-mono-num font-semibold">
                        {emp.powerScore.toLocaleString()}
                      </td>
                      <td className="py-2.5 pr-3 font-mono-num">{emp.kills.toLocaleString()}</td>
                      <td className="py-2.5 pr-3 font-mono-num text-[#38BDF8]">
                        {emp.honorPoints.toLocaleString()}
                      </td>
                      <td className="py-2.5 font-mono-num text-[#F59E0B]">
                        {Math.round(emp.bossDamageTotal).toLocaleString()}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
