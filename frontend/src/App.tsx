import React, { useState, useEffect, useRef, useMemo, useCallback, useEffectEvent } from 'react';
import { infoWindowAt } from './utils/infoWindowAt';
import { smoothWater } from './utils/waterShapes';
import { LIVE_THEME_KEY } from './utils/liveTheme';
import { useTheme } from './hooks/useTheme';
import { useFont } from './hooks/useFont';
import { fontOnContainer } from './sheets/userFonts';
import { useTextSize, TextSizeContext } from './hooks/useTextSize';
import { zoomOf } from './sheets/textSize';
import { useRenderDistance } from './hooks/useRenderDistance';
import { useTokensMove } from './hooks/useTokensMove';
import { TokenRing } from './components/TokenRing';
import { reachOf, roomOf, START_DISTANCE } from './utils/renderDistance';
import { RenderDistanceLimit, SteadyDepth } from './components/RenderDistance';
import { createPortal } from 'react-dom';
import { Canvas, useThree, useFrame } from '@react-three/fiber';
import { OrbitControls, CameraControls, PerspectiveCamera, TransformControls, Bvh, Html, OrthographicCamera } from '@react-three/drei';
import { BattleMapManager } from './BattleMapManager';
import { BattleMapScene } from './BattleMapScene';
import { HealthBar } from './HealthBar';
import PingEffect from './PingEffect';
import { io } from 'socket.io-client';
import * as THREE from 'three';
import type {
  Location, District, Road, BattleMap, SavedMap,
  ActiveUser, ChatMessage, PrivateMessage, BankData, DiceRoll,
  BattleMapSessionData, BattleMapPosition, AnimState,
  ViewMode, SidebarMenu, CameraTarget, ConfirmDialog,
  RhombusState, MeasurementData, GlobalSettings, PendingRequest,
  CustomDie,
} from './types';
import rhombusIcon from './assets/rhombus.svg';
import { useTokenRows } from './hooks/useTokenRows';
import { useMapData } from './hooks/useMapData';
import { useCustomTemplates } from './hooks/useCustomTemplates';
import { wordFor } from './sheets/words';
import { useParts } from './sheets/parts';
import { useSocket } from './hooks/useSocket';
import { THEMES, ThemeContext } from './theme/themes';
import type { ThemeName } from './theme/themes';
import { StatusLogDisplay, StatusBarText } from './components/StatusDisplay';
import { CursorPingListener } from './components/CursorPing';
import { DraggableWindow } from './components/DraggableWindow';
import { BuildingWindow, type BuildingAction } from './components/BuildingWindow';
import { TokenWindow, type TokenFolder } from './components/TokenWindow';
import { BootScreen } from './components/BootScreen';
import { WhatsNewWindow } from './components/WhatsNewWindow';
import { createBootSounds, type BootSounds } from './sounds/bootSounds';
import { useAmbientHum } from './sounds/useAmbientHum';
import { buildTokenActions, fightTokens, createPlayerTokenRow, ownHealthTarget, linkedHealthTarget, tokenView, stabilizeHelpers, type TokenViewer } from './components/tokenActions';
import { sendTargets } from './sheets/sendTo';
import { healTargets } from './sheets/healTo';
import { QuickActions } from './components/QuickActions';
import { buildBuildingActions } from './components/buildingActions';
import { TERMINAL_PREVIEW, type TerminalAction } from './components/TerminalWindow';
import { BuildingPreview } from './components/BuildingPreview';
import { ShopWindow } from './components/ShopWindow';
import { CatalogueWindow } from './components/CatalogueWindow';
import { shopsAvailable, isShopIn, giveAvailable } from './data/buildingTypes';
import { HitPointsPanel, HealthReviewPanel } from './components/HitPoints';
import { SecureLogin } from './components/SecureLogin';
import { PasswordField } from './components/PasswordField';
import { MeasurementTool, MeasurementVisualizer } from './components/MeasurementTool';
import { CityDataBaseMenu } from './components/CityDatabase';
import { MapLoadingSign } from './components/MapLoadingSign';
import { AdminBankWindow, AdminPayWindow, BankWindow, formatBankValue } from './components/BankWindows';
import type { BankCurrencyAccount } from './sheets/currencies';
import { AdminXpWindow } from './components/XpWindow';
import { GiveItemWindow } from './components/GiveItemWindow';
import { GiftNotices } from './components/GiftNotices';
import { npcsOnMap } from './sheets/restCalls';
import { ChatWindow } from './components/ChatWindow';
import { Sidebar, NavControlsMenu, CharacterControlsMenu, SystemInfoMenu, DiceMenu, QuickAccessMenu, hasSheetCombat } from './components/Sidebar';
import { CharacterSheetWindow } from './components/CharacterSheetWindow';
import { NewCharacterWindow } from './components/NewCharacterWindow';
import { LevelUpWindow } from './components/LevelUpWindow';
import { TERMINAL_WIDTH } from './components/TerminalWindow';
import { useNewCharacter } from './hooks/useNewCharacter';
import { useLevelReady } from './hooks/useLevelReady';
import { VehiclesWindow } from './components/VehiclesWindow';
import { EnemyVehiclesWindow } from './components/EnemyVehiclesWindow';
import { vehicleLook as cwnVehicleLook } from './sheets/vehiclePresets';
import { buybackPct, BUYBACK_SETTING } from './data/shopRules';
import { archetypeLook } from './sheets/vehicleArchetypes';
import { VehicleBadgeButton } from './components/VehicleBadgeButton';
import { useVehicleRoster } from './hooks/useVehicleRoster';
import { useEnemyVehicles } from './hooks/useEnemyVehicles';
import { useTokenDefense } from './hooks/useTokenDefense';
import { hasVehicles } from './sheets/vehicleSystems';
import { viewCenterOf } from './utils/viewCenter';
import { areaPoints } from './utils/cityArea';
import { DEFAULT_LAYOUT, DEFAULT_NEIGHBORHOODS, type Neighborhoods } from './utils/cityMenu';
import { CityAreaOutline } from './components/CityAreaOutline';
import { useNpcMapDrop } from './hooks/useNpcMapDrop';
import { MapDrawnRef, NpcDropWords } from './components/NpcMapDrop';
import { placeNpc } from './utils/placeNpc';
import { placeSpot } from './utils/npcLibrary';
import { NpcLibrary } from './components/NpcLibrary';
import { BuilderScreen } from './components/BuilderScreen';
import { AccelerationNotice } from './components/AccelerationNotice';
import { customTemplate, isCustomSystem } from './sheets/customTemplates';
import { useWaitingTokens } from './hooks/useWaitingTokens';
import type { BuilderPage } from './sheets/builderSession';
import { NpcSheetWindow } from './components/NpcSheetWindow';
import { PutAwaySheetWindow } from './components/PutAwaySheetWindow';
import { MyCharactersWindow } from './components/MyCharactersWindow';
import type { PlayerCharacter } from './utils/playerCharacters';
import { ControlledNpcSheetWindow } from './components/ControlledNpcSheetWindow';
import { controlsToken } from './utils/tokenControl';
import { TvPortrait } from './components/TvPortrait';
import { headshotsForShape } from './headshots';
import { getTemplate } from './sheets';
import { DiceTrayWindow, DiceScene } from './components/DiceTray';
import { useTrayNotify } from './hooks/useTrayNotify';
import { useRollFlash } from './hooks/useRollFlash';
import { useWindowOpen } from './hooks/useWindowOpen';
import { putBack } from './components/windowFocus';
import { rollOpensTray } from './utils/rollNotify';
import { trayBeside } from './utils/trayBeside';
import { CustomDieBuilder } from './components/CustomDieBuilder';
import { useCustomDice } from './hooks/useCustomDice';
import { EnemyRhombus, FriendlyRhombus, PlayerRhombus, OverlapChecker } from './components/Rhombuses';
import { UpdateModal } from './components/UpdateModal';
import terminalIcon from './assets/terminal-thin.svg';
import eyeIcon from './assets/oui--eye.svg';
import eyeClosedIcon from './assets/oui--eye-closed.svg';
import './App.css';


import { ZONE_TYPE_NAMES, isUserDefinedName, getStructLabel } from './utils/locationHelpers';
import { structureColor } from './utils/structureColor';
import { renderBaseGeometry } from './utils/threeHelpers';
import { mergeRhombusHealthFromLocation, resolveDeployHealth } from './utils/rhombusHelpers';
import { Building, InstancedBuildings, generateThemedBuildingsForPlot } from './components/Buildings';
import { DistrictInteractions, WaterBody, WaterBodies, Roads, RoadEraser } from './components/MapElements';
import { GhostTraffic } from './components/GhostTraffic';
import type { TrafficLevel } from './traffic/levels';
import { Overpasses, OverpassPreview } from './components/Overpasses';
import { parseOverpassPoints, bridgeLandings } from './utils/overpassHelpers';
import { drawnOverpasses, FIRST_RAMP, type DrawnKind, type DrawnLook } from './utils/drawnOverpass';
import type { RampWays } from './utils/drawnRamps';
import type { LookColumns } from './utils/bridgeLook';
import { mapDecks } from './utils/decks';
import { bridgePing, bridgeShot, findBridge, mapBridges, type Bridge, type PickedBridge } from './utils/bridges';
import { BridgeWindow } from './components/BridgeWindow';
import { BridgeEditor } from './components/BridgeEditor';
import { BattleMapsButton, BattleSwords } from './components/BattleMarks';
import { useBattleMaps } from './hooks/useBattleMaps';
import { battleMapsUrl, battlePlace, battlePlaceOf, isFightingAt, mapScale } from './utils/battlePlaces';
import { askToEdit } from './utils/editRequests';
import { TokenPreview } from './components/TokenPreview';
import { mapStreets } from './utils/joinedStreets';
import { feetOf, linksTo } from './utils/rampShapes';
import { mouthsOf, type Mouth } from './utils/streetSides';
import { useSettled } from './hooks/useSettled';
import { parseWaterBodies } from './cityGen/water';
import { useRampShapes } from './hooks/useRampShapes';
import { useStamps } from './hooks/useStamps';
import { streetDots, withDrawn } from './utils/freeShapes';
import { RampRings } from './components/RampRings';
import { OpenEnds } from './components/OpenEnds';
import { StreetLights } from './modules/lights/StreetLights';
import { GroundGrid } from './components/GroundGrid';
import { Sidewalks } from './components/Sidewalks';
import { healthBarsShown, photoTokens, tokenConditionsShown } from './sheets/tableSwitches';
import { Signs, AutoSignage, SignArtWindow, placeSigns, signedBuildings, standBefore, useSignArt, useSignEditing, type ArtPlace, type SignData, type SignRules } from './modules/signs';
import { type RemoteFont } from './utils/fontLoader';
import type { CityDetails, LayoutType, WaterType, RoundaboutDensity } from './cityGen';
import { boundsOf } from './cityGen/v2/sites/partSizes';
import { useTokenMoves } from './hooks/useTokenMoves';
import { drawnAt, sendTokenPath } from './utils/tokenMoves';
import { AboveGround, GlobalCameraCapture, CursorPivotControls, CameraController, CameraOnFoot, KeepView, KeyboardPan, type KeptView } from './components/Camera';
import { CITY_CAMERA, CITY_CONTROLS } from './utils/cameraMoves';
import { keyboardPanOn } from './utils/keyboardPan';
import { AdminPanel } from './components/AdminPanel';
import MapExportController, { type MapExportApi } from './components/MapExportController';
import type { MapExportOptions } from './hooks/useMapExport';
import { InitiativeWindow, useInitiative, useTurnAsks, useTurnPips, npcInitiativePortrait, type TrackerFace } from './modules/initiative';
import { getInitiativeSystem } from './modules/initiative/systems';
import { SpectatorCameraRig, AdminCameraBroadcaster, SpectatorBattleMapRig, AdminBattleMapBroadcaster, computeBroadcastFraming } from './components/Streamer';
import { AttackAnimations } from './components/AttackAnimations';
import { RadioFeed } from './components/RadioFeed';
import { useRadioVolume } from './hooks/useRadioVolume';
import type { MusicItem } from './components/RadioFeed';
import { RadioPlayer } from './components/RadioPlayer';
import type { MusicStateType } from './components/RadioPlayer';
import { StreamerVisibilityContext } from './context/StreamerVisibilityContext';
import { StreamerOverlay } from './components/StreamerOverlay';
import { StreamerDirectorPanel } from './components/StreamerDirectorPanel';
import { DEFAULT_DIRECTOR_STATE, ALL_VISIBLE } from './types';
import type { DirectorState, AttackVehicle } from './types';
import { parseVehicleState } from './types';
import { IS_SPECTATOR } from './streamerMode';
import { isDirecting, keepDirector, keptDirector } from './utils/directorKeep';
import { answerMainWindowAsks, askOfLink, type MainWindowAsk } from './utils/mainWindow';

