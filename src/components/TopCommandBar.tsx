import { Brain, Gem, ShieldAlert } from 'lucide-react';

export type GameViewTab =
  | 'citadel'
  | 'map'
  | 'legions'
  | 'trade'
  | 'alliance'
  | 'imperial'
  | 'reports'
  | 'admin';

interface TopCommandBarProps {
  activeTab: GameViewTab;
  onSelectTab: (tab: GameViewTab) => void;
  activeBattleCount: number;
  diamonds?: number;
  isAdminUser?: boolean;
  isAdminEmpire?: boolean;
  onOpenStore?: () => void;
  onOpenLiveBattles: () => void;
  onOpenAiAdvisor: () => void;
  onReturnLobby: () => void;
}

const BASE_NAV_ITEMS: Array<{ id: GameViewTab; label: string }> = [
  { id: 'citadel', label: 'Citadel' },
  { id: 'map', label: 'World Map' },
  { id: 'legions', label: 'Legions' },
  { id: 'trade', label: 'Trade' },
  { id: 'alliance', label: 'Alliance' },
  { id: 'imperial', label: 'Imperial' },
  { id: 'reports', label: 'Reports' },
];

export function TopCommandBar({
  activeTab,
  onSelectTab,
  activeBattleCount,
  diamonds,
  isAdminUser,
  isAdminEmpire,
  onOpenStore,
  onOpenLiveBattles,
  onOpenAiAdvisor,
  onReturnLobby,
}: TopCommandBarProps) {
  const navItems = isAdminUser
    ? [...BASE_NAV_ITEMS, { id: 'admin' as const, label: 'Admin' }]
    : BASE_NAV_ITEMS;

  return (
    <header className="bg-[#0B0D12] border-b border-[#D4AF37]/20 px-3 sm:px-4 md:px-6 lg:px-8 h-12 md:h-14 flex items-center justify-between gap-2 md:gap-4 shrink-0">
      {/* Zone 1: Wordmark */}
      <div className="flex items-center gap-2 shrink-0">
        <span className="font-display text-base sm:text-lg font-bold tracking-wide text-[#D4AF37] whitespace-nowrap">
          Crown &amp; Wyrm
        </span>
        {isAdminEmpire && (
          <span className="hidden xl:inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#D4AF37]/15 border border-[#D4AF37]/40 text-[10px] font-semibold text-[#F0CF65]">
            <ShieldAlert className="w-3 h-3" />
            SOVEREIGN ADMIN
          </span>
        )}
      </div>

      {/* Zone 2: Desktop / Tablet Navigation Links (Mobile uses fixed bottom nav) */}
      <nav
        className="hidden md:flex items-center gap-4 lg:gap-6 overflow-x-auto no-scrollbar min-w-0"
        aria-label="Empire Navigation"
      >
        {navItems.map((item) => {
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              className={`py-1.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 border-b-2 cursor-pointer ${
                active
                  ? 'text-[#ECE6D8] border-[#D4AF37]'
                  : item.id === 'admin'
                    ? 'text-[#D4AF37]/80 border-transparent hover:text-[#F0CF65]'
                    : 'text-[#989EA9] border-transparent hover:text-[#ECE6D8]'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>

      {/* Zone 3: Store, AI Advisor & Primary Action */}
      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        {onOpenStore && (
          <button
            type="button"
            onClick={onOpenStore}
            title="Open Imperial Diamond Store"
            className="px-2.5 sm:px-3 py-1.5 rounded-lg bg-[#151A24] hover:bg-[#1C2230] border border-[#06B6D4]/40 text-[#67E8F9] text-xs font-medium transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer"
          >
            <Gem className="w-3.5 h-3.5 text-[#06B6D4]" />
            <span className="font-mono-num font-semibold">
              {diamonds !== undefined ? diamonds.toLocaleString() : 'Store'}
            </span>
          </button>
        )}

        <button
          type="button"
          onClick={onOpenAiAdvisor}
          title="Consult AI War Tactician"
          className="px-2.5 sm:px-3 py-1.5 rounded-lg bg-[#151A24] hover:bg-[#1C2230] border border-[#38BDF8]/35 text-[#38BDF8] text-xs font-medium transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer"
        >
          <Brain className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">AI Tactician</span>
        </button>

        {activeBattleCount > 0 ? (
          <button
            type="button"
            onClick={onOpenLiveBattles}
            className="px-3 sm:px-4 py-1.5 rounded-lg bg-[#DC2626] hover:bg-[#EF4444] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Battle ({activeBattleCount})
          </button>
        ) : (
          <button
            type="button"
            onClick={onReturnLobby}
            className="px-3 sm:px-4 py-1.5 rounded-lg bg-[#151A24] hover:bg-[#1C2230] border border-[#D4AF37]/30 text-[#ECE6D8] text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span className="hidden sm:inline">Switch Realm</span>
            <span className="sm:hidden">Lobby</span>
          </button>
        )}
      </div>
    </header>
  );
}
