import type { Definition } from './systemsApi';
import { allStats, formulaList, takenIds } from './statsRules';
import { conditionList, conditionsOf, conditionCount, LIMITS as CONDITION_LIMITS } from './conditions';
import { restList } from './rests';
import { idFor } from './setup';

// The RULE LIBRARY's STRESS, SANITY AND THE LIKE card, as logic (approved mockup docs/mockups/stress.html, 2026-12-23): up to three
// numbers a game gives each character that build up from 0 or wear down from their most, kept in the definition's `gauges` section
// (backend/systemBuilder/gauges.js, which checks it and runs it). The card's switch is the section's own `on`. A preset fills one in, a
// character's own stats read where the game has them, and makes the conditions it puts on, where the game has none of that name; picking
// another takes back those it made that nothing else names. Pure, so the card (components/GaugesCard.tsx) only draws.

export type Way = 'up' | 'down';
export type When = 'reaches' | 'changes';
export interface Point { when: When; at: number; put?: string; say: string; off: boolean; again: boolean }
export interface GivenBack { rest: string; by: string }
export interface Gauge { id: string; name: string; way: Way; most: string; points: Point[]; rests: GivenBack[]; npcs: boolean }
export type GaugePresetId = 'stress' | 'sanity' | 'humanity' | 'corruption';

/** Mirrors LIMITS in backend/systemBuilder/gauges.js. */
export const LIMITS = { gauges: 3, points: 8, rests: 8, name: 30, text: 200, say: 200, most: 999 };
export const WAYS: { id: Way; label: string }[] = [{ id: 'up', label: 'UP FROM 0' }, { id: 'down', label: 'DOWN FROM THE MOST' }];
export const WHENS: { id: When; label: string }[] = [{ id: 'reaches', label: 'REACHES' }, { id: 'changes', label: 'CHANGES BY' }];

type Obj = Record<string, unknown>;
const isObject = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);
const objects = (v: unknown): Obj[] => (Array.isArray(v) ? v.filter(isObject) : []);
const text = (v: unknown): string => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '');

const sectionOf = (def: Definition): Obj => (isObject(def.gauges) ? def.gauges : {});

/** Whether the rule is on: the section written, and not switched off. */
export const gaugesOn = (def: Definition): boolean => isObject(def.gauges) && def.gauges.on !== false;

/** The game's, as the card shows them, on or off. */
export const gaugeList = (def: Definition): Gauge[] => objects(sectionOf(def).list).filter((g) => typeof g.id === 'string').map((g) => ({
  id: g.id as string,
  name: text(g.name),
  way: g.way === 'down' ? 'down' : 'up',
  most: text(g.most),
  points: objects(g.points).map((p) => ({
    when: p.when === 'changes' ? 'changes' : 'reaches', at: typeof p.at === 'number' ? p.at : 0, ...(typeof p.put === 'string' ? { put: p.put } : {}),
    say: text(p.say), off: p.off === true, again: p.again === true,
  })),
  rests: objects(g.rests).map((r) => ({ rest: text(r.rest), by: text(r.by) })),
  npcs: g.npcs === true,
}));

/** One as the definition keeps it: only what differs from how one starts. */
const stored = (g: Gauge): Obj => ({
  id: g.id,
  name: g.name,
  ...(g.way === 'down' ? { way: 'down' } : {}),
  most: g.most,
  ...(g.points.length ? {
    points: g.points.map((p) => ({
      ...(p.when === 'changes' ? { when: 'changes' } : {}), at: p.at, ...(p.put ? { put: p.put } : {}), ...(p.say ? { say: p.say } : {}),
      ...(p.off ? { off: true } : {}), ...(p.again ? { again: true } : {}),
    })),
  } : {}),
  ...(g.rests.length ? { rests: g.rests.map((r) => ({ rest: r.rest, ...(r.by.trim() ? { by: r.by } : {}) })) } : {}),
  ...(g.npcs ? { npcs: true } : {}),
});
const withList = (def: Definition, list: Gauge[]): Definition => ({ ...def, gauges: { ...sectionOf(def), list: list.map(stored) } });

// ─── PRESETS ────────────────────────────────────────────────────────────────

interface Made { name: string; short: string; icon: string; description: string }
interface PresetPoint { when?: When; at: number; put: Made; say?: string; off?: boolean; again?: boolean }
interface Preset {
  id: GaugePresetId; label: string; way: Way;
  /** THE MOST where the game has the stat it reads (its first of these ids), and where it hasn't. */
  reads?: { of: string[]; times: number; less?: string }; most: string;
  points: PresetPoint[];
  /** What a rest gives back, and the rests it is looked for among, by name; a LONG REST where the game has none of them. */
  rest?: { by: string; called: string[] };
}

