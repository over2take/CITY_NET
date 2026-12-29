import type { Definition } from '../sheets/systemsApi';
import type { Listed, ConditionPatch } from '../sheets/conditions';
import { changesOffered, fromNamed, hitRoll, MOST, newOnThem, newTurnsOn, rollsWith, toComeFrom, withFrom, withTurnsOnChange } from '../sheets/conditionChanges';
import { HINTS } from '../sheets/builderHelp';
import { FieldName } from './HelpHint';
import { NamedPicks } from './NamedPicks';
import { WholeBox } from './WholeBox';
import { boxStyle, btn, input, row, small, why } from './conditionStyles';

// CONDITIONS' TURNS ON, ON THEM and ONLY FROM (approved mockup docs/mockups/spells-attacks-rerolls.html, parts 10 and 12, 2026-12-29),
// each a row of the condition's grid, there only where the game has something for it: a roll with changes, one ROLLED BY HIT, a hit
// this condition makes critical. What they read and write is sheets/conditionChanges.ts.

type Set = (patch: ConditionPatch) => void;
const stack: React.CSSProperties = { display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 };
const cross: React.CSSProperties = { ...btn, padding: '2px 7px', color: 'var(--danger)', borderColor: 'var(--danger)' };
const said: React.CSSProperties = { ...why, fontSize: 11 };

/** FROM a step, on a condition with a number. */
function From({ c, label, from, onChange }: { c: Listed; label: string; from: number | undefined; onChange: (from: number) => void }) {
  if (c.ends !== 'number') return null;
  const most = c.number?.most ?? 1;
  return <><span style={said}>from</span><WholeBox label={`${label} from`} width={44} value={from ?? 1} style={boxStyle} onChange={(n) => onChange(Math.max(1, Math.min(most, n)))} /></>;
}

function Change({ label, offered, value, onChange }: { label: string; offered: { id: string; label: string }[]; value: string; onChange: (id: string) => void }) {
  return (
    <select aria-label={label} value={value} style={input} onChange={(e) => onChange(e.target.value)}>
      {!offered.some((o) => o.id === value) && <option value={value}>{value.toUpperCase()} (NOT THERE)</option>}
      {offered.map((o) => <option key={o.id} value={o.id}>{o.label.toUpperCase()}</option>)}
    </select>
  );
}

export function TurnsOnRow({ c, definition, set }: { c: Listed; definition: Definition; set: Set }) {
  const offered = changesOffered(definition);
  const rows = c.turns_on ?? [];
  const add = newTurnsOn(definition);
  if (!add && !rows.length) return null;
  const put = (i: number, next: (typeof rows)[number]) => set({ turns_on: rows.map((r, j) => (j === i ? next : r)) });
  return <>
    <FieldName beside hint={HINTS['conditions.turnsOn']} style={small}>TURNS ON</FieldName>
    <div role="group" aria-label="Turns on" style={stack}>
      {rows.map((t, i) => {
        const label = `Turns on ${i + 1}`;
        const rolls = rollsWith(definition, t.change);
        const left = rolls.filter((r) => !t.rolls.includes(r.id));
        return (
          <div key={i} role="group" aria-label={label} style={row}>
            <Change label={`${label} change`} offered={offered} value={t.change} onChange={(id) => put(i, withTurnsOnChange(definition, t, id))} />
            <span style={said}>on</span>
            {t.rolls.map((id) => {
              const name = rolls.find((r) => r.id === id)?.label ?? id;
              return (
                <span key={id} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, border: '1px solid var(--dark-green)', padding: '1px 3px 1px 7px', fontSize: 11 }}>{name.toUpperCase()}
                  <button type="button" className="utility-btn" aria-label={`Take off ${name}`} style={{ ...cross, padding: '0 5px' }} onClick={() => put(i, { ...t, rolls: t.rolls.filter((x) => x !== id) })}>×</button>
                </span>
              );
            })}
            {left.length > 0 && (
              <select aria-label={`${label} add a roll`} value="" style={{ ...input, borderStyle: 'dashed' }} onChange={(e) => { if (e.target.value) put(i, { ...t, rolls: [...t.rolls, e.target.value] }); }}>
                <option value="">+ ROLL</option>
                {left.map((r) => <option key={r.id} value={r.id}>{r.label.toUpperCase()}</option>)}
              </select>
            )}
            <From c={c} label={label} from={t.from} onChange={(n) => put(i, withFrom(t, n))} />
            <button type="button" className="utility-btn" aria-label={`Remove turns on ${i + 1}`} style={cross} onClick={() => set({ turns_on: rows.filter((_, j) => j !== i) })}>×</button>
          </div>
        );
      })}
      <div style={row}>
        <button type="button" className="utility-btn" style={btn} disabled={!add || rows.length >= MOST.rows} onClick={() => set({ turns_on: [...rows, add!] })}>+ CHANGE</button>
        {!rows.length && <span style={said}>Nothing on their own rolls.</span>}
      </div>
    </div>
  </>;
}

