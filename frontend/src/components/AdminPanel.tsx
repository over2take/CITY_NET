import { uploadCityLocations } from '../cityGen/uploadCityLocations';
import { alleyDefaults } from '../cityGen/v2/blocks/alleyDetails';
import { resolveDetails, spotsChosen } from '../cityGen/v2/details/detailSettings';
import { areaAround } from '../cityGen/v2/roads/waterfront';
import { CityGenerator } from './CityGenerator';
import type { PlacementRow } from '../cityGen/v2/details/placementReport';
import { DEFAULT_LAYOUT, DEFAULT_NEIGHBORHOODS, hasBlocks, type Neighborhoods } from '../utils/cityMenu';
import { loadCampusModels, savedRoles } from '../utils/campusLibrary';
import { newChange } from '../utils/oneChange';
import { CampusModels, StructureRegistration } from './CampusModels';
import { alleyPavement, pavedPassage } from '../cityGen/v2/blocks/alleys';
import { architectureCatalog } from '../cityGen/architectureCatalog';
import { designType, siteCatalog } from '../cityGen/v2/sites/siteCatalog';
import { boundsOf, stretched } from '../cityGen/v2/sites/partSizes';
import { architectureParts } from '../cityGen/architecture';
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { themeRoot } from '../utils/themeRoot';
import { viewCenterOf } from '../utils/viewCenter';
import { BUILDING_TYPES, shopsAvailable, isShopIn, typeLabel, typeOn, ownShopsIn, buildingTypeIn } from '../data/buildingTypes';
import { EmptyShopSteps } from './EmptyShopSteps';
import { BuildingExtrasEditor, type BuildingExtrasHandle } from './BuildingExtrasEditor';
import { BUYBACK_SETTING, DEFAULT_BUYBACK_PCT } from '../data/shopRules';
import { createPortal } from 'react-dom';
import * as THREE from 'three';
import { isUserDefinedName, getStructLabel } from '../utils/locationHelpers';
import { requestedPlace } from '../utils/editRequests';
import { storedRotationOf } from '../utils/rotation';
import { consolidateRoads } from '../utils/roadHelpers';
import { joinDrawn } from '../utils/joinedStreets';
import { generateThemedBuildingsForPlot } from './Buildings';
import { generateCityChunked, SpatialGrid, seededRng, seedFrom, countGeneratedInRegion, makeRegionTest, type CityDetails, type SectionType, type OverpassDensity, type LayoutType, type WaterType, type RoundaboutDensity } from '../cityGen';

import { SignEditor, type SignData } from '../modules/signs';
import { BUILTIN_FONTS, type RemoteFont } from '../utils/fontLoader';

// ─── Custom Signs view ───────────────────────────────────────────────────────