/** The presets, named after what they count. */
export const PRESETS: Preset[] = [
  {
    id: 'stress', label: 'STRESS', way: 'up', most: '9', rest: { by: '1d6', called: ['downtime'] },
    points: [{ at: 9, put: { name: 'Shaken', short: 'SHAKEN', icon: 'ghost', description: 'Too much at once.' }, say: 'Too much. Choose what it leaves you with.', again: true }],
  },
  {
    id: 'sanity', label: 'SANITY', way: 'down', most: '50', reads: { of: ['willpower', 'will', 'wil'], times: 5 },
    points: [
      { when: 'changes', at: 5, put: { name: 'Reeling', short: 'REELING', icon: 'star', description: 'Not in control for a moment.' }, say: 'The GM says what you do next.' },
      { at: 0, put: { name: 'Broken', short: 'BROKEN', icon: 'skull', description: 'Their mind is gone.' }, say: 'Your mind is gone.', off: true },
    ],
  },
  {
    id: 'humanity', label: 'HUMANITY', way: 'down', most: '50', reads: { of: ['empathy', 'emp'], times: 10, less: 'chrome_loss' }, rest: { by: '2d6', called: ['therapy', 'downtime'] },
    points: [
      { at: 10, put: { name: 'Distant', short: 'DISTANT', icon: 'mask', description: 'People are getting hard to read.' }, off: true },
      { at: 0, put: { name: 'Lost to the Chrome', short: 'LOST', icon: 'skull', description: 'More machine than person.' }, say: 'The GM plays them now.', off: true },
    ],
  },
  {
    id: 'corruption', label: 'CORRUPTION', way: 'up', most: '10',
    points: [
      { at: 3, put: { name: 'Marked', short: 'MARKED', icon: 'drop', description: 'It shows on their skin.' }, say: 'Everyone can see it on your skin.' },
      { at: 10, put: { name: 'Taken', short: 'TAKEN', icon: 'skull', description: 'It has them.' }, say: 'It has you.' },
    ],
  },
];
const presetOf = (id: GaugePresetId) => PRESETS.find((p) => p.id === id) ?? PRESETS[0];

/** THE MOST a preset writes for this game: from its own stat where it has one. */
const mostFor = (def: Definition, p: Preset): string => {
  const stat = p.reads?.of.find((id) => allStats(def).some((s) => s.id === id));
  if (!p.reads || !stat) return p.most;
  const { less, times } = p.reads;
  const has = !!less && (allStats(def).some((s) => s.id === less) || formulaList(def).some((f) => f.id === less));
  return `@${stat} * ${times}${has ? ` - @${less}` : ''}`;
};

const restFor = (def: Definition, called: string[]): string => {
  const on = restList(def).filter((r) => r.on);
  return called.map((name) => on.find((r) => r.name.trim().toLowerCase() === name)?.id).find((id) => !!id) ?? 'long_rest';
};

/** The condition a preset puts on: the game's own of that name, or a new one; none where the game can hold no more. */
const withMade = (def: Definition, made: Made): { definition: Definition; id: string | null } => {
  const had = conditionList(def).find((c) => c.name.trim().toLowerCase() === made.name.toLowerCase());
  if (had?.on) return { definition: def, id: had.id };
  if (conditionCount(def) >= CONDITION_LIMITS.conditions) return { definition: def, id: null };
  const conditions = isObject(def.conditions) ? def.conditions : {};
  const id = idFor(made.name, conditionList(def).map((c) => c.id));
  return { definition: { ...def, conditions: { ...conditions, [id]: { ...made } } }, id };
};

/** The conditions among `ids` taken back: those a preset made, as it made them, that nothing in the game names now. */
const withoutUnused = (def: Definition, ids: string[]): Definition => {
  if (!isObject(def.conditions)) return def;
  const conditions = { ...def.conditions };
  const made = PRESETS.flatMap((p) => p.points.map((x) => JSON.stringify(x.put)));
  for (const id of ids) {
    if (!made.includes(JSON.stringify(conditions[id]))) continue;
    const { [id]: gone, ...others } = conditions;
    if (gone && !JSON.stringify({ ...def, conditions: others }).includes(`"${id}"`)) delete conditions[id];
  }
  const next: Definition = { ...def, conditions };
  if (!Object.keys(conditions).length) delete next.conditions;
  return next;
};

