import {
  Compass,
  Flame,
  Gem,
  HeartPulse,
  Package,
  ScrollText,
  Shield,
  Shuffle,
  Sparkles,
  X,
  Zap,
} from 'lucide-react';
import { useState } from 'react';
import { Empire, SHOP_ITEMS, ShopItemId } from '../shared/gameTypes';

interface ImperialStoreModalProps {
  empire: Empire;
  onClose: () => void;
  onBuyItem: (itemId: ShopItemId, quantity: number) => void;
  onActivateShield: (duration: '8h' | '24h', useInventory: boolean) => void;
  onRandomTeleport: () => void;
}

const ITEM_ICONS: Record<ShopItemId, typeof Gem> = {
  targeted_teleport: Compass,
  random_teleport: Shuffle,
  shield_8h: Shield,
  shield_24h: Shield,
  resource_chest: Package,
  speedup_pack: Zap,
  tavern_scroll: ScrollText,
  dragon_crystals: Flame,
  heal_pack: HeartPulse,
};

export function ImperialStoreModal({
  empire,
  onClose,
  onBuyItem,
  onActivateShield,
  onRandomTeleport,
}: ImperialStoreModalProps) {
  const [category, setCategory] = useState<'all' | 'relocation' | 'resources' | 'warfare'>('all');
  const [qty, setQty] = useState<1 | 5>(1);

  const filteredItems = SHOP_ITEMS.filter(
    (item) => category === 'all' || item.category === category
  );

  const now = Date.now();
  const shieldHours =
    empire.shieldUntil > now ? ((empire.shieldUntil - now) / 3600000).toFixed(1) : null;

  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-3 sm:p-5">
      <div className="w-full max-w-4xl max-h-[92vh] bg-[#10131B] border border-[#D4AF37]/40 rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-white/10 bg-[#151A24] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#0C2538] border border-[#38BDF8]/50 flex items-center justify-center">
              <Gem className="w-5 h-5 text-[#38BDF8]" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-[#ECE6D8]">
                Imperial Diamond Treasury & Store
              </h2>
              <p className="text-xs text-[#989EA9]">
                Purchase Teleports, 3D Peace Shields, Supply Chests, Speedups & Wyrm Relics
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="px-3 py-1.5 rounded-lg bg-[#0B0D12] border border-[#38BDF8]/40 flex items-center gap-2 text-xs">
              <Gem className="w-4 h-4 text-[#38BDF8]" />
              <span className="font-mono-num font-bold text-[#7DD3FC]">
                {Math.floor(empire.diamonds).toLocaleString()} Diamonds
              </span>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Store"
              className="p-2 rounded-lg bg-[#0B0D12] border border-white/10 text-[#989EA9] hover:text-[#ECE6D8] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Owned Relocation & Shield Inventory Strip */}
        <div className="px-5 py-3 bg-[#0B0D12] border-b border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-3 text-[#989EA9]">
            <span>
              Targeted TP:{' '}
              <strong className="font-mono-num text-[#ECE6D8]">
                {empire.inventory.targetedTeleports}
              </strong>
            </span>
            <span>
              Random TP:{' '}
              <strong className="font-mono-num text-[#ECE6D8]">
                {empire.inventory.randomTeleports}
              </strong>
            </span>
            <span>
              8h Shields:{' '}
              <strong className="font-mono-num text-[#7DD3FC]">
                {empire.inventory.shields8h}
              </strong>
            </span>
            <span>
              24h Shields:{' '}
              <strong className="font-mono-num text-[#7DD3FC]">
                {empire.inventory.shields24h}
              </strong>
            </span>
            <span>
              Speedups:{' '}
              <strong className="font-mono-num text-[#F0CF65]">
                {empire.inventory.speedups}
              </strong>
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {empire.inventory.shields8h > 0 && (
              <button
                type="button"
                onClick={() => onActivateShield('8h', true)}
                className="px-2.5 py-1 rounded bg-[#0C2538] border border-[#38BDF8]/40 text-[11px] font-semibold text-[#7DD3FC] hover:bg-[#133652] whitespace-nowrap cursor-pointer"
              >
                Use 8h Shield Token
              </button>
            )}
            {empire.inventory.shields24h > 0 && (
              <button
                type="button"
                onClick={() => onActivateShield('24h', true)}
                className="px-2.5 py-1 rounded bg-[#0C2538] border border-[#38BDF8]/40 text-[11px] font-semibold text-[#7DD3FC] hover:bg-[#133652] whitespace-nowrap cursor-pointer"
              >
                Use 24h Shield Token
              </button>
            )}
            {empire.inventory.randomTeleports > 0 && (
              <button
                type="button"
                onClick={() => {
                  onRandomTeleport();
                  onClose();
                }}
                className="px-2.5 py-1 rounded bg-[#151A24] border border-[#D4AF37]/40 text-[11px] font-semibold text-[#F0CF65] hover:bg-[#1C2230] whitespace-nowrap cursor-pointer"
              >
                Use Random TP Token
              </button>
            )}
            {shieldHours && (
              <span className="text-[11px] font-mono-num text-[#38BDF8]">
                Barrier Active: {shieldHours}h left
              </span>
            )}
          </div>
        </div>

        {/* Category Filter & Bulk Quantity */}
        <div className="px-5 py-3 border-b border-white/10 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: 'All Goods' },
                { id: 'relocation', label: 'Teleports & Shields' },
                { id: 'resources', label: 'Chests & Speedups' },
                { id: 'warfare', label: 'Heroes, Wyrms & Heal' },
              ] as const
            ).map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategory(cat.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  category === cat.id
                    ? 'bg-[#D4AF37] text-[#0B0D12] font-semibold'
                    : 'bg-[#151A24] text-[#989EA9] hover:text-[#ECE6D8] border border-white/10'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5 text-xs">
            <span className="text-[#989EA9]">Buy Quantity:</span>
            {([1, 5] as const).map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setQty(n)}
                className={`px-2.5 py-1 rounded border font-mono-num text-xs cursor-pointer ${
                  qty === n
                    ? 'bg-[#1C2230] border-[#D4AF37] text-[#F0CF65] font-bold'
                    : 'bg-[#151A24] border-white/10 text-[#989EA9]'
                }`}
              >
                ×{n}
              </button>
            ))}
          </div>
        </div>

        {/* Store Catalog Grid */}
        <div className="p-5 overflow-y-auto grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredItems.map((item) => {
            const Icon = ITEM_ICONS[item.id] ?? Sparkles;
            const totalCost = item.priceDiamonds * qty;
            const affordable = empire.diamonds >= totalCost;
            return (
              <div
                key={item.id}
                className="p-4 rounded-xl bg-[#151A24] border border-white/10 hover:border-[#D4AF37]/40 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="w-9 h-9 rounded-lg bg-[#0B0D12] border border-[#D4AF37]/30 flex items-center justify-center">
                      <Icon className="w-4 h-4 text-[#D4AF37]" />
                    </div>
                    <span className="text-[11px] font-mono-num px-2 py-0.5 rounded bg-[#0C2538] text-[#7DD3FC] border border-[#38BDF8]/30">
                      {item.priceDiamonds} ♦ each
                    </span>
                  </div>
                  <h3 className="font-display text-sm font-bold text-[#ECE6D8]">{item.name}</h3>
                  <p className="text-xs text-[#989EA9] leading-relaxed">{item.summary}</p>
                </div>

                <button
                  type="button"
                  disabled={!affordable}
                  onClick={() => onBuyItem(item.id, qty)}
                  className="w-full py-2 px-3 rounded-lg bg-[#D4AF37] hover:bg-[#F0CF65] disabled:opacity-40 text-[#0B0D12] text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <Gem className="w-3.5 h-3.5" />
                  Purchase ×{qty} ({totalCost.toLocaleString()} ♦)
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
