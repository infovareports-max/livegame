import { Crown, Flag, LogOut, Send, Shield, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  BANNER_COLORS,
  Empire,
  HeroId,
  RealmSnapshot,
  totalTroops,
  TroopBag,
} from '../shared/gameTypes';

interface AllianceViewProps {
  snapshot: RealmSnapshot;
  playerEmpire: Empire;
  onCreateAlliance: (payload: { name: string; tag: string; motto: string; color: string }) => void;
  onJoinAlliance: (allianceId: string) => void;
  onLeaveAlliance: () => void;
  onJoinRally: (payload: { rallyId: string; heroId: HeroId | null; troops: TroopBag }) => void;
  onSendChat: (channel: 'realm' | 'alliance', text: string) => void;
}

export function AllianceView({
  snapshot,
  playerEmpire,
  onCreateAlliance,
  onJoinAlliance,
  onLeaveAlliance,
  onJoinRally,
  onSendChat,
}: AllianceViewProps) {
  const [name, setName] = useState('');
  const [tag, setTag] = useState('');
  const [motto, setMotto] = useState('');
  const [color, setColor] = useState<string>(playerEmpire.bannerColor);

  const [chatChannel, setChatChannel] = useState<'realm' | 'alliance'>('realm');
  const [chatInput, setChatInput] = useState('');
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, []);

  const myAlliance = playerEmpire.allianceId
    ? snapshot.alliances.find((a) => a.id === playerEmpire.allianceId) ?? null
    : null;

  const activeRallies = snapshot.rallies.filter((r) => !r.launched);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !tag.trim()) return;
    onCreateAlliance({ name, tag, motto, color });
    setName('');
    setTag('');
    setMotto('');
  };

  const handleSendChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim()) return;
    onSendChat(chatChannel, chatInput);
    setChatInput('');
  };

  const handleQuickJoinRally = (rallyId: string) => {
    const commit: TroopBag = {
      infantry: Math.floor(playerEmpire.troops.infantry * 0.35),
      cavalry: Math.floor(playerEmpire.troops.cavalry * 0.35),
      archers: Math.floor(playerEmpire.troops.archers * 0.35),
      siege: Math.floor(playerEmpire.troops.siege * 0.35),
    };
    onJoinRally({ rallyId, heroId: null, troops: commit });
  };

  const visibleChat = snapshot.chat.filter(
    (m) =>
      m.channel === 'realm' ||
      (m.channel === 'alliance' && playerEmpire.allianceId && m.allianceId === playerEmpire.allianceId)
  );

  const sanctuariesAndThrone = snapshot.tiles.filter(
    (t) => t.type === 'IMPERIAL_THRONE' || t.type === 'SANCTUARY'
  );

  return (
    <div className="flex-1 overflow-y-auto p-4 md:p-8 max-w-7xl mx-auto w-full grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left 7 Columns: Alliance Management, Rallies & Territory */}
      <div className="lg:col-span-7 space-y-6">
        {/* Current Alliance or Create/Join */}
        {myAlliance ? (
          <section className="p-5 rounded-xl bg-[#151A24] border border-[#D4AF37]/30 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/10 pb-4">
              <div>
                <span className="text-xs font-mono-num" style={{ color: myAlliance.color }}>
                  [{myAlliance.tag}] Sovereign Coalition
                </span>
                <h1 className="font-display text-2xl font-bold text-[#ECE6D8]">
                  {myAlliance.name}
                </h1>
                <p className="text-xs text-[#989EA9] mt-1">{myAlliance.motto}</p>
              </div>

              <button
                type="button"
                onClick={onLeaveAlliance}
                className="px-3 py-1.5 rounded-lg border border-white/15 hover:border-[#DC2626] text-xs text-[#989EA9] hover:text-[#DC2626] transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                Leave
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
              <div className="p-3 rounded-lg bg-[#0B0D12] border border-white/10">
                <span className="text-[#989EA9]">Members</span>
                <div className="font-mono-num text-base font-bold text-[#ECE6D8] mt-0.5">
                  {myAlliance.memberIds.length}
                </div>
              </div>
              <div className="p-3 rounded-lg bg-[#0B0D12] border border-white/10">
                <span className="text-[#989EA9]">Sectors Held</span>
                <div className="font-mono-num text-base font-bold text-[#D4AF37] mt-0.5">
                  {myAlliance.territoryCount}
                </div>
              </div>
              <div className="p-3 rounded-lg bg-[#0B0D12] border border-white/10">
                <span className="text-[#989EA9]">Coalition Power</span>
                <div className="font-mono-num text-base font-bold text-[#10B981] mt-0.5">
                  {myAlliance.memberIds
                    .reduce((sum, id) => {
                      const m = snapshot.empires.find((e) => e.id === id);
                      return sum + (m ? m.powerScore : 0);
                    }, 0)
                    .toLocaleString()}
                </div>
              </div>
            </div>

            {/* Member Roster */}
            <div className="space-y-2">
              <h2 className="text-xs font-semibold text-[#989EA9]">Coalition Roster</h2>
              <div className="space-y-1.5 max-h-40 overflow-y-auto">
                {myAlliance.memberIds.map((mId) => {
                  const m = snapshot.empires.find((e) => e.id === mId);
                  if (!m) return null;
                  return (
                    <div
                      key={mId}
                      className="flex items-center justify-between px-3 py-2 rounded-lg bg-[#0B0D12] border border-white/10 text-xs"
                    >
                      <span className="text-[#ECE6D8] font-medium">
                        {m.name} {m.isAI ? '· AI Lord' : '· Sovereign'}
                      </span>
                      <span className="font-mono-num text-[#D4AF37]">
                        {m.powerScore.toLocaleString()} Power · ({m.x}, {m.y})
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        ) : (
          <section className="space-y-5">
            <div className="p-5 rounded-xl bg-[#151A24] border border-white/10 space-y-4">
              <div>
                <h1 className="font-display text-xl font-bold text-[#ECE6D8]">
                  Forge a New Alliance
                </h1>
                <p className="text-xs text-[#989EA9] mt-0.5">
                  Create your own banner to launch synchronized Alliance Rallies and hold Sanctuaries.
                </p>
              </div>
              <form onSubmit={handleCreate} className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <input
                  type="text"
                  maxLength={24}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Alliance Name (e.g. Obsidian Guard)"
                  className="sm:col-span-6 px-3 py-2 rounded-lg bg-[#0B0D12] border border-white/10 text-xs text-[#ECE6D8] focus:outline-none focus:border-[#D4AF37]"
                  required
                />
                <input
                  type="text"
                  maxLength={4}
                  value={tag}
                  onChange={(e) => setTag(e.target.value.toUpperCase())}
                  placeholder="TAG (2-4)"
                  className="sm:col-span-3 px-3 py-2 rounded-lg bg-[#0B0D12] border border-white/10 text-xs font-mono-num text-[#ECE6D8] focus:outline-none focus:border-[#D4AF37]"
                  required
                />
                <select
                  value={color}
                  onChange={(e) => setColor(e.target.value)}
                  className="sm:col-span-3 px-3 py-2 rounded-lg bg-[#0B0D12] border border-white/10 text-xs text-[#ECE6D8] focus:outline-none focus:border-[#D4AF37]"
                >
                  {BANNER_COLORS.map((c) => (
                    <option key={c.id} value={c.hex}>
                      {c.label}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  maxLength={80}
                  value={motto}
                  onChange={(e) => setMotto(e.target.value)}
                  placeholder="Alliance war motto..."
                  className="sm:col-span-8 px-3 py-2 rounded-lg bg-[#0B0D12] border border-white/10 text-xs text-[#ECE6D8] focus:outline-none focus:border-[#D4AF37]"
                />
                <button
                  type="submit"
                  className="sm:col-span-4 py-2 px-4 rounded-lg bg-[#D4AF37] hover:bg-[#F0CF65] text-[#0B0D12] text-xs font-semibold transition-colors cursor-pointer"
                >
                  Create Alliance
                </button>
              </form>
            </div>

            <div className="p-5 rounded-xl bg-[#151A24] border border-white/10 space-y-3">
              <h2 className="font-display text-base font-semibold text-[#ECE6D8]">
                Active Coalitions in Realm
              </h2>
              <div className="space-y-2">
                {snapshot.alliances.map((al) => (
                  <div
                    key={al.id}
                    className="p-3 rounded-lg bg-[#0B0D12] border border-white/10 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[#ECE6D8] flex items-center gap-2">
                        <span className="font-mono-num text-xs" style={{ color: al.color }}>
                          [{al.tag}]
                        </span>
                        <span className="truncate">{al.name}</span>
                      </div>
                      <p className="text-xs text-[#989EA9] truncate">
                        {al.memberIds.length} members · {al.territoryCount} sectors · {al.motto}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onJoinAlliance(al.id)}
                      className="px-3.5 py-1.5 rounded-lg bg-[#1C2230] hover:bg-[#D4AF37] hover:text-[#0B0D12] border border-[#D4AF37]/30 text-xs font-semibold text-[#ECE6D8] transition-colors shrink-0 cursor-pointer"
                    >
                      Join
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* Active Timed Rallies */}
        <section className="p-5 rounded-xl bg-[#151A24] border border-white/10 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-[#ECE6D8] flex items-center gap-2">
              <Users className="w-4 h-4 text-[#D4AF37]" />
              Active Alliance Rallies
            </h2>
            <span className="text-xs text-[#989EA9]">Launch rallies from the World Map</span>
          </div>

          {activeRallies.length === 0 ? (
            <p className="text-xs text-[#989EA9] py-3">
              No active coalition rallies staging right now. Select a hostile Citadel or Sanctuary on the World Map to call a Rally.
            </p>
          ) : (
            <div className="space-y-2.5">
              {activeRallies.map((rally) => {
                const remain = Math.max(0, Math.ceil((rally.launchAt - now) / 1000));
                const rallyTroops = rally.participants.reduce(
                  (sum, p) => sum + totalTroops(p.troops),
                  0
                );
                const canJoin =
                  playerEmpire.allianceId === rally.allianceId &&
                  !rally.participants.some((p) => p.empireId === playerEmpire.id);

                return (
                  <div
                    key={rally.id}
                    className="p-3.5 rounded-lg bg-[#0B0D12] border border-[#D4AF37]/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                  >
                    <div className="space-y-1">
                      <div className="font-semibold text-[#ECE6D8]">
                        [{rally.allianceTag}] {rally.leaderName} → {rally.targetLabel} ({rally.targetX}, {rally.targetY})
                      </div>
                      <div className="text-[#989EA9] font-mono-num">
                        {rally.participants.length} Commanders · {rallyTroops.toLocaleString()} Troops · Launches in {remain}s
                      </div>
                    </div>
                    {canJoin && (
                      <button
                        type="button"
                        onClick={() => handleQuickJoinRally(rally.id)}
                        className="px-3.5 py-1.5 rounded-lg bg-[#D4AF37] hover:bg-[#F0CF65] text-[#0B0D12] font-semibold shrink-0 cursor-pointer"
                      >
                        Join with 35% Army
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Territory Capture Overview */}
        <section className="p-5 rounded-xl bg-[#151A24] border border-white/10 space-y-3">
          <h2 className="font-display text-base font-semibold text-[#ECE6D8] flex items-center gap-2">
            <Crown className="w-4 h-4 text-[#D4AF37]" />
            Realm Sanctuaries &amp; Imperial Throne
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {sanctuariesAndThrone.map((tile) => {
              const holderAlliance = tile.ownerAllianceId
                ? snapshot.alliances.find((a) => a.id === tile.ownerAllianceId)
                : null;
              const holderEmpire = tile.ownerEmpireId
                ? snapshot.empires.find((e) => e.id === tile.ownerEmpireId)
                : null;

              return (
                <div
                  key={`${tile.x}-${tile.y}`}
                  className="p-3 rounded-lg bg-[#0B0D12] border border-white/10 space-y-1 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[#ECE6D8] flex items-center gap-1.5">
                      <Flag className="w-3.5 h-3.5 text-[#D4AF37]" />
                      {tile.label}
                    </span>
                    <span className="font-mono-num text-[#989EA9]">
                      ({tile.x}, {tile.y})
                    </span>
                  </div>
                  <p className="text-[11px] text-[#D4AF37]">{tile.buffText}</p>
                  <p className="text-[11px] text-[#989EA9]">
                    Holder:{' '}
                    <strong className="text-[#ECE6D8]">
                      {holderAlliance
                        ? `[${holderAlliance.tag}] ${holderAlliance.name}`
                        : holderEmpire
                          ? holderEmpire.name
                          : 'Neutral Imperial Guard'}
                    </strong>
                  </p>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Right 5 Columns: Live Real-Time Realm & Alliance Chat */}
      <aside className="lg:col-span-5 flex flex-col rounded-xl bg-[#151A24] border border-white/10 overflow-hidden h-[620px] lg:h-auto">
        <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between">
          <h2 className="font-display text-base font-semibold text-[#ECE6D8] flex items-center gap-2">
            <Shield className="w-4 h-4 text-[#D4AF37]" />
            War Room Dispatch
          </h2>
          <div className="flex items-center gap-1 p-0.5 rounded-lg bg-[#0B0D12]">
            <button
              type="button"
              onClick={() => setChatChannel('realm')}
              className={`px-3 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                chatChannel === 'realm' ? 'bg-[#D4AF37] text-[#0B0D12]' : 'text-[#989EA9]'
              }`}
            >
              Realm
            </button>
            <button
              type="button"
              disabled={!playerEmpire.allianceId}
              onClick={() => setChatChannel('alliance')}
              className={`px-3 py-1 rounded-md text-xs font-medium transition-colors disabled:opacity-40 cursor-pointer ${
                chatChannel === 'alliance' ? 'bg-[#10B981] text-[#0B0D12]' : 'text-[#989EA9]'
              }`}
            >
              Alliance
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-2.5 text-xs">
          {visibleChat.map((m) => (
            <div key={m.id} className="space-y-0.5">
              <div className="flex items-baseline gap-1.5">
                {m.senderTag && (
                  <span className="font-mono-num text-[11px] font-semibold text-[#D4AF37]">
                    [{m.senderTag}]
                  </span>
                )}
                <span
                  className={`font-semibold ${
                    m.senderId === 'system'
                      ? 'text-[#F59E0B]'
                      : m.senderId === playerEmpire.id
                        ? 'text-[#10B981]'
                        : 'text-[#ECE6D8]'
                  }`}
                >
                  {m.senderName}
                </span>
                <span className="text-[10px] text-[#989EA9] font-mono-num">
                  {new Date(m.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
              </div>
              <p className="text-[#ECE6D8]/90 leading-relaxed break-words">{m.text}</p>
            </div>
          ))}
        </div>

        <form onSubmit={handleSendChat} className="p-3 border-t border-white/10 flex gap-2 bg-[#10131B]">
          <input
            type="text"
            maxLength={220}
            value={chatInput}
            onChange={(e) => setChatInput(e.target.value)}
            placeholder={
              chatChannel === 'alliance'
                ? 'Coordinate with Alliance...'
                : 'Broadcast to Realm...'
            }
            className="flex-1 px-3 py-2 rounded-lg bg-[#0B0D12] border border-white/10 text-xs text-[#ECE6D8] focus:outline-none focus:border-[#D4AF37]"
          />
          <button
            type="submit"
            aria-label="Send message"
            className="px-3.5 py-2 rounded-lg bg-[#D4AF37] hover:bg-[#F0CF65] text-[#0B0D12] transition-colors cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" />
          </button>
        </form>
      </aside>
    </div>
  );
}
