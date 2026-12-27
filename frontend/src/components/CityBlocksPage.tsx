import { useState, type ReactNode } from 'react';
import { alleyDefaults, alleyLabels } from '../cityGen/v2/blocks/alleyDetails';
import { campusLabels } from '../cityGen/v2/sites/campusLayouts';
import { campusKeys, OPEN_SPOTS, spotsChosen, type resolveDetails } from '../cityGen/v2/details/detailSettings';
import { OPEN_COURT_KINDS } from '../cityGen/v2/sites/openCourts';
import { ALLEY_KINDS, settingNotes, TERRACE_KINDS, type CitySetting } from '../utils/cityMenu';
import { Choice, OnOffChoice, SettingRow } from './CityMenuRow';
import type { CityDetails, OpenSpots } from '../cityGen/types';

function Tick({ label, checked, disabled, onChange }: { label: string; checked: boolean; disabled?: boolean; onChange: (on: boolean) => void }) {
  return <label className="city-tick"><input type="checkbox" checked={checked} disabled={disabled} onChange={e => onChange(e.target.checked)} />{label}</label>;
}

function Share({ label, value, disabled, onChange }: { label: string; value: number; disabled?: boolean; onChange: (share: number) => void }) {
  return (
    <label className="city-share">{label} · {value}%
      <input type="range" min="0" max="100" step="5" value={value} disabled={disabled} onChange={e => onChange(Number(e.target.value))} />
    </label>
  );
}

/** CITY_GENERATOR's BLOCKS page: what goes on the blocks of a METROPOLIS city. The cog of a setting opens under it, one at a time. */
export function CityBlocksPage({ details, active, updateDetails, zoned, roads, onZoned, onRoads }: {
  details: CityDetails; active: ReturnType<typeof resolveDetails>; updateDetails: (patch: CityDetails) => void;
  /** MIXED zoning and roads, which all of these need, and what turns each on. */
  zoned: boolean; roads: boolean; onZoned: () => void; onRoads: () => void;
}) {
  const [open, setOpen] = useState<CitySetting>();
  if (!active.enabled) return <>
    <p className="city-hint">These need MIXED zoning and roads. Your choices are kept.</p>
    {!zoned && <button type="button" className="utility-btn" onClick={onZoned}>SET ZONING TO MIXED</button>}
    {!roads && <button type="button" className="utility-btn" onClick={onRoads}>TURN ROADS ON</button>}
  </>;

  const { alleys, parking } = active;
  const { openCourts = false, courtKinds = {}, campusLayouts = false, campusKinds = {} } = details;
  const alleyDetails = details.alleyDetails ?? alleyDefaults;
  const cog = (name: CitySetting, more: ReactNode) => ({ name, more, open: open === name, onOpen: () => setOpen(open === name ? undefined : name) });

  return <>
    <SettingRow note={alleys ? settingNotes.ALLEYS(details) : undefined} {...cog('ALLEYS', alleys && <>
      {ALLEY_KINDS.map(kind => <Tick key={kind} label={alleyLabels[kind].toUpperCase()} checked={alleyDetails[kind]}
        onChange={on => updateDetails({ alleyDetails: { ...alleyDetails, [kind]: on } })} />)}
      <Share label="DETAIL DENSITY" value={alleyDetails.density} disabled={!ALLEY_KINDS.some(kind => alleyDetails[kind])}
        onChange={density => updateDetails({ alleyDetails: { ...alleyDetails, density } })} />
    </>)}>
      <OnOffChoice on={alleys} onChange={on => updateDetails({ alleysEnabled: on })} />
    </SettingRow>

    <SettingRow note={parking ? settingNotes.PARKING(active) : undefined} {...cog('PARKING', parking && <>
      <Tick label="STREET LOTS" checked={active.street} onChange={on => updateDetails({ streetLots: on })} />
      {active.street && <Share label="STREET LOT DENSITY" value={active.streetDensity} onChange={share => updateDetails({ surfaceParkingDensity: share })} />}
      <Tick label="ALLEY PARKING" checked={active.bays} disabled={!alleys} onChange={on => updateDetails({ alleyBays: on })} />
      {!alleys && <p className="city-hint">ALLEY PARKING needs ALLEYS.</p>}
      <Tick label="GARAGES" checked={active.garages} onChange={on => updateDetails({ parkingGarages: on })} />
      {active.garages && <>
        <Share label="GARAGE DENSITY" value={active.garageDensity} onChange={share => updateDetails({ garageDensity: share })} />
        <p className="city-hint">For garages that stand alone. A GARAGE COURT doesn't go by it.</p>
      </>}
    </>)}>
      <OnOffChoice on={parking} onChange={on => updateDetails({ parkingEnabled: on })} />
    </SettingRow>

    <SettingRow note={openCourts ? settingNotes.OPEN_COURTS(active) : undefined} {...cog('OPEN_COURTS', openCourts && <>
      {OPEN_COURT_KINDS.map(kind => {
        const off = kind === 'garage' && !active.garages;
        return <Tick key={kind} label={`${kind.toUpperCase()} COURT`} disabled={off} checked={!off && courtKinds[kind] !== false}
          onChange={on => updateDetails({ courtKinds: { ...courtKinds, [kind]: on } })} />;
      })}
      {!active.garages && <p className="city-hint">GARAGE COURT needs PARKING with GARAGES.</p>}
    </>)}>
      <OnOffChoice on={openCourts} onChange={on => updateDetails({ openCourts: on })} />
    </SettingRow>

    <SettingRow note={campusLayouts ? settingNotes.CAMPUSES(active) : undefined} {...cog('CAMPUSES', campusLayouts && <>
      {campusKeys.map(kind => <Tick key={kind} label={campusLabels[kind].toUpperCase()} checked={campusKinds[kind] !== false}
        onChange={on => updateDetails({ campusKinds: { ...campusKinds, [kind]: on } })} />)}
    </>)}>
      <OnOffChoice on={campusLayouts} onChange={on => updateDetails({ campusLayouts: on })} />
    </SettingRow>

    <SettingRow note={TERRACE_KINDS[active.courtDetail]} {...cog('TERRACES', TERRACE_KINDS.map((kind, i) => (
      <label key={kind} className="city-tick">
        <input type="radio" name="city-terraces" checked={active.courtDetail === i} onChange={() => updateDetails({ courtDetail: i })} />{kind}
      </label>
    )))} />

    <SettingRow name="INFILL">
      <Choice of={['0', '1', '2', '3']} value={String(active.infill)} says={n => n === '0' ? 'OFF' : n} onChange={n => updateDetails({ campusInfill: Number(n) })} />
    </SettingRow>

    <SettingRow name="OPEN_SPOTS">
      <Choice of={Object.keys(OPEN_SPOTS) as OpenSpots[]} value={spotsChosen(details)} says={share => share.toUpperCase()} onChange={share => updateDetails({ openSpots: share })} />
    </SettingRow>
  </>;
}