/** The form for whoever the GM let in: in front of every window, the one it was asked for in included, and behind what the page tells them. */
const EDIT_FORM = { zIndex: 9500 };
function App() {
  const controlsRef = useRef<any>(null);
  /** Where the city was seen from, for the way back out of a battle map. */
  const cityView = useRef<KeptView>(null);
  // NPCs dragged from the library onto the map (Phase 9).
  const npcMapDrop = useNpcMapDrop();
  const { locations, setLocations, districts, setDistricts, roads, setRoads, waterBodies, setWaterBodies, overpasses, signs, fetchLocations, fetchDistricts, fetchRoads, fetchWaterBodies, fetchOverpasses, fetchSigns, fetchAll, mapLoad, mapsLeft, leaveMap, loadMap, expectMap, mapReplaced, mapPlaced, mapRefused, mapConnection, tryMapAgain, setMapAuthToken } = useMapData();
  const { onPath: onTokenPath, settle: settleTokens } = useTokenMoves(locations, setLocations);
  /** The bridge in EDIT_BRIDGE with the look that is picked there, on this map alone until it is saved. */
  const [bridgeLook, setBridgeLook] = useState<{ id: number; columns: LookColumns } | null>(null);
  const shownOverpasses = useMemo(() => (bridgeLook ? overpasses.map(o => (o.id === bridgeLook.id ? { ...o, ...bridgeLook.columns } : o)) : overpasses), [overpasses, bridgeLook]);
  // The streets change only where a bridge's sidewalk or a ramp's end comes or goes, not with its towers.
  const landings = useMemo(() => JSON.stringify([shownOverpasses.flatMap(bridgeLandings), feetOf(shownOverpasses), mouthsOf(shownOverpasses, roads)]), [shownOverpasses, roads]);
  const streets = useMemo(() => { const [ends, feet, mouths] = JSON.parse(landings); return mapStreets([...roads, ...mouths], ends, [...linksTo(feet, roads), ...mouths]); }, [roads, landings]);
  const tokenRows = useTokenRows(locations);
  const [editingDistrict, setEditingDistrict] = useState<District | null>(null);
  // Picking buildings is its own mode now, not a side effect of having a district open.
  // The old flow put you into selection the moment you hit EDIT, so it was never clear
  // whether you were changing the district or changing what was in it.
  const [assigningDistrict, setAssigningDistrict] = useState<District | null>(null);
  // The structure whose row the admin is hovering in the district editor. Lights that
  // building up on the map so they can see what REMOVE is about to take out.
  const [hoveredStructureId, setHoveredStructureId] = useState<number | null>(null);
  const [overlapIds, setOverlapIds] = useState<number[]>([]);
  const [selectedLocation, setLocation] = useState<Location | null>(null);
  /** The bridge that's picked instead (utils/bridges.ts). One thing is picked at a time, whichever kind it is. */
  const [pickedBridge, setPickedBridge] = useState<PickedBridge | null>(null);
  const setSelectedLocation: typeof setLocation = useCallback((next) => { setPickedBridge(null); setLocation(next); }, []);
  const setSelectedBridge = useCallback((bridge: Bridge | null) => {
    setLocation(null);
    setPickedBridge(bridge && { id: bridge.id, points: bridge.row.points });
  }, []);
  /** The building whose shop is open, or null. Its own state so closing the info panel
      does not take the shop with it. */
  const [shopLocation, setShopLocation] = useState<Location | null>(null);
  /** The building or bridge whose BATTLE MAPS are open (utils/battlePlaces.ts), or null. */
  const [battleMapsOf, setBattleMapsOf] = useState<number | null>(null);
  const [tempBattleMapScale, setTempBattleMapScale] = useState<number | string | null>(null);
  const [globalSettings, setGlobalSettings] = useState<GlobalSettings>({});
  const fetchGlobalSettings = async () => {
    try {
        const res = await fetch('/api/settings');
        if (res.ok) {
            const data = await res.json();
            const settingsObj: any = {};
            if (Array.isArray(data)) {
                data.forEach(item => { settingsObj[item.key] = item.value; });
            }
            setGlobalSettings(settingsObj);
        }
    } catch(e) {}
  };
  useEffect(() => {
      fetchGlobalSettings();
  }, []);

  const [cameraTarget, setCameraTarget] = useState<CameraTarget | null>(null);
  /** The camera is the person's again: they moved it themselves, or it is there. */
  const stopZoom = useCallback(() => setCameraTarget(null), []);
  const [showZoomComplete, setShowZoomComplete] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [token, setToken] = useState('');
  
  let isPrimaryAdmin = false;
  if (token) {
    try {
      const payload = JSON.parse(atob(token.split('.')[1]));
      isPrimaryAdmin = !payload.isTemporary;
    } catch (e) { }
  }

  // Check env var status on admin login
  useEffect(() => {
    if (!token || !isAdmin) return;
    fetch('/api/env-status', { headers: { Authorization: `Bearer ${token}` } })
      .then(r => r.json())
      .then(data => {
        if (!data.all_present && data.missing?.length > 0) {
          setNotification(`⚠️ Missing env vars: ${data.missing.join(', ')} — See UPGRADE.md or backend/.env.example`);
        }
      })
      .catch(() => {});
  }, [token, isAdmin]);

  // Silent update check on admin login
  const [updateInfo, setUpdateInfo] = useState<{ current: string; latest: string; message: string; isDocker: boolean } | null>(null);
  useEffect(() => {
    if (!token || !isAdmin) return;
    const skipped = localStorage.getItem('citynet_skipped_version');
    const reminded = sessionStorage.getItem('citynet_remind_later');
    if (reminded) return;
    Promise.all([
      fetch('/api/check-update', { method: 'POST', headers: { Authorization: `Bearer ${token}` } }).then(r => r.json()),
      fetch('/api/version').then(r => r.json()),
    ])
      .then(([updateData, versionData]) => {
        if (!updateData.hasUpdate) return;
        if (skipped === updateData.latest) return;
        setUpdateInfo({
          current: updateData.current,
          latest: updateData.latest,
          message: updateData.message,
          isDocker: versionData.isDocker ?? false,
        });
      })
      .catch(() => {});
  }, [token, isAdmin]);

  const [secureModeEnabled, setSecureModeEnabled] = useState(false);
  const [loginForm, setLoginForm] = useState({ username: '', password: '' });
  const [playerToken, setPlayerToken] = useState<string | null>(null);
  // The theme (hooks/useTheme.ts): the login screen's pick, the game's, and the account's are one, kept in the browser and on
  // the account (2026-12-12: one picked in the game was lost on a refresh or a sign-in). Secure login also brings the
  // account's in its token. Said where an open standalone sheet tab hears it (SheetPage LIVE_THEME_KEY, 8s1a).
  const [currentTheme, setCurrentTheme] = useTheme(token || playerToken);
  // The person's FONT (2026-12-18; approved mockup user-fonts): kept as the theme is, every window's text drawn in it.
  const [font, setFont] = useFont(token || playerToken);
  const fontOn = fontOnContainer(font);
  // The person's TEXT SIZE (2026-12-18): every window and the sidebar's panels grown by it, not the map.
  const [textSize, setTextSize] = useTextSize(token || playerToken);
  const windowZoom = zoomOf(textSize);
  const [tokenAnimation, setTokenAnimation] = useTokensMove(token || playerToken);
  // How far their city map is drawn (2026-12-26). The stream shows what the GM's camera sees, from as far as it may be.
  const [renderDistance, setRenderDistance] = useRenderDistance();
  const reach = reachOf(IS_SPECTATOR ? START_DISTANCE : renderDistance);
  // A theme picked on the login screen just before signing in is the account's from then on (the GM's too, whose sign-in
  // doesn't carry it): chosen again once signed in, saving it there over what the account had.
  const pickedOnLogin = useRef<ThemeName | null>(null);
  useEffect(() => {
    if (!(token || playerToken) || !pickedOnLogin.current) return;
    setCurrentTheme(pickedOnLogin.current);
    pickedOnLogin.current = null;
  }, [token, playerToken]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { try { localStorage.setItem(LIVE_THEME_KEY, currentTheme); } catch { /* private mode */ } }, [currentTheme]);
  const [pendingRegistrations, setPendingRegistrations] = useState<{ username: string; created_at: string }[]>([]);
  const [showPendingPanel, setShowPendingPanel] = useState(false);
  const [pendingResets, setPendingResets] = useState<{ username: string; requestId: string }[]>([]);
  const [view, setView] = useState<ViewMode>('list');
  const [editId, setEditId] = useState<number | null>(null);
  const [showAdminPanel, setShowAdminPanel] = useState(false);
  const [measureMode, setMeasureMode] = useState(false);
  const [userName, setUserName] = useState<string>('');
  const [tempUserName, setTempUserName] = useState('');
  const [currentController, setCurrentController] = useState<string>('');
  const [activeSidebarMenu, setActiveSidebarMenu] = useState<SidebarMenu>('none');
  const [isDiceTrayOpen, setIsDiceTrayOpen, trayShowing] = useWindowOpen('DICE_TRAY.EXE');
  // The roll that opened the tray (2026-10-31): it arrives before the tray is there to hear it, so the
  // tray is handed it to throw. Read through a ref by the socket handler, which outlives renders.
  const [trayOpener, setTrayOpener] = useState<unknown>(null);
  const trayOpenRef = useRef(false);
  useEffect(() => { trayOpenRef.current = isDiceTrayOpen; }, [isDiceTrayOpen]);
  const [isCustomDieBuilderOpen, setIsCustomDieBuilderOpen] = useWindowOpen('CUSTOM_DIE.EXE');
  const [editingCustomDie, setEditingCustomDie] = useState<CustomDie | null>(null);
  const [customDieBuilderPos, setCustomDieBuilderPos] = useState(() => ({
    x: Math.max(0, window.innerWidth / 2 - 160), y: 80,
  }));

  // Attack state
  const [attackPending, setAttackPending] = useState<{ targetId: number; targetName: string; attackType: 'melee' | 'ranged'; ac: number; vehicle?: AttackVehicle | null } | null>(null);
  // Active TTRPG system - drives token defense labels (AC vs DV) and the
  // token menu's armor section
  const [gameSystem, setGameSystem] = useState('generic');
  /** The running game, read by the socket's handlers, which are made once. */
  const gameSystemRef = useRef(gameSystem);
  useEffect(() => { gameSystemRef.current = gameSystem; }, [gameSystem]);
  useEffect(() => {
    fetch('/api/sheets/system')
      .then(r => r.json())
      .then(d => { if (d?.system) setGameSystem(d.system); })
      .catch(() => {});
  }, []);
  // A published custom system's sheet template, ready before a sheet opens, and a redraw when
  // one arrives (sheets/customTemplates.ts).
  useCustomTemplates(gameSystem);
  // A custom system with the bank off: no VIEW_BANK on tokens (3b2b; the bank windows check for
  // themselves). The server refuses money there anyway (3b2a); this stops offering it.
  const parts = useParts(gameSystem);
  const bankOn = parts('bank');
  // A custom system with initiative off: no ROLL INIT on NPC sheets, no ADD TO INIT on tokens
  // (3b6a; the tracker window checks for itself).
  const initiativeOn = parts('initiative');
  // And with combat off, no attack buttons on tokens (3b6b).
  const combatOn = parts('combat');

  // Custom dice: GM-authored (DB) plus any built-ins the active system ships.
  const { customDice, applyDice, addDie, updateDie, deleteDie, error: customDiceError, setError: setCustomDiceError } = useCustomDice(token, gameSystem);

  const openCustomDieBuilder = useCallback((die?: CustomDie) => {
    setCustomDiceError(null);
    setEditingCustomDie(die ?? null);
    setIsCustomDieBuilderOpen(true);
  }, [setCustomDiceError, setIsCustomDieBuilderOpen]);

  const closeCustomDieBuilder = useCallback(() => {
    setCustomDiceError(null);
    setIsCustomDieBuilderOpen(false);
    setEditingCustomDie(null);
  }, [setCustomDiceError, setIsCustomDieBuilderOpen]);

  const [attackAnimations, setAttackAnimations] = useState<{ id: string; hit: boolean; critical?: boolean; attackType: 'melee' | 'ranged'; animation?: string | null; damageType?: string | null; attackerPos: { x: number; z: number } | null; attackerToken?: number | null; targetPos: { x: number; z: number }; targetId: number; isBattleMap: boolean }[]>([]);

  // Radio Feed
  const audioRef = useRef<HTMLAudioElement>(null);
  const [musicState, setMusicState] = useState<MusicStateType>({
    playing: false, trackId: null, src: null, name: null, position: 0, shuffle: false, loop: false,
  });
  const [musicVolume, setMusicVolume] = useState(() => parseFloat(localStorage.getItem('musicVolume') ?? '0.8'));
  const [isRadioFeedOpen, setIsRadioFeedOpen, radioFeedShowing] = useWindowOpen('RADIO_LIBRARY.EXE');
  const [isRadioPlayerOpen, setIsRadioPlayerOpen, radioPlayerShowing] = useWindowOpen('RADIO.EXE');
  const [isInitiativeOpen, setIsInitiativeOpen, initiativeShowing] = useWindowOpen('INITIATIVE.EXE');

  const [radioFeedPos, setRadioFeedPos] = useState(() => ({ x: window.innerWidth / 2 - 176, y: window.innerHeight / 2 - 220 }));
  const [radioPlayerPos, setRadioPlayerPos] = useState(() => ({ x: window.innerWidth / 2 - 176 + 340 + 8, y: window.innerHeight / 2 - 220 }));
  const [selectedTrackId, setSelectedTrackId] = useState<number | null>(null);

  useEffect(() => { localStorage.setItem('musicVolume', String(musicVolume)); }, [musicVolume]);

  // A request to open one of the token window's folders, HEALTH. The sequence number makes asking twice for it still count.
  const [tokenFolderRequest, setTokenFolderRequest] = useState<{ folder: TokenFolder; seq: number } | null>(null);

  const [isNpcLibraryOpen, setIsNpcLibraryOpen] = useWindowOpen('NPC_LIBRARY.EXE');
  const [npcLibraryPos, setNpcLibraryPos] = useState(() => ({ x: Math.max(60, window.innerWidth / 2 - 380), y: Math.max(16, window.innerHeight / 2 - 330) }));
  /**
   * The builder, taking over the window while open (4a2b): the system open in it (none until the
   * GM picks one in MY SYSTEMS) and the page it opened at, or a built-in example looked at (4d1b).
   */
  const [builder, setBuilder] = useState<{ id: string | null; page: BuilderPage | 'systems'; example?: string } | null>(null);
  const [openNpcSheet, setOpenNpcSheet] = useState<{ id: number; npc_label: string; token_shape?: string; locationId?: number } | null>(null);
  // A friendly NPC the GM gave this player, its sheet open read-only (4b5b4).
  const [controlledNpc, setControlledNpc] = useState<{ locationId: number; name: string } | null>(null);
  // NPC sheet linked to the currently selected token (admin) - drives
  // GENERATE_SHEET vs OPEN_SHEET on the token menu
  const [tokenSheetLink, setTokenSheetLink] = useState<{ location_id: number; sheet_id: number; system?: string; npc_label: string; portrait_url?: string | null; portrait_crop?: string | null; sheet_name?: string | null; sheet_description?: string | null; portrait_shadow_filter?: number | null } | null>(null);
  // Admin view of another player's sheet (opened from their token)
  const [openPlayerSheetUser, setOpenPlayerSheetUser] = useState<string | null>(null);
  /** A player's character that is put away, opened by the GM from the NPC library. */
  const [openPutAway, setOpenPutAway] = useState<PlayerCharacter | null>(null);
  // Bumped when npc_sheet_links change so the link lookup effect re-runs
  const [linkRefresh, setLinkRefresh] = useState(0);
  // Power tier for GENERATE_SHEET (per-system; CP:R: mook..elite)
  const [genTier, setGenTier] = useState<string>('');
  // The level a custom system's tier is generated at (4b4e); the built-in tiers take none.
  const [genLevel, setGenLevel] = useState(1);

  useEffect(() => {
    const loc = selectedLocation;
    if (!loc || !['enemy_rhombus', 'friendly_rhombus'].includes(loc.shape)) {
      setTokenSheetLink(null);
      return;
    }
    if (!token) {
      // Non-admin: name + portrait only (no description/stats) for either shape
      let cancelled = false;
      fetch(`/api/sheets/npcs/link-public/${loc.id}`)
        .then(r => r.ok ? r.json() : null)
        .then(data => {
          if (cancelled) return;
          setTokenSheetLink(data?.sheet_name || data?.portrait_url ? { location_id: loc.id, sheet_id: 0, npc_label: '', portrait_url: data.portrait_url ?? null, portrait_crop: data.portrait_crop ?? null, sheet_name: data.sheet_name ?? null, sheet_description: data.sheet_description ?? null, portrait_shadow_filter: data.portrait_shadow_filter ?? null } : null);
        })
        .catch(() => { if (!cancelled) setTokenSheetLink(null); });
      return () => { cancelled = true; };
    }
    let cancelled = false;
    fetch(`/api/sheets/npcs/link/${loc.id}`, { headers: { Authorization: `Bearer ${token}` } })
      .then(r => r.ok ? r.json() : null)
      .then(data => {
        if (cancelled) return;
        setTokenSheetLink(data?.sheet_id ? { location_id: loc.id, sheet_id: data.sheet_id, system: data.system ?? undefined, npc_label: data.npc_label, portrait_url: data.portrait_url ?? null, portrait_crop: data.portrait_crop ?? null, sheet_name: data.sheet_name ?? null, sheet_description: data.sheet_description ?? null, portrait_shadow_filter: data.portrait_shadow_filter ?? null } : null);
      })
      .catch(() => { if (!cancelled) setTokenSheetLink(null); });
    return () => { cancelled = true; };
  }, [selectedLocation?.id, selectedLocation?.shape, token, linkRefresh]); // eslint-disable-line react-hooks/exhaustive-deps
  const [npcSheetPos, setNpcSheetPos] = useState(() => ({ x: window.innerWidth / 2 - 260, y: 60 }));

  // ID.EXE's and SITE.EXE's place, once moved; until then beside the dashboard or in the middle (utils/infoWindowAt.ts).
  const [infoMoved, setInfoPanelPos] = useState<{ x: number; y: number } | null>(null);
  const [diceTrayPos, setDiceTrayPos] = useState(() => ({ x: window.innerWidth / 2 - 240, y: window.innerHeight / 2 - 250 }));
  
  const [chatPos, setChatPos] = useState(() => ({ x: window.innerWidth / 2 - 300, y: window.innerHeight / 2 - 200 }));
  const [bankPos, setBankPos] = useState(() => ({ x: window.innerWidth / 2 - 200, y: window.innerHeight / 2 - 150 }));
  const [adminBankPlayer, setAdminBankPlayer] = useState<string | null>(null);
  const [adminBankPos, setAdminBankPos] = useState(() => ({ x: window.innerWidth / 2 - 150, y: window.innerHeight / 2 - 100 }));
  const [isAdminPayOpen, setIsAdminPayOpen] = useWindowOpen('PAYROLL.EXE');
  const [isAdminXpOpen, setIsAdminXpOpen] = useState(false);
  /** Its name goes by the game, so it is told when it is asked for again rather than put back by it. */
  const [xpAsked, setXpAsked] = useState(0);
  // GIVE.EXE (4g4b): the GM handing out items, free.
  const [isGiveOpen, setIsGiveOpen] = useWindowOpen('GIVE.EXE');
  // Who GIVE.EXE ticks on opening: the character whose token's GIVE_ITEM opened it (4g4c).
  const [giveFor, setGiveFor] = useState<string[]>([]);
  const [givePos, setGivePos] = useState(() => ({ x: window.innerWidth / 2 - 380, y: window.innerHeight / 2 - 260 }));
  const [adminXpPos, setAdminXpPos] = useState(() => ({ x: window.innerWidth / 2 - 150, y: window.innerHeight / 2 - 150 }));
  // Where a GM adds to what the shops sell. Opened from the GAME tab, under the buy-back rate.
  const [isCatalogueOpen, setIsCatalogueOpen] = useWindowOpen('CATALOGUES.EXE');
  const [isSignArtOpen, setIsSignArtOpen] = useWindowOpen('SIGN_ART.EXE');
  const [signArtPos, setSignArtPos] = useState(() => ({ x: 20, y: 80 }));
  const [cataloguePos, setCataloguePos] = useState(() => ({ x: window.innerWidth / 2 - 280, y: 80 }));
  const [adminPayPos, setAdminPayPos] = useState(() => ({ x: window.innerWidth / 2 - 150, y: window.innerHeight / 2 - 150 }));
  useEffect(() => {
    const handleClear = () => { (window as any).hasUnsavedChanges = false; };
    window.addEventListener('clearUnsavedChanges', handleClear);
    return () => window.removeEventListener('clearUnsavedChanges', handleClear);
  }, []);
  const [isChatOpen, setIsChatOpen, chatShowing] = useWindowOpen('COMMS.EXE');
  const [hasUnreadChat, setHasUnreadChat] = useState(false);
  // DICE_TRAY.EXE's bell and flash (6c4g): someone else's roll while the tray is shut flashes its
  // buttons till it opens, and it opens on the roll history.
  const [trayBell, setTrayBell] = useTrayNotify(token || playerToken);
  const rollFlash = useRollFlash(userName, trayShowing, trayBell === 'on');
  const [isBankOpen, setIsBankOpen, bankShowing] = useWindowOpen('BANK.EXE');
  const [isSheetOpen, setIsSheetOpen, sheetShowing] = useWindowOpen(`SHEET.EXE · ${userName.toUpperCase()}`);
  const [isVehiclesOpen, setIsVehiclesOpen, vehiclesShowing] = useWindowOpen('VEHICLES.EXE');
  // MY_CHARACTERS.EXE, and one of theirs put away that VIEW opened (Phase 9).
  const [isMyCharactersOpen, setIsMyCharactersOpen, myCharactersShowing] = useWindowOpen('MY_CHARACTERS.EXE');
  const [myCharactersPos, setMyCharactersPos] = useState(() => ({ x: Math.max(10, window.innerWidth / 2 - 420), y: 70 }));
  const [viewedCharacter, setViewedCharacter] = useState<{ id: number; name: string } | null>(null);
  const [viewedPos, setViewedPos] = useState(() => ({ x: Math.max(10, window.innerWidth / 2 - 180), y: 90 }));
  const [isEnemyVehiclesOpen, setIsEnemyVehiclesOpen, enemyVehiclesShowing] = useWindowOpen('ENEMY_VEHICLES.EXE');
  const [sheetPos, setSheetPos] = useState(() => ({ x: window.innerWidth / 2 - 220, y: 60 }));
  const [isNewCharacterOpen, setIsNewCharacterOpen] = useWindowOpen('NEW_CHARACTER.EXE');
  const [newCharacterPos, setNewCharacterPos] = useState(() => ({ x: window.innerWidth / 2 - 240, y: 80 }));
  // Read by the socket handler when a roll opens the tray, as trayOpenRef is: null while it is shut.
  const newCharacterAt = useRef<{ x: number; y: number } | null>(null);
  const [raiseNewCharacter, setRaiseNewCharacter] = useState(0);
  const [isLevelUpOpen, setIsLevelUpOpen] = useWindowOpen('LEVEL_UP.EXE');
  const [levelUpPos, setLevelUpPos] = useState(() => ({ x: window.innerWidth / 2 - 200, y: 100 }));
  // As NEW_CHARACTER.EXE's: where LEVEL_UP.EXE is while open, so a health roll's tray (7d5b) opens beside it, not over it.
  const levelUpAt = useRef<{ x: number; y: number } | null>(null);
  const [raiseLevelUp, setRaiseLevelUp] = useState(0);
  useEffect(() => { levelUpAt.current = isLevelUpOpen ? levelUpPos : null; }, [isLevelUpOpen, levelUpPos]);
  useEffect(() => { newCharacterAt.current = isNewCharacterOpen ? newCharacterPos : null; }, [isNewCharacterOpen, newCharacterPos]);
  const [vehiclesPos, setVehiclesPos] = useState(() => ({ x: window.innerWidth / 2 - 200, y: 90 }));
  const [enemyVehiclesPos, setEnemyVehiclesPos] = useState(() => ({ x: window.innerWidth / 2 - 160, y: 130 }));
  const [bankData, setBankData] = useState<{ balance: number, debt: number, firstPayDone?: boolean, highRollerDone?: boolean, currencies?: BankCurrencyAccount[] }>({ balance: 0, debt: 0 });
  const [notificationsEnabled, setNotificationsEnabled] = useState(true);

  // Load notification preference from the user's rhombus data
  useEffect(() => {
    if (!userName || !locations.length) return;
    const existing = locations.find((l: any) => l.shape === 'rhombus' && l.owner === userName);
    if (existing) {
        setNotificationsEnabled(existing.notifications_enabled !== 0);
    }
  }, [userName, locations.length]);

  useEffect(() => {
    if (chatShowing) setHasUnreadChat(false);
  }, [chatShowing]);

  const [notification, setNotification] = useState<string | null>(null);
  const [audioEnabled, setAudioEnabled] = useState(() => { const saved = localStorage.getItem('audioEnabled'); return saved !== null ? JSON.parse(saved) : true; });
  const [masterVolume, setMasterVolume] = useState(() => { const saved = localStorage.getItem('masterVolume'); return saved !== null ? parseFloat(saved) : 0.5; });

  const [isBatchSelecting, setIsBatchSelecting] = useState(false);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [districtSelection, setDistrictSelection] = useState<number[]>([]);
  const [districtConfig, setDistrictConfig] = useState({ name: '', color: '#00ff00' });
  const [joinSelection, setJoinSelection] = useState<number[]>([]);
  const [selectedClassification, setSelectedClassification] = useState<string>('');
  const [roadSelectionBounds, setRoadSelectionBounds] = useState<{ min: THREE.Vector3, max: THREE.Vector3 } | null>(null);
  const [roadTrail, setRoadTrail] = useState<THREE.Vector3[][]>([]);
  const [waterTrail, setWaterTrail] = useState<THREE.Vector3[]>([]);
  const [waterSmooth, setWaterSmooth] = useState(true);
  const [roadDrawMode, setRoadDrawMode] = useState<'free' | 'straight'>('free');
  const [snapToGrid, setSnapToGrid] = useState(false);
    const [snapRotation, setSnapRotation] = useState(false);
  const [drawingRoadWidth, setDrawingRoadWidth] = useState(2.4);
  const [roadLayerMode, setRoadLayerMode] = useState<'road' | 'overpass'>('road');
  const [renderMeshLines, setRenderMeshLines] = useState(false);
  const [renderSidewalks, setRenderSidewalks] = useState(true);
  const [renderSignage, setRenderSignage] = useState(false); // the server says, at every sign-in
  const [signageDensity, setSignageDensity] = useState(1);
  const [bigBanners, setBigBanners] = useState<SignRules['banners']>('SOME');
  const [movingSigns, setMovingSigns] = useState(true);
  const [groundGlow, setGroundGlow] = useState(true);
  const [lightLines, setLightLines] = useState(true);
  const [streetLights, setStreetLights] = useState(true);
  const [lightDensity, setLightDensity] = useState(.5);
  const [traffic, setTraffic] = useState<TrafficLevel>('NORMAL');
  // Map export: drops is_hidden structures for the duration of a capture.
  const [exportSuppressHidden, setExportSuppressHidden] = useState(false);
  // City generator: drag a rectangle, or trace a boundary polygon to generate inside.
  const [cityGenDrawMode, setCityGenDrawMode] = useState<'rect' | 'draw'>('rect');
  const [genBoundaryTrail, setGenBoundaryTrail] = useState<any[]>([]);
  // The generator lets go of the camera once a city is made, with its area still picked (2026-12-25).
  const [lookingAround, setLookingAround] = useState(false);
  const cityArea = useMemo(() => areaPoints(cityGenDrawMode, roadSelectionBounds, genBoundaryTrail), [cityGenDrawMode, roadSelectionBounds, genBoundaryTrail]);
  // Hiding the dashboard unmounts the panel. Keep generation settings with the seed.
  const cityDetailState = useState<CityDetails>({});
  const [cityLayout, setCityLayout] = useState<LayoutType>(DEFAULT_LAYOUT);
  // Blank means roll a fresh one; after generating it holds the seed that was used,
  // so a city worth keeping can be written down.
  // The input is a *request*: blank means roll a fresh seed, so repeated generates
  // keep producing different cities. lastCitySeed is the readout of what was actually
  // used, kept separate so showing it never silently pins the next generation.
  const [citySeed, setCitySeed] = useState<string>('');
  const [lastCitySeed, setLastCitySeed] = useState<string>('');
  // NONE by default: generation has never produced water, so anything else would put
  // a river through the city of everyone already using the button.
  const [cityWater, setCityWater] = useState<WaterType>('NONE');
  const [cityParkPonds, setCityParkPonds] = useState(false);
  const [cityNeighborhoods, setCityNeighborhoods] = useState<Neighborhoods>(DEFAULT_NEIGHBORHOODS);
  const [cityRoundabouts, setCityRoundabouts] = useState<RoundaboutDensity>('off');
  const [mapExportApi, setMapExportApi] = useState<MapExportApi | null>(null);
  const {
    isPlacingSign, setIsPlacingSign,
    pendingSignPos, setPendingSignPos,
    selectedSignId, setSelectedSignId,
    signMesh, setSignMesh,
    signTransformMode, setSignTransformMode,
    signTransformActive, setSignTransformActive,
    placeAt: placeSignAt,
    saveFromGizmo: handleUpdateSign,
  } = useSignEditing({ token, fetchSigns });
  const [remoteFonts, setRemoteFonts] = useState<RemoteFont[]>([]);
  const [overpassHeight, setOverpassHeight] = useState(8);
  const [overpassLook, setOverpassLook] = useState<DrawnLook>('2.0');
  const [overpassKind, setOverpassKind] = useState<DrawnKind>('STREET');
  const [rampWays, setRampWays] = useState<RampWays>('NEAR SIDE');
  // Each look starts with a slope of its own, until someone moves the slider.
  const [setRampLength, setOverpassRampLength] = useState<number>();
  const overpassRampLength = setRampLength ?? FIRST_RAMP[overpassLook];
  const [overpassSplitRamps, setOverpassSplitRamps] = useState(false);
  const [setRampStart, setOverpassRampLengthStart] = useState<number>();
  const [setRampEnd, setOverpassRampLengthEnd] = useState<number>();
  const overpassRampLengthStart = setRampStart ?? FIRST_RAMP[overpassLook], overpassRampLengthEnd = setRampEnd ?? FIRST_RAMP[overpassLook];
  // The ramps between a highway and what it crosses, up to GENERATE. A shape can bring roads of its own, and what is drawn then goes on from those.
  const water = useMemo(() => parseWaterBodies(waterBodies), [waterBodies]), shaping = view === 'draw_roads' && roadLayerMode === 'overpass' && overpassLook !== 'LEGACY';
  const stamps = useStamps(shaping, { roads, overpasses, buildings: locations, water }, { height: overpassHeight, width: drawingRoadWidth, ramp: overpassRampLength }), { made: stamped } = stamps;
  // The overpasses drawn so far as they will be built. Those they join are drawn with them, open where they meet.
  const drawnLines = useMemo(() => (roadLayerMode !== 'overpass' || overpassLook === 'LEGACY' || !roadTrail.length ? null : drawnOverpasses(roadTrail, {
    height: overpassHeight, width: drawingRoadWidth, ramp: overpassRampLength, split: overpassSplitRamps ? [overpassRampLengthStart, overpassRampLengthEnd] : undefined, kind: overpassKind, ways: rampWays,
  }, { roads: stamped?.roadsNow ?? roads, overpasses: stamped?.overpassesNow ?? overpasses })), [roadLayerMode, overpassLook, overpassKind, rampWays, roadTrail, overpassHeight, drawingRoadWidth, overpassRampLength, overpassSplitRamps, overpassRampLengthStart, overpassRampLengthEnd, roads, overpasses, stamped]);
  const drawnRoads = useMemo(() => (stamped ? withDrawn(stamped, drawnLines) : drawnLines), [stamped, drawnLines]);
  const drawnJoins = [...drawnRoads?.joined ?? [], ...drawnRoads?.gone ?? []].join(), redrawn = useMemo(() => (drawnJoins ? drawnJoins.split(',').map(Number) : undefined), [drawnJoins]);
  const rampShapes = useRampShapes(shaping, { roads, overpasses, buildings: locations, water, drawn: drawnLines?.rows, gone: drawnLines?.gone, stamps }), { shaped } = rampShapes;
  // The streets open where a road that is drawn comes to their side, once the hand lets go of it: a whole city's take a moment.
  const [isRoadDrawing, setIsRoadDrawing] = useState(false), sides = useSettled(useMemo(() => JSON.stringify(mouthsOf(drawnRoads?.rows ?? [], roads)), [drawnRoads, roads]), 120, isRoadDrawing);
  const opened = useMemo(() => {
    const mouths: Mouth[] = JSON.parse(sides);
    if (!mouths.length) return streets;
    type Spot = { x: number; z: number };
    const [ends, feet, there]: [(Spot & { walk?: boolean })[], Spot[], Mouth[]] = JSON.parse(landings), all = [...there.filter(m => !mouths.some(n => n.id === m.id && n.end === m.end)), ...mouths];
    return mapStreets([...roads, ...all], [...ends, ...mouths.map(m => ({ x: m.x1, z: m.z1, walk: false }))], [...linksTo(feet, roads), ...all]);
  }, [sides, streets, landings, roads]);
  /** The streets with the shapes of ramps and all that is drawn, which wait for the hand as well. */
  const ground = useMemo(() => {
    if (!shaped) return null;
    const gone = [...drawnRoads?.gone ?? [], ...shaped.goneRamps], all = [...overpasses.filter(o => !gone.includes(o.id)), ...drawnRoads?.rows ?? [], ...shaped.rows], under = [...roads.filter(r => !shaped.goneRoads.includes(r)), ...shaped.roads], mouths = mouthsOf(all, under);
    return { paved: [...under, ...mouths], landed: all.flatMap(bridgeLandings), links: [...linksTo(feetOf(all), under), ...mouths] };
  }, [shaped, drawnRoads, overpasses, roads]), laid = useSettled(ground, 0, isRoadDrawing);
  const shapedStreets = useMemo(() => (laid ? mapStreets(laid.paved, laid.landed, laid.links) : null), [laid]);
  /** All that isn't built yet, drawn as it will be, in place of what is there. */
  const preview = useMemo(() => {
    const gone = drawnRoads?.gone ?? [];
    if (!shaped) return { drawn: drawnRoads, overpasses: gone.length ? overpasses.filter(o => !gone.includes(o.id)) : overpasses, streets: opened, hidden: redrawn };
    const kept = overpasses.filter(o => !shaped.goneRamps.includes(o.id) && !gone.includes(o.id)), rows = [...drawnRoads?.rows ?? [], ...shaped.rows], joined = [...drawnRoads?.joined ?? [], ...shaped.meets.filter(id => id >= 0)];
    return { drawn: { rows, joined, gone, problem: null, says: null }, overpasses: kept, hidden: [...joined, ...gone, ...shaped.goneRamps], streets: shapedStreets ?? opened };
  }, [shaped, shapedStreets, drawnRoads, overpasses, opened, redrawn]);
  // Where the next road can go on from: a street in ROAD, and either in OVERPASS.
  const dotted = useMemo(() => (view !== 'draw_roads' ? [] : shaped ? streetDots([...preview.overpasses, ...(preview.drawn?.rows ?? [])], [...roads.filter(r => !shaped.goneRoads.includes(r)), ...shaped.roads]) : streetDots(overpasses, roads)), [view, shaped, preview, overpasses, roads]);
  const [roadEraseMode, setRoadEraseMode] = useState<'segment' | 'path'>('segment');
  const [citySectionType, setCitySectionType] = useState<'MIXED' | 'CORPO' | 'URBAN' | 'SLUMS' | 'INDUSTRIAL'>('MIXED');
  const [genExcludeRoads, setGenExcludeRoads] = useState(false);
  const [rhombusState, setRhombusState] = useState(() => {
    const savedColor = localStorage.getItem('rhombusColor') || '#00ff00';
    const savedHpMax = parseInt(localStorage.getItem('rhombusHpMax') || '100', 10);
    const savedHpCurrent = parseInt(localStorage.getItem('rhombusHpCurrent') || '100', 10);
    const savedHpTemp = parseInt(localStorage.getItem('rhombusHpTemp') || '0', 10);
    return { active: false, color: savedColor, name: '', description: '', hp_max: savedHpMax, hp_current: savedHpCurrent, hp_temp: savedHpTemp };
  });

  // Load player configuration from the database when locations are fetched, and again when the
  // token's maximum changes from elsewhere (the GM, a feature's bonus, 7a5a3): a token
  // placed again must never start from an old number.
  const myTokenMax = locations.find((l: any) => l.shape === 'rhombus' && l.owner === userName)?.hp_max;
  useEffect(() => {
    if (!userName || !locations.length) return;
    const existing = locations.find((l: any) => l.shape === 'rhombus' && l.owner === userName);
    if (existing) {
        // DO NOT set active: true here. That should only happen when the user clicks 'DEPLOY'
        setRhombusState(prev => ({ ...prev, ...mergeRhombusHealthFromLocation(existing, prev) }));
    }
  }, [userName, locations.length, myTokenMax]);

  // Sync player configuration to DB whenever they change it in the sidebar
  // Color only — name/description come from the character sheet (the backend
  // mirrors them onto the token; see backend/sheets/identity.js)
  const syncRhombusToDB = async (newState: any) => {
    const existingList = locations.filter((l: any) => l.shape === 'rhombus' && l.owner === userName);
    for (const existing of existingList) {
        await fetch(`/api/locations/${existing.id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token || playerToken}` },
            body: JSON.stringify({ ...existing, color: newState.color })
        });
    }
  };

  useEffect(() => {
    localStorage.setItem('rhombusColor', rhombusState.color);
    if (rhombusState.hp_max > 0) {
      localStorage.setItem('rhombusHpMax', rhombusState.hp_max.toString());
      localStorage.setItem('rhombusHpCurrent', (rhombusState.hp_current || rhombusState.hp_max).toString());
      localStorage.setItem('rhombusHpTemp', (rhombusState.hp_temp || 0).toString());
    }
  }, [rhombusState.color, rhombusState.hp_max, rhombusState.hp_current, rhombusState.hp_temp]);

  const groupedLocations = useMemo(() => {
    const groups: any = {};
    locations.forEach(loc => {
      const pid = loc.shape === 'alley' || loc.shape === 'alley_marked' || loc.shape === 'court_walk' ? 'alleys' : loc.parent_id || 'root';
      if (!groups[pid]) groups[pid] = [];
      groups[pid].push(loc);
    });
    return groups;
  }, [locations]);

  const toggleSelection = (id: number) => { setSelectedIds(prev => prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]); };

  // Those of the building or bridge that's picked. A token has none.
  const pickedPlace = pickedBridge ? battlePlaceOf(pickedBridge.id)
    : selectedLocation && selectedLocation.shape !== 'rhombus' && selectedLocation.shape !== 'enemy_rhombus' ? selectedLocation.id : null;
  const [currentLocBattleMaps, fetchCurrentLocBattleMaps] = useBattleMaps(pickedPlace);

  /** Onto the battle map of a building or a bridge, by its number (utils/battlePlaces.ts). */
  const enterBattleMap = (locId: number) => {
    if (currentLocBattleMaps.length === 0) return;
    
    let targetFloor = 0;
    const userInMap = activeUsers.find(u => u.isAdmin && isFightingAt([u], locId)) || activeUsers.find(u => isFightingAt([u], locId));
    if (userInMap && userInMap.currentFloorIndex !== undefined) {
      targetFloor = Number(userInMap.currentFloorIndex);
    }

    if (userName && socketRef.current) {
        const userLoc = locations.find((l: any) => l.shape === 'rhombus' && l.owner === userName);
        if (userLoc) {
            socketRef.current.emit('requestInstantRhombusPurge', { id: userLoc.id, owner: userName });
        }
        setRhombusState((prev: any) => ({ ...prev, active: false }));
    }

    setActiveBattleMapData({ locationId: locId, maps: currentLocBattleMaps, currentFloorIndex: targetFloor });
    setView('battle_map');
    setSelectedLocation(null);
    if (socketRef.current) socketRef.current.emit('battle_map_enter', { locationId: locId, floorIndex: targetFloor });
    if (token) updateDirector({ battleMap: { locationId: locId, floorIndex: targetFloor } });
  };

  const handleSaveDefault = () => {
    if (!socketRef.current || !activeBattleMapData) return;
    const positions: any[] = [];
    
    locations.forEach((l: any) => {
        if (l.shape === 'enemy_rhombus' && Number(l.battle_map_id) === Number(activeBattleMapData.locationId) && Number(l.floor_index) === Number(activeBattleMapData.currentFloorIndex)) {
            positions.push({ id: l.id, x: l.x, z: l.z, isEnemy: true, isFriendly: false });
        } else if (l.shape === 'friendly_rhombus' && Number(l.battle_map_id) === Number(activeBattleMapData.locationId) && Number(l.floor_index) === Number(activeBattleMapData.currentFloorIndex)) {
            positions.push({ id: l.id, x: l.x, z: l.z, isEnemy: false, isFriendly: true });
        }
    });
    
    Object.keys(battleMapPositions).forEach(userName => {
        const pos = battleMapPositions[userName];
        positions.push({ userName, x: pos.x, z: pos.z, isEnemy: false, isFriendly: false });
    });
    
    socketRef.current.emit('save_battle_map_default', { locationId: activeBattleMapData.locationId, floorIndex: activeBattleMapData.currentFloorIndex, positions });
    setNotification('DEFAULT_STATE_SAVED');
  };

  const handleLoadDefault = () => {
      if (!socketRef.current || !activeBattleMapData) return;
      socketRef.current.emit('load_battle_map_default', { locationId: activeBattleMapData.locationId, floorIndex: activeBattleMapData.currentFloorIndex });
      setNotification('LOADING_DEFAULT_STATE...');
  };

  const exitBattleMap = async () => {
    if (userName && token) {
        const battleMapRhombuses = locations.filter((l: any) => l.shape === 'rhombus' && l.owner === userName && l.battle_map_id != null);
        for (const r of battleMapRhombuses) {
            try { await fetch(`/api/locations/${r.id}`, { method: 'DELETE', headers: { 'Authorization': `Bearer ${token}` } }); } catch (e) {}
        }
        if (battleMapRhombuses.length > 0) fetchLocations();
    }
    
    setActiveBattleMapData(null);
    setView('list'); // or previous view
    setBattleMapPositions({});
    if (socketRef.current) socketRef.current.emit('battle_map_leave');
    if (token) updateDirector({ battleMap: null });
  };

  /** Picked again, the one whose window is minimized has it put back. */
  const selectPlace = (loc: Location | null) => {
    if (loc && selectedLocation?.id === loc.id) { putBack('SITE.EXE'); putBack('ID.EXE'); }
    setSelectedLocation(loc);
  };
  const handleBuildingClick = (loc: any) => {
    if (measureMode) return;
    // While the signs editor is open, only signs are selectable. The two share the scene
    // and a sign sits flat against whatever is behind it, so aiming at one and hitting the
    // structure underneath was easy — and it swapped the panel out from under you.
    if (view === 'signs') return;
    // While the signs editor is open, only signs are selectable. The two share the scene
    // and a sign sits flat against whatever is behind it, so aiming at one and hitting the
    // structure underneath was easy — and it swapped the panel out from under you.
    if (isCopyingSize) {
        const rootId = loc.parent_id || loc.id;
        
        // If the clicked building IS the one currently being edited, read from live Three.js bounding box
        // so we capture the stretched (unsaved) size, not the stale database values.
        const isCurrentlyEdited = targetObject && (editData as any).id && ((editData as any).id === rootId || (editData as any).id === loc.id);
        
        let totalW: number, totalH: number, totalD: number;
        
        if (isCurrentlyEdited && targetObject) {
            // Compute bounding box of the live Three.js object (respects current scale)
            const box = new THREE.Box3().setFromObject(targetObject);
            const size = new THREE.Vector3();
            box.getSize(size);
            totalW = size.x;
            totalH = size.y;
            totalD = size.z;
        } else {
            // Read from database locations[] array (for saved buildings)
            const allParts = locations.filter((l: any) => l.id === rootId || l.parent_id === rootId);
            
            let minX = Infinity, maxX = -Infinity;
            let minY = Infinity, maxY = -Infinity;
            let minZ = Infinity, maxZ = -Infinity;
            
            const rootLoc = locations.find((l: any) => l.id === rootId) || loc;
            const rootAngle = rootLoc.rotation || 0;
            const cosA = Math.cos(-rootAngle);
            const sinA = Math.sin(-rootAngle);
            
            allParts.forEach((p: any) => {
                const dx = p.x - rootLoc.x;
                const dz = p.z - rootLoc.z;
                const localX = dx * cosA - dz * sinA;
                const localZ = dx * sinA + dz * cosA;
                
                const hW = p.width / 2;
                const hH = p.height;
                const hD = p.depth / 2;
                
                if (localX - hW < minX) minX = localX - hW;
                if (localX + hW > maxX) maxX = localX + hW;
                if (p.y < minY) minY = p.y;
                if (p.y + hH > maxY) maxY = p.y + hH;
                if (localZ - hD < minZ) minZ = localZ - hD;
                if (localZ + hD > maxZ) maxZ = localZ + hD;
            });
            
            totalW = maxX - minX;
            totalH = maxY - minY;
            totalD = maxZ - minZ;
        }
        
        // Guard against degenerate sizes
        if (!isFinite(totalW) || totalW <= 0) totalW = editData.width || 8;
        if (!isFinite(totalH) || totalH <= 0) totalH = editData.height || 16;
        if (!isFinite(totalD) || totalD <= 0) totalD = editData.depth || 8;

        if (editId && targetObject) {
            // EXISTING building: compute its current bounding box, then scale targetObject
            // so the building visually stretches to match the copied size.
            const editingParts = locations.filter((l: any) => l.id === editId || l.parent_id === editId);
            let curMinX = Infinity, curMaxX = -Infinity;
            let curMinY = Infinity, curMaxY = -Infinity;
            let curMinZ = Infinity, curMaxZ = -Infinity;
            const editRoot = locations.find((l: any) => l.id === editId);
            const eAngle = editRoot ? (editRoot.rotation || 0) : 0;
            const eCos = Math.cos(-eAngle);
            const eSin = Math.sin(-eAngle);
            editingParts.forEach((p: any) => {
                const dx = p.x - (editRoot?.x || 0);
                const dz = p.z - (editRoot?.z || 0);
                const lX = dx * eCos - dz * eSin;
                const lZ = dx * eSin + dz * eCos;
                if (lX - p.width/2 < curMinX) curMinX = lX - p.width/2;
                if (lX + p.width/2 > curMaxX) curMaxX = lX + p.width/2;
                if (p.y < curMinY) curMinY = p.y;
                if (p.y + p.height > curMaxY) curMaxY = p.y + p.height;
                if (lZ - p.depth/2 < curMinZ) curMinZ = lZ - p.depth/2;
                if (lZ + p.depth/2 > curMaxZ) curMaxZ = lZ + p.depth/2;
            });
            const curW = curMaxX - curMinX;
            const curH = curMaxY - curMinY;
            const curD = curMaxZ - curMinZ;
            // Apply scale ratio to the THREE.js group so the building stretches to match
            const scaleX = (curW > 0) ? totalW / curW : 1;
            const scaleY = (curH > 0) ? totalH / curH : 1;
            const scaleZ = (curD > 0) ? totalD / curD : 1;
            targetObject.scale.set(scaleX, scaleY, scaleZ);
            setEditData({ ...editData, baseWidth: curW, baseHeight: curH, baseDepth: curD });
        } else {
            // NEW building: update editData dimensions and reset scale
            setEditData({ ...editData, baseWidth: totalW, baseHeight: totalH, baseDepth: totalD, width: totalW, height: totalH, depth: totalD });
            if (targetObject) targetObject.scale.set(1, 1, 1);
            
            // If a generation type is already selected, resize at the new dimensions
            if (editorGenType) {
                if ((editorGenType === 'CUSTOM' || editorGenType === 'ARCHITECTURE') && editorGenParts.length > 0) {
                    // Custom structures: scale the existing parts to fit the copied size
                    const room = boundsOf(editorGenParts), curW = room.x.size || 1, curH = room.y.size || 1, curD = room.z.size || 1;
                    if (targetObject) targetObject.scale.set(totalW / curW, totalH / curH, totalD / curD);
                } else if (editorGenType !== 'CUSTOM') {
                    const raw: any[] = [];
                    let zoneVal = 0.5;
                    if (editorGenType === 'CORPO') zoneVal = 0.9;
                    else if (editorGenType === 'URBAN') zoneVal = 0.5;
                    else if (editorGenType === 'SLUMS') zoneVal = 0.1;
                    else if (editorGenType === 'INDUSTRIAL') zoneVal = -0.1;
                    else if (editorGenType === 'LANDMARK') zoneVal = 1.5;
                    else if (editorGenType === 'MARKETS') zoneVal = 2.0;
                    const baseMaxStyle = editorGenType === 'CORPO' ? 11 : editorGenType === 'URBAN' ? 10 : editorGenType === 'INDUSTRIAL' ? 10 : editorGenType === 'SLUMS' ? 1 : editorGenType === 'LANDMARK' ? 13 : editorGenType === 'MARKETS' ? 5 : 0;
                    if (baseMaxStyle === 0) { setIsCopyingSize(false); return; }
                    const currentStyle = editorStyleIndex % baseMaxStyle;
                    generateThemedBuildingsForPlot(0, 0, totalW, totalD, zoneVal, () => false, () => '', {}, raw, locations, undefined, totalH, currentStyle);
                    setEditorStyleIndex(editorStyleIndex + 1);
                    for (let i = 0; i < raw.length; i++) {
                        if (!raw[i].name) raw[i].name = editorGenType + '_';
                        if (editData.color) raw[i].color = editData.color;
                    }
                    setEditorGenParts(raw);
                }
            }
        }
        
        setIsCopyingSize(false);
        return;
    }
    if (view === 'editor' || view === 'bridge_editor' || view === 'generator') return;
    if (isBatchSelecting) {
      toggleSelection(loc.id);
    } else if (view === 'district' && assigningDistrict) {
      setDistrictSelection(prev => prev.includes(loc.id) ? prev.filter(i => i !== loc.id) : [...prev, loc.id]);
    } else if (view === 'join') {
        const getAllDescendants = (id) => {
          let ids = [id];
          const childrenList = locations.filter(l => l.parent_id === id);
          childrenList.forEach(c => {
            ids = ids.concat(getAllDescendants(c.id));
          });
          return ids;
        };
        const locIds = getAllDescendants(loc.id);

        setJoinSelection(prev => {
          const isSelected = prev.includes(loc.id);
          const next = isSelected 
             ? prev.filter(i => !locIds.includes(i))
             : Array.from(new Set([...prev, ...locIds]));

          if (next.length === locIds.length && !isSelected) {
            setSelectedClassification(loc.classification || '');
          } else if (next.length === 0) {
            setSelectedClassification('');
          }
          return next;
        });
      } else {
        // Every token opens its window - another player's too, whose HEALTH folder there
        // is the same numberless view the separate health window used to be.
        setSelectedLocation(prev => prev?.id === loc.id ? null : loc);
      }
  };

  const [isLoggedIn, setIsLoggedIn] = useState(false);
  // The radio at its own slider times the master's, muted with sound off; set again once its audio element is drawn, after
  // sign-in (fix, 2026-12-05: it played at the browser's full volume until a slider was touched).
  useRadioVolume(audioRef, { music: musicVolume, master: masterVolume, enabled: audioEnabled, present: isLoggedIn });
  /**
   * The boot screen before the login screen, once per browser session - a refresh mid-game
   * does not make anybody sit through it again. Storage refused means it is skipped.
   */
  const [bootDone, setBootDone] = useState(() => {
    try { return sessionStorage.getItem('citynet_booted') === '1'; } catch { return true; }
  });
  /** The login window fades in once, right after the boot; not on a later logout. */
  const [loginFadeIn, setLoginFadeIn] = useState(false);
  const audioEnabledRef = useRef(audioEnabled);
  audioEnabledRef.current = audioEnabled;
  const bootDoneRef = useRef(bootDone);
  /**
   * The boot's sounds: the POST beep, and the drive clicking as each line appears. Silent
   * until the browser allows sound - a click on the boot screen does (sounds/bootSounds.ts).
   */
  const bootSounds = useRef<BootSounds | null>(null);
  useEffect(() => {
    if (bootDone || IS_SPECTATOR || !audioEnabledRef.current || bootSounds.current) return;
    bootSounds.current = createBootSounds(0.35 * ((window as any).masterVolume ?? 0.5));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const bootLine = React.useCallback((i: number) => {
    if (i === 0) bootSounds.current?.beep();
    else bootSounds.current?.seek();
  }, []);
  const bootTouch = React.useCallback(() => bootSounds.current?.wake(), []);
  /**
   * The ambient hum: one sound for the session. Its first start - after the boot, or on the
   * first click - waits a few seconds and eases in; the slider and mute adjust it in place
   * (sounds/useAmbientHum.ts). 0.01 at full until the user asked for 25% less.
   */
  const { startHum } = useAmbientHum({
    src: '/Loop_seamless_fixed.mp3', level: 0.0075, enabled: audioEnabled, masterVolume,
    delayMs: 3000, fadeMs: 8000,
  });
  // A refresh that goes straight to the login page has no boot to hand over from, so the
  // hum starts from here - at once, with only a one-second fade so it does not pop in; a
  // long wait there was just silence while people logged in. Where the browser holds sound
  // back until a click, the first click tries again, just as quick.
  useEffect(() => {
    if (bootDoneRef.current && !IS_SPECTATOR) startHum({ delayMs: 0, fadeMs: 1000 });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const endBoot = React.useCallback(() => {
    // Once: the skip key and the fade can both arrive.
    if (bootDoneRef.current) return;
    bootDoneRef.current = true;
    setBootDone(true);
    setLoginFadeIn(true);
    bootSounds.current?.close();
    bootSounds.current = null;
    startHum();
    playStartupRef.current();
    try { sessionStorage.setItem('citynet_booted', '1'); } catch { /* storage refused */ }
  }, []);

  // Streamer mode: on the admin this is the source of truth (edited via director
  // panel / BROADCAST_THIS); on the spectator it's received via directorUpdate.
  const [directorState, setDirectorState] = useState<DirectorState>(() => (IS_SPECTATOR ? DEFAULT_DIRECTOR_STATE : keptDirector()));
  // The raised roads tokens stand on: none on a battle map, nor where a stream hides the roads.
  const onRoads = view !== 'battle_map' && (!IS_SPECTATOR || directorState.visibility.showRoads);
  const decks = useMemo(() => (onRoads ? mapDecks(overpasses, renderSidewalks) : null), [onRoads, overpasses, renderSidewalks]);
  const bridges = useMemo(() => mapBridges(overpasses, waterBodies), [overpasses, waterBodies]);
  // The stream has the GM's pick, everyone else their own.
  const selectedBridge = IS_SPECTATOR ? bridges.find(b => b.id === directorState.selectedBridgeId) : findBridge(bridges, pickedBridge);
  const directorRef = useRef(directorState);
  useEffect(() => { directorRef.current = directorState; }, [directorState]);
  const [spectatorCount, setSpectatorCount] = useState(0);
  /** How often the server has said it knows who this is: on signing in, and on every reconnect. */
  const [timesKnown, setTimesKnown] = useState(0);
  const [showDirectorPanel, setShowDirectorPanel, directorShowing] = useWindowOpen('BROADCAST.EXE');
  const [directorPanelPos, setDirectorPanelPos] = useState(() => ({ x: window.innerWidth - 340, y: 70 }));

  // Spectator boot path: no login, no chime, straight to the map.
  useEffect(() => {
    if (IS_SPECTATOR) {
      setUserName('SPECTATOR');
      setIsLoggedIn(true);
    }
  }, []);

  const {
    socket, socketRef, tokenRef, userNameRef, wasGrantedForEditRef,
    activeUsers, chatMessages, setChatMessages,
    activePings, battleMapPositions, setBattleMapPositions,
    activeBattleMapData, setActiveBattleMapData,
    pendingRequests, setPendingRequests,
    isSomeoneEditing, setIsSomeoneEditing,
    isEditModalOpen, setIsEditModalOpen,
    activeEditLocation, setActiveEditLocation,
    activeEditBridge,
    emit,
  } = useSocket({
    userName, token, playerToken, isLoggedIn, isSpectator: IS_SPECTATOR,
    notificationsEnabled, isChatOpen: chatShowing,
    onFetchAll: fetchAll,
    onFetchGlobalSettings: fetchGlobalSettings,
    onFetchLocations: fetchLocations,
    onMapChanging: () => expectMap('player'),
    onMapReplaced: mapReplaced,
    onMapEmptied: leaveMap,
    onConnection: mapConnection,
    onTokenPath,
    onFetchRoads: fetchRoads,
    onFetchOverpasses: fetchOverpasses,
    onFetchSigns: fetchSigns,
    onFetchDistricts: fetchDistricts,
    onFetchWaterBodies: fetchWaterBodies,
    onFetchBattleMaps: fetchCurrentLocBattleMaps,
    onViewSettingsUpdate: ({ renderSignage: rs, signageDensity: sd, renderSidewalks: rw, renderMeshLines: lines, traffic: cars, bigBanners: banners, movingSigns: moving, groundGlow: glow, lightLines: tubes, streetLights: lights, lightDensity: many }) => {
      if (lights !== undefined) setStreetLights(lights);
      if (many !== undefined) setLightDensity(many);
      if (banners) setBigBanners(banners);
      if (moving !== undefined) setMovingSigns(moving);
      if (glow !== undefined) setGroundGlow(glow);
      if (tubes !== undefined) setLightLines(tubes);
      if (cars) setTraffic(cars);
      if (lines !== undefined) setRenderMeshLines(lines);
      setRenderSignage(rs);
      setSignageDensity(sd);
      setRenderSidewalks(rw);
    },
    onBankUpdate: (balance, debt, firstPayDone, highRollerDone, currencies) => setBankData({ balance, debt, firstPayDone, highRollerDone, currencies }),
    onBalancePaid: (balance, debt, firstPayDone, highRollerDone, currencies) => { setBankData({ balance, debt, firstPayDone, highRollerDone, currencies }); setIsBankOpen(true); },
    onNotification: setNotification,
    onHasUnreadChat: setHasUnreadChat,
    onTokenUpdate: setToken,
    onIsAdminUpdate: setIsAdmin,
    onRegistrationPending: (username) => {
      setPendingRegistrations(prev => prev.find(p => p.username === username) ? prev : [...prev, { username, created_at: new Date().toISOString() }]);
    },
    onRegistrationUpdated: (username) => {
      setPendingRegistrations(prev => {
        const next = prev.filter(p => p.username !== username);
        if (next.length === 0) setShowPendingPanel(false);
        return next;
      });
    },
    onPasswordResetRequested: (username, requestId) => {
      setPendingResets(prev => prev.find(r => r.requestId === requestId) ? prev : [...prev, { username, requestId }]);
    },
    onPasswordResetResolved: (_username, _action) => {
      // resolved entries are removed by the approve/deny handlers below
    },
    onDirectorUpdate: (state) => { if (IS_SPECTATOR) setDirectorState(state); },
    onSpectatorCount: setSpectatorCount,
    onIdentified: () => setTimesKnown((n) => n + 1),
    onAttackPending: (data) => {
      setAttackPending(data);
      setActiveSidebarMenu('dice_menu');
      // In a game made in the builder the attack opens SHEET.EXE on ACTIONS, its HIT the answer (2026-12-18): no empty tray over it,
      // the roll opens it.
      if (!isCustomSystem(gameSystemRef.current)) setIsDiceTrayOpen(true);
    },
    onGameSystemChanged: (system) => setGameSystem(system),
    onCustomDiceUpdated: (dice) => applyDice(dice),
    onNpcSheetGenerated: (data) => {
      setNotification(`NPC_SHEET_CREATED: ${data.npc_label.toUpperCase()}`);
      // Flip the token menu's GENERATE_SHEET to OPEN_SHEET immediately.
      // Safe unconditionally: the button only reads the link when its
      // location_id matches the selected token.
      setTokenSheetLink({ location_id: data.location_id, sheet_id: data.sheet_id, system: data.system ?? undefined, npc_label: data.npc_label, portrait_url: data.portrait_url ?? null, sheet_name: data.sheet_name ?? null, sheet_description: data.sheet_description ?? null });
    },
    onNpcLinkChanged: () => setLinkRefresh(n => n + 1),
    onDiceRollBroadcast: (data) => {
      // Open the dice tray when any roll arrives for this user — catches rolls
      // originating from the standalone sheet tab which can't call onRolled().
      // Match on the login account: userName in the broadcast is the sheet's
      // display name (handle), which may differ.
      // A quiet line (a rest that rolled nothing) only joins the log.
      if (rollOpensTray(data, userName)) {
        // Not on top of the new character window, or LEVEL_UP.EXE (7d5b): the player's next step is in it (7c3c, 7c4d).
        const flow = newCharacterAt.current ?? levelUpAt.current;
        if (newCharacterAt.current) setRaiseNewCharacter((n) => n + 1);
        if (levelUpAt.current) setRaiseLevelUp((n) => n + 1);
        if (!trayOpenRef.current) {
          setTrayOpener(data);
          if (flow) setDiceTrayPos((tray) => trayBeside(tray, { ...flow, width: TERMINAL_WIDTH }, window.innerWidth));
        }
        setIsDiceTrayOpen(true);
        setActiveSidebarMenu('dice_menu');
      } else {
        rollFlash.arrived(data);
      }
    },
    onAttackOver: () => setAttackPending(null),
    onAttackResult: (data) => {
      // Delay the animation until after the dice tray's 5-second roll display finishes
      setTimeout(() => {
        // Skip animation if the target rhombus isn't rendered in this client's current view
        if (!(window as any).activeRhombuses?.[data.targetId]) return;
        setAttackAnimations(prev => [...prev, {
          id: Math.random().toString(36).slice(2, 9),
          hit: data.hit,
          critical: data.critical,
          attackType: data.attackType,
          animation: data.animation,
          damageType: data.damageType,
          attackerPos: data.attackerPos,
          attackerToken: data.attackerToken,
          targetPos: data.targetPos,
          targetId: data.targetId,
          isBattleMap: (data as any).isBattleMap ?? false,
        }]);
      }, 5000);
    },
    onMusicState: (state) => {
      // On reconnect, load the track and seek but never auto-play — admin must press play
      setMusicState({ ...state, playing: false });
      const audio = audioRef.current;
      if (!audio || !state.src) return;
      if (audio.src !== new URL(`/uploads/music/${state.src}`, window.location.origin).href) {
        audio.src = `/uploads/music/${state.src}`;
      }
      audio.currentTime = state.position;
      audio.pause();
    },
    onMusicLoad: (data) => {
      setMusicState((prev) => ({ ...prev, trackId: data.trackId, src: data.src, name: data.name, playing: false, position: 0 }));
      const audio = audioRef.current;
      if (!audio) return;
      audio.src = `/uploads/music/${data.src}`;
      audio.load();
      audio.addEventListener('canplay', () => emit('musicReady'), { once: true });
    },
    onMusicPlay: (data) => {
      setMusicState((prev) => ({ ...prev, playing: true, position: data.position }));
      const audio = audioRef.current;
      if (!audio) return;
      audio.currentTime = data.position + (Date.now() - data.timestamp) / 1000;
      audio.play().catch(() => {});
    },
    onMusicPause: (data) => {
      setMusicState((prev) => ({ ...prev, playing: false, position: data.position }));
      if (audioRef.current) { audioRef.current.pause(); audioRef.current.currentTime = data.position; }
    },
    onMusicSeek: (data) => {
      setMusicState((prev) => ({ ...prev, position: data.position }));
      const audio = audioRef.current;
      if (!audio) return;
      // Only compensate for network lag while playing — a paused track should
      // land exactly where the admin scrubbed it.
      audio.currentTime = data.position + (audio.paused ? 0 : (Date.now() - data.timestamp) / 1000);
    },
    onMusicNext: (data) => {
      setMusicState((prev) => ({ ...prev, trackId: data.trackId, src: data.src, name: data.name, playing: true, position: 0 }));
      const audio = audioRef.current;
      if (!audio) return;
      audio.src = `/uploads/music/${data.src}`;
      audio.load();
      audio.addEventListener('canplay', () => audio.play().catch(() => {}), { once: true });
    },
    onMusicPrev: (data) => {
      setMusicState((prev) => ({ ...prev, trackId: data.trackId, src: data.src, name: data.name, playing: true, position: 0 }));
      const audio = audioRef.current;
      if (!audio) return;
      audio.src = `/uploads/music/${data.src}`;
      audio.load();
      audio.addEventListener('canplay', () => audio.play().catch(() => {}), { once: true });
    },
    onMusicShuffle: (data) => setMusicState((prev) => ({ ...prev, shuffle: data.enabled })),
    onMusicLoop: (data) => {
      setMusicState((prev) => ({ ...prev, loop: data.enabled }));
      if (audioRef.current) audioRef.current.loop = data.enabled;
    },
  });

  /** The GM's own pictures on the city's signs, and the way to one that is on the map. */
  const signArt = useSignArt(socket, token);
  const showSign = (place: ArtPlace): boolean => {
    if (activeBattleMapData) return false;
    const buildings = signedBuildings(locations), there = standBefore(place, placeSigns(buildings, roads, { density: signageDensity, banners: bigBanners }).signs, buildings, window.innerWidth / window.innerHeight);
    if (there) setCameraTarget({ ...there, size: 1 });
    return !!there;
  };

  // Re-fetch global settings whenever the game system changes so initiativeSystem stays current
  useEffect(() => {
    if (!socket) return;
    socket.on('gameSystemChanged', fetchGlobalSettings);
    return () => { socket.off('gameSystemChanged', fetchGlobalSettings); };
  }, [socket]);

  /**
   * Catalogues a GM uploaded, kept in step with the server.
   *
   * The server prices and sells from its own copy, so this is purely so the shelves and
   * the SELL tab can SHOW what it would sell - a shop that charges correctly for something
   * it never lists is not much of a shop.
   *
   * Asked for on connect and again whenever they change or the game system does, since the
   * server holds one system's uploads at a time.
   */
  // The shops' uploaded catalogues are kept by useSocket from the socket's first moment (8n1): an effect here keyed on
  // socketRef.current missed them, and a player found every custom system's shop empty.

  // ── Initiative Tracker ────────────────────────────────────────────────────────
  const sharedBuildingInit = globalSettings['initiative_follows_building'] === '1';

  const initiativeSceneKey = view === 'battle_map' && activeBattleMapData
    ? (sharedBuildingInit
        ? `building:${activeBattleMapData.locationId}`
        : `${activeBattleMapData.locationId}:${activeBattleMapData.currentFloorIndex}`)
    : 'city:0';

  const initiativeSystem = globalSettings['game_system'] || 'generic';
  const initiativeRollOptions = { explodingInitiative: globalSettings['cpr_exploding_initiative'] === '1' };
  const initiativeMode = initiativeSystem === 'cities_without_number'
    ? (globalSettings['cwn_individual_initiative'] === '1' ? 'individual' : 'side')
    : 'individual';
  // The guided new character (7c2): where this user stands, and what CHARACTER_SHEET opens for it.
  const newCharacter = useNewCharacter(socketRef, isLoggedIn && !IS_SPECTATOR ? userName : null, gameSystem);
  // The tokens a hit waits on that this person may apply: the map's blinking ! (8w2).
  const waitingTokens = useWaitingTokens(socket, isCustomSystem(gameSystem) && !IS_SPECTATOR);
  // A token's defense where it is its sheet's (2026-12-28), for the GM's DEFENSE in ID.EXE; null where it is typed on the token.
  const guardedNow = locations.find((l) => l.id === selectedLocation?.id);
  const tokenDefense = useTokenDefense(socket, isAdmin && isCustomSystem(gameSystem) ? selectedLocation?.id : null, token, `${gameSystem}|${guardedNow?.melee_ac}|${guardedNow?.ranged_ac}`);
  const setDefense = (id: number, body: object) => fetch(`/api/locations/${id}/defense`, { method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify(body) });
  const levelReady = useLevelReady(socketRef, isLoggedIn && !IS_SPECTATOR ? userName : null, gameSystem);
  const openNewCharacter = () => {
    socketRef.current?.emit('creationAction', { kind: 'open' });
    setIsNewCharacterOpen(true);
  };
  // The first time on a blank sheet it is the flow that opens; after that the sheet, as ever.
  // The tab SHEET.EXE opens on: ACTIONS when an attack opened it (2026-12-18), else its own first; forgotten once it closes.
  const [sheetOpensOn, setSheetOpensOn] = useState<string | undefined>(undefined);
  const openSheet = (open: boolean) => {
    if (!isSheetOpen) setSheetOpensOn(undefined);
    if (open && newCharacter === 'new') openNewCharacter();
    else setIsSheetOpen(open);
  };
  /** An attack they start opens their sheet on ACTIONS; one open turns there itself (hooks/useAttackShowsActions.ts). None while made. */
  const openSheetForAttack = () => {
    if (isSheetOpen || newCharacter === 'new') return;
    setSheetOpensOn('ACTIONS');
    setIsSheetOpen(true);
  };
  const initiative = useInitiative(socketRef, initiativeSceneKey, initiativeSystem);
  const initiativeNeedsRoll = !!initiative.state && (
    // SR6 new round — everyone must reroll
    !!initiative.state.newRound ||
    // Initiative just started — player hasn't rolled yet
    (!token && !initiative.state.combatants.some((c: any) => c.id === `player:${userName}`))
  );
  // The EACH TURN rolls waiting (8a9c): the GM's, for the tracker's NPC rows and its WAITING ON line.
  const turnAsks = useTurnAsks(socketRef, isAdmin);
  // THIS TURN's pips in the tracker (2026-12-17): asked of the scene the tracker shows.
  const turnPips = useTurnPips(socketRef, isInitiativeOpen ? initiativeSceneKey : null);
  // Held here, not in the window: the buttons that open it need to know whether this
  // table owns any vehicles at all.
  const mapLevel = {
    battleMapId: view === 'battle_map' && activeBattleMapData ? activeBattleMapData.locationId : null,
    floorIndex: view === 'battle_map' && activeBattleMapData ? (activeBattleMapData.currentFloorIndex ?? 0) : null,
  };
  const vehicleRoster = useVehicleRoster(socketRef, gameSystem, mapLevel);
  // The map the GM is looking at, so the seat pickers only offer tokens that are there.
  const enemyRoster = useEnemyVehicles(socketRef, gameSystem, isAdmin, mapLevel);

  const initiativeSceneLabel = view === 'battle_map' && activeBattleMapData
    ? (() => {
        const place = battlePlace(activeBattleMapData.locationId, locations, bridges);
        if (sharedBuildingInit) {
          return place ? place.label.toUpperCase() : `BUILDING ${activeBattleMapData.locationId}`;
        }
        const floor = activeBattleMapData.maps[activeBattleMapData.currentFloorIndex]?.designation ?? `LV ${activeBattleMapData.currentFloorIndex}`;
        return place ? `${place.label.toUpperCase()} — ${floor}` : `SCENE ${activeBattleMapData.locationId}`;
      })()
    : 'CITY MAP';

  // Auto-open initiative tracker for players when initiative becomes active in their scene
  useEffect(() => {
    if (initiative.state && !token) setIsInitiativeOpen(true);
  }, [!!initiative.state]); // eslint-disable-line react-hooks/exhaustive-deps

  // Radio Feed: admin keeps a flat copy of the library so Next/Prev/auto-advance
  // can pick the sibling track. Players never need this — the server tells them
  // what to play.
  const [musicLibrary, setMusicLibrary] = useState<MusicItem[]>([]);
  useEffect(() => {
    if (!isAdmin) return;
    const fetchLib = () => {
      fetch('/api/music/library')
        .then((r) => r.json())
        .then((d) => setMusicLibrary(Array.isArray(d) ? d : []))
        .catch(() => {});
    };
    fetchLib();
    const s = socketRef.current;
    s?.on('musicLibraryUpdated', fetchLib);
    return () => { s?.off('musicLibraryUpdated', fetchLib); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAdmin]);

  // Pick the next/previous playable track. Shuffle picks any other track;
  // otherwise walk the flat file list in order, wrapping at the ends.
  const advanceTrack = (dir: 1 | -1) => {
    if (!isAdmin) return;
    const files = musicLibrary.filter((i) => i.type === 'file' && i.path);
    if (files.length === 0) return;
    const idx = files.findIndex((f) => f.id === musicState.trackId);
    let next: MusicItem;
    if (musicState.shuffle && files.length > 1) {
      do {
        next = files[Math.floor(Math.random() * files.length)];
      } while (next.id === musicState.trackId);
    } else {
      next = files[(idx + dir + files.length) % files.length];
    }
    emit(dir === 1 ? 'musicNext' : 'musicPrev', { trackId: next.id, src: next.path, name: next.name });
  };
  const advanceTrackRef = useRef(advanceTrack);
  useEffect(() => { advanceTrackRef.current = advanceTrack; });

  // Auto-advance when a track finishes (loop mode never fires 'ended').
  // Non-admin calls are no-ops both here and server-side.
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const onEnded = () => advanceTrackRef.current(1);
    audio.addEventListener('ended', onEnded);
    return () => audio.removeEventListener('ended', onEnded);
  }, []);

  // Admin-side director mutations: update local state and push to spectators.
  const updateDirector = useCallback((partial: Partial<DirectorState>) => {
    setDirectorState(prev => {
      const next = { ...prev, ...partial };
      socketRef.current?.emit('directorUpdate', next);
      keepDirector(next);
      return next;
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Admin: back after a reload or a lost connection, the stream is where they are again, not on the battle map they left.
  useEffect(() => {
    if (timesKnown > 0 && !IS_SPECTATOR && token && isDirecting()) updateDirector({});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timesKnown]);

  // Admin: mirror the current selection to spectators (info card + highlight).
  useEffect(() => {
    const picked = { selectedLocationId: selectedLocation?.id ?? null, selectedBridgeId: selectedBridge?.id ?? null };
    const told = directorRef.current;
    if (IS_SPECTATOR || !token || (told.selectedLocationId === picked.selectedLocationId && told.selectedBridgeId === picked.selectedBridgeId)) return;
    updateDirector(picked);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedLocation?.id, selectedBridge?.id, token]);

  // Spectator: follow the admin's selection.
  useEffect(() => {
    if (!IS_SPECTATOR) return;
    const id = directorState.selectedLocationId;
    setSelectedLocation(id != null ? (locations.find((l: any) => l.id === id) ?? null) : null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [directorState.selectedLocationId, locations]);

  // Spectator: follow the admin into and out of battle maps.
  useEffect(() => {
    if (!IS_SPECTATOR) return;
    const bm = directorState.battleMap;
    if (bm) {
      fetch(battleMapsUrl(bm.locationId))
        .then(res => res.json())
        .then(maps => {
          if (Array.isArray(maps) && maps.length > 0) {
            setActiveBattleMapData({ locationId: bm.locationId, maps, currentFloorIndex: bm.floorIndex });
            setView('battle_map');
          }
        })
        .catch(() => {});
    } else {
      setActiveBattleMapData(null);
      setView('list');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [directorState.battleMap?.locationId]);

  // NPC sheets and silhouetted faces come with the map only for the GM, so the list is
  // fetched again on signing in (to get them) and out (to drop them).
  const mapListToken = useRef('');
  useEffect(() => {
    setMapAuthToken(token);
    if (token === mapListToken.current) return;
    mapListToken.current = token;
    // Before that the whole map is still to come (loadMap below), and drawing it here would hold the page up without its sign.
    if (isLoggedIn) fetchLocations();
  }, [token, isLoggedIn, setMapAuthToken, fetchLocations]);

  useEffect(() => {
    if (isLoggedIn) void loadMap();
  }, [isLoggedIn]);

  useEffect(() => {
    fetch('/api/fonts').then(r => r.json()).then(setRemoteFonts).catch(() => {});
  }, []);

  useEffect(() => {
    setTempBattleMapScale(null);
  }, [activeBattleMapData?.locationId, activeBattleMapData?.currentFloorIndex]);

  const toggleNotifications = () => {
    const nextState = !notificationsEnabled;
    setNotificationsEnabled(nextState);
    emit('updateNotifications', { userName, enabled: nextState });
  };

  /** At eye level on the city map, from where their own token stands, which goes along: over once anything else takes the camera. */
  const [onFoot, setOnFoot] = useState<{ x: number; z: number } | null>(null);
  const tokenLook = useMemo(() => ({ photo: photoTokens(globalSettings), moving: tokenAnimation === 'on', background: THEMES[currentTheme].background }), [globalSettings, tokenAnimation, currentTheme]);
  /** Theirs on whichever map it is. */
  const ownToken = locations.find((l) => l.shape === 'rhombus' && l.owner === userName);
  const myToken = IS_SPECTATOR || view === 'battle_map' ? undefined : locations.find((l) => l.shape === 'rhombus' && l.owner === userName && l.battle_map_id == null);
  const walking = !!onFoot && !!myToken && !builder && !cameraTarget;
  /** Its new place written down first, or it is drawn again where they set out. */
  const endWalk = useCallback(() => { settleTokens(); setOnFoot(null); }, [settleTokens]);
  useEffect(() => (walking ? endWalk : undefined), [walking, endWalk]);

  // High-performance render list split
  const mapRoom = useMemo(() => roomOf(locations, overpasses.map((o) => ({ points: parseOverpassPoints(o.points), height: o.height }))), [locations, overpasses]);
  const renderLists = useMemo(() => {
    const roots = groupedLocations['root'] || [];
    const simple: any[] = [];
    const interactive: any[] = [];

    roots.forEach((loc: any) => {
      if (loc.shape === 'rhombus' || loc.shape === 'enemy_rhombus' || loc.shape === 'friendly_rhombus') return;
      // exportSuppressHidden: hidden structures are baked into shared InstancedMesh
      // draw calls, so a map export cannot switch them off by scene traversal — it
      // flips this flag and waits for a re-render instead.
      if (loc.is_hidden && (!isAdmin || exportSuppressHidden)) return;

      const children = groupedLocations[loc.id] || [];
      const isSelected = !isBatchSelecting && view !== 'district' && view !== 'join' && selectedLocation?.id === loc.id;
      const isBatchSelected = selectedIds.includes(loc.id) || districtSelection.includes(loc.id) || joinSelection.includes(loc.id) || hoveredStructureId === loc.id;
      const isOverlapped = overlapIds.includes(loc.id) || children.some((c: any) => overlapIds.includes(c.id));
      const isBattleActive = isFightingAt(activeUsers, loc.id);

      if (!isSelected && !isBatchSelected && !isOverlapped && !isBattleActive && !loc.is_hidden) {
        const pushSimple = (p: any) => {
          simple.push({
            id: p.id, shape: p.shape, polyCount: p.polyCount,
            x: p.x, y: p.y, z: p.z,
            width: p.width, height: p.height, depth: p.depth,
            color: p.color, rotation: p.rotation, rotation_x: p.rotation_x, rotation_z: p.rotation_z,
            district_color: p.district_color, isFavorite: p.isFavorite, isDanger: p.isDanger,
            name: p.name, description: p.description, npcs: p.npcs,
            rootLoc: loc,
          });
        };
        pushSimple(loc);
        children.forEach((c: any) => pushSimple(c));
      } else {
        interactive.push({ loc, children, isSelected, isBatchSelected, isOverlapped });
      }
    });
    return { simple, interactive };
  }, [groupedLocations, isBatchSelecting, view, selectedLocation, selectedIds, districtSelection, joinSelection, overlapIds, activeUsers, isAdmin, exportSuppressHidden, hoveredStructureId]);

  // ─── Map Export ─────────────────────────────────────────────────────────────
  // Hidden structures live inside shared InstancedMesh draw calls, so they cannot be
  // switched off by walking the scene graph. Suppressing them means a React re-render,
  // and the capture has to wait for R3F to commit that frame before it renders.
  const nextFrame = () =>
    new Promise<void>((resolve) => {
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
    });

  const handleExportPng = useCallback(async (opts: MapExportOptions) => {
    if (!mapExportApi) return;
    if (!opts.includeHidden) {
      setExportSuppressHidden(true);
      await nextFrame();
    }
    try {
      mapExportApi.exportPng(opts);
    } finally {
      setExportSuppressHidden(false);
    }
  }, [mapExportApi]);

  const handleStartRecording = useCallback(async (opts: MapExportOptions) => {
    if (!mapExportApi) return;
    if (!opts.includeHidden) {
      setExportSuppressHidden(true);
      await nextFrame();
    }
    await mapExportApi.startRecording(opts);
  }, [mapExportApi]);

  // Recording restores on stop rather than inline, so hidden structures stay
  // suppressed for the whole capture.
  const wasRecordingRef = useRef(false);
  useEffect(() => {
    const recording = mapExportApi?.isRecording ?? false;
    if (wasRecordingRef.current && !recording) setExportSuppressHidden(false);
    wasRecordingRef.current = recording;
  }, [mapExportApi?.isRecording]);

  const startupPlayed = useRef(false);

  useEffect(() => {
    localStorage.setItem('masterVolume', String(masterVolume));
    (window as any).masterVolume = masterVolume;
  }, [masterVolume]);

  useEffect(() => {
    localStorage.setItem('audioEnabled', JSON.stringify(audioEnabled));
  }, [audioEnabled]);

  const [isGeneratingMap, setIsGeneratingMap] = useState(false);

  const [transformMode, setTransformMode] = useState<'translate' | 'scale'>('translate');
  const [isDragging, setIsDragging] = useState(false);
  useEffect(() => {
    const handleGlobalPointerUp = () => { setIsDragging(false); };
    window.addEventListener('pointerup', handleGlobalPointerUp);
    return () => window.removeEventListener('pointerup', handleGlobalPointerUp);
  }, []);

  const [editData, setEditData] = useState({ name: '', description: '', npcs: '', x: 0, y: 0, z: 0, width: 8, height: 16, depth: 8, baseWidth: 8, baseHeight: 16, baseDepth: 8, shape: 'box', color: '#00ff00', isFavorite: false, isDanger: false, owner: '', polyCount: 5 });
  const [editorGenParts, setEditorGenParts] = useState<any[]>([]);
  const [editorGenType, setEditorGenType] = useState<string>('');
  const [editorStyleIndex, setEditorStyleIndex] = useState(0);
  const [isCopyingSize, setIsCopyingSize] = useState(false);
  const [isPlantingTrees, setIsPlantingTrees] = useState(false);
  // Only while a click on the map picks something, not while it draws, measures, plants, copies a size or puts a token there.
  const bridgesClickable = (view === 'list' || (view === 'city_gen' && lookingAround)) && !measureMode && !isBatchSelecting && !isCopyingSize && !isPlantingTrees && !rhombusState.active;
  const handleBridgeClick = useCallback((id: number) => {
    const bridge = bridges.find(b => b.id === id);
    setSelectedBridge(bridge && bridge.id !== selectedBridge?.id ? bridge : null);
  }, [bridges, selectedBridge, setSelectedBridge]);
  const [isDeployingEnemy, setIsDeployingEnemy] = useState(false);
  const [isDeployingFriendly, setIsDeployingFriendly] = useState(false);
  const [treeBatchSize, setTreeBatchSize] = useState(5);
  const [blockBuildings, setBlockBuildings] = useState<any[]>([]);

  const handleSignPlaceClick = (e: any) => {
    if (!isPlacingSign || !isAdmin) return;
    e.stopPropagation();
    placeSignAt(e.point);
  };


  const handleTreePlantClick = async (e: any) => {
      if (!isPlantingTrees || !isAdmin) return;
      e.stopPropagation();
      
      const cx = e.point.x;
      const cz = e.point.z;
      
      const root = {
          name: 'PARK',
          x: cx, y: 0, z: cz,
          width: 1.0, depth: 1.0, height: 0.1,
          color: '#1a5925', shape: 'none', polyCount: 5
      };
      
      const res = await fetch('/api/locations', { 
          method: 'POST', 
          headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` }, 
          body: JSON.stringify(root) 
      });
      
      if (res.ok) {
          const result = await res.json();
          const rootId = result.data[0].id;
          
          const trees: any[] = [];
          const placedPoints: {x: number, z: number}[] = [];
          const minSpread = 2.5;
          const maxSpread = Math.max(3, treeBatchSize * 1.5);
          
          for (let i = 0; i < treeBatchSize; i++) {
              let px = cx;
              let pz = cz;
              
              if (treeBatchSize > 1) {
                  let attempts = 0;
                  while (attempts < 50) {
                      const r = Math.sqrt(Math.random()) * maxSpread;
                      const theta = Math.random() * Math.PI * 2;
                      px = cx + r * Math.cos(theta);
                      pz = cz + r * Math.sin(theta);
                      
                      const isFarEnough = placedPoints.every(p => Math.sqrt((p.x - px)**2 + (p.z - pz)**2) > minSpread);
                      if (isFarEnough) break;
                      attempts++;
                  }
              }
              
              placedPoints.push({x: px, z: pz});
              
              const trunkHFixed = 1.5;
              const canopyWFixed = 1.2;
              
              trees.push({
                  name: 'HOLOTREE_TRUNK', x: px, y: 0.1, z: pz, 
                  width: 0.15, depth: 0.15, height: trunkHFixed, 
                  color: '#00ff66', shape: 'cylinder', parent_id: Number(rootId), polyCount: 5
              });
              
              trees.push({
                  name: 'HOLOTREE_CANOPY', x: px, y: 0.1 + trunkHFixed, z: pz, 
                  width: canopyWFixed, depth: canopyWFixed, height: canopyWFixed, 
                  color: '#00ff66', shape: 'sphere', parent_id: Number(rootId), polyCount: 5
              });
          }
          
          await fetch('/api/locations', { 
              method: 'POST', 
              headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` }, 
              body: JSON.stringify(trees) 
          });
      }
  };
  const [targetObject, setTargetObject] = useState<any>(null);
  const handleSetSnapToGrid = useCallback((enabled: boolean) => {
    if (enabled && targetObject) {
      targetObject.position.set(
        Math.round(targetObject.position.x),
        Math.round(targetObject.position.y),
        Math.round(targetObject.position.z),
      );
    }
    setSnapToGrid(enabled);
  }, [targetObject]);
  const handleToggleHidden = useCallback(async (rootId: number) => {
    const nextHidden = !locations.find((l: any) => l.id === rootId)?.is_hidden;
    // Update both selectedLocation and the locations array atomically so
    // renderLists and the button label flip in the same render with no flash.
    setSelectedLocation((prev: any) => prev ? { ...prev, is_hidden: nextHidden } : prev);
    setLocations((prev: any[]) => prev.map((l: any) =>
      l.id === rootId ? { ...l, is_hidden: nextHidden } : l
    ));
    await fetch(`/api/locations/${rootId}/toggle-hidden`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${token}` },
    });
    // Socket emitUpdate will re-sync all clients; no manual refresh needed.
  }, [locations, token]);

  const genGroupRef = useRef<any>(null);
  const editMeshRef = useRef<any>(null);
  useEffect(() => {
    const savedName = localStorage.getItem('userName');
    if (savedName) { setUserName(savedName); setTempUserName(savedName); }
    fetch('/api/player/secure-mode').then(r => r.json()).then(d => setSecureModeEnabled(d.enabled)).catch(() => {});
  }, []);

  useEffect(() => {
    if (!userName || !isLoggedIn) return;
    const interval = setInterval(() => { fetch('/api/control').then(res => res.json()).then(data => setCurrentController(data.controller)).catch(err => console.error(err)); }, 2000);
    return () => clearInterval(interval);
  }, [userName, isLoggedIn]);

  useEffect(() => { if (view !== 'generator') setTargetObject(null); if (view !== 'editor') { setEditorGenParts([]); setEditorGenType(''); setIsCopyingSize(false); } }, [view]);

  const handleWaterDrawn = async (points: THREE.Vector3[]) => {
      try {
          const res = await fetch('/api/water', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
              body: JSON.stringify({ points: waterSmooth ? smoothWater(points) : points })
          });
          if (res.ok) {
              fetchWaterBodies();
          } else {
              console.error("Failed to save water body");
          }
      } catch (err) {
          console.error("Error saving water body:", err);
      }
  };

  const batchDelete = async () => {
    if (selectedIds.length === 0) return;
    const res = await fetch('/api/locations/batch-delete', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` }, body: JSON.stringify({ ids: selectedIds }) });
    if (res.ok) { 
        fetchLocations(); 
        setSelectedIds([]); 
        setIsBatchSelecting(false); 
        // Force-deactivate Rhombus deployment state to prevent moving Admin character on next click
        setRhombusState((p: any) => ({ ...p, active: false }));
    }
  };

  useEffect(() => { if (isEditModalOpen && activeEditLocation) setEditData({ ...activeEditLocation, description: activeEditLocation.description ?? '', npcs: activeEditLocation.npcs ?? '', owner: activeEditLocation.owner ?? '', baseWidth: activeEditLocation.width, baseHeight: activeEditLocation.height, baseDepth: activeEditLocation.depth, polyCount: activeEditLocation.polyCount || 5, isFavorite: !!activeEditLocation.isFavorite, isDanger: !!activeEditLocation.isDanger }); }, [isEditModalOpen, activeEditLocation]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(loginForm) });
    const data = await res.json();
    if (data.token) {
      setToken(data.token); setIsAdmin(true); setShowAdminPanel(true);
      fetch('/api/player/admin/players/pending', { headers: { Authorization: `Bearer ${data.token}` } })
        .then(r => r.json()).then(rows => setPendingRegistrations(rows)).catch(() => {});
    } else { setNotification("LOGIN_FAILED"); }
  };

  const startBootSequence = (name = tempUserName, token?: string) => {
    if (!name.trim()) return;
    localStorage.setItem('userName', name);
    setUserName(name);
    setIsLoggedIn(true);
    if (socketRef.current) socketRef.current.emit('identify', token ? { userName: name, playerToken: token } : name);
  };

  /**
   * The startup sound, as the login window fades in after the boot.
   *
   * Browsers refuse sound until the page has been clicked or typed in, and the boot needs
   * neither. So it is tried straight away, and if refused it plays on the first click or key
   * instead - usually the first letter of the operator's name.
   */
  const playStartup = () => {
    if (!audioEnabledRef.current) return;
    const s = new Audio('/StartUp.mp3');
    s.volume = 0.20 * ((window as any).masterVolume ?? 0.5);
    s.play().catch(() => {
      const retry = () => {
        window.removeEventListener('pointerdown', retry);
        window.removeEventListener('keydown', retry);
        s.play().catch(() => {});
      };
      window.addEventListener('pointerdown', retry);
      window.addEventListener('keydown', retry);
    });
  };
  const playStartupRef = useRef(playStartup);
  playStartupRef.current = playStartup;

  const handleApprovePlayer = async (username: string) => {
    await fetch(`/api/player/admin/players/${username}/approve`, { method: 'POST', headers: { Authorization: `Bearer ${token}` } });
  };

  const handleDenyPlayer = async (username: string) => {
    await fetch(`/api/player/admin/players/${username}/deny`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } });
  };

  const handleSendMessage = (text: string, senderOverride?: string) => {
    if (socketRef.current) {
        socketRef.current.emit('sendMessage', { sender: senderOverride || userName, text });
    }
  };

  const handleGrantAccess = (targetUser: string) => {
    if (socketRef.current && token) {
      socketRef.current.emit('grantElevatedAccess', { adminToken: token, targetUser });
    }
  };

  const handleRevokeAccess = (targetUser: string) => {
    if (socketRef.current && token) {
      socketRef.current.emit('revokeElevatedAccess', { adminToken: token, targetUser });
    }
  };

  const handleApproveReset = async (requestId: string) => {
    await fetch(`/api/player/admin/reset-request/${requestId}/approve`, { method: 'POST', headers: { Authorization: `Bearer ${token}` } });
    setPendingResets(prev => prev.filter(r => r.requestId !== requestId));
  };

  const handleDenyReset = async (requestId: string) => {
    await fetch(`/api/player/admin/reset-request/${requestId}/deny`, { method: 'POST', headers: { Authorization: `Bearer ${token}` } });
    setPendingResets(prev => prev.filter(r => r.requestId !== requestId));
  };

  /** A player's own token's window, open on HEALTH, from their sheet's linked health. */
  const openHealth = () => {
    const found = ownHealthTarget(locations, userName);
    if (found) openHealthAt(found);
  };
  /** The map's ! (8w2): that token's window, open on HEALTH at its waiting hits. */
  const openHealthAt = (loc: Location) => {
    if (selectedLocation?.id !== loc.id) setSelectedLocation(loc);
    setTokenFolderRequest((r) => ({ folder: 'health', seq: (r?.seq ?? 0) + 1 }));
  };
  /** The GM's view of a sheet: its linked HP opens that character's health window (2026-10-31). */
  const openHealthOf = (who: { username?: string | null; locationId?: number | null }) => {
    const found = linkedHealthTarget(locations, who);
    if ('notice' in found) { setNotification(found.notice); return; }
    if (selectedLocation?.id !== found.token.id) setSelectedLocation(found.token);
    setTokenFolderRequest((r) => ({ folder: 'health', seq: (r?.seq ?? 0) + 1 }));
  };
  /**
   * What a sheet's links open, from SHEET.EXE or the standalone tab (8s1d): the bank for the balance, VEHICLES, and for
   * the rest this sheet's own character's health, for the GM too, never "select a token first" (2026-10-31).
   */
  const openSheetWindow = (what: MainWindowAsk) => {
    if (what === 'bank') setIsBankOpen(true);
    else if (what === 'vehicles') setIsVehiclesOpen(true);
    else if (token) openHealthOf({ username: userName });
    else openHealth();
  };
  // The standalone sheet tab asks this window to open BANK, HEALTH or VEHICLES (8s1d), as SHEET.EXE's own links do: the
  // same action, as an effect event so the listener reads the current state without restarting on every render.
  const onSheetTabAsk = useEffectEvent((what: MainWindowAsk) => openSheetWindow(what));
  useEffect(() => (userName ? answerMainWindowAsks(userName, (what) => onSheetTabAsk(what)) : undefined), [userName]);

  /**
   * Every window App opens, closed: on TERMINATE_SESSION, and when the GM's panel signs out. One list, so a
   * new window is closed by adding it here once (GIVE.EXE and a dozen others had been left open).
   */
  const closeAllWindows = () => {
    putBack();
    setIsChatOpen(false);
    setIsDiceTrayOpen(false);
    setTrayOpener(null);
    setIsCustomDieBuilderOpen(false);
    setShowAdminPanel(false);
    setShowPendingPanel(false);
    setBattleMapsOf(null);
    setShowDirectorPanel(false);
    setIsBankOpen(false);
    setIsAdminPayOpen(false);
    setIsAdminXpOpen(false);
    setAdminBankPlayer(null);
    setIsGiveOpen(false);
    setGiveFor([]);
    setIsCatalogueOpen(false);
    setIsSignArtOpen(false);
    setIsSheetOpen(false);
    setOpenNpcSheet(null);
    setOpenPutAway(null);
    setIsMyCharactersOpen(false);
    setViewedCharacter(null);
    setOpenPlayerSheetUser(null);
    setIsNewCharacterOpen(false);
    setIsLevelUpOpen(false);
    setIsVehiclesOpen(false);
    setIsEnemyVehiclesOpen(false);
    setIsRadioFeedOpen(false);
    setIsRadioPlayerOpen(false);
    setIsInitiativeOpen(false);
    setIsNpcLibraryOpen(false);
    setShopLocation(null);
    setBuilder(null);
  };

  const handleLogout = () => {
    // 1. Immediately close all UI elements for a clean fade-out
    closeAllWindows();
    setActiveSidebarMenu('none');
    setSelectedLocation(null);
    setTargetObject(null);
    setIsEditModalOpen(false);
    setIsBatchSelecting(false);
    setSelectedIds([]);
    setDistrictSelection([]);
    setJoinSelection([]);
    setRoadSelectionBounds(null);
    setRoadTrail([]);
    setCameraTarget(null);

    // Reset Rhombus state but keep color for next login preference
    setRhombusState((p: any) => ({ ...p, active: false }));

    if (socketRef.current && userName) {
        socketRef.current.emit('requestRhombusPurge', { owner: userName });
    }

    setNotification("TERMINATING_SESSION...");

    // 2. Wait for animation to finish before unmounting map
    setTimeout(() => {
        if (socketRef.current) socketRef.current.disconnect();
        setToken('');
        // The player's too (2026-12-12): it was kept, and a theme picked on the login screen after went to their account.
        setPlayerToken(null);
        setIsAdmin(false);
        setIsLoggedIn(false);
        setNotification(null);
        setSelectedSignId(null);
        setSignMesh(null);
        setSignTransformActive(false);
        setIsBankOpen(false);
    }, 2500);
  };

  const cleanupEditModal = () => {
      setIsEditModalOpen(false);
      if (socketRef.current) socketRef.current.emit('editingFinished', { userId: userName });
      if (wasGrantedForEditRef.current) {
          if (socketRef.current) socketRef.current.emit('surrenderAccess', { token });
          setToken('');
          setIsAdmin(false);
          wasGrantedForEditRef.current = false;
      }
  };

  // Another map: its numbers are the old one's again, so a window left open would write to a different building.
  useEffect(() => {
    if (mapsLeft === 0) return;
    if (view === 'battle_map') void exitBattleMap();
    else setView('list');
    if (isEditModalOpen) cleanupEditModal();
    setSelectedLocation(null);
    setShopLocation(null);
    setBattleMapsOf(null);
    setAttackPending(null);
    setTargetObject(null);
    setEditId(null);
    setEditingDistrict(null);
    setAssigningDistrict(null);
    setIsBatchSelecting(false);
    setSelectedIds([]);
    setDistrictSelection([]);
    setJoinSelection([]);
    setRoadSelectionBounds(null);
    setGenBoundaryTrail([]);
    setLookingAround(false);
    setRoadTrail([]);
    setWaterTrail([]);
    setSelectedSignId(null);
    setIsPlacingSign(false);
    setIsPlantingTrees(false);
    setIsDragging(false);
    setCameraTarget(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapsLeft]);

  return (
    // The theme for everything drawn from code rather than CSS: the map, and windows such as
    // DICE_TRAY.EXE and the building window's render, which once sat outside it and drew Classic.
    <ThemeContext.Provider value={THEMES[currentTheme]}>
    <TextSizeContext.Provider value={windowZoom}>
    <div className={`crt-container theme-${currentTheme}${fontOn.className}`} style={{ ...fontOn.style, '--text-size': windowZoom } as React.CSSProperties}>
      <div className="scanlines"></div>
      {token && isAdmin && <WhatsNewWindow token={token} />}
      {updateInfo && (
        <UpdateModal
          current={updateInfo.current}
          latest={updateInfo.latest}
          message={updateInfo.message}
          token={token}
          isDocker={updateInfo.isDocker}
          onDismiss={() => {
            sessionStorage.setItem('citynet_remind_later', 'true');
            setUpdateInfo(null);
          }}
          onSkip={() => {
            localStorage.setItem('citynet_skipped_version', updateInfo.latest);
            setUpdateInfo(null);
          }}
        />
      )}
      {!isLoggedIn && !IS_SPECTATOR && !bootDone && <BootScreen onDone={endBoot} onLine={bootLine} onTouch={bootTouch} />}
      {!isLoggedIn && !IS_SPECTATOR && bootDone && (
        <div className={loginFadeIn ? 'login-layer login-fade-in' : 'login-layer'}>
        <SecureLogin
          secureModeEnabled={secureModeEnabled}
          audioEnabled={audioEnabled}
          onToggleAudio={() => setAudioEnabled(a => !a)}
          onSimpleLogin={(name) => startBootSequence(name)}
          onSecureLogin={(name, pToken) => { 
            setPlayerToken(pToken); 
            try {
              const payload = JSON.parse(atob(pToken.split('.')[1]));
              if (payload.theme && THEMES[payload.theme as ThemeName]) {
                setCurrentTheme(payload.theme as ThemeName);
              }
            } catch (e) { }
            startBootSequence(name, pToken); 
          }}
          onAdminLogin={(name, adminToken) => { setToken(adminToken); setIsAdmin(true); setShowAdminPanel(true); startBootSequence(name); }}
          onPendingsFetched={setPendingRegistrations}
          StatusLogDisplay={StatusLogDisplay}
          onThemeChange={(t) => { pickedOnLogin.current = t; setCurrentTheme(t); }}
          currentTheme={currentTheme}
        />
        </div>
      )}
      {isLoggedIn && (
        <>
          {!IS_SPECTATOR && <div className="ui-overlay">
      {battleMapsOf !== null && (
        <BattleMapManager place={battleMapsOf} token={token} onClose={() => setBattleMapsOf(null)} onMapsChanged={fetchCurrentLocBattleMaps} />
      )}
      {/* The floor's name and EXIT, at the windows' height: gone while the builder takes over the screen. */}
      {view === 'battle_map' && activeBattleMapData && !builder && (
        <div style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, pointerEvents: 'none', zIndex: 2000 }}>
          <div style={{ position: 'absolute', top: '20px', left: '50%', transform: 'translateX(-50%)', textAlign: 'center', pointerEvents: 'auto' }}>
            <h2 style={{ margin: 0, textShadow: 'var(--glow)', fontSize: '2em' }}>{activeBattleMapData.maps[activeBattleMapData.currentFloorIndex]?.designation?.toUpperCase() || 'UNKNOWN FLOOR'}</h2>
            <button onClick={exitBattleMap} style={{ padding: '10px 30px', marginTop: '10px', backgroundColor: 'var(--danger)', color: 'white', border: '1px solid var(--danger)', cursor: 'pointer', fontWeight: 'bold' }}>EXIT</button>
          </div>
          {isAdmin && isPrimaryAdmin && (
            <div style={{ position: 'absolute', right: '20px', top: '50%', transform: 'translateY(-50%)', display: 'flex', flexDirection: 'column', gap: '10px', pointerEvents: 'auto' }}>
              {(() => {
                const floorOrder = (designation: string) => {
                  if (designation === 'Penthouse') return 10000;
                  if (designation.startsWith('Level ')) return parseInt(designation.split(' ')[1]) || 0;
                  if (designation === 'Lobby') return -1;
                  if (designation.startsWith('Basement ')) return -(parseInt(designation.split(' ')[1]) || 1) - 1;
                  return 0;
                };
                const sorted = [...activeBattleMapData.maps]
                  .map((m: any, idx: number) => ({ m, idx }))
                  .sort((a: any, b: any) => floorOrder(b.m.designation) - floorOrder(a.m.designation));
                return sorted.map(({ m, idx }: any) => {
                  let lbl = m.designation;
                  if (lbl === 'Lobby') lbl = 'LBY';
                  else if (lbl === 'Penthouse') lbl = 'PH';
                  else if (lbl.startsWith('Level ')) lbl = 'L' + lbl.split(' ')[1];
                  else if (lbl.startsWith('Basement ')) lbl = 'B' + lbl.split(' ')[1];
                  return (
                    <button key={m.id}
                      style={{ padding: '15px', backgroundColor: activeBattleMapData.currentFloorIndex === idx ? 'var(--green)' : '#222', color: activeBattleMapData.currentFloorIndex === idx ? '#000' : 'var(--green)', border: '1px solid var(--green)', cursor: 'pointer', fontWeight: 'bold' }}
                      onClick={() => {
                        setActiveBattleMapData((p: any) => ({ ...p, currentFloorIndex: idx }));
                        if (socketRef.current) socketRef.current.emit('admin_force_floor_change', { locationId: activeBattleMapData.locationId, floorIndex: idx });
                        // And for a stream that opens later, which starts from the director's state.
                        if (token) updateDirector({ battleMap: { locationId: activeBattleMapData.locationId, floorIndex: idx } });
                      }}>
                      {lbl}
                    </button>
                  );
                });
              })()}
            </div>
          )}
        </div>
      )}
            {notification && <div className="modal-overlay" onClick={() => setNotification(null)} style={{cursor: 'pointer', zIndex: 10000}}><div className="panel" style={{color: 'var(--danger)', borderColor: 'var(--danger)'}}><h2 style={{fontSize: '2rem'}}>{notification}</h2></div></div>}
            {isEditModalOpen && activeEditLocation && (
              <div className="modal-overlay" style={EDIT_FORM}><div className="panel"><h2>EDIT_DATA_POINT</h2><form onSubmit={async (e) => { e.preventDefault(); const res = await fetch(`/api/locations/${activeEditLocation.id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` }, body: JSON.stringify(editData) }); if (res.ok) { setNotification("DATA_POINT_UPDATED"); cleanupEditModal(); } }} style={{display: 'flex', flexDirection: 'column', gap: '10px'}}><label>NAME</label><input placeholder="Name" value={editData.name} onChange={e => setEditData({...editData, name: e.target.value})} style={{width: '100%'}} /><div style={{display: 'flex', gap: '10px', width: '100%'}}><div style={{flex: 1}}><label>DESCRIPTION</label><textarea placeholder="Description" value={editData.description} onChange={e => setEditData({...editData, description: e.target.value})} style={{width: '100%', height: '100px'}} /></div><div style={{flex: 1}}><label>RESIDENTS</label><textarea placeholder="NPCs" value={editData.npcs} onChange={e => setEditData({...editData, npcs: e.target.value})} style={{width: '100%', height: '100px'}} /></div></div><div style={{display: 'flex', gap: '10px', marginTop: '10px'}}><button type="button" className={`utility-btn star-btn ${editData.isFavorite ? 'active' : ''}`} onClick={() => setEditData({...editData, isFavorite: !editData.isFavorite, isDanger: false})}><svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><polygon points="12,2 15.09,8.26 22,9.27 17,14.14 18.18,21.02 12,17.77 5.82,21.02 7,14.14 2,9.27 8.91,8.26"/></svg></button><button type="button" className={`utility-btn priority-danger-btn ${editData.isDanger ? 'active' : ''}`} onClick={() => setEditData({...editData, isDanger: !editData.isDanger, isFavorite: false})}>!</button></div>{isAdmin && isPrimaryAdmin && editData.shape !== 'enemy_rhombus' && <BattleMapsButton onClick={() => setBattleMapsOf(activeEditLocation.id)}>BATTLE MAPS</BattleMapsButton>}<button type="submit" className="upload-btn">SAVE</button><button type="button" className="utility-btn" onClick={() => { cleanupEditModal(); }}>CLOSE</button></form></div></div>
            )}
            {isEditModalOpen && activeEditBridge && (
              <div className="modal-overlay" style={EDIT_FORM}><div className="panel" style={{ width: 'min(420px, 92vw)', boxSizing: 'border-box' }}>
                <BridgeEditor key={activeEditBridge.id} bridge={activeEditBridge} token={token} photoAndNotes={false}
                  onClose={cleanupEditModal} onSaved={() => { setNotification('DATA_POINT_UPDATED'); cleanupEditModal(); }} />
              </div></div>
            )}
            <Sidebar
              decks={decks}
              activeMenu={activeSidebarMenu}
              setActiveMenu={setActiveSidebarMenu}
              locations={locations}
              isBankOpen={bankShowing}
              setIsBankOpen={setIsBankOpen}
              isSheetOpen={sheetShowing}
              setIsSheetOpen={openSheet}
              newCharacterWaiting={newCharacter === 'new' || (levelReady && !sheetShowing)}
              isMyCharactersOpen={myCharactersShowing}
              setIsMyCharactersOpen={setIsMyCharactersOpen}
              isVehiclesOpen={vehiclesShowing}
              isEnemyVehiclesOpen={enemyVehiclesShowing}
              setIsEnemyVehiclesOpen={setIsEnemyVehiclesOpen}
              setIsVehiclesOpen={setIsVehiclesOpen}
              gameSystem={gameSystem}
              mapBusy={mapLoad !== null}
              onMapLoading={(name) => expectMap('gm', name)}
              onMapPlaced={mapPlaced}
              onMapRefused={mapRefused}
              onSelect={selectPlace}
              onZoom={setCameraTarget}
              onWalk={myToken && (() => { const { x, z } = drawnAt(myToken.id) ?? myToken; setCameraTarget(null); setOnFoot({ x, z }); })}
              onFoot={walking}
              selectedLocation={selectedLocation}
              bridges={bridges}
              selectedBridge={selectedBridge}
              onSelectBridge={setSelectedBridge}
              userName={userName}
              token={token}
              writeToken={token || playerToken}
              onLogout={handleLogout}
              audioEnabled={audioEnabled}
              setAudioEnabled={setAudioEnabled}
              masterVolume={masterVolume}
              setMasterVolume={setMasterVolume}
              musicVolume={musicVolume}
              setMusicVolume={(v) => { setMusicVolume(v); localStorage.setItem('musicVolume', String(v)); }}
              rhombusState={rhombusState}
              setRhombusState={setRhombusState}
              refreshLocations={fetchLocations}
              socketRef={socketRef}
              isChatOpen={chatShowing}
              setIsChatOpen={setIsChatOpen}
              hasUnreadChat={hasUnreadChat}
              hasUnseenRoll={rollFlash.flashing}
              syncRhombusToDB={syncRhombusToDB}
              view={view}
              activeBattleMapData={activeBattleMapData}
              activeUsers={activeUsers}
              setIsDiceTrayOpen={setIsDiceTrayOpen}
              customDice={customDice}
              onOpenCustomDieBuilder={openCustomDieBuilder}
              onDeleteCustomDie={deleteDie}
              setNotification={setNotification}
              measureMode={measureMode}
              setMeasureMode={setMeasureMode}
              attackPending={attackPending}
              onCancelAttack={() => setAttackPending(null)}
              isRadioOpen={isAdmin ? radioFeedShowing : radioPlayerShowing}
              onToggleRadio={() => {
                if (isAdmin) {
                  setIsRadioFeedOpen(!radioFeedShowing);
                  if (!isRadioPlayerOpen) setIsRadioPlayerOpen(true);
                } else {
                  setIsRadioPlayerOpen(!radioPlayerShowing);
                }
              }}
              musicPlaying={musicState.playing}
              currencyIcon={globalSettings?.currency_icon}
              currentTheme={currentTheme}
              onThemeChange={setCurrentTheme}
              font={font}
              onFontChange={setFont}
              textSize={textSize}
              onTextSizeChange={setTextSize}
              tokenAnimation={tokenAnimation}
              onTokenAnimationChange={setTokenAnimation}
              tokenRing={tokenLook.photo && (token || playerToken) ? <TokenRing authToken={token || playerToken || ''} background={tokenLook.background} moving={tokenLook.moving}
                who={{ portrait_url: ownToken?.portrait_url, portrait_crop: ownToken?.portrait_crop, name: ownToken?.name || userName, color: rhombusState.color }} /> : undefined}
              renderDistance={renderDistance}
              onRenderDistanceChange={setRenderDistance}
              isInitiativeOpen={initiativeShowing}
              onToggleInitiative={() => setIsInitiativeOpen(!initiativeShowing)}
              initiativeActive={!!initiative.state}
              initiativeNeedsRoll={initiativeNeedsRoll}
              activeCombats={initiative.activeCombats}
              attackFight={fightTokens(initiative.state?.combatants)}
              onListCombats={initiative.listCombats}
              onEndCombat={initiative.endCombat}
              onJumpToScene={(sceneKey: string) => {
                if (sceneKey === 'city:0') {
                  setActiveBattleMapData(null);
                  setView('list');
                } else {
                  const isBuilding = sceneKey.startsWith('building:');
                  const locId = isBuilding
                    ? Number(sceneKey.split(':')[1])
                    : Number(sceneKey.split(':')[0]);
                  const floorIndex = isBuilding ? 0 : Number(sceneKey.split(':')[1]);
                  fetch(battleMapsUrl(locId))
                    .then((r) => r.json())
                    .then((maps) => {
                      // Said, not a silent click (8i2): a fight whose building lost its battle maps has nowhere to go.
                      if (!Array.isArray(maps) || maps.length === 0) { setNotification('NO_BATTLE_MAP_FOR_THAT_SCENE'); return; }
                      setActiveBattleMapData({ locationId: locId, maps, currentFloorIndex: floorIndex });
                      setView('battle_map');
                      setSelectedLocation(null);
                      if (socketRef.current) socketRef.current.emit('battle_map_enter', { locationId: locId, floorIndex });
                      if (token) updateDirector({ battleMap: { locationId: locId, floorIndex } });
                    })
                    .catch(() => setNotification('COULD_NOT_OPEN_THAT_SCENE'));
                }
              }}
              onRollEnemies={() => {
                const inScene = (l: any) => view === 'battle_map' && activeBattleMapData
                  ? Number(l.battle_map_id) === Number(activeBattleMapData.locationId) && Number(l.floor_index) === Number(activeBattleMapData.currentFloorIndex)
                  : !l.battle_map_id;
                locations.filter((l: any) => l.shape === 'enemy_rhombus' && inScene(l)).forEach((l: any) => {
                  const sheet = l.sheet_data ? (typeof l.sheet_data === 'string' ? JSON.parse(l.sheet_data) : l.sheet_data) : undefined;
                  const { score, breakdown, diceResults, exploded } = getInitiativeSystem(initiativeSystem).rollNpc(sheet, initiativeRollOptions);
                  initiative.submitRoll({ id: `npc:${l.id}`, name: l.name || `ENEMY_${l.id}`, ...npcInitiativePortrait(l.portrait_url, l.portrait_shadow_filter, l.portrait_crop), score, breakdown, diceResults, exploded, isNpc: true, floorIndex: activeBattleMapData?.currentFloorIndex });
                });
              }}
              onRollFriendlies={() => {
                const inScene = (l: any) => view === 'battle_map' && activeBattleMapData
                  ? Number(l.battle_map_id) === Number(activeBattleMapData.locationId) && Number(l.floor_index) === Number(activeBattleMapData.currentFloorIndex)
                  : !l.battle_map_id;
                locations.filter((l: any) => l.shape === 'friendly_rhombus' && inScene(l)).forEach((l: any) => {
                  const sheet = l.sheet_data ? (typeof l.sheet_data === 'string' ? JSON.parse(l.sheet_data) : l.sheet_data) : undefined;
                  const { score, breakdown, diceResults, exploded } = getInitiativeSystem(initiativeSystem).rollNpc(sheet, initiativeRollOptions);
                  initiative.submitRoll({ id: `npc:${l.id}`, name: l.name || `FRIENDLY_${l.id}`, ...npcInitiativePortrait(l.portrait_url, l.portrait_shadow_filter, l.portrait_crop), score, breakdown, diceResults, exploded, isNpc: true, isFriendly: true, floorIndex: activeBattleMapData?.currentFloorIndex });
                });
              }}
              />
            <header style={{display: 'flex', flexDirection: 'column', alignItems: 'flex-start'}}>
              <div style={{display: 'flex', justifyContent: 'space-between', width: '100%', alignItems: 'center'}}>
                <div></div>

                {cameraTarget && <div style={{ position: 'absolute', left: '50%', transform: 'translateX(-50%)', top: '20px', color: 'var(--green)', fontSize: '0.8rem', fontWeight: 'bold', textShadow: 'var(--glow)', padding: '5px 15px', background: 'color-mix(in srgb, var(--black) 40%, transparent)', letterSpacing: '2px', display: 'flex', alignItems: 'center', gap: '10px', zIndex: 300 }}>{`SYSTEM_ACTION: ZOOM TO POI IN PROGRESS `}<span style={{ width: '10px', display: 'inline-block' }}>{['|', '/', '-', '\\'][Math.floor(Date.now() / 150) % 4]}</span></div>}
                {showZoomComplete && !cameraTarget && <div style={{ position: 'absolute', left: '50%', transform: 'translateX(-50%)', top: '20px', color: 'var(--green)', fontSize: '0.8rem', fontWeight: 'bold', textShadow: 'var(--glow)', padding: '5px 15px', background: 'color-mix(in srgb, var(--black) 40%, transparent)', letterSpacing: '2px', display: 'flex', alignItems: 'center', gap: '10px', zIndex: 300 }}>{`SYSTEM_STATUS: ZOOM COMPLETE`}</div>}
                {view === 'city_gen' && !lookingAround && !cityArea && <div style={{ position: 'absolute', left: '50%', transform: 'translateX(-50%)', top: '20px', color: 'var(--green)', fontSize: '0.8rem', fontWeight: 'bold', textShadow: 'var(--glow)', padding: '5px 15px', background: 'color-mix(in srgb, var(--black) 40%, transparent)', letterSpacing: '2px', display: 'flex', alignItems: 'center', gap: '10px', zIndex: 300 }}>{`SYSTEM_PROMPT: LEFT-CLICK + DRAG TO SELECT GENERATION AREA`}</div>}
                {view === 'draw_roads' && <div style={{ position: 'absolute', left: '50%', transform: 'translateX(-50%)', top: '20px', color: 'var(--green)', fontSize: '0.8rem', fontWeight: 'bold', textShadow: 'var(--glow)', padding: '5px 15px', background: 'color-mix(in srgb, var(--black) 40%, transparent)', letterSpacing: '2px', display: 'flex', alignItems: 'center', gap: '10px', zIndex: 300 }}>{rampShapes.held ? 'SYSTEM_PROMPT: LEFT-CLICK WHERE IT GOES' : 'SYSTEM_PROMPT: HOLD LEFT-CLICK + DRAG TO DRAW PATH'}</div>}
                {view === 'purge_roads' && <div style={{ position: 'absolute', left: '50%', transform: 'translateX(-50%)', top: '20px', color: '#ff3300', fontSize: '0.8rem', fontWeight: 'bold', textShadow: '0 0 8px #ff3300', padding: '5px 15px', background: 'rgba(20, 0, 0, 0.6)', letterSpacing: '2px', display: 'flex', alignItems: 'center', gap: '10px', zIndex: 300, border: '1px solid #ff3300' }}>{roadEraseMode === 'segment' ? 'ERASER MODE: CLICK SEGMENT TO DELETE' : 'SELECTOR MODE: CLICK SEGMENT TO DELETE PATH'}</div>}
                {measureMode && <div style={{ position: 'absolute', left: '50%', transform: 'translateX(-50%)', top: view === 'battle_map' ? '140px' : '20px', color: '#ff4444', fontSize: '0.8rem', fontWeight: 'bold', textShadow: '0 0 5px var(--danger)', padding: '5px 15px', background: 'rgba(20, 0, 0, 0.6)', letterSpacing: '2px', display: 'flex', alignItems: 'center', gap: '10px', zIndex: 300, border: '1px solid #ff4444' }}>{`SYSTEM_ALERT: MAP CAMERA LOCKED // MEASUREMENT ACTIVE`}</div>}
                <div style={{display: 'flex', gap: '10px'}}>
                  {token && <button className={`admin-toggle ${spectatorCount > 0 && !directorShowing ? 'unread-flash' : ''}`} onClick={() => setShowDirectorPanel(!directorShowing)}>{spectatorCount > 0 ? '● BROADCAST' : 'BROADCAST'}</button>}
                  {token && <button className={`admin-toggle ${pendingRequests.length > 0 && !showAdminPanel ? 'unread-flash' : ''}`} onClick={() => setShowAdminPanel(!showAdminPanel)}>{showAdminPanel ? 'HIDE_DASHBOARD' : 'SHOW_DASHBOARD'}</button>}
                  {token && pendingRegistrations.length > 0 && (
                    <button className={`admin-toggle unread-flash`} onClick={() => setShowPendingPanel(p => !p)}>
                      PENDING_APPROVALS [{pendingRegistrations.length}]
                    </button>
                  )}
                  {(!secureModeEnabled || token) && <button className="admin-toggle" onClick={() => !token && setIsAdmin(!isAdmin)}>{token ? 'ADMIN_MODE' : (isAdmin ? 'CANCEL' : 'ADMIN_LOGIN')}</button>}
                </div>
              </div>
            </header>
            {isAdmin && !token && <div className="panel admin-login"><form onSubmit={handleLogin}><input placeholder="USERNAME" onChange={e => setLoginForm({...loginForm, username: e.target.value})} /><PasswordField placeholder="PASSWORD" onChange={(text) => setLoginForm({...loginForm, password: text})} /><button type="submit">ACCESS_SYSTEM</button></form></div>}
            {token && showPendingPanel && (
              <div className="panel" style={{ position: 'absolute', top: '60px', right: '10px', zIndex: 500, minWidth: '280px', maxHeight: '400px', overflowY: 'auto' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.7rem', letterSpacing: '3px', marginBottom: '10px', borderBottom: '1px solid var(--green)', paddingBottom: '6px' }}>
                  <span>PENDING_APPROVALS</span>
                  <button className="admin-toggle" style={{ padding: '2px 8px', fontSize: '0.7rem' }} onClick={() => setShowPendingPanel(false)}>×</button>
                </div>
                {pendingRegistrations.length === 0
                  ? <div style={{ fontSize: '0.65rem', opacity: 0.5 }}>No pending registrations</div>
                  : pendingRegistrations.map(p => (
                    <div key={p.username} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '6px 0', borderBottom: '1px solid color-mix(in srgb, var(--green) 10%, transparent)' }}>
                      <div>
                        <div style={{ fontSize: '0.75rem' }}>{p.username}</div>
                        <div style={{ fontSize: '0.6rem', opacity: 0.5 }}>{new Date(p.created_at).toLocaleString()}</div>
                      </div>
                      <div style={{ display: 'flex', gap: '6px' }}>
                        <button className="upload-btn" style={{ fontSize: '0.65rem', padding: '4px 8px' }} onClick={() => handleApprovePlayer(p.username)}>APPROVE</button>
                        <button className="utility-btn" style={{ fontSize: '0.65rem', padding: '4px 8px', color: 'var(--danger)', borderColor: 'var(--danger)' }} onClick={() => handleDenyPlayer(p.username)}>DENY</button>
                      </div>
                    </div>
                  ))
                }
              </div>
            )}
            {token && pendingResets.map((r, i) => (
              <div key={r.requestId} className="panel" style={{ position: 'absolute', top: `${70 + i * 120}px`, right: '10px', zIndex: 501, minWidth: '280px', border: '1px solid var(--warning)' }}>
                <div style={{ fontSize: '0.65rem', letterSpacing: '3px', marginBottom: '8px', color: 'var(--warning)' }}>PASSWORD_RESET_REQUESTED</div>
                <div style={{ fontSize: '0.8rem', marginBottom: '10px' }}>{r.username}</div>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <button className="upload-btn" style={{ flex: 1, fontSize: '0.65rem', padding: '4px 8px' }} onClick={() => handleApproveReset(r.requestId)}>APPROVE</button>
                  <button className="utility-btn" style={{ flex: 1, fontSize: '0.65rem', padding: '4px 8px', color: 'var(--danger)', borderColor: 'var(--danger)' }} onClick={() => handleDenyReset(r.requestId)}>DENY</button>
                </div>
              </div>
            ))}
            {token && showAdminPanel && (
              <div style={{ display: 'contents' }} inert={mapLoad !== null}>
              <AdminPanel
                decks={decks}
                mapBusy={mapLoad !== null}
                gameSystem={gameSystem}
                isAdmin={isAdmin}
                setIsAdminPayOpen={setIsAdminPayOpen}
                setIsAdminXpOpen={(open: boolean) => { setIsAdminXpOpen(open); setXpAsked((n) => n + 1); }}
                setIsGiveOpen={(open: boolean) => { setGiveFor([]); setIsGiveOpen(open); }}
                setIsCatalogueOpen={setIsCatalogueOpen}
                isPrimaryAdmin={isPrimaryAdmin}
                openBattleMaps={setBattleMapsOf}
                isPlantingTrees={isPlantingTrees} setIsPlantingTrees={setIsPlantingTrees}
                  treeBatchSize={treeBatchSize} setTreeBatchSize={setTreeBatchSize}
                  isDeployingEnemy={isDeployingEnemy} setIsDeployingEnemy={setIsDeployingEnemy}
                  isDeployingFriendly={isDeployingFriendly} setIsDeployingFriendly={setIsDeployingFriendly}
                  handleSaveDefault={handleSaveDefault} handleLoadDefault={handleLoadDefault}
                  socketRef={socketRef}
                token={token}
                userName={userName}
                controlsRef={controlsRef}
                onLogout={() => { setToken(''); setIsAdmin(false); closeAllWindows(); }}
                globalSettings={globalSettings}
                fetchGlobalSettings={fetchGlobalSettings}
                tempBattleMapScale={tempBattleMapScale}
                setTempBattleMapScale={setTempBattleMapScale}
                activeBattleMapData={activeBattleMapData}
                refreshLocations={fetchLocations}
                onToggleHidden={handleToggleHidden}
                refreshRoads={fetchRoads}
                districts={districts}
                fetchDistricts={fetchDistricts}
                editingDistrict={editingDistrict}
                setEditingDistrict={setEditingDistrict}
                assigningDistrict={assigningDistrict}
                setAssigningDistrict={setAssigningDistrict}
                hoveredStructureId={hoveredStructureId}
                setHoveredStructureId={setHoveredStructureId}
                locations={locations}
                roads={roads}
                waterBodies={waterBodies}
                editData={editData} 
                setEditData={setEditData} 
                editId={editId} 
                setEditId={setEditId} 
                transformMode={transformMode} 
                setTransformMode={setTransformMode} 
                targetObject={targetObject} 
                blockBuildings={blockBuildings} 
                setBlockBuildings={setBlockBuildings} 
                selectedLocation={selectedLocation} 
                setSelectedLocation={setSelectedLocation} 
                bridges={bridges}
                selectedBridge={selectedBridge}
                setSelectedBridge={setSelectedBridge}
                setBridgeLook={setBridgeLook}
                setTargetObject={setTargetObject} 
                view={view} 
                setView={setView} 
                pendingRequests={pendingRequests} 
                setPendingRequests={setPendingRequests} 
                isBatchSelecting={isBatchSelecting} 
                setIsBatchSelecting={setIsBatchSelecting} 
                selectedIds={selectedIds} 
                setSelectedIds={setSelectedIds}
                toggleSelection={toggleSelection} 
                batchDelete={batchDelete} 
                districtSelection={districtSelection} 
                setDistrictSelection={setDistrictSelection} 
                districtConfig={districtConfig} 
                setDistrictConfig={setDistrictConfig} 
                joinSelection={joinSelection} 
                setJoinSelection={setJoinSelection} 
                selectedClassification={selectedClassification}
                setSelectedClassification={setSelectedClassification} 
                roadSelectionBounds={roadSelectionBounds} 
                setRoadSelectionBounds={setRoadSelectionBounds} 
                roadTrail={roadTrail} 
                setRoadTrail={setRoadTrail} 
                waterTrail={waterTrail}
                setWaterTrail={setWaterTrail}
                waterSmooth={waterSmooth}
                setWaterSmooth={setWaterSmooth}
                fetchWaterBodies={fetchWaterBodies}
                roadDrawMode={roadDrawMode} 
                setRoadDrawMode={setRoadDrawMode} 
                snapToGrid={snapToGrid}
                  setSnapToGrid={handleSetSnapToGrid}
                  snapRotation={snapRotation}
                  setSnapRotation={setSnapRotation}
                drawingRoadWidth={drawingRoadWidth}
                setDrawingRoadWidth={setDrawingRoadWidth}
                roadLayerMode={roadLayerMode}
                setRoadLayerMode={setRoadLayerMode}
                overpassHeight={overpassHeight}
                overpassLook={overpassLook}
                drawnRoads={drawnRoads}
                rampShapes={rampShapes}
                setOverpassLook={setOverpassLook}
                overpassKind={overpassKind}
                rampWays={rampWays}
                setRampWays={setRampWays}
                setOverpassKind={setOverpassKind}
                setOverpassHeight={setOverpassHeight}
                overpassRampLength={overpassRampLength}
                setOverpassRampLength={setOverpassRampLength}
                overpassSplitRamps={overpassSplitRamps}
                setOverpassSplitRamps={setOverpassSplitRamps}
                overpassRampLengthStart={overpassRampLengthStart}
                setOverpassRampLengthStart={setOverpassRampLengthStart}
                overpassRampLengthEnd={overpassRampLengthEnd}
                setOverpassRampLengthEnd={setOverpassRampLengthEnd}
                onExportPng={handleExportPng}
                onStartRecording={handleStartRecording}
                onStopRecording={() => mapExportApi?.stopRecording()}
                isRecording={mapExportApi?.isRecording ?? false}
                recordSecondsLeft={mapExportApi?.secondsLeft ?? 0}
                isExporting={mapExportApi?.isExporting ?? false}
                citySeed={citySeed}
                setCitySeed={setCitySeed}
                cityWater={cityWater}
                setCityWater={setCityWater}
                cityParkPonds={cityParkPonds}
                setCityParkPonds={setCityParkPonds}
                cityNeighborhoods={cityNeighborhoods}
                setCityNeighborhoods={setCityNeighborhoods}
                cityRoundabouts={cityRoundabouts}
                setCityRoundabouts={setCityRoundabouts}
                lastCitySeed={lastCitySeed}
                setLastCitySeed={setLastCitySeed}
                cityDetailState={cityDetailState}
                cityLayout={cityLayout}
                setCityLayout={setCityLayout}
                cityGenDrawMode={cityGenDrawMode}
                setCityGenDrawMode={setCityGenDrawMode}
                onLocateCity={setCameraTarget}
                genBoundaryTrail={genBoundaryTrail}
                setGenBoundaryTrail={setGenBoundaryTrail}
                lookingAround={lookingAround}
                setLookingAround={setLookingAround}
                renderMeshLines={renderMeshLines}
                setRenderMeshLines={(val: boolean) => { setRenderMeshLines(val); socketRef.current?.emit('updateViewSettings', { renderSignage, signageDensity, renderSidewalks, renderMeshLines: val }); }}
                renderSidewalks={renderSidewalks}
                setRenderSidewalks={(val: boolean) => { setRenderSidewalks(val); socketRef.current?.emit('updateViewSettings', { renderSignage, signageDensity, renderSidewalks: val, renderMeshLines }); }}
                renderSignage={renderSignage}
                setRenderSignage={(val: boolean) => { setRenderSignage(val); socketRef.current?.emit('updateViewSettings', { renderSignage: val, signageDensity, renderSidewalks, renderMeshLines }); }}
                signageDensity={signageDensity}
                setSignageDensity={(val: number) => { setSignageDensity(val); socketRef.current?.emit('updateViewSettings', { renderSignage, signageDensity: val, renderSidewalks, renderMeshLines }); }}
                bigBanners={bigBanners}
                setBigBanners={(val: SignRules['banners']) => { setBigBanners(val); socketRef.current?.emit('updateViewSettings', { renderSignage, signageDensity, renderSidewalks, renderMeshLines, bigBanners: val }); }}
                movingSigns={movingSigns}
                setMovingSigns={(val: boolean) => { setMovingSigns(val); socketRef.current?.emit('updateViewSettings', { renderSignage, signageDensity, renderSidewalks, renderMeshLines, movingSigns: val }); }}
                lightLines={lightLines}
                setLightLines={(val: boolean) => { setLightLines(val); socketRef.current?.emit('updateViewSettings', { renderSignage, signageDensity, renderSidewalks, renderMeshLines, lightLines: val }); }}
                streetLights={streetLights}
                setStreetLights={(val: boolean) => { setStreetLights(val); socketRef.current?.emit('updateViewSettings', { renderSignage, signageDensity, renderSidewalks, renderMeshLines, streetLights: val }); }}
                lightDensity={lightDensity}
                setLightDensity={(val: number) => { setLightDensity(val); socketRef.current?.emit('updateViewSettings', { renderSignage, signageDensity, renderSidewalks, renderMeshLines, lightDensity: val }); }}
                onOpenSignArt={() => setIsSignArtOpen(true)}
                groundGlow={groundGlow}
                setGroundGlow={(val: boolean) => { setGroundGlow(val); socketRef.current?.emit('updateViewSettings', { renderSignage, signageDensity, renderSidewalks, renderMeshLines, groundGlow: val }); }}
                traffic={traffic}
                setTraffic={(val: TrafficLevel) => { setTraffic(val); socketRef.current?.emit('updateViewSettings', { renderSignage, signageDensity, renderSidewalks, renderMeshLines, traffic: val }); }}
                overpasses={overpasses}
                refreshOverpasses={fetchOverpasses}
                onRoadEraseModeChange={setRoadEraseMode}
                isGeneratingMap={isGeneratingMap}
                setIsGeneratingMap={setIsGeneratingMap}
                citySectionType={citySectionType}
                setCitySectionType={setCitySectionType}
                genExcludeRoads={genExcludeRoads}
                setGenExcludeRoads={setGenExcludeRoads}
                setRhombusState={setRhombusState}
                setActiveSidebarMenu={setActiveSidebarMenu}
                editorGenParts={editorGenParts}
                setEditorGenParts={setEditorGenParts}
                editorGenType={editorGenType}
                setEditorGenType={setEditorGenType}
                editorStyleIndex={editorStyleIndex}
                setEditorStyleIndex={setEditorStyleIndex}
                isCopyingSize={isCopyingSize}
                setIsCopyingSize={setIsCopyingSize}
                secureModeEnabled={secureModeEnabled}
                currentLocBattleMaps={currentLocBattleMaps}
                enterBattleMap={enterBattleMap}
                signs={signs}
                fetchSigns={fetchSigns}
                remoteFonts={remoteFonts}
                setRemoteFonts={setRemoteFonts}
                signMesh={signMesh}
                signTransformMode={signTransformMode}
                setSignTransformMode={setSignTransformMode}
                signTransformActive={signTransformActive}
                setSignTransformActive={setSignTransformActive}
                handleUpdateSign={handleUpdateSign}
                isPlacingSign={isPlacingSign}
                setIsPlacingSign={setIsPlacingSign}
                pendingSignPos={pendingSignPos}
                setPendingSignPos={setPendingSignPos}
                selectedSignId={selectedSignId}
                setSelectedSignId={setSelectedSignId}
                activeUsers={activeUsers}
                onGrantAccess={handleGrantAccess}
                onRevokeAccess={handleRevokeAccess}
                onOpenNpcLibrary={() => setIsNpcLibraryOpen(true)}
                onOpenSystems={isPrimaryAdmin
                  // On MY SYSTEMS, with the running system open when it is one of the GM's own.
                  ? () => setBuilder({ id: isCustomSystem(gameSystem) ? gameSystem : null, page: 'systems' })
                  : undefined}
                />
              </div>
            )}
            {adminBankPlayer && (
              <AdminBankWindow
                  pos={adminBankPos}
                  setPos={setAdminBankPos}
                  onClose={() => setAdminBankPlayer(null)}
                  targetUser={adminBankPlayer}
                  socket={socketRef.current}
                  token={token}
                  system={gameSystem}
              />
            )}
            {isCatalogueOpen && isAdmin && (
              <CatalogueWindow
                  pos={cataloguePos}
                  setPos={setCataloguePos}
                  onClose={() => setIsCatalogueOpen(false)}
                  socket={socketRef.current}
                  system={gameSystem}
              />
            )}
            {isSignArtOpen && isAdmin && token && (
              <SignArtWindow art={signArt ?? []} token={token} pos={signArtPos} setPos={setSignArtPos} onClose={() => setIsSignArtOpen(false)} onShow={showSign} />
            )}
            {isGiveOpen && isAdmin && (
              <GiveItemWindow
                  pos={givePos}
                  setPos={setGivePos}
                  onClose={() => setIsGiveOpen(false)}
                  socket={socketRef.current}
                  system={gameSystem}
                  npcs={npcsOnMap(locations || [], view, activeBattleMapData)}
                  online={(activeUsers || []).filter((u: { isNPC?: boolean }) => !u.isNPC).map((u: { userName?: string }) => u.userName ?? '').filter(Boolean)}
                  preselect={giveFor}
              />
            )}
            {isAdminXpOpen && (
              <AdminXpWindow
                  raiseOn={xpAsked}
                  pos={adminXpPos}
                  setPos={setAdminXpPos}
                  onClose={() => setIsAdminXpOpen(false)}
                  socket={socketRef.current}
                  token={token}
                  activeUsers={activeUsers}
                  system={gameSystem}
              />
            )}
            {isAdminPayOpen && (
              <AdminPayWindow
                  pos={adminPayPos}
                  setPos={setAdminPayPos}
                  onClose={() => setIsAdminPayOpen(false)}
                  socket={socketRef.current}
                  token={token}
                  system={gameSystem}
                  activeUsers={activeUsers}
              />
            )}
            {/* A gift from the GM (4g4c): only the player given it is sent one. */}
            <GiftNotices socket={socketRef.current} system={gameSystem} />
            {/* Hardware acceleration off: the map will be slow, and how to turn it on (GM and players alike). */}
            <AccelerationNotice />
            <BankWindow
                pos={bankPos}
                setPos={setBankPos}
                onClose={() => setIsBankOpen(false)}
                bankData={bankData}
                socket={socketRef.current}
                userName={userName}
                isBankOpen={isBankOpen}
                system={gameSystem}
                firstPayDone={bankData.firstPayDone}
                highRollerDone={bankData.highRollerDone}
                audioEnabled={audioEnabled}
                soundVolumes={{
                  cashregister: parseFloat(globalSettings?.bank_vol_cashregister ?? '1'),
                  debtpaid: parseFloat(globalSettings?.bank_vol_debtpaid ?? '1'),
                  highroller: parseFloat(globalSettings?.bank_vol_highroller ?? '1'),
                  firstpay: parseFloat(globalSettings?.bank_vol_firstpay ?? '1'),
                  overdraft: parseFloat(globalSettings?.bank_vol_overdraft ?? '1'),
                }}
                currencyIcon={globalSettings?.currency_icon}
            />
            {isSheetOpen && (
              <CharacterSheetWindow
                news={levelReady}
                pos={sheetPos}
                setPos={setSheetPos}
                onClose={() => setIsSheetOpen(false)}
                opensOn={sheetOpensOn}
                socket={socketRef.current}
                userName={userName}
                playerToken={playerToken}
                adminToken={token}
                onOpenLink={(source) => openSheetWindow(askOfLink(source))}
                onRolled={() => setIsDiceTrayOpen(true)}
                onOpenVehicles={() => openSheetWindow('vehicles')}
                currentTheme={currentTheme}
                onContinueCreating={openNewCharacter}
                onOpenLevelUp={() => setIsLevelUpOpen(true)}
              />
            )}
            {isMyCharactersOpen && (
              <MyCharactersWindow
                key={gameSystem}
                socket={socketRef.current}
                system={gameSystem}
                authToken={token || playerToken}
                pos={myCharactersPos}
                setPos={setMyCharactersPos}
                onClose={() => setIsMyCharactersOpen(false)}
                onOpenSheet={() => openSheet(true)}
                onView={(c) => setViewedCharacter({ id: c.id, name: c.name })}
                onBegun={() => { if (customTemplate(gameSystem)?.creation) openNewCharacter(); else setIsSheetOpen(true); }}
              />
            )}
            {viewedCharacter && userName && (
              <PutAwaySheetWindow
                token={null}
                socket={socketRef.current}
                character={{ ...viewedCharacter, username: userName }}
                pos={viewedPos}
                setPos={setViewedPos}
                onClose={() => setViewedCharacter(null)}
              />
            )}
            {isLevelUpOpen && (
              <LevelUpWindow
                raiseOn={raiseLevelUp}
                pos={levelUpPos}
                setPos={setLevelUpPos}
                socket={socketRef.current}
                userName={userName}
                onLeave={() => setIsLevelUpOpen(false)}
                onDone={() => setIsLevelUpOpen(false)}
              />
            )}
            {isNewCharacterOpen && (
              <NewCharacterWindow
                raiseOn={raiseNewCharacter}
                pos={newCharacterPos}
                setPos={setNewCharacterPos}
                socket={socketRef.current}
                userName={userName}
                authToken={token || playerToken}
                onLeave={() => { setIsNewCharacterOpen(false); setIsSheetOpen(true); }}
                onDone={() => { setIsNewCharacterOpen(false); setIsSheetOpen(true); }}
              />
            )}
            {isEnemyVehiclesOpen && isAdmin && (
              <EnemyVehiclesWindow
                pos={enemyVehiclesPos}
                setPos={setEnemyVehiclesPos}
                onClose={() => setIsEnemyVehiclesOpen(false)}
                socket={socketRef.current}
                vehicles={enemyRoster.vehicles}
                tokens={enemyRoster.tokens}
                refresh={enemyRoster.refresh}
                look={gameSystem === 'cities_without_number' ? cwnVehicleLook : archetypeLook}
              />
            )}
            {isVehiclesOpen && (
              <VehiclesWindow
                pos={vehiclesPos}
                setPos={setVehiclesPos}
                onClose={() => setIsVehiclesOpen(false)}
                socket={socketRef.current}
                userName={userName}
                isAdmin={isAdmin}
                vehicles={vehicleRoster.vehicles}
                players={vehicleRoster.players}
                guestTokens={vehicleRoster.guestTokens}
                // CWN reads the wireframe and the seat names off its book table; systems
                // without one resolve the wireframe through an archetype and number their
                // seats, since there is no table to name seat three from.
                look={gameSystem === 'cities_without_number' ? cwnVehicleLook : archetypeLook}
              />
            )}
              <ChatWindow
                  pos={chatPos} 
                  setPos={setChatPos} 
                  onClose={() => setIsChatOpen(false)} 
                  messages={chatMessages} 
                  activeUsers={activeUsers} 
                  userName={userName}
                  onSendMessage={handleSendMessage}
                  notificationsEnabled={notificationsEnabled}
                  onToggleNotifications={toggleNotifications}
                  isPrimaryAdmin={isPrimaryAdmin}
                  onGrantAccess={handleGrantAccess}
                  onRevokeAccess={handleRevokeAccess}
                  onOpenPlayerInfo={(targetUserName) => {
                    const rhombus = locations.find((l: any) => l.shape === 'rhombus' && l.owner === targetUserName);
                    if (rhombus) {
                      setSelectedLocation(rhombus);
                    } else {
                      const isOnline = activeUsers.some((u: any) => u.userName === targetUserName);
                      setSelectedLocation({ id: -1, shape: 'rhombus', owner: targetUserName, name: targetUserName, description: isOnline ? 'OPERATOR_ONLINE — beacon not yet deployed' : 'OPERATOR_OFFLINE — no beacon on map', x: 0, y: 0, z: 0, width: 0, height: 0, depth: 0 } as any);
                    }
                  }}
                  socket={socketRef.current}
                  token={token}
                  isChatOpen={isChatOpen}
                  news={hasUnreadChat}
              />
            {/* Hidden audio element for Radio Feed — persists regardless of window visibility */}
            <audio ref={audioRef} style={{ display: 'none' }} loop={musicState.loop} />

            {isAdmin && isRadioFeedOpen && (
              <RadioFeed
                pos={radioFeedPos}
                setPos={setRadioFeedPos}
                onClose={() => setIsRadioFeedOpen(false)}
                token={token}
                socket={socketRef.current}
                onTrackSelect={(item: MusicItem) => {
                  setSelectedTrackId(item.id);
                  if (item.path) emit('musicLoad', { trackId: item.id, src: item.path, name: item.name });
                }}
                selectedTrackId={selectedTrackId}
              />
            )}

            {isRadioPlayerOpen && (
              <RadioPlayer
                pos={radioPlayerPos}
                setPos={setRadioPlayerPos}
                onClose={() => setIsRadioPlayerOpen(false)}
                isAdmin={isAdmin}
                socket={socketRef.current}
                audioRef={audioRef as React.RefObject<HTMLAudioElement>}
                musicState={musicState}
                volume={musicVolume}
                onVolumeChange={setMusicVolume}
                onNext={() => advanceTrack(1)}
                onPrev={() => advanceTrack(-1)}
              />
            )}

            {/* ── Initiative Tracker — admin floating window ────────────────────── */}
            {token && isInitiativeOpen && (
              <InitiativeWindow
                news={initiativeNeedsRoll}
                state={initiative.state}
                activeCombats={initiative.activeCombats}
                sceneKey={initiativeSceneKey}
                pips={turnPips}
                sceneLabel={initiativeSceneLabel}
                isAdmin={true}
                onClose={() => setIsInitiativeOpen(false)}
                onStart={(combatId) => { initiative.startInitiative(combatId, combatId ? undefined : initiativeMode); initiative.listCombats(); }}
                onListCombats={initiative.listCombats}
                onNext={initiative.nextTurn}
                onBegin={initiative.beginRound}
                onEnd={initiative.endInitiative}
                onRemove={initiative.removeCombatant}
                onReorder={initiative.reorder}
                currentFloorIndex={sharedBuildingInit ? activeBattleMapData?.currentFloorIndex : undefined}
                system={initiativeSystem}
                asks={turnAsks.asks}
                rolling={turnAsks.rolling}
                onRollAsk={turnAsks.roll}
                askError={turnAsks.error}
              />
            )}

            {/* ── Shop — a building that trades ─────────────────────────────────── */}
            {shopLocation && shopsAvailable(gameSystem) && isShopIn(gameSystem, shopLocation.building_type) && (
              <ShopWindow
                name={shopLocation.name}
                locationId={shopLocation.id}
                buildingType={shopLocation.building_type || ''}
                system={gameSystem}
                isAdmin={isAdmin}
                onOpenCatalogues={() => setIsCatalogueOpen(true)}
                // This shop's own rate if it has one, otherwise the global, otherwise the
                // default. Resolved here for display; the server works it out again to pay.
                buybackPct={buybackPct(shopLocation.buyback_pct, globalSettings[BUYBACK_SETTING])}
                socket={socketRef.current}
                userName={userName}
                onClose={() => setShopLocation(null)}
                preview={(
                  <BuildingPreview
                    location={shopLocation}
                    parts={locations.filter((l: any) => l.parent_id === shopLocation.id)}
                    width={TERMINAL_PREVIEW.width}
                    height={TERMINAL_PREVIEW.height}
                  />
                )}
              />
            )}

            {/* ── Initiative Tracker — player floating window ────────────────────── */}
            {!token && isInitiativeOpen && initiative.state && (
              <InitiativeWindow
                news={initiativeNeedsRoll}
                state={initiative.state}
                activeCombats={[]}
                sceneKey={initiativeSceneKey}
                pips={turnPips}
                sceneLabel={initiativeSceneLabel}
                isAdmin={false}
                onClose={() => setIsInitiativeOpen(false)}
                onStart={() => {}}
                onListCombats={() => {}}
                onNext={() => {}}
                onEnd={() => {}}
                onRemove={() => {}}
                onReorder={() => {}}
                currentFloorIndex={sharedBuildingInit ? activeBattleMapData?.currentFloorIndex : undefined}
                system={initiativeSystem}
                playerCombatantId={`player:${userName}`}
                onJoin={(_score, sys, extraDice = 0) => {
                  const userRhombus = locations.find((l: any) => l.shape === 'rhombus' && l.owner === userName);
                  const submit = (sheet?: Record<string, unknown>) => {
                    const { score, breakdown, diceResults, exploded } = getInitiativeSystem(sys || initiativeSystem).rollPlayer(sheet, { ...initiativeRollOptions, extraDice });
                    initiative.submitJoin({
                      id: `player:${userName}`,
                      name: userName,
                      portraitUrl: (userRhombus as any)?.portrait_url ?? undefined,
                      portraitCrop: (userRhombus as any)?.portrait_crop ?? undefined,
                      score,
                      breakdown,
                      diceResults,
                      exploded,
                      isNpc: false,
                    });
                  };
                  const authToken = playerToken || token;
                  fetch('/api/sheets/own', { headers: { Authorization: `Bearer ${authToken}` } })
                    .then((r) => r.ok ? r.json() : null)
                    .then((data) => submit(data ?? undefined))
                    .catch(() => submit());
                }}
              />
            )}

            {token && showDirectorPanel && (
              <StreamerDirectorPanel
                pos={directorPanelPos}
                setPos={setDirectorPanelPos}
                onClose={() => setShowDirectorPanel(false)}
                directorState={directorState}
                updateDirector={updateDirector}
                spectatorCount={spectatorCount}
              />
            )}
            {isNpcLibraryOpen && token && (
              <NpcLibrary
                token={token}
                pos={npcLibraryPos}
                setPos={setNpcLibraryPos}
                onClose={() => setIsNpcLibraryOpen(false)}
                onOpenNpc={(npc) => setOpenNpcSheet(npc)}
                mainAdmin={isPrimaryAdmin}
                socket={socketRef.current}
                system={gameSystem}
                onOpenCharacter={(c) => { if (c.playing) setOpenPlayerSheetUser(c.username); else setOpenPutAway(c); }}
                attachLocationId={selectedLocation && ['enemy_rhombus', 'friendly_rhombus'].includes(selectedLocation.shape) ? selectedLocation.id : null}
                tokensOnMap={locations.filter((l) => ['enemy_rhombus', 'friendly_rhombus'].includes(l.shape)).length}
                onMapDrag={npcMapDrop.setDrag}
                onPlace={(npc, as, n, at) => placeNpc({ fetch: (url, init) => fetch(url, init), authToken: token, refresh: fetchLocations },
                  npc, as, placeSpot(at ?? viewCenterOf(controlsRef.current, decks), n), activeBattleMapData)}
              />
            )}
            {builder && token && isPrimaryAdmin && (
              <BuilderScreen
                key={builder.id ?? (builder.example ? `example:${builder.example}` : 'none')}
                token={token}
                systemId={builder.id}
                startPage={builder.page}
                example={builder.example ?? null}
                running={gameSystem}
                onExit={() => setBuilder(null)}
                onOpenSystem={(id, page) => setBuilder({ id, page })}
                onCloseSystem={() => setBuilder({ id: null, page: 'systems' })}
                onLookAt={(example) => setBuilder({ id: null, page: 'rules', example })}
              />
            )}
            {openPlayerSheetUser && token && (
              <NpcSheetWindow
                token={token}
                socket={socketRef.current}
                npcId={-1}
                npcLabel={openPlayerSheetUser}
                playerUsername={openPlayerSheetUser}
                pos={npcSheetPos}
                setPos={setNpcSheetPos}
                onClose={() => setOpenPlayerSheetUser(null)}
                onOpenLink={(source) => {
                  if (source === 'bank_balance') setAdminBankPlayer(openPlayerSheetUser);
                  else openHealthOf({ username: openPlayerSheetUser });
                }}
              />
            )}
            {openPutAway && token && (
              <PutAwaySheetWindow
                token={token}
                socket={socketRef.current}
                character={openPutAway}
                pos={npcSheetPos}
                setPos={setNpcSheetPos}
                onClose={() => setOpenPutAway(null)}
              />
            )}
            {controlledNpc && (playerToken || token) && (
              <ControlledNpcSheetWindow
                token={(playerToken || token) as string}
                locationId={controlledNpc.locationId}
                name={controlledNpc.name}
                socket={socketRef.current}
                pos={npcSheetPos}
                setPos={setNpcSheetPos}
                onClose={() => setControlledNpc(null)}
              />
            )}
            {openNpcSheet && token && (
              <NpcSheetWindow
                token={token}
                socket={socketRef.current}
                npcId={openNpcSheet.id}
                npcLabel={openNpcSheet.npc_label}
                locationId={openNpcSheet.locationId}
                onOpenLink={openNpcSheet.locationId ? (source) => { if (source !== 'bank_balance') openHealthOf({ locationId: openNpcSheet.locationId }); } : undefined}
                headshots={headshotsForShape(openNpcSheet.token_shape)}
                pos={npcSheetPos}
                setPos={setNpcSheetPos}
                onClose={() => setOpenNpcSheet(null)}
                look={tokenLook}
                side={openNpcSheet.token_shape === 'enemy_rhombus' ? 'enemy' : openNpcSheet.token_shape === 'friendly_rhombus' ? 'friendly' : undefined}
                onRollInitiative={(() => {
                  if (!initiative.state || !initiativeOn) return undefined;
                  const id = openNpcSheet.locationId ? `npc:${openNpcSheet.locationId}` : `npc:sheet:${openNpcSheet.id}`;
                  if (initiative.state.combatants.some(c => c.id === id)) return undefined;
                  return (face: TrackerFace) => {
                    const { score, breakdown, diceResults, exploded } = getInitiativeSystem(initiativeSystem).rollNpc(openNpcSheet, initiativeRollOptions);
                    initiative.submitJoin({ id, name: openNpcSheet.npc_label, ...face, score, breakdown, diceResults, exploded, isNpc: true, floorIndex: activeBattleMapData?.currentFloorIndex });
                  };
                })()}
              />
            )}
            {isCustomDieBuilderOpen && (
              <CustomDieBuilder
                // Remount when the edit target changes so the form reloads;
                // without this, clicking a cog while the window is already open
                // leaves the previous (or blank) values in place.
                key={editingCustomDie ? `edit-${editingCustomDie.id}` : 'new'}
                pos={customDieBuilderPos}
                setPos={setCustomDieBuilderPos}
                onClose={closeCustomDieBuilder}
                onCreate={addDie}
                onUpdate={updateDie}
                existingDice={customDice}
                editingDie={editingCustomDie}
                serverError={customDiceError}
              />
            )}
            {isDiceTrayOpen && (
                <DiceTrayWindow
                    pos={diceTrayPos} 
                    setPos={setDiceTrayPos} 
                    onClose={() => { setIsDiceTrayOpen(false); setTrayOpener(null); }}
                    socketRef={socketRef}
                    authToken={token || playerToken}
                    bell={trayBell === 'on'}
                    onToggleBell={() => setTrayBell(trayBell === 'on' ? 'off' : 'on')}
                    openHistory={rollFlash.openOnHistory}
                    news={rollFlash.flashing}
                    openingRoll={trayOpener}
                    // SEND TO (8b7b): the GM's map and floor, its fight first; only the GM's tray is told a line may be sent.
                    sendTargets={isAdmin ? sendTargets(locations, mapLevel, initiative.state?.combatants, (activeUsers || []).filter((u: { isNPC?: boolean }) => !u.isNPC).map((u: { userName?: string }) => u.userName ?? '').filter(Boolean)) : undefined}
                    // HEAL ▾ (2026-12-15): whoever rolled a HEALING, and the GM; a player's without the enemies.
                    healTargets={healTargets(locations, mapLevel, isAdmin, (activeUsers || []).filter((u: { isNPC?: boolean }) => !u.isNPC).map((u: { userName?: string }) => u.userName ?? '').filter(Boolean))}
                    gm={isAdmin}
                />
            )}
            {(() => {
              const isRhombus = selectedLocation?.shape === 'rhombus' || selectedLocation?.shape === 'enemy_rhombus' || selectedLocation?.shape === 'friendly_rhombus';
              const isPlayerRhombus = selectedLocation?.shape === 'rhombus';
              const isOwner = selectedLocation?.owner === userName;
              const isAdmin = token !== '';
              const canManage = isRhombus && (isAdmin || (isPlayerRhombus && isOwner));
              
              /** Mark this spot for everyone. Shared by the building and token windows. */
              const pingSelected = () => {
                const loc = selectedLocation;
                if (loc && socketRef.current) {
                    let pingX = loc.x;
                    let pingY = (loc.y || 0) + (loc.height / 2);
                    let pingZ = loc.z;
                    
                    if (targetObject) {
                        const box = new THREE.Box3().setFromObject(targetObject);
                        const center = new THREE.Vector3();
                        box.getCenter(center);
                        pingX = center.x;
                        pingY = center.y;
                        pingZ = center.z;
                    }
                    
                    const size = Math.max(loc.width, loc.height, loc.depth);
                    socketRef.current.emit('ping_location', {
                        x: pingX,
                        y: pingY,
                        z: pingZ,
                        color: rhombusState.color || '#00ccff',
                        size: size,
                        battle_map_id: view === 'battle_map' && activeBattleMapData ? activeBattleMapData.locationId : null,
                        floor_index: view === 'battle_map' && activeBattleMapData && activeBattleMapData.currentFloorIndex !== undefined ? activeBattleMapData.currentFloorIndex : null
                    });
                }
              };

              // Show window if not admin OR if it's a rhombus that needs management OR just to view info
              if (selectedLocation && (!token || !showAdminPanel || canManage) && !isRhombus) {
                /**
                 * Buildings get the terminal window. The buttons are decided here, where the
                 * state they depend on lives, and handed over as a list: the window lays
                 * them out and knows nothing about shops, battle maps or the stream camera.
                 */
                const actions: BuildingAction[] = buildBuildingActions({
                  shopHere: shopsAvailable(gameSystem) && isShopIn(gameSystem, selectedLocation.building_type),
                  hasBattleMaps: currentLocBattleMaps.length > 0,
                  isAdmin,
                  systemHasVehicles: hasVehicles(gameSystem),
                }, {
                  location: selectedLocation,
                  userName,
                  emit: (event, payload) => socketRef.current?.emit(event, payload),
                  someoneEditing: isSomeoneEditing,
                  notify: setNotification,
                  words: (term, form, builtIn) => wordFor(gameSystem, term, form, builtIn),
                  open: {
                    shop: (loc) => setShopLocation(loc),
                    battleMap: (id) => enterBattleMap(id),
                    enemyVehicles: () => setIsEnemyVehiclesOpen(true),
                  },
                  ping: pingSelected,
                  broadcast: () => updateDirector({ cameraMode: 'director', target: computeBroadcastFraming(selectedLocation) }),
                });
                return (
                  <BuildingWindow
                    location={selectedLocation}
                    parts={locations.filter((l: any) => l.parent_id === selectedLocation.id)}
                    title={`SITE.EXE · ${isUserDefinedName(selectedLocation.name) ? selectedLocation.name : getStructLabel(selectedLocation)}`}
                    gameSystem={gameSystem}
                    pos={infoMoved ?? infoWindowAt({ width: window.innerWidth, height: window.innerHeight }, !!token && showAdminPanel)}
                    setPos={setInfoPanelPos}
                    onClose={() => setSelectedLocation(null)}
                    actions={actions}
                    isPrimaryAdmin={isAdmin && isPrimaryAdmin}
                    token={token}
                  />
                );
              }

              if (selectedBridge && (!token || !showAdminPanel)) {
                return (
                  <BridgeWindow
                    bridge={selectedBridge}
                    feetPerSquare={Number(globalSettings?.map_scale_multiplier) || 5}
                    gameSystem={gameSystem}
                    pos={infoMoved ?? infoWindowAt({ width: window.innerWidth, height: window.innerHeight }, !!token && showAdminPanel)}
                    setPos={setInfoPanelPos}
                    onClose={() => setSelectedBridge(null)}
                    onEnterBattleMap={currentLocBattleMaps.length > 0 ? () => enterBattleMap(battlePlaceOf(selectedBridge.id)) : undefined}
                    onPing={() => socketRef.current?.emit('ping_location', { ...bridgePing(selectedBridge), color: rhombusState.color || '#00ccff', battle_map_id: null, floor_index: null })}
                    onBroadcast={isAdmin ? () => updateDirector({ cameraMode: 'director', target: computeBroadcastFraming(bridgeShot(selectedBridge)) }) : undefined}
                    onRequestEdit={isAdmin ? undefined : () => askToEdit({
                      userName, someoneEditing: isSomeoneEditing, notify: setNotification,
                      emit: (event, payload) => socketRef.current?.emit(event, payload),
                    }, { bridgeId: selectedBridge.id }, selectedBridge.label)}
                    isPrimaryAdmin={isAdmin && isPrimaryAdmin}
                    token={token}
                  />
                );
              }

              if (selectedLocation && (!token || !showAdminPanel || canManage)) {
                /**
                 * Player and NPC tokens get the terminal window too. Every button below
                 * shows for exactly the people it showed for in the old window - the
                 * conditions are carried over one for one - and the window only lays them out.
                 */
                const isNpc = selectedLocation.shape === 'enemy_rhombus' || selectedLocation.shape === 'friendly_rhombus';
                const linked = tokenSheetLink?.location_id === selectedLocation.id;
                const sheetHere = linked && tokenSheetLink?.system === gameSystem;
                const template = getTemplate(gameSystem);
                const tiers = template.npcTiers;
                const canAttack = isLoggedIn && !isOwner;
                const attackingThis = attackPending?.targetId === selectedLocation.id;
                const canAddToInit = isAdmin && isNpc && initiativeOn && !!initiative.state
                  && !initiative.state.combatants.some((c: any) => c.id === `npc:${selectedLocation.id}`);
                // Who gets which button and folder, and what each button does, is in
                // tokenActions.ts, where all of it is tested; this hands over what they reach for.
                const viewer: TokenViewer = {
                  isAdmin, isPrimaryAdmin: isAdmin && isPrimaryAdmin, isOwner, isLoggedIn,
                  isPlayerToken: isPlayerRhombus, hasOwner: !!selectedLocation.owner,
                  sheetHere, linked, attackPending: !!attackPending, sheetCombat: hasSheetCombat(gameSystem), oneAttack: isCustomSystem(gameSystem),
                  canManage, hasRoster: vehicleRoster.hasVehicles, systemHasVehicles: hasVehicles(gameSystem), systemHasBank: bankOn, systemHasCombat: combatOn,
                  systemHasGive: giveAvailable(gameSystem),
                  hasBattleMaps: currentLocBattleMaps.length > 0,
                  controls: !isAdmin && controlsToken(selectedLocation, userName),
                };
                const tokenFolders = tokenView(viewer);
                const tokenActions: TerminalAction[] = buildTokenActions(viewer, {
                  location: selectedLocation,
                  authToken: token,
                  emit: (event, payload) => socketRef.current?.emit(event, payload),
                  fetch: (url, init) => fetch(url, init),
                  refreshLocations: fetchLocations,
                  sheetLink: linked && tokenSheetLink ? { sheet_id: tokenSheetLink.sheet_id, npc_label: tokenSheetLink.npc_label } : null,
                  tier: tiers && tiers.length > 0 ? (genTier || tiers[0].id) : undefined,
                  ...(isCustomSystem(gameSystem) ? { level: genLevel } : {}),
                  isOwner,
                  words: (term, form, builtIn) => wordFor(gameSystem, term, form, builtIn),
                  open: {
                    ownSheet: () => openSheet(true),
                    sheetForAttack: openSheetForAttack,
                    playerSheet: (owner) => setOpenPlayerSheetUser(owner),
                    npcSheet: (sheet) => setOpenNpcSheet(sheet),
                    controlledSheet: (npc) => setControlledNpc(npc),
                    editLocation: (loc) => { setIsEditModalOpen(true); setActiveEditLocation(loc); setEditData({ ...loc, name: loc.name || '', description: loc.description || '', npcs: loc.npcs || '', owner: loc.owner || '', baseWidth: loc.width, baseHeight: loc.height, baseDepth: loc.depth, isFavorite: !!loc.isFavorite, isDanger: !!loc.isDanger }); },
                    vehicles: () => setIsVehiclesOpen(true),
                    bank: (owner) => setAdminBankPlayer(owner),
                    give: (recipient) => { setGiveFor([recipient]); setIsGiveOpen(true); },
                    enemyVehicles: () => setIsEnemyVehiclesOpen(true),
                    battleMap: (id) => enterBattleMap(id),
                  },
                  ping: pingSelected,
                  broadcast: () => updateDirector({ cameraMode: 'director', target: computeBroadcastFraming(selectedLocation) }),
                  clearSelection: () => setSelectedLocation(null),
                });

                const defLabel = template.tokenDefense?.label ?? 'AC';
                // The live row, as its sheet can move it while this is open.
                const guarded = locations.find((l) => l.id === selectedLocation.id) ?? selectedLocation;
                const defense = { label: defLabel, melee: guarded.melee_ac ?? 10, ranged: guarded.ranged_ac ?? null, own: tokenDefense };
                // Health reads the live row, not the snapshot taken on click. A player who has
                // never placed a token is shown one with id -1; theirs is found by owner.
                const liveToken = selectedLocation.id !== -1
                  ? locations.find((l: any) => l.id === selectedLocation.id) ?? null
                  : locations.find((l: any) => l.shape === 'rhombus' && l.owner === selectedLocation.owner) ?? null;
                const healthPanel = tokenFolders.health === 'edit'
                  ? (
                    <HitPointsPanel
                      target={liveToken}
                      token={token || playerToken || ''}
                      refreshLocations={fetchLocations}
                      gameSystem={gameSystem}
                      socket={socketRef.current}
                      gm={isAdmin}
                      // Who may help a token down (8c4b2), for the GM's STABILIZE.
                      helpers={isAdmin ? stabilizeHelpers(locations, liveToken) : undefined}
                      onCreate={selectedLocation.id === -1 && selectedLocation.owner
                        ? () => createPlayerTokenRow({ fetch: (url, init) => fetch(url, init), authToken: token, refreshLocations: fetchLocations }, selectedLocation.owner as string)
                        : undefined}
                    />
                  )
                  : (liveToken
                    ? <HealthReviewPanel location={liveToken} socket={socketRef.current} gameSystem={gameSystem} onRolled={() => setIsDiceTrayOpen(true)} authToken={token || playerToken || undefined} />
                    : <div style={{ opacity: 0.7 }}>NO VITALS · NOT ON THE MAP</div>);
                return (
                  <TokenWindow
                    gameSystem={gameSystem}
                    location={selectedLocation}
                    title={`ID.EXE · ${tokenSheetLink?.sheet_name || selectedLocation.name || (selectedLocation.shape === 'enemy_rhombus' ? 'UNKNOWN_HOSTILE' : selectedLocation.shape === 'friendly_rhombus' ? 'UNKNOWN_FRIENDLY' : 'UNTAGGED')}`}
                    pos={infoMoved ?? infoWindowAt({ width: window.innerWidth, height: window.innerHeight }, !!token && showAdminPanel)}
                    setPos={setInfoPanelPos}
                    onClose={() => setSelectedLocation(null)}
                    titleControls={
                      selectedLocation.shape === 'rhombus' && selectedLocation.owner
                        ? (
                          <VehicleBadgeButton
                            // selectedLocation is a snapshot taken when the token was
                            // clicked, so it still says "in a vehicle" after getting out.
                            // The live row carries the state the server just recomputed.
                            vehicle={parseVehicleState(
                              (locations.find((l: any) => l.id === selectedLocation.id) ?? selectedLocation).vehicle_state
                            )}
                            occupant={selectedLocation.owner}
                            userName={userName}
                            isAdmin={isAdmin}
                            onDisembark={(occupant) => socketRef.current?.emit('seatOut', { occupant })}
                            compact
                          />
                        )
                        : undefined
                    }
                    // An NPC's portrait only ever comes through its sheet link, silhouette and
                    // all, so a hidden face is never shown by another route. A player's is
                    // public - it is on their ID card.
                    portrait={isNpc
                      ? (tokenSheetLink?.portrait_url ? { src: tokenSheetLink.portrait_url, crop: tokenSheetLink.portrait_crop, silhouette: Number(tokenSheetLink.portrait_shadow_filter ?? 0) !== 0 } : null)
                      // A player's from the token list as it is now, not as it was when clicked (2026-12-18: a new picture never showed).
                      : ((l) => (l.portrait_url ? { src: l.portrait_url, crop: l.portrait_crop, silhouette: false } : null))(locations.find((l) => l.id === selectedLocation.id) ?? selectedLocation)}
                    description={tokenSheetLink?.sheet_description || selectedLocation.description || ''}
                    actions={tokenActions}
                    operator={isPlayerRhombus && selectedLocation.owner ? selectedLocation.owner : null}
                    socket={socketRef.current}
                    health={healthPanel}
                    // AC or DV: the GM edits it under HEALTH; the owner reads theirs in QUICK
                    // ACTIONS; other players never see it.
                    gmHealth={tokenFolders.gmSections
                      ? {
                        defense,
                        onSaveDefense: async (meleeVal, rangedVal) => {
                          const loc = selectedLocation;
                          // Its sheet's (2026-12-28): typed over, the difference kept; left blank, the sheet's.
                          if (tokenDefense) await setDefense(loc.id, meleeVal === null ? { sheet: true } : { melee: meleeVal, ranged: rangedVal });
                          else await fetch(`/api/locations/${loc.id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` }, body: JSON.stringify({ ...loc, melee_ac: meleeVal, ranged_ac: rangedVal }) });
                          fetchLocations();
                          // selectedLocation is a snapshot - refresh it so the new values show immediately
                          setSelectedLocation((prev: any) => prev && prev.id === loc.id ? { ...prev, melee_ac: meleeVal, ranged_ac: rangedVal } : prev);
                        },
                        onDefenseBack: async () => { await setDefense(selectedLocation.id, { sheet: true }); fetchLocations(); },
                        onAddToInit: canAddToInit
                          ? (score: number) => {
                            const npcName = selectedLocation.name || (selectedLocation.shape === 'enemy_rhombus' ? `ENEMY_${selectedLocation.id}` : `FRIENDLY_${selectedLocation.id}`);
                            initiative.submitRoll({
                              id: `npc:${selectedLocation.id}`,
                              name: npcName,
                              ...npcInitiativePortrait(selectedLocation.portrait_url, selectedLocation.portrait_shadow_filter, selectedLocation.portrait_crop),
                              score,
                              breakdown: `MANUAL(${score}) = ${score}`,
                              diceResults: {},
                              isNpc: true,
                              isFriendly: selectedLocation.shape === 'friendly_rhombus',
                              floorIndex: activeBattleMapData?.currentFloorIndex,
                            });
                          }
                          : undefined,
                      }
                      : undefined}
                    quickActions={tokenFolders.quickActions
                      ? <QuickActions socket={socketRef.current} userName={userName} defense={defense} onRolled={() => setIsDiceTrayOpen(true)} system={gameSystem} />
                      : undefined}
                    attackStatus={!canAttack ? null
                      : attackingThis
                        ? (hasSheetCombat(gameSystem)
                          ? 'SELECT_WEAPON — DICE_ROLLER'
                          : <>AWAITING_ROLL — {isCustomSystem(gameSystem) ? 'ATTACK' : attackPending!.attackType.toUpperCase()}{token ? ` vs ${defLabel} ${attackPending!.ac}` : ''}</>)
                        : attackPending ? `Attack in progress vs ${attackPending.targetName}` : null}
                    gmNotesToken={tokenFolders.gmNotes ? token : undefined}
                    folderRequest={tokenFolderRequest}
                    tierPicker={isAdmin && isNpc && !sheetHere && tiers && tiers.length > 0
                      ? { tiers, value: genTier, onChange: setGenTier, ...(isCustomSystem(gameSystem) ? { level: genLevel, onLevelChange: setGenLevel } : {}) }
                      : undefined}
                  />
                );
              }
              return null;
            })()}
            <div className="bottom-bar"><p>{token ? 'EDITOR_ACTIVE // USE GIZMO TO MANIPULATE DATA_POINT' : <StatusBarText />}</p></div>
          </div>}
            <NpcDropWords into={npcMapDrop.words} />
            <MapLoadingSign load={mapLoad} onTryAgain={tryMapAgain} />
            <Canvas shadows frameloop="always" style={mapLoad ? { pointerEvents: 'none' } : undefined} {...npcMapDrop.zone} onPointerDown={() => { if (!rhombusState.active) setActiveSidebarMenu('none'); }} onPointerMissed={() => {}}>
              <StreamerVisibilityContext.Provider value={IS_SPECTATOR ? directorState.visibility : ALL_VISIBLE}>
            <CursorPingListener socket={socketRef.current} view={view} activeBattleMapData={activeBattleMapData} pingColor={rhombusState.color || '#00ccff'} />
            <MeasurementTool measureMode={measureMode} socket={socketRef.current} view={view} activeBattleMapData={activeBattleMapData} mapScaleMultiplier={view === 'battle_map'
              ? mapScale(activeBattleMapData && battlePlace(activeBattleMapData.locationId, locations, bridges)?.scales, activeBattleMapData?.currentFloorIndex || 0)
              : (globalSettings?.map_scale_multiplier || 5)} color={rhombusState.color || '#00ff00'} userName={userName} system={gameSystem} />
            <MeasurementVisualizer socket={socketRef.current} view={view} activeBattleMapData={activeBattleMapData} userName={userName} system={gameSystem} />
            {view === 'battle_map' && IS_SPECTATOR && (
              <SpectatorBattleMapRig socket={socketRef.current} cameraMode={directorState.cameraMode} letterbox={directorState.letterbox} />
            )}
            {view === 'battle_map' && !IS_SPECTATOR && token !== '' && (
              <AdminBattleMapBroadcaster socket={socketRef.current} enabled={spectatorCount > 0} />
            )}
            <MapDrawnRef into={npcMapDrop.drawn} decks={view === 'battle_map' ? null : decks} />
            {view === 'battle_map' ? (
              activeBattleMapData && activeBattleMapData.maps[activeBattleMapData.currentFloorIndex] && (
                <BattleMapScene
                  measureMode={measureMode}
                  controlsRef={controlsRef}
                  wholeMap={cameraTarget}
                  onWholeMap={stopZoom}
                  mapUrl={activeBattleMapData.maps[activeBattleMapData.currentFloorIndex].image_url} 
                  onMapClick={(pos: any) => {
                    if (isDeployingEnemy && userName) {
                      const newRhombus = {
                          name: 'NEW ENEMY',
                          description: '',
                          x: pos.x, y: 0.1, z: pos.z,
                          width: 4, height: 4, depth: 4,
                          shape: 'enemy_rhombus',
                          color: 'var(--danger)',
                          owner: userName,
                          isDanger: false,
                          isFavorite: false,
                          npcs: '',
                          battle_map_id: activeBattleMapData?.locationId || null,
                          floor_index: activeBattleMapData?.currentFloorIndex !== undefined ? activeBattleMapData.currentFloorIndex : null
                      };
                      fetch('/api/locations', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                          body: JSON.stringify(newRhombus)
                      }).then(() => {
                          fetchLocations();
                          setIsDeployingEnemy(false);
                      });
                    } else if (isDeployingFriendly && userName) {
                      const newRhombus = {
                          name: 'NEW FRIENDLY',
                          description: '',
                          x: pos.x, y: 0.1, z: pos.z,
                          width: 4, height: 4, depth: 4,
                          shape: 'friendly_rhombus',
                          color: '#00ccff',
                          owner: userName,
                          isDanger: false,
                          isFavorite: false,
                          npcs: '',
                          battle_map_id: activeBattleMapData?.locationId || null,
                          floor_index: activeBattleMapData?.currentFloorIndex !== undefined ? activeBattleMapData.currentFloorIndex : null
                      };
                      fetch('/api/locations', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                          body: JSON.stringify(newRhombus)
                      }).then(() => {
                          fetchLocations();
                          setIsDeployingFriendly(false);
                      });
                    } else if (rhombusState?.active && userName) {
                      const existing = locations.find((l: any) => l.shape === 'rhombus' && l.owner === userName);
                      const newRhombus = {
                          name: rhombusState.name || '',
                          description: rhombusState.description || '',
                          x: pos.x, y: 0.1, z: pos.z,
                          width: 3.75, height: 3.75, depth: 3.75,
                          shape: 'rhombus',
                          color: rhombusState.color,
                          owner: userName,
                          ...resolveDeployHealth(existing, rhombusState),
                          battle_map_id: activeBattleMapData?.locationId || null,
                          floor_index: activeBattleMapData?.currentFloorIndex !== undefined ? activeBattleMapData.currentFloorIndex : null
                      };
                      if (existing) {
                          fetch(`/api/locations/${existing.id}`, {
                              method: 'PUT',
                              headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token || playerToken}` },
                              body: JSON.stringify(newRhombus)
                          }).then(() => {
                              fetchLocations();
                              setRhombusState((prev: any) => ({ ...prev, active: false }));
                          });
                      } else {
                          fetch('/api/locations', {
                              method: 'POST',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify(newRhombus)
                          }).then(() => {
                              fetchLocations();
                              setRhombusState((prev: any) => ({ ...prev, active: false }));
                          });
                      }
                    }
                  }}
                />
              )
            ) : (
              <>
                <PerspectiveCamera makeDefault name={CITY_CAMERA} position={[0, 200, 250]} far={reach.see} />
            <RenderDistanceLimit reach={reach} background={THEMES[currentTheme].background} />
            {!walking && <SteadyDepth room={mapRoom} />}
            <CameraControls ref={controlsRef} makeDefault enabled={!isDragging && !measureMode && !IS_SPECTATOR && !walking} {...CITY_CONTROLS} maxDistance={reach.zoomOut} />
            {!IS_SPECTATOR && !walking && <AboveGround />}
            {!IS_SPECTATOR && !walking && <KeepView keptRef={cityView} />}
            {walking && <CameraOnFoot from={onFoot} token={myToken.id} socket={socketRef.current} onEnd={endWalk} dragging={isDragging}
              onMoved={(way) => sendTokenPath(socketRef.current, myToken.id, way)} decks={decks} water={waterBodies}
              blocks={[...renderLists.simple, ...renderLists.interactive.flatMap((of) => [of.loc, ...of.children])]} />}
            {IS_SPECTATOR && <SpectatorCameraRig socket={socketRef.current} controlsRef={controlsRef} directorState={directorState} />}
            {!IS_SPECTATOR && token !== '' && <AdminCameraBroadcaster socket={socketRef.current} enabled={directorState.cameraMode === 'mirror' && spectatorCount > 0 && !walking} />}
            <OverlapChecker locations={locations} setOverlapIds={setOverlapIds} />
            <GlobalCameraCapture />
            {!IS_SPECTATOR && !walking && <CursorPivotControls onTakeOver={stopZoom} />}
            <KeyboardPan active={keyboardPanOn({ spectator: IS_SPECTATOR }) && !walking} onTakeOver={stopZoom} />
            <color attach="background" args={[THEMES[currentTheme].background]} />
            {/* @ts-ignore */}
            {isPlantingTrees && (
                <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} onPointerDown={handleTreePlantClick}>
                    <planeGeometry args={[10000, 10000]} />
                    <meshBasicMaterial visible={false} />
                </mesh>
            )}
            <GroundGrid sectionColor={THEMES[currentTheme].gridSection} cellColor={THEMES[currentTheme].gridCell} fade={reach.grid} />
            {token !== '' && (
              <group name="city-ref-lines" position={[0, 0.01, 0]}>
                {/* Center Lines (Blue) */}
                <mesh position={[0, 0, 0]} raycast={() => null}>
                  <boxGeometry args={[0.2, 0.01, 2 * reach.grid]} />
                  <meshBasicMaterial color="#0044ff" transparent opacity={0.6} />
                </mesh>
                <mesh position={[0, 0, 0]} raycast={() => null}>
                  <boxGeometry args={[2 * reach.grid, 0.01, 0.2]} />
                  <meshBasicMaterial color="#0044ff" transparent opacity={0.6} />
                </mesh>

                {/* Bifurcating Lines (White) */}
                <mesh position={[0, 0, 0]} rotation={[0, Math.PI / 4, 0]} raycast={() => null}>
                  <boxGeometry args={[0.1, 0.01, 2 * reach.grid]} />
                  <meshBasicMaterial color="#ffffff" transparent opacity={0.4} />
                </mesh>
                <mesh position={[0, 0, 0]} rotation={[0, -Math.PI / 4, 0]} raycast={() => null}>
                  <boxGeometry args={[0.1, 0.01, 2 * reach.grid]} />
                  <meshBasicMaterial color="#ffffff" transparent opacity={0.4} />
                </mesh>
              </group>
            )}
            <CameraController target={cameraTarget} onComplete={() => { setCameraTarget(null); setShowZoomComplete(true); setTimeout(() => setShowZoomComplete(false), 3000); }} />
            {(!IS_SPECTATOR || directorState.visibility.showRoads) && (
              <>
                {view === 'purge_roads'
                  ? <RoadEraser roads={roads} overpasses={overpasses} token={token} eraseMode={roadEraseMode} refreshRoads={fetchRoads} refreshOverpasses={fetchOverpasses} />
                  : <Roads streets={preview.streets} alleys={groupedLocations.alleys} />
                }
                {/* Its cars know only the roads that are there, not the shapes being tried. */}
                {traffic !== 'OFF' && !shaped && <GhostTraffic roads={roads} overpasses={overpasses} buildings={locations} level={traffic} />}
                <Overpasses overpasses={shownOverpasses} roads={roads} sidewalks={renderSidewalks} hidden={preview.hidden}
                  bridges={bridges} selectedId={selectedBridge?.id} onSelect={bridgesClickable ? handleBridgeClick : undefined} isDragging={isDragging} />
                {bridges.filter(b => isFightingAt(activeUsers, battlePlaceOf(b.id))).map(b => <BattleSwords key={b.id} position={[b.middle.x, b.box.height + 2, b.middle.z]} />)}
                {renderSidewalks && <Sidewalks streets={preview.streets} />}
                {streetLights && <StreetLights roads={roads} streets={streets} overpasses={shownOverpasses} water={waterBodies} locations={locations} density={lightDensity} glow={groundGlow} />}
                {renderSignage && <AutoSignage locations={locations} roads={roads} density={signageDensity} banners={bigBanners} moving={movingSigns && !isSignArtOpen} glow={groundGlow} lines={lightLines} art={signArt} />}
              </>
            )}
            <Signs
              signs={signs}
              remoteFonts={remoteFonts}
              selectedId={isAdmin ? selectedSignId : null}
              onSelect={isAdmin ? setSelectedSignId : undefined}
              onMeshRef={isAdmin ? setSignMesh : undefined}
            />
            {view === 'draw_roads' && (roadLayerMode === 'road' || shaping) && <OpenEnds overpasses={overpasses} drawn={drawnRoads} roads={stamped?.roadsNow ?? roads} highways={shaping && (overpassKind === 'HIGHWAY' || !!stamped)} streets={dotted} />}
            {(rampShapes.rings.length > 0 || rampShapes.held || shaped) && <RampRings shapes={rampShapes} buildings={locations} />}
            {roadLayerMode === 'overpass' && (roadTrail.length > 0 || shaped) && (
              <OverpassPreview
                drawn={preview.drawn}
                overpasses={preview.overpasses}
                trail={roadTrail}
                height={overpassHeight}
                width={drawingRoadWidth}
                rampLength={overpassRampLength}
                rampLengthStart={overpassSplitRamps ? overpassRampLengthStart : undefined}
                rampLengthEnd={overpassSplitRamps ? overpassRampLengthEnd : undefined}
                roads={roads}
              />
            )}
            <WaterBodies waterBodies={waterBodies} overpasses={overpasses} locations={locations} />
            {isAdmin && (
              <MapExportController
                locations={locations as any}
                roads={roads as any}
                waterBodies={waterBodies as any}
                overpasses={overpasses as any}
                onReady={setMapExportApi}
              />
            )}
            <DistrictInteractions decks={decks} view={view} locations={locations} onSelectionChange={(data: any) => { if (view === 'city_gen') { setRoadSelectionBounds(data); } else if (view === 'district' && assigningDistrict) { setDistrictSelection(prev => [...new Set([...prev, ...data])]); } else if (isBatchSelecting) { setSelectedIds(prev => [...new Set([...prev, ...data])]); } }} roadTrail={roadTrail} setRoadTrail={setRoadTrail} onRoadDrawing={setIsRoadDrawing} waterTrail={waterTrail} setWaterTrail={setWaterTrail} onWaterDrawEnd={handleWaterDrawn} roadDrawMode={roadDrawMode} snapToGrid={snapToGrid} drawingRoadWidth={drawingRoadWidth} isBatchSelecting={isBatchSelecting} setSelectedIds={setSelectedIds} rhombusState={rhombusState} setRhombusState={setRhombusState} userName={userName} refreshLocations={fetchLocations} token={token || playerToken} roadLayerMode={roadLayerMode} cityGenDrawMode={cityGenDrawMode} genBoundaryTrail={genBoundaryTrail} setGenBoundaryTrail={setGenBoundaryTrail} onBoundaryDrawEnd={(pts: any[]) => setGenBoundaryTrail(pts)} lookingAround={lookingAround} cityArea={cityArea} />
            {view === 'city_gen' && lookingAround && cityArea && <CityAreaOutline points={cityArea} />}
            {roadSelectionBounds && view === 'city_gen' && !lookingAround && cityGenDrawMode !== 'draw' && (
              <mesh position={[(roadSelectionBounds.min.x + roadSelectionBounds.max.x) / 2, 0.02, (roadSelectionBounds.min.z + roadSelectionBounds.max.z) / 2]}>
                <boxGeometry args={[Math.abs(roadSelectionBounds.max.x - roadSelectionBounds.min.x), 0.05, Math.abs(roadSelectionBounds.max.z - roadSelectionBounds.min.z)]} />
                <meshBasicMaterial color={THEMES[currentTheme].highlight} wireframe transparent opacity={0.3} />
              </mesh>
            )}
<InstancedBuildings meshLines={renderMeshLines} buildings={renderLists.simple} onSelect={handleBuildingClick} isDragging={isDragging} />
            {renderLists.interactive.map(({ loc, children, isSelected, isBatchSelected, isOverlapped }: any) => (
              <Building key={loc.id} meshLines={renderMeshLines} location={loc} children={children} onClick={() => handleBuildingClick(loc)} isSelected={isSelected} isBatchSelected={isBatchSelected} isOverlapped={isOverlapped} isHidden={!!loc.is_hidden} setTargetObject={setTargetObject} editMeshRef={editMeshRef} token={token} userName={userName} refreshLocations={fetchLocations} setIsDragging={setIsDragging} isDragging={isDragging} socket={socketRef.current} activeUsers={activeUsers} />
            ))}
            </>
            )}
            {/* Attack animations — rendered in both world and battle map views (shared coordinate space) */}
            <AttackAnimations animations={attackAnimations} onComplete={(id) => setAttackAnimations(prev => prev.filter(a => a.id !== id))} />
            {/* Ping Effects */}
            {activePings.filter(ping => {
                const currentBattleMapId = view === 'battle_map' && activeBattleMapData ? activeBattleMapData.locationId : null;
                const currentFloorIndex = view === 'battle_map' && activeBattleMapData && activeBattleMapData.currentFloorIndex !== undefined ? activeBattleMapData.currentFloorIndex : null;
                // Strict comparison to ensure null === null or 1 === 1
                return Number(ping.battle_map_id) === Number(currentBattleMapId) && Number(ping.floor_index) === Number(currentFloorIndex);
            }).map(ping => (
                <PingEffect key={ping.id} position={[ping.x, ping.y !== undefined ? ping.y : 0.5, ping.z]} color={ping.color} size={ping.size ?? 1} />
            ))}
            
            {/* Grouped so a map export can hide every token as a unit — hiding the
                group also drops their point-lights, which keeps the export evenly lit
                instead of carrying a coloured hotspot wherever a token stood. */}
            <group name="city-tokens">
            {/* Dedicated Player Rhombus Rendering */}
            {tokenRows.filter(l => l.shape === 'rhombus' && !(onFoot && l.id === myToken?.id) && (
                (view === 'battle_map' && activeBattleMapData && Number(l.battle_map_id) === Number(activeBattleMapData.locationId) && Number(l.floor_index) === Number(activeBattleMapData.currentFloorIndex)) ||
                (view !== 'battle_map' && l.battle_map_id == null)
            )).map(loc => (
              <PlayerRhombus key={loc.id} look={tokenLook} decks={decks} gameSystem={gameSystem} location={loc} onClick={() => handleBuildingClick(loc)} isSelected={selectedLocation?.id === loc.id} setTargetObject={setTargetObject} token={token} userName={userName} refreshLocations={fetchLocations} setIsDragging={setIsDragging} socket={socketRef.current} activeUsers={activeUsers} roads={roads} isBattleMap={view === 'battle_map'} measureMode={measureMode} healthBars={healthBarsShown(globalSettings)} conditionsOn={tokenConditionsShown(globalSettings)} waitingHit={waitingTokens.has(loc.id)} onWaitingHit={() => openHealthAt(loc)} />
            ))}
            {/* Dedicated Enemy Rhombus Rendering */}
            {tokenRows.filter(l => l.shape === 'enemy_rhombus' && (
                (view === 'battle_map' && activeBattleMapData && Number(l.battle_map_id) === Number(activeBattleMapData.locationId) && Number(l.floor_index) === Number(activeBattleMapData.currentFloorIndex)) ||
                (view !== 'battle_map' && l.battle_map_id == null)
            )).map(loc => (
              <EnemyRhombus key={loc.id} look={tokenLook} decks={decks} gameSystem={gameSystem} location={loc} onClick={() => handleBuildingClick(loc)} isSelected={selectedLocation?.id === loc.id} setTargetObject={setTargetObject} token={token} refreshLocations={fetchLocations} setIsDragging={setIsDragging} socket={socketRef.current} roads={roads} isBattleMap={view === 'battle_map'} measureMode={measureMode} healthBars={healthBarsShown(globalSettings)} conditionsOn={tokenConditionsShown(globalSettings)} waitingHit={waitingTokens.has(loc.id)} onWaitingHit={() => openHealthAt(loc)} />
            ))}
            {/* Dedicated Friendly NPC Rendering */}
            {tokenRows.filter(l => l.shape === 'friendly_rhombus' && (
                (view === 'battle_map' && activeBattleMapData && Number(l.battle_map_id) === Number(activeBattleMapData.locationId) && Number(l.floor_index) === Number(activeBattleMapData.currentFloorIndex)) ||
                (view !== 'battle_map' && l.battle_map_id == null)
            )).map(loc => (
              <FriendlyRhombus key={loc.id} look={tokenLook} decks={decks} gameSystem={gameSystem} location={loc} onClick={() => handleBuildingClick(loc)} isSelected={selectedLocation?.id === loc.id} setTargetObject={setTargetObject} token={token} userName={userName} refreshLocations={fetchLocations} setIsDragging={setIsDragging} socket={socketRef.current} roads={roads} isBattleMap={view === 'battle_map'} measureMode={measureMode} healthBars={healthBarsShown(globalSettings)} conditionsOn={tokenConditionsShown(globalSettings)} waitingHit={waitingTokens.has(loc.id)} onWaitingHit={() => openHealthAt(loc)} />
            ))}
            </group>
            {token && view === 'editor' && !editId && (
              <group ref={(group) => { if (group && targetObject !== group) { setTargetObject(group); editMeshRef.current = group; } }} position={[editData.x, editData.y, editData.z]}>
                {editorGenParts.length > 0 ? (
                  <>
                    {editorGenType === 'SLUMS' && (
                      <mesh position={[0, 0.1, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                        <circleGeometry args={[Math.max(editData.width, editData.depth) * 0.8, 32]} />
                        <meshBasicMaterial color={THEMES[currentTheme].primary} transparent opacity={0.3} wireframe />
                      </mesh>
                    )}
                    {editorGenParts.map((b, i) => {
                      const renderGenGeometry = () => {
                        if (editorGenType === 'ARCHITECTURE') return renderBaseGeometry(b.shape, b.polyCount);
                        switch (b.shape) { case 'none': return <boxGeometry args={[0.001, 0.001, 0.001]} />; case 'cylinder': return <cylinderGeometry args={[0.5, 0.5, 1, 5]} />; case 'sphere': return <sphereGeometry args={[0.5, 6, 6]} />; case 'pyramid': return <cylinderGeometry args={[0, 0.5, 1, 4]} />; default: return <boxGeometry args={[1, 1, 1]} />; } };
                      return (
                        <mesh key={i} userData={{ id: b.id }} position={[b.x, b.y + (b.height / 2), b.z]} scale={[b.width, b.height, b.depth]} rotation={new THREE.Euler(b.rotation_x || 0, b.rotation || 0, b.rotation_z || 0, 'YXZ')}>
                          {renderGenGeometry()}
                          <meshBasicMaterial color={structureColor(b.color, null, THEMES[currentTheme].primary)} wireframe />
                        </mesh>
                      );
                    })}
                  </>
                ) : editData.shape === 'enemy_rhombus' || editData.shape === 'friendly_rhombus' ? (
                  <TokenPreview enemy={editData.shape === 'enemy_rhombus'} width={editData.width} height={editData.height} depth={editData.depth} decks={decks} />
                ) : (
                  <mesh position={[0, editData.height / 2, 0]} scale={[editData.width, editData.height, editData.depth]}>
                    {renderBaseGeometry(editData.shape, editData.polyCount || 5)}
                    <meshBasicMaterial color={THEMES[currentTheme].primary} wireframe />
                  </mesh>
                )}
              </group>
            )}
            {/* @ts-ignore */}
            {token && (view === 'editor' || view === 'generator') && targetObject && <TransformControls object={targetObject} mode={view === 'generator' ? 'translate' : transformMode} translationSnap={snapToGrid ? 1 : null} rotationSnap={snapRotation ? Math.PI / 18 : null} onDraggingChanged={(e: any) => setIsDragging(e.value)} />}
            {/* @ts-ignore */}
            {token && isAdmin && signMesh && signTransformActive && !targetObject && <TransformControls object={signMesh} mode={signTransformMode} />}
            {token && view === 'generator' && (
              <group ref={(group) => { 
                  if (group) {
                      if (targetObject && !targetObject.isObject3D) {
                          group.position.copy(targetObject.position);
                      }
                      genGroupRef.current = group; 
                      if (targetObject !== group) setTargetObject(group); 
                  }
              }}>
                  {blockBuildings.length > 0 ? (
                    blockBuildings.map((b, i) => {
                      const renderGenGeometry = () => { switch (b.shape) { case 'none': return <boxGeometry args={[0.001, 0.001, 0.001]} />; case 'cylinder': return <cylinderGeometry args={[0.5, 0.5, 1, 5]} />; case 'sphere': return <sphereGeometry args={[0.5, 6, 6]} />; default: return <boxGeometry args={[1, 1, 1]} />; } };
                      return ( <mesh key={i} position={[b.x, b.y + (b.height / 2), b.z]} scale={[b.width, b.height, b.depth]}>{renderGenGeometry()}<meshBasicMaterial color="#ff00ff" wireframe /></mesh> );
                    })
                  ) : ( <mesh position={[0, 0, 0]}><boxGeometry args={[2, 4, 2]} /><meshBasicMaterial color="#ffff00" wireframe /></mesh> )}
                </group>
            )}
            <ambientLight intensity={0.5} />
              </StreamerVisibilityContext.Provider>
            </Canvas>
        {IS_SPECTATOR && <StreamerOverlay socket={socketRef.current} directorState={directorState} selectedLocation={selectedLocation} bridge={selectedBridge} gameSystem={gameSystem} battleMapLabel={view === 'battle_map' && activeBattleMapData ? activeBattleMapData.maps[activeBattleMapData.currentFloorIndex]?.designation : null} />}
        </>
      )}
    </div>
    </TextSizeContext.Provider>
    </ThemeContext.Provider>
  );
}

export default App;





