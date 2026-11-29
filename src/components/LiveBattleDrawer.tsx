import { Flame, Shield, Swords, X, Zap } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  ActiveBattle,
  ARTWORK_PATHS,
  Empire,
  HERO_CONFIGS,
  HeroId,
  totalTroops,
} from '../shared/gameTypes';
import { BattleArenaCanvas } from './battle3d/BattleArenaCanvas';
import { ResilientImage } from './ResilientImage';

interface LiveBattleDrawerProps {
  battles: ActiveBattle[];
  selectedBattleId: string | null;
  playerEmpire: Empire;
  onSelectBattle: (id: string) => void;
  onCastSkill: (battleId: string, heroId: HeroId) => void;
  onClose: () => void;
}

export function LiveBattleDrawer({
  battles,
  selectedBattleId,
  playerEmpire,
  onSelectBattle,
  onCastSkill,
  onClose,
}: LiveBattleDrawerProps) {
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(t);
  }, []);

  const activeBattle =
    battles.find((b) => b.id === selectedBattleId) ??
    battles.find(
      (b) => b.attacker.empireId === playerEmpire.id || b.defender.empireId === playerEmpire.id
    ) ??
    battles[0] ??
    null;

  if (!activeBattle) {
    return (
      <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-[#151A24] border border-white/15 rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-[#ECE6D8]">Live Battle Command</h2>
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded text-[#989EA9] hover:text-[#ECE6D8] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <p className="text-xs text-[#989EA9]">
            No active combat clashes are currently underway in this realm. Dispatch a Siege Attack or Alliance Rally on the World Map to engage.
          </p>
        </div>
      </div>
    );
  }

  const playerIsAttacker = activeBattle.attacker.empireId === playerEmpire.id;
  const playerIsDefender = activeBattle.defender.empireId === playerEmpire.id;
  const playerSide = playerIsAttacker
    ? activeBattle.attacker
    : playerIsDefender
      ? activeBattle.defender
      : null;

  const atkPct = Math.round((activeBattle.attacker.hp / Math.max(1, activeBattle.attacker.maxHp)) * 100);
  const defPct = Math.round((activeBattle.defender.hp / Math.max(1, activeBattle.defender.maxHp)) * 100);

  const skillCooldownSec =
    playerSide && playerSide.skillCooldownUntil > now
      ? Math.ceil((playerSide.skillCooldownUntil - now) / 1000)
      : 0;

  const atkPortrait = activeBattle.attacker.heroId
    ? HERO_CONFIGS[activeBattle.attacker.heroId].portrait
    : ARTWORK_PATHS.mapCastle;
  const defPortrait = activeBattle.defender.heroId
    ? HERO_CONFIGS[activeBattle.defender.heroId].portrait
    : ARTWORK_PATHS.mapCastle;

  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-3 sm:p-4">
      <div className="w-full max-w-4xl bg-[#151A24] border border-[#D4AF37]/35 rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-white/10 flex items-center justify-between bg-[#10131B]">
          <div>
            <span className="text-xs font-mono-num text-[#DC2626] font-semibold">
              {activeBattle.resolved
                ? `CONCLUDED · ${activeBattle.winnerSide?.toUpperCase()} VICTORY`
                : `LIVE COMBAT · ROUND ${activeBattle.round}`}
            </span>
            <h2 className="font-display text-lg font-bold text-[#ECE6D8]">
              {activeBattle.locationLabel} ({activeBattle.x}, {activeBattle.y})
            </h2>
          </div>

          <div className="flex items-center gap-2">
            {battles.length > 1 && (
              <select
                value={activeBattle.id}
                onChange={(e) => onSelectBattle(e.target.value)}
                className="px-2.5 py-1.5 rounded bg-[#0B0D12] border border-white/15 text-xs text-[#ECE6D8]"
              >
                {battles.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.locationLabel} ({b.x},{b.y})
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close battle view"
              className="p-1.5 rounded-lg text-[#989EA9] hover:text-[#ECE6D8] hover:bg-white/10 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Interactive 3D Battle Arena */}
        <BattleArenaCanvas battle={activeBattle} />

        {/* Opposing Legions Status with Hero Portraits */}
        <div className="p-4 grid grid-cols-1 md:grid-cols-2 gap-4 border-b border-white/10">
          {/* Attacker */}
          <div className="p-4 rounded-xl bg-[#0B0D12] border border-white/10 space-y-3">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-lg overflow-hidden border border-[#D4AF37]/40 shrink-0">
                <ResilientImage
                  src={atkPortrait}
                  alt={activeBattle.attacker.name}
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="min-w-0 flex-1">
                <span className="text-[11px] text-[#D4AF37] font-medium">Attacker Legion</span>
                <h3 className="font-display text-base font-bold text-[#ECE6D8] truncate">
                  {activeBattle.attacker.name}
                </h3>
              </div>
              {activeBattle.attacker.dragonLevel > 0 && (
                <span className="flex items-center gap-1 text-xs font-mono-num text-[#F59E0B] shrink-0">
                  <Flame className="w-3.5 h-3.5" /> T{activeBattle.attacker.dragonLevel}
                </span>
              )}
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-xs font-mono-num">
                <span className="text-[#989EA9]">Morale HP</span>
                <span className="text-[#ECE6D8]">
                  {activeBattle.attacker.hp} / {activeBattle.attacker.maxHp} ({atkPct}%)
                </span>
              </div>
              <div className="w-full h-2.5 rounded-full bg-[#151A24] overflow-hidden">
                <div
                  className="h-full bg-[#D4AF37] transition-all duration-200"
                  style={{ width: `${atkPct}%` }}
                />
              </div>
            </div>

            <div className="grid grid-cols-4 gap-1.5 text-[11px] font-mono-num text-center pt-1">
              <div className="p-1.5 rounded bg-[#151A24]">
                <div className="text-[#989EA9]">INF</div>
                <div className="text-[#ECE6D8]">{activeBattle.attacker.currentTroops.infantry}</div>
              </div>
              <div className="p-1.5 rounded bg-[#151A24]">
                <div className="text-[#989EA9]">CAV</div>
                <div className="text-[#ECE6D8]">{activeBattle.attacker.currentTroops.cavalry}</div>
              </div>
              <div className="p-1.5 rounded bg-[#151A24]">
                <div className="text-[#989EA9]">ARC</div>
                <div className="text-[#ECE6D8]">{activeBattle.attacker.currentTroops.archers}</div>
              </div>
              <div className="p-1.5 rounded bg-[#151A24]">
                <div className="text-[#989EA9]">SIE</div>
                <div className="text-[#ECE6D8]">{activeBattle.attacker.currentTroops.siege}</div>
              </div>
            </div>
          </div>

          {/* Defender */}
          <div className="p-4 rounded-xl bg-[#0B0D12] border border-white/10 space-y-3">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-lg overflow-hidden border border-[#DC2626]/40 shrink-0">
                <ResilientImage
                  src={defPortrait}
                  alt={activeBattle.defender.name}
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="min-w-0 flex-1">
                <span className="text-[11px] text-[#DC2626] font-medium">Defender Garrison</span>
                <h3 className="font-display text-base font-bold text-[#ECE6D8] truncate">
                  {activeBattle.defender.name}
                </h3>
              </div>
              {activeBattle.defender.dragonLevel > 0 && (
                <span className="flex items-center gap-1 text-xs font-mono-num text-[#F59E0B] shrink-0">
                  <Flame className="w-3.5 h-3.5" /> T{activeBattle.defender.dragonLevel}
                </span>
              )}
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-xs font-mono-num">
                <span className="text-[#989EA9]">Morale HP</span>
                <span className="text-[#ECE6D8]">
                  {activeBattle.defender.hp} / {activeBattle.defender.maxHp} ({defPct}%)
                </span>
              </div>
              <div className="w-full h-2.5 rounded-full bg-[#151A24] overflow-hidden">
                <div
                  className="h-full bg-[#DC2626] transition-all duration-200"
                  style={{ width: `${defPct}%` }}
                />
              </div>
            </div>

            <div className="grid grid-cols-4 gap-1.5 text-[11px] font-mono-num text-center pt-1">
              <div className="p-1.5 rounded bg-[#151A24]">
                <div className="text-[#989EA9]">INF</div>
                <div className="text-[#ECE6D8]">{activeBattle.defender.currentTroops.infantry}</div>
              </div>
              <div className="p-1.5 rounded bg-[#151A24]">
                <div className="text-[#989EA9]">CAV</div>
                <div className="text-[#ECE6D8]">{activeBattle.defender.currentTroops.cavalry}</div>
              </div>
              <div className="p-1.5 rounded bg-[#151A24]">
                <div className="text-[#989EA9]">ARC</div>
                <div className="text-[#ECE6D8]">{activeBattle.defender.currentTroops.archers}</div>
              </div>
              <div className="p-1.5 rounded bg-[#151A24]">
                <div className="text-[#989EA9]">SIE</div>
                <div className="text-[#ECE6D8]">{activeBattle.defender.currentTroops.siege}</div>
              </div>
            </div>
          </div>
        </div>

        {/* Active Hero Tactical Skill Trigger */}
        {playerSide && playerSide.heroId && !activeBattle.resolved && (
          <div className="px-5 py-3.5 bg-[#10131B] border-b border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="text-xs font-semibold text-[#D4AF37] flex items-center gap-1.5">
                <Shield className="w-3.5 h-3.5" />
                {HERO_CONFIGS[playerSide.heroId].name} · {HERO_CONFIGS[playerSide.heroId].skillName}
              </div>
              <p className="text-[11px] text-[#989EA9]">
                {HERO_CONFIGS[playerSide.heroId].skillDescription}
              </p>
            </div>
            <button
              type="button"
              disabled={skillCooldownSec > 0}
              onClick={() => onCastSkill(activeBattle.id, playerSide.heroId!)}
              className="px-4 py-2 rounded-lg bg-[#D4AF37] hover:bg-[#F0CF65] disabled:opacity-40 text-[#0B0D12] text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Zap className="w-3.5 h-3.5" />
              {skillCooldownSec > 0 ? `Cooldown ${skillCooldownSec}s` : 'Cast Hero Skill'}
            </button>
          </div>
        )}

        {/* Live Combat Telemetry Feed */}
        <div className="flex-1 overflow-y-auto p-5 space-y-2 bg-[#0B0D12]">
          <div className="text-xs font-semibold text-[#989EA9] flex items-center gap-1.5 mb-2">
            <Swords className="w-3.5 h-3.5 text-[#D4AF37]" />
            Real-Time Battlefield Chronicle ({totalTroops(activeBattle.attacker.currentTroops)} vs{' '}
            {totalTroops(activeBattle.defender.currentTroops)} active)
          </div>
          {activeBattle.logs.map((entry, idx) => (
            <div
              key={`${entry.timestamp}-${idx}`}
              className={`text-xs px-3 py-2 rounded-lg border ${
                entry.kind === 'dragon'
                  ? 'bg-[#F59E0B]/10 border-[#F59E0B]/30 text-[#F59E0B]'
                  : entry.kind === 'skill'
                    ? 'bg-[#D4AF37]/10 border-[#D4AF37]/30 text-[#F0CF65]'
                    : entry.kind === 'victory'
                      ? 'bg-[#10B981]/10 border-[#10B981]/30 text-[#10B981]'
                      : 'bg-[#151A24] border-white/10 text-[#ECE6D8]'
              }`}
            >
              <span className="font-mono-num text-[10px] opacity-70 mr-2">
                {new Date(entry.timestamp).toLocaleTimeString([], { second: '2-digit', minute: '2-digit' })}
              </span>
              {entry.text}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
