import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Vector3 } from 'three';
import { CityBlocksPage } from './CityBlocksPage';
import { Choice, OnOffChoice, SettingRow } from './CityMenuRow';
import { CityRampTicks } from './CityRampTicks';
import { CityResults } from './CityResults';
import { HelpHint } from './HelpHint';
import { areaPoints } from '../utils/cityArea';
import { areaNote, CITY_SETTING_HELP, cityPages, hasBlocks, LAYOUT_GROUPS, NEIGHBORHOODS, neighborhoodsNote, rampsNote, WATERS, type CityPage, type Neighborhoods } from '../utils/cityMenu';
import type { LayoutType, OverpassDensity, RoundaboutDensity, SectionType, WaterType } from '../cityGen';
import type { resolveDetails } from '../cityGen/v2/details/detailSettings';
import type { PlacementRow } from '../cityGen/v2/details/placementReport';
import type { Bounds, CityDetails } from '../cityGen/types';
import type { Shape } from '../utils/rampShapes';
import type { CameraTarget } from '../types';

// CITY_GENERATOR (docs/mockups/city-menu.html, all A, 2026-12-25): its settings on short pages, and under them, always in the same place, the size and
// seed of what is made next and the buttons that make it. The panel keeps the settings; this only draws them.

const upper = (word: string) => word.toUpperCase();
const DENSITIES: OverpassDensity[] = ['off', 'sparse', 'normal', 'heavy'], ROUNDS: RoundaboutDensity[] = ['off', 'sparse', 'normal'];
const ZONES: SectionType[] = ['MIXED', 'CORPO', 'URBAN', 'SLUMS', 'INDUSTRIAL'];

/** The map's own area is the only one kept. What is being typed can be emptied without losing the other side. */
function RectangleSize({ bounds, onChange }: { bounds: Bounds; onChange: (next: { min: Vector3; max: Vector3 }) => void }) {
  const [draft, setDraft] = useState<{ axis: 'x' | 'z'; text: string }>();
  const { min, max } = bounds;
  const fits = (size: number) => Number.isFinite(size) && size >= 1 && size <= 1000;
  const wrong = draft && (!draft.text || !fits(+draft.text));
  const box = (axis: 'x' | 'z', name: string) => (
    <label>
      <input type="number" min="1" max="1000" step="any" required aria-label={name} aria-invalid={draft?.axis === axis && !!wrong}
        value={draft?.axis === axis ? draft.text : +Math.abs(max[axis] - min[axis]).toFixed(2)}
        onBlur={() => setDraft(undefined)}
        onChange={e => {
          const size = e.target.valueAsNumber;
          setDraft({ axis, text: e.target.value });
          if (!fits(size)) return;
          const mid = (min[axis] + max[axis]) / 2;
          const next = { min: new Vector3(min.x, 0, min.z), max: new Vector3(max.x, 0, max.z) };
          next.min[axis] = mid - size / 2;
          next.max[axis] = mid + size / 2;
          onChange(next);
        }} />
      <span>{name}</span>
    </label>
  );
  return <>
    <div className="city-size">{box('x', 'WIDTH')}<b aria-hidden="true">×</b>{box('z', 'DEPTH')}</div>
    {wrong && <p className="city-hint" role="alert">Enter 1 to 1,000. The map keeps the last size that fits.</p>}
  </>;
}

export interface CityGeneratorProps {
  layout: LayoutType; onLayout: (layout: LayoutType) => void;
  zoning: SectionType; onZoning: (zone: SectionType) => void;
  mode: 'rect' | 'draw'; onMode: (mode: 'rect' | 'draw') => void;
  bounds: Bounds | null | undefined; onBounds: (bounds: { min: Vector3; max: Vector3 }) => void;
  trail: readonly { x: number; z: number }[]; onClearTrail: () => void;
  seed: string; onSeed: (seed: string) => void; lastSeed?: string;
  roads: boolean; onRoads: (on: boolean) => void;
  neighborhoods: Neighborhoods; onNeighborhoods: (amount: Neighborhoods) => void;
  bridges: OverpassDensity; onBridges: (density: OverpassDensity) => void;
  overpasses: boolean; onOverpasses: (on: boolean) => void;
  /** The shapes the ramps of its highway may have. */
  ramps: readonly Shape[]; onRamps: (shapes: Shape[]) => void;
  roundabouts: RoundaboutDensity; onRoundabouts: (density: RoundaboutDensity) => void;
  water: WaterType; onWater: (water: WaterType) => void;
  ponds: boolean; onPonds: (on: boolean) => void;
  details: CityDetails; active: ReturnType<typeof resolveDetails>; updateDetails: (patch: CityDetails) => void;
  report?: { rows: PlacementRow[]; seed: number }; onLocate: (target: CameraTarget) => void;
  /** What it is doing or did, one line each, and what went wrong with the last. */
  steps: string[]; failure?: string; busy: boolean;
  /** Something was changed since the last city. */
  changed: boolean;
  lookingAround: boolean; onLookAround: (on: boolean) => void;
  onUndo: () => void; undoing: boolean;
  onGenerate: () => void; onRegenerate: () => void; onClose: () => void;
}

