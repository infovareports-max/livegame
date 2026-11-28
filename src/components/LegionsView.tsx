import {
  Beer,
  Flame,
  Lock,
  ScrollText,
  Shield,
  Snowflake,
  Sparkles,
  Swords,
  TrendingUp,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  ARTWORK_PATHS,
  DragonAspect,
  DragonShoutType,
  Empire,
  getDragonEmpowerCost,
  getGearCraftCost,
  getHeroUpgradeCost,
  HERO_CONFIGS,
  HeroId,
  HeroRarity,
  TROOP_CONFIGS,
  TroopType,
} from '../shared/gameTypes';
import { ResilientImage } from './ResilientImage';

interface LegionsViewProps {
  empire: Empire;
  onRecruitHero: (heroId: HeroId) => void;
  onUpgradeHero: (heroId: HeroId) => void;
  onTavernSummon: (useScroll: boolean) => void;
  onEmpowerDragon: () => void;
  onSwitchDragonAspect: (aspect: DragonAspect) => void;
  onActivateDragonShout: (shout: DragonShoutType) => void;
  onCraftGear: (slot: 'weapon' | 'armor' | 'relic') => void;
}

const HERO_IDS: HeroId[] = [
  'aldric',
  'cael',
  'seraphina',
  'rozen',
  'blackPrince',
  'lionheart',
  'beastQueen',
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
  onUpgradeHero,
  onTavernSummon,
  onEmpowerDragon,
  onSwitchDragonAspect,
  onActivateDragonShout,
  onCraftGear,
}: LegionsViewProps) {
  const [rarityFilter, setRarityFilter] = useState<'All' | HeroRarity>('All');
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
  const filteredHeroes = HERO_IDS.filter(
    (id) => rarityFilter === 'All' || HERO_CONFIGS[id].rarity === rarityFilter
  );

  const shoutActiveSec =
    empire.dragon.activeShout && empire.dragon.activeShout.expiresAt > now
      ? Math.ceil((empire.dragon.activeShout.expiresAt - now) / 1000)
      : 0;
  const shoutCooldownSec =
    empire.dragon.shoutCooldownUntil > now
      ? Math.ceil((empire.dragon.shoutCooldownUntil - now) / 1000)
      : 0;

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
              Unlock Rare, Epic, and Legendary commanders via Keep progression or Tavern Scrolls, and command your Frost &amp; Fire Wyrm.
            </p>
          </div>

          {/* Tavern Summon & Wisdom Medals Quick Bar */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="px-3 py-1.5 rounded-lg bg-[#151A24] border border-white/10 text-xs font-mono-num flex items-center gap-3">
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
                Wisdom Medals: <strong className="text-[#F0CF65]">{empire.medals}</strong>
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
          </div>
        </div>

        {/* Rarity Filter Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3">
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
          <span className="text-xs text-[#989EA9]">
            Keep Level: <strong className="font-mono-num text-[#ECE6D8]">Lv.{empire.buildings.keep.level}</strong>
          </span>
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

        {/* 9-Hero Ice & Fire Roster Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredHeroes.map((heroId) => {
            const cfg = HERO_CONFIGS[heroId];
            const state = empire.heroes[heroId] ?? {
              id: heroId,
              unlocked: false,
              level: 1,
              xp: 0,
              assignedMarchId: null,
            };
            const upCost = getHeroUpgradeCost(state.level);
            const keepMet = empire.buildings.keep.level >= cfg.unlockKeepLevel;
            const hasRecruitRes =
              empire.resources.food >= cfg.recruitCost.food &&
              empire.resources.timber >= cfg.recruitCost.timber &&
              empire.resources.iron >= cfg.recruitCost.iron &&
              empire.resources.gold >= cfg.recruitCost.gold;
            const canRecruit = !state.unlocked && keepMet && hasRecruitRes;
            const canUpgrade =
              state.unlocked &&
              state.level < 15 &&
              empire.resources.food >= upCost.food &&
              empire.resources.timber >= upCost.timber &&
              empire.resources.iron >= upCost.iron &&
              empire.resources.gold >= upCost.gold;

            return (
              <div
                key={heroId}
                className="rounded-xl bg-[#151A24] border border-white/10 overflow-hidden flex flex-col"
              >
                <div className="relative h-56 bg-[#0B0D12]">
                  <ResilientImage
                    src={cfg.portrait}
                    alt={cfg.name}
                    className={`w-full h-full object-cover ${state.unlocked ? '' : 'grayscale opacity-45'}`}
                    fallbackLabel={cfg.name}
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#151A24] via-[#151A24]/30 to-transparent" />
                  <div className="absolute top-3 left-3 right-3 flex items-center justify-between text-[11px] font-semibold">
                    <span className={`bg-[#0B0D12]/85 px-2 py-0.5 rounded ${RARITY_COLORS[cfg.rarity]}`}>
                      {cfg.rarity} · {cfg.skillRange} Range
                    </span>
                    {!state.unlocked && !keepMet && (
                      <span className="bg-[#0B0D12]/90 text-[#DC2626] px-2 py-0.5 rounded flex items-center gap-1">
                        <Lock className="w-3 h-3" />
                        Keep Lv.{cfg.unlockKeepLevel}
                      </span>
                    )}
                  </div>
                  <div className="absolute bottom-3 left-4 right-4 flex items-end justify-between">
                    <div>
                      <p className="text-[11px] text-[#D4AF37] font-medium">{cfg.title}</p>
                      <h2 className="font-display text-lg font-bold text-[#ECE6D8]">{cfg.name}</h2>
                    </div>
                    {state.unlocked && (
                      <span className="font-mono-num text-xs font-semibold text-[#F0CF65]">
                        Lv.{state.level}
                      </span>
                    )}
                  </div>
                </div>

                <div className="p-4 flex-1 flex flex-col justify-between space-y-4">
                  <div className="space-y-2.5 text-xs">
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
                  </div>

                  {!state.unlocked ? (
                    <button
                      type="button"
                      onClick={() => onRecruitHero(heroId)}
                      disabled={!canRecruit}
                      className="w-full py-2 px-3 rounded-lg bg-[#D4AF37] hover:bg-[#F0CF65] disabled:opacity-40 text-[#0B0D12] text-xs font-semibold transition-colors cursor-pointer"
                    >
                      {!keepMet
                        ? `Requires Keep Lv.${cfg.unlockKeepLevel} (or Tavern Summon)`
                        : `Recruit (${cfg.recruitCost.gold}G · ${cfg.recruitCost.iron}I)`}
                    </button>
                  ) : state.assignedMarchId ? (
                    <div className="py-2 px-3 rounded-lg bg-[#0B0D12] border border-white/10 text-center text-xs text-[#F59E0B]">
                      Currently Commanding March
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onUpgradeHero(heroId)}
                      disabled={!canUpgrade}
                      className="w-full py-2 px-3 rounded-lg bg-[#1C2230] hover:bg-[#D4AF37] hover:text-[#0B0D12] disabled:opacity-40 border border-[#D4AF37]/30 text-[#ECE6D8] text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <TrendingUp className="w-3.5 h-3.5" />
                      Promote ({upCost.gold}G · {upCost.food}F)
                    </button>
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
    </div>
  );
}
