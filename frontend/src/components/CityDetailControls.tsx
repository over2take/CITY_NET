import { useState } from 'react';
import { Vector3 } from 'three';
import { alleyDefaults, alleyLabels, type AlleyKind } from '../cityGen/v2/blocks/alleyDetails';
import { campusLabels } from '../cityGen/v2/sites/campusLayouts';
import { campusKeys, OPEN_SPOTS, spotsChosen, type resolveDetails } from '../cityGen/v2/details/detailSettings';
import { OPEN_COURT_KINDS } from '../cityGen/v2/sites/openCourts';
import type { Bounds, CityDetails, OpenSpots } from '../cityGen/types';

type Active = ReturnType<typeof resolveDetails>;
const furnishing = ['OPEN', 'LIGHTS', 'LIGHTS + TREES', 'LIGHTS + TREES + GATEHOUSE'];
const alleyKeys = Object.keys(alleyLabels) as AlleyKind[];

function parkingSummary(active: Active) {
  if (!active.parking) return 'OFF';
  const standalone = active.designs.length > 0;
  const modes = [
    standalone && active.garages && active.garageDensity > 0 && 'GARAGES ' + active.garageDensity + '%',
    active.streetDensity > 0 && 'STREET ' + active.streetDensity + '%',
    active.bays && 'ALLEYS',
    active.courts.includes('garage') && 'GARAGE COURT',
  ].filter(Boolean);
  return modes.length ? 'ON · ' + modes.join(' + ') : 'NO ACTIVE TYPES';
}

function detailSummary(active: Active) {
  return {
    courtSummary: active.courts.join(' + ').toUpperCase() || 'NONE SELECTED',
    campusSummary: active.campuses.map(k => campusLabels[k]).join(' + ') || 'NONE SELECTED',
  };
}

export function CityDetailReview({ active, details }: { active: Active; details: CityDetails }) {
  if (!active.enabled) return null;
  const { campusSummary, courtSummary } = detailSummary(active);
  return <>
    {details.campusLayouts && <p className="city-status">CAMPUSES · {campusSummary}</p>}
    {details.openCourts && <p className="city-status">OPEN COURTS · {courtSummary}</p>}
    <p className="city-status">ALLEYS {active.alleys ? 'ON' : 'OFF'}</p>
    <p className="city-status">PARKING {parkingSummary(active)}</p>
    <p className="city-status">OPEN SPOTS {spotsChosen(details).toUpperCase()}</p>
  </>;
}

