import type { User } from 'firebase/auth';
import { X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { AdminPanelView } from './components/AdminPanelView';
import { AiAdvisorModal } from './components/AiAdvisorModal';
import { AllianceView } from './components/AllianceView';
import { CitadelView } from './components/CitadelView';
import { LegionsView } from './components/LegionsView';
import { LiveBattleDrawer } from './components/LiveBattleDrawer';
import { LobbyModal } from './components/LobbyModal';
import { ReportsView } from './components/ReportsView';
import { ResourceRibbon } from './components/ResourceRibbon';
import { GameViewTab, TopCommandBar } from './components/TopCommandBar';
import { WorldMapCanvas } from './components/WorldMapCanvas';
import { useGameSocket } from './hooks/useGameSocket';
import { saveEmpireProfileToFirestore, watchAuthState } from './lib/firebase';
import { soundFx } from './utils/soundFx';

export default function App() {
  const {
    connected,
    joined,
    playerEmpireId,
    snapshot,
    toasts,
    dismissToast,
    joinRealm,
    leaveRealmToLobby,
    actions,
  } = useGameSocket();

  const [activeTab, setActiveTab] = useState<GameViewTab>('citadel');
  const [muted, setMuted] = useState(false);
  const [battleModalOpen, setBattleModalOpen] = useState(false);
  const [selectedBattleId, setSelectedBattleId] = useState<string | null>(null);
  const [aiAdvisorOpen, setAiAdvisorOpen] = useState(false);

  // Firebase Auth & Admin Session State (strictly in React memory, never localStorage)
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [lobbyAdminOpen, setLobbyAdminOpen] = useState(false);

  useEffect(() => {
    return watchAuthState((user) => {
      setAuthUser(user);
    });
  }, []);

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
  } | null>(null);

  if (authUser && snapshot && playerEmpire && !playerEmpire.isAdminEmpire) {
    latestSyncStateRef.current = {
      uid: authUser.uid,
      roomId: snapshot.roomId,
      empire: playerEmpire,
    };
  } else {
    latestSyncStateRef.current = null;
  }

  // Periodic cloud save every 15 seconds while signed into Gmail
  useEffect(() => {
    if (!authUser || !joined) return;
    const timer = setInterval(() => {
      const cur = latestSyncStateRef.current;
      if (cur) {
        void saveEmpireProfileToFirestore(cur.uid, cur.roomId, cur.empire).catch(() => {
          // Non-fatal background sync error
        });
      }
    }, 15000);
    return () => {
      const cur = latestSyncStateRef.current;
      if (cur) {
        void saveEmpireProfileToFirestore(cur.uid, cur.roomId, cur.empire).catch(() => {
          // Ignore unmount flush failure
        });
      }
      clearInterval(timer);
    };
  }, [authUser, joined]);

  const handleClaimAdminCitadel = (targetRoomId: string, claimToken: string) => {
    joinRealm(targetRoomId, 'Sovereign Citadel', '#D4AF37', {
      adminClaimToken: claimToken,
    });
    setLobbyAdminOpen(false);
    setActiveTab('citadel');
  };

  if (!joined || !snapshot || !playerEmpire) {
    if (lobbyAdminOpen) {
      return (
        <div className="h-screen flex flex-col bg-[#0B0D12] text-[#ECE6D8] overflow-hidden">
          <AdminPanelView
            adminToken={adminToken}
            onSetAdminToken={setAdminToken}
            authUser={authUser}
            onClaimAdminCitadel={handleClaimAdminCitadel}
            onClose={() => setLobbyAdminOpen(false)}
          />
        </div>
      );
    }

    return (
      <>
        <LobbyModal
          connected={connected}
          authUser={authUser}
          onJoinRealm={joinRealm}
          onOpenAdminPanel={() => setLobbyAdminOpen(true)}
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
  const maxMarches = 2 + Math.floor(playerEmpire.buildings.keep.level / 3);
  const unresolvedBattles = snapshot.battles.filter((b) => !b.resolved);

  return (
    <div className="h-screen flex flex-col bg-[#0B0D12] text-[#ECE6D8] overflow-hidden">
      <TopCommandBar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        activeBattleCount={unresolvedBattles.length}
        isAdminEmpire={playerEmpire.isAdminEmpire}
        onOpenLiveBattles={() => setBattleModalOpen(true)}
        onOpenAiAdvisor={() => setAiAdvisorOpen(true)}
        onReturnLobby={() => {
          const cur = latestSyncStateRef.current;
          if (cur) {
            void saveEmpireProfileToFirestore(cur.uid, cur.roomId, cur.empire).catch(() => {});
          }
          leaveRealmToLobby();
        }}
      />

      <ResourceRibbon
        empire={playerEmpire}
        roomId={snapshot.roomId}
        activeMarchCount={activeMarchCount}
        maxMarches={maxMarches}
        muted={muted}
        syncedEmail={authUser?.email ?? null}
        onToggleMute={handleToggleMute}
      />

      <main className="flex-1 flex flex-col min-h-0 overflow-hidden">
        {activeTab === 'citadel' && (
          <CitadelView
            empire={playerEmpire}
            onUpgradeBuilding={actions.upgradeBuilding}
            onInstantFinish={actions.instantFinishBuilding}
            onTrainTroops={actions.trainTroops}
            onResearchTech={actions.researchTech}
            onEmpowerDragon={actions.empowerDragon}
            onSwitchDragonAspect={actions.switchDragonAspect}
            onActivateDragonShout={actions.activateDragonShout}
            onTavernSummon={actions.tavernSummon}
            onChooseClass={actions.chooseClass}
            onClaimQuest={actions.claimQuest}
            onToggleAutoPilot={actions.toggleAutoPilot}
            onOpenAiAdvisor={() => setAiAdvisorOpen(true)}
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
          />
        )}

        {activeTab === 'legions' && (
          <LegionsView
            empire={playerEmpire}
            onRecruitHero={actions.recruitHero}
            onUpgradeHero={actions.upgradeHero}
            onTavernSummon={actions.tavernSummon}
            onEmpowerDragon={actions.empowerDragon}
            onSwitchDragonAspect={actions.switchDragonAspect}
            onActivateDragonShout={actions.activateDragonShout}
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

        {activeTab === 'reports' && (
          <ReportsView snapshot={snapshot} playerEmpire={playerEmpire} />
        )}

        {activeTab === 'admin' && (
          <AdminPanelView
            adminToken={adminToken}
            onSetAdminToken={setAdminToken}
            currentRoomId={snapshot.roomId}
            authUser={authUser}
            onClaimAdminCitadel={handleClaimAdminCitadel}
          />
        )}
      </main>

      {aiAdvisorOpen && (
        <AiAdvisorModal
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

      {/* Toast Feed */}
      {toasts.length > 0 && (
        <div className="fixed bottom-4 right-4 z-40 space-y-2 w-80 max-w-[calc(100vw-2rem)]">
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
