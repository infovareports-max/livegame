import {
  Anvil,
  Award,
  Beer,
  BookOpen,
  Brain,
  Castle,
  Clock,
  Coins,
  Compass,
  Cpu,
  Crosshair,
  Eye,
  Flame,
  Gem,
  HeartPulse,
  Shield,
  Store,
  Swords,
  Trees,
  Users,
  Wheat,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  BUILDING_CONFIGS,
  BuildingId,
  DAILY_QUESTS,
  DragonAspect,
  DragonShoutType,
  Empire,
  EmpireClass,
  getDailyDateKey,
  SOVEREIGN_QUESTS,
  TECH_CONFIGS,
  totalTroops,
  TroopType,
  WallTrapBag,
} from '../shared/gameTypes';
import { BuildingDrawer } from './BuildingDrawer';
import { Citadel3DScene } from './citadel3d/Citadel3DScene';

interface CitadelViewProps {
  empire: Empire;
  onUpgradeBuilding: (id: BuildingId) => void;
  onInstantFinish: (id: BuildingId, useSpeedup?: boolean) => void;
  onMoveBuilding: (id: BuildingId, gx: number, gy: number) => void;
  onResetBuildingLayout: () => void;
  onTrainTroops: (troopType: TroopType, count: number) => void;
  onResearchTech: (techId: keyof typeof TECH_CONFIGS) => void;
  onEmpowerDragon: () => void;
  onSwitchDragonAspect: (aspect: DragonAspect) => void;
  onActivateDragonShout: (shout: DragonShoutType) => void;
  onTavernSummon: (useScroll: boolean) => void;
  onChooseClass: (empireClass: EmpireClass) => void;
  onToggleAutoPilot: (enabled: boolean) => void;
  onHealWounded: (troopType: TroopType | 'all') => void;
  onBuildWallTraps: (trapType: keyof WallTrapBag, count: number) => void;
  onActivateShield: (duration: '8h' | '24h', useInventory: boolean) => void;
  onOpenStore: () => void;
  onOpenTradeCenter: () => void;
  onOpenAiAdvisor: () => void;
  onOpenQuests: () => void;
  onGoToMap: () => void;
}

const BUILDING_ICONS: Record<BuildingId, typeof Castle> = {
  keep: Castle,
  eyrie: Flame,
  tavern: Beer,
  academy: BookOpen,
  classGuild: Compass,
  allianceHall: Users,
  watchtower: Eye,
  tradeCenter: Store,
  hospital: HeartPulse,
  barracks: Shield,
  stables: Swords,
  archery: Crosshair,
  granary: Wheat,
  lumberyard: Trees,
  foundry: Anvil,
  treasury: Coins,
};

const ALL_BUILDINGS = Object.keys(BUILDING_CONFIGS) as BuildingId[];