/** Whether anything in the game but the one itself reads it as @id. */
export const readElsewhere = (def: Definition, id: string): boolean => {
  const others = { ...def, gauges: withoutOne(sectionOf(def), id) };
  return new RegExp(`@${id}(?![a-z0-9_])`).test(JSON.stringify(others));
};
const withoutOne = (section: Obj, id: string): Obj => ({ ...section, list: objects(section.list).filter((g) => g.id !== id) });

/** The id one called `name` is read by: its own name's, unless something else in the game has that. */
const idNamed = (def: Definition, name: string, own?: string): string => idFor(name, takenIds(def).filter((id) => id !== own));

/** A preset for this game, its conditions made: the definition with them, and the one it fills in. */
const filled = (def: Definition, id: GaugePresetId, own?: string): { definition: Definition; gauge: Gauge } => {
  const p = presetOf(id);
  let next = def;
  const points = p.points.map((x): Point => {
    const made = withMade(next, x.put);
    next = made.definition;
    return { when: x.when ?? 'reaches', at: x.at, ...(made.id ? { put: made.id } : {}), say: x.say ?? '', off: !!x.off, again: !!x.again };
  });
  return {
    definition: next,
    gauge: {
      id: own && readElsewhere(def, own) ? own : idNamed(def, p.label, own),
      name: p.label, way: p.way, most: mostFor(def, p), points, rests: p.rest ? [{ rest: restFor(def, p.rest.called), by: p.rest.by }] : [], npcs: false,
    },
  };
};

// ─── CHANGING THEM ──────────────────────────────────────────────────────────

/** A preset written over one; what the last one made and nothing names is taken back. */
export const withGaugePreset = (def: Definition, id: string, preset: GaugePresetId): Definition => {
  const was = gaugeList(def).find((g) => g.id === id);
  if (!was) return def;
  const { definition, gauge } = filled(def, preset, id);
  const next = withList(definition, gaugeList(definition).map((g) => (g.id === id ? { ...gauge, npcs: was.npcs } : g)));
  return withoutUnused(next, was.points.flatMap((p) => (p.put ? [p.put] : [])));
};

/** The preset one says now, whatever its id and NPCS HAVE IT TOO; null once the GM has changed anything. */
export const gaugePresetNow = (def: Definition, gauge: Gauge): GaugePresetId | null => {
  const say = (g: Gauge) => JSON.stringify({ ...g, id: '', npcs: false });
  return PRESETS.find((p) => {
    const { gauge: made, definition } = filled(def, p.id, gauge.id);
    return definition === def && say(made) === say(gauge);
  })?.id ?? null;
};

/** + ADD ANOTHER: the first preset the game hasn't got; the same definition at the most. */
export const withNewGauge = (def: Definition): Definition => {
  const had = gaugeList(def);
  if (had.length >= LIMITS.gauges) return def;
  const free = PRESETS.find((p) => !had.some((g) => g.id === p.id || g.name.trim().toUpperCase() === p.label)) ?? PRESETS[0];
  const { definition, gauge } = filled(def, free.id);
  return withList(definition, [...had, gauge]);
};

/** One taken away, with the conditions a preset made for it that nothing names now. The last one gone, the card is off. */
export const withoutGauge = (def: Definition, id: string): Definition => {
  const was = gaugeList(def);
  const left = was.filter((g) => g.id !== id);
  const next = withoutUnused(withList(def, left), (was.find((g) => g.id === id)?.points ?? []).flatMap((p) => (p.put ? [p.put] : [])));
  if (left.length) return next;
  const bare = { ...next };
  delete bare.gauges;
  return bare;
};

/** The card's switch: on starts with STRESS the first time; off keeps what it says. */
export const withGaugesOn = (def: Definition, on: boolean): Definition => {
  if (!on) return isObject(def.gauges) ? { ...def, gauges: { ...def.gauges, on: false } } : def;
  const section = { ...sectionOf(def) };
  delete section.on;
  const next: Definition = { ...def, gauges: section };
  return gaugeList(next).length ? next : withNewGauge(next);
};

/** One thing changed on one; its id stays (READ IT AS changes that). Turned to go up, a point at 0 is at 1: it starts at 0. */
export const withGauge = (def: Definition, id: string, patch: Partial<Omit<Gauge, 'id'>>): Definition =>
  withList(def, gaugeList(def).map((g) => {
    if (g.id !== id) return g;
    const next = { ...g, ...patch };
    return next.way === 'up' ? { ...next, points: next.points.map((p) => (p.at < 1 ? { ...p, at: 1 } : p)) } : next;
  }));

