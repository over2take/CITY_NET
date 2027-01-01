import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BattleMapsButton } from './BattleMarks';
import { BuildingExtrasEditor, type BuildingExtrasHandle } from './BuildingExtrasEditor';
import type { BridgeSite } from '../cityGen/v2/crossings/looks';
import { lookChanges, lookForm, pickedLook, whyNot, type LookColumns, type PickedLook } from '../utils/bridgeLook';
import { STYLES, type Bridge, type BridgeRow } from '../utils/bridges';
import type { BridgeStyle } from '../utils/overpassHelpers';

// What the GM says about a bridge and how it looks, edited where a building is: in the admin panel. One form and one save, as
// a building's: UPDATE_BRIDGE sends what was changed, then the photo and the notes. Whatever fails is said
// here and the form stays open, so nothing typed is lost.

const field: React.CSSProperties = { display: 'flex', flexDirection: 'column', gap: 4, fontSize: '0.7rem', textAlign: 'left', marginBottom: 8 };
const wide: React.CSSProperties = { width: '100%', boxSizing: 'border-box' };
const choices: React.CSSProperties = { display: 'flex', flexWrap: 'wrap', gap: 4 };
const small: React.CSSProperties = { margin: 0, fontSize: '0.65rem', color: 'var(--warning)' };

/** STYLE, TOWER HEIGHT and SIDEWALK. The map shows what is picked at once; it is saved with the rest. */
function LookFields({ row, site, picked, onPick }: { row: BridgeRow; site: BridgeSite; picked: PickedLook; onPick: (part: Partial<PickedLook>) => void }) {
  const form = useMemo(() => lookForm(row, site, picked), [row, site, picked]);
  const automatic = useMemo(() => lookForm(row, site, { style: null, tall: null, walk: null }).look, [row, site]);
  // Each of the others as it would stand here now.
  const problems = useMemo(() => (Object.keys(STYLES) as BridgeStyle[]).flatMap((style) => {
    const problem = style === picked.style ? undefined : lookForm(row, site, { style, tall: null, walk: picked.walk }).problem;
    return problem ? [{ style, why: whyNot(style, problem) }] : [];
  }), [row, site, picked.style, picked.walk]);
  const none = !form.look, flat = none || form.look!.style === 'plain';
  const choice = (label: string, on: boolean, pick: () => void, more: { disabled?: boolean; title?: string } = {}) => (
    <button key={label} type="button" className={`utility-btn ${on ? 'active' : ''}`} aria-pressed={on} onClick={pick} {...more}>{label}</button>
  );
  return (
    <>
      <div role="group" aria-label="STYLE" style={field}>
        <span aria-hidden>STYLE</span>
        <div style={choices}>
          {choice(`AUTOMATIC (${automatic ? STYLES[automatic.style] : 'AS IT WAS'})`, !picked.style, () => onPick({ style: null, tall: null, ...(automatic ? {} : { walk: null }) }))}
          {(Object.entries(STYLES) as [BridgeStyle, string][]).map(([style, name]) => {
            const why = problems.find((p) => p.style === style)?.why;
            return choice(name, picked.style === style, () => onPick({ style, tall: null }), { disabled: !!why, title: why });
          })}
        </div>
        {form.look && form.problem && <p role="status" style={small}>{whyNot(form.look.style, form.problem)}</p>}
        {problems.map(({ style, why }) => <p key={style} style={{ ...small, color: 'inherit', opacity: 0.7 }}>{why}</p>)}
      </div>
      <label style={field}>TOWER HEIGHT: {flat ? 'NONE' : `${Math.round(form.tall)}${picked.tall === null ? ' · AUTOMATIC' : ''}`}
        <input type="range" aria-label="TOWER HEIGHT" min={form.range[0]} max={form.range[1]} step={1} value={Math.round(form.tall)} disabled={flat}
          onChange={(e) => onPick({ tall: Number(e.target.value) })} style={wide} />
      </label>
      <button type="button" className="utility-btn" disabled={flat || picked.tall === null} onClick={() => onPick({ tall: null })} style={{ marginBottom: 8 }}>AUTOMATIC HEIGHT</button>
      <div role="group" aria-label="SIDEWALK" style={field}>
        <span aria-hidden>SIDEWALK</span>
        <div style={choices}>
          {[true, false].map((on) => choice(on ? 'ON' : 'OFF', !none && form.walk === on, () => onPick({ walk: on === form.autoWalk ? null : on }),
            { disabled: none || (on && !site.walk && !form.walk), title: !on || site.walk ? undefined : site.high ? 'A highway has no sidewalk' : 'A building stands in its way' }))}
        </div>
      </div>
    </>
  );
}