export function CityDetailControls({ details, active, updateDetails, genExcludeRoads }: {
  details: CityDetails; active: Active; updateDetails: (patch: CityDetails) => void; genExcludeRoads: boolean;
}) {
  const { enabled: detailsEnabled, alleys: alleysEnabled, parking, infill, courtDetail } = active;
  const { openCourts = false, courtKinds = {}, campusLayouts = false, campusKinds = {} } = details;
  const { campusSummary, courtSummary } = detailSummary(active);
  const alleyDetails = details.alleyDetails ?? alleyDefaults;
  const activeDetails = alleyKeys.filter(k => alleyDetails[k]).length;
  const parkingStatus = parkingSummary(active);
  return (
    <details open>
      <summary>METROPOLIS DETAILS
        {detailsEnabled
          ? <span className="detail-status">ALLEYS {alleysEnabled ? 'ON' : 'OFF'} · PARKING {parking ? 'ON' : 'OFF'} · COURTS {openCourts ? 'ON' : 'OFF'}</span>
          : <span>INACTIVE</span>}
      </summary>
      {detailsEnabled ? <>
        <button
          className={`utility-btn ${alleysEnabled ? 'active' : ''}`}
          style={{marginTop: '8px', width: '100%'}}
          aria-pressed={alleysEnabled}
          title="Add paved service lanes between rows of buildings where space permits."
          onClick={() => updateDetails({ alleysEnabled: !alleysEnabled })}
        >ALLEYS: {alleysEnabled ? 'ON' : 'OFF'}</button>
        {!alleysEnabled && <p className="city-hint">Street rows and alley details are paused. Open courts remain available.</p>}
        {alleysEnabled && <details className="court-presets">
          <summary>ALLEY DETAILS <span className="detail-status">{activeDetails && alleyDetails.density
            ? activeDetails + ' / ' + alleyKeys.length + ' · ' + alleyDetails.density + '%' : 'OFF'}</span></summary>
          <div>{alleyKeys.map(k => (
            <label key={k}>
              <input type="checkbox" checked={alleyDetails[k]}
                onChange={e => updateDetails({ alleyDetails: { ...alleyDetails, [k]: e.target.checked } })} />
              {alleyLabels[k].toUpperCase()}
            </label>
          ))}</div>
          <label>DETAIL DENSITY · {alleyDetails.density}%
            <input type="range" min="0" max="100" step="5" value={alleyDetails.density}
              disabled={!activeDetails} style={{ minWidth: 0, flex: 1, accentColor: 'var(--green)' }}
              onChange={e => updateDetails({ alleyDetails: { ...alleyDetails, density: Number(e.target.value) } })} />
          </label>
          <p className="city-hint">Alleys enable street rows. Rows accept Residential, Storefront and Workshop models. Paint and props work with Parking off. Props need clear space behind buildings. Regenerate to apply changes.</p>
        </details>}
        <button
          className={`utility-btn ${parking ? 'active' : ''}`}
          style={{marginTop: '8px', width: '100%'}}
          aria-pressed={parking}
          title={alleysEnabled ? 'Add parking beside alleys and in open areas facing streets.' : 'Add parking in open areas facing streets.'}
          onClick={() => updateDetails({ parkingEnabled: !parking })}
        >PARKING: {parking ? 'ON' : 'OFF'}</button>
        {parking && <details className="court-presets" open>
          <summary>PARKING OPTIONS <span className="detail-status">{parkingStatus}</span></summary>
          <div>
            <label>
              <input type="checkbox" checked={active.street}
                onChange={e => updateDetails({ streetLots: e.target.checked })} />
              STREET PARKING LOTS
            </label>
            {active.street && <>
              <label className="city-density">
                STREET LOT DENSITY · {active.streetDensity}%
                <input type="range" min="0" max="100" step="5" value={active.streetDensity}
                  onChange={e => updateDetails({ surfaceParkingDensity: Number(e.target.value) })} />
              </label>
              <p className="city-hint">0% skips street lots. 100% checks every block for space.</p>
            </>}
            <label>
              <input type="checkbox" disabled={!alleysEnabled} checked={active.bays}
                onChange={e => updateDetails({ alleyBays: e.target.checked })} />
              ALLEY PARKING
            </label>
            {!alleysEnabled && <p className="city-hint">Turn on Alleys for parking behind buildings. Street lots work independently.</p>}
            <label>
              <input type="checkbox" checked={active.garages}
                onChange={e => updateDetails({ parkingGarages: e.target.checked })} />
              PARKING GARAGES
            </label>
            {active.garages && <>
              <label className="city-density">
                GARAGE DENSITY · {active.garageDensity}%
                <input type="range" min="0" max="100" step="5" value={active.garageDensity}
                  aria-describedby="garage-density-help"
                  onChange={e => updateDetails({ garageDensity: Number(e.target.value) })} />
              </label>
              <p className="city-hint" id="garage-density-help">
                Standalone garages work with Open Courts off. 0% skips them. Higher density reserves more sites before buildings fill the block.
                Garage Court ignores this slider.
              </p>
            </>}
          </div>
          {parkingStatus === 'NO ACTIVE TYPES' && <p className="city-status">No parking will generate with these settings.</p>}
        </details>}
        <button
          className={`utility-btn ${openCourts ? 'active' : ''}`}
          style={{marginTop: '8px', width: '100%'}}
          aria-pressed={openCourts}
          onClick={() => updateDetails({ openCourts: !openCourts })}
        >OPEN COURTS: {openCourts ? 'ON' : 'OFF'}</button>
        {openCourts && <details className="court-presets" open>
          <summary>OPEN COURT LAYOUTS <span className="detail-status">{courtSummary}</span></summary>
          <div>
            {OPEN_COURT_KINDS.map(kind => {
              const disabled = kind === 'garage' && !active.garages;
              return <label key={kind}>
                <input type="checkbox" disabled={disabled} checked={!disabled && courtKinds[kind] !== false}
                  onChange={e => updateDetails({ courtKinds: { ...courtKinds, [kind]: e.target.checked } })} />
                {kind.toUpperCase()} COURT
              </label>;
            })}
          </div>
          {!active.garages && <p className="city-hint">{parking
            ? 'Turn on Parking garages in Parking options to enable Garage Court.'
            : 'Turn on Parking to enable Garage Court.'}</p>}
          <p className="city-hint">Open courts can replace street rows. Courts accept Residential and Storefront models. Market Court also accepts Civic models.</p>
          {!active.courts.length && <p className="city-status">No active court layouts. Select one to generate courts.</p>}
        </details>}
        <button type="button" className={`utility-btn ${campusLayouts ? 'active' : ''}`}
          style={{marginTop: '8px', width: '100%'}} aria-pressed={campusLayouts}
          onClick={() => updateDetails({ campusLayouts: !campusLayouts })}
        >CORPORATE CAMPUSES: {campusLayouts ? 'ON' : 'OFF'}</button>
        {campusLayouts && <details className="court-presets" open>
          <summary>CAMPUS LAYOUTS <span className="detail-status">{campusSummary}</span></summary>
          <div>{campusKeys.map(kind => (
            <label key={kind}>
              <input type="checkbox" checked={campusKinds[kind] !== false}
                onChange={e => updateDetails({ campusKinds: { ...campusKinds, [kind]: e.target.checked } })} />
              {campusLabels[kind].toUpperCase()}
            </label>
          ))}</div>
          <p className="city-hint">Campus layouts replace some standard sites, leaving fewer sites for infill. Campuses accept Headquarters, Office, Storefront and Service building models.</p>
          {!active.campuses.length && <p className="city-status">No active campus layouts. Select one to generate campuses.</p>}
        </details>}
        <details className="court-presets" open>
          <summary>CORPORATE COURTS &amp; INFILL <span className="detail-status">{furnishing[courtDetail]} · INFILL {infill || 'OFF'}</span></summary>
          <fieldset className="court-presets">
            <legend>CORPORATE COURTS</legend>
            <div>
              {furnishing.map((label, index) => (
                <label key={label}>
                  <input type="radio" name="corporate-court" checked={courtDetail === index}
                    onChange={() => updateDetails({ courtDetail: index })} />
                  {label}
                </label>
              ))}
            </div>
            <p className="city-hint">Applies to standard corporate plazas and eligible campus terraces, independently of Open Courts.</p>
          </fieldset>
          <label style={{display: 'block', marginTop: '10px', fontSize: '0.7rem'}}>
            CAMPUS INFILL · {infill ? 'UP TO ' + infill : 'OFF'}
            <input type="range" min="0" max="3" step="1" value={infill}
              style={{width: '100%', accentColor: 'var(--green)'}}
              onChange={e => updateDetails({ campusInfill: Number(e.target.value) })} />
            Standard corporate sites only. Campus layouts can reduce available space.
          </label>
        </details>
        <div id="open-spots" style={{fontSize: '0.7rem', marginTop: '10px'}}>OPEN SPOTS</div>
        <div className="button-group" role="group" aria-labelledby="open-spots" style={{marginTop: '5px', display: 'flex', flexWrap: 'wrap', gap: '4px'}}>
          {(Object.keys(OPEN_SPOTS) as OpenSpots[]).map(share => (
            <button key={share} type="button" className={spotsChosen(details) === share ? 'active' : ''} style={{flex: '1 1 60px', minWidth: '60px'}}
              aria-pressed={spotsChosen(details) === share} onClick={() => updateDetails({ openSpots: share })}>{share.toUpperCase()}</button>
          ))}
        </div>
        <p className="city-hint">What is left empty on the blocks gets landing pads, food courts, ball courts, container homes, tanks, holo globes and unfinished towers, by the type of block.</p>
        <p className="city-hint">Assign roles in + COMBINE_STRUCTURES. Placement depends on fit. Density controls attempts.</p>
      </> : <p className="city-hint">Metropolis details require MIXED zoning and roads. Your choices are retained. {genExcludeRoads && 'Turn off EXCLUDE_ROADS below.'}</p>}
    </details>
  );
}

