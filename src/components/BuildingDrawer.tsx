import {
  Beer,
  Compass,
  Flame,
  Hammer,
  HeartPulse,
  Shield,
  Snowflake,
  Store,
  Swords,
  Zap,
} from 'lucide-react';
import { useState } from 'react';
import {
  ARTWORK_PATHS,
  BUILDING_CONFIGS,
  BuildingId,
  DragonAspect,
  DragonShoutType,
  Empire,
  EmpireClass,
  getBuildingUpgradeCost,
  getBuildingUpgradeSeconds,
  getDragonEmpowerCost,
  getTechCost,
  getTradeExchangeRatio,
  HERO_CONFIGS,
  TECH_CONFIGS,
  TechId,
  totalTroops,
  TRAP_CONFIGS,
  TROOP_CONFIGS,
  TroopType,
  WallTrapBag,
} from '../shared/gameTypes';
import { ResilientImage } from './ResilientImage';

interface BuildingDrawerProps {
  empire: Empire;
  buildingId: BuildingId;
  now: number;
  onUpgradeBuilding: (id: BuildingId) => void;
  onInstantFinish: (id: BuildingId, useSpeedup?: boolean) => void;
  onTrainTroops: (troopType: TroopType, count: number) => void;
  onResearchTech: (techId: TechId) => void;
  onEmpowerDragon: () => void;
  onSwitchDragonAspect: (aspect: DragonAspect) => void;
  onActivateDragonShout: (shout: DragonShoutType) => void;
  onTavernSummon: (useScroll: boolean) => void;
  onChooseClass: (empireClass: EmpireClass) => void;
  onHealWounded: (troopType: TroopType | 'all') => void;
  onBuildWallTraps: (trapType: keyof WallTrapBag, count: number) => void;
  onOpenTradeCenter: () => void;
}

function getBuildingArtwork(id: BuildingId): string {
  if (id === 'eyrie') return ARTWORK_PATHS.warDragon;
  if (id === 'academy') return ARTWORK_PATHS.buildingAcademy;
  if (id === 'tavern') return ARTWORK_PATHS.heroBlackPrince;
  if (id === 'classGuild') return ARTWORK_PATHS.heroLionheart;
  if (id === 'barracks' || id === 'stables' || id === 'archery' || id === 'hospital') {
    return ARTWORK_PATHS.buildingBarracks;
  }
  if (
    id === 'granary' ||
    id === 'lumberyard' ||
    id === 'foundry' ||
    id === 'treasury' ||
    id === 'tradeCenter'
  ) {
    return ARTWORK_PATHS.buildingEconomy;
  }
  return ARTWORK_PATHS.mapCastle;
}

