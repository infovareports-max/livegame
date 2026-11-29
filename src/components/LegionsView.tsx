import {
  Beer,
  Box,
  Flame,
  Layers,
  Lock,
  ScrollText,
  Shield,
  Snowflake,
  Sparkles,
  Star,
  Swords,
  TrendingUp,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  ARTWORK_PATHS,
  DragonAspect,
  DragonShoutType,
  Empire,
  getDragonEmpowerCost,
  getGearCraftCost,
  getHeroStarPromoteCost,
  getHeroUpgradeCost,
  HARD_SUMMON_ODDS,
  HERO_CONFIGS,
  HeroId,
  HeroRarity,
  TAVERN_PITY_LIMIT,
  TavernSummonResult,
  TROOP_CONFIGS,
  TroopType,
} from '../shared/gameTypes';
import { HeroModelCanvas } from './hero3d/HeroModelCanvas';
import { ResilientImage } from './ResilientImage';

interface LegionsViewProps {
  empire: Empire;
  onRecruitHero: (heroId: HeroId) => void;
  onUnlockHeroByCards: (heroId: HeroId) => void;
  onPromoteHeroStar: (heroId: HeroId) => void;
  onUpgradeHero: (heroId: HeroId) => void;
  onTavernSummon: (useScroll: boolean) => void;
  summonResult?: TavernSummonResult | null;
  onDismissSummonResult?: () => void;
  onEmpowerDragon: () => void;
  onSwitchDragonAspect: (aspect: DragonAspect) => void;
  onActivateDragonShout: (shout: DragonShoutType) => void;
  onCraftGear: (slot: 'weapon' | 'armor' | 'relic') => void;
}

const HERO_IDS: HeroId[] = [
  'lyra',
  'evelyn',
  'seraphina',
  'rozen',
  'beastQueen',
  'aldric',
  'cael',
  'blackPrince',
  'lionheart',
  'immortal',
  'ignis',
];

const TROOP_IDS: TroopType[] = ['infantry', 'cavalry', 'archers', 'siege'];

const RARITY_COLORS: Record<HeroRarity, string> = {
  Legendary: 'text-[#F59E0B]',
  Epic: 'text-[#C084FC]',
  Rare: 'text-[#38BDF8]',
};

const SHOUTS: Array<{
  id: DragonShoutType;
  label: string;
  desc: string;
  cost: number;
}> = [
  {
    id: 'wyrmfire_fury',
    label: 'Wyrmfire Fury',
    desc: '+25% Legion Attack (120s)',
    cost: 15,
  },
  {
    id: 'glacial_bastion',
    label: 'Glacial Bastion',
    desc: '+30% Defense & Wall Armor (120s)',
    cost: 15,
  },
  {
    id: 'sky_terror',
    label: 'Sky Terror',
    desc: '+35% March Speed (120s)',
    cost: 15,
  },
];

