import { useState, type ReactNode } from 'react';
import { GameFolder } from './GameFolder';
import { HelpHint } from './HelpHint';
import { LightSettings } from './LightSettings';
import { OnOff, SignSwitches } from './SignSwitches';
import { TrafficSwitch } from './TrafficSwitch';
import { CITY_TOOL_HELP, settingsNote } from '../utils/cityTools';
import type { SignRules } from '../modules/signs/generated/placeSigns';
import type { TrafficLevel } from '../traffic/levels';

// The CITY tab of the admin panel (docs/mockups/city-tab.html, all A, 2026-12-24): the generator first and big, the hand tools in BUILD_CITY, how the
// map looks in MAP_SETTINGS, and what takes away in CLEAN_UP.

type Tool = keyof typeof CITY_TOOL_HELP;

/** A tool with its ? beside it. */
function ToolRow({ tool, label, half, className = '', disabled, onClick }: { tool: Tool; label?: string; half?: boolean; className?: string; disabled?: boolean; onClick: () => void }) {
  return (
    <div className={`city-tool${half ? ' half' : ''}`}>
      <button type="button" className={`utility-btn ${className}`} disabled={disabled} onClick={onClick}>{label ?? `+ ${tool}`}</button>
      <HelpHint text={CITY_TOOL_HELP[tool]} />
    </div>
  );
}

/** The generator, the focus of the tab. */
export function CityGenButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" className="city-gen-btn" aria-label="+ CITY_GEN" aria-describedby="city-gen-what" onClick={onClick}>
      <span>+ CITY_GEN</span><small id="city-gen-what">Streets, water, bridges and buildings</small>
    </button>
  );
}

interface BuildCityProps {
  onOpen: (tool: 'ADD_NEW_STRUCTURE' | 'COMBINE_STRUCTURES' | 'BLOCK_GEN' | 'DRAW_ROADS' | 'DRAW_WATER' | 'MNG_DISTRICT' | 'CUSTOM_SIGNS') => void;
  planting: boolean; onPlanting: (on: boolean) => void;
  trees: number; onTrees: (trees: number) => void;
  /** How many custom signs there are. */
  signs: number;
}

/** Every tool that puts something on the map by hand. */
export function BuildCity({ onOpen, planting, onPlanting, trees, onTrees, signs }: BuildCityProps) {
  return (
    <GameFolder boxed id="build_city" name="BUILD_CITY" note={planting ? 'PLANTING_TREES: ON' : '8 TOOLS'}>
      <h5>BUILDINGS</h5>
      <ToolRow tool="ADD_NEW_STRUCTURE" onClick={() => onOpen('ADD_NEW_STRUCTURE')} />
      <ToolRow tool="COMBINE_STRUCTURES" onClick={() => onOpen('COMBINE_STRUCTURES')} />
      <ToolRow tool="BLOCK_GEN" onClick={() => onOpen('BLOCK_GEN')} />
      <h5>STREETS AND WATER</h5>
      <ToolRow half tool="DRAW_ROADS" onClick={() => onOpen('DRAW_ROADS')} />
      <ToolRow half tool="DRAW_WATER" onClick={() => onOpen('DRAW_WATER')} />
      <h5>TREES</h5>
      <ToolRow tool="PLANTING_TREES" label={`PLANTING_TREES: ${planting ? 'ON' : 'OFF'}`} className={planting ? 'active' : ''} onClick={() => onPlanting(!planting)} />
      {planting && (
        <label className="city-trees">TREES_PER_CLICK: {trees}
          <input type="range" min="1" max="20" value={trees} onChange={e => onTrees(parseInt(e.target.value))} />
        </label>
      )}
      <h5>DISTRICTS AND SIGNS</h5>
      <ToolRow tool="MNG_DISTRICT" onClick={() => onOpen('MNG_DISTRICT')} />
      <ToolRow tool="CUSTOM_SIGNS" label={`+ CUSTOM_SIGNS (${signs})`} onClick={() => onOpen('CUSTOM_SIGNS')} />
    </GameFolder>
  );
}

/** A setting of the map for everyone, and how it is changed. Until the server has said, what the map starts with. */
interface MapSettingsProps {
  scale: number; onScale: (scale: number) => Promise<unknown>;
  sidewalks?: boolean; onSidewalks: (on: boolean) => void;
  meshLines?: boolean; onMeshLines: (on: boolean) => void;
  signage?: boolean; onSignage: (on: boolean) => void;
  signDensity?: number; onSignDensity: (density: number) => void;
  banners?: SignRules['banners']; onBanners?: (banners: SignRules['banners']) => void;
  moving?: boolean; onMoving?: (moving: boolean) => void;
  lines?: boolean; onLines?: (lines: boolean) => void;
  onArt?: () => void;
  streetLights?: boolean; onStreetLights: (on: boolean) => void;
  lightDensity?: number; onLightDensity?: (density: number) => void;
  glow?: boolean; onGlow?: (on: boolean) => void;
  traffic?: TrafficLevel; onTraffic?: (level: TrafficLevel) => void;
}

