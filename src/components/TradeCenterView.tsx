import { ArrowRightLeft, Coins, PackageCheck, Plus, Scale, Store, Trash2 } from 'lucide-react';
import { useState } from 'react';
import {
  Empire,
  getTradeExchangeRatio,
  RealmSnapshot,
  ResourceType,
} from '../shared/gameTypes';

interface TradeCenterViewProps {
  snapshot: RealmSnapshot;
  playerEmpire: Empire;
  onExchangeResources: (fromResource: ResourceType, toResource: ResourceType, amount: number) => void;
  onPostOffer: (payload: {
    offerResource: ResourceType;
    offerAmount: number;
    wantResource: ResourceType;
    wantAmount: number;
  }) => void;
  onAcceptOffer: (offerId: string) => void;
  onCancelOffer: (offerId: string) => void;
}

const RESOURCES: Array<{ id: ResourceType; label: string; color: string }> = [
  { id: 'food', label: 'Food', color: 'text-[#84CC16]' },
  { id: 'timber', label: 'Timber', color: 'text-[#10B981]' },
  { id: 'iron', label: 'Iron', color: 'text-[#94A3B8]' },
  { id: 'gold', label: 'Gold', color: 'text-[#F0CF65]' },
];

export function TradeCenterView({
  snapshot,
  playerEmpire,
  onExchangeResources,
  onPostOffer,
  onAcceptOffer,
  onCancelOffer,
}: TradeCenterViewProps) {
  const [fromRes, setFromRes] = useState<ResourceType>('food');
  const [toRes, setToRes] = useState<ResourceType>('gold');
  const [exchangeAmt, setExchangeAmt] = useState(500);

  const [offerRes, setOfferRes] = useState<ResourceType>('timber');
  const [offerAmt, setOfferAmt] = useState(600);
  const [wantRes, setWantRes] = useState<ResourceType>('iron');
  const [wantAmt, setWantAmt] = useState(450);

  const tradeCenterLevel = playerEmpire.buildings.tradeCenter.level;
  const ratio = getTradeExchangeRatio(tradeCenterLevel, playerEmpire.empireClass);
  const expectedReceive = Math.max(1, Math.round(exchangeAmt * ratio));

  const myCaravans = snapshot.marches.filter(
    (m) => m.empireId === playerEmpire.id && m.missionType === 'TRADE_CARAVAN'
  );

  const handleExchangeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (fromRes === toRes) return;
    onExchangeResources(fromRes, toRes, exchangeAmt);
  };

  const handlePostSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (offerRes === wantRes) return;
    onPostOffer({
      offerResource: offerRes,
      offerAmount: offerAmt,
      wantResource: wantRes,
      wantAmount: wantAmt,
    });
  };

  return (
    <div className="flex-1 overflow-y-auto p-4 sm:p-6">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Top Trade Center Overview */}
        <div className="p-5 rounded-2xl bg-[#151A24] border border-[#D4AF37]/30 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-[#0B0D12] border border-[#10B981]/50 flex items-center justify-center">
              <Store className="w-5 h-5 text-[#10B981]" />
            </div>
            <div>
              <h1 className="font-display text-xl font-bold text-[#ECE6D8]">
                Imperial Trade Center & Realm Market
              </h1>
              <p className="text-xs text-[#989EA9]">
                Trade Center Lv.{tradeCenterLevel} · Current Exchange Rate{' '}
                <strong className="font-mono-num text-[#10B981]">
                  {Math.round(ratio * 100)}%
                </strong>
                {playerEmpire.empireClass === 'trader'
                  ? ' (includes +8% Trader Guild bonus)'
                  : ' · Upgrade Trade Center for better rates'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4 text-xs font-mono-num">
            <span className="px-3 py-1.5 rounded-lg bg-[#0B0D12] border border-white/10 text-[#ECE6D8]">
              Active Listings: {snapshot.tradeOffers.length}
            </span>
            <span className="px-3 py-1.5 rounded-lg bg-[#0B0D12] border border-[#10B981]/40 text-[#10B981]">
              En-Route Caravans: {myCaravans.length}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Instant Resource Converter */}
          <form
            onSubmit={handleExchangeSubmit}
            className="p-5 rounded-2xl bg-[#10131B] border border-white/10 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-bold text-[#ECE6D8] flex items-center gap-2">
                <ArrowRightLeft className="w-4 h-4 text-[#D4AF37]" />
                Instant Treasury Exchange
              </h2>
              <span className="text-xs font-mono-num text-[#10B981]">
                Rate: {Math.round(ratio * 100)}%
              </span>
            </div>
            <p className="text-xs text-[#989EA9]">
              Swap surplus Food, Timber, Iron, or Gold instantly at Imperial Merchant Guild rates.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-xs text-[#989EA9]">Pay Resource</label>
                <select
                  value={fromRes}
                  onChange={(e) => setFromRes(e.target.value as ResourceType)}
                  className="w-full px-3 py-2 rounded-lg bg-[#151A24] border border-white/15 text-xs text-[#ECE6D8]"
                >
                  {RESOURCES.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.label} (Have: {Math.floor(playerEmpire.resources[r.id]).toLocaleString()})
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs text-[#989EA9]">Receive Resource</label>
                <select
                  value={toRes}
                  onChange={(e) => setToRes(e.target.value as ResourceType)}
                  className="w-full px-3 py-2 rounded-lg bg-[#151A24] border border-white/15 text-xs text-[#ECE6D8]"
                >
                  {RESOURCES.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#989EA9]">Amount to Trade</span>
                <span className="font-mono-num text-[#D4AF37]">
                  {exchangeAmt.toLocaleString()} {fromRes.toUpperCase()}
                </span>
              </div>
              <input
                type="range"
                min={50}
                max={Math.max(100, Math.min(20000, Math.floor(playerEmpire.resources[fromRes])))}
                step={50}
                value={exchangeAmt}
                onChange={(e) => setExchangeAmt(Number(e.target.value))}
                className="w-full accent-[#D4AF37] cursor-pointer"
              />
              <div className="flex items-center gap-2">
                {[250, 1000, 2500, 5000].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setExchangeAmt(preset)}
                    className="px-2.5 py-1 rounded bg-[#151A24] border border-white/10 text-[11px] font-mono-num text-[#989EA9] hover:text-[#ECE6D8] cursor-pointer"
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            <div className="p-3 rounded-xl bg-[#151A24] border border-[#10B981]/30 flex items-center justify-between text-xs">
              <span className="text-[#989EA9]">Net Settlement</span>
              <span className="font-mono-num font-bold text-[#10B981]">
                +{expectedReceive.toLocaleString()} {toRes.toUpperCase()}
              </span>
            </div>

            <button
              type="submit"
              disabled={fromRes === toRes || playerEmpire.resources[fromRes] < exchangeAmt}
              className="w-full py-2.5 px-4 rounded-lg bg-[#D4AF37] hover:bg-[#F0CF65] disabled:opacity-40 text-[#0B0D12] text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
            >
              <Scale className="w-4 h-4" />
              Execute Instant Exchange
            </button>
          </form>

          {/* Post Player-to-Player Trade Offer */}
          <form
            onSubmit={handlePostSubmit}
            className="p-5 rounded-2xl bg-[#10131B] border border-white/10 space-y-4"
          >
            <h2 className="font-display text-base font-bold text-[#ECE6D8] flex items-center gap-2">
              <Plus className="w-4 h-4 text-[#10B981]" />
              Post Realm Market Contract
            </h2>
            <p className="text-xs text-[#989EA9]">
              Escrow goods on the realm exchange. Buyers dispatch an animated 3D Trade Caravan to haul your shipment.
            </p>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-xs text-[#989EA9]">You Offer</label>
                <select
                  value={offerRes}
                  onChange={(e) => setOfferRes(e.target.value as ResourceType)}
                  className="w-full px-3 py-2 rounded-lg bg-[#151A24] border border-white/15 text-xs text-[#ECE6D8]"
                >
                  {RESOURCES.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.label}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min={50}
                  max={100000}
                  value={offerAmt}
                  onChange={(e) => setOfferAmt(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-lg bg-[#151A24] border border-white/15 text-xs font-mono-num text-[#ECE6D8]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs text-[#989EA9]">You Request</label>
                <select
                  value={wantRes}
                  onChange={(e) => setWantRes(e.target.value as ResourceType)}
                  className="w-full px-3 py-2 rounded-lg bg-[#151A24] border border-white/15 text-xs text-[#ECE6D8]"
                >
                  {RESOURCES.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.label}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min={50}
                  max={100000}
                  value={wantAmt}
                  onChange={(e) => setWantAmt(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-lg bg-[#151A24] border border-white/15 text-xs font-mono-num text-[#ECE6D8]"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={offerRes === wantRes || playerEmpire.resources[offerRes] < offerAmt}
              className="w-full py-2.5 px-4 rounded-lg bg-[#10B981] hover:bg-[#059669] disabled:opacity-40 text-[#0B0D12] text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
            >
              <Coins className="w-4 h-4" />
              Post Trade Offer ({offerAmt} {offerRes} for {wantAmt} {wantRes})
            </button>
          </form>
        </div>

        {/* Live Realm Market Listings */}
        <div className="p-5 rounded-2xl bg-[#10131B] border border-white/10 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-[#ECE6D8]">
              Live Realm Merchant Board
            </h2>
            <span className="text-xs text-[#989EA9]">
              Accepting a contract launches a live 3D Caravan across the 1 km × 1 km map
            </span>
          </div>

          {snapshot.tradeOffers.length === 0 ? (
            <p className="text-xs text-[#989EA9] py-6 text-center">
              No active trade contracts at the moment. Post an offer above!
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {snapshot.tradeOffers.map((offer) => {
                const isMine = offer.sellerEmpireId === playerEmpire.id;
                const canAfford = playerEmpire.resources[offer.wantResource] >= offer.wantAmount;
                return (
                  <div
                    key={offer.id}
                    className="p-4 rounded-xl bg-[#151A24] border border-white/10 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-[#ECE6D8] truncate">
                          {offer.sellerName}
                        </span>
                        <span className="font-mono-num text-[11px] text-[#989EA9]">
                          ({offer.sellerX}, {offer.sellerY})
                        </span>
                      </div>
                      <div className="text-xs font-mono-num flex items-center justify-between pt-1">
                        <span className="text-[#10B981] font-bold">
                          +{offer.offerAmount.toLocaleString()} {offer.offerResource.toUpperCase()}
                        </span>
                        <span className="text-[#989EA9]">for</span>
                        <span className="text-[#F0CF65] font-bold">
                          -{offer.wantAmount.toLocaleString()} {offer.wantResource.toUpperCase()}
                        </span>
                      </div>
                    </div>

                    {isMine ? (
                      <button
                        type="button"
                        onClick={() => onCancelOffer(offer.id)}
                        className="w-full py-2 px-3 rounded-lg bg-[#0B0D12] border border-white/15 hover:border-[#DC2626] text-xs font-medium text-[#ECE6D8] flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5 text-[#DC2626]" />
                        Cancel & Refund Escrow
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={!canAfford}
                        onClick={() => onAcceptOffer(offer.id)}
                        className="w-full py-2 px-3 rounded-lg bg-[#D4AF37] hover:bg-[#F0CF65] disabled:opacity-40 text-[#0B0D12] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <PackageCheck className="w-3.5 h-3.5" />
                        Accept & Send Caravan
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
