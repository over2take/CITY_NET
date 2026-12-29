// CONDITIONS' TURNS ON, ON THEM and ONLY FROM in the builder (approved mockup docs/mockups/spells-attacks-rerolls.html, parts 10 and 12,
// 2026-12-29): which of the rolls' changes a condition picks for its bearer, which for attacks against them, and whose hits it makes
// critical. The server checks what is written (backend systemBuilder/conditionChanges.js); sheets/rollChanges.ts is the sheet's side. Pure.

import type { Definition } from './systemsApi';
import type { OnThem, TurnsOn } from './rollChanges';
import type { Found } from '../components/NamedPicks';
import { rollList, type Roll } from './rolls';
import { choiceLists, featureList } from './choices';
import { itemFeatures, itemList } from './items';

/** The most rows of each, and the most a critical is ONLY FROM. */
export const MOST = { rows: 10, from: 20 } as const;
const SHOWN = 12;

type Named = { id: string; label: string };
/** Where several share a name, as each ability's own check does, each says its id too, or nobody could tell which is which. */
export const toldApart = (all: Named[]): Named[] => {
  const times = new Map<string, number>();
  const key = (x: Named) => x.label.toLowerCase();
  for (const x of all) times.set(key(x), (times.get(key(x)) ?? 0) + 1);
  return all.map((x) => (times.get(key(x))! > 1 ? { id: x.id, label: `${x.label} · ${x.id}` } : x));
};

/** The roll ROLLED BY HIT, whose changes are every HIT's; none in a game with none. */
export const hitRoll = (def: Definition): Roll | undefined => rollList(def).find((r) => r.hits === true);
/** Every change the game's rolls offer, once each by id, as ADVANTAGE is one on every roll that has it. */
export const changesOffered = (def: Definition): { id: string; label: string }[] =>
  [...new Map(rollList(def).flatMap((r) => (r.changes ?? []).map((c) => [c.id, { id: c.id, label: c.label || c.id }] as const)).reverse()).values()].reverse();
/** The rolls that offer one, by name. */
export const rollsWith = (def: Definition, change: string): { id: string; label: string }[] =>
  toldApart(rollList(def).filter((r) => (r.changes ?? []).some((c) => c.id === change)).map((r) => ({ id: r.id, label: r.label || r.id })));

/** What + CHANGE starts: the game's first, on the roll ROLLED BY HIT where that has it, else on the first that does. */
export const newTurnsOn = (def: Definition): TurnsOn | null => {
  const [first] = changesOffered(def);
  if (!first) return null;
  const rolls = rollsWith(def, first.id);
  return { change: first.id, rolls: [(rolls.find((r) => r.id === hitRoll(def)?.id) ?? rolls[0]).id] };
};
/** The other change picked: kept on the rolls that have it. */
export const withTurnsOnChange = (def: Definition, t: TurnsOn, change: string): TurnsOn => {
  const has = rollsWith(def, change).map((r) => r.id);
  const kept = t.rolls.filter((r) => has.includes(r));
  return { ...t, change, rolls: kept.length ? kept : has.slice(0, 1) };
};
export const newOnThem = (def: Definition): OnThem | null => { const c = hitRoll(def)?.changes?.[0]; return c ? { change: c.id } : null; };
/** The step a row starts at: 1 says nothing. */
export const withFrom = <T extends { from?: number }>(t: T, from: number): T => ({ ...t, from: from <= 1 ? undefined : from });

/** What whoever attacks may have: every option, item and feature, by name. */
const ownable = (def: Definition): Named[] => toldApart([
  ...choiceLists(def).flatMap((c) => c.options.flatMap((o) => [o, ...featureList(o)])),
  ...itemList(def).flatMap((i) => [i, ...itemFeatures(i)]),
].map((x) => ({ id: x.id, label: x.label?.trim() || x.id })));
export const fromNamed = (def: Definition, from: string[]): { id: string; label: string }[] => { const all = ownable(def); return from.map((id) => all.find((o) => o.id === id) ?? { id, label: id }); };
export const toComeFrom = (def: Definition, from: string[], find: string): Found => {
  const words = find.trim().toLowerCase();
  const left = ownable(def).filter((o) => !from.includes(o.id) && o.label.toLowerCase().includes(words));
  return { shown: left.slice(0, SHOWN), more: Math.max(0, left.length - SHOWN) };
};
