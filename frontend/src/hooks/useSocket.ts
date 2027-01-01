import { useState, useEffect, useRef, useCallback } from 'react';
import { loadUploaded, uploadedOf, loadBuyback } from '../sheets/uploadedCatalogues';
import { io } from 'socket.io-client';
import type {
  ActiveUser, ChatMessage, BattleMapSessionData, BattleMapPosition,
  Location, PendingRequest, DirectorState,
} from '../types';
import type { BankCurrencyAccount } from '../sheets/currencies';
import type { Bridge } from '../utils/bridges';
import type { TokenPath } from '../utils/tokenMoves';
import { refreshCustomTemplate } from '../sheets/customTemplates';
import { CONDITIONS_CHANGED_EVENT } from './useConditionList';
import type { TrafficLevel } from '../traffic/levels';
import type { SignRules } from '../modules/signs/generated/placeSigns';

/** The map's look, the GM's for everyone (backend/viewSettings.js). A server or a GM's page from before one of the last two leaves it out. */
interface ViewSettings { renderSignage: boolean; signageDensity: number; renderSidewalks: boolean; renderMeshLines?: boolean; traffic?: TrafficLevel; bigBanners?: SignRules['banners']; movingSigns?: boolean; groundGlow?: boolean; lightLines?: boolean; streetLights?: boolean; lightDensity?: number }

interface UseSocketOptions {
  userName: string;
  token: string;
  playerToken?: string | null;
  isLoggedIn: boolean;
  isSpectator?: boolean;
  notificationsEnabled: boolean;
  isChatOpen: boolean;
  onFetchAll: () => void;
  onFetchGlobalSettings?: () => void;
  onFetchLocations: (source?: 'city') => void;
  /** The GM is putting another map in place, and then: it is there. */
  onMapChanging?: () => void;
  onMapReplaced?: () => void;
  /** The GM emptied it. Its lists are read again as after any change. */
  onMapEmptied?: () => void;
  onConnection?: (up: boolean) => void;
  /** Someone moved a token (hooks/useTokenMoves.ts). */
  onTokenPath?: (path: TokenPath) => void;
  onFetchRoads: () => void;
  onFetchDistricts: () => void;
  onFetchWaterBodies: () => void;
  onFetchOverpasses?: () => void;
  onFetchSigns?: () => void;
  onFetchBattleMaps?: () => void;
  onViewSettingsUpdate?: (settings: ViewSettings) => void;
  /** `currencies`: every currency's balance and debt, the main one first, under a custom system with currencies of its own (3c2b3). */
  onBankUpdate: (balance: number, debt: number, firstPayDone?: boolean, highRollerDone?: boolean, currencies?: BankCurrencyAccount[]) => void;
  onBalancePaid?: (balance: number, debt: number, firstPayDone?: boolean, highRollerDone?: boolean, currencies?: BankCurrencyAccount[]) => void;
  onNotification: (msg: string | null) => void;
  onHasUnreadChat: (val: boolean) => void;
  onTokenUpdate: (token: string) => void;
  onIsAdminUpdate: (isAdmin: boolean) => void;
  onRegistrationPending?: (username: string) => void;
  onRegistrationUpdated?: (username: string, action: 'approved' | 'denied') => void;
  onPasswordResetRequested?: (username: string, requestId: string) => void;
  onPasswordResetResolved?: (username: string, action: 'approved' | 'denied') => void;
  onDirectorUpdate?: (state: DirectorState) => void;
  onSpectatorCount?: (count: number) => void;
  /** The server knows who this is, on signing in and on every reconnect: what was sent before was dropped. */
  onIdentified?: () => void;
  onAttackPending?: (data: { targetId: number; targetName: string; attackType: 'melee' | 'ranged'; ac: number }) => void;
  onGameSystemChanged?: (system: string) => void;
  /** GM created, edited or deleted a custom die — carries the full new list. */
  onCustomDiceUpdated?: (dice: import('../types').CustomDie[]) => void;
  onNpcSheetGenerated?: (data: { location_id: number; sheet_id: number; npc_label: string; system?: string; portrait_url?: string | null; sheet_name?: string | null; sheet_description?: string | null }) => void;
  /** NPC sheet attached to / detached from a token (admin library ATTACH). */
  onNpcLinkChanged?: (data: { location_id: number; sheet_id: number | null }) => void;
  /** Fires whenever diceRollBroadcast is received for the local user — used to pop the dice tray from the standalone sheet tab. */
  onDiceRollBroadcast?: (data: { userName: string; account?: string; quiet?: boolean }) => void;
  /** The attack picked in this window is over: answered, from here or from the sheet's own tab, or lost with the connection. */
  onAttackOver?: () => void;
  onAttackResult?: (data: { hit: boolean; critical?: boolean; attackerId: string; attackerName: string; targetId: number; targetName: string; attackType: 'melee' | 'ranged'; animation?: string | null; damageType?: string | null; roll: number; ac: number; attackerPos: { x: number; z: number } | null; attackerToken?: number | null; targetPos: { x: number; z: number } }) => void;
  onMusicState?: (state: any) => void;
  onMusicLoad?: (data: { trackId: number; src: string; name: string }) => void;
  onMusicPlay?: (data: { position: number; timestamp: number }) => void;
  onMusicPause?: (data: { position: number }) => void;
  onMusicSeek?: (data: { position: number; timestamp: number }) => void;
  onMusicNext?: (data: { trackId: number; src: string; name: string }) => void;
  onMusicPrev?: (data: { trackId: number; src: string; name: string }) => void;
  onMusicShuffle?: (data: { enabled: boolean }) => void;
  onMusicLoop?: (data: { enabled: boolean }) => void;
}

