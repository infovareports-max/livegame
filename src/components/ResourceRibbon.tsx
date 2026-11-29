import { AlertTriangle, CloudCheck, Cpu, Gem, Loader2, Lock, Shield, Volume2, VolumeX } from 'lucide-react';
import { Empire, totalTroops } from '../shared/gameTypes';

interface ResourceRibbonProps {
  empire: Empire;
  roomId: string;
  activeMarchCount: number;
  maxMarches: number;
  muted: boolean;
  e2eeActive?: boolean;
  syncedEmail?: string | null;
  cloudSyncStatus?: 'synced' | 'saving' | 'error';
  cloudSyncError?: string | null;
  onRetrySync?: () => void;
  onToggleMute: () => void;
  onOpenStore: () => void;
}

export function ResourceRibbon({
  empire,
  roomId,
  activeMarchCount,
  maxMarches,
  muted,
  e2eeActive = false,
  syncedEmail,
  cloudSyncStatus = 'synced',
  cloudSyncError = null,
  onRetrySync,
  onToggleMute,
  onOpenStore,
}: ResourceRibbonProps) {
  const standingArmy = totalTroops(empire.troops);
  const shieldActive = empire.shieldUntil > Date.now();
  const shieldHours = shieldActive
    ? Math.max(0.1, (empire.shieldUntil - Date.now()) / 3600000).toFixed(1)
    : null;

  return (
    <div className="bg-[#10131B] border-b border-white/10 px-3 sm:px-4 md:px-8 py-1.5 sm:py-2 flex items-center justify-between gap-3 text-[11px] sm:text-xs overflow-x-auto no-scrollbar whitespace-nowrap shrink-0">
      {/* Left: Resource Economy Ledger + Scrolls & Crystals */}
      <div className="flex items-center gap-x-2.5 sm:gap-x-3.5 text-[#ECE6D8] shrink-0">
        <div className="flex items-baseline gap-1">
          <span className="text-[#989EA9]">Food</span>
          <span className="font-mono-num font-semibold text-[#ECE6D8]">
            {Math.floor(empire.resources.food).toLocaleString()}
          </span>
          <span className="hidden md:inline font-mono-num text-[11px] text-[#10B981]">
            +{empire.productionRates.food}/s
          </span>
        </div>
        <span className="text-white/20" aria-hidden="true">·</span>
        <div className="flex items-baseline gap-1">
          <span className="text-[#989EA9]">Timber</span>
          <span className="font-mono-num font-semibold text-[#ECE6D8]">
            {Math.floor(empire.resources.timber).toLocaleString()}
          </span>
          <span className="hidden md:inline font-mono-num text-[11px] text-[#10B981]">
            +{empire.productionRates.timber}/s
          </span>
        </div>
        <span className="text-white/20" aria-hidden="true">·</span>
        <div className="flex items-baseline gap-1">
          <span className="text-[#989EA9]">Iron</span>
          <span className="font-mono-num font-semibold text-[#ECE6D8]">
            {Math.floor(empire.resources.iron).toLocaleString()}
          </span>
          <span className="hidden md:inline font-mono-num text-[11px] text-[#10B981]">
            +{empire.productionRates.iron}/s
          </span>
        </div>
        <span className="text-white/20" aria-hidden="true">·</span>
        <div className="flex items-baseline gap-1">
          <span className="text-[#989EA9]">Gold</span>
          <span className="font-mono-num font-semibold text-[#D4AF37]">
            {Math.floor(empire.resources.gold).toLocaleString()}
          </span>
          <span className="hidden md:inline font-mono-num text-[11px] text-[#D4AF37]/80">
            +{empire.productionRates.gold}/s
          </span>
        </div>
        <span className="text-white/20" aria-hidden="true">·</span>
        <div className="flex items-baseline gap-1">
          <span className="text-[#989EA9]">Scrolls</span>
          <span className="font-mono-num font-semibold text-[#38BDF8]">{empire.scrolls}</span>
        </div>
        <span className="text-white/20" aria-hidden="true">·</span>
        <div className="flex items-baseline gap-1">
          <span className="text-[#989EA9]">Crystals</span>
          <span className="font-mono-num font-semibold text-[#F59E0B]">{empire.crystals}</span>
        </div>
        <span className="text-white/20" aria-hidden="true">·</span>
        <button
          type="button"
          onClick={onOpenStore}
          title="Open Imperial Diamond Store"
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#0C2538] border border-[#38BDF8]/40 text-[#7DD3FC] hover:border-[#38BDF8] font-mono-num font-semibold cursor-pointer"
        >
          <Gem className="w-3 h-3" />
          {Math.floor(empire.diamonds).toLocaleString()}
        </button>
      </div>

      {/* Right: Shield, Sync Status, Auto-Pilot, Class, Army, Marches, Power & Audio */}
      <div className="flex items-center gap-x-2.5 sm:gap-x-3 text-[#989EA9] shrink-0">
        {shieldHours && (
          <>
            <span className="inline-flex items-center gap-1 text-[#38BDF8] font-semibold font-mono-num">
              <Shield className="w-3 h-3" />
              {shieldHours}h
            </span>
            <span className="text-white/20" aria-hidden="true">·</span>
          </>
        )}
        {empire.isAdminEmpire && empire.autoPilot && (
          <>
            <span className="inline-flex items-center gap-1 text-[#10B981] font-semibold">
              <Cpu className="w-3 h-3" />
              Auto-Pilot
            </span>
            <span className="text-white/20" aria-hidden="true">·</span>
          </>
        )}
        {e2eeActive && (
          <>
            <span
              className="hidden sm:inline-flex items-center gap-1 text-[#10B981] font-semibold"
              title="End-to-End Encrypted WebSocket Tunnel (ECDH P-256 + AES-256-GCM)"
            >
              <Lock className="w-3 h-3" />
              E2EE
            </span>
            <span className="hidden sm:inline text-white/20" aria-hidden="true">·</span>
          </>
        )}
        {syncedEmail && (
          <>
            {cloudSyncStatus === 'error' ? (
              <button
                type="button"
                onClick={onRetrySync}
                title={
                  cloudSyncError
                    ? `Cloud sync error: ${cloudSyncError}. Click to retry.`
                    : `Cloud sync failed for ${syncedEmail}. Click to retry.`
                }
                aria-label={
                  cloudSyncError
                    ? `Sync Error: ${cloudSyncError}. Click to retry.`
                    : 'Sync Error. Click to retry.'
                }
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-[#DC2626]/40 bg-[#DC2626]/10 text-[#FCA5A5] hover:bg-[#DC2626]/20 transition-colors cursor-pointer max-w-[230px]"
              >
                <AlertTriangle className="w-3 h-3 shrink-0" />
                <span className="truncate">
                  {cloudSyncError ? `Sync Error: ${cloudSyncError} · Retry` : 'Sync Error · Retry'}
                </span>
              </button>
            ) : (
              <span
                className={`hidden lg:inline-flex items-center gap-1 ${
                  cloudSyncStatus === 'saving' ? 'text-[#D4AF37]' : 'text-[#10B981]'
                }`}
                title={`Cloud synced to ${syncedEmail}`}
              >
                {cloudSyncStatus === 'saving' ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <CloudCheck className="w-3 h-3" />
                )}
                {cloudSyncStatus === 'saving' ? 'Saving...' : 'Saved'}
              </span>
            )}
            <span
              className={`${cloudSyncStatus === 'error' ? 'inline' : 'hidden lg:inline'} text-white/20`}
              aria-hidden="true"
            >
              ·
            </span>
          </>
        )}
        {empire.empireClass !== 'none' && (
          <>
            <span className="hidden sm:inline capitalize text-[#D4AF37] font-medium">
              {empire.empireClass}
            </span>
            <span className="hidden sm:inline text-white/20" aria-hidden="true">·</span>
          </>
        )}
        <span>
          Army <strong className="font-mono-num text-[#ECE6D8]">{standingArmy.toLocaleString()}</strong>
        </span>
        <span className="text-white/20" aria-hidden="true">·</span>
        <span>
          Marches{' '}
          <strong className="font-mono-num text-[#ECE6D8]">
            {activeMarchCount}/{maxMarches}
          </strong>
        </span>
        <span className="text-white/20" aria-hidden="true">·</span>
        <span>
          Power <strong className="font-mono-num text-[#D4AF37]">{empire.powerScore.toLocaleString()}</strong>
        </span>
        <span className="hidden sm:inline text-white/20" aria-hidden="true">·</span>
        <span className="hidden sm:inline font-mono-num text-[#ECE6D8]">
          {roomId} ({empire.x}, {empire.y})
        </span>
        <button
          type="button"
          onClick={onToggleMute}
          title={muted ? 'Unmute Sound Effects' : 'Mute Sound Effects'}
          aria-label={muted ? 'Unmute Sound Effects' : 'Mute Sound Effects'}
          className="ml-0.5 p-1 rounded hover:bg-white/10 text-[#989EA9] hover:text-[#ECE6D8] transition-colors cursor-pointer"
        >
          {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
        </button>
      </div>
    </div>
  );
}