function PlanPage(p: CityGeneratorProps) {
  return <>
    <SettingRow name="LAYOUT" tall field>
      <select aria-label="LAYOUT" value={p.layout} onChange={e => p.onLayout(e.target.value as LayoutType)}>
        {LAYOUT_GROUPS.map(({ label, options }) => (
          <optgroup key={label} label={label}>{options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}</optgroup>
        ))}
      </select>
    </SettingRow>
    <SettingRow name="ZONING" tall><Choice className="wide" of={ZONES} value={p.zoning} onChange={p.onZoning} /></SettingRow>
    <SettingRow name="AREA" tall>
      <Choice className="full" of={['rect', 'draw']} value={p.mode} says={m => m === 'rect' ? 'DRAG_RECT' : 'DRAW_AREA'} onChange={p.onMode} />
      {p.mode === 'draw'
        ? (p.trail.length > 2
          ? <div className="city-drawn"><span>{p.trail.length} POINTS DRAWN</span><button type="button" className="utility-btn" onClick={p.onClearTrail}>CLEAR_BOUNDARY</button></div>
          : <p className="city-hint">Hold the left button and draw the area on the map.</p>)
        : (p.bounds ? <RectangleSize bounds={p.bounds} onChange={p.onBounds} /> : <p className="city-hint">Hold the left button and drag on the map.</p>)}
    </SettingRow>
    <SettingRow name="SEED" tall field>
      <div className="city-seed">
        <input aria-label="SEED" value={p.seed} placeholder="RANDOM" onChange={e => p.onSeed(e.target.value)} />
        <button type="button" className="utility-btn" title="CLEAR SEED" onClick={() => p.onSeed('')}>🗑</button>
      </div>
      {p.lastSeed && <small>LAST: <button type="button" className="city-last-seed" title="REUSE THIS SEED" onClick={() => p.onSeed(String(p.lastSeed))}>{p.lastSeed}</button></small>}
    </SettingRow>
  </>;
}

function StreetsPage(p: CityGeneratorProps) {
  const [open, setOpen] = useState(false), raised = p.overpasses && p.roads;
  return <>
    <SettingRow name="ROADS"><OnOffChoice on={p.roads} onChange={p.onRoads} /></SettingRow>
    {hasBlocks(p.layout) && <SettingRow name="NEIGHBORHOODS" note={neighborhoodsNote(p.neighborhoods, areaPoints(p.mode, p.bounds, p.trail))}>
      <Choice of={NEIGHBORHOODS} value={p.neighborhoods} says={upper} onChange={p.onNeighborhoods} />
    </SettingRow>}
    <SettingRow name="BRIDGES"><Choice of={DENSITIES} value={p.bridges} says={upper} disabled={!p.roads} onChange={p.onBridges} /></SettingRow>
    {hasBlocks(p.layout) && <SettingRow name="OVERPASSES" note={raised ? rampsNote(p.ramps) : undefined} open={open} onOpen={() => setOpen(!open)}
      more={raised && <CityRampTicks shapes={p.ramps} onChange={p.onRamps} />}>
      <OnOffChoice on={p.overpasses} disabled={!p.roads} onChange={p.onOverpasses} />
    </SettingRow>}
    <SettingRow name="ROUNDABOUTS"><Choice of={ROUNDS} value={p.roundabouts} says={upper} disabled={!p.roads} onChange={p.onRoundabouts} /></SettingRow>
    <SettingRow name="WATER"><Choice of={WATERS} value={p.water} onChange={p.onWater} /></SettingRow>
    <SettingRow name="PARK_PONDS"><OnOffChoice on={p.ponds} onChange={p.onPonds} /></SettingRow>
  </>;
}