/** The id its name would give it now, where that isn't its own and nothing reads it yet; else null. */
export const betterId = (def: Definition, gauge: Gauge): string | null => {
  if (!gauge.name.trim() || readElsewhere(def, gauge.id)) return null;
  const id = idNamed(def, gauge.name.trim(), gauge.id);
  return id === gauge.id ? null : id;
};
/** READ IT AS its name: its id changed to that. */
export const withBetterId = (def: Definition, id: string): Definition => {
  const g = gaugeList(def).find((x) => x.id === id);
  const next = g && betterId(def, g);
  return next ? withList(def, gaugeList(def).map((x) => (x.id === id ? { ...x, id: next } : x))) : def;
};

const patched = (def: Definition, id: string, change: (g: Gauge) => Partial<Gauge>): Definition => {
  const g = gaugeList(def).find((x) => x.id === id);
  return g ? withGauge(def, id, change(g)) : def;
};

/** + POINT: at its most or at 0, wherever it is heading, nothing done there yet. */
export const withNewPoint = (def: Definition, id: string): Definition => patched(def, id, (g) => (g.points.length >= LIMITS.points ? {} : {
  points: [...g.points, { when: 'reaches', at: g.way === 'down' ? 0 : Math.max(1, Math.min(LIMITS.most, Number(g.most) || 1)), say: '', off: false, again: false }],
}));
/** One point changed. COMES OFF is only for one it REACHES, and never beside START OVER, which would take it straight off again. */
export const withPoint = (def: Definition, id: string, at: number, patch: Partial<Point>): Definition => patched(def, id, (g) => ({
  points: g.points.map((p, i) => {
    if (i !== at) return p;
    const next = { ...p, ...patch };
    if (patch.off) next.again = false;
    if (next.when === 'changes' || next.again) next.off = false;
    if (next.when === 'changes' && next.at < 1) next.at = 1;
    if (!next.put) delete next.put;
    return next;
  }),
}));
export const withoutPoint = (def: Definition, id: string, at: number): Definition => patched(def, id, (g) => ({ points: g.points.filter((_, i) => i !== at) }));
/** Whether a point does anything yet, as the server asks. */
export const doesNothing = (p: Point): boolean => !p.put && !p.say.trim() && !p.again;
/** The least a point can be at. */
export const leastAt = (g: Gauge, p: Point): number => (p.when === 'changes' || g.way === 'up' ? 1 : 0);

/** The rests one can still be given back by: those on that it doesn't name yet, and `mine`, a row's own. */
export const restsFor = (def: Definition, g: Gauge, mine?: string): { id: string; label: string }[] => {
  const named = new Set(g.rests.map((r) => r.rest));
  return restList(def).filter((r) => r.id === mine || (r.on && !named.has(r.id))).map((r) => ({ id: r.id, label: (r.name || r.id).toUpperCase() + (r.on ? '' : ' (OFF)') }));
};
export const withNewGiven = (def: Definition, id: string): Definition => patched(def, id, (g) => {
  const free = restsFor(def, g)[0];
  return free && g.rests.length < LIMITS.rests ? { rests: [...g.rests, { rest: free.id, by: '' }] } : {};
});
export const withGiven = (def: Definition, id: string, at: number, patch: Partial<GivenBack>): Definition =>
  patched(def, id, (g) => ({ rests: g.rests.map((r, i) => (i === at ? { ...r, ...patch } : r)) }));
export const withoutGiven = (def: Definition, id: string, at: number): Definition => patched(def, id, (g) => ({ rests: g.rests.filter((_, i) => i !== at) }));

/** A rest deleted gives nothing back. */
export const withoutRestInGauges = (def: Definition, restId: string): Definition => {
  if (!gaugeList(def).some((g) => g.rests.some((r) => r.rest === restId))) return def;
  return withList(def, gaugeList(def).map((g) => ({ ...g, rests: g.rests.filter((r) => r.rest !== restId) })));
};

/** The conditions PUT ON offers, and one it names that the game has no more (`gone`), so it can be seen and changed. */
export const putChoices = (def: Definition, p: Point): { id: string; label: string }[] => {
  const all = conditionsOf(def).map((c) => ({ id: c.id, label: c.name.toUpperCase() }));
  return p.put && !all.some((c) => c.id === p.put) ? [...all, { id: p.put, label: `${p.put.toUpperCase()} (NOT A CONDITION NOW)` }] : all;
};

/** What formulas read: @stress, by the name players see. */
export const gaugeTokens = (def: Definition): { token: string; label: string }[] =>
  (gaugesOn(def) ? gaugeList(def).map((g) => ({ token: `@${g.id}`, label: (g.name.trim() || g.id).toUpperCase() })) : []);