/** Keep the map bounds as the only committed selection. A draft allows
 * clearing the number while typing without losing the other dimension. */
export function RectangleSize({ bounds, onChange, lookingAround = false }: {
  /** The map is being looked around, so a drag moves it. */
  lookingAround?: boolean;
  bounds: Bounds; onChange: (next: { min: Vector3; max: Vector3 }) => void;
}) {
  const [draft, setDraft] = useState<{ axis: 'x' | 'z'; text: string }>();
  const { min, max } = bounds;
  const invalid = draft && (!Number.isFinite(+draft.text) || +draft.text < 1 || +draft.text > 1000);
  return <div className="city-size">
    {(['x', 'z'] as const).map(axis => (
      <label key={axis}>{axis === 'x' ? 'WIDTH' : 'DEPTH'}
        <input type="number" min="1" max="1000" step="any" required aria-invalid={draft?.axis === axis && !!invalid}
          value={draft?.axis === axis ? draft.text : +Math.abs(max[axis] - min[axis]).toFixed(2)}
          onBlur={() => setDraft(undefined)}
          onChange={e => {
            const size = e.target.valueAsNumber;
            setDraft({ axis, text: e.target.value });
            if (!Number.isFinite(size) || size < 1 || size > 1000) return;
            const mid = (min[axis] + max[axis]) / 2;
            const next = { min: new Vector3(min.x, 0, min.z), max: new Vector3(max.x, 0, max.z) };
            next.min[axis] = mid - size / 2;
            next.max[axis] = mid + size / 2;
            onChange(next);
          }} />
      </label>
    ))}
    <span className="city-hint" role={invalid ? 'alert' : undefined}>{invalid
      ? 'Enter 1–1,000 units. The map keeps the last valid size.'
      : 'Editing keeps the center fixed. ' + (lookingAround ? 'NEW_AREA picks another place.' : 'Drag again to move the rectangle.')}</span>
  </div>;
}
