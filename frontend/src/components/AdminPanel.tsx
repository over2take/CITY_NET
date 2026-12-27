import { uploadCityLocations } from '../cityGen/uploadCityLocations';
import { alleyDefaults } from '../cityGen/v2/blocks/alleyDetails';
import { resolveDetails, spotsChosen } from '../cityGen/v2/details/detailSettings';
import { areaAround } from '../cityGen/v2/roads/waterfront';
import { CityResults } from './CityResults';
import type { PlacementRow } from '../cityGen/v2/details/placementReport';
import { CityDetailControls, CityDetailReview, RectangleSize } from './CityDetailControls';
import { loadCampusModels, savedRoles } from '../utils/campusLibrary';
import { newChange } from '../utils/oneChange';
import { smoothWater } from '../utils/waterShapes';
import { CampusModels, StructureRegistration } from './CampusModels';
import { alleyPavement, pavedPassage } from '../cityGen/v2/blocks/alleys';
import { architectureCatalog } from '../cityGen/architectureCatalog';
import { designType, siteCatalog } from '../cityGen/v2/sites/siteCatalog';
import { boundsOf, stretched } from '../cityGen/v2/sites/partSizes';
import { architectureParts } from '../cityGen/architecture';
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { themeRoot } from '../utils/themeRoot';
import { viewCenterOf } from '../utils/viewCenter';
import { areaPoints } from '../utils/cityArea';
import { BUILDING_TYPES, shopsAvailable, cataloguesAvailable, giveAvailable, isShopIn, typeLabel, typeOn, ownShopsIn, buildingTypeIn } from '../data/buildingTypes';
import { EmptyShopSteps } from './EmptyShopSteps';
import { SystemPicker } from './SystemPicker';
import type { PickerSystem } from './systemPickerRules';
import { BuildingExtrasEditor, type BuildingExtrasHandle } from './BuildingExtrasEditor';
import { OVERDRAFT_RULE, BUYBACK_SETTING, DEFAULT_BUYBACK_PCT } from '../data/shopRules';
import { xpAvailable } from './XpWindow';
import { createPortal } from 'react-dom';
import * as THREE from 'three';
import { isUserDefinedName, getStructLabel } from '../utils/locationHelpers';
import { requestedPlace } from '../utils/editRequests';
import { storedRotationOf } from '../utils/rotation';
import { consolidateRoads } from '../utils/roadHelpers';
import { joinDrawn } from '../utils/joinedStreets';
import { generateThemedBuildingsForPlot } from './Buildings';
import { generateCityChunked, SpatialGrid, seededRng, seedFrom, countGeneratedInRegion, makeRegionTest, type CityDetails, type SectionType, type OverpassDensity, type LayoutType, type WaterType, type RoundaboutDensity } from '../cityGen';

/** Street layouts offered in the generator, with what each one reads as. */
const LAYOUT_GROUPS: { label: string; options: { value: LayoutType; label: string }[] }[] = [
  { label: 'Legacy', options: [
    { value: 'BSP', label: 'ORGANIC — IRREGULAR BLOCKS (DEFAULT)' },
    { value: 'GRID', label: 'GRID — PLANNED, SQUARE BLOCKS' },
    { value: 'SUPERBLOCK', label: 'SUPERBLOCK — TOWER IN PARK' },
    { value: 'RING', label: 'RING — BELTWAYS AND SPOKES' },
    { value: 'VORONOI', label: 'ORGANIC_CELLS — GREW, NOT PLANNED' },
    { value: 'PERIMETER', label: 'DOWNTOWN — DENSE BLOCKS, STREET WALL' },
  ] },
  { label: '2.0', options: [
    { value: 'METROPOLIS', label: 'METROPOLIS — MIXED BLOCKS & BOULEVARDS' },
  ] },
];

/**
 * Water to generate. NONE is the default and the off switch — the selector doubles as
 * the disable, rather than a checkbox that could disagree with it.
 */
const WATER_OPTIONS: { value: WaterType; label: string }[] = [
  { value: 'NONE', label: 'NONE — DRAW YOUR OWN (DEFAULT)' },
  { value: 'RIVER', label: 'RIVER — DIVIDES THE CITY, BRIDGES IT' },
  { value: 'COAST', label: 'COAST — WATERFRONT ON ONE EDGE' },
  { value: 'LAKE', label: 'LAKE — AN OBSTACLE INSIDE IT' },
];
import type { BankSoundKey } from './BankWindows';
import { playCashRegister, playWompWomp, playCalibration, playProudFanfare, playHighRollerSound, CurrencyIcon } from './BankWindows';
import { SignEditor, type SignData } from '../modules/signs';
import { BUILTIN_FONTS, type RemoteFont } from '../utils/fontLoader';

// ─── Custom Signs view ───────────────────────────────────────────────────────

import { PNG_EXPORT_PRESETS, DEFAULT_PNG_EXPORT_WIDTH } from '../utils/mapExportBounds';
import { RECORD_DURATIONS, MAX_RECORD_SECONDS } from '../hooks/useMapExport';
import { parseGrant, describeGrant, isToken } from '../utils/tokenControl';
import { useWords, asLabel, type WordLookup } from '../sheets/words';
import { useParts, partOn, type PartLookup } from '../sheets/parts';
import { currenciesFor, isUploadedIcon, BUILT_IN_ICONS, type Currency } from '../sheets/currencies';
import { useCustomTemplate, refreshCustomTemplate, isCustomSystem, customTemplate } from '../sheets/customTemplates';
import { TokenSwitches } from './TokenSwitches';
import { TrafficSwitch } from './TrafficSwitch';
import { LightSettings } from './LightSettings';
import { OnOff, SignSwitches } from './SignSwitches';
import { CharacterSwitching } from './CharacterSwitching';
import { switchRules, choiceRules, builtInChoiceRules, type ChoiceRule } from '../sheets/tableSwitches';
import { getTemplate } from '../sheets';
import { useHouseRules, changedRules } from '../sheets/houseRules';
import { systemsApi } from '../sheets/systemsApi';
import type { HouseRuleState } from '../sheets/types';
import { TableConditionsPanel } from './TableConditionsPanel';
import { BridgeEditor } from './BridgeEditor';
import { BattleMapsButton } from './BattleMarks';
import { battlePlace, battlePlaceOf, mapScale, withMapScale } from '../utils/battlePlaces';
import { findBridge, knownBridgesIn, raisedNote, type Bridge, type PickedBridge } from '../utils/bridges';
import { siteOf, type LookColumns } from '../utils/bridgeLook';
import { GameRestsPanel } from './GameRestsPanel';
import { RefillLuck, RefillPools } from './RefillLuck';
import { GameFolder } from './GameFolder';
import { npcsOnMap } from '../sheets/restCalls';
import { shortfallRule } from '../sheets/moneyText';
import { SYSTEMS_CHANGED_EVENT } from '../sheets/systemsLibrary';


// ─────────────────────────────────────────────────────────────────────────────

function BattleAdminPanel({
  token, isDeployingEnemy, setIsDeployingEnemy, isDeployingFriendly, setIsDeployingFriendly,
  tempBattleMapScale, setTempBattleMapScale, activeBattleMapData, locations, refreshLocations, bridges = [], refreshOverpasses,
  handleSaveDefault, handleLoadDefault, setIsAdminPayOpen, setIsAdminXpOpen, setIsCatalogueOpen, setIsGiveOpen, secureModeEnabled, onLogout,
  globalSettings, fetchGlobalSettings, onOpenNpcLibrary, onOpenSystems, activeUsers, isPrimaryAdmin, socket,
}: any) {
  const [tab, setTab] = useState<'battle_map' | 'game'>('battle_map');
  // A custom system with the bank off has no pay or currency (3b2b).
  const bankOn = useParts(globalSettings?.game_system)('bank');
  const bankWord = asLabel(useWords(globalSettings?.game_system)('bank', 'singular', 'BANK'));

  /** The building or bridge whose map this is, and which of its floors. */
  const place = battlePlace(activeBattleMapData?.locationId, locations, bridges);
  const floor = activeBattleMapData?.currentFloorIndex || 0;
  const resolvedBattleMapScale = tempBattleMapScale ?? mapScale(place?.scales, floor);

  const tabStyle = (active: boolean): React.CSSProperties => ({
    flex: 1, padding: '6px 4px', fontSize: '0.65rem', letterSpacing: '1px',
    background: active ? 'color-mix(in srgb, var(--green) 12%, transparent)' : 'transparent',
    color: active ? 'var(--green)' : 'color-mix(in srgb, var(--green) 50%, transparent)',
    border: 'none', borderBottom: active ? '2px solid var(--green)' : '2px solid transparent',
    cursor: 'pointer',
  });

  return (
    <div className="panel admin-panel" style={{ width: '300px', overflowY: 'auto', pointerEvents: 'auto' }}>
      <h3 style={{ textShadow: 'var(--glow)', margin: '0 0 10px 0' }}>BATTLE ADMIN</h3>

      <div style={{ display: 'flex', borderBottom: '1px solid var(--dark-green)', marginBottom: '12px' }}>
        <button style={tabStyle(tab === 'battle_map')} onClick={() => setTab('battle_map')}>BATTLE MAP</button>
        <button style={tabStyle(tab === 'game')} onClick={() => setTab('game')}>GAME</button>
      </div>

      {tab === 'battle_map' && <>
        <div style={{ display: 'flex', gap: '10px', marginBottom: '10px' }}>
          <button className={`upload-btn deploy-btn${isDeployingEnemy ? ' deploying-enemy' : ''}`} onClick={() => { setIsDeployingEnemy(!isDeployingEnemy); setIsDeployingFriendly(false); }} style={{ flex: 1 }}>{isDeployingEnemy ? 'STOP_PLACING' : 'ADD_ENEMY'}</button>
          <button className={`upload-btn deploy-btn${isDeployingFriendly ? ' deploying-friendly' : ''}`} onClick={() => { setIsDeployingFriendly(!isDeployingFriendly); setIsDeployingEnemy(false); }} style={{ flex: 1 }}>{isDeployingFriendly ? 'STOP_PLACING' : 'ADD_FRIENDLY'}</button>
        </div>
        <div style={{ marginBottom: '10px', borderTop: '1px solid var(--green)', paddingTop: '10px' }}>
          <label style={{ fontSize: '0.8rem', display: 'block', marginBottom: '5px' }}>
            MAP SCALE (FT/UNIT): {resolvedBattleMapScale}
          </label>
          <div style={{ display: 'flex', gap: '5px', alignItems: 'center' }}>
            <input type="range" min="0.1" max="50" step="0.1"
              value={resolvedBattleMapScale}
              onChange={(e) => setTempBattleMapScale(e.target.value)} style={{ flex: 1 }} />
            <input type="number" step="0.1"
              value={resolvedBattleMapScale}
              onChange={(e) => setTempBattleMapScale(e.target.value)} style={{ width: '60px', backgroundColor: '#222', color: 'var(--green)', border: '1px solid var(--green)', padding: '5px' }} />
            <button className="utility-btn" onClick={() => {
              if (tempBattleMapScale === null || !place) return;
              fetch(place.url, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                body: JSON.stringify(place.change(withMapScale(place.scales, floor, parseFloat(String(tempBattleMapScale))))),
              }).then(() => { setTempBattleMapScale(null); refreshLocations(); refreshOverpasses?.(); });
            }}>APPLY</button>
          </div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '10px', borderTop: '1px solid var(--green)', paddingTop: '10px', borderBottom: '1px solid var(--green)', paddingBottom: '10px' }}>
          <button className="map-save-btn" onClick={handleSaveDefault}>SAVE_DEFAULT</button>
          <button className="map-load-btn" onClick={handleLoadDefault}>LOAD_DEFAULT</button>
        </div>
        {bankOn && <button className="utility-btn" onClick={() => setIsAdminPayOpen(true)} style={{ width: '100%', marginBottom: '10px' }}>PAY_PLAYERS</button>}
        {!secureModeEnabled && <button className="utility-btn danger-btn" onClick={() => { onLogout(); }} style={{ width: '100%' }}>EXIT_ADMIN_MODE</button>}
      </>}

      {tab === 'game' && <>
        <TTRPGSystemPanel token={token} mainAdmin={isPrimaryAdmin} onOpenNpcLibrary={onOpenNpcLibrary} onOpenSystems={onOpenSystems} activeUsers={activeUsers} />
        {/* A custom game's rests (4f5), in play rather than setup, so out of TTRPG_SYSTEM (R2b). */}
        {isCustomSystem(globalSettings?.game_system) && (
          <GameFolder id="rests" name="RESTS">
            <GameRestsPanel token={token} system={globalSettings.game_system} npcs={npcsOnMap(locations || [], 'battle_map', activeBattleMapData)} socket={socket} />
            {/* LUCK (8c6): back to everyone's most, any time. */}
            <RefillLuck system={globalSettings.game_system} socketOf={() => socket} />
            <RefillPools system={globalSettings.game_system} socketOf={() => socket} />
          </GameFolder>
        )}
        {/* Money, which a custom system with the bank off does not have (3b2b). */}
        {bankOn && (
          <GameFolder id="bank" name={bankWord}>
            <CurrencyIconPanel token={token} globalSettings={globalSettings} fetchGlobalSettings={fetchGlobalSettings} system={globalSettings?.game_system} />
            <button onClick={() => setIsAdminPayOpen(true)} className="utility-btn" style={{ width: '100%' }}>PAY_PLAYERS</button>
            <BankSoundsPanel token={token} globalSettings={globalSettings} fetchGlobalSettings={fetchGlobalSettings} />
          </GameFolder>
        )}
        {/* A line under the folders, before what the GM hands out. */}
        <div aria-hidden style={{ margin: '10px 0 5px', borderTop: '1px solid var(--green)' }} />
        {giveAvailable(globalSettings?.game_system) && setIsGiveOpen && (
          <button onClick={() => setIsGiveOpen(true)} className="utility-btn" style={{ width: '100%', marginTop: '5px' }}>GIVE_ITEM</button>
        )}
        <TokenSwitches token={token} globalSettings={globalSettings} fetchGlobalSettings={fetchGlobalSettings} />
        <CharacterSwitching token={token} globalSettings={globalSettings} fetchGlobalSettings={fetchGlobalSettings} />
      </>}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────

/**
 * The GM's panel: the battle map's own on a battle map, the city's everywhere else. Two components rather than an early
 * return in one, so neither's hooks are ever counted against the other's: the city panel's useWords/useParts had come
 * before the battle map's early return (2026-10-01), and entering a battle map then broke React's hook order.
 */
export function AdminPanel(props: any) {
  if (props.view !== 'battle_map') return <CityAdminPanel {...props} />;
  const {
    token, isDeployingEnemy, setIsDeployingEnemy, isDeployingFriendly, setIsDeployingFriendly, tempBattleMapScale, setTempBattleMapScale,
    activeBattleMapData, locations, refreshLocations, handleSaveDefault, handleLoadDefault, setIsAdminPayOpen, setIsAdminXpOpen,
    setIsCatalogueOpen, setIsGiveOpen, secureModeEnabled, onLogout, globalSettings, fetchGlobalSettings, onOpenNpcLibrary, onOpenSystems,
    activeUsers, isPrimaryAdmin, socketRef, bridges, refreshOverpasses,
  } = props;
  return (
    <BattleAdminPanel
      token={token}
      isDeployingEnemy={isDeployingEnemy} setIsDeployingEnemy={setIsDeployingEnemy}
      isDeployingFriendly={isDeployingFriendly} setIsDeployingFriendly={setIsDeployingFriendly}
      tempBattleMapScale={tempBattleMapScale} setTempBattleMapScale={setTempBattleMapScale}
      activeBattleMapData={activeBattleMapData} locations={locations} refreshLocations={refreshLocations} bridges={bridges} refreshOverpasses={refreshOverpasses}
      handleSaveDefault={handleSaveDefault} handleLoadDefault={handleLoadDefault}
      setIsAdminPayOpen={setIsAdminPayOpen} setIsAdminXpOpen={setIsAdminXpOpen} setIsCatalogueOpen={setIsCatalogueOpen} setIsGiveOpen={setIsGiveOpen} secureModeEnabled={secureModeEnabled} onLogout={onLogout}
      globalSettings={globalSettings} fetchGlobalSettings={fetchGlobalSettings}
      onOpenNpcLibrary={onOpenNpcLibrary} onOpenSystems={onOpenSystems} activeUsers={activeUsers} isPrimaryAdmin={isPrimaryAdmin} socket={socketRef.current}
    />
  );
}

