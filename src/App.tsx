import type { User } from 'firebase/auth';
import {
  Castle,
  Crown,
  Globe,
  ScrollText,
  ShieldAlert,
  Store,
  Swords,
  Users,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AdminPanelView } from './components/AdminPanelView';
import { AiAdvisorModal } from './components/AiAdvisorModal';
import { AllianceView } from './components/AllianceView';
import { CitadelView } from './components/CitadelView';
import { ImperialHallView } from './components/ImperialHallView';
import { ImperialStoreModal } from './components/ImperialStoreModal';
import { LegionsView } from './components/LegionsView';
import { LiveBattleDrawer } from './components/LiveBattleDrawer';
import { LobbyModal } from './components/LobbyModal';
import { QuestsPanelModal } from './components/QuestsPanelModal';
import { ReportsView } from './components/ReportsView';
import { ResourceRibbon } from './components/ResourceRibbon';
import { GameViewTab, TopCommandBar } from './components/TopCommandBar';
import { TradeCenterView } from './components/TradeCenterView';
import { VictoryBannerOverlay } from './components/VictoryBannerOverlay';
import { WorldMapCanvas } from './components/WorldMapCanvas';
import { useGameSocket } from './hooks/useGameSocket';
import {
  formatFirestoreSyncError,
  getFreshIdToken,
  isAdminEmail,
  saveEmpireProfileToFirestore,
  syncRealtimePresenceAndSnapshot,
  watchAuthState,
} from './lib/firebase';
import { totalTroops } from './shared/gameTypes';
import { soundFx } from './utils/soundFx';