export function BuildingDrawer({
  empire,
  buildingId,
  now,
  onUpgradeBuilding,
  onInstantFinish,
  onTrainTroops,
  onResearchTech,
  onEmpowerDragon,
  onSwitchDragonAspect,
  onActivateDragonShout,
  onTavernSummon,
  onChooseClass,
  onHealWounded,
  onBuildWallTraps,
  onOpenTradeCenter,
}: BuildingDrawerProps) {
  const [trainBatch, setTrainBatch] = useState(20);
  const [trapBatch, setTrapBatch] = useState(10);
  const cfg = BUILDING_CONFIGS[buildingId];
  const state = empire.buildings[buildingId];
  const isUpgrading = Boolean(state.upgradingUntil && state.upgradingUntil > now);
  const remainSec =
    isUpgrading && state.upgradingUntil
      ? Math.max(1, Math.ceil((state.upgradingUntil - now) / 1000))
      : 0;

  const nextCost = getBuildingUpgradeCost(buildingId, state.level);
  const buildSeconds = getBuildingUpgradeSeconds(buildingId, state.level);
  const canAffordUpgrade =
    empire.resources.food >= nextCost.food &&
    empire.resources.timber >= nextCost.timber &&
    empire.resources.iron >= nextCost.iron &&
    empire.resources.gold >= nextCost.gold;

  const blockedByKeep =
    buildingId !== 'keep' && state.level >= empire.buildings.keep.level + 2;
  const isMaxLevel = state.level >= cfg.maxLevel;
  const instantGoldCost = Math.max(20, remainSec * 8);

  const trainableUnits: TroopType[] =
    buildingId === 'barracks'
      ? ['infantry']
      : buildingId === 'stables'
        ? ['cavalry']
        : buildingId === 'archery'
          ? ['archers', 'siege']
          : [];

  const unlockedCount = Object.values(empire.heroes).filter((h) => h.unlocked).length;
  const shoutCooldownSec =
    empire.dragon.shoutCooldownUntil > now
      ? Math.ceil((empire.dragon.shoutCooldownUntil - now) / 1000)
      : 0;

  return (
    <div className="flex flex-col">
      {/* Illustrated Building Header */}
      <div className="relative h-40 bg-[#0B0D12] shrink-0">
        <ResilientImage
          src={getBuildingArtwork(buildingId)}
          alt={cfg.name}
          className="w-full h-full object-cover"
          fallbackLabel={cfg.name}
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#10131B] via-[#10131B]/45 to-transparent" />
        <div className="absolute bottom-3 left-5 right-5 space-y-0.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-[#D4AF37] font-semibold">
              Level {state.level} · Max {cfg.maxLevel}
            </span>
            <span className="text-[#ECE6D8]/75 capitalize">{cfg.district} District</span>
          </div>
          <h2 className="font-display text-xl font-bold text-[#ECE6D8]">{cfg.name}</h2>
        </div>
      </div>

      <div className="p-5 space-y-6">
        <p className="text-xs text-[#989EA9] leading-relaxed">{cfg.description}</p>

        {/* Structural Upgrade Panel */}
        <div className="space-y-3">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-[#ECE6D8]">Structural Upgrade</span>
            <span className="font-mono-num text-[#989EA9]">Duration: {buildSeconds}s</span>
          </div>

          {isMaxLevel ? (
            <div className="p-3 rounded-lg bg-[#151A24] border border-[#D4AF37]/25 text-xs text-[#D4AF37]">
              Structure has reached Master Sovereign tier.
            </div>
          ) : isUpgrading ? (
            <div className="p-4 rounded-lg bg-[#151A24] border border-[#F59E0B]/40 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#F59E0B] font-medium">Construction in Progress</span>
                <span className="font-mono-num font-semibold text-[#ECE6D8]">{remainSec}s</span>
              </div>
              {empire.inventory.speedups > 0 && (
                <button
                  type="button"
                  onClick={() => onInstantFinish(buildingId, true)}
                  className="w-full py-2 px-4 rounded-lg bg-[#38BDF8] hover:bg-[#7DD3FC] text-[#0B0D12] text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Zap className="w-3.5 h-3.5" />
                  Use Speedup Token ({empire.inventory.speedups} owned)
                </button>
              )}
              <button
                type="button"
                onClick={() => onInstantFinish(buildingId, false)}
                disabled={empire.resources.gold < instantGoldCost}
                className="w-full py-2 px-4 rounded-lg bg-[#D4AF37] hover:bg-[#F0CF65] disabled:opacity-40 text-[#0B0D12] text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Zap className="w-3.5 h-3.5" />
                Hasten Now ({instantGoldCost} Gold)
              </button>
            </div>
          ) : (
            <div className="p-4 rounded-lg bg-[#151A24] border border-white/10 space-y-3">
              <div className="grid grid-cols-2 gap-2 text-xs font-mono-num">
                <div className="flex justify-between">
                  <span className="text-[#989EA9]">Food</span>
                  <span className={empire.resources.food >= nextCost.food ? 'text-[#ECE6D8]' : 'text-[#DC2626]'}>
                    {nextCost.food}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#989EA9]">Timber</span>
                  <span className={empire.resources.timber >= nextCost.timber ? 'text-[#ECE6D8]' : 'text-[#DC2626]'}>
                    {nextCost.timber}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#989EA9]">Iron</span>
                  <span className={empire.resources.iron >= nextCost.iron ? 'text-[#ECE6D8]' : 'text-[#DC2626]'}>
                    {nextCost.iron}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#989EA9]">Gold</span>
                  <span className={empire.resources.gold >= nextCost.gold ? 'text-[#D4AF37]' : 'text-[#DC2626]'}>
                    {nextCost.gold}
                  </span>
                </div>
              </div>

              {blockedByKeep && (
                <p className="text-[11px] text-[#F59E0B]">
                  Requires Castle Keep Level {state.level - 1} first.
                </p>
              )}

              <button
                type="button"
                onClick={() => onUpgradeBuilding(buildingId)}
                disabled={!canAffordUpgrade || blockedByKeep}
                className="w-full py-2.5 px-4 rounded-lg bg-[#D4AF37] hover:bg-[#F0CF65] disabled:opacity-40 text-[#0B0D12] text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Hammer className="w-3.5 h-3.5" />
                Upgrade to Level {state.level + 1}
              </button>
            </div>
          )}
        </div>

        {/* The Tavern: Hero Scroll Recruitment */}
        {buildingId === 'tavern' && (
          <div className="space-y-3 pt-2 border-t border-white/10">
            <div className="flex items-center justify-between text-xs">
              <h3 className="font-display text-sm font-semibold text-[#ECE6D8] flex items-center gap-1.5">
                <Beer className="w-4 h-4 text-[#D4AF37]" />
                Tavern Hero Recruitment
              </h3>
              <span className="font-mono-num text-[#38BDF8]">{empire.scrolls} Scrolls</span>
            </div>
            <p className="text-xs text-[#989EA9]">
              Summon Hero Cards &amp; rare commanders with Hard-Luck Odds ({unlockedCount}/{Object.keys(HERO_CONFIGS).length} unlocked).
            </p>
            <div className="grid grid-cols-1 gap-2">
              <button
                type="button"
                disabled={empire.scrolls < 1}
                onClick={() => onTavernSummon(true)}
                className="w-full py-2.5 px-3 rounded-lg bg-[#D4AF37] hover:bg-[#F0CF65] disabled:opacity-40 text-[#0B0D12] text-xs font-semibold transition-colors cursor-pointer"
              >
                Summon Hero (1 Recruitment Scroll)
              </button>
              <button
                type="button"
                disabled={empire.resources.gold < 350}
                onClick={() => onTavernSummon(false)}
                className="w-full py-2 px-3 rounded-lg bg-[#151A24] hover:bg-[#1C2230] disabled:opacity-40 border border-[#D4AF37]/30 text-[#ECE6D8] text-xs font-semibold transition-colors cursor-pointer"
              >
                Recruit via Bounty (350 Gold)
              </button>
            </div>
          </div>
        )}

        {/* Trade Center Shortcut */}
        {buildingId === 'tradeCenter' && (
          <div className="space-y-3 pt-2 border-t border-white/10">
            <div className="flex items-center justify-between text-xs">
              <h3 className="font-display text-sm font-semibold text-[#ECE6D8] flex items-center gap-1.5">
                <Store className="w-4 h-4 text-[#10B981]" />
                Imperial Merchant Guild
              </h3>
              <span className="font-mono-num text-[#10B981]">
                {Math.round(getTradeExchangeRatio(state.level, empire.empireClass) * 100)}% Rate
              </span>
            </div>
            <p className="text-xs text-[#989EA9]">
              Swap Food, Timber, Iron, and Gold immediately or post P2P Trade Caravans across the 1 km × 1 km realm.
            </p>
            <button
              type="button"
              onClick={onOpenTradeCenter}
              className="w-full py-2.5 px-4 rounded-lg bg-[#10B981] hover:bg-[#059669] text-[#0B0D12] text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Store className="w-3.5 h-3.5" />
              Open Trade Center Exchange
            </button>
          </div>
        )}

        {/* Citadel Hospital: Heal Wounded Troops */}
        {buildingId === 'hospital' && (
          <div className="space-y-3 pt-2 border-t border-white/10">
            <div className="flex items-center justify-between text-xs">
              <h3 className="font-display text-sm font-semibold text-[#ECE6D8] flex items-center gap-1.5">
                <HeartPulse className="w-4 h-4 text-[#10B981]" />
                Wounded Triage ({totalTroops(empire.woundedTroops)} Waiting)
              </h3>
            </div>
            <div className="space-y-2">
              {(['infantry', 'cavalry', 'archers', 'siege'] as TroopType[]).map((t) => {
                const wounded = empire.woundedTroops[t] || 0;
                return (
                  <div
                    key={t}
                    className="px-3 py-2 rounded-lg bg-[#151A24] border border-white/10 flex items-center justify-between text-xs"
                  >
                    <span className="text-[#ECE6D8]">
                      {TROOP_CONFIGS[t].name}:{' '}
                      <strong className="font-mono-num text-[#F59E0B]">{wounded}</strong>
                    </span>
                    <button
                      type="button"
                      disabled={wounded <= 0}
                      onClick={() => onHealWounded(t)}
                      className="px-2.5 py-1 rounded bg-[#10B981] hover:bg-[#059669] disabled:opacity-35 text-[#0B0D12] text-[11px] font-semibold cursor-pointer"
                    >
                      Heal
                    </button>
                  </div>
                );
              })}
            </div>
            <button
              type="button"
              disabled={totalTroops(empire.woundedTroops) <= 0}
              onClick={() => onHealWounded('all')}
              className="w-full py-2.5 px-4 rounded-lg bg-[#D4AF37] hover:bg-[#F0CF65] disabled:opacity-40 text-[#0B0D12] text-xs font-semibold cursor-pointer"
            >
              Heal All Wounded Legions
            </button>
          </div>
        )}

        {/* Watchtower: Rampart Wall Traps */}
        {buildingId === 'watchtower' && (
          <div className="space-y-3 pt-2 border-t border-white/10">
            <div className="flex items-center justify-between text-xs">
              <h3 className="font-display text-sm font-semibold text-[#ECE6D8] flex items-center gap-1.5">
                <Shield className="w-4 h-4 text-[#D4AF37]" />
                Wall Defense Traps
              </h3>
              <span className="font-mono-num text-[#989EA9]">
                {empire.wallTraps.caltrops + empire.wallTraps.fireOil + empire.wallTraps.ballistae}/
                {40 + state.level * 25}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              {[5, 10, 25].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setTrapBatch(n)}
                  className={`px-2 py-1 rounded text-[11px] font-mono-num cursor-pointer ${
                    trapBatch === n
                      ? 'bg-[#D4AF37] text-[#0B0D12] font-semibold'
                      : 'bg-[#151A24] text-[#989EA9]'
                  }`}
                >
                  +{n}
                </button>
              ))}
            </div>
            <div className="space-y-2">
              {(['caltrops', 'fireOil', 'ballistae'] as Array<keyof WallTrapBag>).map((key) => {
                const tCfg = TRAP_CONFIGS[key];
                const owned = empire.wallTraps[key];
                return (
                  <div
                    key={key}
                    className="p-3 rounded-lg bg-[#151A24] border border-white/10 space-y-1.5 text-xs"
                  >
                    <div className="flex justify-between">
                      <span className="font-semibold text-[#ECE6D8]">{tCfg.name}</span>
                      <span className="font-mono-num text-[#D4AF37]">Active: {owned}</span>
                    </div>
                    <p className="text-[11px] text-[#989EA9]">{tCfg.effect}</p>
                    <button
                      type="button"
                      onClick={() => onBuildWallTraps(key, trapBatch)}
                      className="w-full py-1.5 px-3 rounded bg-[#1C2230] hover:bg-[#D4AF37] hover:text-[#0B0D12] border border-[#D4AF37]/30 text-[#ECE6D8] text-[11px] font-semibold cursor-pointer"
                    >
                      Construct +{trapBatch} ({tCfg.cost.timber * trapBatch}T ·{' '}
                      {tCfg.cost.iron * trapBatch}I · {tCfg.cost.gold * trapBatch}G)
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Sovereign Class Guild */}
        {buildingId === 'classGuild' && (
          <div className="space-y-3 pt-2 border-t border-white/10">
            <h3 className="font-display text-sm font-semibold text-[#ECE6D8] flex items-center gap-1.5">
              <Compass className="w-4 h-4 text-[#D4AF37]" />
              Sovereign Class Specialization
            </h3>
            <div className="space-y-2">
              {(
                [
                  {
                    id: 'farmer',
                    name: 'Farmer Class',
                    perk: '+35% Resource Production & +25% Gather Yield',
                  },
                  {
                    id: 'raider',
                    name: 'Raider Class',
                    perk: '+20% Legion Combat Attack & +30% Raid Plunder',
                  },
                  {
                    id: 'trader',
                    name: 'Trader Class',
                    perk: '+40% Gold Minting & Treasury Output',
                  },
                ] as const
              ).map((cls) => {
                const active = empire.empireClass === cls.id;
                return (
                  <button
                    key={cls.id}
                    type="button"
                    onClick={() => onChooseClass(cls.id)}
                    className={`w-full p-3 rounded-lg border text-left transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#1C2230] border-[#D4AF37]'
                        : 'bg-[#151A24] border-white/10 hover:border-white/25'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#ECE6D8]">{cls.name}</span>
                      {active && <span className="text-[#10B981] font-semibold">Active</span>}
                    </div>
                    <p className="text-[11px] text-[#989EA9] mt-0.5">{cls.perk}</p>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Troop Training Panel */}
        {trainableUnits.length > 0 && (
          <div className="space-y-3 pt-2 border-t border-white/10">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-semibold text-[#ECE6D8]">
                Conscript &amp; Train
              </h3>
              <div className="flex items-center gap-1">
                {[10, 25, 50].map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => setTrainBatch(amt)}
                    className={`px-2 py-1 rounded text-[11px] font-mono-num transition-colors cursor-pointer ${
                      trainBatch === amt
                        ? 'bg-[#D4AF37] text-[#0B0D12] font-semibold'
                        : 'bg-[#151A24] text-[#989EA9] hover:text-[#ECE6D8]'
                    }`}
                  >
                    +{amt}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-3">
              {trainableUnits.map((uType) => {
                const u = TROOP_CONFIGS[uType];
                const totalCost = {
                  food: u.cost.food * trainBatch,
                  timber: u.cost.timber * trainBatch,
                  iron: u.cost.iron * trainBatch,
                  gold: u.cost.gold * trainBatch,
                };
                const canTrain =
                  empire.resources.food >= totalCost.food &&
                  empire.resources.timber >= totalCost.timber &&
                  empire.resources.iron >= totalCost.iron &&
                  empire.resources.gold >= totalCost.gold;

                return (
                  <div
                    key={uType}
                    className="p-3.5 rounded-lg bg-[#151A24] border border-white/10 space-y-2.5"
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="text-sm font-semibold text-[#ECE6D8] flex items-center gap-1.5">
                          <Swords className="w-3.5 h-3.5 text-[#D4AF37]" />
                          {u.name}
                        </div>
                        <p className="text-[11px] text-[#989EA9]">
                          {u.role} · Strong vs {u.strongAgainst}
                        </p>
                      </div>
                      <span className="font-mono-num text-xs text-[#ECE6D8]">
                        Owned: {empire.troops[uType]}
                      </span>
                    </div>

                    <div className="text-[11px] font-mono-num text-[#989EA9] flex flex-wrap gap-x-3">
                      <span>F:{totalCost.food}</span>
                      <span>T:{totalCost.timber}</span>
                      <span>I:{totalCost.iron}</span>
                      <span>G:{totalCost.gold}</span>
                    </div>

                    <button
                      type="button"
                      onClick={() => onTrainTroops(uType, trainBatch)}
                      disabled={!canTrain}
                      className="w-full py-2 px-3 rounded-lg bg-[#1C2230] hover:bg-[#D4AF37] hover:text-[#0B0D12] disabled:opacity-40 border border-[#D4AF37]/30 text-[#ECE6D8] text-xs font-semibold transition-colors cursor-pointer"
                    >
                      Train {trainBatch} {u.name}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Dragon Altar: Aspect Switching & Dragon Shouts */}
        {buildingId === 'eyrie' && (
          <div className="space-y-4 pt-2 border-t border-white/10">
            <div className="flex items-center justify-between text-xs">
              <h3 className="font-display text-sm font-semibold text-[#ECE6D8]">
                {empire.dragon.name}
              </h3>
              <span className="font-mono-num text-[#F59E0B]">
                Tier {empire.dragon.level} · {empire.crystals} Crystals
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onSwitchDragonAspect('fire')}
                className={`py-2 px-3 rounded-lg border text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
                  empire.dragon.aspect === 'fire'
                    ? 'bg-[#DC2626]/20 border-[#F59E0B] text-[#F59E0B]'
                    : 'bg-[#151A24] border-white/10 text-[#989EA9]'
                }`}
              >
                <Flame className="w-3.5 h-3.5" />
                Fire Wyrm
              </button>
              <button
                type="button"
                onClick={() => onSwitchDragonAspect('ice')}
                className={`py-2 px-3 rounded-lg border text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
                  empire.dragon.aspect === 'ice'
                    ? 'bg-[#38BDF8]/20 border-[#38BDF8] text-[#38BDF8]'
                    : 'bg-[#151A24] border-white/10 text-[#989EA9]'
                }`}
              >
                <Snowflake className="w-3.5 h-3.5" />
                Ice Wyrm
              </button>
            </div>

            {(() => {
              const dCost = getDragonEmpowerCost(empire.dragon.level);
              const canEmpower =
                empire.dragon.level < 15 &&
                empire.resources.food >= dCost.food &&
                empire.resources.timber >= dCost.timber &&
                empire.resources.iron >= dCost.iron &&
                empire.resources.gold >= dCost.gold;
              return (
                <button
                  type="button"
                  onClick={onEmpowerDragon}
                  disabled={!canEmpower}
                  className="w-full py-2.5 px-3 rounded-lg bg-[#D4AF37] hover:bg-[#F0CF65] disabled:opacity-40 text-[#0B0D12] text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Flame className="w-3.5 h-3.5" />
                  Empower Wyrm ({dCost.food}F · {dCost.iron}I · {dCost.gold}G)
                </button>
              );
            })()}

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[#ECE6D8]">Dragon Shouts (10 Crystals)</span>
                {shoutCooldownSec > 0 && (
                  <span className="font-mono-num text-[#F59E0B]">{shoutCooldownSec}s CD</span>
                )}
              </div>
              <div className="space-y-1.5">
                {(
                  [
                    { id: 'wyrmfire_fury', label: 'Wyrmfire Fury (+25% Attack · 60s)' },
                    { id: 'glacial_bastion', label: 'Glacial Bastion (+30% Defense · 60s)' },
                    { id: 'sky_terror', label: 'Sky Terror (+25% March Speed · 60s)' },
                  ] as const
                ).map((sh) => (
                  <button
                    key={sh.id}
                    type="button"
                    disabled={shoutCooldownSec > 0 || empire.crystals < 10}
                    onClick={() => onActivateDragonShout(sh.id)}
                    className="w-full py-2 px-3 rounded bg-[#151A24] hover:bg-[#1C2230] disabled:opacity-40 border border-[#D4AF37]/25 text-left text-[11px] font-medium text-[#ECE6D8] cursor-pointer"
                  >
                    {sh.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* War Academy Research Panel */}
        {buildingId === 'academy' && (
          <div className="space-y-3 pt-2 border-t border-white/10">
            <h3 className="font-display text-sm font-semibold text-[#ECE6D8]">
              Military &amp; Imperial Doctrines
            </h3>
            <div className="space-y-2.5">
              {(Object.keys(TECH_CONFIGS) as TechId[]).map((techId) => {
                const tech = TECH_CONFIGS[techId];
                const lvl = empire.research[techId] ?? 0;
                const cost = getTechCost(techId, lvl);
                const isResearching = empire.activeResearch?.techId === techId;
                const canAfford =
                  !empire.activeResearch &&
                  lvl < tech.maxLevel &&
                  empire.resources.food >= cost.food &&
                  empire.resources.timber >= cost.timber &&
                  empire.resources.iron >= cost.iron &&
                  empire.resources.gold >= cost.gold;

                return (
                  <div
                    key={techId}
                    className="p-3 rounded-lg bg-[#151A24] border border-white/10 space-y-2"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#ECE6D8] flex items-center gap-1.5">
                        <Shield className="w-3.5 h-3.5 text-[#D4AF37]" />
                        {tech.name}
                      </span>
                      <span className="font-mono-num text-[#D4AF37]">
                        Lv.{lvl}/{tech.maxLevel}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#989EA9]">{tech.effectText}</p>
                    {lvl < tech.maxLevel && (
                      <button
                        type="button"
                        onClick={() => onResearchTech(techId)}
                        disabled={!canAfford}
                        className="w-full py-1.5 px-3 rounded bg-[#1C2230] hover:bg-[#D4AF37] hover:text-[#0B0D12] disabled:opacity-40 border border-[#D4AF37]/30 text-[#ECE6D8] text-[11px] font-semibold transition-colors cursor-pointer"
                      >
                        {isResearching
                          ? 'Researching...'
                          : `Research (${cost.food}F · ${cost.timber}T · ${cost.iron}I · ${cost.gold}G)`}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