function CityAdminPanel({
  socketRef, token, onLogout, refreshLocations, refreshRoads, locations, roads, editData, setEditData, editId, setEditId,
  transformMode, setTransformMode, targetObject, blockBuildings, setBlockBuildings, selectedLocation,
  setSelectedLocation, setTargetObject, isChatOpen, setIsChatOpen, controlsRef, view, setView, pendingRequests, setPendingRequests,
  isBatchSelecting, setIsBatchSelecting, selectedIds, setSelectedIds, toggleSelection, batchDelete,
  districtSelection, setDistrictSelection, districtConfig, setDistrictConfig,
  districts, fetchDistricts, editingDistrict, setEditingDistrict,
  assigningDistrict, setAssigningDistrict,
  hoveredStructureId, setHoveredStructureId,
  joinSelection, setJoinSelection, selectedClassification, setSelectedClassification, roadSelectionBounds, setRoadSelectionBounds,
  roadTrail, setRoadTrail, waterTrail, setWaterTrail, waterSmooth, setWaterSmooth, fetchWaterBodies, roadDrawMode, setRoadDrawMode, snapToGrid, setSnapToGrid, snapRotation, setSnapRotation,
  drawingRoadWidth, setDrawingRoadWidth, isGeneratingMap, setIsGeneratingMap, citySectionType, setCitySectionType,
  roadLayerMode, setRoadLayerMode, overpassHeight, setOverpassHeight, overpassRampLength, setOverpassRampLength,
  overpassSplitRamps, setOverpassSplitRamps, overpassRampLengthStart, setOverpassRampLengthStart, overpassRampLengthEnd, setOverpassRampLengthEnd,
  refreshOverpasses, overpasses, decks = null, waterBodies, bridges = [], selectedBridge, setSelectedBridge, setBridgeLook,
  renderSidewalks, setRenderSidewalks, renderMeshLines, setRenderMeshLines,
  renderSignage, setRenderSignage,
  signageDensity, setSignageDensity, bigBanners, setBigBanners, movingSigns, setMovingSigns, groundGlow, setGroundGlow, lightLines, setLightLines, onOpenSignArt, streetLights = true, setStreetLights, lightDensity, setLightDensity, traffic, setTraffic,
  onRoadEraseModeChange,
  genExcludeRoads, setGenExcludeRoads, setRhombusState, setActiveSidebarMenu,
  editorGenParts, setEditorGenParts, editorGenType, setEditorGenType, editorStyleIndex, setEditorStyleIndex,
  isCopyingSize, setIsCopyingSize, isAdmin, isPrimaryAdmin, openBattleMaps,
  isPlantingTrees, setIsPlantingTrees, treeBatchSize, setTreeBatchSize, userName,
    tempCityMapScale, setTempCityMapScale, globalSettings, fetchGlobalSettings, activeBattleMapData, setIsAdminPayOpen, setIsAdminXpOpen, setIsCatalogueOpen, setIsGiveOpen,
    secureModeEnabled, currentLocBattleMaps, enterBattleMap,
    signs, fetchSigns, remoteFonts, setRemoteFonts, isPlacingSign, setIsPlacingSign, pendingSignPos, setPendingSignPos, selectedSignId, setSelectedSignId, signTransformMode, setSignTransformMode, signTransformActive, setSignTransformActive, handleUpdateSign, signMesh,
    activeUsers, onGrantAccess, onRevokeAccess, onOpenNpcLibrary, onOpenSystems, onToggleHidden,
    onExportPng, onStartRecording, onStopRecording, isRecording, isExporting, recordSecondsLeft,
    gameSystem,
    onLocateCity, cityGenDrawMode, setCityGenDrawMode, genBoundaryTrail, setGenBoundaryTrail, lookingAround, setLookingAround,
    cityDetailState, cityLayout, setCityLayout, citySeed, setCitySeed, lastCitySeed, setLastCitySeed, cityWater, setCityWater, cityParkPonds, setCityParkPonds, cityRoundabouts, setCityRoundabouts,
  }: any) {
  // A custom system's own words for the GAME tab; today's text otherwise.
  const word = useWords(gameSystem);
  const bankOn = useParts(gameSystem)('bank');

  const [steps, setSteps] = useState<string[]>([]);
  const [failure, setFailure] = useState<string>();
  const checklist = React.useRef<HTMLDivElement>(null);
  useEffect(() => {
    const list = checklist.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [steps, failure]);
  const [cityBusy, setCityBusy] = useState(false);
  const localDetails = useState<CityDetails>({});
  const [details, setDetails]: typeof localDetails = cityDetailState ?? localDetails;
  const roleKey = 'cityNet.campusRoles.' + userName;
  const [modelRoles, setModelRoles] = useState(() => savedRoles(roleKey));
  const metropolis = cityLayout === 'METROPOLIS';
  const generation = {
    ...details, alleyDetails: details.alleyDetails ?? alleyDefaults, openSpots: spotsChosen(details),
    sectionType: citySectionType as SectionType, excludeRoads: !!genExcludeRoads,
    layout: (cityLayout ?? 'BSP') as LayoutType, water: (cityWater ?? 'NONE') as WaterType,
    parkPonds: !!cityParkPonds, roundabouts: (cityRoundabouts ?? 'off') as RoundaboutDensity,
  };
  const active = resolveDetails(generation);
  const { enabled: detailsEnabled, alleys: alleysEnabled, parking } = active;
  const { campusLayouts, openCourts } = details;
  const updateDetails = (change: CityDetails) => setDetails(prev => ({ ...prev, ...change }));
  const [density, setDensity] = useState(8);
  const [overpassDensity, setOverpassDensity] = useState<OverpassDensity>('normal');
  const [raiseStreets, setRaiseStreets] = useState(true);
  const [report, setReport] = useState<{ rows: PlacementRow[]; seed: number }>();
  const [lastPlan, setLastPlan] = useState<string>();
  const planKey = view === 'city_gen' ? JSON.stringify([
    // An inactive standalone preference cannot change the generated map.
    { ...generation, garageDensity: active.designs.length ? active.garageDensity : undefined },
    overpassDensity, metropolis && raiseStreets, modelRoles, citySeed, cityGenDrawMode,
    cityGenDrawMode === 'draw' ? genBoundaryTrail : roadSelectionBounds,
  ]) : undefined;
  const [allowedShapes, setAllowedShapes] = useState<string[]>(['box', 'cylinder', 'sphere']);
  const [activeUserEditing, setActiveUserEditing] = useState<any>(null);
  const [copyBuffer, setCopyBuffer] = useState<any>(null);

  const [fps, setFps] = useState(0);
  useEffect(() => {
    let lastTime = performance.now();
    let frames = 0;
    let animationId: number;

    const tick = () => {
      const now = performance.now();
      frames++;
      if (now >= lastTime + 1000) {
        setFps(Math.round((frames * 1000) / (now - lastTime)));
        frames = 0;
        lastTime = now;
      }
      animationId = requestAnimationFrame(tick);
    };

    animationId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(animationId);
  }, []);

  useEffect(() => {
    const socket = socketRef.current;
    if (!socket) return;
    const started = (data: any) => setActiveUserEditing(data), stopped = () => setActiveUserEditing(null);
    socket.on('editingStarted', started);
    socket.on('editingStopped', stopped);
    // These two alone: without naming them, closing the dashboard also took away useSocket's, which open the form for whoever is let in.
    return () => { socket.off('editingStarted', started); socket.off('editingStopped', stopped); };
  }, [socketRef.current]);

  const [deleteTarget, setDeleteTarget] = useState<any | null>(null);
  /** The building photo and GM notes below the edit form; UPDATE_DATA_POINT commits them. */
  const extrasRef = React.useRef<BuildingExtrasHandle>(null);
  /** The bridge in the form. Kept apart from what's picked, so picking something else doesn't lose what was typed. */
  const [bridgeInForm, setBridgeInForm] = useState<PickedBridge | null>(null);
  const editedBridge = view === 'bridge_editor' ? findBridge(bridges, bridgeInForm) : undefined;
  const bridgeRoom = useMemo(() => (editedBridge ? siteOf(editedBridge, { roads, locations, waterBodies: waterBodies ?? [], overpasses: overpasses ?? [] }) : null),
    [editedBridge, roads, locations, waterBodies, overpasses]);
  const showBridgeLook = useCallback((columns: LookColumns | null) => setBridgeLook?.(columns && bridgeInForm ? { id: bridgeInForm.id, columns } : null), [setBridgeLook, bridgeInForm]);
  // Gone while its form was open: deleted by someone else, or another map was loaded.
  useEffect(() => { if (view === 'bridge_editor' && !editedBridge) setView('list'); }, [view, editedBridge, setView]);
  const deleteBridge = async ({ id }: Bridge) => {
    const res = await fetch(`/api/overpasses/${id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } });
    if (res.ok) refreshOverpasses?.();
    else setAdminAlert('THE BRIDGE WAS NOT DELETED');
  };
  const [purgeConfirm, setPurgeConfirm] = useState<{ label: string; onConfirm: () => void } | null>(null);
  const [adminAlert, setAdminAlert] = useState<string | null>(null);
  const [adminTab, setAdminTab] = useState<'city' | 'export' | 'game' | 'players'>(pendingRequests?.length ? 'players' : 'city');
  const [showOfflinePlayers, setShowOfflinePlayers] = useState(false);
  const [customLibrary, setCustomLibrary] = useState<any[]>([]);
  const [customLibraryLoading, setCustomLibraryLoading] = useState(false);
  const [roadEraseMode, setRoadEraseModeLocal] = useState<'segment' | 'path'>('segment');
  const setRoadEraseMode = (m: 'segment' | 'path') => { setRoadEraseModeLocal(m); onRoadEraseModeChange?.(m); };
  const [roadPurgeConfirming, setRoadPurgeConfirming] = useState(false);
  const [overpassPurgeConfirming, setOverpassPurgeConfirming] = useState(false);
  // Map export toggles. Both default off: hidden structures stay out so a shared
  // export never leaks GM-only geometry, and tokens stay out so the result is a clean
  // city map rather than a snapshot of where everyone was standing. Per-export
  // preferences, so deliberately not persisted to global_settings.
  const [exportIncludeHidden, setExportIncludeHidden] = useState(false);
  const [exportIncludeTokens, setExportIncludeTokens] = useState(false);
  const [exportWidth, setExportWidth] = useState<number>(DEFAULT_PNG_EXPORT_WIDTH);
  // Grid defaults on — it reads as map paper under the city.
  const [exportIncludeGrid, setExportIncludeGrid] = useState(true);
  // Off by default — the themed background is what most exports want.
  const [exportTransparent, setExportTransparent] = useState(false);
  const [exportDuration, setExportDuration] = useState<number>(MAX_RECORD_SECONDS);

  // active_map_name changes when a map is loaded mid-session, but global settings are
  // only fetched on mount — refresh on entry so the filename is not stale.
  React.useEffect(() => {
    if (adminTab === 'export') fetchGlobalSettings?.();
  }, [adminTab, fetchGlobalSettings]);


  /** Onto the battle maps of the building or bridge that's picked, when it has any. */
  const enterMapOf = (place: number) => currentLocBattleMaps?.length > 0 && (
    <BattleMapsButton style={{ width: '100%', marginTop: '8px' }} onClick={() => enterBattleMap(place)}>ENTER_BATTLE_MAP ({currentLocBattleMaps.length})</BattleMapsButton>
  );

  // The middle of the view, shared with the NPC library's PLACE (utils/viewCenter.ts).
  const getCenterGroundTarget = () => viewCenterOf(controlsRef.current);

  const startNew = () => {
    setEditId(null); setSelectedLocation(null);
    const { tx, tz } = getCenterGroundTarget();
    setTargetObject({ position: new THREE.Vector3(tx, 0, tz), rotation: new THREE.Euler(), scale: new THREE.Vector3(1,1,1) });
    setEditData({ name: '', description: '', npcs: '', x: tx, y: 0, z: tz, width: 8, height: 16, depth: 8, baseWidth: 8, baseHeight: 16, baseDepth: 8, shape: 'box', color: '#00ff00', isFavorite: false, isDanger: false, owner: '', polyCount: 5 });
    setView('editor');
  };

  const startNewEnemy = () => {
    setEditId(null); setSelectedLocation(null);
    const { tx, tz } = viewCenterOf(controlsRef.current, decks);
    setTargetObject({ position: new THREE.Vector3(tx, 0, tz), rotation: new THREE.Euler(), scale: new THREE.Vector3(1,1,1) });
    setEditData({
        name: '', description: '', npcs: '', x: tx, y: 0, z: tz,
        width: 1.875, height: 1.875, depth: 1.875,
        baseWidth: 1.875, baseHeight: 1.875, baseDepth: 1.875,
        shape: 'enemy_rhombus', color: 'var(--danger)', isFavorite: false, isDanger: false, owner: 'SYSTEM', polyCount: 5,
        battle_map_id: activeBattleMapData?.locationId ?? null,
        floor_index: activeBattleMapData?.currentFloorIndex ?? null,
    });
    setView('editor');
  };

  const startNewFriendly = () => {
    setEditId(null); setSelectedLocation(null);
    const { tx, tz } = viewCenterOf(controlsRef.current, decks);
    setTargetObject({ position: new THREE.Vector3(tx, 0, tz), rotation: new THREE.Euler(), scale: new THREE.Vector3(1,1,1) });
    setEditData({
        name: '', description: '', npcs: '', x: tx, y: 0, z: tz,
        width: 1.875, height: 1.875, depth: 1.875,
        baseWidth: 1.875, baseHeight: 1.875, baseDepth: 1.875,
        shape: 'friendly_rhombus', color: '#00ccff', isFavorite: false, isDanger: false, owner: 'SYSTEM', polyCount: 5,
        battle_map_id: activeBattleMapData?.locationId ?? null,
        floor_index: activeBattleMapData?.currentFloorIndex ?? null,
    });
    setView('editor');
  };

  const startEdit = (loc: any) => {
    setEditId(loc.id);
    setEditData({ ...loc, description: loc.description ?? '', npcs: loc.npcs ?? '', owner: loc.owner ?? '', baseWidth: loc.width, baseHeight: loc.height, baseDepth: loc.depth, shape: loc.shape || 'box', polyCount: loc.polyCount || 5 });
    if (targetObject) targetObject.scale.set(1, 1, 1);
    setView('editor');
  };

  const generateBlock = () => {
    const newBuildings: any[] = []; const blockSize = 24; const rows = Math.ceil(Math.sqrt(density)); const cols = Math.ceil(density / rows);
    const plotW = (blockSize / cols); const plotD = (blockSize / rows);
    for (let i = 0; i < density; i++) {
      const r = Math.floor(i / cols); const c = i % cols;
      const x = (c * plotW) - (blockSize / 2) + (plotW / 2) + (Math.random() - 0.5) * (plotW * 0.3);
      const z = (r * plotD) - (blockSize / 2) + (plotD / 2) + (Math.random() - 0.5) * (plotD * 0.3);
      newBuildings.push({ name: '', description: '', npcs: '', x, y: 0, z, width: Math.max(1.5, plotW * 0.7), height: 2 + Math.random() * 15, depth: Math.max(1.5, plotD * 0.7), shape: 'box', color: '' });
    }
    setBlockBuildings(newBuildings);
  };

  const commitBlock = async () => {
    if (!targetObject) return;
    const finalBuildings = blockBuildings.map(b => ({ ...b, x: b.x + targetObject.position.x, z: b.z + targetObject.position.z, y: b.y + targetObject.position.y }));
    const res = await fetch('/api/locations', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` }, body: JSON.stringify(finalBuildings) });
    if (res.ok) { setAdminAlert("BLOCK_PLACED"); refreshLocations(); setBlockBuildings([]); setView('list'); }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault(); if (!targetObject) return;
    
    if (!editId) {
        if (editorGenParts && editorGenParts.length > 0) {
            const finalDataArray = editorGenParts.map(part => {
                const isRoot = !part.parent_name;
                const pos = new THREE.Vector3(part.x, part.y, part.z);
                pos.multiply(targetObject.scale);
                const size = editorGenType === 'ARCHITECTURE' ? stretched(part, targetObject.scale) : undefined;
                if (size) pos.y = size.y;
                pos.applyEuler(new THREE.Euler(targetObject.rotation.x, targetObject.rotation.y, targetObject.rotation.z, 'YXZ'));
                  pos.add(targetObject.position);
                  
                  const targetQuat = targetObject.quaternion;
                  const partQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(part.rotation_x || 0, part.rotation || 0, part.rotation_z || 0, 'YXZ'));
                  const finalQuat = targetQuat.clone().multiply(partQuat);
                  const finalEuler = new THREE.Euler().setFromQuaternion(finalQuat, 'YXZ');

                  return {
                      ...editData,
                      name: isRoot ? editData.name : `${editData.name}_PART`,
                      description: isRoot ? editData.description : '',
                      npcs: isRoot ? editData.npcs : '',
                      x: pos.x,
                      y: pos.y,
                      z: pos.z,
                      width: size ? size.width : part.shape === 'sphere' ? Math.min(part.width * targetObject.scale.x, part.depth * targetObject.scale.z) : part.width * targetObject.scale.x,
                      height: size ? size.height : part.shape === 'sphere' ? Math.min(part.width * targetObject.scale.x, part.depth * targetObject.scale.z) : part.height * targetObject.scale.y,
                      depth: size ? size.depth : part.shape === 'sphere' ? Math.min(part.width * targetObject.scale.x, part.depth * targetObject.scale.z) : part.depth * targetObject.scale.z,
                      rotation: finalEuler.y,
                      rotation_x: finalEuler.x,
                      rotation_z: finalEuler.z,
                    shape: part.shape,
                    polyCount: part.polyCount ?? editData.polyCount,
                    color: part.color,
                    parent_name: part.parent_name,
                    isFavorite: isRoot ? editData.isFavorite : false,
                    isDanger: isRoot ? editData.isDanger : false,
                    structure_type: !isRoot ? null : editorGenType === 'ARCHITECTURE' ? designType(editorStyleIndex) : editorGenType || null,
                };
            });
            const rootParts = finalDataArray.filter(p => !p.parent_name);
            const childParts = finalDataArray.filter(p => p.parent_name);
            
            const res = await fetch('/api/locations', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` }, body: JSON.stringify(rootParts) });
            if (res.ok) { 
                const rootData = await res.json();
                if (rootData.data && childParts.length > 0) {
                    const rootId = rootData.data[0].id;
                    childParts.forEach(c => c.parent_id = rootId);
                    await fetch('/api/locations', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` }, body: JSON.stringify(childParts) });
                }
                setAdminAlert("STRUCTURE_PLACED"); 
                targetObject.scale.set(1, 1, 1); targetObject.rotation.set(0, 0, 0); refreshLocations(); setView('list'); setEditorGenParts([]); setEditorGenType(''); 
            }
            return;
        }

        let finalW = (editData.baseWidth || editData.width || 2) * targetObject.scale.x;
        let finalH = (editData.baseHeight || editData.height || 4) * targetObject.scale.y;
        let finalD = (editData.baseDepth || editData.depth || 2) * targetObject.scale.z;
        if (editData.shape === 'sphere') {
            const r = Math.min(finalW, finalD);
            finalW = r; finalH = r; finalD = r;
        }
        const finalData = { ...editData, x: targetObject.position.x, z: targetObject.position.z, y: targetObject.position.y, width: finalW, height: finalH, depth: finalD, ...storedRotationOf(targetObject) };
        const res = await fetch('/api/locations', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` }, body: JSON.stringify(finalData) });
        if (res.ok) {
            // A grant set while placing a friendly NPC is applied here, once the create
            // hands back the id it needs. It goes through the same admin-only socket
            // handler an edit does rather than riding in on the insert.
            if (finalData.shape === 'friendly_rhombus' && finalData.controllers) {
                const created = await res.json().catch(() => null);
                const newId = created?.data?.[0]?.id;
                if (newId) {
                    const staged = parseGrant(finalData.controllers);
                    socketRef.current?.emit('setTokenControl', { id: newId, all: staged.all, users: staged.users });
                }
            }
            setAdminAlert("STRUCTURE_PLACED"); targetObject.scale.set(1, 1, 1); targetObject.rotation.set(0, 0, 0); refreshLocations(); setView('list'); setEditorGenParts([]); setEditorGenType('');
        }
        return;
    }
    const children = locations.filter(l => l.parent_id === editId);
    const updates: any[] = [];
    const worldScale = new THREE.Vector3();
    const euler = new THREE.Euler().setFromQuaternion(targetObject.quaternion);

    targetObject.traverse((mesh: any) => {
        if (!mesh.isMesh || !mesh.userData || !mesh.userData.id) return;
        const partId = mesh.userData.id;
        const isRoot = partId === editId;
        const originalData = [editData, ...children].find(p => p.id === partId);
        if (!originalData) return;

        const worldPos = new THREE.Vector3(); mesh.getWorldPosition(worldPos);
          mesh.getWorldScale(worldScale);
          const meshWorldQuat = new THREE.Quaternion();
          mesh.getWorldQuaternion(meshWorldQuat);
          const meshEuler = new THREE.Euler().setFromQuaternion(meshWorldQuat, 'YXZ');
        
        let w = worldScale.x;
        let h = worldScale.y;
        let d = worldScale.z;
        
        if (originalData && originalData.shape === 'sphere') {
            const sphereR = Math.min(w, d);
            w = sphereR;
            h = sphereR;
            d = sphereR;
        }
        
        const mergedData = { ...originalData };
        if (!isRoot) {
            mergedData.name = editData.name;
            mergedData.description = editData.description;
            mergedData.npcs = editData.npcs;
            mergedData.color = editData.color;
            mergedData.district_name = editData.district_name;
            mergedData.district_color = editData.district_color;
            mergedData.isFavorite = editData.isFavorite;
            mergedData.isDanger = editData.isDanger;
        }

        updates.push({ ...mergedData, x: worldPos.x, y: worldPos.y - (h / 2), z: worldPos.z, width: w, height: h, depth: d, rotation: meshEuler.y, rotation_x: meshEuler.x, rotation_z: meshEuler.z });
    });
    if (updates.length === 0) {
        // Fallback for objects that might not have children with IDs (like simple boxes)
        let finalW = (editData.baseWidth || editData.width || 2) * targetObject.scale.x;
        let finalH = (editData.baseHeight || editData.height || 4) * targetObject.scale.y;
        let finalD = (editData.baseDepth || editData.depth || 2) * targetObject.scale.z;
        if (editData.shape === 'sphere') {
            const r = Math.min(finalW, finalD);
            finalW = r; finalH = r; finalD = r;
        }
        // A token is drawn above where it was put, by its own size and by the road it stands on.
        const y = isToken(editData) ? editData.y : targetObject.position.y;
        updates.push({ ...editData, x: targetObject.position.x, z: targetObject.position.z, y, width: finalW, height: finalH, depth: finalD, ...storedRotationOf(targetObject) });
    }
    const finalRoot = updates.find(u => u.id === editId) || updates[0];
    const res = await fetch(`/api/locations/${editId}`, { method: 'PUT', headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` }, body: JSON.stringify(finalRoot) });
    if (res.ok) {
        for (const childUpdate of updates.filter(u => u.id !== editId)) {
            await fetch(`/api/locations/${childUpdate.id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` }, body: JSON.stringify(childUpdate) });
        }
        // Its own route: the PUT above neither accepts nor clears building_type, and the
        // shop gate lives on this one. Sent unconditionally rather than diffed - it is a
        // single idempotent write, and working out whether it changed costs more than
        // doing it.
        if (shopsAvailable(globalSettings['game_system'])) {
          await fetch(`/api/locations/${editId}/building-type`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
            // buyback_pct rides along: it is decided in the same breath as the storefront
            // and the route leaves it alone if the field is absent. `?? ''` rather than
            // `|| ''` so a deliberate 0 - a shop that buys nothing back - survives.
            body: JSON.stringify({
              building_type: editData.building_type || '',
              buyback_pct: editData.buyback_pct ?? '',
            }),
          });
        }
        // The photo and GM notes staged below the form, saved by this same button. After
        // the building, so a building that failed to save is not given a photo it never got.
        const extraProblems = (await extrasRef.current?.commit()) ?? [];
        setAdminAlert(extraProblems.length ? extraProblems.join(' ') : "CHANGES_SAVED");
        targetObject.scale.set(1, 1, 1); refreshLocations(); setView('list');
    }
  };

  const executeDelete = async () => {
    if (!deleteTarget) return;
    
    let root = deleteTarget;
    if (deleteTarget.parent_id) {
        const foundRoot = locations.find((l: any) => l.id === deleteTarget.parent_id);
        if (foundRoot) root = foundRoot;
    }
    
    const idsToDelete = [root.id, ...locations.filter((l: any) => l.parent_id === root.id).map((l: any) => l.id)];
    const res = await fetch('/api/locations/batch-delete', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` }, body: JSON.stringify({ ids: idsToDelete }) });
    if (res.ok) { 
        refreshLocations(); 
        setDeleteTarget(null); 
        // Force-deactivate Rhombus deployment state to prevent moving Admin character on next click
        setRhombusState((p: any) => ({ ...p, active: false }));
    }
  };

  // The server tells every open map what went back, this one too.
  const [undoing, setUndoing] = useState(false);
  const handleUndo = async () => {
    setUndoing(true);
    try {
      const res = await fetch('/api/undo', { method: 'POST', headers: { 'Authorization': `Bearer ${token}` } });
      if (res.ok) {
        refreshLocations();
        fetchWaterBodies?.();
        setReport(undefined);
      } else {
        const err = await res.json();
        setAdminAlert(err.error || "UNDO_FAILED");
      }
    } catch {
      setAdminAlert("UNDO_FAILED");
    } finally {
      setUndoing(false);
    }
  };

  /**
   * Generate a city into the selected area.
   *
   * `purgeFirst` clears whatever was generated there before, which is what
   * regenerating means. Without it, generating again infills around what is
   * already standing — useful in its own right, but not a fresh city.
   */
  const runGeneration = async (purgeFirst: boolean) => {
              setCityBusy(true);
              setFailure(undefined);
              setSteps([]);
              // All it saves, and what it clears first, is one change: one UNDO.
              const change = newChange();
              // From the first step the map is free to look around, and no drag or click on it loses the area, made or failed.
              const start = (label: string) => { setLookingAround?.(true); setSteps(previous => [...previous, label]); };
              try {
                const drawing = cityGenDrawMode === 'draw';
                const trail = (genBoundaryTrail ?? []).map((p: any) => ({ x: p.x, z: p.z }));
                // A line that crosses itself: clear, and build on, everything it goes around.
                const tracedPoints = generation.layout === 'METROPOLIS' ? areaAround(trail).points : trail;
                // Under three points cannot enclose an area; generateCity ignores such a
                // boundary, so refuse here rather than silently generating over the bbox.
                if (drawing && tracedPoints.length < 3) return setAdminAlert("TRACE AN AREA FIRST");
                if (!drawing && !roadSelectionBounds) return setAdminAlert("SELECT AREA FIRST");

                // A traced shape still needs a rectangle for the split to recurse on,
                // so its bounding box frames the work and the polygon confines it.
                const xs = tracedPoints.map((p: any) => p.x);
                const zs = tracedPoints.map((p: any) => p.z);
                const genBounds = drawing
                  ? { min: { x: Math.min(...xs), z: Math.min(...zs) }, max: { x: Math.max(...xs), z: Math.max(...zs) } }
                  : roadSelectionBounds;

                // Read opted-in prefabs before a regenerate can remove map content.
                const needsModels = Object.values(modelRoles).some(active.usesRole);
                if (needsModels) start('Load custom models');
                const library = needsModels
                  ? await loadCampusModels(token) : [];
                // Clear the previous generation before building, and use the world as
                // it is *after* that — placement tests against existing locations, so
                // stale ones would leave the new city avoiding buildings that are gone.
                let worldLocations = locations;
                let worldRoads = roads;
                let worldWater = waterBodies;
                if (purgeFirst) {
                  const doomed = countGeneratedInRegion(locations, genBounds, drawing ? tracedPoints : null);
                  const lost = knownBridgesIn(bridges, makeRegionTest(genBounds, drawing ? tracedPoints : null));
                  if (doomed.removed + lost > 0) {
                    const kept = doomed.kept > 0
                      ? ` ${doomed.kept} named structure${doomed.kept > 1 ? 's' : ''} will be kept.`
                      : '';
                    // Leads with the count: "regenerate?" invites a reflexive yes.
                    const goes = [
                      doomed.removed > 0 && `${doomed.removed} generated structures`,
                      lost > 0 && `${lost} bridge${lost > 1 ? 's' : ''} you named or described`,
                    ].filter(Boolean).join(' and ');
                    if (!confirm(`This removes ${goes}.${kept}`)) {
                      setSteps([]);
                      return;
                    }
                  }

                  setReport(undefined);
                  start('Clear generated area');
                  const purgeRes = await fetch('/api/locations/purge-region', {
                    method: 'POST',
                    headers: { ...change, 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                    body: JSON.stringify(drawing ? { polygon: tracedPoints } : { bounds: genBounds }),
                  });
                  if (!purgeRes.ok) throw new Error(`Purge failed: ${purgeRes.status}`);

                  // Water is refetched for the same reason as locations and roads: the
                  // purge deleted the last river, and generating against the stale list
                  // means the new city avoids water that is no longer there — a dead
                  // band of empty ground tracing where the old river used to run.
                  const [freshLocs, freshRoads, freshWater] = await Promise.all([
                    fetch('/api/locations').then(r => r.json()).catch(() => locations),
                    fetch('/api/roads').then(r => r.json()).catch(() => roads),
                    fetch('/api/water').then(r => r.json()).catch(() => waterBodies),
                  ]);
                  if (Array.isArray(freshLocs)) worldLocations = freshLocs;
                  if (Array.isArray(freshRoads)) worldRoads = freshRoads;
                  if (Array.isArray(freshWater)) worldWater = freshWater;
                }

                // A typed seed is used as typed and never rewritten — normalising it
                // looked like the field being cleared and replaced. Only a blank field
                // gets filled in, so the seed just rolled can be written down.
                const typedSeed = (citySeed ?? '').trim();
                const seed = seedFrom(typedSeed);
                // Reported, never written back into the field. Filling the input meant
                // every later regenerate silently rebuilt the same city, which reads as
                // the purge having failed.
                setLastCitySeed?.(String(seed));

                if (!purgeFirst) setReport(undefined);
                start('Generate city');
                const { report: rows, blocks, campusLayouts: layouts = [], openCourts: courts = [], alleys = [], alleyCounts, parkingAreas, roads: finalRoads, buildings: rawBuildings, overpasses: newOverpasses, waterBodies: newWater } = await generateCityChunked(
                  genBounds,
                  {
                    ...generation, overpassDensity, overpasses: raiseStreets, modelRoles, includeReport: true,
                    boundary: drawing ? { points: tracedPoints } : undefined,
                  },
                  { locations: worldLocations, roads: worldRoads, waterBodies: worldWater, library },
                  seededRng(seed)
                );

                // Water first: it shapes where the roads went, so it should exist
                // before they are persisted. Marked generated so a later regenerate
                // clears it without touching anything the GM drew.
                if (newWater.length) start('Save water');
                for (const w of newWater) {
                  const wRes = await fetch('/api/water', {
                    method: 'POST',
                    headers: { ...change, 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                    body: JSON.stringify({ points: w.points, generated: true }),
                  });
                  if (!wRes.ok) throw new Error(`Water creation failed: ${wRes.status}`);
                }
                if (newWater.length > 0) fetchWaterBodies?.();

                if (finalRoads.length > 0) {
                  start('Save roads');
                  const rRes = await fetch('/api/roads', { method: 'POST', headers: { ...change, 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` }, body: JSON.stringify(finalRoads) });
                  if (!rRes.ok) throw new Error(`Road creation failed: ${rRes.status}`);
                }

                if (newOverpasses.length) start('Save bridges');
                for (const o of newOverpasses) {
                  const oRes = await fetch('/api/overpasses', { method: 'POST', headers: { ...change, 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` }, body: JSON.stringify(o) });
                  if (!oRes.ok) throw new Error(`Overpass creation failed: ${oRes.status}`);
                }
                
                // Pedestrian passages share pavement geometry but remain independent of service lanes.
                const walks = [...courts, ...layouts].map(({ passage }, i) => pavedPassage(passage, i, 'court_walk'));
                // Grouping logic for parent_id using SPATIAL GRID for O(N) speed
                const parts = [
                  ...rawBuildings.filter(b => !b.parent_name), ...alleys.map(alleyPavement), ...walks,
                ];
                if (parts.length) start('Save buildings and pavement');
                const roots = await uploadCityLocations(parts, token, 'Building', change);
                if (roots.length) {
                  const children: any[] = [];
                  // Reuse the generator's spatial hash to match each child to a
                  // nearby persisted root in O(1) instead of scanning all roots.
                  const rootGrid = new SpatialGrid();
                  // A wide courtyard can put a wing beyond the root's neighboring cells.
                  // Keep proximity matching for plots with several independent roots.
                  const byPlot = new Map<string, number | null>();
                  for (const r of roots) {
                    rootGrid.add(r);
                    if (r.temp_block_id) byPlot.set(r.temp_block_id, byPlot.has(r.temp_block_id) ? null : r.id);
                  }

                  rawBuildings.filter(b => b.parent_name === 'ROOT' || b.parent_name === 'CORP_ROOT').forEach(c => {
                    const parent = c.temp_block_id ? byPlot.get(c.temp_block_id) : null;
                    if (parent != null) {
                      children.push({ ...c, parent_id: parent });
                      return;
                    }
                    for (const nKey of rootGrid.neighborKeys(c.x, c.z)) {
                      const cell = rootGrid.cells[nKey];
                      if (!cell) continue;
                      const root = cell.find((r: any) => {
                        if (c.temp_block_id && r.temp_block_id) {
                          return c.temp_block_id === r.temp_block_id;
                        }
                        const dist = Math.sqrt((r.x - c.x)**2 + (r.z - c.z)**2);
                        return dist < 20;
                      });
                      if (root) {
                        children.push({ ...c, parent_id: (root as any).id });
                        break;
                      }
                    }
                  });

                  if (children.length) start('Save building details');
                  await uploadCityLocations(children, token, 'Child building', change);
                }

                const bridgeNote = raisedNote(newOverpasses, [...worldWater, ...newWater]);
                const campusNote = detailsEnabled && campusLayouts ? ' / CAMPUSES · ' + layouts.length : '';
                const courtNote = detailsEnabled && openCourts ? ' / OPEN COURTS · ' + courts.length : '';
                const alleyNote = !detailsEnabled ? '' : alleysEnabled ? ' / PAVED ALLEYS · ' + alleys.length : ' / ALLEYS OFF';
                const serviceNote = alleyCounts ? ' / MARKED · ' + alleyCounts.markings + ' / SERVICE PROPS · ' +
                  (alleyCounts.utility + alleyCounts.bins + alleyCounts.loading + alleyCounts.vehicles) : '';
                const garageNote = (active.designs.length ? ' / STANDALONE GARAGES · ' + (parkingAreas?.garages ?? 0) : '') +
                  (active.courts.includes('garage')
                    ? ' / GARAGE COURTS · ' + courts.filter(c => c.kind === 'garage').length : '');
                const parkingNote = !detailsEnabled ? '' : !parking ? ' / PARKING OFF'
                  : !active.streetDensity && !active.bays ? (active.garageDensity || active.courts.includes('garage') ? '' : ' / NO ACTIVE PARKING TYPES')
                  : parkingAreas && (parkingAreas.street || parkingAreas.alley)
                    ? ` / PARKING AREAS · ${parkingAreas.street} STREET + ${parkingAreas.alley} ALLEY-SIDE`
                    : ' / NO STREET OR ALLEY PARKING FIT · CHECK DENSITY AND CLEAR SPACE';
                setReport(rows ? { rows, seed } : undefined);
                setLastPlan(planKey);
                setAdminAlert(`CITY GENERATED: ${blocks.length} SECTORS${bridgeNote}${campusNote}${courtNote}${alleyNote}${serviceNote}${parkingNote}${garageNote}`);
                refreshLocations();
                if (newOverpasses.length > 0) refreshOverpasses?.();
                // Stay on the panel with the area still selected, so layout and
                // density can be adjusted and regenerated without re-selecting.
                // Generating again infills rather than overlapping: placement tests
                // against existing locations, and roads consolidate onto existing ones.
            } catch (err: any) {
              setFailure(err.message || 'Generation failed');
              setReport(undefined);
              console.error(err);
              setAdminAlert(`SYSTEM_ERROR: ${err.message}. Area might be too large or complex.`);
            } finally {
              setCityBusy(false);
            }
  };

  const handleToggleHidden = () => {
    if (!selectedLocation) return;
    const rootId = selectedLocation.parent_id ? selectedLocation.parent_id : selectedLocation.id;
    onToggleHidden(rootId);
  };

  const handleCopy = () => {
    if (!selectedLocation) return;
    
    let root = selectedLocation;
    // If the user selected a child part, resolve the root structure first
    if (selectedLocation.parent_id) {
        const foundRoot = locations.find((l: any) => String(l.id) === String(selectedLocation.parent_id));
        if (foundRoot) root = foundRoot;
    }
    
    const children = locations.filter((l: any) => String(l.parent_id) === String(root.id));
    setCopyBuffer({ root, children });
    setAdminAlert("STRUCTURE_COPIED");
  };

  const handlePaste = async () => {
    if (!copyBuffer) return;
    
    // Spawn at the center of the user's view
    const target = getCenterGroundTarget();
    const offsetX = target.tx - copyBuffer.root.x;
    const offsetZ = target.tz - copyBuffer.root.z;
    
    const newRoot = { ...copyBuffer.root, x: copyBuffer.root.x + offsetX, z: copyBuffer.root.z + offsetZ };
    delete newRoot.id; // explicitly remove id to avoid serialization anomalies

    const res = await fetch('/api/locations', { 
        method: 'POST', 
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` }, 
        body: JSON.stringify(newRoot) 
    });
    
    if (res.ok) {
        const result = await res.json();
        const newRootId = result.data[0].id;
        
        if (copyBuffer.children.length > 0) {
            const newChildren = copyBuffer.children.map((c: any) => {
                const newChild = { ...c, parent_id: Number(newRootId), x: c.x + offsetX, z: c.z + offsetZ };
                delete newChild.id;
                return newChild;
            });
            await fetch('/api/locations', { 
                method: 'POST', 
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` }, 
                body: JSON.stringify(newChildren) 
            });
        }
        setAdminAlert("STRUCTURE_PASTED");
        refreshLocations();
    }
  };

  const resolvedDeleteTarget = deleteTarget?.parent_id ? locations.find((l: any) => l.id === deleteTarget.parent_id) || deleteTarget : deleteTarget;

  return (
    <div className="panel admin-panel" style={{ overflowY: 'auto' }}>
      {adminAlert && createPortal(
        <div className="modal-overlay" style={{ zIndex: 10000 }}>
          <div className={`panel critical-alert admin-notice${adminAlert.startsWith('CITY GENERATED:') ? ' city-complete' : ''}`}>
            <h2 className="alert-text">{adminAlert.startsWith('CITY GENERATED:') ? 'CITY_GENERATOR' : '!! SYSTEM_ALERT !!'}</h2>
            <p>{adminAlert}</p>
            <div className="button-group" style={{marginTop: '20px'}}>
              <button className="upload-btn utility-btn" onClick={() => setAdminAlert(null)}>ACKNOWLEDGE</button>
            </div>
          </div>
        </div>,
        themeRoot()
      )}
      {purgeConfirm && (
        <div className="modal-overlay"><div className="panel critical-alert"><h2 className="alert-text">!! CONFIRM !!</h2><p>{purgeConfirm.label}</p><div className="button-group" style={{marginTop: '20px'}}><button className="upload-btn danger-btn" onClick={() => { purgeConfirm.onConfirm(); setPurgeConfirm(null); }}>CONFIRM</button><button className="utility-btn" onClick={() => setPurgeConfirm(null)}>CANCEL</button></div></div></div>
      )}
      {deleteTarget && resolvedDeleteTarget && (
        <div className="modal-overlay"><div className="panel critical-alert"><h2 className="alert-text">!! CONFIRM DELETE !!</h2><p>DELETE {locations.filter((l: any) => l.parent_id === resolvedDeleteTarget.id).length > 0 ? 'STRUCTURE GROUP' : 'STRUCTURE'}:</p><p className="highlight">[{isUserDefinedName(resolvedDeleteTarget.name) ? resolvedDeleteTarget.name : getStructLabel(resolvedDeleteTarget)}]</p><div className="button-group" style={{marginTop: '20px'}}><button className="upload-btn danger-btn" onClick={executeDelete}>DELETE</button><button className="utility-btn" onClick={() => setDeleteTarget(null)}>CANCEL</button></div></div></div>
      )}
      
      {view === 'list' && (
        <>
          <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center'}}>
            <div style={{display: 'flex', alignItems: 'center', gap: '8px'}}>
              <h3>ADMIN_ACCESS // DATA_NET</h3>
              <span style={{
                fontSize: '0.6rem',
                color: 'var(--cyan)',
                border: '1px solid var(--cyan)',
                padding: '1px 5px',
                borderRadius: '3px',
                textShadow: '0 0 3px var(--cyan)',
                fontFamily: 'monospace',
                background: 'rgba(0, 255, 255, 0.05)'
              }}>
                FPS: {fps}
              </span>
            </div>
            <button className="utility-btn" onClick={handleUndo} disabled={undoing || cityBusy} title="UNDO LAST CHANGE" style={{fontSize: '0.65rem', padding: '2px 8px'}}>⟲ UNDO</button>
          </div>

          {/* Tab bar */}
          <div style={{display: 'flex', borderBottom: '1px solid var(--green)', marginTop: '8px', marginBottom: '12px'}}>
            {(['city', 'export', 'game', 'players'] as const).map(tab => (
              <button
                key={tab}
                onClick={() => setAdminTab(tab)}
                className={tab === 'players' && adminTab !== tab && pendingRequests?.length > 0 ? 'unread-flash' : undefined}
                style={{
                  flex: 1,
                  padding: '5px 4px',
                  fontSize: '0.65rem',
                  fontFamily: 'monospace',
                  letterSpacing: '1px',
                  background: adminTab === tab ? 'color-mix(in srgb, var(--green) 12%, transparent)' : 'transparent',
                  color: adminTab === tab ? 'var(--green)' : 'color-mix(in srgb, var(--green) 50%, transparent)',
                  border: 'none',
                  borderBottom: adminTab === tab ? '2px solid var(--green)' : '2px solid transparent',
                  cursor: 'pointer',
                }}
              >
                {tab.toUpperCase()}{tab === 'players' && pendingRequests?.length > 0 && <span> [{pendingRequests.length}]</span>}
              </button>
            ))}
          </div>

          {/* ── CITY TAB ── */}
          {adminTab === 'city' && <>
          {!isBatchSelecting && (selectedLocation || copyBuffer) && (
            <div className="panel selection-panel" style={{marginBottom: '10px'}}>
              <button className="close-btn" onClick={() => setSelectedLocation(null)}>X</button>
              {selectedLocation && (
                <>
                  <h4>CURRENT_SELECTION:</h4>
                  <p className="highlight">{isUserDefinedName(selectedLocation.name) ? selectedLocation.name : getStructLabel(selectedLocation)}</p>
                  <div className="button-group">
                    <button className="upload-btn" onClick={() => startEdit(selectedLocation)}>EDIT</button>
                    <button className="upload-btn" onClick={handleCopy}>COPY</button>
                    <button className="upload-btn danger-btn" onClick={() => setDeleteTarget(selectedLocation)}>DEL</button>
                  </div>
                  <button
                    className="upload-btn"
                    style={{ width: '100%', marginTop: '6px', backgroundColor: selectedLocation.is_hidden ? '#444' : 'transparent', borderColor: '#888', color: '#aaa' }}
                    onClick={handleToggleHidden}
                  >
                    {selectedLocation.is_hidden ? 'REVEAL_STRUCTURE' : 'HIDE_STRUCTURE'}
                  </button>
                  {enterMapOf(selectedLocation.id)}
                </>
              )}
              {copyBuffer && (
                <div style={{marginTop: selectedLocation ? '10px' : '0'}}>
                  <button className="upload-btn" style={{width: '100%', borderColor: 'var(--cyan)', color: 'var(--cyan)'}} onClick={handlePaste}>
                    PASTE: {isUserDefinedName(copyBuffer.root.name) ? copyBuffer.root.name : getStructLabel(copyBuffer.root)}
                  </button>
                </div>
              )}
            </div>
          )}
          {!isBatchSelecting && selectedBridge && (
            <div className="panel selection-panel" style={{marginBottom: '10px'}}>
              <button className="close-btn" onClick={() => setSelectedBridge(null)}>X</button>
              <h4>CURRENT_SELECTION:</h4>
              <p className="highlight">{selectedBridge.label}</p>
              <div className="button-group">
                <button className="upload-btn" onClick={() => { setBridgeInForm({ id: selectedBridge.id, points: selectedBridge.row.points }); setView('bridge_editor'); }}>EDIT</button>
                <button className="upload-btn danger-btn" onClick={() => setPurgeConfirm({ label: `DELETE BRIDGE [${selectedBridge.label}]?`, onConfirm: () => deleteBridge(selectedBridge) })}>DEL</button>
              </div>
              {enterMapOf(battlePlaceOf(selectedBridge.id))}
            </div>
          )}
          <button className="upload-btn" onClick={startNew}>+ ADD_NEW_STRUCTURE</button>
          <button className={`utility-btn ${isPlantingTrees ? 'active' : ''}`} onClick={() => setIsPlantingTrees(!isPlantingTrees)} style={{marginTop: '10px', width: '100%'}}>{isPlantingTrees ? 'PLANTING_TREES: ON' : 'PLANTING_TREES: OFF'}</button>
          {isPlantingTrees && (
              <div style={{marginTop: '10px', padding: '10px', border: '1px solid var(--green)', background: 'color-mix(in srgb, var(--green) 10%, transparent)'}}>
                  <label style={{fontSize: '0.7rem', color: 'var(--green)'}}>TREES_PER_CLICK: {treeBatchSize}</label>
                  <input type="range" min="1" max="20" value={treeBatchSize} onChange={e => setTreeBatchSize(parseInt(e.target.value))} style={{width: '100%'}} />
              </div>
          )}
          <div style={{display: 'flex', gap: '10px', marginTop: '10px'}}>
              <button className="utility-btn" style={{flex: 1}} onClick={() => { 
                setSelectedLocation(null); 
                const { tx, tz } = getCenterGroundTarget();
                setTargetObject({ position: new THREE.Vector3(tx, 0, tz), rotation: new THREE.Euler(), scale: new THREE.Vector3(1,1,1) });
                setView('generator'); generateBlock(); 
              }}>+ BLOCK_GEN</button>
              <button className="utility-btn" style={{flex: 1}} onClick={() => { setSelectedLocation(null); setRoadSelectionBounds(null); setLookingAround?.(false); setView('city_gen'); }}>+ CITY_GEN</button>
          </div>
          <div style={{display: 'flex', gap: '10px', marginTop: '10px'}}>
              <button className="utility-btn" style={{flex: 1}} onClick={() => { setSelectedLocation(null); setRoadTrail([]); setView('draw_roads'); }}>+ DRAW_ROADS</button>
              <button className="utility-btn" style={{flex: 1}} onClick={() => { setSelectedLocation(null); setWaterTrail([]); setView('draw_water'); }}>+ DRAW_WATER</button>
          </div>
          <div style={{display: 'flex', gap: '10px', marginTop: '10px'}}>
              <button className="utility-btn" style={{flex: 1}} onClick={() => { setSelectedLocation(null); setDistrictSelection([]); setEditingDistrict(null); setAssigningDistrict(null); setView('district'); }}>+ MNG_DISTRICT</button>
              <button className="utility-btn" style={{flex: 1}} onClick={() => { setSelectedLocation(null); setJoinSelection([]); setView('join'); }}>+ CUSTOM_STRUCT</button>
          </div>
          <div style={{display: 'flex', gap: '10px', marginTop: '10px'}}>
              <button className="utility-btn enemy-btn" style={{flex: 1}} onClick={startNewEnemy}>+ ADD_ENEMY</button>
              <button className="utility-btn friendly-btn" style={{flex: 1}} onClick={startNewFriendly}>+ ADD_FRIENDLY</button>
          </div>
          <button className="utility-btn" style={{marginTop: '10px', width: '100%'}} onClick={() => setView('signs')}>+ CUSTOM_SIGNS ({(signs || []).length})</button>
          <div style={{ marginTop: '10px', borderTop: '1px solid var(--green)', paddingTop: '10px' }}>
              <label style={{ fontSize: '0.8rem', display: 'block', marginBottom: '5px' }}>
                  GLOBAL MAP SCALE (FT/UNIT): {tempCityMapScale !== null ? tempCityMapScale : (globalSettings?.map_scale_multiplier || 5)}
              </label>
              <div style={{ display: 'flex', gap: '5px', alignItems: 'center' }}>
                  <input type="range" min="0.1" max="50" step="0.1" 
                      value={tempCityMapScale !== null ? tempCityMapScale : (globalSettings?.map_scale_multiplier || 5)}
                      onChange={(e) => setTempCityMapScale(e.target.value)} style={{ flex: 1 }} />
                  <input type="number" step="0.1" 
                      value={tempCityMapScale !== null ? tempCityMapScale : (globalSettings?.map_scale_multiplier || 5)}
                      onChange={(e) => setTempCityMapScale(e.target.value)} style={{ width: '60px', backgroundColor: '#222', color: 'var(--green)', border: '1px solid var(--green)', padding: '5px' }} />
                  <button className="utility-btn" onClick={() => {
                      if (tempCityMapScale === null) return;
                      fetch('/api/settings', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                          body: JSON.stringify({ key: 'map_scale_multiplier', value: !isNaN(parseFloat(tempCityMapScale.toString())) ? parseFloat(tempCityMapScale.toString()) : 5 })
                      }).then(() => {
                          setTempCityMapScale(null);
                          fetchGlobalSettings();
                      });
                  }}>APPLY</button>
              </div>
          </div>

          <div style={{display: 'flex', gap: '12px', flexWrap: 'wrap', marginTop: '10px', paddingTop: '10px', borderTop: '1px solid var(--green)'}}>
            <label style={{display: 'flex', alignItems: 'center', gap: '4px', cursor: 'pointer', fontSize: '0.7rem'}}>
              <input type="checkbox" checked={renderSidewalks ?? true} onChange={e => setRenderSidewalks(e.target.checked)} />
              SIDEWALKS
            </label>
            <label style={{display: 'flex', alignItems: 'center', gap: '4px', cursor: 'pointer', fontSize: '0.7rem'}}>
              <input type="checkbox" checked={renderSignage ?? false} onChange={e => setRenderSignage(e.target.checked)} />
              SIGNAGE
            </label>
            <label style={{display: 'flex', alignItems: 'center', gap: '4px', cursor: 'pointer', fontSize: '0.7rem'}}>
              <input type="checkbox" checked={streetLights} onChange={e => setStreetLights(e.target.checked)} />
              STREET LIGHTS
            </label>
            <label style={{display: 'flex', alignItems: 'center', gap: '4px', cursor: 'pointer', fontSize: '0.7rem'}}
              title="Show triangle lines on buildings. Turn off to keep only structural edges.">
              <input type="checkbox" checked={renderMeshLines ?? false} onChange={e => setRenderMeshLines(e.target.checked)} />
              MESH LINES
            </label>
          </div>
          {renderSignage && (
            <GameFolder id="signs" name="SIGN SETTINGS">
              <label style={{fontSize: '0.7rem', opacity: 0.8}}>SIGN_DENSITY: {(signageDensity ?? 1).toFixed(1)}</label>
              <input type="range" min="0.5" max="5" step="0.5" value={signageDensity ?? 1} onChange={e => setSignageDensity(parseFloat(e.target.value))} style={{width: '100%', boxSizing: 'border-box', margin: 0}} />
              <SignSwitches banners={bigBanners} onBanners={setBigBanners} moving={movingSigns} onMoving={setMovingSigns} lines={lightLines} onLines={setLightLines} onArt={onOpenSignArt} />
            </GameFolder>
          )}
          {streetLights && <LightSettings density={lightDensity} onDensity={setLightDensity} />}
          {/* The light of the signs and of the street lights alike. */}
          {(renderSignage || streetLights) && <OnOff name="GROUND GLOW" on={groundGlow} onPick={setGroundGlow} />}
          <TrafficSwitch level={traffic} onChange={setTraffic} />

          <button className={`utility-btn ${isBatchSelecting ? 'active' : ''}`} style={{marginTop: '10px', width: '100%'}} onClick={() => { if (isBatchSelecting) setSelectedIds([]); setIsBatchSelecting(!isBatchSelecting); }}>{isBatchSelecting ? 'CANCEL_SELECTION' : 'BATCH_SELECT_DELETE'}</button>
          {isBatchSelecting && <button className="upload-btn danger-btn" style={{marginTop: '10px'}} onClick={batchDelete}>DELETE_SELECTED ({selectedIds.length})</button>}
          <div style={{marginTop: '10px', borderTop: '1px solid var(--green)', paddingTop: '10px'}}>
            <button className="utility-btn danger-btn" style={{width: '100%'}} onClick={() => setView('purge_roads')}>PURGE_ROADS</button>
            <button className="utility-btn danger-btn" style={{marginTop: '5px', width: '100%'}} onClick={() => setPurgeConfirm({ label: 'DELETE ALL WATER?', onConfirm: async () => { const res = await fetch('/api/water', { method: 'DELETE', headers: { 'Authorization': `Bearer ${token}` } }); if (res.ok) { setAdminAlert("ALL WATER CLEARED"); if (fetchWaterBodies) fetchWaterBodies(); } } })}>PURGE_ALL_WATER</button>
          </div>
          {!secureModeEnabled && <button onClick={onLogout} className="logout-btn">EXIT_ADMIN_MODE</button>}
          </> /* end CITY tab */}

          {/* ── GAME TAB ── */}
          {adminTab === 'export' && (<>
          {/* Names CITY_DATA_BASE explicitly: "export" most plausibly reads as
              exporting map data, which is that panel's job, not this one's. */}
          <div style={{fontSize: '0.7rem', border: '1px dashed var(--green)', padding: '10px', marginBottom: '12px', opacity: 0.85}}>
            <p>Renders the city as a top-down image or video for sharing and printing.</p>
            <p style={{marginTop: '6px', opacity: 0.75}}>This does not save or back up your map — use CITY_DATA_BASE for that.</p>
          </div>
          {onExportPng && (
            <div>
            <div style={{display: 'flex', gap: '16px', marginBottom: '10px', flexWrap: 'wrap'}}>
              <label style={{display: 'flex', alignItems: 'center', gap: '4px', cursor: 'pointer', fontSize: '0.7rem'}}>
                <input type="checkbox" checked={exportIncludeGrid} onChange={e => setExportIncludeGrid(e.target.checked)} />
                INCLUDE_GRID
              </label>
              <label style={{display: 'flex', alignItems: 'center', gap: '4px', cursor: 'pointer', fontSize: '0.7rem'}}>
                <input type="checkbox" checked={exportIncludeHidden} onChange={e => setExportIncludeHidden(e.target.checked)} />
                INCLUDE_HIDDEN
              </label>
              <label style={{display: 'flex', alignItems: 'center', gap: '4px', cursor: 'pointer', fontSize: '0.7rem'}}>
                <input type="checkbox" checked={exportIncludeTokens} onChange={e => setExportIncludeTokens(e.target.checked)} />
                INCLUDE_TOKENS
              </label>
              <label style={{display: 'flex', alignItems: 'center', gap: '4px', cursor: 'pointer', fontSize: '0.7rem'}} title="PNG only — WebM has no dependable alpha channel">
                <input type="checkbox" checked={exportTransparent} onChange={e => setExportTransparent(e.target.checked)} />
                TRANSPARENT_BG
              </label>
            </div>
            <label htmlFor="export-png-width" style={{fontSize: '0.7rem', opacity: 0.8, display: 'block', marginBottom: '4px'}}>RESOLUTION <span style={{opacity: 0.6}}>(VIDEO CAPS AT 2K)</span></label>
            <select
              id="export-png-width"
              value={exportWidth}
              onChange={e => setExportWidth(parseInt(e.target.value))}
              style={{width: '100%', marginBottom: '10px', backgroundColor: '#222', color: 'var(--green)', border: '1px solid var(--green)', padding: '4px', fontSize: '0.7rem'}}
            >
              {PNG_EXPORT_PRESETS.map(p => (
                <option key={p.width} value={p.width}>
                  {p.label} ({p.width} PX){p.width === DEFAULT_PNG_EXPORT_WIDTH ? ' — DEFAULT' : ''}
                </option>
              ))}
            </select>
            <label htmlFor="export-duration" style={{fontSize: '0.7rem', opacity: 0.8, display: 'block', marginBottom: '4px'}}>RECORD_LENGTH <span style={{opacity: 0.6}}>(VIDEO ONLY)</span></label>
            <select
              id="export-duration"
              value={exportDuration}
              onChange={e => setExportDuration(parseInt(e.target.value))}
              disabled={isRecording}
              style={{width: '100%', marginBottom: '10px', backgroundColor: '#222', color: 'var(--green)', border: '1px solid var(--green)', padding: '4px', fontSize: '0.7rem'}}
            >
              {RECORD_DURATIONS.map(d => (
                <option key={d} value={d}>{d} SECONDS{d === MAX_RECORD_SECONDS ? ' — DEFAULT' : ''}</option>
              ))}
            </select>
            {isRecording && (
              <div style={{display: 'flex', justifyContent: 'space-between', fontSize: '0.7rem', marginBottom: '8px'}}>
                <span style={{color: '#ff4444'}}>● REC</span>
                <span>{recordSecondsLeft}s REMAINING</span>
              </div>
            )}
            <div style={{display: 'flex', gap: '10px'}}>
              <button className="utility-btn" style={{flex: 1}} disabled={isExporting || isRecording}
                onClick={() => onExportPng({ includeHidden: exportIncludeHidden, includeTokens: exportIncludeTokens, includeGrid: exportIncludeGrid, transparent: exportTransparent, width: exportWidth, mapName: globalSettings?.active_map_name })}>
                {isExporting ? 'EXPORTING…' : 'EXPORT_PNG'}
              </button>
              {isRecording ? (
                <button className="utility-btn enemy-btn" style={{flex: 1}} onClick={() => onStopRecording?.()}>STOP_RECORDING</button>
              ) : (
                <button className="utility-btn" style={{flex: 1}} disabled={isExporting}
                  onClick={() => onStartRecording?.({ includeHidden: exportIncludeHidden, includeTokens: exportIncludeTokens, includeGrid: exportIncludeGrid, durationSeconds: exportDuration, mapName: globalSettings?.active_map_name })}>
                  RECORD_MAP
                </button>
              )}
            </div>
            </div>
          )}

          </>)}

          {adminTab === 'game' && (
            <>
              <TTRPGSystemPanel token={token} mainAdmin={isPrimaryAdmin} onOpenNpcLibrary={onOpenNpcLibrary} onOpenSystems={onOpenSystems} activeUsers={activeUsers} />
              {/* A custom game's rests (4f5), in play rather than setup, so out of TTRPG_SYSTEM (R2b). */}
              {isCustomSystem(gameSystem) && (
                <GameFolder id="rests" name="RESTS">
                  <GameRestsPanel token={token} system={gameSystem} npcs={npcsOnMap(locations || [], view, activeBattleMapData)} socket={socketRef.current} />
                  <RefillLuck system={gameSystem} socketOf={() => socketRef.current} />
                  <RefillPools system={gameSystem} socketOf={() => socketRef.current} />
                </GameFolder>
              )}
              {/* Money, which a custom system with the bank off does not have (3b2b): a folder, the
                  bank's sounds in it, that the GM can shut to save room (the user, 2026-10-30). */}
              {bankOn && (
                <GameFolder id="bank" name={asLabel(word('bank', 'singular', 'BANK'))}>
                  <CurrencyIconPanel token={token} globalSettings={globalSettings} fetchGlobalSettings={fetchGlobalSettings} system={gameSystem} />
                  <button onClick={() => setIsAdminPayOpen(true)} className="utility-btn" style={{ width: '100%' }}>PAY_PLAYERS</button>
                  <BankSoundsPanel token={token} globalSettings={globalSettings} fetchGlobalSettings={fetchGlobalSettings} />
                </GameFolder>
              )}
              {/* A line under the folders: what the GM hands out and what it is worth below (the user, 2026-10-30). */}
              <div aria-hidden style={{ margin: '10px 0 5px', borderTop: '1px solid var(--green)' }} />
              {/* Beside PAY_PLAYERS because it is the same gesture at the end of a
                  session, and deliberately named for what it does: that one splits a pot,
                  this one gives each character the same number.
                  Hidden where the system has no experience at all - Cyberpunk RED spends
                  Improvement Points and Shadowrun spends Karma - rather than offering a
                  button whose only outcome is a window saying no. */}
              {xpAvailable(globalSettings['game_system']) && (
                <button onClick={() => setIsAdminXpOpen(true)} className="utility-btn" style={{ width: '100%', marginTop: '5px' }}>{isCustomSystem(globalSettings['game_system']) && !getTemplate(globalSettings['game_system']).levels?.table && !getTemplate(globalSettings['game_system']).spend ? 'LEVEL_UP_PLAYERS' : 'AWARD_EXPERIENCE'}</button>
              )}
              {/* Beside PAY_PLAYERS, the other way the GM hands things out (4g4). Free: shops and the
                  bank needn't be on, only GIVE ITEM itself. */}
              {giveAvailable(gameSystem) && setIsGiveOpen && (
                <button onClick={() => setIsGiveOpen(true)} className="utility-btn" style={{ width: '100%', marginTop: '5px' }}>GIVE_ITEM</button>
              )}
              {/* What shops pay for second-hand goods. Beside the other two money controls
                  because it is the same kind of decision: how much the party is worth. */}
              {shopsAvailable(globalSettings['game_system']) && (
                <BuybackPanel
                  token={token}
                  globalSettings={globalSettings}
                  fetchGlobalSettings={fetchGlobalSettings}
                />
              )}
              {/* Beside the buy-back rate because both are about what shops trade in.
                  Its own window, because a paste box and a preview table do not fit in
                  a panel this narrow. Also where GIVE ITEM's loot comes from, so a game
                  with no shops keeps it while GIVE ITEM is on (the user's call, 2026-10-13). */}
              {cataloguesAvailable(globalSettings['game_system']) && (
                <button
                  onClick={() => setIsCatalogueOpen?.(true)}
                  className="utility-btn"
                  style={{ width: '100%', marginTop: '8px' }}
                >{asLabel(word('shop', 'singular', 'SHOP'))}_CATALOGUES</button>
              )}
              <TokenSwitches token={token} globalSettings={globalSettings} fetchGlobalSettings={fetchGlobalSettings} />
              <CharacterSwitching token={token} globalSettings={globalSettings} fetchGlobalSettings={fetchGlobalSettings} />
              <div style={{marginTop: '10px', borderTop: '1px solid var(--green)', paddingTop: '10px'}}>
                <button className="utility-btn danger-btn" style={{width: '100%'}} onClick={() => setPurgeConfirm({ label: 'CLEAR ALL CHAT HISTORY?', onConfirm: async () => { await fetch('/api/chat/purge', { method: 'POST', headers: { 'Authorization': `Bearer ${token}` } }); } })}>PURGE_CHAT_HISTORY</button>
                <button className="utility-btn danger-btn" style={{marginTop: '5px', width: '100%'}} onClick={() => setPurgeConfirm({ label: 'CLEAR ALL DICE ROLL HISTORY?', onConfirm: () => { socketRef.current.emit('purgeDiceHistory', { token }); setAdminAlert("DICE ROLL HISTORY CLEARED"); } })}>PURGE_ROLL_HISTORY</button>
              </div>
            </>
          )}

          {/* ── PLAYERS TAB ── */}
          {adminTab === 'players' && (
            <>
              {pendingRequests.map((req: any, i: number) => {
                const { name, opens } = requestedPlace(req, locations, bridges);
                return (
                <div key={i} className="panel" style={{marginBottom: '10px', borderColor: 'var(--green)'}}>
                  <h4>EDIT_REQUEST: {req.userName}</h4>
                  <p style={{fontSize: '0.7rem'}}>TARGET: {name}{!opens && ' · NO LONGER ON THE MAP'}</p>
                  <div className="button-group" style={{marginTop: '10px'}}>
                    <button className="upload-btn" disabled={!opens} onClick={() => {
                      socketRef.current.emit('approveEditing', { userId: req.userId, ...opens });
                      setPendingRequests((prev: any[]) => prev.filter(r => r.userId !== req.userId));
                    }}>APPROVE</button>
                    <button className="upload-btn danger-btn" onClick={() => {
                      socketRef.current.emit('denyEditing', { userId: req.userId });
                      setPendingRequests((prev: any[]) => prev.filter(r => r.userId !== req.userId));
                    }}>DENY</button>
                  </div>
                </div>
                );
              })}
              {activeUserEditing && (
                <div className="panel" style={{marginBottom: '10px', borderColor: 'var(--danger)'}}>
                  <h4>EDITING_NOW: {activeUserEditing.userName || activeUserEditing.userId}</h4>
                  <button className="upload-btn danger-btn" onClick={() => socketRef.current.emit('revokeEditing', { userId: activeUserEditing.userId })}>KICK_EDITOR</button>
                </div>
              )}
              {isPrimaryAdmin && (() => {
                const onlineUsers = (activeUsers || []).filter((u: any) => !u.isAdmin && !u.isNPC);
                const onlineNames: string[] = onlineUsers.map((u: any) => u.userName);
                const offlineNames: string[] = [...new Set<string>(
                  locations
                    .filter((l: any) => l.shape === 'rhombus' && l.owner && !l.owner.startsWith('enemy_') && !l.owner.startsWith('friendly_'))
                    .map((l: any) => l.owner)
                    .filter((name: string) => !onlineNames.includes(name))
                )];
                return (
                  <>
                    <div className="location-list" style={{marginBottom: '10px'}}>
                      <h4 style={{display: 'flex', alignItems: 'center', marginBottom: '6px'}}>
                        <span style={{width: '8px', height: '8px', borderRadius: '50%', background: 'var(--green)', display: 'inline-block', marginRight: '8px', boxShadow: '0 0 4px var(--green)'}} />
                        ONLINE ({onlineNames.length})
                      </h4>
                      {onlineNames.length === 0 && <p style={{fontSize: '0.65rem', opacity: 0.5, paddingLeft: '16px'}}>No players online.</p>}
                      {onlineUsers.map((u: any) => (
                        <div key={u.userName} style={{display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', padding: '4px 4px 4px 16px'}}>
                          <div style={{display: 'flex', alignItems: 'center', gap: '6px', overflow: 'hidden'}}>
                            <span style={{fontSize: '0.7rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap'}}>{u.userName}</span>
                            {u.isTemporaryAdmin && <span style={{fontSize: '0.55rem', color: 'var(--warning)', opacity: 0.8}}>TEMP_ADMIN</span>}
                          </div>
                          <button
                            className={`utility-btn ${u.isTemporaryAdmin ? 'danger-btn' : ''}`}
                            style={{fontSize: '0.55rem', padding: '2px 6px', flexShrink: 0}}
                            onClick={() => u.isTemporaryAdmin ? onRevokeAccess(u.userName) : onGrantAccess(u.userName)}
                          >
                            {u.isTemporaryAdmin ? 'REVOKE_ADMIN' : 'GRANT_ADMIN'}
                          </button>
                        </div>
                      ))}
                    </div>
                    <div className="location-list">
                      <h4 style={{cursor: 'pointer', display: 'flex', alignItems: 'center', marginBottom: '6px'}} onClick={() => setShowOfflinePlayers(!showOfflinePlayers)}>
                        <span style={{width: '20px', display: 'inline-block'}}>{showOfflinePlayers ? '▼' : '▶'}</span>
                        <span style={{width: '8px', height: '8px', borderRadius: '50%', background: '#444', display: 'inline-block', marginRight: '8px'}} />
                        OFFLINE ({offlineNames.length})
                      </h4>
                      {showOfflinePlayers && offlineNames.map((name: string) => (
                        <div key={name} style={{padding: '4px 4px 4px 36px', fontSize: '0.7rem', opacity: 0.4}}>{name}</div>
                      ))}
                    </div>
                  </>
                );
              })()}
            </>
          )}
        </>
      )}

      {view === 'draw_roads' && (
        <>
          <header style={{marginBottom: '10px'}}><h3>DRAW_ROADS</h3><button onClick={() => { setView('list'); setRoadTrail([]); }} className="close-btn" style={{position: 'static'}}>X</button></header>
          <div className="editor-controls">
              <label style={{fontSize: '0.7rem'}}>LAYER</label>
              <div className="button-group" style={{marginTop: '5px'}}>
                  <button className={(roadLayerMode || 'road') === 'road' ? 'active' : ''} onClick={() => setRoadLayerMode?.('road')}>ROAD</button>
                  <button className={roadLayerMode === 'overpass' ? 'active' : ''} onClick={() => setRoadLayerMode?.('overpass')}>OVERPASS</button>
              </div>
              <label style={{fontSize: '0.7rem', marginTop: '10px', display: 'block'}}>DRAWING_MODE</label>
              <div className="button-group" style={{marginTop: '5px'}}>
                  <button className={roadDrawMode === 'free' ? 'active' : ''} onClick={() => { setRoadDrawMode('free'); }}>FREE_DRAW</button>
                  <button className={roadDrawMode === 'straight' ? 'active' : ''} onClick={() => { setRoadDrawMode('straight'); }}>STRAIGHT</button>
              </div>
              <button className={`utility-btn ${snapToGrid ? 'active' : ''}`} onClick={() => setSnapToGrid(!snapToGrid)} style={{marginTop: '10px', width: '100%'}}>{snapToGrid ? 'SNAP_TO_GRID: ON' : 'SNAP_TO_GRID: OFF'}</button>
              <div style={{marginTop: '10px'}}>
                <label style={{fontSize: '0.7rem'}}>ROAD_THICKNESS: {drawingRoadWidth.toFixed(1)}</label>
                <input type="range" min="0.5" max="10" step="0.1" value={drawingRoadWidth} onChange={(e) => setDrawingRoadWidth(parseFloat(e.target.value))} style={{width: '100%'}} />
              </div>
              {roadLayerMode === 'overpass' && (
                <>
                  <div style={{marginTop: '10px'}}>
                    <label style={{fontSize: '0.7rem'}}>HEIGHT: {(overpassHeight ?? 8).toFixed(1)}</label>
                    <input type="range" min="2" max="30" step="0.5" value={overpassHeight ?? 8} onChange={(e) => setOverpassHeight?.(parseFloat(e.target.value))} style={{width: '100%'}} />
                  </div>
                  <div style={{marginTop: '10px'}}>
                    <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px'}}>
                      <label style={{fontSize: '0.7rem'}}>RAMP_LENGTH</label>
                      <label style={{fontSize: '0.7rem', display: 'flex', alignItems: 'center', gap: '4px', cursor: 'pointer'}}>
                        <input type="checkbox" checked={overpassSplitRamps ?? false} onChange={(e) => setOverpassSplitRamps?.(e.target.checked)} />
                        SPLIT
                      </label>
                    </div>
                    {overpassSplitRamps ? (
                      <>
                        <label style={{fontSize: '0.65rem', opacity: 0.8}}>START: {(overpassRampLengthStart ?? 20).toFixed(0)}</label>
                        <input type="range" min="0" max="160" step="1" value={overpassRampLengthStart ?? 20} onChange={(e) => setOverpassRampLengthStart?.(parseFloat(e.target.value))} style={{width: '100%'}} />
                        <label style={{fontSize: '0.65rem', opacity: 0.8}}>END: {(overpassRampLengthEnd ?? 20).toFixed(0)}</label>
                        <input type="range" min="0" max="160" step="1" value={overpassRampLengthEnd ?? 20} onChange={(e) => setOverpassRampLengthEnd?.(parseFloat(e.target.value))} style={{width: '100%'}} />
                      </>
                    ) : (
                      <>
                        <label style={{fontSize: '0.65rem', opacity: 0.8}}>{(overpassRampLength ?? 20).toFixed(0)}</label>
                        <input type="range" min="0" max="160" step="1" value={overpassRampLength ?? 20} onChange={(e) => setOverpassRampLength?.(parseFloat(e.target.value))} style={{width: '100%'}} />
                      </>
                    )}
                  </div>
                </>
              )}
          </div>
          <div style={{marginTop: '15px', fontSize: '0.7rem', border: '1px dashed var(--green)', padding: '10px'}}><p>PATHS_DRAWN: {roadTrail.length}</p><p>TOTAL_NODES: {roadTrail.reduce((acc, curr) => acc + curr.length, 0)}</p><p style={{opacity: 0.7, marginTop: '5px'}}>HOLD LEFT-CLICK TO DRAW PATH</p><button className="utility-btn" style={{marginTop: '10px', width: '100%'}} onClick={() => setRoadTrail([])}>CLEAR_ALL_DRAWINGS</button></div>
          <button className="upload-btn" style={{marginTop: '15px'}} onClick={async () => {
                if (roadTrail.length === 0) return setAdminAlert("DRAW A PATH FIRST");
                const roadWidth = drawingRoadWidth;
                let allNewSegments: any[] = [];
                const overpassPaths: { x: number; z: number }[][] = [];

                for (const path of roadTrail) {
                    if (path.length < 2) continue;
                    let currentPath = path.map(p => p.clone());
                    
                    // --- STEP 1: SNAPPING ---
                    const snapDist = 5;
                    const snapToExisting = (pos: THREE.Vector3) => {
                      let bestDist = snapDist; let bestPos = pos;
                      roads.forEach(r => {
                        const p1 = new THREE.Vector3(r.x1, 0, r.z1); const p2 = new THREE.Vector3(r.x2, 0, r.z2);
                        const d1 = pos.distanceTo(p1); const d2 = pos.distanceTo(p2);
                        if (d1 < bestDist) { bestDist = d1; bestPos = p1; }
                        if (d2 < bestDist) { bestDist = d2; bestPos = p2; }
                      });
                      return bestPos;
                    };
                    currentPath[0] = snapToExisting(currentPath[0]);
                    currentPath[currentPath.length - 1] = snapToExisting(currentPath[currentPath.length - 1]);

                    // --- STEP 2: SMOOTHING ---
                    for (let iter = 0; iter < 3; iter++) {
                        for (let i = 1; i < currentPath.length - 1; i++) {
                            currentPath[i].lerp(currentPath[i-1].clone().lerp(currentPath[i+1], 0.5), 0.5);
                        }
                    }

                    if (roadLayerMode === 'overpass') {
                      overpassPaths.push(currentPath.map(p => ({ x: p.x, z: p.z })));
                      continue;
                    }

                    for (let i = 0; i < currentPath.length - 1; i++) {
                      allNewSegments.push({ x1: currentPath[i].x, z1: currentPath[i].z, x2: currentPath[i+1].x, z2: currentPath[i+1].z, width: roadWidth });
                    }
                }

                if (roadLayerMode === 'overpass') {
                  if (overpassPaths.length === 0) return setAdminAlert("NO VALID PATHS DRAWN");
                  const change = newChange();
                  for (const pts of overpassPaths) {
                    await fetch('/api/overpasses', { method: 'POST', headers: { ...change, 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` }, body: JSON.stringify({
                      points: pts, height: overpassHeight ?? 8, width: roadWidth,
                      ramp_length: overpassRampLength ?? 20,
                      ramp_length_start: overpassSplitRamps ? (overpassRampLengthStart ?? 20) : null,
                      ramp_length_end: overpassSplitRamps ? (overpassRampLengthEnd ?? 20) : null,
                      pillar_spacing: 12,
                    }) });
                  }
                  setAdminAlert(`OVERPASS GENERATED: ${overpassPaths.length} SPAN${overpassPaths.length > 1 ? 'S' : ''}`);
                  refreshOverpasses?.(); setView('list'); setRoadTrail([]);
                  return;
                }

                if (allNewSegments.length === 0) return setAdminAlert("NO VALID PATHS DRAWN");

                const finalSegments = joinDrawn(consolidateRoads(allNewSegments, roads), roads);
                await fetch('/api/roads', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` }, body: JSON.stringify(finalSegments) });
                setAdminAlert(`DRAWN NETWORK GENERATED: ${finalSegments.length} SEGMENTS`); refreshLocations(); setView('list'); setRoadTrail([]);
            }}>GENERATE_FROM_DRAWINGS</button>
        </>
      )}

      {view === 'signs' && (
        <SignEditor
          token={token}
          signs={signs || []}
          fetchSigns={fetchSigns}
          remoteFonts={remoteFonts || []}
          setRemoteFonts={setRemoteFonts}
          isPlacingSign={isPlacingSign}
          setIsPlacingSign={setIsPlacingSign}
          pendingSignPos={pendingSignPos}
          setPendingSignPos={setPendingSignPos}
          selectedSignId={selectedSignId}
          setSelectedSignId={setSelectedSignId}
          signTransformMode={signTransformMode}
          setSignTransformMode={setSignTransformMode}
          signTransformActive={signTransformActive}
          setSignTransformActive={setSignTransformActive}
          handleUpdateSign={handleUpdateSign}
          controlsRef={controlsRef}
          signMesh={signMesh}
          onClose={() => setView('list')}
        />
      )}

      {view === 'purge_roads' && (
        <>
          <header style={{marginBottom: '10px'}}>
            <h3>PURGE_ROADS</h3>
            <button onClick={() => { setView('list'); setRoadPurgeConfirming(false); }} className="close-btn" style={{position: 'static'}}>X</button>
          </header>
          <div className="editor-controls">
            <label style={{fontSize: '0.7rem'}}>TOOL</label>
            <div className="button-group" style={{marginTop: '5px'}}>
              <button className={roadEraseMode === 'segment' ? 'active' : ''} onClick={() => setRoadEraseMode('segment')}>ERASER</button>
              <button className={roadEraseMode === 'path' ? 'active' : ''} onClick={() => setRoadEraseMode('path')}>SELECTOR</button>
            </div>
          </div>
          <div style={{marginTop: '15px', fontSize: '0.7rem', border: '1px dashed var(--green)', padding: '10px', opacity: 0.7}}>
            {roadEraseMode === 'segment'
              ? 'CLICK A SEGMENT ON THE MAP TO DELETE IT'
              : 'CLICK ANY SEGMENT TO DELETE THE FULL CONNECTED ROAD PATH'}
          </div>
          <div style={{marginTop: '10px', fontSize: '0.7rem', border: '1px dashed #ff3300', padding: '10px'}}>
            <p style={{opacity: 0.7}}>ROAD_SEGMENTS: {roads.length}</p>
            {roadPurgeConfirming ? (
              <>
                <p style={{marginTop: '8px', color: '#ff3300'}}>PURGE ALL {roads.length} SEGMENTS?</p>
                <div style={{display: 'flex', gap: '5px', marginTop: '8px'}}>
                  <button className="upload-btn danger-btn" style={{flex: 1}} onClick={async () => {
                    const res = await fetch('/api/roads', { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } });
                    if (res.ok) { setAdminAlert('ALL ROADS PURGED'); if (refreshRoads) refreshRoads(); setView('list'); }
                    setRoadPurgeConfirming(false);
                  }}>CONFIRM</button>
                  <button className="utility-btn" style={{flex: 1}} onClick={() => setRoadPurgeConfirming(false)}>CANCEL</button>
                </div>
              </>
            ) : (
              <button className="utility-btn danger-btn" style={{marginTop: '8px', width: '100%'}} onClick={() => setRoadPurgeConfirming(true)}>PURGE_ALL_ROADS</button>
            )}
          </div>
          <div style={{marginTop: '10px', fontSize: '0.7rem', border: '1px dashed #ff3300', padding: '10px'}}>
            <p style={{opacity: 0.7}}>OVERPASSES: {(overpasses || []).length}</p>
            <p style={{opacity: 0.6, marginTop: '4px'}}>CLICK AN OVERPASS TO DELETE IT</p>
            {overpassPurgeConfirming ? (
              <>
                <p style={{marginTop: '8px', color: '#ff3300'}}>PURGE ALL {(overpasses || []).length} OVERPASSES?</p>
                <div style={{display: 'flex', gap: '5px', marginTop: '8px'}}>
                  <button className="upload-btn danger-btn" style={{flex: 1}} onClick={async () => {
                    const change = newChange();
                    await Promise.all((overpasses || []).map((o: any) => fetch(`/api/overpasses/${o.id}`, { method: 'DELETE', headers: { ...change, Authorization: `Bearer ${token}` } })));
                    setAdminAlert('ALL OVERPASSES PURGED'); refreshOverpasses?.(); setView('list');
                    setOverpassPurgeConfirming(false);
                  }}>CONFIRM</button>
                  <button className="utility-btn" style={{flex: 1}} onClick={() => setOverpassPurgeConfirming(false)}>CANCEL</button>
                </div>
              </>
            ) : (
              <button className="utility-btn danger-btn" style={{marginTop: '8px', width: '100%'}} onClick={() => setOverpassPurgeConfirming(true)}>PURGE_ALL_OVERPASSES</button>
            )}
          </div>
        </>
      )}

      {view === 'draw_water' && (
        <>
          <header style={{marginBottom: '10px'}}><h3>DRAW_WATER</h3><button onClick={() => { setView('list'); setWaterTrail([]); }} className="close-btn" style={{position: 'static'}}>X</button></header>
          <div className="editor-controls">
              <label id="water-line" style={{fontSize: '0.7rem'}}>DRAWING_MODE</label>
              <div className="button-group" role="group" aria-labelledby="water-line" style={{marginTop: '5px'}}>
                  <button className={waterSmooth ? 'active' : ''} aria-pressed={!!waterSmooth} onClick={() => setWaterSmooth?.(true)} title="Take the shakes of your hand out of the line when it is saved. Water already on the map stays as it is.">SMOOTH</button>
                  <button className={waterSmooth ? '' : 'active'} aria-pressed={!waterSmooth} onClick={() => setWaterSmooth?.(false)}>AS_DRAWN</button>
              </div>
          </div>
          <div style={{marginTop: '15px', fontSize: '0.7rem', border: '1px dashed var(--green)', padding: '10px'}}><p>WATER_POINTS: {waterTrail.length}</p><p style={{opacity: 0.7, marginTop: '5px'}}>HOLD LEFT-CLICK TO TRACE BOUNDARY</p><button className="utility-btn" style={{marginTop: '10px', width: '100%'}} onClick={() => setWaterTrail([])}>CLEAR_DRAWING</button></div>
          <button className="upload-btn" style={{marginTop: '15px'}} onClick={async () => {
                if (waterTrail.length < 3) return setAdminAlert("DRAW A POLYGON WITH AT LEAST 3 POINTS");
                const points = waterTrail.map((p: any) => ({ x: p.x, z: p.z }));
                await fetch('/api/water', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` }, body: JSON.stringify({ points: waterSmooth ? smoothWater(points) : points }) });
                setAdminAlert(`WATER BODY SAVED`); fetchWaterBodies(); setView('list'); setWaterTrail([]);
            }}>SAVE_WATER_BODY</button>
          {/* Same server-side undo as the main admin header. Distinct from
              CLEAR_DRAWING above, which only discards the untraced trail. */}
          <button className="utility-btn" style={{marginTop: '10px', width: '100%'}} onClick={handleUndo} disabled={undoing || cityBusy} title="UNDO LAST SAVED CHANGE">⟲ UNDO</button>
        </>
      )}

      {view === 'district' && !editingDistrict && !assigningDistrict && (
        <>
          <header style={{marginBottom: '10px'}}><h3>MNG_DISTRICT</h3><button onClick={() => { setView('list'); setDistrictSelection([]); setEditingDistrict(null); setAssigningDistrict(null); }} className="close-btn" style={{position: 'static'}}>X</button></header>

          <p style={{fontSize: '0.65rem', opacity: 0.7, margin: '0 0 12px', lineHeight: 1.5}}>
            Create a district below, then use ASSIGN on it to pick its structures on the map.
            EDIT changes its color and lists what is in it.
          </p>

          {districts.length === 0 && (
            <p style={{fontSize: '0.65rem', opacity: 0.5, fontStyle: 'italic'}}>NO DISTRICTS YET.</p>
          )}

          {districts.map(d => {
            const members = locations.filter((l: any) => l.district_name === d.name);
            return (
            <div key={d.id} className="list-item" style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px'}}>
                <div style={{minWidth: 0}}>
                  <span style={{display: 'inline-block', width: '12px', height: '12px', backgroundColor: d.color, marginRight: '8px', border: '1px solid #000'}}></span>
                  <span>{d.name}</span>
                  <span style={{opacity: 0.5, marginLeft: '8px', fontSize: '0.6rem'}}>{members.length} STRUCTURES</span>
                </div>
                <div style={{display: 'flex', gap: '5px', flexShrink: 0}}>
                  <button className="upload-btn" style={{padding: '2px 5px', fontSize: '0.6rem'}} onClick={() => {
                      // Starts empty. The selection is what you are ADDING, not the district
                      // as it stands - prefilling it made SAVE look like a full replace,
                      // which is exactly what it used to be.
                      setDistrictSelection([]);
                      setAssigningDistrict(d);
                  }}>ASSIGN</button>
                  <button className="upload-btn" style={{padding: '2px 5px', fontSize: '0.6rem'}} onClick={() => {
                      setDistrictConfig({ name: d.name, color: d.color });
                      setEditingDistrict(d);
                  }}>EDIT</button>
                  <button className="upload-btn danger-btn" style={{padding: '2px 5px', fontSize: '0.6rem'}} onClick={async () => {
                      if (!confirm(`Delete ${d.name}? ${members.length} structure(s) will be left with no district.`)) return;
                      await fetch(`/api/districts/${encodeURIComponent(d.name)}`, { method: 'DELETE', headers: { 'Authorization': `Bearer ${token}` } });
                      fetchDistricts();
                      refreshLocations();
                  }}>DEL</button>
                </div>
            </div>
          );})}

          <div className="editor-controls" style={{marginTop: '20px', borderTop: '1px solid #333', paddingTop: '10px'}}>
            <h4>CREATE NEW DISTRICT</h4>
            <label style={{fontSize: '0.7rem'}}>DISTRICT_NAME</label><input placeholder="Name" value={districtConfig.name} onChange={e => setDistrictConfig({...districtConfig, name: e.target.value})} style={{width: '100%', marginBottom: '10px'}} />
            <label style={{fontSize: '0.7rem'}}>DISTRICT_COLOR</label>
            <input type="color" value={districtConfig.color} onChange={e => setDistrictConfig({...districtConfig, color: e.target.value})} style={{width: '100%', marginTop: '5px', height: '30px', padding: '0', background: 'none', border: '1px solid var(--green)'}} />
            <button className="upload-btn" style={{marginTop: '10px'}} onClick={async () => {
                if (!districtConfig.name.trim()) return setAdminAlert("NAME REQUIRED");
                const res = await fetch('/api/districts', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` }, body: JSON.stringify({ name: districtConfig.name, color: districtConfig.color }) });
                if (res.ok) { fetchDistricts(); setDistrictConfig({name: '', color: '#00ff00'}); setAdminAlert("DISTRICT_CREATED"); }
                else setAdminAlert("NAME ALREADY USED");
            }}>CREATE</button>
          </div>
        </>
      )}

      {view === 'district' && assigningDistrict && (
        <>
          <header style={{marginBottom: '10px'}}><h3>ASSIGN: {assigningDistrict.name}</h3><button onClick={() => { setAssigningDistrict(null); setDistrictSelection([]); }} className="close-btn" style={{position: 'static'}}>X</button></header>

          <p style={{fontSize: '0.65rem', opacity: 0.7, margin: '0 0 10px', lineHeight: 1.5}}>
            Click structures on the map to add them, or drag a box to take several at once.
            A structure already in another district moves to this one.
          </p>

          <div style={{marginTop: '10px', fontSize: '0.7rem', border: '1px dashed var(--green)', padding: '10px'}}>
            <p style={{margin: 0}}>SELECTED: {districtSelection.length} STRUCTURES</p>
            {districtSelection.length > 0 && (() => {
              const moving = locations.filter((l: any) => districtSelection.includes(l.id)
                && l.district_name && l.district_name !== assigningDistrict.name);
              return moving.length > 0 ? (
                <p style={{margin: '6px 0 0', opacity: 0.7}}>{moving.length} will move out of another district.</p>
              ) : null;
            })()}
          </div>

          <div style={{display: 'flex', gap: '6px', marginTop: '15px'}}>
            <button className="upload-btn" style={{flex: 1}} disabled={districtSelection.length === 0} onClick={async () => {
                const res = await fetch('/api/locations/assign-district', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` }, body: JSON.stringify({ ids: districtSelection, district_name: assigningDistrict.name }) });
                if (res.ok) { setAdminAlert("STRUCTURES_ASSIGNED"); refreshLocations(); setAssigningDistrict(null); setDistrictSelection([]); }
                else setAdminAlert("ASSIGN_FAILED");
            }}>SAVE</button>
            <button className="upload-btn" style={{flex: 1}} disabled={districtSelection.length === 0}
              onClick={() => setDistrictSelection([])}>CLEAR</button>
          </div>
        </>
      )}

      {view === 'district' && editingDistrict && (
        <>
          <header style={{marginBottom: '10px'}}><h3>EDIT: {editingDistrict.name}</h3><button onClick={() => { setEditingDistrict(null); setDistrictSelection([]); setHoveredStructureId?.(null); }} className="close-btn" style={{position: 'static'}}>X</button></header>

          <div className="editor-controls">
            <label style={{fontSize: '0.7rem'}}>DISTRICT_NAME</label>
            <input value={districtConfig.name} onChange={e => setDistrictConfig({...districtConfig, name: e.target.value})} style={{width: '100%', marginBottom: '10px'}} />
            <label style={{fontSize: '0.7rem'}}>DISTRICT_COLOR</label>
            <input type="color" value={districtConfig.color} onChange={e => setDistrictConfig({...districtConfig, color: e.target.value})} style={{width: '100%', marginTop: '5px', height: '30px', padding: '0', background: 'none', border: '1px solid var(--green)'}} />
            {(() => {
              const nextName = (districtConfig.name || '').trim();
              const renaming = nextName !== editingDistrict.name;
              const clash = renaming && districts.some((d: any) => d.name === nextName);
              const dirty = renaming || districtConfig.color !== editingDistrict.color;
              return (
                <>
                  {clash && <p style={{fontSize: '0.62rem', color: 'var(--warning, #ffcc00)', margin: '8px 0 0'}}>ANOTHER DISTRICT ALREADY USES THAT NAME.</p>}
                  <button className="upload-btn" style={{marginTop: '10px'}} disabled={!dirty || !nextName || clash} onClick={async () => {
                      const res = await fetch(`/api/districts/${encodeURIComponent(editingDistrict.name)}`, { method: 'PUT', headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` }, body: JSON.stringify({ name: nextName, color: districtConfig.color }) });
                      if (res.ok) {
                        setAdminAlert(renaming ? "DISTRICT_RENAMED" : "COLOR_SAVED");
                        fetchDistricts(); refreshLocations();
                        setEditingDistrict({ ...editingDistrict, name: nextName, color: districtConfig.color });
                      } else setAdminAlert(res.status === 409 ? "NAME ALREADY USED" : "SAVE_FAILED");
                  }}>SAVE CHANGES</button>
                  {renaming && !clash && nextName && (
                    <p style={{fontSize: '0.62rem', opacity: 0.6, margin: '6px 0 0'}}>
                      Renaming moves all {locations.filter((l: any) => l.district_name === editingDistrict.name).length} structure(s) with it.
                    </p>
                  )}
                </>
              );
            })()}
          </div>

          <div style={{marginTop: '20px', borderTop: '1px solid #333', paddingTop: '10px'}}>
            <h4 style={{marginBottom: '8px'}}>ASSIGNED STRUCTURES</h4>
            {(() => {
              const members = locations.filter((l: any) => l.district_name === editingDistrict.name);
              if (members.length === 0) {
                return <p style={{fontSize: '0.65rem', opacity: 0.5, fontStyle: 'italic'}}>NONE. USE ASSIGN TO ADD SOME.</p>;
              }
              return (
                <div className="district-members">
                  {members.map((l: any) => (
                    <div
                      key={l.id}
                      className="list-item district-member"
                      // Hovering the row lights the building up on the map, so you can see
                      // which one you are about to take out of the district.
                      onMouseEnter={() => setHoveredStructureId?.(l.id)}
                      onMouseLeave={() => setHoveredStructureId?.(null)}
                    >
                      <button
                        type="button"
                        className="member-name"
                        title="SHOW_ON_MAP"
                        onClick={() => { setSelectedLocation(l); setHoveredStructureId?.(null); }}
                      >
                        {isUserDefinedName(l.name) ? l.name : getStructLabel(l)}
                      </button>
                      <button className="upload-btn danger-btn" style={{padding: '2px 5px', fontSize: '0.6rem'}}
                        title="REMOVE_FROM_DISTRICT"
                        onClick={async () => {
                          const res = await fetch('/api/locations/unassign-district', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` }, body: JSON.stringify({ ids: [l.id] }) });
                          if (res.ok) { setHoveredStructureId?.(null); refreshLocations(); }
                          else setAdminAlert("REMOVE_FAILED");
                        }}>REMOVE</button>
                    </div>
                  ))}
                </div>
              );
            })()}
          </div>
        </>
      )}

      {view === 'city_gen' && (
        <>
          <header style={{marginBottom: '10px'}}><h3>CITY_GENERATOR</h3><button onClick={() => { setView('list'); setRoadSelectionBounds(null); setGenBoundaryTrail?.([]); }} className="close-btn" style={{position: 'static'}}>X</button></header>
          <div className="city-flow">
            <div className="city-options">
              {report && <CityResults report={report} onLocate={onLocateCity} />}
              <h4>01 / CITY PLAN</h4>
              <label htmlFor="city-layout" style={{fontSize: '0.7rem', display: 'block', marginTop: '10px', marginBottom: '4px'}}>LAYOUT</label>
              <select
                id="city-layout"
                value={cityLayout ?? 'BSP'}
                onChange={e => setCityLayout?.(e.target.value)}
                style={{width: '100%', backgroundColor: 'var(--black)', color: 'var(--green)', border: '1px solid var(--green)', padding: '4px', fontSize: '0.7rem'}}
              >
                {LAYOUT_GROUPS.map(group => (
                  <optgroup key={group.label} label={group.label}>
                    {group.options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </optgroup>
                ))}
              </select>
              <div className="zone-label">ZONING</div>
              <div className="button-group zone-options">
                {['MIXED', 'CORPO', 'URBAN', 'SLUMS', 'INDUSTRIAL'].map(t => (
                  <button
                    key={t}
                    className={citySectionType === t ? 'active' : ''}
                    aria-pressed={citySectionType === t}
                    onClick={() => setCitySectionType(t)}
                  >
                    {t}
                  </button>
                ))}
              </div>
              {metropolis && <CityDetailControls active={active} details={details}
                updateDetails={updateDetails} genExcludeRoads={!!genExcludeRoads} />}
              <details>
                <summary>ROADS &amp; WATER <span>{genExcludeRoads ? 'NO ROADS' : 'ROADS ON'} · {cityWater === 'NONE' || !cityWater ? 'DRY' : cityWater}</span></summary>
                <button className={`utility-btn ${genExcludeRoads ? 'active' : ''}`} style={{marginTop: '10px', width: '100%'}} onClick={() => setGenExcludeRoads(!genExcludeRoads)}>{genExcludeRoads ? 'EXCLUDE_ROADS: ON' : 'EXCLUDE_ROADS: OFF'}</button>

                <label style={{fontSize: '0.7rem', marginTop: '10px', display: 'block'}}>BRIDGES</label>
                <div className="button-group" style={{marginTop: '5px', display: 'flex', flexWrap: 'wrap', gap: '4px'}}>
                  {(['off', 'sparse', 'normal', 'heavy'] as OverpassDensity[]).map(d => (
                    <button
                      key={d}
                      className={overpassDensity === d ? 'active' : ''}
                      style={{ flex: '1 1 60px', minWidth: '60px' }}
                      onClick={() => setOverpassDensity(d)}
                      disabled={genExcludeRoads}
                      title="How often a road crossing water is carried over by a bridge. Wide crossings are never bridged."
                    >
                      {d.toUpperCase()}
                    </button>
                  ))}
                </div>
                {metropolis && <button
                  className={`utility-btn ${raiseStreets ? 'active' : ''}`}
                  style={{marginTop: '10px', width: '100%'}}
                  aria-pressed={raiseStreets}
                  disabled={genExcludeRoads}
                  title="Where the two widest streets cross, one goes over the other. Needs room for its ramps on dry land, so not every city gets one."
                  onClick={() => setRaiseStreets(on => !on)}
                >{raiseStreets ? 'OVERPASSES: ON' : 'OVERPASSES: OFF'}</button>}
                <label style={{fontSize: '0.7rem', display: 'block', marginTop: '10px', marginBottom: '4px'}}>ROUNDABOUTS</label>
                <div className="button-group" style={{display: 'flex', flexWrap: 'wrap', gap: '4px'}}>
                  {(['off', 'sparse', 'normal'] as RoundaboutDensity[]).map(d => (
                    <button
                      key={d}
                      className={(cityRoundabouts ?? 'off') === d ? 'active' : ''}
                      style={{ flex: '1 1 60px', minWidth: '60px' }}
                      onClick={() => setCityRoundabouts?.(d)}
                      disabled={genExcludeRoads}
                      title="Put roundabouts where major roads meet. Applies to whichever layout is chosen; the island gets a monument or trees."
                    >
                      {d.toUpperCase()}
                    </button>
                  ))}
                </div>
                <label htmlFor="city-water" style={{fontSize: '0.7rem', display: 'block', marginTop: '10px', marginBottom: '4px'}}>WATER</label>
                <select
                  id="city-water"
                  value={cityWater ?? 'NONE'}
                  onChange={e => setCityWater?.(e.target.value)}
                  style={{width: '100%', backgroundColor: 'var(--black)', color: 'var(--green)', border: '1px solid var(--green)', padding: '4px', fontSize: '0.7rem'}}
                >
                  {WATER_OPTIONS.map(o => (
                    <option key={o.value} value={o.value}>{o.label}</option>
                  ))}
                </select>
                <button
                  className={`utility-btn ${cityParkPonds ? 'active' : ''}`}
                  style={{marginTop: '8px', width: '100%'}}
                  title="Give some parks a pond. Independent of WATER — a pond sits inside its own plot and does not reshape the street grid."
                  onClick={() => setCityParkPonds?.(!cityParkPonds)}
                >{cityParkPonds ? 'PARK_PONDS: ON' : 'PARK_PONDS: OFF'}</button>
              </details>
              <details open>
                <summary>02 / GENERATION AREA <span>{cityGenDrawMode === 'draw'
                  ? (genBoundaryTrail?.length || 0) + ' PTS'
                  : roadSelectionBounds ? Math.round(Math.abs(roadSelectionBounds.max.x - roadSelectionBounds.min.x)) + ' × ' +
                    Math.round(Math.abs(roadSelectionBounds.max.z - roadSelectionBounds.min.z)) : 'DRAG RECT'}</span></summary>
                <label htmlFor="city-seed" style={{fontSize: '0.7rem', display: 'block', marginTop: '10px', marginBottom: '4px'}}>SEED <span>(BLANK = RANDOM)</span></label>
                <div style={{display: 'flex', gap: '6px'}}>
                  <input
                    id="city-seed"
                    value={citySeed ?? ''}
                    placeholder="RANDOM"
                    onChange={e => setCitySeed?.(e.target.value)}
                    style={{flex: 1, backgroundColor: 'var(--black)', color: 'var(--green)', border: '1px solid var(--green)', padding: '4px', fontSize: '0.7rem', fontFamily: 'monospace'}}
                  />
                  <button className="utility-btn" title="CLEAR SEED" style={{padding: '2px 10px'}}
                    onClick={() => setCitySeed?.('')}>🗑</button>
                </div>
                {lastCitySeed
                  ? <p style={{fontSize: '0.65rem', marginTop: '4px'}}>
                      LAST: <button
                        onClick={() => setCitySeed?.(String(lastCitySeed))}
                        title="REUSE THIS SEED"
                        style={{background: 'none', border: 'none', color: 'var(--green)', textDecoration: 'underline', cursor: 'pointer', padding: 0, fontFamily: 'monospace', fontSize: '0.65rem'}}
                      >{lastCitySeed}</button>
                    </p>
                  : null}
                <p className="city-hint">SAME SEED + SAME AREA + SAME OPTIONS = SAME CITY</p>
                <div style={{display: 'flex', gap: '10px', marginTop: '10px'}}>
                  <button className={`utility-btn ${cityGenDrawMode !== 'draw' ? 'active' : ''}`} style={{flex: 1}}
                    aria-pressed={cityGenDrawMode !== 'draw'} onClick={() => { setCityGenDrawMode?.('rect'); setLookingAround?.(false); }}>DRAG_RECT</button>
                  <button className={`utility-btn ${cityGenDrawMode === 'draw' ? 'active' : ''}`} style={{flex: 1}}
                    aria-pressed={cityGenDrawMode === 'draw'} onClick={() => { setCityGenDrawMode?.('draw'); setLookingAround?.(false); }}>DRAW_AREA</button>
                </div>
                <div className="city-review">{cityGenDrawMode === 'draw'
                  ? (genBoundaryTrail?.length > 2
                      ? <><p>BOUNDARY_TRACED: {genBoundaryTrail.length} POINTS</p><button className="utility-btn" style={{marginTop: '10px', width: '100%'}} onClick={() => { setGenBoundaryTrail?.([]); setLookingAround?.(false); }}>CLEAR_BOUNDARY</button></>
                      : <p>HOLD LEFT-CLICK TO TRACE GENERATION AREA</p>)
                  : (roadSelectionBounds ? <p>AREA_SELECTED: {Math.round(Math.abs(roadSelectionBounds.max.x - roadSelectionBounds.min.x))}x{Math.round(Math.abs(roadSelectionBounds.max.z - roadSelectionBounds.min.z))} units</p> : <p>DRAG ON MAP TO SELECT GENERATION AREA</p>)}
                  {cityGenDrawMode !== 'draw' && roadSelectionBounds &&
                    <RectangleSize bounds={roadSelectionBounds} onChange={setRoadSelectionBounds} lookingAround={lookingAround} />}
                  <p>{cityLayout ?? 'BSP'} · {citySectionType} · {genExcludeRoads ? 'BUILDINGS ONLY' : 'ROADS ON'}</p>
                  <CityDetailReview active={active} details={details} />
                </div>
              </details>
              {/* Same server-side undo as the admin header. Generating leaves the panel
                  open, so reverting a bad result belongs here rather than three clicks away. */}
              <button className="utility-btn" style={{marginTop: '10px', width: '100%'}} onClick={handleUndo} disabled={undoing || cityBusy} title="UNDO LAST SAVED CHANGE">⟲ UNDO</button>
            </div>
            <div className="city-actions">
              {steps.length > 0 && (
                <div ref={checklist} role={failure ? 'alert' : 'status'} aria-label="City generation"
                  style={{ fontSize: '.75rem', lineHeight: 1.5, maxHeight: '24vh', overflow: 'auto', overflowWrap: 'anywhere' }}>
                  {steps.map((label, index) => {
                    const last = index === steps.length - 1;
                    if (last && failure) return <div key={label} style={{ color: 'var(--danger)' }}>FAILED · {label} — {failure}</div>;
                    return <div key={label}>{last && cityBusy ? '…' : '✓'} {label}</div>;
                  })}
                </div>
              )}
              {lastPlan && lastPlan !== planKey && <p className="city-status" role="status">CHANGES PENDING · Regenerate to update existing blocks.</p>}
              <p className="city-hint">Generate fills open space. Regenerate replaces generated structures in the area.</p>
              {/* Here rather than under GENERATION AREA, which the results push out of sight once a city is made. */}
              {areaPoints(cityGenDrawMode, roadSelectionBounds, genBoundaryTrail) && (
                <button className="utility-btn" style={{width: '100%', marginTop: '6px'}} onClick={() => setLookingAround?.(!lookingAround)}
                  title={lookingAround ? 'LOOK STRAIGHT DOWN AGAIN AND PICK ANOTHER AREA' : 'MOVE AND TURN THE MAP, WITH THE AREA KEPT'}>{lookingAround ? 'NEW_AREA' : 'LOOK_AROUND'}</button>
              )}
              <div style={{display: 'flex', gap: '8px', marginTop: '6px'}}>
                <button className="upload-btn" style={{flex: 1, marginTop: 0}}
                  disabled={cityBusy} onClick={() => runGeneration(false)}>GENERATE_CITY_GRID</button>
                <button className="upload-btn city-replace" style={{flex: 1, marginTop: 0}}
                  title="CLEAR THE PREVIOUS GENERATION HERE, THEN BUILD AFRESH"
                  disabled={cityBusy} onClick={() => runGeneration(true)}>REGENERATE</button>
              </div>
            </div>
          </div>
        </>
      )}

      {view === 'join' && (
        <>
          <header style={{marginBottom: '10px'}}><h3>CUSTOM_STRUCTURE</h3><button onClick={() => { setView('list'); setJoinSelection([]); setSelectedClassification(''); }} className="close-btn" style={{position: 'static'}}>X</button></header>
          <div style={{marginTop: '15px', fontSize: '0.7rem', border: '1px dashed var(--green)', padding: '10px', lineHeight: '1.7'}}>
            <p>SELECTION: {joinSelection.length} UNITS</p>
            <p style={{opacity: 0.7}}>Click buildings on the map to group them into a custom structure. The first building selected becomes the group root.</p>
          </div>
          {!joinSelection.length && <div className="city-flow">
            <CampusModels token={token} storageKey={roleKey} roles={modelRoles} onChange={setModelRoles} />
          </div>}
          <StructureRegistration key={joinSelection[0] ?? 'empty'} ids={joinSelection} locations={locations}
            classification={selectedClassification} classify={setSelectedClassification} token={token}
            storageKey={roleKey} roles={modelRoles} onChange={setModelRoles} notify={setAdminAlert}
            finish={() => { refreshLocations(); setView('list'); setJoinSelection([]); setSelectedClassification(''); }} />
        </>
      )}

      {view === 'generator' && (
        <>
          <header style={{marginBottom: '10px'}}><h3>BLOCK_GENERATOR</h3><button onClick={() => { setView('list'); setBlockBuildings([]); }} className="close-btn" style={{position: 'static'}}>X</button></header>
          <div className="editor-controls">
            <label style={{fontSize: '0.7rem'}}>DENSITY: {density}</label><input type="range" min="1" max="16" value={density} onChange={(e) => setDensity(parseInt(e.target.value))} style={{width: '100%'}} />
            <button className="utility-btn" style={{marginTop: '10px', width: '100%'}} onClick={generateBlock}>REROLL_BLOCK</button>
            <div style={{display: 'flex', gap: '5px', marginTop: '5px'}}>
              <button className="utility-btn" onClick={() => targetObject && (targetObject.position.y = 0)} style={{flex: 1}}>SNAP_TO_GROUND</button>
              <button className={`utility-btn ${snapToGrid ? 'active' : ''}`} onClick={() => setSnapToGrid(!snapToGrid)} style={{flex: 1}}>{snapToGrid ? 'GRID_SNAP: ON' : 'GRID_SNAP: OFF'}</button>
            </div>
          </div>
          <p style={{fontSize: '0.65rem', color: '#888', margin: '10px 0'}}>DRAG THE PURPLE GIZMO TO POSITION THE BLOCK CENTER.</p>
          <button className="upload-btn" onClick={commitBlock}>COMMIT_BLOCK</button>
        </>
      )}

      {editedBridge && (
        <BridgeEditor key={editedBridge.id} bridge={editedBridge} site={bridgeRoom} token={token} photoAndNotes={isAdmin && isPrimaryAdmin} gameSystem={gameSystem} onLook={showBridgeLook}
          onBattleMaps={isAdmin && isPrimaryAdmin ? () => openBattleMaps(battlePlaceOf(editedBridge.id)) : undefined}
          onClose={() => setView('list')} onSaved={async () => { setAdminAlert('CHANGES_SAVED'); /* Until the map has it: the form shows it meanwhile. */ await refreshOverpasses?.(); setView('list'); }} />
      )}
      {view === 'editor' && (
        <>
          <header style={{marginBottom: '10px'}}><h3>{editData.shape === 'enemy_rhombus' ? (editId ? 'EDIT_ENEMY_DATA_POINT' : 'New_ENEMY_DATA_POINT') : (editData.shape === 'friendly_rhombus' ? (editId ? 'EDIT_FRIENDLY_NPC' : 'NEW_FRIENDLY_NPC') : (editId ? 'EDIT_DATA_POINT' : 'NEW_DATA_POINT'))}</h3><button onClick={() => setView('list')} className="close-btn" style={{position: 'static'}}>X</button></header>
          <div className="editor-controls">
            <div className="button-group">
                <button className={transformMode === 'translate' ? 'active' : ''} onClick={() => setTransformMode('translate')}>MOVE</button>
                {editData.shape !== 'enemy_rhombus' && editData.shape !== 'friendly_rhombus' && <button className={transformMode === 'scale' ? 'active' : ''} onClick={() => setTransformMode('scale')}>STRETCH</button>}
                <button className={transformMode === 'rotate' ? 'active' : ''} onClick={() => setTransformMode('rotate')}>ROTATE</button>
            </div>
            <div style={{display: 'flex', gap: '5px', marginTop: '5px'}}>
                <button type="button" className="utility-btn" onClick={() => { if (targetObject) targetObject.position.y = 0; }} style={{flex: 1, fontSize: '0.7rem'}}>SNAP_TO_GROUND</button>
                <button type="button" className={`utility-btn ${isCopyingSize ? 'active priority-danger-btn' : ''}`} onClick={() => setIsCopyingSize(!isCopyingSize)} style={{flex: 1, fontSize: '0.7rem'}}>{isCopyingSize ? 'SELECT_ON_MAP...' : 'COPY_SIZE'}</button>
              </div>
              <div style={{display: 'flex', gap: '5px', marginTop: '5px'}}>
                <button type="button" className={`utility-btn ${snapToGrid ? 'active' : ''}`} onClick={() => setSnapToGrid(!snapToGrid)} style={{flex: 1, fontSize: '0.7rem'}}>{snapToGrid ? 'GRID_SNAP: ON' : 'GRID_SNAP: OFF'}</button>
                <button type="button" className={`utility-btn ${snapRotation ? 'active' : ''}`} onClick={() => setSnapRotation(!snapRotation)} style={{flex: 1, fontSize: '0.7rem'}}>{snapRotation ? 'ROT_SNAP: ON' : 'ROT_SNAP: OFF'}</button>
              </div>
          </div>
          <form onSubmit={handleSubmit}>
            {editData.district_name && <div style={{ fontSize: '0.7rem', color: editData.district_color || 'var(--green)', marginBottom: '10px', padding: '5px', border: '1px dashed currentColor', opacity: 0.9, display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '10px' }}><span>ASSIGNED_DISTRICT: {editData.district_name}</span><button type="button" onClick={() => setEditData({...editData, district_name: null, district_color: null})} style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', padding: '2px', fontSize: '0.9rem', lineHeight: 1 }} title="REMOVE_FROM_DISTRICT">🗑</button></div>}
            <input placeholder="Name" value={editData.name} onChange={e => setEditData({...editData, name: e.target.value})} />
            <textarea placeholder="Description" value={editData.description} onChange={e => setEditData({...editData, description: e.target.value})} />
            
            {editData.shape !== 'enemy_rhombus' && editData.shape !== 'friendly_rhombus' && (
                <>
                    <textarea placeholder="NPCs" value={editData.npcs} onChange={e => setEditData({...editData, npcs: e.target.value})} />
                    
                    <div style={{marginTop: '10px', display: 'flex', flexDirection: 'column', gap: '5px'}}>
                        <label style={{fontSize: '0.7rem'}}>BASE SHAPE</label>
                        <select 
                            value={editData.shape} 
                            onChange={e => setEditData({...editData, shape: e.target.value})} 
                            style={{width: '100%', padding: '5px', background: 'color-mix(in srgb, var(--black) 60%, transparent)', border: '1px solid var(--green)', color: 'var(--green)', outline: 'none'}}
                        >
                            <option value="box">Box</option>
                            <option value="cylinder">Cylinder</option>
                            <option value="sphere">Sphere</option>
                            <option value="pyramid">Pyramid</option>
                        </select>
                        {editorGenParts.length === 0 && (editData.shape === 'sphere' || editData.shape === 'cylinder' || editData.shape === 'pyramid') && (
                            <div style={{marginTop: '5px'}}>
                                <label style={{fontSize: '0.7rem'}}>POLYGON DETAIL: {editData.polyCount || 5}</label>
                                <input 
                                    type="range" min="3" max="32" 
                                    value={editData.polyCount || 5} 
                                    onChange={(e) => setEditData({...editData, polyCount: parseInt(e.target.value)})} 
                                    style={{width: '100%'}} 
                                />
                            </div>
                        )}
                    </div>

                    {/* NEW PREMADE STRUCTURES SECTION */}
                    <div style={{marginTop: '10px', padding: '10px', border: '1px solid #333', background: 'rgba(0,0,0,0.5)'}}>
                      <label style={{fontSize: '0.7rem'}}>PREMADE STRUCTURES</label>
                      <div className="button-group" style={{marginTop: '5px', display: 'flex', flexWrap: 'wrap', gap: '4px'}}>
                        {['CORPO', 'URBAN', 'SLUMS', 'INDUSTRIAL', 'LANDMARK', 'MARKETS'].map(t => (
                          <button key={t} type="button" className={editorGenType === t ? 'active' : ''} onClick={() => {
                            setEditorGenType(t);
                            setEditorStyleIndex(0);
                            const raw: any[] = [];
                            const bWidth = (editData.baseWidth || editData.width || 2) * (targetObject ? targetObject.scale.x : 1);
                            const bDepth = (editData.baseDepth || editData.depth || 2) * (targetObject ? targetObject.scale.z : 1);
                            let zoneVal = 0.5;
                            if (t === 'CORPO') zoneVal = 0.9;
                            else if (t === 'URBAN') zoneVal = 0.5;
                            else if (t === 'SLUMS') zoneVal = 0.1;
                            else if (t === 'INDUSTRIAL') zoneVal = -0.1;
                            else if (t === 'LANDMARK') zoneVal = 1.5;
                            else if (t === 'MARKETS') zoneVal = 2.0;
                            const localIsBlocked = (x: number, z: number, w: number, d: number, buffer = 1.5) => {
                                return raw.some(l => {
                                    const xOverlap = Math.abs(l.x - x) < (l.width + w) / 2 + buffer;
                                    const zOverlap = Math.abs(l.z - z) < (l.depth + d) / 2 + buffer;
                                    return xOverlap && zOverlap;
                                });
                            };
                            const bHeight = (editData.baseHeight || editData.height || 4) * (targetObject ? targetObject.scale.y : 1);
                            generateThemedBuildingsForPlot(0, 0, bWidth, bDepth, zoneVal, localIsBlocked, () => '', {}, raw, locations, undefined, bHeight, 0);
                            setEditorStyleIndex(1);
                            setEditorGenParts(raw);
                            if (targetObject) {
                                setEditData({...editData, baseWidth: bWidth, baseDepth: bDepth, baseHeight: bHeight});
                                targetObject.scale.set(1, 1, 1);
                            }
                          }}>
                            {t}
                          </button>
                        ))}
                        <button
                          type="button"
                          className={editorGenType === 'CUSTOM' ? 'active' : ''}
                          onClick={async () => {
                            setEditorGenType('CUSTOM');
                            setEditorStyleIndex(0);
                            setEditorGenParts([]);
                            setCustomLibraryLoading(true);
                            const res = await fetch('/api/locations/custom-library', { headers: { Authorization: `Bearer ${token}` } });
                            if (res.ok) {
                              const lib = await res.json();
                              setCustomLibrary(lib);
                              if (lib.length > 0) {
                                const entry = lib[0];
                                const rootPart = { x: 0, y: 0, z: 0, width: entry.width, height: entry.height, depth: entry.depth, shape: entry.shape || 'box', color: entry.color || '#00ff00', rotation: entry.rotation || 0, rotation_x: entry.rotation_x || 0, rotation_z: entry.rotation_z || 0, polyCount: entry.polyCount || 5 };
                                const childParts = (entry.parts || []).map((c: any) => ({ x: c.x - entry.x, y: c.y - entry.y, z: c.z - entry.z, width: c.width, height: c.height, depth: c.depth, shape: c.shape || 'box', color: c.color || '#00ff00', rotation: c.rotation || 0, rotation_x: c.rotation_x || 0, rotation_z: c.rotation_z || 0, polyCount: c.polyCount || 5, parent_name: 'ROOT' }));
                                setEditorGenParts([rootPart, ...childParts]);
                                setEditorStyleIndex(1);
                              }
                            }
                            setCustomLibraryLoading(false);
                          }}
                        >CUSTOM</button>
                      </div>
                      {!editId && <select aria-label="Architecture 2.0" style={{ marginTop: 6, width: '100%' }}
                        value={editorGenType === 'ARCHITECTURE' ? editorStyleIndex : ''}
                        onChange={e => {
                          const index = Number(e.target.value);
                          const plan = architectureCatalog[index], whole = siteCatalog[index - architectureCatalog.length];
                          if (!plan && !whole) return;
                          const parts = plan ? architectureParts(plan, { x: 0, z: 0, w: plan.width, d: plan.depth }, 'south') : whole.parts();
                          const room = boundsOf(parts), { width, depth } = plan ?? { width: room.x.size, depth: room.z.size }, height = room.y.max;
                          setEditorGenType('ARCHITECTURE');
                          setEditorStyleIndex(index);
                          setEditorGenParts(parts);
                          setEditData({ ...editData, width, depth, height, baseWidth: width, baseDepth: depth, baseHeight: height });
                          targetObject?.scale.set(1, 1, 1);
                        }}>
                        <option value="" disabled>ARCHITECTURE 2.0 · SELECT DESIGN</option>
                        {Array.from(new Set([...architectureCatalog, ...siteCatalog].map(plan => plan.family))).map(family =>
                          <optgroup key={family} label={family}>
                            {[...architectureCatalog, ...siteCatalog].map((plan, index) => plan.family === family &&
                              <option key={plan.name} value={index}>{plan.name}</option>)}
                          </optgroup>)}
                      </select>}
                      {editorGenType && editorGenType !== 'ARCHITECTURE' && (() => {
                        if (editorGenType === 'CUSTOM') {
                          const maxStyle = customLibrary.length;
                          if (maxStyle === 0) return (
                            <div style={{ marginTop: '8px', fontSize: '0.65rem', opacity: 0.6 }}>
                              {customLibraryLoading ? 'LOADING...' : 'No custom structures yet. Use CUSTOM_STRUCT → CUSTOM classification to add one.'}
                            </div>
                          );
                          const currentStyle = editorStyleIndex % maxStyle;
                          const displayNum = currentStyle === 0 ? maxStyle : currentStyle;
                          return (
                            <button type="button" className="utility-btn" style={{marginTop: '10px', width: '100%'}} onClick={() => {
                              const entry = customLibrary[currentStyle];
                              if (!entry) return;
                              const rootPart = { x: 0, y: 0, z: 0, width: entry.width, height: entry.height, depth: entry.depth, shape: entry.shape || 'box', color: entry.color || '#00ff00', rotation: entry.rotation || 0, rotation_x: entry.rotation_x || 0, rotation_z: entry.rotation_z || 0, polyCount: entry.polyCount || 5 };
                              const childParts = (entry.parts || []).map((c: any) => ({ x: c.x - entry.x, y: c.y - entry.y, z: c.z - entry.z, width: c.width, height: c.height, depth: c.depth, shape: c.shape || 'box', color: c.color || '#00ff00', rotation: c.rotation || 0, rotation_x: c.rotation_x || 0, rotation_z: c.rotation_z || 0, polyCount: c.polyCount || 5, parent_name: 'ROOT' }));
                              setEditorGenParts([rootPart, ...childParts]);
                              setEditorStyleIndex(editorStyleIndex + 1);
                            }}>NEXT_STYLE [{displayNum}/{maxStyle}]</button>
                          );
                        }
                        const baseMaxStyle = editorGenType === 'CORPO' ? 11 : editorGenType === 'URBAN' ? 10 : editorGenType === 'INDUSTRIAL' ? 10 : editorGenType === 'SLUMS' ? 1 : editorGenType === 'LANDMARK' ? 13 : editorGenType === 'MARKETS' ? 5 : 0;
                        if (baseMaxStyle === 0) return null;
                        const currentStyle = editorStyleIndex % baseMaxStyle;
                        return (
                          <button type="button" className="utility-btn" style={{marginTop: '10px', width: '100%'}} onClick={() => {
                              const raw: any[] = [];
                              const bWidth = (editData.baseWidth || editData.width || 2) * (targetObject ? targetObject.scale.x : 1);
                              const bDepth = (editData.baseDepth || editData.depth || 2) * (targetObject ? targetObject.scale.z : 1);
                              let zoneVal = 0.5;
                              if (editorGenType === 'CORPO') zoneVal = 0.9;
                              else if (editorGenType === 'URBAN') zoneVal = 0.5;
                              else if (editorGenType === 'SLUMS') zoneVal = 0.1;
                              else if (editorGenType === 'INDUSTRIAL') zoneVal = -0.1;
                              else if (editorGenType === 'LANDMARK') zoneVal = 1.5;
                              else if (editorGenType === 'MARKETS') zoneVal = 2.0;
                              const bHeight = (editData.baseHeight || editData.height || 4) * (targetObject ? targetObject.scale.y : 1);
                              generateThemedBuildingsForPlot(0, 0, bWidth, bDepth, zoneVal, () => false, () => '', {}, raw, locations, undefined, bHeight, currentStyle);
                              setEditorStyleIndex(editorStyleIndex + 1);
                              setEditorGenParts(raw);
                          }}>NEXT_STYLE [{currentStyle === 0 ? baseMaxStyle : currentStyle}/{baseMaxStyle}]</button>
                        );
                      })()}
                    </div>

                    <div style={{display: 'flex', gap: '10px', marginTop: '10px', marginBottom: '10px'}}>
                        <button type="button" className={`utility-btn star-btn ${editData.isFavorite ? 'active' : ''}`} onClick={() => setEditData({...editData, isFavorite: !editData.isFavorite, isDanger: false})}><svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><polygon points="12,2 15.09,8.26 22,9.27 17,14.14 18.18,21.02 12,17.77 5.82,21.02 7,14.14 2,9.27 8.91,8.26"/></svg></button>
                        <button type="button" className={`utility-btn priority-danger-btn ${editData.isDanger ? 'active' : ''}`} onClick={() => setEditData({...editData, isDanger: !editData.isDanger, isFavorite: false})}>!</button>
                    </div>

                    {editData.shape !== 'enemy_rhombus' && editData.shape !== 'friendly_rhombus' && editData.shape !== 'rhombus' && editData.shape !== 'none' && (
                      <div style={{display: 'flex', gap: '16px', marginTop: '8px', marginBottom: '10px'}}>
                        <label style={{display: 'flex', alignItems: 'center', gap: '4px', cursor: 'pointer', fontSize: '0.7rem'}}>
                          <input type="checkbox" checked={editData.has_signage ?? true} onChange={e => setEditData({...editData, has_signage: e.target.checked})} />
                          SIGNAGE
                        </label>
                      </div>
                    )}

                    {/* What the building is for, which is what puts a SHOP button in the
                        info window. Available under every system with a sheet, and the
                        server refuses it under anything else — this just keeps a control
                        off screens where using it would only ever return a refusal. */}
                    {editData.shape !== 'enemy_rhombus' && editData.shape !== 'friendly_rhombus' && editData.shape !== 'rhombus' && editData.shape !== 'none' && shopsAvailable(globalSettings['game_system']) && (
                      <div style={{marginTop: '8px', marginBottom: '10px'}}>
                        <label>BUILDING TYPE</label>
                        <select
                          aria-label="Building type"
                          value={editData.building_type || ''}
                          onChange={e => setEditData({...editData, building_type: e.target.value})}
                          style={{width: '100%'}}
                        >
                          <option value="">— NONE —</option>
                          {/*
                            Grouped as FEATURES groups them (8a7b3a; the user, 2026-11-22: "should we add more headers ... should we
                            also put the This Game Only at the top?"): the game's own shops first, made to be put on the map, then
                            the app's shops, then its other buildings, each by this game's name; the header says which are shops.
                            One turned off stays listed only on a building that already has it, so the box can show it and saving
                            keeps it (the server allows that one).
                          */}
                          {[
                            { label: 'THIS GAME\'S SHOPS', rows: ownShopsIn(globalSettings['game_system']).map((s) => ({ id: s.id })) },
                            { label: 'SHOPS', rows: BUILDING_TYPES.filter((t) => t.shop) },
                            { label: 'OTHER BUILDINGS', rows: BUILDING_TYPES.filter((t) => !t.shop) },
                          ].map((g) => ({ ...g, rows: g.rows.filter((t) => typeOn(globalSettings['game_system'], t.id) || t.id === editData.building_type) }))
                            .filter((g) => g.rows.length).map((g) => (
                              <optgroup key={g.label} label={g.label}>
                                {g.rows.map((t) => (
                                  <option key={t.id} value={t.id}>{typeLabel(t.id, globalSettings['game_system'])}{typeOn(globalSettings['game_system'], t.id) ? '' : ' (not in this game)'}</option>
                                ))}
                              </optgroup>
                            ))}
                          {/* A type this game hasn't got at all (another game's own shop): shown as it is, so saving keeps it. */}
                          {editData.building_type && !buildingTypeIn(globalSettings['game_system'], editData.building_type) && (
                            <option value={editData.building_type}>{editData.building_type} (not in this game)</option>
                          )}
                        </select>

                        {/*
                          What THIS shop pays for second-hand goods.

                          Only for a building that can actually trade, since a rate on a
                          bar is a number nothing will ever read. Blank shows the global as
                          a placeholder and means "no opinion" - which is the only way back
                          once a rate has been set, and why blank cannot mean zero. A shop
                          deliberately set to 0 buys nothing back.
                        */}
                        {isShopIn(globalSettings['game_system'], editData.building_type) && (
                          <div style={{ marginTop: '8px' }}>
                            <label
                              htmlFor="loc-buyback"
                              style={{
                                fontSize: '0.75rem', display: 'flex', alignItems: 'center',
                                justifyContent: 'center', gap: '5px', marginBottom: '5px',
                              }}
                            >
                              BUY-BACK RATE
                              <Hint text={`What this shop pays for something sold back to it. Leave blank to use the global rate of ${globalSettings[BUYBACK_SETTING] ?? DEFAULT_BUYBACK_PCT}%. Set it to 0 for a shop that buys nothing back.`} />
                            </label>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
                              <input
                                id="loc-buyback"
                                type="number"
                                min={0}
                                max={1000}
                                value={editData.buyback_pct ?? ''}
                                // The global shown as a placeholder, so an empty box reads
                                // as "uses that" rather than as nothing set.
                                placeholder={String(globalSettings[BUYBACK_SETTING] ?? DEFAULT_BUYBACK_PCT)}
                                onChange={e => setEditData({
                                  ...editData,
                                  buyback_pct: e.target.value === '' ? null : e.target.value,
                                })}
                                aria-label="Buy-back rate for this shop"
                                style={{ width: '80px', padding: '4px 6px', textAlign: 'center' }}
                              />
                              <span style={{ fontSize: '0.7rem' }}>%</span>
                            </div>
                          </div>
                        )}

                        {/* A shop with nothing to sell, and how to change that. Only ever
                            outside CWN, where shops carry what the GM uploads and nothing
                            else - and said here, where the shop is being set up. */}
                        {isShopIn(globalSettings['game_system'], editData.building_type) && (
                          <EmptyShopSteps
                            buildingType={editData.building_type}
                            system={globalSettings['game_system']}
                            onOpenCatalogues={setIsCatalogueOpen ? () => setIsCatalogueOpen(true) : undefined}
                          />
                        )}
                      </div>
                    )}
                </>
            )}

            {/* The photo everyone sees and the notes only the GM does. Every system, since
                neither has anything to do with shops; main admin only, since a granted
                editor sees this view too and the server refuses them both. */}
            {isAdmin && isPrimaryAdmin && !['enemy_rhombus', 'friendly_rhombus', 'rhombus', 'none'].includes(editData.shape) && (
              <BuildingExtrasEditor ref={extrasRef} locationId={editId ?? null} token={token} photoUrl={editData.photo_url} gameSystem={gameSystem} />
            )}

            {editData.shape === 'friendly_rhombus' && (() => {
              // Letting players play a friendly NPC: move it, change its health, roll for it, and
              // (2026-12-15) use its gear, spells and features; never change its sheet. Admins keep
              // control whatever is set here - it shares the token rather than giving it away.
              const grant = parseGrant(editData.controllers);
              const online = (activeUsers || [])
                .filter((u: any) => !u.isAdmin && !u.isNPC)
                .map((u: any) => u.userName);
              // Anyone already granted stays reachable even if they are offline, or
              // revoking them would mean waiting for them to log back in.
              const known: string[] = [...new Set([...online, ...grant.users])].sort();
              const push = (next: { all: boolean; users: string[] }) => {
                setEditData({ ...editData, controllers: JSON.stringify(next) });
                // A new NPC has no id yet, so the grant rides on the form and is applied
                // once the create comes back with one. See handleSubmit.
                if (editId) socketRef.current?.emit('setTokenControl', { id: editId, all: next.all, users: next.users });
              };
              // ALL PLAYERS is always the first thing offered, then whoever is not already
              // granted. Nothing already on the token is offered a second time.
              const options = [
                ...(grant.all ? [] : [{ value: '*', label: 'ALL PLAYERS' }]),
                ...known.filter((n) => !grant.users.includes(n)).map((n) => ({ value: n, label: n })),
              ];
              const chips = [
                ...(grant.all ? [{ key: '*', label: 'ALL PLAYERS' }] : []),
                ...grant.users.map((n) => ({ key: n, label: n })),
              ];
              return (
                <div style={{ marginTop: '15px', borderTop: '1px solid #333', paddingTop: '10px' }}>
                  <h4 style={{ marginBottom: '4px' }}>PLAYER_CONTROL</h4>
                  <p style={{ fontSize: '0.62rem', opacity: 0.7, margin: '0 0 8px', lineHeight: 1.5 }}>
                    Who else can play this NPC: move it, change its health, roll for it, and use its gear and spells. Only you change its sheet, and you keep control either way.
                  </p>

                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', marginBottom: '8px' }}>
                    {chips.length === 0 && (
                      <span style={{ fontSize: '0.62rem', opacity: 0.45 }}>NOBODY GRANTED</span>
                    )}
                    {chips.map((c) => (
                      <span key={c.key} style={{
                        display: 'inline-flex', alignItems: 'center', gap: '5px',
                        border: '1px solid var(--green)', padding: '1px 5px', fontSize: '0.65rem',
                      }}>
                        {c.label}
                        <button
                          type="button"
                          aria-label={`Revoke ${c.label}`}
                          title="REVOKE"
                          onClick={() => push(c.key === '*'
                            ? { all: false, users: grant.users }
                            : { all: grant.all, users: grant.users.filter((u) => u !== c.key) })}
                          style={{ background: 'none', border: 'none', color: 'var(--green)', cursor: 'pointer', padding: 0, fontSize: '0.75rem', lineHeight: 1 }}
                        >×</button>
                      </span>
                    ))}
                  </div>

                  <select
                    aria-label="Grant control"
                    value=""
                    disabled={options.length === 0}
                    onChange={(e) => {
                      const v = e.target.value;
                      if (!v) return;
                      push(v === '*'
                        ? { all: true, users: grant.users }
                        : { all: grant.all, users: [...grant.users, v] });
                    }}
                    // Same treatment as the NPC tier picker, which is the app's select:
                    // every color a theme token, so it holds in all seven rather than
                    // only the green one. The panel's older selects hardcode #222.
                    style={{
                      width: '100%',
                      background: 'color-mix(in srgb, var(--black) 70%, transparent)',
                      color: 'var(--green)', border: '1px solid var(--green)',
                      fontFamily: 'inherit', fontSize: '0.7rem', padding: '0 4px',
                      height: '26px', boxSizing: 'border-box',
                      opacity: options.length === 0 ? 0.5 : 1,
                    }}
                  >
                    <option value="">{options.length === 0 ? 'EVERYONE GRANTED' : '+ GRANT…'}</option>
                    {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>

                  <p style={{ fontSize: '0.62rem', opacity: 0.6, marginTop: '8px' }}>
                    NOW: {describeGrant({ ...editData, shape: 'friendly_rhombus' })}
                    {!editId && ' — applied when the NPC is placed'}
                  </p>
                </div>
              );
            })()}

            <button type="submit" className="upload-btn">
                {editData.shape === 'enemy_rhombus' ? (editId ? 'UPDATE_ENEMY_DATA' : 'UPLOAD_NEW_ENEMY') : (editData.shape === 'friendly_rhombus' ? (editId ? 'UPDATE_FRIENDLY_NPC' : 'UPLOAD_NEW_FRIENDLY') : (editId ? 'UPDATE_DATA_POINT' : 'UPLOAD_NEW'))}
            </button>
            {isAdmin && isPrimaryAdmin && editId && editData.shape !== 'enemy_rhombus' && editData.shape !== 'friendly_rhombus' && (
                <BattleMapsButton style={{ marginTop: '10px' }} onClick={() => openBattleMaps(editId)}>BATTLE MAPS</BattleMapsButton>
            )}
          </form>
        </>
      )}
    </div>
  );
}

const BANK_SOUND_KEYS: BankSoundKey[] = ['cashregister', 'debtpaid', 'highroller', 'firstpay', 'overdraft'];
const BANK_SOUND_LABELS: Record<BankSoundKey, string> = {
  cashregister: 'Cash Register',
  debtpaid: 'Debt Paid Off',
  highroller: 'High Roller 🐋',
  firstpay: 'First Payday 🎊',
  overdraft: 'Overdraft 😢',
};
const BANK_SOUND_TESTERS: Record<BankSoundKey, (vol: number) => void> = {
  cashregister: playCashRegister,
  debtpaid: playProudFanfare,
  highroller: playHighRollerSound,
  firstpay: playCalibration,
  overdraft: playWompWomp,
};

// Per-system house rules: staged locally, written to global_settings on
// APPLY (not on every click). Self-contained - give it the rule definitions
// and it handles load / stage / apply / revert / status.
interface HouseRuleDef {
  settingKey: string;
  label: string;
  title: string;
  /** Rules that are ON when the key is absent (e.g. cwn_trauma). */
  defaultOn?: boolean;
}

/**
 * Where BUY WITH MONEY YOU DO NOT HAVE is hidden because the system has currencies of its own
 * (3c2b5, mockup approved 2026-10-02): what each currency does when a player is short of it, read
 * only, so a GM can see why a cart was refused. Set in the system, not here. Nothing otherwise.
 */
function ShortfallNote({ system }: { system: string }) {
  const currencies = currenciesFor(system);
  const word = useWords(system);
  if (!currencies.length || !partOn(system, 'bank')) return null;
  return (
    <div data-testid="shortfall-note" style={{ border: '1px dashed var(--dark-green)', padding: '5px 6px', fontSize: '0.6rem', display: 'flex', flexDirection: 'column', gap: '2px' }}>
      <span style={{ letterSpacing: '1px' }}>SHORT AT THE {word('shop', 'singular', 'SHOP').toUpperCase()}</span>
      <span style={{ opacity: 0.7 }}>Each currency decides, set in the system:</span>
      {currencies.map((c) => (
        <span key={c.id} style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
          <span>{c.name.toUpperCase()}</span><span style={{ opacity: 0.8 }}>{shortfallRule(c)}</span>
        </span>
      ))}
    </div>
  );
}

/**
 * The house rules in TTRPG_SYSTEM: those every system shares and a built-in game's own, kept in the
 * settings; and a custom system's own (4j5a; approved mockup docs/mockups/optional-rules.html,
 * 2026-10-14), `own`, switched through the systems route so the running game takes them at once.
 * One APPLY for all of them.
 */
function HouseRulesPanel({ token, defs, note, own, choices = [] }: {
  token: string; defs: HouseRuleDef[]; note?: React.ReactNode;
  own?: { system: string; name: string; rules: HouseRuleState[] };
  /** Rules picked from a few, kept as their value (8b5b: APPLY DAMAGE, WORK OUT RESISTANCES); '' the system's own. */
  choices?: ChoiceRule[];
}) {
  const [rules, setRules] = useState<Record<string, boolean>>({});
  const [saved, setSaved] = useState<Record<string, boolean>>({});
  const [picked, setPicked] = useState<Record<string, string>>({});
  const [pickedSaved, setPickedSaved] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  // The custom system's own boxes, from what the game runs; again whenever that changes.
  const ownKey = own ? `${own.system}|${own.rules.map((r) => `${r.id}:${r.on}`).join(',')}` : '';
  const [ownTicked, setOwnTicked] = useState<Record<string, boolean>>({});
  useEffect(() => {
    setOwnTicked(Object.fromEntries((own?.rules ?? []).map((r) => [r.id, r.on])));
  }, [ownKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const ownChanged = own ? changedRules(own.rules, ownTicked) : {};

  useEffect(() => {
    fetch('/api/settings').then(r => r.json()).then((rows) => {
      if (!Array.isArray(rows)) return;
      const loaded: Record<string, boolean> = {};
      defs.forEach((d) => {
        const value = rows.find((r: any) => r.key === d.settingKey)?.value;
        loaded[d.settingKey] = d.defaultOn ? value !== '0' : value === '1';
      });
      setRules(loaded);
      setSaved(loaded);
      const kept = Object.fromEntries(choices.map((c) => {
        const value = (rows as { key: string; value: string }[]).find((r) => r.key === c.settingKey)?.value ?? '';
        return [c.settingKey, c.options.some((o) => o.value === value) ? value : ''];
      }));
      setPicked(kept);
      setPickedSaved(kept);
    }).catch(() => {});
  }, [[...defs, ...choices].map(d => d.settingKey).join('|')]); // eslint-disable-line react-hooks/exhaustive-deps

  const dirty = defs.some(d => rules[d.settingKey] !== saved[d.settingKey]) || Object.keys(ownChanged).length > 0
    || choices.some((c) => (picked[c.settingKey] ?? '') !== (pickedSaved[c.settingKey] ?? ''));
  const apply = async () => {
    try {
      for (const d of defs) {
        await fetch('/api/settings', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ key: d.settingKey, value: rules[d.settingKey] ? '1' : '0' }),
        });
      }
      setSaved({ ...rules });
      for (const c of choices) {
        await fetch('/api/settings', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ key: c.settingKey, value: picked[c.settingKey] ?? '' }),
        });
      }
      setPickedSaved({ ...picked });
      if (own && Object.keys(ownChanged).length) {
        // The game redraws the system for everyone when the server says it changed.
        const r = await systemsApi(token).setHouseRules(own.system, ownChanged);
        if (!r.ok) throw new Error(r.error);
      }
      setMsg('HOUSE RULES APPLIED');
    } catch {
      setMsg('APPLY FAILED');
    }
    setTimeout(() => setMsg(null), 3000);
  };
  const revert = () => {
    setRules({ ...saved });
    setPicked({ ...pickedSaved });
    setOwnTicked(Object.fromEntries((own?.rules ?? []).map((r) => [r.id, r.on])));
  };

  return (
    <div style={{ border: '1px solid var(--dark-green)', padding: '6px 8px', display: 'flex', flexDirection: 'column', gap: '5px' }}>
      <button
        onClick={() => setOpen(o => !o)}
        style={{ background: 'none', border: 'none', cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: 0, color: 'var(--green)', fontSize: '0.65rem', letterSpacing: '1px', opacity: 0.8 }}
      >
        <span>HOUSE RULES</span>
        <span>{open ? '▲' : '▼'}</span>
      </button>
      {open && <>
        {defs.map((d) => (
          <label
            key={d.settingKey}
            title={d.title}
            style={{ fontSize: '0.65rem', display: 'flex', alignItems: 'flex-start', gap: '6px', cursor: 'pointer' }}
          >
            <input
              type="checkbox"
              checked={!!rules[d.settingKey]}
              onChange={(e) => setRules(r => ({ ...r, [d.settingKey]: e.target.checked }))}
              style={{ flexShrink: 0 }}
            />
            <span style={{ textAlign: 'left' }}>{d.label}</span>
          </label>
        ))}
        {choices.map((c) => (
          <label key={c.settingKey} title={c.title} style={{ fontSize: '0.65rem', display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
            <span style={{ textAlign: 'left', flex: '1 1 auto' }}>{c.label}</span>
            <select aria-label={c.label} value={picked[c.settingKey] ?? ''} onChange={(e) => setPicked((p) => ({ ...p, [c.settingKey]: e.target.value }))}
              style={{ fontSize: '0.6rem', background: 'var(--black)', color: 'var(--green)', border: '1px solid var(--green)', padding: '2px 4px', fontFamily: 'inherit', maxWidth: '100%' }}>
              {c.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </label>
        ))}
        {own && own.rules.length > 0 && <>
          <span style={{ fontSize: '0.55rem', letterSpacing: '2px', opacity: 0.6, marginTop: '4px' }}>{own.name.toUpperCase()}&apos;S OWN</span>
          {own.rules.map((r) => (
            <label key={r.id} style={{ fontSize: '0.65rem', display: 'flex', alignItems: 'flex-start', gap: '6px', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={!!ownTicked[r.id]}
                onChange={(e) => setOwnTicked((t) => ({ ...t, [r.id]: e.target.checked }))}
                style={{ flexShrink: 0 }}
              />
              <span style={{ textAlign: 'left' }}>
                {r.name.toUpperCase()}
                {r.description && <span style={{ display: 'block', opacity: 0.6 }}>{r.description}</span>}
              </span>
            </label>
          ))}
        </>}
        {note}
        <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
          <button
            className="utility-btn"
            style={{ fontSize: '0.65rem', padding: '3px 12px', opacity: dirty ? 1 : 0.4 }}
            disabled={!dirty}
            onClick={apply}
          >
            APPLY
          </button>
          {dirty && (
            <button
              className="utility-btn"
              style={{ fontSize: '0.65rem', padding: '3px 12px' }}
              onClick={revert}
            >
              REVERT
            </button>
          )}
          {msg && (
            <span style={{ fontSize: '0.6rem', color: 'var(--green)', opacity: 0.8, letterSpacing: '1px' }}>{msg}</span>
          )}
          {dirty && !msg && (
            <span style={{ fontSize: '0.6rem', color: 'var(--warning)', opacity: 0.8, letterSpacing: '1px' }}>UNSAVED CHANGES</span>
          )}
        </div>
      </>}
    </div>
  );
}

/**
 * The house rules every system has. A function of the system's words (the first names initiative)
 * and its parts: each leaves with the part it is about, initiative (3b6a) or the bank (3b2b).
 */
const globalHouseRules = (word: WordLookup, on: PartLookup, ownCurrencies = false): HouseRuleDef[] => [
  {
    settingKey: 'initiative_follows_building',
    label: `${word('initiative', 'singular', 'INITIATIVE').toUpperCase()} FOLLOWS BUILDING (ALL FLOORS SHARE ONE TRACKER)`,
    title: `When enabled, all floors of the same building share a single ${word('initiative', 'singular', 'initiative')} tracker. Players moving between floors stay in the same combat order. Each building and the city map still have their own separate ${word('initiative', 'plural', 'initiatives')}.`,
  },
  {
    // Universal rather than per-system: every built-in ruleset has money, and whether
    // you can spend what you have not got is a table decision, not a ruleset one.
    settingKey: OVERDRAFT_RULE,
    label: 'BUY WITH MONEY YOU DO NOT HAVE',
    title: "House rule: a player who cannot afford something in a shop is asked how to cover it - take the shortfall as debt, or let the balance go negative - instead of being refused. Off by default, which refuses the purchase. What happens to someone carrying a negative balance is yours to decide; the app records the hole, it does not collect on it.",
  },
  // A system with currencies of its own decides a shortfall per currency, by each one's own
  // switches (decided with the user, 2026-10-02): the table-wide rule would only contradict them.
].filter((rule) => (rule.settingKey !== OVERDRAFT_RULE || (on('bank') && !ownCurrencies))
  && (rule.settingKey !== 'initiative_follows_building' || on('initiative')));

const CPR_HOUSE_RULES: HouseRuleDef[] = [
  {
    settingKey: 'cpr_exploding_initiative',
    label: 'EXPLODING INITIATIVE DIE (HOUSE RULE)',
    title: 'House rule: rolling a 10 on the initiative d10 adds 10 to the score and triggers another d10 roll, which is also added. Keeps exploding on consecutive 10s. Off by default (RAW: single d10, no explosion).',
  },
  {
    settingKey: 'melee_dv_take10',
    label: 'MELEE_DV TAKE-10 (10 + DEX + EVASION INSTEAD OF 6 +)',
    title: 'Melee DV stamped at sheet generation/attach: default is 6 + DEX + Evasion (average of the opposed Evasion roll); take-10 uses 10 + DEX + Evasion for a harder melee defense. Existing tokens are not changed.',
  },
  {
    settingKey: 'luck_negates_fumble',
    label: 'LUCK BONUS ALSO NEGATES NAT-1',
    title: 'House rule: any LUCK spent as a roll bonus also negates a natural-1 critical fumble. Off = RAW: only the dedicated 1-LUCK fumble shield negates. Players always have the shield option either way.',
  },
];

const CWN_HOUSE_RULES: HouseRuleDef[] = [
  {
    settingKey: 'cwn_individual_initiative',
    label: 'INDIVIDUAL INITIATIVE',
    title: 'House rule: each combatant rolls their own 1d8 + DEX mod and acts in individual order. RAW: the whole party rolls once using the best DEX mod, acting as one side against the NPC side.',
  },
  {
    settingKey: 'cwn_trauma',
    label: 'GRITTY COMBAT (TRAUMA DIE + MAJOR INJURIES)',
    title: 'Gritty Combat: on a hit, roll the weapon\'s trauma die — if it meets the target\'s Trauma Target the damage is multiplied. Also enables the Major Injury flow when a traumatic hit drops a PC to 0 HP. On by default. Off = plain hit/damage + shock only.',
    defaultOn: true,
  },
  {
    settingKey: 'cwn_slow_advancement',
    label: 'SLOW ADVANCEMENT',
    title: "House rule: the book prints two XP columns and tells the table to pick one (p44). Off = FAST, which reaches level 2 at 3 XP and level 10 at 93. On = SLOW, 6 and 139 - suited to a long-running game. The whole table advances on one column, so this is set once here rather than on each sheet.",
  },
  {
    settingKey: 'cwn_encumbrance',
    label: 'ENCUMBRANCE',
    title: "House rule: what a character carries comes off their Move - 30% over the limits, 50% a step past that (p48). Off by default, and the book agrees: it says outright that some tables prefer not to use these rules. The count is shown at the top of GEAR either way; this decides whether it costs anything.",
  },
  {
    settingKey: 'cwn_deluxe',
    label: 'DELUXE EDITION (SPELLCASTING + SUMMONING)',
    title: 'CWN Deluxe Edition: enables Spellcasting and Summoning on character sheets, including Mage Effort, Summoner Effort, and one-click casting. Off by default.',
  },
];

const SR6_HOUSE_RULES: HouseRuleDef[] = [
  {
    settingKey: 'sr6_awakened',
    label: 'AWAKENED (MAGIC)',
    title: 'Unlocks the AWAKENED tab on character sheets: spells, powers, tradition, and the Magic attribute. Off by default.',
  },
  {
    settingKey: 'sr6_emerged',
    label: 'EMERGED (RESONANCE)',
    title: 'Unlocks the EMERGED tab on character sheets: complex forms, sprites, and the Resonance attribute. Off by default.',
  },
];

function TTRPGSystemPanel({ token, mainAdmin, onOpenNpcLibrary, onOpenSystems, activeUsers }: {
  token: string; onOpenNpcLibrary?: () => void; activeUsers?: any[];
  /** The main admin: changes a built-in game's own conditions (the server's route is theirs alone). */
  mainAdmin?: boolean;
  /** Opens the system builder on MY SYSTEMS; the main admin's alone, so absent for a granted editor. */
  onOpenSystems?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [system, setSystem] = useState<string>('generic');
  const [systems, setSystems] = useState<PickerSystem[]>([]);
  const [luckResetMsg, setLuckResetMsg] = useState<string | null>(null);
  const [edgeGrantTarget, setEdgeGrantTarget] = useState<string>('');
  // The picked system's own words for the house rules every system shares.
  const word = useWords(system);
  const on = useParts(system);
  // A custom system's own house rules (4j5a), with whether the table has each on.
  // (None for a built-in game: only a custom system's render copy carries them.)
  const houseRules = useHouseRules(system);
  const ownRules = houseRules.length
    ? { system, name: systems.find((s) => s.id === system)?.name ?? 'THIS SYSTEM', rules: houseRules } : undefined;

  const refresh = () => {
    fetch('/api/sheets/system').then(r => r.json()).then(d => {
      if (d.system) setSystem(d.system);
      if (d.systems) setSystems(d.systems);
    }).catch(() => {});
  };

  useEffect(() => { if (open) refresh(); }, [open]);
  // The builder renamed, copied, installed or deleted one: the picker shows it at once.
  useEffect(() => {
    const again = () => refresh();
    window.addEventListener(SYSTEMS_CHANGED_EVENT, again);
    return () => window.removeEventListener(SYSTEMS_CHANGED_EVENT, again);
  }, []);

  /** Switch the game. The picker has already asked; this says whether the server agreed. */
  const selectSystem = async (id: string): Promise<boolean> => {
    const r = await fetch('/api/sheets/system', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ system: id }),
    });
    if (r.ok) setSystem(id);
    return r.ok;
  };

  return (
    <div style={{ marginTop: '10px', borderTop: '1px solid var(--green)', paddingTop: '10px' }}>
      <button className="utility-btn" style={{ width: '100%', borderStyle: 'solid' }} onClick={() => setOpen(!open)}>
        {open ? '▾' : '▸'} TTRPG_SYSTEM
      </button>
      {open && (
        <div style={{ marginTop: '8px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <label style={{ fontSize: '0.7rem' }}>GAME SYSTEM</label>
          <SystemPicker systems={systems} current={system} onSwitch={selectSystem} />
          <p style={{ fontSize: '0.6rem', opacity: 0.6, margin: 0 }}>
            Each system keeps its own characters, banks and token health; switching back restores them.
          </p>
          {onOpenSystems && <>
            <button className="utility-btn" style={{ fontSize: '0.65rem' }} onClick={onOpenSystems}>SYSTEM BUILDER</button>
            <p style={{ fontSize: '0.6rem', opacity: 0.6, margin: 0 }}>
              Switching the game stays here, in the picker. The builder is for making and managing systems.
            </p>
          </>}
          <HouseRulesPanel token={token} note={<ShortfallNote system={system} />} own={ownRules} defs={[
            ...globalHouseRules(word, on, currenciesFor(system).length > 0),
            ...(system === 'cities_without_number' ? CWN_HOUSE_RULES : []),
            ...(system === 'cyberpunk_red' ? CPR_HOUSE_RULES : []),
            ...(system === 'shadowrun_6e' ? SR6_HOUSE_RULES : []),
            // A custom system's encumbrance and condition switches (8a6b), each only where it has what it switches.
            ...switchRules(isCustomSystem(system) ? customTemplate(system)?.switches : null),
          ]} choices={isCustomSystem(system) ? choiceRules(customTemplate(system)?.switches) : builtInChoiceRules(system)} />
          {/* A built-in game's own conditions (4e2c2); a custom system's are edited in the builder. */}
          {mainAdmin && !isCustomSystem(system) && <TableConditionsPanel token={token} system={system} />}

          {system === 'shadowrun_6e' && (() => {
            const onlinePlayers = (activeUsers || []).filter((u: any) => !u.isAdmin && !u.isNPC).map((u: any) => u.userName);
            return (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', borderTop: '1px solid var(--green)', paddingTop: '6px', marginTop: '2px' }}>
                <label style={{ fontSize: '0.65rem', opacity: 0.7, letterSpacing: '1px' }}>EDGE MANAGEMENT</label>
                <button
                  className="utility-btn"
                  style={{ fontSize: '0.65rem' }}
                  title="Restore all SR6 players' Edge to their Edge Max"
                  onClick={() => {
                    fetch('/api/sheets/reset-edge', {
                      method: 'POST',
                      headers: { Authorization: `Bearer ${token}` },
                    }).then(r => r.json()).then(d => {
                      setLuckResetMsg(d.reason ?? `EDGE REPLENISHED — ${d.reset} SHEET${d.reset !== 1 ? 'S' : ''}`);
                      setTimeout(() => setLuckResetMsg(null), 3000);
                    }).catch(() => setLuckResetMsg('REPLENISH FAILED'));
                  }}
                >
                  REPLENISH ALL EDGE
                </button>
                {onlinePlayers.length > 0 && (
                  <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                    <select
                      value={edgeGrantTarget}
                      onChange={e => setEdgeGrantTarget(e.target.value)}
                      style={{ flex: 1, fontSize: '0.65rem', background: 'var(--black)', color: 'var(--green)', border: '1px solid var(--green)', padding: '3px 4px' }}
                    >
                      <option value="">— PLAYER —</option>
                      {onlinePlayers.map((name: string) => (
                        <option key={name} value={name}>{name.toUpperCase()}</option>
                      ))}
                    </select>
                    <button
                      className="utility-btn"
                      style={{ fontSize: '0.65rem', whiteSpace: 'nowrap' }}
                      disabled={!edgeGrantTarget}
                      title="Give 1 Edge to the selected player (capped at their Edge Max)"
                      onClick={() => {
                        if (!edgeGrantTarget) return;
                        fetch('/api/sheets/grant-edge', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
                          body: JSON.stringify({ username: edgeGrantTarget }),
                        }).then(r => r.json()).then(d => {
                          if (d.granted) {
                            setLuckResetMsg(`${edgeGrantTarget.toUpperCase()} → EDGE ${d.edge}/${d.edge_max}`);
                          } else {
                            setLuckResetMsg(d.reason ?? 'GRANT FAILED');
                          }
                          setTimeout(() => setLuckResetMsg(null), 3000);
                        }).catch(() => setLuckResetMsg('GRANT FAILED'));
                      }}
                    >
                      GIVE 1 EDGE
                    </button>
                  </div>
                )}
              </div>
            );
          })()}
          <div style={{ display: 'flex', gap: '6px' }}>
            {onOpenNpcLibrary && (
              <button
                className="utility-btn"
                style={{ fontSize: '0.65rem', flex: 1 }}
                onClick={onOpenNpcLibrary}
              >
                NPC_LIBRARY
              </button>
            )}
            {system === 'cyberpunk_red' && (
              <button
                className="utility-btn"
                style={{ fontSize: '0.65rem', flex: 1 }}
                title="Reset all player LUCK to their maximum value"
                onClick={() => {
                  fetch('/api/sheets/reset-luck', {
                    method: 'POST',
                    headers: { Authorization: `Bearer ${token}` },
                  }).then(r => r.json()).then(d => {
                    setLuckResetMsg(d.reason ?? `LUCK RESET — ${d.reset} SHEET${d.reset !== 1 ? 'S' : ''}`);
                    setTimeout(() => setLuckResetMsg(null), 3000);
                  }).catch(() => setLuckResetMsg('RESET FAILED'));
                }}
              >
                RESET_ALL_LUCK
              </button>
            )}
            {system === 'cities_without_number' && (
              <button
                className="utility-btn"
                style={{ fontSize: '0.65rem', flex: 1 }}
                title="Long rest: every CWN sheet (players and NPCs) recovers 1 System Strain"
                onClick={() => {
                  fetch('/api/sheets/cwn-rest', {
                    method: 'POST',
                    headers: { Authorization: `Bearer ${token}` },
                  }).then(r => r.json()).then(d => {
                    setLuckResetMsg(d.reason ?? `LONG REST — ${d.rested} SHEET${d.rested !== 1 ? 'S' : ''} RECOVERED 1 STRAIN`);
                    setTimeout(() => setLuckResetMsg(null), 3000);
                  }).catch(() => setLuckResetMsg('REST FAILED'));
                }}
              >
                LONG_REST (STRAIN −1)
              </button>
            )}
          </div>
          {luckResetMsg && (
            <div style={{ fontSize: '0.6rem', color: 'var(--green)', opacity: 0.8, letterSpacing: '1px' }}>
              {luckResetMsg}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * A `?` that explains a control without standing next to it taking up room.
 *
 * Uses the browser's own tooltip rather than a floating panel of our own, which is what
 * the house-rule toggles and the shop's sortable headers already do. It also sidesteps
 * the thing that bites floating UI in this app: anything portalled has to go into
 * `themeRoot()` or it renders in Classic green outside the theme class. A title attribute
 * has no such problem.
 *
 * Focusable, so the text is reachable without a mouse.
 */
function Hint({ text }: { text: string }) {
  return (
    <span
      title={text}
      aria-label={text}
      role="note"
      tabIndex={0}
      style={{
        display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
        width: '14px', height: '14px', borderRadius: '50%',
        border: '1px solid var(--grid-section)', color: 'var(--grid-section)',
        fontSize: '0.6rem', lineHeight: 1, cursor: 'help', flexShrink: 0,
      }}
    >?</span>
  );
}

/**
 * What shops pay for second-hand goods, across the whole map.
 *
 * A percentage rather than a second price list, because the book prices what things cost
 * and says nothing about what a fence gives you for a used deck. Individual storefronts
 * can be set to their own rate where the building type is chosen; this is what the rest
 * of them use.
 *
 * Saved on blur rather than on a button, matching the other settings in this tab - and
 * the server is the thing that decides what a sale is worth either way, so a rate that
 * never reaches it simply means shops keep paying the old one.
 */
function BuybackPanel({ token, globalSettings, fetchGlobalSettings }: { token: string; globalSettings: any; fetchGlobalSettings: () => void }) {
  const [value, setValue] = useState('');
  // A custom system's own word for shops (now that custom systems have them, 3b3).
  const word = useWords(globalSettings?.game_system);
  const shop = word('shop', 'singular', 'shop');

  useEffect(() => {
    if (!globalSettings) return;
    setValue(String(globalSettings[BUYBACK_SETTING] ?? DEFAULT_BUYBACK_PCT));
  }, [globalSettings]);

  const save = async () => {
    // A blank box means "back to the default" rather than "shops pay nothing" - the same
    // distinction the per-shop override draws, and the same trap if it is not drawn.
    const next = value.trim() === '' ? String(DEFAULT_BUYBACK_PCT) : value.trim();
    setValue(next);
    await fetch('/api/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ key: BUYBACK_SETTING, value: next }),
    });
    fetchGlobalSettings();
  };

  return (
    <div style={{ marginTop: '10px' }}>
      {/* Centred to sit with CURRENCY_ICON, PAY_PLAYERS and AWARD_EXPERIENCE above it,
          which are all centred full-width blocks. */}
      <label
        htmlFor="buyback-pct"
        style={{
          fontSize: '0.8rem', display: 'flex', alignItems: 'center', justifyContent: 'center',
          gap: '5px', marginBottom: '5px',
        }}
      >
        {asLabel(word('shop', 'singular', 'SHOP'))}_BUY_BACK
        <Hint text={`What every ${shop} pays for something sold back to it, unless that storefront has been given its own rate. Default ${DEFAULT_BUYBACK_PCT}%.`} />
      </label>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
        <input
          id="buyback-pct"
          type="number"
          min={0}
          max={1000}
          value={value}
          onChange={e => setValue(e.target.value)}
          onBlur={save}
          aria-label={`${word('shop', 'singular', 'Shop')} buy-back percentage`}
          style={{ width: '80px', padding: '4px 6px', textAlign: 'center' }}
        />
        {/* The book only exists on CWN. Everywhere else the price is whatever the GM
            uploaded, which is the price on the shelf. */}
        <span style={{ fontSize: '0.7rem' }}>
          % OF {globalSettings?.game_system === 'cities_without_number' ? 'BOOK' : 'SHELF'} PRICE
        </span>
      </div>
    </div>
  );
}

/**
 * Which symbol money is shown with: one of the GM's choices, saved for the whole table. In a custom
 * system with currencies of its own, each currency's instead (CurrencyIconRows).
 */
function CurrencyIconPanel({ token, globalSettings, fetchGlobalSettings, system }: { token: string; globalSettings: any; fetchGlobalSettings: () => void; system?: string }) {
  useCustomTemplate(system);
  const currencies = currenciesFor(system);
  if (system && currencies.length) return <CurrencyIconRows token={token} system={system} currencies={currencies} />;
  return (
    <div style={{ marginTop: '10px', borderTop: '1px solid var(--green)', paddingTop: '10px' }}>
      <label style={{ fontSize: '0.8rem', display: 'block', marginBottom: '5px' }}>CURRENCY_ICON</label>
      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
        {BUILT_IN_ICONS.map(opt => (
          <button
            key={opt}
            className={`utility-btn ${(globalSettings?.currency_icon || 'credits') === opt ? 'active' : ''}`}
            style={{ padding: '4px 10px', fontSize: opt === 'credits' ? '0.6rem' : '1rem' }}
            onClick={() => {
              fetch('/api/settings', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                body: JSON.stringify({ key: 'currency_icon', value: opt }),
              }).then(() => fetchGlobalSettings());
            }}
          >
            {opt === 'credits' ? 'DEFAULT' : opt}
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * CURRENCY_ICON in a custom system with currencies of its own (3c2c3, decided with the user
 * 2026-10-02): a row per currency, the main one first, each with NONE (its symbol or coins alone),
 * the five icons the app has always offered, and UPLOAD for a small PNG, WebP or SVG of the GM's
 * own. Saved into the running system (routes/systems.js), which tells every browser to fetch it
 * again; this one fetches it at once rather than wait for that.
 */
function CurrencyIconRows({ token, system, currencies }: { token: string; system: string; currencies: Currency[] }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [problems, setProblems] = useState<Record<string, string>>({});
  const say = (id: string, problem: string) => setProblems((p) => ({ ...p, [id]: problem }));

  /** Set one currency's icon, or clear it with null; true when the server took it. */
  const setIcon = async (c: Currency, icon: string | null) => {
    const r = await fetch(`/api/systems/${system}/currencies/${c.id}/icon`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ icon }),
    });
    if (!r.ok) {
      const body = await r.json().catch(() => ({}));
      say(c.id, body.error || 'The icon could not be set.');
      return false;
    }
    await refreshCustomTemplate(system);
    return true;
  };
  const choose = async (c: Currency, icon: string | null) => {
    setBusy(c.id);
    say(c.id, '');
    try { await setIcon(c, icon); } catch { say(c.id, 'Could not reach the server.'); }
    setBusy(null);
  };
  /** Upload a file, then make it the currency's icon. The server names what was wrong with it. */
  const upload = async (c: Currency, file: File) => {
    setBusy(c.id);
    say(c.id, '');
    try {
      const form = new FormData();
      form.append('icon', file);
      const r = await fetch('/api/systems/currency-icons', { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: form });
      const body = await r.json().catch(() => ({}));
      if (!r.ok || typeof body.icon !== 'string') say(c.id, body.error || 'The icon could not be uploaded.');
      else await setIcon(c, body.icon);
    } catch {
      say(c.id, 'Could not reach the server.');
    }
    setBusy(null);
  };

  return (
    <div style={{ marginTop: '10px', borderTop: '1px solid var(--green)', paddingTop: '10px' }}>
      <label style={{ fontSize: '0.8rem', display: 'block', marginBottom: '5px' }}>CURRENCY_ICON</label>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        {currencies.map((c) => (
          <div key={c.id} data-testid={`currency-icon-${c.id}`} style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <span style={{ fontSize: '0.65rem', letterSpacing: '1px', display: 'flex', alignItems: 'center', gap: '6px' }}>
              {c.name.toUpperCase()}
              {isUploadedIcon(c.icon) && <CurrencyIcon icon={c.icon} size={16} />}
            </span>
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
              <button className={`utility-btn ${!c.icon ? 'active' : ''}`} disabled={busy === c.id}
                title="Its symbol or coins alone" style={{ padding: '4px 10px', fontSize: '0.6rem' }}
                onClick={() => choose(c, null)}>NONE</button>
              {BUILT_IN_ICONS.map((opt) => (
                <button key={opt} className={`utility-btn ${c.icon === opt ? 'active' : ''}`} disabled={busy === c.id}
                  aria-label={`${opt === 'credits' ? 'DEFAULT' : opt} for ${c.name}`}
                  style={{ padding: '4px 10px', fontSize: opt === 'credits' ? '0.6rem' : '1rem' }}
                  onClick={() => choose(c, opt)}>
                  {opt === 'credits' ? 'DEFAULT' : opt}
                </button>
              ))}
              <label className={`utility-btn ${isUploadedIcon(c.icon) ? 'active' : ''}`} title="A small PNG, WebP or SVG"
                style={{ padding: '4px 10px', fontSize: '0.6rem', cursor: busy === c.id ? 'default' : 'pointer' }}>
                UPLOAD
                <input type="file" aria-label={`Upload an icon for ${c.name}`} accept=".png,.webp,.svg,image/png,image/webp,image/svg+xml"
                  disabled={busy === c.id} style={{ display: 'none' }}
                  onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ''; if (file) void upload(c, file); }} />
              </label>
            </div>
            {problems[c.id] && <span role="alert" style={{ fontSize: '0.6rem', color: 'var(--danger)' }}>{problems[c.id]}</span>}
          </div>
        ))}
      </div>
    </div>
  );
}

function BankSoundsPanel({ token, globalSettings, fetchGlobalSettings }: { token: string; globalSettings: any; fetchGlobalSettings: () => void }) {
  const [open, setOpen] = useState(false);
  const [volumes, setVolumes] = useState<Record<BankSoundKey, number>>({
    cashregister: 1, debtpaid: 1, highroller: 1, firstpay: 1, overdraft: 1,
  });
  const [saving, setSaving] = useState(false);
  // A custom system's own word for the bank; today's BANK otherwise.
  const bank = useWords(globalSettings?.game_system)('bank', 'singular', 'BANK').toUpperCase();
  // A custom system with the bank off makes no bank sounds (3b2b).
  const bankOn = useParts(globalSettings?.game_system)('bank');

  useEffect(() => {
    if (!globalSettings) return;
    setVolumes({
      cashregister: parseFloat(globalSettings.bank_vol_cashregister ?? '1'),
      debtpaid: parseFloat(globalSettings.bank_vol_debtpaid ?? '1'),
      highroller: parseFloat(globalSettings.bank_vol_highroller ?? '1'),
      firstpay: parseFloat(globalSettings.bank_vol_firstpay ?? '1'),
      overdraft: parseFloat(globalSettings.bank_vol_overdraft ?? '1'),
    });
  }, [globalSettings]);

  const saveVolumes = async () => {
    setSaving(true);
    await Promise.all(BANK_SOUND_KEYS.map(key =>
      fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ key: `bank_vol_${key}`, value: volumes[key] }),
      })
    ));
    setSaving(false);
    fetchGlobalSettings();
  };

  if (!bankOn) return null;
  return (
    <div style={{ marginTop: '10px' }}>
      <button
        className="utility-btn"
        style={{ width: '100%', textAlign: 'left', display: 'flex', justifyContent: 'space-between' }}
        onClick={() => setOpen(o => !o)}
      >
        <span>{bank} SOUNDS</span>
        <span>{open ? '▲' : '▼'}</span>
      </button>
      {open && (
        <div style={{ marginTop: '8px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {BANK_SOUND_KEYS.map(key => (
            <div key={key} style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <button
                className="utility-btn"
                style={{ minWidth: '36px', padding: '4px 8px' }}
                onClick={() => BANK_SOUND_TESTERS[key](volumes[key])}
              >▶</button>
              <span style={{ minWidth: '130px', fontSize: '0.75rem' }}>{BANK_SOUND_LABELS[key]}</span>
              <input
                type="range" min="0" max="2" step="0.05"
                value={volumes[key]}
                onChange={e => setVolumes(v => ({ ...v, [key]: parseFloat(e.target.value) }))}
                style={{ flex: 1 }}
              />
              <span style={{ minWidth: '32px', fontSize: '0.75rem', textAlign: 'right' }}>
                {Math.round(volumes[key] * 100)}%
              </span>
            </div>
          ))}
          <button className="utility-btn" onClick={saveVolumes} disabled={saving} style={{ marginTop: '4px' }}>
            {saving ? 'SAVING...' : 'SAVE VOLUMES'}
          </button>
        </div>
      )}
    </div>
  );
}


