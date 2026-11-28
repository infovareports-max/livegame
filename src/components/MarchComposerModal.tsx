import { Flame, Shield, Swords, Users, X } from 'lucide-react';
import { useState } from 'react';
import {
  Empire,
  HERO_CONFIGS,
  HeroId,
  MapTile,
  MissionType,
  totalTroops,
  TROOP_CONFIGS,
  TroopBag,
  TroopType,
  WorldBoss,
} from '../shared/gameTypes';

interface MarchComposerModalProps {
  empire: Empire;
  targetTile: MapTile;
  targetBoss?: WorldBoss | null;
  mode: 'march' | 'rally';
  initialMission: MissionType;
  onClose: () => void;
  onDispatchMarch: (payload: {
    targetX: number;
    targetY: number;
    missionType: MissionType;
    heroId: HeroId | null;
    attachDragon: boolean;
    troops: TroopBag;
    bossId?: string;
  }) => void;
  onCreateRally: (payload: {
    targetX: number;
    targetY: number;
    prepSeconds: number;
    heroId: HeroId | null;
    attachDragon: boolean;
    troops: TroopBag;
  }) => void;
}

const TROOP_ORDER: TroopType[] = ['infantry', 'cavalry', 'archers', 'siege'];

export function MarchComposerModal({
  empire,
  targetTile,
  targetBoss,
  mode,
  initialMission,
  onClose,
  onDispatchMarch,
  onCreateRally,
}: MarchComposerModalProps) {
  const [troops, setTroops] = useState<TroopBag>(() => ({
    infantry: Math.floor(empire.troops.infantry * 0.5),
    cavalry: Math.floor(empire.troops.cavalry * 0.5),
    archers: Math.floor(empire.troops.archers * 0.5),
    siege: initialMission === 'GATHER' ? 0 : Math.floor(empire.troops.siege * 0.5),
  }));

  const availableHeroes = (Object.keys(HERO_CONFIGS) as HeroId[]).filter(
    (id) => empire.heroes[id].unlocked && !empire.heroes[id].assignedMarchId
  );

  const [heroId, setHeroId] = useState<HeroId | null>(availableHeroes[0] ?? null);
  const [attachDragon, setAttachDragon] = useState<boolean>(
    !empire.dragon.assignedMarchId && initialMission !== 'GATHER'
  );
  const [prepSeconds, setPrepSeconds] = useState<number>(15);

  const destX = targetBoss ? Math.round(targetBoss.x) : targetTile.x;
  const destY = targetBoss ? Math.round(targetBoss.y) : targetTile.y;
  const distance = Math.max(1, Math.hypot(destX - empire.x, destY - empire.y));
  const selectedTotal = totalTroops(troops);
  const carryCapacity = TROOP_ORDER.reduce(
    (sum, k) => sum + troops[k] * TROOP_CONFIGS[k].carry,
    0
  );
  const legionPower = TROOP_ORDER.reduce(
    (sum, k) => sum + troops[k] * TROOP_CONFIGS[k].power,
    0
  );

  const applyPreset = (ratio: number) => {
    setTroops({
      infantry: Math.floor(empire.troops.infantry * ratio),
      cavalry: Math.floor(empire.troops.cavalry * ratio),
      archers: Math.floor(empire.troops.archers * ratio),
      siege: Math.floor(empire.troops.siege * ratio),
    });
  };

  const handleConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedTotal < 1) return;
    if (mode === 'rally') {
      onCreateRally({
        targetX: destX,
        targetY: destY,
        prepSeconds,
        heroId,
        attachDragon,
        troops,
      });
    } else {
      onDispatchMarch({
        targetX: destX,
        targetY: destY,
        missionType: initialMission,
        heroId,
        attachDragon,
        troops,
        bossId: targetBoss?.id,
      });
    }
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
      <div className="w-full max-w-xl bg-[#151A24] border border-[#D4AF37]/30 rounded-xl shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between">
          <div>
            <p className="text-xs text-[#D4AF37]">
              {mode === 'rally'
                ? 'Call Alliance Rally'
                : targetBoss
                  ? `Dispatch Wyrm Hunt (${targetBoss.name})`
                  : `Dispatch ${initialMission} Legion`}
            </p>
            <h2 className="font-display text-lg font-bold text-[#ECE6D8]">
              Target: {targetBoss ? targetBoss.name : targetTile.label} ({destX}, {destY})
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close composer"
            className="p-1.5 rounded-lg text-[#989EA9] hover:text-[#ECE6D8] hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleConfirm} className="p-5 space-y-5 max-h-[82vh] overflow-y-auto">
          {/* Hero & Dragon Assignment */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#ECE6D8] flex items-center gap-1.5">
                <Shield className="w-3.5 h-3.5 text-[#D4AF37]" />
                Hero Commander
              </label>
              <select
                value={heroId ?? ''}
                onChange={(e) => setHeroId((e.target.value as HeroId) || null)}
                className="w-full px-3 py-2 rounded-lg bg-[#0B0D12] border border-white/10 text-xs text-[#ECE6D8] focus:outline-none focus:border-[#D4AF37]"
              >
                <option value="">No Hero Assigned</option>
                {availableHeroes.map((id) => (
                  <option key={id} value={id}>
                    {HERO_CONFIGS[id].name} (Lv.{empire.heroes[id].level} · {HERO_CONFIGS[id].skillName})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <span className="text-xs font-medium text-[#ECE6D8] flex items-center gap-1.5">
                <Flame className="w-3.5 h-3.5 text-[#F59E0B]" />
                War Dragon Escort
              </span>
              <button
                type="button"
                disabled={Boolean(empire.dragon.assignedMarchId)}
                onClick={() => setAttachDragon((v) => !v)}
                className={`w-full px-3 py-2 rounded-lg border text-xs font-medium text-left transition-colors cursor-pointer ${
                  empire.dragon.assignedMarchId
                    ? 'bg-[#0B0D12] border-white/10 text-[#989EA9] opacity-50'
                    : attachDragon
                      ? 'bg-[#1C2230] border-[#D4AF37] text-[#D4AF37]'
                      : 'bg-[#0B0D12] border-white/10 text-[#989EA9]'
                }`}
              >
                {empire.dragon.assignedMarchId
                  ? 'Wyrm Deployed Elsewhere'
                  : attachDragon
                    ? `${empire.dragon.name} (Tier ${empire.dragon.level}) Attached`
                    : `Attach ${empire.dragon.name} (Tier ${empire.dragon.level})`}
              </button>
            </div>
          </div>

          {/* Rally Preparation Window */}
          {mode === 'rally' && (
            <div className="space-y-1.5">
              <span className="text-xs font-medium text-[#ECE6D8] flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-[#10B981]" />
                Rally Staging Window
              </span>
              <div className="grid grid-cols-3 gap-2">
                {[10, 15, 30].map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => setPrepSeconds(sec)}
                    className={`py-2 rounded-lg border text-xs font-mono-num transition-colors cursor-pointer ${
                      prepSeconds === sec
                        ? 'bg-[#D4AF37] border-[#D4AF37] text-[#0B0D12] font-semibold'
                        : 'bg-[#0B0D12] border-white/10 text-[#989EA9]'
                    }`}
                  >
                    {sec}s Staging
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Troop Sliders */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#ECE6D8]">Legion Composition</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => applyPreset(0.25)}
                  className="px-2 py-1 rounded bg-[#0B0D12] border border-white/10 text-[11px] text-[#989EA9] hover:text-[#ECE6D8] cursor-pointer"
                >
                  25%
                </button>
                <button
                  type="button"
                  onClick={() => applyPreset(0.5)}
                  className="px-2 py-1 rounded bg-[#0B0D12] border border-white/10 text-[11px] text-[#989EA9] hover:text-[#ECE6D8] cursor-pointer"
                >
                  50%
                </button>
                <button
                  type="button"
                  onClick={() => applyPreset(1)}
                  className="px-2 py-1 rounded bg-[#0B0D12] border border-white/10 text-[11px] text-[#D4AF37] hover:bg-[#1C2230] cursor-pointer"
                >
                  Max
                </button>
              </div>
            </div>

            <div className="space-y-2.5">
              {TROOP_ORDER.map((k) => {
                const cfg = TROOP_CONFIGS[k];
                const avail = empire.troops[k];
                return (
                  <div key={k} className="p-3 rounded-lg bg-[#0B0D12] border border-white/10 space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <div>
                        <span className="font-semibold text-[#ECE6D8]">{cfg.name}</span>
                        <span className="text-[#989EA9] ml-2 text-[11px]">
                          vs {cfg.strongAgainst}
                        </span>
                      </div>
                      <span className="font-mono-num text-[#D4AF37]">
                        {troops[k]} / {avail}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={avail}
                      value={troops[k]}
                      onChange={(e) =>
                        setTroops((prev) => ({ ...prev, [k]: Number(e.target.value) }))
                      }
                      className="w-full accent-[#D4AF37] cursor-pointer"
                    />
                  </div>
                );
              })}
            </div>
          </div>

          {/* Summary Telemetry */}
          <div className="p-3 rounded-lg bg-[#10131B] border border-white/10 flex flex-wrap items-center justify-between gap-3 text-xs">
            <span className="text-[#989EA9]">
              Distance: <strong className="font-mono-num text-[#ECE6D8]">{distance.toFixed(1)} leagues</strong>
            </span>
            <span className="text-[#989EA9]">
              Troops: <strong className="font-mono-num text-[#ECE6D8]">{selectedTotal}</strong>
            </span>
            <span className="text-[#989EA9]">
              Carry: <strong className="font-mono-num text-[#ECE6D8]">{carryCapacity.toLocaleString()}</strong>
            </span>
            <span className="text-[#989EA9]">
              Power: <strong className="font-mono-num text-[#D4AF37]">{legionPower.toLocaleString()}</strong>
            </span>
          </div>

          <div className="flex items-center justify-end gap-3 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-white/10 text-xs font-medium text-[#989EA9] hover:text-[#ECE6D8] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={selectedTotal < 1}
              className="px-5 py-2 rounded-lg bg-[#D4AF37] hover:bg-[#F0CF65] disabled:opacity-40 text-[#0B0D12] text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <Swords className="w-3.5 h-3.5" />
              {mode === 'rally' ? 'Launch Alliance Rally' : 'March Legion'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
