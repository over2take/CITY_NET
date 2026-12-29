import React from 'react';
import type { Definition } from '../sheets/systemsApi';
import type { Increase } from '../sheets/choices';
import { leftOutNames, statsToLeaveOut, trainable, withLeftOut } from '../sheets/increaseTrains';
import { HINTS } from '../sheets/builderHelp';
import { FieldName } from './HelpHint';
import { NamedPicks } from './NamedPicks';

const small: React.CSSProperties = { fontSize: 10, letterSpacing: 2, opacity: 0.75 };
const row: React.CSSProperties = { display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' };

/**
 * BUT NOT and ALSO TRAINS, two more rows of an INCREASE (IncreaseRows; 2026-12-29, approved mockup docs/mockups/spells-attacks-rerolls.html,
 * part 6): the stats it leaves out, and the group whose stat tied to the one raised is held at a rank with it. ALSO TRAINS only where the game
 * has such a group.
 */
export function IncreaseMore({ definition, inc, onChange, input }: { definition: Definition; inc: Increase; onChange: (next: Increase) => void; input: React.CSSProperties }) {
  const groups = trainable(definition);
  const now = inc.trains ? groups.find((g) => g.id === inc.trains!.group) : undefined;
  return (
    <>
      <FieldName beside hint={HINTS['choices.increaseNot']} style={small}>BUT NOT</FieldName>
      <NamedPicks one="stat" label="But not" named={leftOutNames(definition, inc)} most={statsToLeaveOut(definition, inc, '').shown.length + (inc.not?.length ?? 0) - 1}
        found={(find) => statsToLeaveOut(definition, inc, find)} onName={(id) => onChange(withLeftOut(inc, id, true))} onDrop={(id) => onChange(withLeftOut(inc, id, false))} input={input} />
      {(groups.length > 0 || inc.trains) && <>
        <FieldName beside hint={HINTS['choices.increaseTrains']} style={small}>ALSO TRAINS</FieldName>
        <span role="group" aria-label="Also trains" style={row}>
          <select aria-label="What it also trains" value={inc.trains?.group ?? ''} style={input}
            onChange={(e) => onChange({ ...inc, trains: e.target.value ? { group: e.target.value, step: 1 } : undefined })}>
            <option value="">NOTHING</option>
            {inc.trains && !now && <option value={inc.trains.group}>{inc.trains.group}</option>}
            {groups.map((g) => <option key={g.id} value={g.id}>THE {g.label} TIED TO IT</option>)}
          </select>
          {inc.trains && <>
            <span style={small}>TO</span>
            <select aria-label="To what rank" value={inc.trains.step} style={input} onChange={(e) => onChange({ ...inc, trains: { group: inc.trains!.group, step: Number(e.target.value) } })}>
              {!now?.ranks[inc.trains.step - 1] && <option value={inc.trains.step}>RANK {inc.trains.step}</option>}
              {(now?.ranks ?? []).map((r, i) => <option key={r} value={i + 1}>{r}</option>)}
            </select>
          </>}
        </span>
      </>}
    </>
  );
}