export default function App() {
  const {
    connected,
    e2eeActive,
    profileSeal,
    joined,
    playerEmpireId,
    snapshot,
    toasts,
    dismissToast,
    activeCelebration,
    dismissCelebration,
    lastSummonResult,
    dismissSummonResult,
    joinRealm,
    leaveRealmToLobby,
    actions,
  } = useGameSocket();

  const [activeTab, setActiveTab] = useState<GameViewTab>('citadel');
  const [muted, setMuted] = useState(false);
  const [battleModalOpen, setBattleModalOpen] = useState(false);
  const [selectedBattleId, setSelectedBattleId] = useState<string | null>(null);
  const [aiAdvisorOpen, setAiAdvisorOpen] = useState(false);
  const [storeOpen, setStoreOpen] = useState(false);
  const [questsOpen, setQuestsOpen] = useState(false);
  const [cloudSyncStatus, setCloudSyncStatus] = useState<'synced' | 'saving' | 'error'>('synced');
  const [cloudSyncError, setCloudSyncError] = useState<string | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const [authUser, setAuthUser] = useState<User | null>(null);

  useEffect(() => {
    return watchAuthState((user) => {
      setAuthUser(user);
      if (!user) {
        leaveRealmToLobby();
      }
    });
  }, [leaveRealmToLobby]);

  const isAdminUser = Boolean(
    authUser?.emailVerified && isAdminEmail(authUser?.email)
  );

  // If user is on admin tab without admin privilege, reset to citadel
  useEffect(() => {
    if (activeTab === 'admin' && !isAdminUser) {
      setActiveTab('citadel');
    }
  }, [activeTab, isAdminUser]);

  const handleToggleMute = () => {
    setMuted((prev) => {
      const next = !prev;
      soundFx.muted = next;
      return next;
    });
  };

  const playerEmpire =
    snapshot && playerEmpireId
      ? snapshot.empires.find((e) => e.id === playerEmpireId) ?? null
      : null;

  const latestSyncStateRef = useRef<{
    uid: string;
    roomId: string;
    empire: NonNullable<typeof playerEmpire>;
    profileSeal: string | null;
  } | null>(null);

  // Save BOTH regular players AND Admin Citadel to Firestore so restarts never wipe any progress
  if (authUser && snapshot && playerEmpire) {
    latestSyncStateRef.current = {
      uid: authUser.uid,
      roomId: snapshot.roomId,
      empire: playerEmpire,
      profileSeal,
    };
  } else {
    latestSyncStateRef.current = null;
  }

  const flushCloudSave = useCallback(async () => {
    const cur = latestSyncStateRef.current;
    if (!cur) return;
    if (mountedRef.current) {
      setCloudSyncStatus('saving');
    }
    try {
      await saveEmpireProfileToFirestore(cur.uid, cur.roomId, cur.empire, cur.profileSeal ?? undefined);
      void syncRealtimePresenceAndSnapshot(cur.uid, cur.roomId, cur.empire);
      if (mountedRef.current) {
        setCloudSyncStatus('synced');
        setCloudSyncError(null);
      }
    } catch (error) {
      if (mountedRef.current) {
        setCloudSyncStatus('error');
        setCloudSyncError(formatFirestoreSyncError(error));
      }
    }
  }, []);

  // Save immediately on join, periodically every 15s, and on pagehide / tab hide
  useEffect(() => {
    if (!authUser || !joined || !snapshot || !playerEmpire) return;
    void flushCloudSave();

    const timer = setInterval(() => {
      void flushCloudSave();
    }, 15000);

    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        void flushCloudSave();
      }
    };
    const onPageHide = () => {
      void flushCloudSave();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onPageHide);

    return () => {
      const cur = latestSyncStateRef.current;
      if (cur) {
        void saveEmpireProfileToFirestore(
          cur.uid,
          cur.roomId,
          cur.empire,
          cur.profileSeal ?? undefined
        ).catch(() => {});
      }
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onPageHide);
    };
  }, [authUser, joined, snapshot?.roomId, playerEmpire?.id, flushCloudSave]);

  // Debounced immediate cloud save when key progression mutates
  const progressionFingerprint = playerEmpire
    ? [
        playerEmpire.powerScore,
        playerEmpire.buildings.keep.level,
        Math.floor(playerEmpire.diamonds),
        playerEmpire.scrolls,
        playerEmpire.crystals,
        playerEmpire.shieldUntil,
        playerEmpire.x,
        playerEmpire.y,
        totalTroops(playerEmpire.troops),
        playerEmpire.claimedQuests.length,
        playerEmpire.dailyQuests?.upgradesCompleted ?? 0,
        playerEmpire.dailyQuests?.troopsTrained ?? 0,
        playerEmpire.dailyQuests?.marchesSent ?? 0,
        playerEmpire.dailyQuests?.tradeActions ?? 0,
        playerEmpire.dailyQuests?.bossOrPvpBattles ?? 0,
        playerEmpire.dailyQuests?.claimedIds.length ?? 0,
        playerEmpire.tavernPity ?? 0,
        profileSeal ?? '',
        Object.values(playerEmpire.heroes)
          .map((h) => `${h.unlocked ? 1 : 0}.${h.cards ?? 0}.${h.stars ?? 1}`)
          .join(','),
        JSON.stringify(playerEmpire.buildingLayout),
      ].join(':')
    : '';

  useEffect(() => {
    if (!authUser || !joined || !playerEmpire || !progressionFingerprint) return;
    const t = setTimeout(() => {
      void flushCloudSave();
    }, 1200);
    return () => clearTimeout(t);
  }, [authUser, joined, playerEmpire?.id, progressionFingerprint, flushCloudSave]);

  const handleClaimAdminCitadel = async (targetRoomId: string) => {
    if (!authUser || !isAdminUser) return;
    const idToken = await getFreshIdToken();
    if (!idToken) return;
    joinRealm(targetRoomId, 'Sovereign Citadel', '#D4AF37', {
      idToken,
      firebaseUid: authUser.uid,
      claimAdminCitadel: true,
    });
    setActiveTab('citadel');
  };

  if (!joined || !snapshot || !playerEmpire || !authUser || !authUser.emailVerified) {
    return (
      <>
        <LobbyModal
          connected={connected}
          authUser={authUser}
          onJoinRealm={joinRealm}
        />
        {toasts.length > 0 && (
          <div className="fixed bottom-4 right-4 z-50 space-y-2 w-80 max-w-[calc(100vw-2rem)]">
            {toasts.map((t) => (
              <div
                key={t.id}
                className="p-3 rounded-lg bg-[#151A24] border border-[#DC2626]/50 text-xs shadow-xl flex items-start justify-between gap-2"
              >
                <div>
                  <div className="font-semibold text-[#ECE6D8]">{t.title}</div>
                  <div className="text-[#989EA9] mt-0.5">{t.detail}</div>
                </div>
                <button
                  type="button"
                  onClick={() => dismissToast(t.id)}
                  className="text-[#989EA9] hover:text-[#ECE6D8] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </>
    );
  }

  const activeMarchCount = snapshot.marches.filter((m) => m.empireId === playerEmpire.id).length;
  const maxMarches = 2 + Math.floor(playerEmpire.buildings.keep.level / 2);
  const unresolvedBattles = snapshot.battles.filter((b) => !b.resolved);

  const mobileNavItems: Array<{
    id: GameViewTab;
    label: string;
    icon: typeof Castle;
  }> = [
    { id: 'citadel', label: 'Citadel', icon: Castle },
    { id: 'map', label: 'Map', icon: Globe },
    { id: 'legions', label: 'Legions', icon: Swords },
    { id: 'trade', label: 'Trade', icon: Store },
    { id: 'alliance', label: 'Alliance', icon: Users },
    { id: 'imperial', label: 'Imperial', icon: Crown },
    { id: 'reports', label: 'Reports', icon: ScrollText },
  ];
  if (isAdminUser) {
    mobileNavItems.push({ id: 'admin', label: 'Admin', icon: ShieldAlert });
  }

  return (
    <div className="h-dvh flex flex-col bg-[#0B0D12] text-[#ECE6D8] overflow-hidden">
      <TopCommandBar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        activeBattleCount={unresolvedBattles.length}
        diamonds={playerEmpire.diamonds}
        isAdminUser={isAdminUser}
        isAdminEmpire={playerEmpire.isAdminEmpire}
        onOpenStore={() => setStoreOpen(true)}
        onOpenLiveBattles={() => setBattleModalOpen(true)}
        onOpenAiAdvisor={() => setAiAdvisorOpen(true)}
        onReturnLobby={() => {
          void flushCloudSave();
          leaveRealmToLobby();
        }}
      />

      <ResourceRibbon
        empire={playerEmpire}
        roomId={snapshot.roomId}
        activeMarchCount={activeMarchCount}
        maxMarches={maxMarches}
        muted={muted}
        e2eeActive={e2eeActive}
        syncedEmail={authUser?.email ?? null}
        cloudSyncStatus={cloudSyncStatus}
        cloudSyncError={cloudSyncError}
        onRetrySync={() => void flushCloudSave()}
        onToggleMute={handleToggleMute}
        onOpenStore={() => setStoreOpen(true)}
      />

      <main className="flex-1 flex flex-col min-h-0 overflow-hidden">
        {activeTab === 'citadel' && (
          <CitadelView
            empire={playerEmpire}
            onUpgradeBuilding={actions.upgradeBuilding}
            onInstantFinish={actions.instantFinishBuilding}
            onMoveBuilding={actions.moveBuilding}
            onResetBuildingLayout={actions.resetBuildingLayout}
            onTrainTroops={actions.trainTroops}
            onResearchTech={actions.researchTech}
            onEmpowerDragon={actions.empowerDragon}
            onSwitchDragonAspect={actions.switchDragonAspect}
            onActivateDragonShout={actions.activateDragonShout}
            onTavernSummon={actions.tavernSummon}
            onChooseClass={actions.chooseClass}
            onToggleAutoPilot={actions.toggleAutoPilot}
            onHealWounded={actions.healWoundedTroops}
            onBuildWallTraps={actions.buildWallTraps}
            onActivateShield={actions.activateShield}
            onOpenStore={() => setStoreOpen(true)}
            onOpenTradeCenter={() => setActiveTab('trade')}
            onOpenAiAdvisor={() => setAiAdvisorOpen(true)}
            onOpenQuests={() => setQuestsOpen(true)}
            onGoToMap={() => setActiveTab('map')}
          />
        )}

        {activeTab === 'map' && (
          <WorldMapCanvas
            snapshot={snapshot}
            playerEmpire={playerEmpire}
            onDispatchMarch={actions.dispatchMarch}
            onRecallMarch={actions.recallMarch}
            onCreateRally={actions.createRally}
            onOpenBattle={(battleId) => {
              setSelectedBattleId(battleId);
              setBattleModalOpen(true);
            }}
            onTeleport={actions.teleportEmpire}
            onActivateShield={actions.activateShield}
            onOpenTradeCenter={() => setActiveTab('trade')}
            celebrationTrigger={activeCelebration}
          />
        )}

        {activeTab === 'legions' && (
          <LegionsView
            empire={playerEmpire}
            onRecruitHero={actions.recruitHero}
            onUnlockHeroByCards={actions.unlockHeroByCards}
            onPromoteHeroStar={actions.promoteHeroStar}
            onUpgradeHero={actions.upgradeHero}
            onTavernSummon={actions.tavernSummon}
            summonResult={lastSummonResult}
            onDismissSummonResult={dismissSummonResult}
            onEmpowerDragon={actions.empowerDragon}
            onSwitchDragonAspect={actions.switchDragonAspect}
            onActivateDragonShout={actions.activateDragonShout}
            onCraftGear={actions.craftGear}
          />
        )}

        {activeTab === 'trade' && (
          <TradeCenterView
            snapshot={snapshot}
            playerEmpire={playerEmpire}
            onExchangeResources={actions.exchangeResources}
            onPostOffer={actions.postTradeOffer}
            onAcceptOffer={actions.acceptTradeOffer}
            onCancelOffer={actions.cancelTradeOffer}
          />
        )}

        {activeTab === 'alliance' && (
          <AllianceView
            snapshot={snapshot}
            playerEmpire={playerEmpire}
            onCreateAlliance={actions.createAlliance}
            onJoinAlliance={actions.joinAlliance}
            onLeaveAlliance={actions.leaveAlliance}
            onJoinRally={actions.joinRally}
            onSendChat={actions.sendChat}
          />
        )}

        {activeTab === 'imperial' && (
          <ImperialHallView
            snapshot={snapshot}
            playerEmpire={playerEmpire}
            onIssueDecree={actions.issueEmperorDecree}
            onPlaceBounty={actions.placeBounty}
          />
        )}

        {activeTab === 'reports' && (
          <ReportsView snapshot={snapshot} playerEmpire={playerEmpire} />
        )}

        {activeTab === 'admin' && isAdminUser && (
          <AdminPanelView
            currentRoomId={snapshot.roomId}
            authUser={authUser}
            onClaimAdminCitadel={(roomId) => void handleClaimAdminCitadel(roomId)}
          />
        )}
      </main>

      {/* Dedicated Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobile Empire Navigation"
        className="md:hidden h-14 bg-[#0B0D12] border-t border-[#D4AF37]/25 flex items-stretch overflow-x-auto no-scrollbar shrink-0 z-40"
      >
        {mobileNavItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`flex-1 min-w-[54px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors cursor-pointer ${
                active
                  ? 'text-[#D4AF37] bg-[#151A24]'
                  : item.id === 'admin'
                    ? 'text-[#D4AF37]/75'
                    : 'text-[#989EA9] hover:text-[#ECE6D8]'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate max-w-full px-0.5">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {storeOpen && (
        <ImperialStoreModal
          empire={playerEmpire}
          onClose={() => setStoreOpen(false)}
          onBuyItem={actions.buyShopItem}
          onActivateShield={actions.activateShield}
          onRandomTeleport={() => {
            actions.teleportEmpire({ mode: 'random' });
            setStoreOpen(false);
            setActiveTab('map');
          }}
        />
      )}

      {questsOpen && (
        <QuestsPanelModal
          empire={playerEmpire}
          onClaimDailyQuest={actions.claimDailyQuest}
          onClaimQuest={actions.claimQuest}
          onClose={() => setQuestsOpen(false)}
        />
      )}

      {aiAdvisorOpen && (
        <AiAdvisorModal
          authUser={authUser}
          isAdminUser={isAdminUser}
          roomId={snapshot.roomId}
          empireId={playerEmpire.id}
          empireName={playerEmpire.name}
          onClose={() => setAiAdvisorOpen(false)}
        />
      )}

      {battleModalOpen && (
        <LiveBattleDrawer
          battles={snapshot.battles}
          selectedBattleId={selectedBattleId}
          playerEmpire={playerEmpire}
          onSelectBattle={(id) => setSelectedBattleId(id)}
          onCastSkill={actions.castBattleSkill}
          onClose={() => setBattleModalOpen(false)}
        />
      )}

      <VictoryBannerOverlay
        celebration={activeCelebration}
        onDismiss={dismissCelebration}
      />

      {/* Toast Feed */}
      {toasts.length > 0 && (
        <div className="fixed bottom-16 md:bottom-4 right-3 sm:right-4 z-40 space-y-2 w-80 max-w-[calc(100vw-1.5rem)]">
          {toasts.map((t) => {
            const borderColor =
              t.kind === 'error' || t.kind === 'warning'
                ? 'border-[#DC2626]/60'
                : t.kind === 'victory'
                  ? 'border-[#10B981]/60'
                  : t.kind === 'battle'
                    ? 'border-[#F59E0B]/60'
                    : 'border-[#D4AF37]/40';
            return (
              <div
                key={t.id}
                className={`p-3 rounded-lg bg-[#151A24] border ${borderColor} text-xs shadow-xl flex items-start justify-between gap-2`}
              >
                <div>
                  <div className="font-semibold text-[#ECE6D8]">{t.title}</div>
                  <div className="text-[#989EA9] mt-0.5">{t.detail}</div>
                </div>
                <button
                  type="button"
                  onClick={() => dismissToast(t.id)}
                  aria-label="Dismiss notification"
                  className="text-[#989EA9] hover:text-[#ECE6D8] shrink-0 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