/** What it is doing now, line by line, kept at its end; and where it stopped, if it did. */
function Steps({ steps, failure }: { steps: string[]; failure?: string }) {
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => { if (list.current) list.current.scrollTop = list.current.scrollHeight; }, [steps, failure]);
  return (
    <div ref={list} className="city-steps" role={failure ? 'alert' : 'status'} aria-label="City generation">
      {steps.map((label, i) => i < steps.length - 1 ? <div key={label}>✓ {label}</div>
        : failure ? <div key={label} className="failed">FAILED · {label} — {failure}</div> : <div key={label}>… {label}</div>)}
    </div>
  );
}

export function CityGenerator(props: CityGeneratorProps) {
  const { layout, mode, bounds, trail, seed, water, report, busy, steps, failure, changed, lookingAround } = props;
  const [picked, setPicked] = useState<CityPage>('PLAN');
  // A city made goes to RESULT by itself, and back to the page it was made from once that is undone.
  const [atResult, setAtResult] = useState(false);
  const [seen, setSeen] = useState(report);
  if (seen !== report) {
    setSeen(report);
    if (report) setAtResult(true);
  }
  const pages = cityPages(layout);
  const page = atResult && (report || busy) ? 'RESULT' : pages.includes(picked) ? picked : 'PLAN';
  const show = (to: CityPage) => { setAtResult(to === 'RESULT'); if (to !== 'RESULT') setPicked(to); };
  const hasArea = !!areaPoints(mode, bounds, trail);

  const body: Record<CityPage, () => ReactNode> = {
    PLAN: () => <PlanPage {...props} />,
    STREETS: () => <StreetsPage {...props} />,
    BLOCKS: () => <CityBlocksPage details={props.details} active={props.active} updateDetails={props.updateDetails}
      zoned={props.zoning === 'MIXED'} roads={props.roads} onZoned={() => props.onZoning('MIXED')} onRoads={() => props.onRoads(true)} />,
    RESULT: () => <CityResults report={report} onLocate={props.onLocate} />,
  };

  return (
    <div className="city-menu">
      <header><h3>CITY_GENERATOR</h3><button type="button" onClick={props.onClose} className="close-btn">X</button></header>
      <div className="city-tabs" role="tablist" aria-label="CITY_GENERATOR">
        {pages.map(name => (
          <button key={name} type="button" role="tab" aria-selected={page === name} aria-controls="city-page" onClick={() => show(name)}
            disabled={name === 'RESULT' && page !== name && !report} title={name === 'RESULT' && !report ? 'WHAT A METROPOLIS CITY GOT, ONCE ONE IS MADE' : undefined}>{name}</button>
        ))}
      </div>
      <div className="city-page" id="city-page" role="tabpanel" aria-label={page} key={page}>{body[page]()}</div>
      <div className="city-foot">
        {steps.length > 0 && (busy || failure) && <Steps steps={steps} failure={failure} />}
        <p className="city-status">
          <span role="status">{changed ? 'CHANGES PENDING · REGENERATE TO SEE THEM'
            : [areaNote(mode, bounds, trail.length), layout, water === 'NONE' ? 'DRY' : water, `SEED ${seed.trim() || 'RANDOM'}`].join(' · ')}</span>
          <HelpHint text={CITY_SETTING_HELP.GENERATE} />
        </p>
        <div className="city-pair">
          <button type="button" className="utility-btn" disabled={!hasArea} onClick={() => props.onLookAround(!lookingAround)}
            title={lookingAround ? 'LOOK STRAIGHT DOWN AGAIN AND PICK ANOTHER AREA' : 'MOVE AND TURN THE MAP, WITH THE AREA KEPT'}>{lookingAround ? 'NEW_AREA' : 'LOOK_AROUND'}</button>
          <button type="button" className="utility-btn" disabled={props.undoing || busy} title="UNDO LAST SAVED CHANGE" onClick={props.onUndo}>⟲ UNDO</button>
          <button type="button" className="upload-btn" disabled={busy} onClick={props.onGenerate}>GENERATE_CITY_GRID</button>
          <button type="button" className="upload-btn city-replace" disabled={busy} title="CLEAR THE PREVIOUS GENERATION HERE, THEN BUILD AFRESH" onClick={props.onRegenerate}>REGENERATE</button>
        </div>
      </div>
    </div>
  );
}