export function CitadelView({
  empire,
  onUpgradeBuilding,
  onInstantFinish,
  onMoveBuilding,
  onResetBuildingLayout,
  onTrainTroops,
  onResearchTech,
  onEmpowerDragon,
  onSwitchDragonAspect,
  onActivateDragonShout,
  onTavernSummon,
  onChooseClass,
  onToggleAutoPilot,
  onHealWounded,
  onBuildWallTraps,
  onActivateShield,
  onOpenStore,
  onOpenTradeCenter,
  onOpenAiAdvisor,
  onOpenQuests,
  onGoToMap,
}: CitadelViewProps) {
  const [selectedBuilding, setSelectedBuilding] = useState<BuildingId>('keep');
  const [filter, setFilter] = useState<'all' | 'core' | 'military' | 'economy'>('all');
  const [arrangeMode, setArrangeMode] = useState(false);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, []);

  const wallPct = Math.round((empire.wallHp / Math.max(1, empire.maxWallHp)) * 100);
  const unlockedHeroCount = Object.values(empire.heroes).filter((h) => h.unlocked).length;

  const claimableCampaignCount = SOVEREIGN_QUESTS.filter((q) => {
    if (empire.claimedQuests.includes(q.id)) return false;
    if (q.id === 'q_keep_2') return empire.buildings.keep.level >= 2;
    if (q.id === 'q_class') return empire.empireClass !== 'none';
    if (q.id === 'q_army_400') return totalTroops(empire.troops) >= 400;
    if (q.id === 'q_dragon_2') return empire.dragon.level >= 2;
    if (q.id === 'q_heroes_3') return unlockedHeroCount >= 3;
    return false;
  }).length;

  const todayKey = getDailyDateKey();
  const dq = empire.dailyQuests?.dateKey === todayKey ? empire.dailyQuests : null;
  const claimableDailyCount = dq
    ? DAILY_QUESTS.filter((q) => !dq.claimedIds.includes(q.id) && (dq[q.metric] ?? 0) >= q.target).length
    : 0;
  const totalReadyQuests = claimableCampaignCount + claimableDailyCount;

  const filteredBuildings = ALL_BUILDINGS.filter(
    (bId) => filter === 'all' || BUILDING_CONFIGS[bId].district === filter
  );

  const selectBuilding = (bId: BuildingId, scrollOnMobile = true) => {
    setSelectedBuilding(bId);
    if (scrollOnMobile && typeof window !== 'undefined' && window.innerWidth < 1024) {
      document.getElementById('citadel-inspector')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-y-auto lg:overflow-hidden">
      {/* Main Inside-Castle 3D City Builder View */}
      <div className="lg:flex-1 lg:overflow-y-auto p-3 sm:p-4 md:p-5 space-y-4 sm:space-y-5 bg-[#0B0D12]">
        {/* Top Citadel Control Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-lg sm:text-xl md:text-2xl font-bold text-[#ECE6D8]">
              {empire.name}&apos;s 3D Inner Citadel
            </h1>
            <p className="text-xs text-[#989EA9]">
              Keep Lv.{empire.buildings.keep.level} · Walls {Math.round(empire.wallHp)}/{empire.maxWallHp} ({wallPct}%) ·{' '}
              <span className="text-[#D4AF37]">
                {empire.dragon.name} Tier {empire.dragon.level}
              </span>
              {empire.dragon.activeShout && (
                <span className="text-[#10B981]"> · {empire.dragon.activeShout.label}</span>
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onOpenStore}
              className="px-3 py-2 rounded-lg bg-[#0C2538] hover:bg-[#133652] border border-[#38BDF8]/40 text-xs font-medium text-[#7DD3FC] flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Gem className="w-3.5 h-3.5" />
              Store ({Math.floor(empire.diamonds).toLocaleString()} ♦)
            </button>
            <button
              type="button"
              onClick={() => onActivateShield('8h', empire.inventory.shields8h > 0)}
              className="px-3 py-2 rounded-lg bg-[#151A24] hover:bg-[#1C2230] border border-[#38BDF8]/35 text-xs font-medium text-[#ECE6D8] flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Shield className="w-3.5 h-3.5 text-[#38BDF8]" />
              {empire.shieldUntil > now ? 'Extend Shield' : 'Raise Shield'}
            </button>
            <button
              type="button"
              onClick={onOpenAiAdvisor}
              className="px-3 py-2 rounded-lg bg-[#151A24] hover:bg-[#1C2230] border border-[#38BDF8]/35 text-xs font-medium text-[#38BDF8] flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Brain className="w-3.5 h-3.5" />
              AI Tactician
            </button>
            <button
              type="button"
              onClick={onOpenQuests}
              className={`px-3.5 py-2 rounded-lg border text-xs font-medium flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                totalReadyQuests > 0
                  ? 'bg-[#10B981]/15 border-[#10B981]/60 text-[#10B981]'
                  : 'bg-[#151A24] hover:bg-[#1C2230] border-[#D4AF37]/35 text-[#ECE6D8]'
              }`}
            >
              <Award className="w-3.5 h-3.5 text-[#D4AF37]" />
              Daily &amp; Quests {totalReadyQuests > 0 && `(${totalReadyQuests} Ready)`}
            </button>
            <button
              type="button"
              onClick={onGoToMap}
              className="px-4 py-2 rounded-lg bg-[#D4AF37] hover:bg-[#F0CF65] text-[#0B0D12] text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
            >
              3D World Map
            </button>
          </div>
        </div>

        {/* Admin Citadel Autonomous Control Banner */}
        {empire.isAdminEmpire && (
          <div className="px-4 py-3 rounded-xl bg-[#151A24] border border-[#10B981]/35 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2.5 min-w-0">
              <Cpu className={`w-4 h-4 shrink-0 ${empire.autoPilot ? 'text-[#10B981]' : 'text-[#989EA9]'}`} />
              <div className="min-w-0">
                <div className="font-semibold text-[#ECE6D8]">
                  Sovereign Admin Citadel Automation:{' '}
                  <span className={empire.autoPilot ? 'text-[#10B981]' : 'text-[#989EA9]'}>
                    {empire.autoPilot ? 'ACTIVE' : 'PAUSED'}
                  </span>
                </div>
                <p className="text-[11px] text-[#989EA9] truncate">
                  {empire.lastAutoAction || 'Auto-upgrades, research, defense training & gathering'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onToggleAutoPilot(!empire.autoPilot)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                empire.autoPilot
                  ? 'bg-[#10B981]/20 border border-[#10B981]/50 text-[#10B981]'
                  : 'bg-[#0B0D12] border border-white/15 text-[#ECE6D8]'
              }`}
            >
              {empire.autoPilot ? 'Pause Auto-Pilot' : 'Enable Auto-Pilot'}
            </button>
          </div>
        )}

        {/* Interactive 3D Citadel City Builder Viewport */}
        <Citadel3DScene
          empire={empire}
          selectedBuilding={selectedBuilding}
          arrangeMode={arrangeMode}
          onToggleArrangeMode={() => setArrangeMode((v) => !v)}
          onSelectBuilding={(bId) => selectBuilding(bId, !arrangeMode)}
          onMoveBuilding={(bId, gx, gy) => onMoveBuilding(bId, gx, gy)}
          onResetLayout={onResetBuildingLayout}
        />

        {/* Active Research Banner */}
        {empire.activeResearch && (
          <div className="px-4 py-2.5 rounded-lg bg-[#151A24] border border-[#D4AF37]/30 flex items-center justify-between gap-4 text-xs">
            <div className="flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-[#D4AF37]" />
              <span className="text-[#ECE6D8]">
                War Academy researching{' '}
                <strong>{TECH_CONFIGS[empire.activeResearch.techId].name}</strong>
              </span>
            </div>
            <span className="font-mono-num text-[#D4AF37] font-semibold">
              {Math.max(0, Math.ceil((empire.activeResearch.finishAt - now) / 1000))}s remaining
            </span>
          </div>
        )}

        {/* Quick-Jump Structure Directory */}
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-sm font-semibold text-[#ECE6D8]">
              Citadel Structures Directory
            </h2>
            <div className="flex items-center gap-1 p-0.5 rounded-lg bg-[#151A24] border border-white/10">
              {(['all', 'core', 'military', 'economy'] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setFilter(cat)}
                  className={`px-2.5 py-1 rounded text-[11px] font-medium capitalize transition-colors cursor-pointer ${
                    filter === cat ? 'bg-[#D4AF37] text-[#0B0D12]' : 'text-[#989EA9] hover:text-[#ECE6D8]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-2.5">
            {filteredBuildings.map((bId) => {
              const cfg = BUILDING_CONFIGS[bId];
              const state = empire.buildings[bId];
              const Icon = BUILDING_ICONS[bId];
              const isSelected = selectedBuilding === bId;
              const isUpgrading = Boolean(state.upgradingUntil && state.upgradingUntil > now);
              const remainSec =
                isUpgrading && state.upgradingUntil
                  ? Math.max(0, Math.ceil((state.upgradingUntil - now) / 1000))
                  : 0;

              return (
                <button
                  key={bId}
                  type="button"
                  onClick={() => selectBuilding(bId)}
                  className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#1C2230] border-[#D4AF37]'
                      : 'bg-[#151A24] border-white/10 hover:border-[#D4AF37]/45'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <Icon className="w-4 h-4 text-[#D4AF37] shrink-0" />
                      <span className="text-xs font-semibold text-[#ECE6D8] truncate">
                        {cfg.name}
                      </span>
                    </div>
                    {isUpgrading ? (
                      <span className="text-[11px] font-mono-num text-[#F59E0B] flex items-center gap-0.5 shrink-0">
                        <Clock className="w-3 h-3" /> {remainSec}s
                      </span>
                    ) : (
                      <span className="text-[11px] font-mono-num text-[#D4AF37] shrink-0">
                        Lv.{state.level}
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      </div>

      {/* Right Contextual Building Inspection Drawer */}
      <aside
        id="citadel-inspector"
        className="w-full lg:w-[400px] border-t lg:border-t-0 lg:border-l border-white/10 bg-[#10131B] lg:overflow-y-auto shrink-0"
      >
        <BuildingDrawer
          empire={empire}
          buildingId={selectedBuilding}
          now={now}
          onUpgradeBuilding={onUpgradeBuilding}
          onInstantFinish={onInstantFinish}
          onTrainTroops={onTrainTroops}
          onResearchTech={onResearchTech}
          onEmpowerDragon={onEmpowerDragon}
          onSwitchDragonAspect={onSwitchDragonAspect}
          onActivateDragonShout={onActivateDragonShout}
          onTavernSummon={onTavernSummon}
          onChooseClass={onChooseClass}
          onHealWounded={onHealWounded}
          onBuildWallTraps={onBuildWallTraps}
          onOpenTradeCenter={onOpenTradeCenter}
        />
      </aside>
    </div>
  );
}