export function OnThemRow({ c, definition, set }: { c: Listed; definition: Definition; set: Set }) {
  const rows = c.on_them ?? [];
  const add = newOnThem(definition);
  if (!add && !rows.length) return null;
  const offered = (hitRoll(definition)?.changes ?? []).map((x) => ({ id: x.id, label: x.label || x.id }));
  const put = (i: number, next: (typeof rows)[number]) => set({ on_them: rows.map((r, j) => (j === i ? next : r)) });
  return <>
    <FieldName beside hint={HINTS['conditions.onThem']} style={small}>ON THEM</FieldName>
    <div role="group" aria-label="On them" style={stack}>
      {rows.map((t, i) => {
        const label = `On them ${i + 1}`;
        return (
          <div key={i} role="group" aria-label={label} style={row}>
            <Change label={`${label} change`} offered={offered} value={t.change} onChange={(id) => put(i, { ...t, change: id })} />
            <span style={said}>on</span>
            <select aria-label={`${label} attacks`} value={t.way ?? ''} style={input} onChange={(e) => {
              const next = { ...t };
              if (e.target.value === 'melee' || e.target.value === 'ranged') next.way = e.target.value; else delete next.way;
              put(i, next);
            }}>
              <option value="">ANY ATTACK</option>
              <option value="melee">MELEE ATTACKS</option>
              <option value="ranged">RANGED ATTACKS</option>
            </select>
            <span style={said}>against them</span>
            <From c={c} label={label} from={t.from} onChange={(n) => put(i, withFrom(t, n))} />
            <button type="button" className="utility-btn" aria-label={`Remove on them ${i + 1}`} style={cross} onClick={() => set({ on_them: rows.filter((_, j) => j !== i) })}>×</button>
          </div>
        );
      })}
      <div style={row}>
        <button type="button" className="utility-btn" style={btn} disabled={!add || rows.length >= MOST.rows} onClick={() => set({ on_them: [...rows, add!] })}>+ CHANGE</button>
        {!rows.length && <span style={said}>Nothing on attacks against them.</span>}
      </div>
    </div>
  </>;
}

export function OnlyFromRow({ c, definition, set }: { c: Listed; definition: Definition; set: Set }) {
  const from = c.critical_from ?? [];
  if (!c.critical) return null;
  return <>
    <FieldName beside hint={HINTS['conditions.criticalFrom']} style={small}>ONLY FROM</FieldName>
    <span style={stack}>
      <NamedPicks one="feature" label="Only from" named={fromNamed(definition, from)} most={MOST.from} input={input} found={(find) => toComeFrom(definition, from, find)}
        onName={(id) => set({ critical_from: [...from, id] })} onDrop={(id) => set({ critical_from: from.filter((x) => x !== id) })} />
      <span style={said}>{from.length ? 'Whoever attacks has one of these.' : 'Anyone\'s hit.'}</span>
    </span>
  </>;
}