export function BridgeEditor({ bridge, site, token, photoAndNotes, gameSystem, onLook, onBattleMaps, onClose, onSaved }: {
  bridge: Bridge;
  /** What fits on it. Null for a bent bridge, which has no styles. Left out for a player the GM let in: they write about it, as with a
   * building, and its looks stay the GM's. */
  site?: BridgeSite | null;
  token: string;
  /** The main admin alone: the server refuses anyone else both. */
  photoAndNotes: boolean;
  gameSystem?: string;
  /** How the bridge looks with what is picked, for the map to show before it is saved. Null once the form is gone. */
  onLook?: (columns: LookColumns | null) => void;
  /** Opens its battle maps. The main admin alone, as for a building. */
  onBattleMaps?: () => void;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { row } = bridge;
  /** As it was when the form was opened, so only what is changed here is sent. */
  const [start] = useState({
    name: row.name ?? '', description: row.description ?? '', npcs: row.npcs ?? '', isFavorite: !!row.isFavorite, isDanger: !!row.isDanger,
  });
  const [draft, setDraft] = useState(start);
  const [first] = useState(row);
  const [picked, setPicked] = useState(() => pickedLook(row));
  const [saving, setSaving] = useState(false);
  const [problems, setProblems] = useState<string[]>([]);
  const extras = useRef<BuildingExtrasHandle>(null);
  const change = (part: Partial<typeof start>) => setDraft((d) => ({ ...d, ...part }));

  const form = useMemo(() => (site ? lookForm(first, site, picked) : null), [first, site, picked]);
  const lookChanged = useMemo(() => (form ? lookChanges(first, picked, form) : {}), [first, picked, form]);
  useEffect(() => { onLook?.(form && Object.keys(lookChanged).length ? form.columns : null); }, [form, lookChanged, onLook]);
  useEffect(() => () => onLook?.(null), [onLook]);

  const send = async (): Promise<string[]> => {
    // What already stood in its way when the form was opened is no reason to refuse.
    if (site && form?.look && form.problem && Object.keys(lookChanged).length && !lookForm(first, site, pickedLook(first)).problem) return [`${whyNot(form.look.style, form.problem)}.`];
    const changes = { ...Object.fromEntries(Object.entries(draft).filter(([key, value]) => value !== start[key as keyof typeof start])), ...lookChanged };
    if (Object.keys(changes).length) {
      try {
        const r = await fetch(`/api/overpasses/${bridge.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify(changes),
        });
        if (!r.ok) return [(await r.json().catch(() => ({}))).error || 'The bridge was not saved.'];
      } catch {
        return ['The bridge was not saved.'];
      }
    }
    return (await extras.current?.commit()) ?? [];
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const found = await send();
    setSaving(false);
    setProblems(found);
    if (!found.length) onSaved();
  };

  return (
    <>
      <header style={{ marginBottom: 10 }}>
        <h3>EDIT_BRIDGE</h3>
        <button type="button" onClick={onClose} className="close-btn" aria-label="Close" style={{ position: 'static' }}>X</button>
      </header>
      <form aria-label="Edit bridge" onSubmit={save}>
        <label style={field}>NAME
          <input value={draft.name} maxLength={80} placeholder={bridge.label} onChange={(e) => change({ name: e.target.value })} style={wide} />
        </label>
        <label style={field}>DESCRIPTION
          <textarea value={draft.description} onChange={(e) => change({ description: e.target.value })} style={{ ...wide, height: 90 }} />
        </label>
        <label style={field}>WHO'S HERE
          <textarea value={draft.npcs} onChange={(e) => change({ npcs: e.target.value })} style={{ ...wide, height: 60 }} />
        </label>
        <div style={{ display: 'flex', gap: 10, marginBottom: 8 }}>
          <button type="button" className={`utility-btn star-btn ${draft.isFavorite ? 'active' : ''}`} aria-label="Priority" aria-pressed={draft.isFavorite}
            onClick={() => change({ isFavorite: !draft.isFavorite, isDanger: false })}>
            <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><polygon points="12,2 15.09,8.26 22,9.27 17,14.14 18.18,21.02 12,17.77 5.82,21.02 7,14.14 2,9.27 8.91,8.26" /></svg>
          </button>
          <button type="button" className={`utility-btn priority-danger-btn ${draft.isDanger ? 'active' : ''}`} aria-label="Critical" aria-pressed={draft.isDanger}
            onClick={() => change({ isDanger: !draft.isDanger, isFavorite: false })}>!</button>
        </div>
        {site ? <LookFields row={first} site={site} picked={picked} onPick={(part) => setPicked((p) => ({ ...p, ...part }))} />
          : site === null && <p style={{ ...field, display: 'block' }}>STYLES ARE FOR STRAIGHT BRIDGES. THIS ONE BENDS.</p>}
        {photoAndNotes && <BuildingExtrasEditor kind="bridge" ref={extras} locationId={bridge.id} token={token} photoUrl={row.photo_url} gameSystem={gameSystem} />}
        {problems.length > 0 && <p role="alert" style={{ color: 'var(--danger)', fontSize: '0.75rem' }}>{problems.join(' ')}</p>}
        <div className="button-group" style={{ marginTop: 10 }}>
          <button type="submit" className="upload-btn" disabled={saving}>{saving ? 'SAVING…' : 'UPDATE_BRIDGE'}</button>
          <button type="button" className="utility-btn" disabled={saving} onClick={onClose}>CANCEL</button>
        </div>
        {onBattleMaps && <BattleMapsButton style={{ marginTop: 10 }} onClick={onBattleMaps}>BATTLE MAPS</BattleMapsButton>}
      </form>
    </>
  );
}