export function LegionsView({
  empire,
  onRecruitHero,
  onUnlockHeroByCards,
  onPromoteHeroStar,
  onUpgradeHero,
  onTavernSummon,
  summonResult = null,
  onDismissSummonResult,
  onEmpowerDragon,
  onSwitchDragonAspect,
  onActivateDragonShout,
  onCraftGear,
}: LegionsViewProps) {
  const [rarityFilter, setRarityFilter] = useState<'All' | HeroRarity>('All');
  const [genderFilter, setGenderFilter] = useState<'All' | 'female' | 'male'>('All');
  const [selectedHeroId, setSelectedHeroId] = useState<HeroId>('lyra');
  const [skillCastNonce, setSkillCastNonce] = useState(0);
  const [showOddsPanel, setShowOddsPanel] = useState(false);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, []);

  const dragonCost = getDragonEmpowerCost(empire.dragon.level);
  const canEmpowerDragon =
    empire.dragon.level < 15 &&
    empire.resources.food >= dragonCost.food &&
    empire.resources.timber >= dragonCost.timber &&
    empire.resources.iron >= dragonCost.iron &&
    empire.resources.gold >= dragonCost.gold;

  const unlockedCount = HERO_IDS.filter((id) => empire.heroes[id]?.unlocked).length;
  const filteredHeroes = HERO_IDS.filter((id) => {
    const cfg = HERO_CONFIGS[id];
    const matchRarity = rarityFilter === 'All' || cfg.rarity === rarityFilter;
    const matchGender = genderFilter === 'All' || cfg.gender === genderFilter;
    return matchRarity && matchGender;
  });

  const shoutActiveSec =
    empire.dragon.activeShout && empire.dragon.activeShout.expiresAt > now
      ? Math.ceil((empire.dragon.activeShout.expiresAt - now) / 1000)
      : 0;
  const shoutCooldownSec =
    empire.dragon.shoutCooldownUntil > now
      ? Math.ceil((empire.dragon.shoutCooldownUntil - now) / 1000)
      : 0;

  const showcaseCfg = HERO_CONFIGS[selectedHeroId];
  const showcaseState = empire.heroes[selectedHeroId] ?? {
    id: selectedHeroId,
    unlocked: false,
    level: 1,
    xp: 0,
    cards: 0,
    stars: 1,
    assignedMarchId: null,
  };
  const showcaseCards = showcaseState.cards ?? 0;
  const showcaseStars = showcaseState.stars ?? 1;
  const showcaseStarCost = getHeroStarPromoteCost(showcaseStars);
  const pityCount = empire.tavernPity ?? 0;

  return (
    <div className="flex-1 overflow-y-auto p-4 md:p-8 max-w-7xl mx-auto w-full space-y-8">
      {/* Hero Commanders & Tavern Summon Header */}
      <section className="space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-white/10 pb-4">
          <div>
            <h1 className="font-display text-2xl font-bold text-[#ECE6D8]">
              Ice &amp; Fire Hero Council &amp; War Wyrm
            </h1>
            <p className="text-xs text-[#989EA9] mt-0.5">
              Collect Hero Cards from Quests, World Bosses, and Hard-Luck Tavern Summons to unlock heroes and ascend Star Ranks.
            </p>
          </div>

          {/* Tavern Summon & Wisdom Medals Quick Bar */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="px-3 py-1.5 rounded-lg bg-[#151A24] border border-white/10 text-xs font-mono-num flex flex-wrap items-center gap-3">
              <span className="text-[#989EA9]">
                Heroes:{' '}
                <strong className="text-[#D4AF37]">
                  {unlockedCount}/{HERO_IDS.length}
                </strong>
              </span>
              <span aria-hidden="true" className="text-white/20">
                |
              </span>
              <span className="text-[#989EA9]">
                Scrolls: <strong className="text-[#ECE6D8]">{empire.scrolls}</strong>
              </span>
              <span aria-hidden="true" className="text-white/20">
                |
              </span>
              <span className="text-[#989EA9]">
                Medals: <strong className="text-[#F0CF65]">{empire.medals}</strong>
              </span>
              <span aria-hidden="true" className="text-white/20">
                |
              </span>
              <span className="text-[#989EA9]" title="Guaranteed Hero Unlock or Legendary/Epic Card Drop on 12th pull">
                Pity: <strong className="text-[#C084FC]">{pityCount}/{TAVERN_PITY_LIMIT}</strong>
              </span>
            </div>

            <button
              type="button"
              onClick={() => onTavernSummon(true)}
              disabled={empire.scrolls < 1}
              className="px-3.5 py-2 rounded-lg bg-[#D4AF37] hover:bg-[#F0CF65] disabled:opacity-40 text-[#0B0D12] text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
            >
              <ScrollText className="w-3.5 h-3.5" />
              Tavern Summon (1 Scroll)
            </button>
            <button
              type="button"
              onClick={() => onTavernSummon(false)}
              disabled={empire.resources.gold < 350}
              className="px-3.5 py-2 rounded-lg bg-[#151A24] hover:bg-[#1C2230] disabled:opacity-40 border border-[#D4AF37]/35 text-[#ECE6D8] text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Beer className="w-3.5 h-3.5 text-[#D4AF37]" />
              Summon (350G)
            </button>
            <button
              type="button"
              onClick={() => setShowOddsPanel((v) => !v)}
              className="px-3 py-2 rounded-lg bg-[#151A24] border border-white/10 hover:border-[#C084FC]/50 text-xs text-[#C084FC] font-semibold cursor-pointer"
            >
              {showOddsPanel ? 'Hide Odds' : 'Hard-Luck Odds'}
            </button>
          </div>
        </div>

        {/* Hard-Luck Summon Odds Disclosure Table */}
        {showOddsPanel && (
          <div className="p-4 rounded-xl bg-[#151A24] border border-[#C084FC]/35 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-[#ECE6D8]">
                Cryptographic Tavern Summon Odds (Hard Luck · Server RNG)
              </span>
              <span className="font-mono-num text-[#C084FC]">
                Pity Guarantee at {TAVERN_PITY_LIMIT} Pulls ({pityCount}/{TAVERN_PITY_LIMIT})
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {HARD_SUMMON_ODDS.map((row) => (
                <div
                  key={row.label}
                  className="px-3 py-2 rounded-lg bg-[#0B0D12] border border-white/10 flex items-center justify-between text-xs"
                >
                  <div>
                    <div className={`font-semibold ${RARITY_COLORS[row.rarity]}`}>{row.label}</div>
                    <div className="text-[11px] text-[#989EA9]">{row.detail}</div>
                  </div>
                  <span className="font-mono-num font-bold text-[#ECE6D8]">
                    {row.chancePct.toFixed(1)}%
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Filter Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5">
              {(['All', 'Legendary', 'Epic', 'Rare'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setRarityFilter(tab)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                    rarityFilter === tab
                      ? 'bg-[#D4AF37] text-[#0B0D12] font-semibold'
                      : 'bg-[#151A24] text-[#989EA9] border border-white/10 hover:text-[#ECE6D8]'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>
            <span aria-hidden="true" className="text-white/20 hidden sm:inline">
              |
            </span>
            <div className="flex items-center gap-1.5">
              {(
                [
                  { id: 'All', label: 'All Heroes' },
                  { id: 'female', label: 'Heroines (5)' },
                  { id: 'male', label: 'Warriors (6)' },
                ] as const
              ).map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setGenderFilter(g.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                    genderFilter === g.id
                      ? 'bg-[#C084FC] text-[#0B0D12] font-semibold'
                      : 'bg-[#151A24] text-[#989EA9] border border-white/10 hover:text-[#ECE6D8]'
                  }`}
                >
                  {g.label}
                </button>
              ))}
            </div>
          </div>
          <span className="text-xs text-[#989EA9]">
            Keep Level:{' '}
            <strong className="font-mono-num text-[#ECE6D8]">Lv.{empire.buildings.keep.level}</strong>
          </span>
        </div>

        {/* Interactive 3D Hero Showcase & Card Ascension Panel */}
        <div className="rounded-xl bg-[#151A24] border border-[#D4AF37]/35 p-4 grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
          <div className="lg:col-span-6">
            <HeroModelCanvas
              heroId={selectedHeroId}
              unlocked={showcaseState.unlocked}
              stars={showcaseStars}
              skillCastNonce={skillCastNonce}
              onTriggerSkill={() => setSkillCastNonce((n) => n + 1)}
            />
          </div>

          <div className="lg:col-span-6 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-2 border-b border-white/10 pb-3">
              <div>
                <div className="flex items-center gap-2 text-xs font-semibold">
                  <span className={RARITY_COLORS[showcaseCfg.rarity]}>{showcaseCfg.rarity}</span>
                  <span className="text-white/25">·</span>
                  <span className="text-[#ECE6D8]">
                    {showcaseCfg.gender === 'female' ? 'Animated 3D Heroine' : 'Animated 3D Warrior'}
                  </span>
                </div>
                <h2 className="font-display text-2xl font-bold text-[#ECE6D8] mt-0.5">
                  {showcaseCfg.name}
                </h2>
                <p className="text-xs text-[#D4AF37]">{showcaseCfg.title}</p>
              </div>

              <div className="text-right font-mono-num text-xs">
                <div className="text-[#F0CF65] font-bold">
                  {showcaseState.unlocked
                    ? `Lv.${showcaseState.level} · ${'★'.repeat(showcaseStars)}`
                    : 'Locked'}
                </div>
                <div className="text-[#989EA9]">{showcaseCfg.skillRange} Range</div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-lg bg-[#0B0D12] border border-white/10 space-y-1">
                <div className="text-[#989EA9]">Combat Specialty</div>
                <div className="text-[#ECE6D8] font-semibold">{showcaseCfg.specialty}</div>
              </div>
              <div className="p-3 rounded-lg bg-[#0B0D12] border border-white/10 space-y-1">
                <div className="text-[#989EA9]">Passive Aura</div>
                <div className="text-[#10B981] font-semibold">{showcaseCfg.passiveBonus}</div>
              </div>
            </div>

            <div className="p-3 rounded-lg bg-[#0B0D12] border border-[#D4AF37]/25 space-y-1.5">
              <div className="flex items-center justify-between text-xs font-semibold text-[#D4AF37]">
                <span>{showcaseCfg.skillName}</span>
                <span className="font-mono-num">{showcaseCfg.skillCooldownSeconds}s Cooldown</span>
              </div>
              <p className="text-xs text-[#989EA9] leading-relaxed">
                {showcaseCfg.skillDescription}
              </p>
            </div>

            {/* Hero Card Unlock & Star Ascension */}
            <div className="p-3.5 rounded-lg bg-[#0B0D12] border border-white/10 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[#ECE6D8] flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-[#38BDF8]" />
                  {showcaseState.unlocked
                    ? showcaseStars >= 5
                      ? 'Max Star Ascension Reached (5★)'
                      : `Next Star Rank (${showcaseStars + 1}★)`
                    : 'Hero Card Unlock Progress'}
                </span>
                <span className="font-mono-num text-[#38BDF8] font-semibold">
                  {showcaseState.unlocked
                    ? showcaseStars >= 5
                      ? `${showcaseCards} Extra Cards`
                      : `${showcaseCards}/${showcaseStarCost.cards} Cards · ${empire.medals}/${showcaseStarCost.medals} Medals`
                    : `${showcaseCards}/${showcaseCfg.cardCost} Cards`}
                </span>
              </div>

              <div className="w-full h-2 rounded-full bg-[#151A24] overflow-hidden">
                <div
                  className="h-full bg-[#38BDF8] transition-all"
                  style={{
                    width: `${Math.min(
                      100,
                      Math.round(
                        (showcaseCards /
                          Math.max(
                            1,
                            showcaseState.unlocked ? showcaseStarCost.cards : showcaseCfg.cardCost
                          )) *
                          100
                      )
                    )}%`,
                  }}
                />
              </div>

              <div className="flex flex-wrap gap-2">
                {!showcaseState.unlocked ? (
                  <button
                    type="button"
                    disabled={showcaseCards < showcaseCfg.cardCost}
                    onClick={() => onUnlockHeroByCards(selectedHeroId)}
                    className="flex-1 py-2 px-3 rounded-lg bg-[#D4AF37] hover:bg-[#F0CF65] disabled:opacity-40 text-[#0B0D12] text-xs font-semibold cursor-pointer"
                  >
                    {showcaseCards >= showcaseCfg.cardCost
                      ? `Unlock Hero (${showcaseCfg.cardCost} Cards)`
                      : `Collect ${showcaseCfg.cardCost - showcaseCards} More Cards`}
                  </button>
                ) : (
                  showcaseStars < 5 && (
                    <button
                      type="button"
                      disabled={
                        showcaseCards < showcaseStarCost.cards ||
                        empire.medals < showcaseStarCost.medals
                      }
                      onClick={() => onPromoteHeroStar(selectedHeroId)}
                      className="flex-1 py-2 px-3 rounded-lg bg-[#C084FC] hover:bg-[#D8B4FE] disabled:opacity-40 text-[#0B0D12] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Star className="w-3.5 h-3.5" />
                      Ascend {showcaseStars + 1}★ ({showcaseStarCost.cards} Cards · {showcaseStarCost.medals} Medals)
                    </button>
                  )
                )}
              </div>
            </div>
          </div>
        </div>

        {/* War Wyrm Featured Panel */}
        <div className="rounded-xl bg-[#151A24] border border-[#D4AF37]/40 overflow-hidden grid grid-cols-1 lg:grid-cols-12">
          <div className="lg:col-span-4 relative min-h-[220px] bg-[#0B0D12]">
            <ResilientImage
              src={ARTWORK_PATHS.warDragon}
              alt={empire.dragon.name}
              className="w-full h-full object-cover"
              fallbackLabel="Obsidian Wyrm"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#151A24] via-[#151A24]/30 to-transparent lg:bg-gradient-to-r lg:from-transparent lg:to-[#151A24]" />
            <div className="absolute bottom-3 left-4 right-4 flex items-end justify-between">
              <div>
                <p
                  className={`text-[11px] font-semibold ${
                    empire.dragon.aspect === 'ice' ? 'text-[#38BDF8]' : 'text-[#F59E0B]'
                  }`}
                >
                  {empire.dragon.aspect === 'ice' ? 'Glacial Frost Aspect' : 'Volcanic Fire Aspect'}
                </p>
                <h2 className="font-display text-xl font-bold text-[#ECE6D8]">
                  {empire.dragon.name}
                </h2>
              </div>
              <span className="font-mono-num text-xs font-semibold text-[#F0CF65]">
                Tier {empire.dragon.level}
              </span>
            </div>
          </div>

          <div className="lg:col-span-8 p-5 flex flex-col justify-between gap-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Breath & Aspect Switcher */}
              <div className="space-y-3">
                <div className="flex justify-between text-xs">
                  <span className="text-[#989EA9]">Wyrm Breath Fury</span>
                  <span className="font-mono-num text-[#F59E0B]">
                    {Math.round(empire.dragon.breathCharge)}%
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-[#0B0D12] overflow-hidden">
                  <div
                    className={`h-full transition-all ${
                      empire.dragon.aspect === 'ice' ? 'bg-[#38BDF8]' : 'bg-[#F59E0B]'
                    }`}
                    style={{ width: `${Math.round(empire.dragon.breathCharge)}%` }}
                  />
                </div>
                <p className="text-xs text-[#989EA9] leading-relaxed">
                  Grants +{empire.dragon.level * 8}% Legion Combat Power.{' '}
                  {empire.dragon.aspect === 'fire'
                    ? 'Fire Wyrm boosts Attack & Siege Fury.'
                    : 'Ice Wyrm boosts Defense & Glacial Armor.'}
                </p>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => onSwitchDragonAspect('fire')}
                    className={`py-2 px-3 rounded-lg border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                      empire.dragon.aspect === 'fire'
                        ? 'bg-[#F59E0B]/20 border-[#F59E0B] text-[#F59E0B]'
                        : 'bg-[#0B0D12] border-white/10 text-[#989EA9] hover:text-[#ECE6D8]'
                    }`}
                  >
                    <Flame className="w-3.5 h-3.5" />
                    Fire Wyrm
                  </button>
                  <button
                    type="button"
                    onClick={() => onSwitchDragonAspect('ice')}
                    className={`py-2 px-3 rounded-lg border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                      empire.dragon.aspect === 'ice'
                        ? 'bg-[#38BDF8]/20 border-[#38BDF8] text-[#38BDF8]'
                        : 'bg-[#0B0D12] border-white/10 text-[#989EA9] hover:text-[#ECE6D8]'
                    }`}
                  >
                    <Snowflake className="w-3.5 h-3.5" />
                    Ice Wyrm
                  </button>
                </div>
              </div>

              {/* Dragon Shouts & Empower */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#ECE6D8]">Dragon Shouts</span>
                  <span className="font-mono-num text-[#38BDF8]">
                    Crystals: {empire.crystals}
                  </span>
                </div>
                {shoutActiveSec > 0 && empire.dragon.activeShout && (
                  <div className="px-2.5 py-1.5 rounded bg-[#10B981]/15 border border-[#10B981]/40 text-[11px] text-[#10B981] font-mono-num">
                    Active: {empire.dragon.activeShout.label} ({shoutActiveSec}s)
                  </div>
                )}
                <div className="space-y-1.5">
                  {SHOUTS.map((sh) => (
                    <button
                      key={sh.id}
                      type="button"
                      disabled={empire.crystals < sh.cost || shoutCooldownSec > 0}
                      onClick={() => onActivateDragonShout(sh.id)}
                      className="w-full px-3 py-1.5 rounded-lg bg-[#0B0D12] hover:bg-[#1C2230] disabled:opacity-40 border border-white/10 flex items-center justify-between text-left text-[11px] transition-colors cursor-pointer"
                    >
                      <div>
                        <span className="font-semibold text-[#ECE6D8]">{sh.label}</span>
                        <span className="text-[#989EA9] ml-1.5">· {sh.desc}</span>
                      </div>
                      <span className="font-mono-num text-[#38BDF8] shrink-0">
                        {shoutCooldownSec > 0 ? `${shoutCooldownSec}s` : `${sh.cost}C`}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="pt-2 border-t border-white/10 flex justify-end">
              <button
                type="button"
                onClick={onEmpowerDragon}
                disabled={!canEmpowerDragon}
                className="py-2 px-5 rounded-lg bg-[#D4AF37] hover:bg-[#F0CF65] disabled:opacity-40 text-[#0B0D12] text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {empire.dragon.level >= 15
                  ? 'Elder Sovereign Tier'
                  : `Empower Wyrm (${dragonCost.food}F · ${dragonCost.iron}I · ${dragonCost.gold}G)`}
              </button>
            </div>
          </div>
        </div>

        {/* 11-Hero Ice & Fire Roster Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredHeroes.map((heroId) => {
            const cfg = HERO_CONFIGS[heroId];
            const state = empire.heroes[heroId] ?? {
              id: heroId,
              unlocked: false,
              level: 1,
              xp: 0,
              cards: 0,
              stars: 1,
              assignedMarchId: null,
            };
            const cardsOwned = state.cards ?? 0;
            const stars = state.stars ?? 1;
            const starCost = getHeroStarPromoteCost(stars);
            const upCost = getHeroUpgradeCost(state.level);
            const keepMet = empire.buildings.keep.level >= cfg.unlockKeepLevel;
            const cardsMet = cardsOwned >= cfg.cardCost;
            const hasRecruitRes =
              empire.resources.food >= cfg.recruitCost.food &&
              empire.resources.timber >= cfg.recruitCost.timber &&
              empire.resources.iron >= cfg.recruitCost.iron &&
              empire.resources.gold >= cfg.recruitCost.gold;
            const canRecruit = !state.unlocked && keepMet && cardsMet && hasRecruitRes;
            const canUnlockCards = !state.unlocked && cardsMet;
            const canPromoteStar =
              state.unlocked &&
              stars < 5 &&
              cardsOwned >= starCost.cards &&
              empire.medals >= starCost.medals;
            const canUpgrade =
              state.unlocked &&
              state.level < 15 &&
              empire.resources.food >= upCost.food &&
              empire.resources.timber >= upCost.timber &&
              empire.resources.iron >= upCost.iron &&
              empire.resources.gold >= upCost.gold;
            const isShowcased = selectedHeroId === heroId;

            return (
              <div
                key={heroId}
                className={`rounded-xl bg-[#151A24] border overflow-hidden flex flex-col transition-colors ${
                  isShowcased ? 'border-[#D4AF37]' : 'border-white/10'
                }`}
              >
                <div className="relative h-56 bg-[#0B0D12]">
                  <ResilientImage
                    src={cfg.portrait}
                    alt={cfg.name}
                    className={`w-full h-full object-cover object-top ${
                      state.unlocked ? '' : 'grayscale opacity-55'
                    }`}
                    fallbackLabel={cfg.name}
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#151A24] via-[#151A24]/30 to-transparent" />
                  <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2 text-[11px] font-semibold">
                    <span className={`bg-[#0B0D12]/85 px-2 py-0.5 rounded ${RARITY_COLORS[cfg.rarity]}`}>
                      {cfg.rarity} · {cfg.gender === 'female' ? 'Heroine' : 'Warrior'}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedHeroId(heroId);
                        setSkillCastNonce((n) => n + 1);
                      }}
                      className="bg-[#0B0D12]/90 hover:bg-[#D4AF37] hover:text-[#0B0D12] text-[#ECE6D8] px-2 py-0.5 rounded border border-white/15 flex items-center gap-1 cursor-pointer"
                    >
                      <Box className="w-3 h-3" />
                      3D View
                    </button>
                  </div>
                  <div className="absolute bottom-3 left-4 right-4 flex items-end justify-between">
                    <div>
                      <p className="text-[11px] text-[#D4AF37] font-medium">{cfg.title}</p>
                      <h2 className="font-display text-lg font-bold text-[#ECE6D8]">{cfg.name}</h2>
                    </div>
                    {state.unlocked ? (
                      <div className="text-right font-mono-num">
                        <div className="text-xs font-semibold text-[#F0CF65]">Lv.{state.level}</div>
                        <div className="text-[10px] text-[#D4AF37]">{'★'.repeat(stars)}</div>
                      </div>
                    ) : (
                      !keepMet && (
                        <span className="bg-[#0B0D12]/90 text-[#DC2626] px-2 py-0.5 rounded text-[11px] flex items-center gap-1">
                          <Lock className="w-3 h-3" />
                          Keep Lv.{cfg.unlockKeepLevel}
                        </span>
                      )
                    )}
                  </div>
                </div>

                <div className="p-4 flex-1 flex flex-col justify-between space-y-3.5">
                  <div className="space-y-2 text-xs">
                    <div className="text-[#989EA9]">
                      <span className="text-[#ECE6D8] font-medium">Specialty: </span>
                      {cfg.specialty}
                    </div>
                    <div className="text-[#989EA9]">
                      <span className="text-[#ECE6D8] font-medium">Passive: </span>
                      {cfg.passiveBonus}
                    </div>
                    <div className="p-2.5 rounded-lg bg-[#0B0D12] border border-[#D4AF37]/20 space-y-1">
                      <div className="flex items-center justify-between text-[#D4AF37] font-semibold">
                        <span>{cfg.skillName}</span>
                        <span className="font-mono-num text-[11px]">{cfg.skillCooldownSeconds}s CD</span>
                      </div>
                      <p className="text-[11px] text-[#989EA9] leading-relaxed">
                        {cfg.skillDescription}
                      </p>
                    </div>

                    {/* Hero Cards Progress Bar */}
                    <div className="space-y-1 pt-0.5">
                      <div className="flex justify-between text-[11px] font-mono-num">
                        <span className="text-[#989EA9]">Hero Cards</span>
                        <span className="text-[#38BDF8] font-semibold">
                          {state.unlocked
                            ? stars >= 5
                              ? `${cardsOwned} (5★ Max)`
                              : `${cardsOwned}/${starCost.cards} for ${stars + 1}★`
                            : `${cardsOwned}/${cfg.cardCost} to Unlock`}
                        </span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-[#0B0D12] overflow-hidden">
                        <div
                          className="h-full bg-[#38BDF8] transition-all"
                          style={{
                            width: `${Math.min(
                              100,
                              Math.round(
                                (cardsOwned /
                                  Math.max(1, state.unlocked ? starCost.cards : cfg.cardCost)) *
                                  100
                              )
                            )}%`,
                          }}
                        />
                      </div>
                    </div>
                  </div>

                  {!state.unlocked ? (
                    <div className="space-y-1.5">
                      <button
                        type="button"
                        onClick={() => onUnlockHeroByCards(heroId)}
                        disabled={!canUnlockCards}
                        className="w-full py-2 px-3 rounded-lg bg-[#D4AF37] hover:bg-[#F0CF65] disabled:opacity-40 text-[#0B0D12] text-xs font-semibold transition-colors cursor-pointer"
                      >
                        {canUnlockCards
                          ? `Unlock with ${cfg.cardCost} Cards`
                          : `Need ${cfg.cardCost - cardsOwned} Cards (Tasks / Tavern)`}
                      </button>
                      {keepMet && cfg.recruitCost.gold > 0 && (
                        <button
                          type="button"
                          onClick={() => onRecruitHero(heroId)}
                          disabled={!canRecruit}
                          className="w-full py-1.5 px-3 rounded-lg bg-[#0B0D12] hover:bg-[#1C2230] disabled:opacity-40 border border-white/15 text-[#ECE6D8] text-[11px] font-semibold cursor-pointer"
                        >
                          Recruit ({cfg.cardCost} Cards · {cfg.recruitCost.gold}G · {cfg.recruitCost.iron}I)
                        </button>
                      )}
                    </div>
                  ) : state.assignedMarchId ? (
                    <div className="py-2 px-3 rounded-lg bg-[#0B0D12] border border-white/10 text-center text-xs text-[#F59E0B]">
                      Currently Commanding March
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      <button
                        type="button"
                        onClick={() => onUpgradeHero(heroId)}
                        disabled={!canUpgrade}
                        className="w-full py-2 px-3 rounded-lg bg-[#1C2230] hover:bg-[#D4AF37] hover:text-[#0B0D12] disabled:opacity-40 border border-[#D4AF37]/30 text-[#ECE6D8] text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <TrendingUp className="w-3.5 h-3.5" />
                        Level Up ({upCost.gold}G · {upCost.food}F)
                      </button>
                      {stars < 5 && (
                        <button
                          type="button"
                          onClick={() => onPromoteHeroStar(heroId)}
                          disabled={!canPromoteStar}
                          className="w-full py-1.5 px-3 rounded-lg bg-[#0B0D12] hover:bg-[#C084FC] hover:text-[#0B0D12] disabled:opacity-40 border border-[#C084FC]/35 text-[#C084FC] text-[11px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Star className="w-3 h-3" />
                          Ascend {stars + 1}★ ({starCost.cards} Cards · {starCost.medals} Medals)
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Standing Army & Tactical Counter Matrix */}
      <section className="space-y-4">
        <div className="flex items-baseline justify-between border-b border-white/10 pb-3">
          <h2 className="font-display text-xl font-bold text-[#ECE6D8]">
            Garrisoned Legions &amp; Combat Counters
          </h2>
          <span className="text-xs text-[#989EA9]">
            Infantry &gt; Cavalry &gt; Archers &gt; Infantry
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {TROOP_IDS.map((tId) => {
            const cfg = TROOP_CONFIGS[tId];
            const owned = empire.troops[tId];
            return (
              <div
                key={tId}
                className="p-4 rounded-xl bg-[#151A24] border border-white/10 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    {tId === 'infantry' ? (
                      <Shield className="w-4 h-4 text-[#D4AF37]" />
                    ) : (
                      <Swords className="w-4 h-4 text-[#D4AF37]" />
                    )}
                    <h3 className="text-sm font-semibold text-[#ECE6D8]">{cfg.name}</h3>
                  </div>
                  <span className="font-mono-num text-base font-bold text-[#D4AF37]">
                    {owned.toLocaleString()}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-y-1 text-xs font-mono-num text-[#989EA9]">
                  <span>ATK: {cfg.attack}</span>
                  <span>DEF: {cfg.defense}</span>
                  <span>HP: {cfg.hp}</span>
                  <span>SPD: {cfg.speed}x</span>
                </div>

                <div className="pt-2 border-t border-white/10 text-[11px] space-y-0.5">
                  <div className="text-[#10B981]">Strong vs: {cfg.strongAgainst}</div>
                  <div className="text-[#DC2626]">Weak vs: {cfg.counteredBy}</div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Imperial Blacksmith Forge & Dragon Relics */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-white/10 pb-3">
          <div>
            <h2 className="font-display text-xl font-bold text-[#ECE6D8]">
              Imperial Forge &amp; Dragon Relics
            </h2>
            <p className="text-xs text-[#989EA9]">
              Hunt World Boss Dragons on the 3D Map for Relic Shards to temper Sovereign Weapons, Armor, and Wyrm Relics.
            </p>
          </div>
          <span className="font-mono-num text-xs font-semibold text-[#38BDF8]">
            Relic Shards Owned: {empire.relicShards}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {(
            [
              {
                slot: 'weapon' as const,
                title: 'Valyrian Bladework',
                level: empire.forgedGear.weaponLevel,
                perk: '+6% Legion Attack per tier',
              },
              {
                slot: 'armor' as const,
                title: 'Obsidian Plate',
                level: empire.forgedGear.armorLevel,
                perk: '+6% Legion Defense per tier',
              },
              {
                slot: 'relic' as const,
                title: 'Wyrmheart Crown Relic',
                level: empire.forgedGear.relicLevel,
                perk: '+8% Dragon Breath & Power per tier',
              },
            ]
          ).map((item) => {
            const cost = getGearCraftCost(item.level);
            const canForge =
              item.level < 10 &&
              empire.resources.gold >= cost.gold &&
              empire.resources.iron >= cost.iron &&
              empire.relicShards >= cost.relicShards;
            return (
              <div
                key={item.slot}
                className="p-4 rounded-xl bg-[#151A24] border border-white/10 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-sm font-bold text-[#ECE6D8]">{item.title}</h3>
                  <span className="font-mono-num text-xs font-bold text-[#D4AF37]">
                    Tier {item.level}/10
                  </span>
                </div>
                <p className="text-xs text-[#10B981]">{item.perk}</p>
                {item.level < 10 ? (
                  <button
                    type="button"
                    disabled={!canForge}
                    onClick={() => onCraftGear(item.slot)}
                    className="w-full py-2 px-3 rounded-lg bg-[#D4AF37] hover:bg-[#F0CF65] disabled:opacity-40 text-[#0B0D12] text-xs font-semibold cursor-pointer"
                  >
                    Forge Tier {item.level + 1} ({cost.iron}I · {cost.gold}G · {cost.relicShards} Shards)
                  </button>
                ) : (
                  <div className="py-2 text-center text-xs font-semibold text-[#F0CF65]">
                    Masterwork Forged
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Tavern Summon Reveal Modal */}
      {summonResult && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-[#151A24] border border-[#D4AF37]/60 shadow-2xl overflow-hidden">
            <div className="relative h-56 bg-[#0B0D12]">
              <ResilientImage
                src={HERO_CONFIGS[summonResult.heroId].portrait}
                alt={summonResult.heroName}
                className="w-full h-full object-cover object-top"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#151A24] via-transparent to-black/40" />
              {onDismissSummonResult && (
                <button
                  type="button"
                  onClick={onDismissSummonResult}
                  aria-label="Close summon reveal"
                  className="absolute top-3 right-3 p-1.5 rounded-lg bg-[#0B0D12]/80 text-[#ECE6D8] hover:text-[#D4AF37] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
              <div className="absolute bottom-3 left-4 right-4 flex items-end justify-between">
                <div>
                  <span className={`text-xs font-semibold ${RARITY_COLORS[summonResult.rarity]}`}>
                    {summonResult.isPity ? 'PITY GUARANTEE · ' : ''}
                    {summonResult.rarity} Summon
                  </span>
                  <h3 className="font-display text-xl font-bold text-[#ECE6D8]">
                    {summonResult.heroName}
                  </h3>
                </div>
                <span className="font-mono-num text-xs text-[#F0CF65] font-bold">
                  Roll {summonResult.luckRollPct.toFixed(2)}%
                </span>
              </div>
            </div>

            <div className="p-5 space-y-4">
              <div className="p-3 rounded-xl bg-[#0B0D12] border border-white/10 space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-[#989EA9]">Outcome</span>
                  <span className="font-semibold text-[#F0CF65]">
                    {summonResult.isFullUnlock
                      ? 'Direct Hero Unlock!'
                      : `+${summonResult.cardsAwarded} Hero Cards`}
                  </span>
                </div>
                <div className="flex justify-between font-mono-num">
                  <span className="text-[#989EA9]">Card Total</span>
                  <span className="text-[#38BDF8] font-semibold">
                    {summonResult.totalCards}/{summonResult.requiredCards} Cards
                  </span>
                </div>
                {summonResult.bonusMedals > 0 && (
                  <div className="flex justify-between font-mono-num">
                    <span className="text-[#989EA9]">Bonus Medals</span>
                    <span className="text-[#10B981] font-semibold">
                      +{summonResult.bonusMedals} Wisdom Medals
                    </span>
                  </div>
                )}
                <div className="flex justify-between font-mono-num">
                  <span className="text-[#989EA9]">Pity Tracker</span>
                  <span className="text-[#C084FC]">
                    {summonResult.pityCounter}/{TAVERN_PITY_LIMIT}
                  </span>
                </div>
              </div>

              {onDismissSummonResult && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedHeroId(summonResult.heroId);
                    onDismissSummonResult();
                  }}
                  className="w-full py-2.5 px-4 rounded-lg bg-[#D4AF37] hover:bg-[#F0CF65] text-[#0B0D12] text-xs font-bold cursor-pointer"
                >
                  Inspect {summonResult.heroName} in 3D
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
