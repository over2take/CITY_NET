import React, { useState } from 'react';
import type { Definition } from '../sheets/systemsApi';
import { armorOf, withArmor, takesChoices, soakChoices, choiceSaid, pickedOf, takesExample, soakExample, armorWords, LIMITS, type Armor, type Example, type Wears } from '../sheets/armorTakes';
import { damageList } from '../sheets/damageTypes';
import { HINTS } from '../sheets/builderHelp';
import { FieldName } from './HelpHint';

// WHAT ARMOR TAKES OFF, last IN THIS GAME on the DAMAGE TYPES page (approved mockup docs/mockups/armor.html, all A, 2026-12-29; the user:
// "how much might need examples", and "let's make sure the armor changes are very clear for the user"): what comes off each hit, what soaks
// first, a worked example under each with the words the log would say, and the whole rule in plain words under them. Off until a GM turns
// it on. What it reads and writes is sheets/armorTakes.ts.

const small: React.CSSProperties = { fontSize: 10, letterSpacing: 2, opacity: 0.75 };
const why: React.CSSProperties = { fontSize: 11, lineHeight: 1.45, opacity: 0.85, margin: 0 };
const field: React.CSSProperties = {
  background: 'var(--black)', color: 'var(--green)', border: '1px solid var(--green)', fontFamily: 'monospace', fontSize: 12, padding: '4px 6px', maxWidth: '100%', minWidth: 0, boxSizing: 'border-box',
};
const row: React.CSSProperties = { display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' };
const choice = (on: boolean): React.CSSProperties => ({
  fontFamily: 'monospace', fontSize: 11, letterSpacing: 1, padding: '4px 9px', borderStyle: 'solid', background: on ? 'var(--green)' : 'none', color: on ? 'var(--black)' : 'var(--green)',
});

function Either<T extends string | boolean | null>({ name, options, now, onPick }: { name: string; options: [T, string][]; now: T; onPick: (v: T) => void }) {
  return (
    <span role="group" aria-label={name} style={{ display: 'inline-flex', flexWrap: 'wrap' }}>
      {options.map(([v, words]) => (
        <button key={String(v)} type="button" className="utility-btn" aria-pressed={now === v} style={choice(now === v)} onClick={() => { if (now !== v) onPick(v); }}>{words}</button>
      ))}
    </span>
  );
}

/** A worked example, and what the log says of it. */
function Shown({ of, example }: { of: string; example: Example | null }) {
  if (!example) return null;
  return (
    <div role="note" aria-label={`${of}, an example`} style={{ gridColumn: '2 / -1', borderLeft: '2px solid var(--dark-green)', paddingLeft: 10, display: 'flex', flexDirection: 'column', gap: 3 }}>
      <span style={why}>{example.text}</span>
      <span style={why}><span style={{ ...small, marginRight: 6 }}>THE LOG SAYS</span><span style={{ color: 'var(--cyan)', fontFamily: 'monospace' }}>{example.log}</span></span>
    </div>
  );
}

/** A whole number typed: kept as typed while it is, whole and within its bounds once left. */
function Whole({ id, name, value, least, most, onChange }: { id: string; name: string; value: number; least: number; most: number; onChange: (n: number) => void }) {
  return (
    <input id={id} type="number" aria-label={name} min={least} max={most} step={1} value={value} style={{ ...field, width: 64 }}
      onChange={(e) => { const n = Math.round(Number(e.target.value)); if (Number.isFinite(n)) onChange(Math.max(least, Math.min(most, n))); }} />
  );
}

export function ArmorTakesOff({ definition, edit }: { definition: Definition; edit: (next: Definition) => void }) {
  const armor = armorOf(definition);
  const set = (patch: Partial<Armor>) => edit(withArmor(definition, patch));
  // What was picked, given back when it is turned on again.
  const [held, setHeld] = useState<{ off: Armor | null; soak: string }>({ off: null, soak: '' });
  const groups = takesChoices(definition);
  const soaks = soakChoices(definition);
  const picked = pickedOf(definition, armor.is);
  const types = damageList(definition).filter((t) => t.on);
  const nameOf = (id: string) => { const t = damageList(definition).find((x) => x.id === id); return (t?.name || id).toUpperCase(); };
  // One gone from the draft still shows, for the problem said about it.
  const gone = (id: string) => (id && !pickedOf(definition, id) ? <option value={id}>{id}</option> : null);
  return (
    <section aria-label="What armor takes off" style={{ borderTop: '1px solid var(--dark-green)', paddingTop: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
      <span style={small}>WHAT ARMOR TAKES OFF</span>
      <div style={{ display: 'grid', gridTemplateColumns: '130px minmax(0, 1fr)', gap: '8px 12px', alignItems: 'center' }}>
        <FieldName beside hint={HINTS['damage.armor']} style={small}>OFF EACH HIT</FieldName>
        <Either name="Off each hit" now={armor.is !== null} options={[[false, 'NOTHING'], [true, 'SOME OF IT']]}
          onPick={(on) => { if (!on) setHeld((h) => ({ ...h, off: armor })); set(on ? { ...(held.off ?? {}), is: held.off?.is ?? '', soak: armor.soak } : { is: null }); }} />
        {armor.is !== null && <>
          <FieldName beside htmlFor="armor-is" hint={HINTS['damage.armorIs']} style={small}>HOW MUCH</FieldName>
          <select id="armor-is" value={armor.is} style={{ ...field, justifySelf: 'start' }} onChange={(e) => set({ is: e.target.value })}>
            {!armor.is && <option value="">PICK ONE</option>}{gone(armor.is)}
            {groups.map((g) => <optgroup key={g.group} label={g.group}>{g.items.map((c) => <option key={c.id} value={c.id}>{choiceSaid(c)}</option>)}</optgroup>)}
          </select>
          <Shown of="How much" example={takesExample(definition)} />
          {picked && picked.kind !== 'stat' && <>
            <FieldName beside hint={HINTS['damage.armorSeveral']} style={small}>SEVERAL WORN</FieldName>
            <Either name="Several worn" now={armor.best} options={[[false, 'ADD UP'], [true, 'THE BEST ONE']]} onPick={(best) => set({ best })} />
          </>}
          <FieldName beside htmlFor="armor-not" hint={HINTS['damage.armorNot']} style={small}>NOT AGAINST</FieldName>
          <span style={row}>
            {armor.not.map((id) => (
              <button key={id} type="button" className="utility-btn" aria-label={`Armor counts against ${nameOf(id)} again`} title="Take it off this list" style={choice(false)}
                onClick={() => set({ not: armor.not.filter((t) => t !== id) })}>{nameOf(id)} ×</button>
            ))}
            <select id="armor-not" value="" style={field} onChange={(e) => { if (e.target.value) set({ not: [...armor.not, e.target.value] }); }}>
              <option value="">+ TYPE</option>
              {types.filter((t) => !armor.not.includes(t.id)).map((t) => <option key={t.id} value={t.id}>{(t.name || t.id).toUpperCase()}</option>)}
            </select>
          </span>
          <FieldName beside htmlFor="armor-least" hint={HINTS['damage.armorLeast']} style={small}>AT LEAST</FieldName>
          <span style={row}>
            <Whole id="armor-least" name="At least this much gets through" value={armor.least} least={0} most={LIMITS.least} onChange={(least) => set({ least })} />
            <span style={why}>GETS THROUGH, HOWEVER GOOD THE ARMOR</span>
          </span>
          <FieldName beside hint={HINTS['damage.armorOrder']} style={small}>RESISTANCES</FieldName>
          <Either name="Armor or resistances first" now={armor.resistFirst} options={[[false, 'ARMOR FIRST'], [true, 'RESISTANCES FIRST']]} onPick={(resistFirst) => set({ resistFirst })} />
          {picked?.kind === 'count' && <>
            <FieldName beside hint={HINTS['damage.armorWears']} style={small}>WEARS DOWN</FieldName>
            <span style={row}>
              <Either<Wears | null> name="Wears down" now={armor.wears} options={[[null, 'NEVER'], ['through', 'WHEN ANY GETS THROUGH'], ['crit', 'ON A CRITICAL']]} onPick={(wears) => set({ wears })} />
              {armor.wears && <label style={{ ...why, display: 'inline-flex', gap: 6, alignItems: 'center' }}>BY
                <Whole id="armor-by" name="Wears down by" value={armor.by} least={1} most={LIMITS.by} onChange={(by) => set({ by })} /></label>}
            </span>
          </>}
          {picked && (picked.kind === 'number' || picked.kind === 'dice') && <p style={{ ...why, gridColumn: '2 / -1' }}>To have armor wear down, make its column a COUNT on the ITEMS page: a COUNT keeps how much is left.</p>}
        </>}
        <FieldName beside hint={HINTS['damage.armorSoak']} style={small}>SOAKS FIRST</FieldName>
        <Either name="Soaks first" now={armor.soak !== null} options={[[false, 'NOTHING'], [true, 'UNTIL IT RUNS OUT']]}
          onPick={(on) => { if (!on) setHeld((h) => ({ ...h, soak: armor.soak ?? '' })); set({ soak: on ? held.soak : null }); }} />
        {armor.soak !== null && <>
          <FieldName beside htmlFor="armor-soak" hint={HINTS['damage.armorSoakIs']} style={small}>HOW MUCH</FieldName>
          <span style={row}>
            <select id="armor-soak" value={armor.soak} style={field} onChange={(e) => set({ soak: e.target.value })}>
              {!armor.soak && <option value="">PICK ONE</option>}{gone(armor.soak)}
              {soaks.map((c) => <option key={c.id} value={c.id}>{choiceSaid(c)}</option>)}
            </select>
            {!soaks.length && <span style={why}>Nothing to pick yet: add a COUNT column to a type of item on the ITEMS page.</span>}
          </span>
          <Shown of="Soaks first" example={soakExample(definition)} />
        </>}
      </div>
      <p role="status" aria-label="What armor takes off in words" style={why}>{armorWords(definition)}</p>
      {(armor.is !== null || armor.soak !== null) && <p style={why}>
        Only what a character is wearing counts. What is left comes back as any COUNT does: at a rest, from items carried, or by hand on the sheet.
        WORK IT OUT, off, turns this off too: armor is then only said.
      </p>}
    </section>
  );
}
