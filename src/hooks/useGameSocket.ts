import { useCallback, useEffect, useRef, useState } from 'react';
import {
  empireToSavedProfile,
  getFreshIdToken,
  loadSavedPlayerProfile,
} from '../lib/firebase';
import type {
  BuildingId,
  ClientWsMessage,
  DragonAspect,
  DragonShoutType,
  EmpireClass,
  HeroId,
  MissionType,
  RealmSnapshot,
  ResourceType,
  SavedProfilePayload,
  ServerWsMessage,
  ShopItemId,
  TechId,
  TroopBag,
  TroopType,
  VictoryCelebration,
  WallTrapBag,
} from '../shared/gameTypes';
import { soundFx } from '../utils/soundFx';

export interface GameToast {
  id: string;
  kind: 'info' | 'warning' | 'battle' | 'victory' | 'error';
  title: string;
  detail: string;
}

export interface JoinRealmOptions {
  idToken: string;
  firebaseUid: string;
  savedProfile?: SavedProfilePayload;
  claimAdminCitadel?: boolean;
}

export function useGameSocket() {
  const wsRef = useRef<WebSocket | null>(null);
  const sessionTokenRef = useRef<string | null>(null);
  const joinParamsRef = useRef<{
    roomId: string;
    playerName: string;
    bannerColor: string;
    firebaseUid: string;
    claimAdminCitadel?: boolean;
  } | null>(null);

  const latestSavedProfileRef = useRef<SavedProfilePayload | null>(null);

  const [connected, setConnected] = useState(false);
  const [joined, setJoined] = useState(false);
  const [playerEmpireId, setPlayerEmpireId] = useState<string | null>(null);
  const [snapshot, setSnapshot] = useState<RealmSnapshot | null>(null);
  const [toasts, setToasts] = useState<GameToast[]>([]);
  const [activeCelebration, setActiveCelebration] = useState<VictoryCelebration | null>(null);

  useEffect(() => {
    const uid = joinParamsRef.current?.firebaseUid;
    if (!uid || !snapshot || !playerEmpireId) return;
    const emp = snapshot.empires.find((e) => e.id === playerEmpireId);
    if (emp) {
      latestSavedProfileRef.current = empireToSavedProfile(uid, snapshot.roomId, emp);
    }
  }, [snapshot, playerEmpireId]);

  const dismissCelebration = useCallback(() => {
    setActiveCelebration(null);
  }, []);

  const pushToast = useCallback((toast: Omit<GameToast, 'id'>) => {
    const id = `t_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const sendRaw = useCallback(
    (msg: ClientWsMessage) => {
      const ws = wsRef.current;
      if (!ws || ws.readyState !== WebSocket.OPEN) {
        pushToast({
          kind: 'error',
          title: 'Connection Lost',
          detail: 'Reconnecting to realm server...',
        });
        return;
      }
      ws.send(JSON.stringify(msg));
    },
    [pushToast]
  );

  const connectWs = useCallback(() => {
    if (
      wsRef.current &&
      (wsRef.current.readyState === WebSocket.OPEN ||
        wsRef.current.readyState === WebSocket.CONNECTING)
    ) {
      return;
    }
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws`;
    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    ws.onopen = async () => {
      setConnected(true);
      if (joinParamsRef.current) {
        const params = joinParamsRef.current;
        const freshToken = await getFreshIdToken().catch(() => null);
        if (!freshToken || ws.readyState !== WebSocket.OPEN) return;

        // Ensure reconnect after Render restart restores saved progress instead of wiping to Lv.1
        let savedForReconnect = latestSavedProfileRef.current ?? undefined;
        if (!savedForReconnect && params.firebaseUid) {
          const fromCloud = await loadSavedPlayerProfile(params.firebaseUid).catch(() => null);
          if (fromCloud) savedForReconnect = fromCloud;
        }
        if (ws.readyState !== WebSocket.OPEN) return;

        ws.send(
          JSON.stringify({
            type: 'room:join',
            payload: {
              ...params,
              idToken: freshToken,
              sessionToken: sessionTokenRef.current ?? undefined,
              savedProfile: savedForReconnect,
            },
          } satisfies ClientWsMessage)
        );
      }
    };

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data as string) as ServerWsMessage;
        if (msg.type === 'room:joined') {
          sessionTokenRef.current = msg.payload.sessionToken;
          setPlayerEmpireId(msg.payload.playerEmpireId);
          setSnapshot(msg.payload.snapshot);
          setJoined(true);
          soundFx.playWarHorn();
        } else if (msg.type === 'realm:sync') {
          setSnapshot(msg.payload);
        } else if (msg.type === 'game:event') {
          pushToast({
            kind: msg.payload.kind,
            title: msg.payload.title,
            detail: msg.payload.detail,
          });
          if (msg.payload.celebration) {
            setActiveCelebration(msg.payload.celebration);
          }
          if (msg.payload.kind === 'victory') soundFx.playVictory();
          else if (msg.payload.kind === 'battle') soundFx.playWarHorn();
          else if (msg.payload.kind === 'info') soundFx.playBuildHammer();
        } else if (msg.type === 'error') {
          pushToast({ kind: 'error', title: 'Command Rejected', detail: msg.payload.message });
        }
      } catch {
        // Ignore malformed frame
      }
    };

    ws.onclose = () => {
      setConnected(false);
      wsRef.current = null;
      setTimeout(() => {
        connectWs();
      }, 1500);
    };
  }, [pushToast]);

  useEffect(() => {
    connectWs();
    return () => {
      wsRef.current?.close();
    };
  }, [connectWs]);

  const joinRealm = useCallback(
    (
      roomId: string,
      playerName: string,
      bannerColor: string,
      opts: JoinRealmOptions
    ) => {
      if (opts.savedProfile) {
        latestSavedProfileRef.current = opts.savedProfile;
      }
      joinParamsRef.current = {
        roomId,
        playerName,
        bannerColor,
        firebaseUid: opts.firebaseUid,
        claimAdminCitadel: opts.claimAdminCitadel,
      };
      sendRaw({
        type: 'room:join',
        payload: {
          roomId,
          playerName,
          bannerColor,
          sessionToken: opts.claimAdminCitadel ? undefined : sessionTokenRef.current ?? undefined,
          idToken: opts.idToken,
          firebaseUid: opts.firebaseUid,
          savedProfile: opts.savedProfile,
          claimAdminCitadel: opts.claimAdminCitadel,
        },
      });
    },
    [sendRaw]
  );

  const leaveRealmToLobby = useCallback(() => {
    sessionTokenRef.current = null;
    joinParamsRef.current = null;
    latestSavedProfileRef.current = null;
    setJoined(false);
    setPlayerEmpireId(null);
    setActiveCelebration(null);
  }, []);

  const actions = {
    upgradeBuilding: (buildingId: BuildingId) => {
      soundFx.playBuildHammer();
      sendRaw({ type: 'building:upgrade', payload: { buildingId } });
    },
    instantFinishBuilding: (buildingId: BuildingId, useSpeedup?: boolean) => {
      soundFx.playClick();
      sendRaw({ type: 'building:instant', payload: { buildingId, useSpeedup } });
    },
    moveBuilding: (buildingId: BuildingId, gx: number, gy: number) => {
      soundFx.playBuildHammer();
      sendRaw({ type: 'building:move', payload: { buildingId, gx, gy } });
    },
    resetBuildingLayout: () => {
      soundFx.playClick();
      sendRaw({ type: 'building:reset_layout', payload: {} });
    },
    trainTroops: (troopType: TroopType, count: number) => {
      soundFx.playClick();
      sendRaw({ type: 'troop:train', payload: { troopType, count } });
    },
    researchTech: (techId: TechId) => {
      soundFx.playClick();
      sendRaw({ type: 'tech:research', payload: { techId } });
    },
    recruitHero: (heroId: HeroId) => {
      soundFx.playVictory();
      sendRaw({ type: 'hero:recruit', payload: { heroId } });
    },
    tavernSummon: (useScroll: boolean) => {
      soundFx.playVictory();
      sendRaw({ type: 'hero:tavern_summon', payload: { useScroll } });
    },
    upgradeHero: (heroId: HeroId) => {
      soundFx.playClick();
      sendRaw({ type: 'hero:upgrade', payload: { heroId } });
    },
    chooseClass: (empireClass: EmpireClass) => {
      soundFx.playVictory();
      sendRaw({ type: 'empire:choose_class', payload: { empireClass } });
    },
    toggleAutoPilot: (enabled: boolean) => {
      soundFx.playClick();
      sendRaw({ type: 'empire:toggle_autopilot', payload: { enabled } });
    },
    teleportEmpire: (payload: { mode: 'targeted' | 'random'; targetX?: number; targetY?: number }) => {
      soundFx.playVictory();
      sendRaw({ type: 'empire:teleport', payload });
    },
    activateShield: (duration: '8h' | '24h', useInventory: boolean) => {
      soundFx.playVictory();
      sendRaw({ type: 'empire:activate_shield', payload: { duration, useInventory } });
    },
    buyShopItem: (itemId: ShopItemId, quantity = 1) => {
      soundFx.playVictory();
      sendRaw({ type: 'shop:buy', payload: { itemId, quantity } });
    },
    exchangeResources: (fromResource: ResourceType, toResource: ResourceType, amount: number) => {
      soundFx.playClick();
      sendRaw({ type: 'trade:exchange', payload: { fromResource, toResource, amount } });
    },
    postTradeOffer: (payload: {
      offerResource: ResourceType;
      offerAmount: number;
      wantResource: ResourceType;
      wantAmount: number;
    }) => {
      soundFx.playClick();
      sendRaw({ type: 'trade:post_offer', payload });
    },
    acceptTradeOffer: (offerId: string) => {
      soundFx.playVictory();
      sendRaw({ type: 'trade:accept_offer', payload: { offerId } });
    },
    cancelTradeOffer: (offerId: string) => {
      soundFx.playClick();
      sendRaw({ type: 'trade:cancel_offer', payload: { offerId } });
    },
    healWoundedTroops: (troopType: TroopType | 'all') => {
      soundFx.playVictory();
      sendRaw({ type: 'hospital:heal', payload: { troopType } });
    },
    buildWallTraps: (trapType: keyof WallTrapBag, count: number) => {
      soundFx.playBuildHammer();
      sendRaw({ type: 'traps:build', payload: { trapType, count } });
    },
    craftGear: (slot: 'weapon' | 'armor' | 'relic') => {
      soundFx.playBuildHammer();
      sendRaw({ type: 'gear:craft', payload: { slot } });
    },
    issueEmperorDecree: (decreeType: 'harvest_festival' | 'imperial_tax' | 'forced_march') => {
      soundFx.playWarHorn();
      sendRaw({ type: 'imperial:decree', payload: { decreeType } });
    },
    placeBounty: (targetEmpireId: string, rewardGold: number) => {
      soundFx.playClick();
      sendRaw({ type: 'imperial:bounty', payload: { targetEmpireId, rewardGold } });
    },
    empowerDragon: () => {
      soundFx.playDragonRoar();
      sendRaw({ type: 'dragon:empower', payload: {} });
    },
    switchDragonAspect: (aspect: DragonAspect) => {
      soundFx.playDragonRoar();
      sendRaw({ type: 'dragon:switch_aspect', payload: { aspect } });
    },
    activateDragonShout: (shout: DragonShoutType) => {
      soundFx.playDragonRoar();
      sendRaw({ type: 'dragon:shout', payload: { shout } });
    },
    claimQuest: (questId: string) => {
      soundFx.playVictory();
      sendRaw({ type: 'quest:claim', payload: { questId } });
    },
    claimDailyQuest: (questId: string) => {
      soundFx.playVictory();
      sendRaw({ type: 'quest:claim_daily', payload: { questId } });
    },
    dispatchMarch: (payload: {
      targetX: number;
      targetY: number;
      missionType: MissionType;
      heroId: HeroId | null;
      attachDragon: boolean;
      troops: TroopBag;
      bossId?: string;
    }) => {
      soundFx.playWarHorn();
      sendRaw({ type: 'march:dispatch', payload });
    },
    recallMarch: (marchId: string) => {
      soundFx.playClick();
      sendRaw({ type: 'march:recall', payload: { marchId } });
    },
    createRally: (payload: {
      targetX: number;
      targetY: number;
      prepSeconds: number;
      heroId: HeroId | null;
      attachDragon: boolean;
      troops: TroopBag;
    }) => {
      soundFx.playWarHorn();
      sendRaw({ type: 'rally:create', payload });
    },
    joinRally: (payload: { rallyId: string; heroId: HeroId | null; troops: TroopBag }) => {
      soundFx.playWarHorn();
      sendRaw({ type: 'rally:join', payload });
    },
    castBattleSkill: (battleId: string, heroId: HeroId) => {
      soundFx.playDragonRoar();
      sendRaw({ type: 'battle:cast_skill', payload: { battleId, heroId } });
    },
    createAlliance: (payload: { name: string; tag: string; motto: string; color: string }) => {
      soundFx.playVictory();
      sendRaw({ type: 'alliance:create', payload });
    },
    joinAlliance: (allianceId: string) => {
      soundFx.playClick();
      sendRaw({ type: 'alliance:join', payload: { allianceId } });
    },
    leaveAlliance: () => {
      soundFx.playClick();
      sendRaw({ type: 'alliance:leave', payload: {} });
    },
    sendChat: (channel: 'realm' | 'alliance', text: string) => {
      sendRaw({ type: 'chat:send', payload: { channel, text } });
    },
  };

  return {
    connected,
    joined,
    playerEmpireId,
    snapshot,
    toasts,
    activeCelebration,
    dismissCelebration,
    dismissToast,
    joinRealm,
    leaveRealmToLobby,
    actions,
  };
}