export function useSocket({
  userName, token, playerToken, isLoggedIn, isSpectator, notificationsEnabled, isChatOpen,
  onFetchAll, onFetchGlobalSettings, onFetchLocations, onMapChanging, onMapReplaced, onMapEmptied, onConnection, onTokenPath, onFetchRoads, onFetchDistricts, onFetchWaterBodies, onFetchOverpasses, onFetchSigns, onFetchBattleMaps, onViewSettingsUpdate,
  onBankUpdate, onBalancePaid, onNotification, onHasUnreadChat, onTokenUpdate, onIsAdminUpdate,
  onRegistrationPending, onRegistrationUpdated,
  onPasswordResetRequested, onPasswordResetResolved,
  onDirectorUpdate, onSpectatorCount, onIdentified,
  onAttackPending, onAttackOver, onAttackResult, onGameSystemChanged, onCustomDiceUpdated, onNpcSheetGenerated, onNpcLinkChanged, onDiceRollBroadcast,
  onMusicState, onMusicLoad, onMusicPlay, onMusicPause, onMusicSeek,
  onMusicNext, onMusicPrev, onMusicShuffle, onMusicLoop,
}: UseSocketOptions) {
  const socketRef = useRef<ReturnType<typeof io> | null>(null);
  // The same, once connected, for an effect or a hook that listens on it. Keyed on socketRef.current they can miss it for good: React
  // may run a component and drop that pass as changing nothing, with the ref's new value already counted as seen (the map's !, 2026-12-24).
  const [socket, setSocket] = useState<ReturnType<typeof io> | null>(null);
  const tokenRef = useRef(token);
  const playerTokenRef = useRef(playerToken);
  const userNameRef = useRef(userName);
  const isChatOpenRef = useRef(isChatOpen);
  const notificationsEnabledRef = useRef(notificationsEnabled);
  const wasGrantedForEditRef = useRef(false);

  const [activeUsers, setActiveUsers] = useState<ActiveUser[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [activePings, setActivePings] = useState<{ id: string; x: number; y: number; z: number; color: string; owner?: string; battle_map_id?: number | null; floor_index?: number | null; size?: number }[]>([]);
  const [battleMapPositions, setBattleMapPositions] = useState<Record<string, BattleMapPosition>>({});
  const [activeBattleMapData, setActiveBattleMapData] = useState<BattleMapSessionData | null>(null);
  const [pendingRequests, setPendingRequests] = useState<PendingRequest[]>([]);
  const [isSomeoneEditing, setIsSomeoneEditing] = useState(false);
  // Bumped when the shops' catalogues arrive, so App redraws the shops with them (8n1).
  const [, setCatalogueRevision] = useState(0);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  // What the GM let this player edit: a building or a bridge.
  const [activeEditLocation, setActiveEditLocation] = useState<Location | null>(null);
  const [activeEditBridge, setActiveEditBridge] = useState<Bridge | null>(null);

  // Keep refs in sync for use inside stable socket callbacks
  useEffect(() => { tokenRef.current = token; }, [token]);
  useEffect(() => { playerTokenRef.current = playerToken; }, [playerToken]);
  useEffect(() => { userNameRef.current = userName; }, [userName]);
  useEffect(() => { isChatOpenRef.current = isChatOpen; }, [isChatOpen]);
  useEffect(() => { notificationsEnabledRef.current = notificationsEnabled; }, [notificationsEnabled]);

  useEffect(() => {
    if (!isLoggedIn) return;

    const newSocket = io();
    socketRef.current = newSocket;

    newSocket.on('connect', () => {
      setSocket(newSocket);
      onConnection?.(true);
      if (isSpectator) {
        newSocket.emit('identify', { spectator: true, userName: 'SPECTATOR' });
        return;
      }
      newSocket.emit('identify', { userName: userNameRef.current, isAdmin: !!tokenRef.current, token: tokenRef.current, playerToken: playerTokenRef.current });
    });

    // The shops' uploaded catalogues (8n1, found by the shop journey: kept by an effect in App keyed on socketRef.current,
    // they were missed, and a player found every custom system's shop empty). Listened for from the socket's first moment:
    // the server sends them on identify, and again whenever asked, as a GM's save or a new game says to.
    const askCatalogues = () => newSocket.emit('requestCatalogues');
    newSocket.on('catalogues', (payload: Parameters<typeof uploadedOf>[0] & { buyback?: Parameters<typeof loadBuyback>[0] }) => {
      loadUploaded(uploadedOf(payload));
      // What a shop buys back of the game's items kept out of the shops (8a7a3c2).
      loadBuyback(payload?.buyback);
      // The shops redraw with them: App, which draws them, re-renders on this.
      setCatalogueRevision((n) => n + 1);
    });
    newSocket.on('cataloguesChanged', askCatalogues);
    newSocket.on('gameSystemChanged', askCatalogues);
    // A system published: its own items, priced and IN SHOPS, sell themselves (8a7a3a), so the shelves are asked for again.
    newSocket.on('customSystemChanged', askCatalogues);

    newSocket.on('authError', (data: { message: string }) => {
      onNotification(data.message || 'SESSION_INVALID // PLEASE_LOG_IN_AGAIN');
    });

    newSocket.on('settingsUpdated', () => {
      onFetchGlobalSettings?.();
    });

    // A custom system changed on the server without a republish (a currency's icon, 3c2c3): its
    // template is fetched again, and every window drawn from it redraws once it arrives.
    newSocket.on('customSystemChanged', (data: { id?: string }) => {
      if (data && typeof data.id === 'string') void refreshCustomTemplate(data.id);
      // Its conditions may have changed too (4e2b1): the windows showing them ask again.
      window.dispatchEvent(new Event(CONDITIONS_CHANGED_EVENT));
    });
    // A built-in game's own conditions changed in the GAME tab (4e2c2): the same windows ask again.
    newSocket.on('conditionsChanged', () => {
      window.dispatchEvent(new Event(CONDITIONS_CHANGED_EVENT));
    });

    newSocket.on('mapChanging', () => onMapChanging?.());
    newSocket.on('rhombusPath', (path: TokenPath) => onTokenPath?.(path));

    newSocket.on('dataUpdated', (payload: { isRhombusOnly?: boolean; cityBatch?: boolean; newMap?: boolean; emptied?: boolean }) => {
      // Another map in place has nothing unsaved in it, whichever comes first, this or the answer to the GM's own request.
      if (!payload?.isRhombusOnly) (window as any).hasUnsavedChanges = !payload?.newMap && !payload?.emptied;
      if (payload?.emptied) onMapEmptied?.();
      if (payload?.newMap && onMapReplaced) {
        onMapReplaced();
        onFetchBattleMaps?.();
        return;
      }
      if (payload?.cityBatch) {
        onFetchLocations('city');
        return;
      }
      onFetchLocations();
      onFetchRoads();
      onFetchDistricts();
      onFetchWaterBodies();
      onFetchOverpasses?.();
      onFetchSigns?.();
      if (!payload?.isRhombusOnly) {
        onFetchBattleMaps?.();
      }
    });

    newSocket.on('viewSettingsUpdated', (settings: ViewSettings) => {
      onViewSettingsUpdate?.(settings);
    });

    newSocket.on('activeUsersUpdated', (users: ActiveUser[]) => setActiveUsers(users));

    newSocket.on('chatHistory', (history: ChatMessage[]) => setChatMessages(history));

    newSocket.on('receiveMessage', (msg: ChatMessage) => {
      setChatMessages(prev => [...prev, msg]);
      if (!isChatOpenRef.current && notificationsEnabledRef.current && msg.sender !== userNameRef.current) {
        onHasUnreadChat(true);
      }
    });

    newSocket.on('receivePrivateMessage', (msg: { sender: string }) => {
      if (!isChatOpenRef.current && notificationsEnabledRef.current && msg.sender !== userNameRef.current) {
        onHasUnreadChat(true);
      }
    });

    let lastKnownBalance: number | null = null;
    newSocket.on('bankUpdate', (data: { username: string; balance: number; debt: number; firstPayDone?: boolean; highRollerDone?: boolean; currencies?: BankCurrencyAccount[] }) => {
      if (data.username !== userNameRef.current) return;
      onBankUpdate(data.balance, data.debt, data.firstPayDone, data.highRollerDone, data.currencies);
      if (lastKnownBalance !== null && data.balance > lastKnownBalance) {
        onBalancePaid?.(data.balance, data.debt, data.firstPayDone, data.highRollerDone, data.currencies);
      }
      lastKnownBalance = data.balance;
    });
    if (!isSpectator) newSocket.emit('requestBankBalance', { username: userName });

    newSocket.on('accessGranted', (data: { targetUser: string; token: string; forEditing?: boolean }) => {
      if (data.targetUser === userNameRef.current) {
        tokenRef.current = data.token;
        onTokenUpdate(data.token);
        onIsAdminUpdate(true);
        if (data.forEditing) {
          wasGrantedForEditRef.current = true;
          onNotification(null);
        } else {
          onNotification('TEMPORARY_ADMIN_ACCESS_GRANTED');
        }
      }
    });

    newSocket.on('accessRevoked', (data: { targetUser: string }) => {
      if (data.targetUser === userNameRef.current) {
        tokenRef.current = '';
        onTokenUpdate('');
        onIsAdminUpdate(false);
        onNotification('TEMPORARY_ADMIN_ACCESS_REVOKED');
      }
    });

    newSocket.on('registrationPending', (data: { username: string }) => {
      onRegistrationPending?.(data.username);
    });

    newSocket.on('registrationUpdated', (data: { username: string; action: 'approved' | 'denied' }) => {
      onRegistrationUpdated?.(data.username, data.action);
    });

    newSocket.on('passwordResetRequested', (data: { username: string; requestId: string }) => {
      onPasswordResetRequested?.(data.username, data.requestId);
    });

    newSocket.on('passwordResetResolved', (data: { username: string; action: 'approved' | 'denied' }) => {
      onPasswordResetResolved?.(data.username, data.action);
    });

    newSocket.on('directorUpdate', (state: DirectorState) => onDirectorUpdate?.(state));

    newSocket.on('identified', () => onIdentified?.());
    newSocket.on('spectatorCount', (data: { count: number }) => onSpectatorCount?.(data.count));

    newSocket.on('attackPending', (data: { targetId: number; targetName: string; attackType: 'melee' | 'ranged'; ac: number }) => onAttackPending?.(data));
    newSocket.on('gameSystemChanged', (data: { system: string }) => onGameSystemChanged?.(data.system));
    newSocket.on('customDiceUpdated', (dice: import('../types').CustomDie[]) => onCustomDiceUpdated?.(dice));
    newSocket.on('npcSheetGenerated', (data: { location_id: number; sheet_id: number; npc_label: string; system?: string; portrait_url?: string | null; sheet_name?: string | null; sheet_description?: string | null }) => onNpcSheetGenerated?.(data));
    newSocket.on('npcLinkChanged', (data: { location_id: number; sheet_id: number | null }) => onNpcLinkChanged?.(data));
    newSocket.on('diceRollBroadcast', (data: { userName: string; account?: string; quiet?: boolean }) => onDiceRollBroadcast?.(data));
    newSocket.on('sheetAttackError', (data: { message: string }) => onNotification(data.message));

    // Everyone hears every result; only the window the attack was picked in had it waiting (2026-12-23: anyone's used to end it).
    newSocket.on('attackResult', (data: any) => {
      if (data.attackerId === newSocket.id) onAttackOver?.();
      onAttackResult?.(data);
    });
    // The server lets a window's attack go with its connection.
    newSocket.on('disconnect', () => { onAttackOver?.(); onConnection?.(false); });

    newSocket.on('musicState', (data: any) => onMusicState?.(data));
    newSocket.on('musicLoad', (data: any) => onMusicLoad?.(data));
    newSocket.on('musicPlay', (data: any) => onMusicPlay?.(data));
    newSocket.on('musicPause', (data: any) => onMusicPause?.(data));
    newSocket.on('musicSeek', (data: any) => onMusicSeek?.(data));
    newSocket.on('musicNext', (data: any) => onMusicNext?.(data));
    newSocket.on('musicPrev', (data: any) => onMusicPrev?.(data));
    newSocket.on('musicShuffle', (data: any) => onMusicShuffle?.(data));
    newSocket.on('musicLoop', (data: any) => onMusicLoop?.(data));

    newSocket.on('force_floor_change', (data: { locationId: number; floorIndex: number }) => {
      setActiveBattleMapData(prev =>
        prev && prev.locationId === data.locationId
          ? { ...prev, currentFloorIndex: data.floorIndex }
          : prev
      );
    });

    newSocket.on('battle_map_moved', (data: { userName: string; x: number; z: number }) => {
      setBattleMapPositions(prev => ({ ...prev, [data.userName]: { x: data.x, z: data.z } }));
    });

    newSocket.on('default_loaded', (data: { updates: { userName?: string; x: number; z: number; isEnemy: boolean; isFriendly: boolean }[] }) => {
      data.updates.forEach(update => {
        if (!update.isEnemy && !update.isFriendly && update.userName) {
          setBattleMapPositions(prev => ({ ...prev, [update.userName!]: { x: update.x, z: update.z } }));
        }
      });
    });

    // Every edit request still waiting, as the server keeps them: at sign-in and whenever they change.
    newSocket.on('editingRequests', (list: PendingRequest[]) => setPendingRequests(list));

    newSocket.on('editingStarted', (data: { userId: string; location?: Location; bridge?: Bridge }) => {
      setIsSomeoneEditing(true);
      if (data.userId === userNameRef.current) {
        setActiveEditLocation(data.location ?? null);
        setActiveEditBridge(data.bridge ?? null);
        setIsEditModalOpen(true);
      }
    });

    newSocket.on('editingStopped', () => setIsSomeoneEditing(false));

    newSocket.on('editingDenied', (data: { userId: string }) => {
      if (data.userId === userNameRef.current) onNotification('EDITING_ACCESS_DENIED_BY_ADMIN');
    });

    newSocket.on('editingRevoked', (data: { userId: string }) => {
      setIsEditModalOpen(false);
      setActiveEditLocation(null);
      setActiveEditBridge(null);
      setIsSomeoneEditing(false);
      if (data.userId === userNameRef.current) {
        // The server has taken the rights back. Kept here, their page went on as an editor's: buttons that did nothing, and no way to ask again.
        tokenRef.current = '';
        wasGrantedForEditRef.current = false;
        onTokenUpdate('');
        onIsAdminUpdate(false);
        onNotification('ACCESS_TO_DATA_POINT_REVOKED');
      }
    });

    newSocket.on('location_pinged', (pingData: { owner?: string; x: number; y: number; z: number; color: string }) => {
      const pingId = Math.random().toString(36).substr(2, 9);
      setActivePings(prev => {
        const filtered = pingData.owner ? prev.filter(p => p.owner !== pingData.owner) : prev;
        return [...filtered, { ...pingData, id: pingId }];
      });
      setTimeout(() => setActivePings(prev => prev.filter(p => p.id !== pingId)), 4000);
    });

    return () => { newSocket.disconnect(); };
  }, [userName, isLoggedIn]); // eslint-disable-line react-hooks/exhaustive-deps

  // Re-identify when token changes (updates roster rank, e.g. after access grant/revoke).
  // Only fires on an already-connected socket so we don't buffer a tokenless identify
  // that would trip SECURE_MODE on initial connect (the connect handler covers that case).
  useEffect(() => {
    if (isSpectator) return;
    if (socketRef.current?.connected && userName) {
      socketRef.current.emit('identify', { userName, isAdmin: !!token, token, playerToken: playerTokenRef.current });
    }
  }, [token, userName, isSpectator]);

  const emit = useCallback((event: string, data?: unknown) => {
    socketRef.current?.emit(event, data);
  }, []);

  return {
    socket,
    socketRef,
    tokenRef,
    userNameRef,
    wasGrantedForEditRef,
    activeUsers,
    chatMessages, setChatMessages,
    activePings,
    battleMapPositions, setBattleMapPositions,
    activeBattleMapData, setActiveBattleMapData,
    pendingRequests, setPendingRequests,
    isSomeoneEditing, setIsSomeoneEditing,
    isEditModalOpen, setIsEditModalOpen,
    activeEditLocation, setActiveEditLocation,
    activeEditBridge,
    emit,
  };
}