import { PNG_EXPORT_PRESETS, DEFAULT_PNG_EXPORT_WIDTH } from '../utils/mapExportBounds';
import { RECORD_DURATIONS, MAX_RECORD_SECONDS } from '../hooks/useMapExport';
import { parseGrant, describeGrant, isToken } from '../utils/tokenControl';
import { useParts } from '../sheets/parts';
import { useCustomTemplate } from '../sheets/customTemplates';
import { GameTab } from './GameTab';
import { BridgeEditor } from './BridgeEditor';
import { BattleMapsButton } from './BattleMarks';
import { battlePlace, battlePlaceOf, mapScale, withMapScale } from '../utils/battlePlaces';
import { findBridge, knownBridgesIn, raisedNote, type Bridge, type PickedBridge } from '../utils/bridges';
import { siteOf, type LookColumns } from '../utils/bridgeLook';
import { DRAWN_KINDS, DRAWN_LOOKS } from '../utils/drawnOverpass';
import { RAMP_HINT, RAMP_WAYS } from '../utils/drawnRamps';
import { byHand, isHighway } from '../utils/overpassHelpers';
import { isRamp } from '../utils/ramps';
import { linksWith, SHAPES, type Shape } from '../utils/rampShapes';
import { streetDots } from '../utils/freeShapes';
import { SNAP } from '../utils/openEnds';
import { inTheWay, removalQuestion, saveShapes } from '../utils/saveShapes';
import { RampShapesPanel } from './RampShapesPanel';
import { BuildCity, CityGenButton, CleanUp, MapSettings } from './CityTab';
import { askToClear, clearMap, mapUnsaved } from '../utils/clearMap';
import { npcsOnMap } from '../sheets/restCalls';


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

      {tab === 'game' && (
        <GameTab token={token} mainAdmin={isPrimaryAdmin} game={globalSettings?.game_system ?? 'generic'} globalSettings={globalSettings} fetchGlobalSettings={fetchGlobalSettings}
          npcs={npcsOnMap(locations || [], 'battle_map', activeBattleMapData)} socketOf={() => socket} activeUsers={activeUsers}
          onPay={() => setIsAdminPayOpen(true)} onXp={() => setIsAdminXpOpen(true)} onGive={setIsGiveOpen && (() => setIsGiveOpen(true))} onCatalogues={() => setIsCatalogueOpen?.(true)}
          onOpenNpcLibrary={onOpenNpcLibrary} onOpenSystems={onOpenSystems} />
      )}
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
  roadTrail, setRoadTrail, setWaterTrail, waterSmooth, setWaterSmooth, fetchWaterBodies, roadDrawMode, setRoadDrawMode, snapToGrid, setSnapToGrid, snapRotation, setSnapRotation,
  drawingRoadWidth, setDrawingRoadWidth, isGeneratingMap, setIsGeneratingMap, citySectionType, setCitySectionType,
  roadLayerMode, setRoadLayerMode, overpassLook = 'LEGACY', setOverpassLook, overpassKind = 'STREET', setOverpassKind, rampWays = 'NEAR SIDE', setRampWays, drawnRoads, rampShapes, overpassHeight, setOverpassHeight, overpassRampLength, setOverpassRampLength,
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
    mapBusy, globalSettings, fetchGlobalSettings, activeBattleMapData, setIsAdminPayOpen, setIsAdminXpOpen, setIsCatalogueOpen, setIsGiveOpen,
    secureModeEnabled, currentLocBattleMaps, enterBattleMap,
    signs, fetchSigns, remoteFonts, setRemoteFonts, isPlacingSign, setIsPlacingSign, pendingSignPos, setPendingSignPos, selectedSignId, setSelectedSignId, signTransformMode, setSignTransformMode, signTransformActive, setSignTransformActive, handleUpdateSign, signMesh,
    activeUsers, onGrantAccess, onRevokeAccess, onOpenNpcLibrary, onOpenSystems, onToggleHidden,
    onExportPng, onStartRecording, onStopRecording, isRecording, isExporting, recordSecondsLeft,
    gameSystem,
    onLocateCity, cityGenDrawMode, setCityGenDrawMode, genBoundaryTrail, setGenBoundaryTrail, lookingAround, setLookingAround,
    cityDetailState, cityLayout, setCityLayout, citySeed, setCitySeed, lastCitySeed, setLastCitySeed, cityWater, setCityWater, cityParkPonds, setCityParkPonds, cityNeighborhoods, setCityNeighborhoods, cityRoundabouts, setCityRoundabouts,
  }: any) {

  const [steps, setSteps] = useState<string[]>([]);
  const [failure, setFailure] = useState<string>();
  const [cityBusy, setCityBusy] = useState(false);
  // A custom system's own shops and building types, once it is loaded.
  useCustomTemplate(gameSystem);
  const localDetails = useState<CityDetails>({});
  const [details, setDetails]: typeof localDetails = cityDetailState ?? localDetails;
  const roleKey = 'cityNet.campusRoles.' + userName;
  const [modelRoles, setModelRoles] = useState(() => savedRoles(roleKey));
  const layout: LayoutType = cityLayout ?? DEFAULT_LAYOUT, metropolis = hasBlocks(layout);
  const neighborhoods: Neighborhoods = cityNeighborhoods ?? DEFAULT_NEIGHBORHOODS;
  const generation = {
    ...details, alleyDetails: details.alleyDetails ?? alleyDefaults, openSpots: spotsChosen(details),
    sectionType: citySectionType as SectionType, excludeRoads: !!genExcludeRoads,
    layout, water: (cityWater ?? 'NONE') as WaterType,
    neighborhoods: metropolis && neighborhoods !== 'off' ? neighborhoods : undefined,
    parkPonds: !!cityParkPonds, roundabouts: (cityRoundabouts ?? 'off') as RoundaboutDensity,
  };
  const active = resolveDetails(generation);
  const { enabled: detailsEnabled, alleys: alleysEnabled, parking } = active;
  const { campusLayouts, openCourts } = details;
  const updateDetails = (change: CityDetails) => setDetails(prev => ({ ...prev, ...change }));
  const [density, setDensity] = useState(8);
  const [overpassDensity, setOverpassDensity] = useState<OverpassDensity>('normal');
  const [raiseStreets, setRaiseStreets] = useState(true);
  const [cityRamps, setCityRamps] = useState<Shape[]>([...SHAPES]);
  const [report, setReport] = useState<{ rows: PlacementRow[]; seed: number }>();
  const [lastPlan, setLastPlan] = useState<string>();
  const planKey = view === 'city_gen' ? JSON.stringify([
    // An inactive standalone preference cannot change the generated map.
    { ...generation, garageDensity: active.designs.length ? active.garageDensity : undefined },
    overpassDensity, metropolis && raiseStreets && cityRamps, modelRoles, citySeed, cityGenDrawMode,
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
  const [purgeConfirm, setPurgeConfirm] = useState<{ label: string; more?: string; yes?: string; onConfirm: () => void } | null>(null);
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
  /** Opens one of BUILD_CITY's tools. */
  const openCityTool: Parameters<typeof BuildCity>[0]['onOpen'] = (tool) => {
    if (tool === 'ADD_NEW_STRUCTURE') return startNew();
    if (tool === 'CUSTOM_SIGNS') return setView('signs');
    setSelectedLocation(null);
    if (tool === 'BLOCK_GEN') {
      const { tx, tz } = getCenterGroundTarget();
      setTargetObject({ position: new THREE.Vector3(tx, 0, tz), rotation: new THREE.Euler(), scale: new THREE.Vector3(1,1,1) });
      setView('generator'); generateBlock();
    }
    if (tool === 'DRAW_ROADS') { setRoadTrail([]); rampShapes?.clear(); setView('draw_roads'); }
    if (tool === 'DRAW_WATER') { setWaterTrail([]); setView('draw_water'); }
    if (tool === 'MNG_DISTRICT') { setDistrictSelection([]); setEditingDistrict(null); setAssigningDistrict(null); setView('district'); }
    if (tool === 'COMBINE_STRUCTURES') { setJoinSelection([]); setView('join'); }
  };

  const saveCityScale = async (scale: number) => {
    await fetch('/api/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
      body: JSON.stringify({ key: 'map_scale_multiplier', value: scale }),
    });
    fetchGlobalSettings();
  };

  const purgeWater = async () => {
    const res = await fetch('/api/water', { method: 'DELETE', headers: { 'Authorization': `Bearer ${token}` } });
    if (res.ok) { setAdminAlert("ALL WATER CLEARED"); if (fetchWaterBodies) fetchWaterBodies(); }
  };

  const [clearing, setClearing] = useState(false);
  const askClearMap = () => askToClear(mapUnsaved(), (label, yes, onConfirm) => setPurgeConfirm({
    label, yes, onConfirm, more: "Players' tokens and saved maps stay. Everything else on the map goes, and UNDO can't bring it back.",
  }), async () => {
    setClearing(true);
    if (!await clearMap(token)) setAdminAlert('CLEAR_FAILED');
    setClearing(false);
  });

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
  /** What is drawn in DRAW_ROADS is being saved. The page stays open for the next road, so a second press must not save it twice. */
  const [savingRoads, setSavingRoads] = useState(false);
  const saveRoads = async (save: () => Promise<void>) => {
    setSavingRoads(true);
    try { await save(); } finally { setSavingRoads(false); }
  };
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
                let worldOverpasses = overpasses;
                // The 2.0 streets go around a highway drawn by hand, so it stays.
                const keepDrawn = generation.layout === 'METROPOLIS';
                if (purgeFirst) {
                  const doomed = countGeneratedInRegion(locations, genBounds, drawing ? tracedPoints : null);
                  const lost = knownBridgesIn(bridges, makeRegionTest(genBounds, drawing ? tracedPoints : null), keepDrawn);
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
                    body: JSON.stringify({ ...(drawing ? { polygon: tracedPoints } : { bounds: genBounds }), ...(keepDrawn ? { keepDrawn } : {}) }),
                  });
                  if (!purgeRes.ok) throw new Error(`Purge failed: ${purgeRes.status}`);

                  // Water is refetched for the same reason as locations and roads: the
                  // purge deleted the last river, and generating against the stale list
                  // means the new city avoids water that is no longer there — a dead
                  // band of empty ground tracing where the old river used to run.
                  const [freshLocs, freshRoads, freshWater, freshOverpasses] = await Promise.all([
                    fetch('/api/locations').then(r => r.json()).catch(() => locations),
                    fetch('/api/roads').then(r => r.json()).catch(() => roads),
                    fetch('/api/water').then(r => r.json()).catch(() => waterBodies),
                    fetch('/api/overpasses').then(r => r.json()).catch(() => overpasses),
                  ]);
                  if (Array.isArray(freshLocs)) worldLocations = freshLocs;
                  if (Array.isArray(freshRoads)) worldRoads = freshRoads;
                  if (Array.isArray(freshWater)) worldWater = freshWater;
                  if (Array.isArray(freshOverpasses)) worldOverpasses = freshOverpasses;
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
                    ...generation, overpassDensity, overpasses: raiseStreets, ramps: cityRamps, modelRoles, includeReport: true,
                    boundary: drawing ? { points: tracedPoints } : undefined,
                  },
                  { locations: worldLocations, roads: worldRoads, waterBodies: worldWater, overpasses: worldOverpasses, library },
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

                if (newOverpasses.length) {
                  start('Save bridges');
                  const oRes = await fetch('/api/overpasses', { method: 'POST', headers: { ...change, 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` }, body: JSON.stringify(newOverpasses) });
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
        <div className="modal-overlay"><div className="panel critical-alert"><h2 className="alert-text">!! CONFIRM !!</h2><p>{purgeConfirm.label}</p>{purgeConfirm.more && <p style={{fontSize: '0.75rem'}}>{purgeConfirm.more}</p>}<div className="button-group" style={{marginTop: '20px'}}><button className="upload-btn danger-btn" onClick={() => { setPurgeConfirm(null); purgeConfirm.onConfirm(); }}>{purgeConfirm.yes ?? 'CONFIRM'}</button><button className="utility-btn" onClick={() => setPurgeConfirm(null)}>CANCEL</button></div></div></div>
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
                    style={{ width: '100%', marginTop: '6px', background: selectedLocation.is_hidden ? 'var(--dark-green)' : 'transparent', opacity: 0.75 }}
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
          <CityGenButton onClick={() => { setSelectedLocation(null); setRoadSelectionBounds(null); setLookingAround?.(false); setView('city_gen'); }} />
          <BuildCity onOpen={openCityTool} planting={isPlantingTrees} onPlanting={setIsPlantingTrees} trees={treeBatchSize} onTrees={setTreeBatchSize} signs={(signs || []).length} />
          {/* Used while playing, so always in sight. */}
          <div style={{display: 'flex', gap: '10px', marginTop: '10px'}}>
              <button className="utility-btn enemy-btn" style={{flex: 1}} onClick={startNewEnemy}>+ ADD_ENEMY</button>
              <button className="utility-btn friendly-btn" style={{flex: 1}} onClick={startNewFriendly}>+ ADD_FRIENDLY</button>
          </div>
          <MapSettings scale={globalSettings?.map_scale_multiplier || 5} onScale={saveCityScale}
            sidewalks={renderSidewalks} onSidewalks={setRenderSidewalks} meshLines={renderMeshLines} onMeshLines={setRenderMeshLines}
            signage={renderSignage} onSignage={setRenderSignage} signDensity={signageDensity} onSignDensity={setSignageDensity}
            banners={bigBanners} onBanners={setBigBanners} moving={movingSigns} onMoving={setMovingSigns} lines={lightLines} onLines={setLightLines} onArt={onOpenSignArt}
            streetLights={streetLights} onStreetLights={setStreetLights} lightDensity={lightDensity} onLightDensity={setLightDensity} glow={groundGlow} onGlow={setGroundGlow}
            traffic={traffic} onTraffic={setTraffic} />
          <CleanUp selecting={isBatchSelecting} onSelecting={(on) => { if (!on) setSelectedIds([]); setIsBatchSelecting(on); }} picked={selectedIds.length} onDeletePicked={batchDelete}
            onPurgeRoads={() => setView('purge_roads')} onPurgeWater={() => setPurgeConfirm({ label: 'DELETE ALL WATER?', onConfirm: purgeWater })} onClearMap={askClearMap} busy={mapBusy || clearing} />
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
            <GameTab token={token} mainAdmin={isPrimaryAdmin} game={gameSystem ?? globalSettings?.game_system ?? 'generic'} globalSettings={globalSettings} fetchGlobalSettings={fetchGlobalSettings}
              npcs={npcsOnMap(locations || [], view, activeBattleMapData)} socketOf={() => socketRef.current} activeUsers={activeUsers}
              onPay={() => setIsAdminPayOpen(true)} onXp={() => setIsAdminXpOpen(true)} onGive={setIsGiveOpen && (() => setIsGiveOpen(true))} onCatalogues={() => setIsCatalogueOpen?.(true)}
              onOpenNpcLibrary={onOpenNpcLibrary} onOpenSystems={onOpenSystems} />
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
          <header style={{marginBottom: '10px'}}><h3>DRAW_ROADS</h3><button onClick={() => { setView('list'); setRoadTrail([]); rampShapes?.clear(); }} className="close-btn" style={{position: 'static'}}>X</button></header>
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
                  <label style={{fontSize: '0.7rem', marginTop: '10px', display: 'block'}}>LOOK</label>
                  <div className="button-group" role="group" aria-label="LOOK" style={{marginTop: '5px'}}>
                      {DRAWN_LOOKS.map(look => (
                        <button key={look} className={overpassLook === look ? 'active' : ''} aria-pressed={overpassLook === look} onClick={() => setOverpassLook?.(look)}>{look}</button>
                      ))}
                  </div>
                  {overpassLook !== 'LEGACY' && (
                    <>
                      <label style={{fontSize: '0.7rem', marginTop: '10px', display: 'block'}}>THIS ROAD IS A</label>
                      <div className="button-group" role="group" aria-label="THIS ROAD IS A" style={{marginTop: '5px'}}>
                          {DRAWN_KINDS.map(kind => (
                            <button key={kind} className={overpassKind === kind ? 'active' : ''} aria-pressed={overpassKind === kind} onClick={() => setOverpassKind?.(kind)}>{kind}</button>
                          ))}
                      </div>
                      <p style={{fontSize: '0.65rem', opacity: 0.8, marginTop: '5px'}}>{overpassKind === 'HIGHWAY'
                        ? 'NOTHING JOINS IT FLAT. A ROAD THAT ENDS AT IT GETS ONE-WAY RAMPS, AND ONE THAT CROSSES IT GOES OVER OR UNDER. TO MAKE A HIGHWAY LONGER, DRAW ON FROM THE DOT AT ITS END.'
                        : 'IT JOINS OTHER STREETS FLAT WHERE THEY ARE THE SAME HEIGHT. AT A HIGHWAY IT GETS RAMPS.'}</p>
                      {(overpassKind === 'HIGHWAY' || (overpasses ?? []).some(isHighway)) && (
                        <>
                          <label style={{fontSize: '0.7rem', marginTop: '10px', display: 'block'}}>ITS RAMPS</label>
                          <div className="button-group" role="group" aria-label="ITS RAMPS" style={{marginTop: '5px'}}>
                              {RAMP_WAYS.map(ways => (
                                <button key={ways} className={rampWays === ways ? 'active' : ''} aria-pressed={rampWays === ways} onClick={() => setRampWays?.(ways)}>{ways}</button>
                              ))}
                          </div>
                          <p style={{fontSize: '0.65rem', opacity: 0.8, marginTop: '5px'}}>{RAMP_HINT[rampWays as keyof typeof RAMP_HINT]}</p>
                        </>
                      )}
                    </>
                  )}
                  {rampShapes && overpassLook !== 'LEGACY' && <RampShapesPanel shapes={rampShapes} />}
                  <p role="status" style={{fontSize: '0.7rem', color: drawnRoads?.problem ? 'var(--warning)' : 'var(--cyan)', margin: drawnRoads?.problem || drawnRoads?.says ? '10px 0 0' : 0}}>{drawnRoads?.problem ?? drawnRoads?.says}</p>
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
          <div style={{marginTop: '15px', fontSize: '0.7rem', border: '1px dashed var(--green)', padding: '10px'}}><p>PATHS_DRAWN: {roadTrail.length}</p><p>TOTAL_NODES: {roadTrail.reduce((acc, curr) => acc + curr.length, 0)}</p><p style={{opacity: 0.7, marginTop: '5px'}}>HOLD LEFT-CLICK TO DRAW PATH</p><button className="utility-btn" style={{marginTop: '10px', width: '100%'}} onClick={() => { setRoadTrail([]); rampShapes?.clear(); }}>CLEAR_ALL_DRAWINGS</button></div>
          <button className="upload-btn" style={{marginTop: '15px'}} disabled={savingRoads} onClick={() => saveRoads(async () => {
                const shaped = roadLayerMode === 'overpass' && rampShapes?.changed ? rampShapes.shaped : null;
                if (roadTrail.length === 0 && !shaped) return setAdminAlert("DRAW A PATH FIRST");
                if (shaped?.problem ?? (shaped && drawnRoads?.problem)) return setAdminAlert(shaped?.problem ?? drawnRoads.problem);
                if (shaped && inTheWay(shaped) && !confirm(removalQuestion(shaped))) return;
                const roadWidth = drawingRoadWidth;
                let allNewSegments: any[] = [];
                const overpassPaths: { x: number; z: number }[][] = [];
                const dots = roadLayerMode === 'overpass' ? [] : streetDots(overpasses ?? [], roads);

                for (const path of roadTrail) {
                    if (path.length < 2) continue;
                    let currentPath = path.map(p => p.clone());
                    
                    // --- STEP 1: SNAPPING ---
                    const snapDist = 5;
                    const snapToExisting = (pos: THREE.Vector3) => {
                      let bestDist = snapDist; let bestPos = pos;
                      // From farther to a dot, as a highway does.
                      const dot = dots.map(p => new THREE.Vector3(p.x, 0, p.z)).filter(p => pos.distanceTo(p) < SNAP).sort((a, b) => pos.distanceTo(a) - pos.distanceTo(b))[0];
                      if (dot) return dot;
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
                  if (overpassPaths.length === 0 && !shaped) return setAdminAlert("NO VALID PATHS DRAWN");
                  const change = newChange();
                  const send = <T extends Parameters<typeof byHand>[0]>(body: T) => fetch('/api/overpasses', { method: 'POST', headers: { ...change, 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` }, body: JSON.stringify(byHand(body)) });
                  if (overpassLook !== 'LEGACY') {
                    const made = drawnRoads?.rows ?? [];
                    if (made.length === 0 && !shaped) return setAdminAlert("NO VALID PATHS DRAWN");
                    if (drawnRoads?.problem) return setAdminAlert(drawnRoads.problem);
                    // One that makes a highway on the map longer changes that one, and a second one that is part of it now goes.
                    const headers = { ...change, 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` };
                    for (const { id, ...overpass } of made) {
                      if (id < 0) { await send(overpass); continue; }
                      const res = await fetch(`/api/overpasses/${id}/path`, { method: 'PUT', headers, body: JSON.stringify(byHand(overpass)) }).catch(() => null);
                      if (!res?.ok) { refreshOverpasses?.(); return setAdminAlert('THE HIGHWAY WAS NOT MADE LONGER. PRESS UNDO TO TAKE BACK WHAT WAS SAVED, THEN TRY AGAIN.'); }
                    }
                    for (const id of drawnRoads?.gone ?? []) if (!made.some(row => row.id === id)) await fetch(`/api/overpasses/${id}`, { method: 'DELETE', headers });
                    if (shaped) {
                      try {
                        await saveShapes(shaped, locations, async (method, url, body) => {
                          const res = await fetch(url, { method, headers: { ...change, 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` }, ...(body ? { body: JSON.stringify(body) } : {}) });
                          if (!res.ok) throw new Error(`${method} ${url}: ${res.status}`);
                        });
                      } catch (err) {
                        console.error('Saving the ramps failed:', err);
                        refreshOverpasses?.(); refreshLocations();
                        return setAdminAlert('NOT ALL OF THE RAMPS WERE SAVED. PRESS UNDO TO TAKE BACK WHAT WAS, THEN TRY AGAIN.');
                      }
                    }
                    const ramps = made.filter(isRamp).length + (shaped?.rows.length ?? 0), spans = made.filter(row => !isRamp(row)).length;
                    setAdminAlert(spans ? `OVERPASS GENERATED: ${spans} SPAN${spans > 1 ? 'S' : ''}${ramps ? ` / ${ramps} RAMPS` : ''}` : ramps ? `RAMPS GENERATED: ${ramps}` : 'RAMPS REMOVED');
                    rampShapes?.clear(); refreshOverpasses?.(); if (shaped) refreshLocations(); setRoadTrail([]);
                    return;
                  }
                  for (const pts of overpassPaths) {
                    await send({
                      points: pts, height: overpassHeight ?? 8, width: roadWidth,
                      ramp_length: overpassRampLength ?? 20,
                      ramp_length_start: overpassSplitRamps ? (overpassRampLengthStart ?? 20) : null,
                      ramp_length_end: overpassSplitRamps ? (overpassRampLengthEnd ?? 20) : null,
                      pillar_spacing: 12,
                    });
                  }
                  setAdminAlert(`OVERPASS GENERATED: ${overpassPaths.length} SPAN${overpassPaths.length > 1 ? 'S' : ''}`);
                  refreshOverpasses?.(); setRoadTrail([]);
                  return;
                }

                if (allNewSegments.length === 0) return setAdminAlert("NO VALID PATHS DRAWN");

                const finalSegments = joinDrawn(consolidateRoads(allNewSegments, roads), roads);
                await fetch('/api/roads', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` }, body: JSON.stringify(finalSegments) });
                setAdminAlert(`DRAWN NETWORK GENERATED: ${finalSegments.length} SEGMENTS`); refreshLocations(); setRoadTrail([]);
            })}>GENERATE_FROM_DRAWINGS</button>
          {/* A line not saved yet goes first: it is the last thing done. Then what was saved, as on DRAW_WATER's page. */}
          {roadTrail.length > 0
            ? <button className="utility-btn" style={{marginTop: '10px', width: '100%'}} onClick={() => setRoadTrail(roadTrail.slice(0, -1))} disabled={savingRoads}>⟲ TAKE BACK LAST LINE</button>
            : roadLayerMode === 'overpass' && rampShapes?.put
            ? <button className="utility-btn" style={{marginTop: '10px', width: '100%'}} onClick={rampShapes.takeBack} disabled={savingRoads}>⟲ TAKE BACK LAST SHAPE</button>
            : <button className="utility-btn" style={{marginTop: '10px', width: '100%'}} onClick={handleUndo} disabled={undoing || cityBusy || savingRoads} title="UNDO LAST SAVED CHANGE">⟲ UNDO</button>}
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
                    const all: any[] = overpasses || [], urls = [...all.map(o => `/api/overpasses/${o.id}`), ...linksWith(all.map(o => o.id), all, roads || []).map(r => `/api/roads/${r.id}`)];
                    await Promise.all(urls.map(url => fetch(url, { method: 'DELETE', headers: { ...change, Authorization: `Bearer ${token}` } })));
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
          <div style={{marginTop: '15px', fontSize: '0.7rem', border: '1px dashed var(--green)', padding: '10px'}}><p>HOLD LEFT-CLICK TO TRACE BOUNDARY</p><p style={{opacity: 0.7, marginTop: '5px'}}>SAVED WHEN YOU LET GO</p></div>
          {/* The same server-side undo as in the panel's header. */}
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
        <CityGenerator
          layout={layout} onLayout={to => setCityLayout?.(to)} zoning={generation.sectionType} onZoning={setCitySectionType}
          mode={cityGenDrawMode === 'draw' ? 'draw' : 'rect'} onMode={mode => { setCityGenDrawMode?.(mode); setLookingAround?.(false); }}
          bounds={roadSelectionBounds} onBounds={setRoadSelectionBounds}
          trail={genBoundaryTrail ?? []} onClearTrail={() => { setGenBoundaryTrail?.([]); setLookingAround?.(false); }}
          seed={citySeed ?? ''} onSeed={seed => setCitySeed?.(seed)} lastSeed={lastCitySeed}
          roads={!generation.excludeRoads} onRoads={on => setGenExcludeRoads(!on)}
          neighborhoods={neighborhoods} onNeighborhoods={amount => setCityNeighborhoods?.(amount)}
          bridges={overpassDensity} onBridges={setOverpassDensity} overpasses={raiseStreets} onOverpasses={setRaiseStreets} ramps={cityRamps} onRamps={setCityRamps}
          roundabouts={generation.roundabouts} onRoundabouts={density => setCityRoundabouts?.(density)}
          water={generation.water} onWater={water => setCityWater?.(water)} ponds={generation.parkPonds} onPonds={on => setCityParkPonds?.(on)}
          details={details} active={active} updateDetails={updateDetails} report={report} onLocate={onLocateCity}
          steps={steps} failure={failure} busy={cityBusy} changed={!!lastPlan && lastPlan !== planKey}
          lookingAround={!!lookingAround} onLookAround={on => setLookingAround?.(on)} onUndo={handleUndo} undoing={undoing}
          onGenerate={() => runGeneration(false)} onRegenerate={() => runGeneration(true)}
          onClose={() => { setView('list'); setRoadSelectionBounds(null); setGenBoundaryTrail?.([]); }} />
      )}

      {view === 'join' && (
        <>
          <header style={{marginBottom: '10px'}}><h3>COMBINE_STRUCTURES</h3><button onClick={() => { setView('list'); setJoinSelection([]); setSelectedClassification(''); }} className="close-btn" style={{position: 'static'}}>X</button></header>
          <div style={{marginTop: '15px', fontSize: '0.7rem', border: '1px dashed var(--green)', padding: '10px', lineHeight: '1.7'}}>
            <p>SELECTION: {joinSelection.length} UNITS</p>
            <p style={{opacity: 0.7}}>Click buildings on the map to group them into a custom structure. The first building selected becomes the group root.</p>
          </div>
          {!joinSelection.length && <div className="saved-models">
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
                              {customLibraryLoading ? 'LOADING...' : 'No custom structures yet. Use COMBINE_STRUCTURES → CUSTOM classification to add one.'}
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