function Box({ name, on, onPick, title }: { name: string; on: boolean; onPick: (on: boolean) => void; title?: string }) {
  return <label className="city-box" title={title}><input type="checkbox" checked={on} onChange={e => onPick(e.target.checked)} />{name}</label>;
}

/** The scale of the map, and how it looks. */
export function MapSettings(p: MapSettingsProps) {
  const { sidewalks = true, meshLines = false, signage = false, signDensity = 1, streetLights = true } = p;
  // What is being typed or slid, until APPLY.
  const [typed, setTyped] = useState<string | null>(null), shown = typed ?? p.scale;
  const apply = () => {
    if (typed === null) return;
    const scale = parseFloat(typed);
    void p.onScale(isNaN(scale) ? 5 : scale).then(() => setTyped(null));
  };
  return (
    <GameFolder boxed id="map_settings" name="MAP_SETTINGS" note={settingsNote(p.scale, { SIDEWALKS: sidewalks, SIGNAGE: signage, 'STREET LIGHTS': streetLights, 'MESH LINES': meshLines })}>
      <div className="city-scale">
        <label htmlFor="city-scale">GLOBAL MAP SCALE (FT/UNIT): {shown}</label>
        <div>
          <input id="city-scale" type="range" min="0.1" max="50" step="0.1" value={shown} onChange={e => setTyped(e.target.value)} />
          <input type="number" step="0.1" aria-label="GLOBAL MAP SCALE (FT/UNIT)" value={shown} onChange={e => setTyped(e.target.value)} />
          <button type="button" className="utility-btn" onClick={apply}>APPLY</button>
        </div>
      </div>
      <div className="city-boxes">
        <Box name="SIDEWALKS" on={sidewalks} onPick={p.onSidewalks} />
        <Box name="SIGNAGE" on={signage} onPick={p.onSignage} />
        <Box name="STREET LIGHTS" on={streetLights} onPick={p.onStreetLights} />
        <Box name="MESH LINES" on={meshLines} onPick={p.onMeshLines} title="Show triangle lines on buildings. Turn off to keep only structural edges." />
      </div>
      {signage && (
        <GameFolder id="signs" name="SIGN SETTINGS">
          <label className="city-slide">SIGN_DENSITY: {signDensity.toFixed(1)}
            <input type="range" min="0.5" max="5" step="0.5" value={signDensity} onChange={e => p.onSignDensity(parseFloat(e.target.value))} />
          </label>
          <SignSwitches banners={p.banners} onBanners={p.onBanners} moving={p.moving} onMoving={p.onMoving} lines={p.lines} onLines={p.onLines} onArt={p.onArt} />
        </GameFolder>
      )}
      {streetLights && <LightSettings density={p.lightDensity} onDensity={p.onLightDensity} />}
      {/* The light of the signs and of the street lights alike. */}
      {(signage || streetLights) && <OnOff name="GROUND GLOW" on={p.glow} onPick={p.onGlow} />}
      <TrafficSwitch level={p.traffic} onChange={p.onTraffic} />
    </GameFolder>
  );
}

interface CleanUpProps {
  selecting: boolean; onSelecting: (on: boolean) => void; picked: number; onDeletePicked: () => void;
  onPurgeRoads: () => void; onPurgeWater: () => void; onClearMap: () => void;
  /** The map is being emptied, or another one put up. */
  busy?: boolean;
}

/** What takes things away. Shut at first: nothing here is needed while building. */
export function CleanUp({ selecting, onSelecting, picked, onDeletePicked, onPurgeRoads, onPurgeWater, onClearMap, busy }: CleanUpProps): ReactNode {
  return (
    <GameFolder boxed startShut id="clean_up" name="CLEAN_UP" note={selecting ? `${picked} SELECTED` : ''}>
      <ToolRow tool="BATCH_SELECT_DELETE" label={selecting ? 'CANCEL_SELECTION' : 'BATCH_SELECT_DELETE'} className={selecting ? 'active' : ''} onClick={() => onSelecting(!selecting)} />
      {selecting && <button type="button" className="upload-btn danger-btn" onClick={onDeletePicked}>DELETE_SELECTED ({picked})</button>}
      <ToolRow tool="PURGE_ROADS" label="PURGE_ROADS" className="danger-btn" onClick={onPurgeRoads} />
      <ToolRow tool="PURGE_ALL_WATER" label="PURGE_ALL_WATER" className="danger-btn" onClick={onPurgeWater} />
      <div className="city-last"><ToolRow tool="CLEAR_MAP" label="CLEAR_MAP" className="danger-btn" disabled={busy} onClick={onClearMap} /></div>
    </GameFolder>
  );
}
