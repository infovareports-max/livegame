import { Eye, ScrollText, Swords } from 'lucide-react';
import { useState } from 'react';
import { Empire, RealmSnapshot, totalTroops } from '../shared/gameTypes';

interface ReportsViewProps {
  snapshot: RealmSnapshot;
  playerEmpire: Empire;
}

export function ReportsView({ snapshot, playerEmpire }: ReportsViewProps) {
  const [filter, setFilter] = useState<'battles' | 'scouts'>('battles');

  const battleReports = [...snapshot.reports].reverse();
  const scoutReports = snapshot.scoutReports
    .filter((s) => s.viewerEmpireId === playerEmpire.id)
    .reverse();

  return (
    <div className="flex-1 overflow-y-auto p-4 md:p-8 max-w-5xl mx-auto w-full space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/10 pb-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#ECE6D8]">
            Imperial War Chronicles
          </h1>
          <p className="text-xs text-[#989EA9]">
            Battle casualties, plundered treasuries, and outrider reconnaissance dispatches.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-lg bg-[#151A24] border border-white/10">
          <button
            type="button"
            onClick={() => setFilter('battles')}
            className={`px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors flex items-center gap-1.5 cursor-pointer ${
              filter === 'battles' ? 'bg-[#D4AF37] text-[#0B0D12]' : 'text-[#989EA9] hover:text-[#ECE6D8]'
            }`}
          >
            <Swords className="w-3.5 h-3.5" />
            Battle Reports ({battleReports.length})
          </button>
          <button
            type="button"
            onClick={() => setFilter('scouts')}
            className={`px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors flex items-center gap-1.5 cursor-pointer ${
              filter === 'scouts' ? 'bg-[#D4AF37] text-[#0B0D12]' : 'text-[#989EA9] hover:text-[#ECE6D8]'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            Scout Dispatches ({scoutReports.length})
          </button>
        </div>
      </div>

      {filter === 'battles' ? (
        battleReports.length === 0 ? (
          <div className="p-8 rounded-xl bg-[#151A24] border border-white/10 text-center space-y-2">
            <ScrollText className="w-7 h-7 text-[#D4AF37]/60 mx-auto" />
            <p className="text-sm text-[#ECE6D8]">No battles recorded yet in this realm.</p>
            <p className="text-xs text-[#989EA9]">
              March against a Sanctuary, Imperial Throne, or rival Citadel on the World Map.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {battleReports.map((rep) => {
              const involvedMine =
                rep.attackerId === playerEmpire.id || rep.defenderId === playerEmpire.id;
              const wonMine =
                (rep.attackerId === playerEmpire.id && rep.winnerSide === 'attacker') ||
                (rep.defenderId === playerEmpire.id && rep.winnerSide === 'defender');

              return (
                <article
                  key={rep.id}
                  className="p-4 rounded-xl bg-[#151A24] border border-white/10 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2.5">
                    <div className="space-y-0.5">
                      <span
                        className={`text-xs font-semibold ${
                          involvedMine
                            ? wonMine
                              ? 'text-[#10B981]'
                              : 'text-[#DC2626]'
                            : 'text-[#D4AF37]'
                        }`}
                      >
                        {involvedMine ? (wonMine ? 'VICTORY' : 'DEFEAT') : 'REALM ENGAGEMENT'}
                        {rep.territoryCaptured ? ' · TERRITORY CAPTURED' : ''}
                      </span>
                      <h2 className="font-display text-base font-bold text-[#ECE6D8]">
                        {rep.locationLabel} ({rep.x}, {rep.y})
                      </h2>
                    </div>
                    <span className="font-mono-num text-xs text-[#989EA9]">
                      {new Date(rep.timestamp).toLocaleTimeString()}
                    </span>
                  </div>

                  <p className="text-xs text-[#ECE6D8]">{rep.summary}</p>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs font-mono-num">
                    <div className="p-2.5 rounded-lg bg-[#0B0D12] border border-white/10">
                      <span className="text-[#989EA9]">Attacker Losses ({rep.attackerName})</span>
                      <div className="text-[#ECE6D8] mt-1">
                        {totalTroops(rep.attackerLosses).toLocaleString()} troops lost
                      </div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-[#0B0D12] border border-white/10">
                      <span className="text-[#989EA9]">Defender Losses ({rep.defenderName})</span>
                      <div className="text-[#ECE6D8] mt-1">
                        {totalTroops(rep.defenderLosses).toLocaleString()} troops lost
                      </div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-[#0B0D12] border border-white/10">
                      <span className="text-[#989EA9]">Plundered Spoils</span>
                      <div className="text-[#D4AF37] mt-1">
                        {rep.loot.food}F · {rep.loot.timber}T · {rep.loot.iron}I · {rep.loot.gold}G
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )
      ) : scoutReports.length === 0 ? (
        <div className="p-8 rounded-xl bg-[#151A24] border border-white/10 text-center space-y-2">
          <Eye className="w-7 h-7 text-[#D4AF37]/60 mx-auto" />
          <p className="text-sm text-[#ECE6D8]">No scout dispatches yet.</p>
          <p className="text-xs text-[#989EA9]">
            Select any hostile Citadel or Sanctuary on the World Map and click Send Outriders to Scout.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {scoutReports.map((sc) => (
            <article
              key={sc.id}
              className="p-4 rounded-xl bg-[#151A24] border border-white/10 space-y-3"
            >
              <div className="flex items-center justify-between border-b border-white/10 pb-2">
                <h2 className="font-display text-base font-bold text-[#ECE6D8]">
                  {sc.targetName} ({sc.targetX}, {sc.targetY})
                </h2>
                <span className="font-mono-num text-xs text-[#989EA9]">
                  {new Date(sc.timestamp).toLocaleTimeString()}
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono-num">
                <div className="p-2 rounded bg-[#0B0D12]">
                  <span className="text-[#989EA9]">Shieldmen:</span>{' '}
                  <strong className="text-[#ECE6D8]">{sc.troops.infantry}</strong>
                </div>
                <div className="p-2 rounded bg-[#0B0D12]">
                  <span className="text-[#989EA9]">Lancers:</span>{' '}
                  <strong className="text-[#ECE6D8]">{sc.troops.cavalry}</strong>
                </div>
                <div className="p-2 rounded bg-[#0B0D12]">
                  <span className="text-[#989EA9]">Longbow:</span>{' '}
                  <strong className="text-[#ECE6D8]">{sc.troops.archers}</strong>
                </div>
                <div className="p-2 rounded bg-[#0B0D12]">
                  <span className="text-[#989EA9]">Siege:</span>{' '}
                  <strong className="text-[#ECE6D8]">{sc.troops.siege}</strong>
                </div>
              </div>
              <div className="text-xs text-[#989EA9] font-mono-num">
                Wall HP: {sc.wallHp} · Wyrm Tier: {sc.dragonLevel} · Treasury: {Math.round(sc.resources.gold)}G
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
