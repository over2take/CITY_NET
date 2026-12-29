// The CHOICES page's IMPORT as logic (choices import 2; approved mockup docs/mockups/choices-import.html,
// 2026-10-28): the two files it hands out, and what it shows of a preview. The reading is the
// server's alone (backend/systemBuilder/choicesImport.js): PREVIEW sends the text and shows what came
// back, so what the GM is shown is what APPLY puts into the draft. The files written here are read
// back by that reader in a test, so a downloaded list imported unchanged changes nothing.
//
//   DOWNLOAD EXAMPLE   a .csv for one list, made from the system: the @names its formulas read, its
//                      rests by name, a level column only where features unlock at a level, and made-up rows.
//   DOWNLOAD THIS LIST what the list holds now, in the same shape; what a feature does beyond words
//                      and uses is a # note, as an import never touches it.

import type { Definition } from './systemsApi';
import { choiceLists, evenRolls, featureList, followedBy, kindsOf, levelOf, tableOf, unlocksByLevel, type ChoiceList } from './choices';
import { allStats, formulaList } from './statsRules';
import { restList } from './rests';
import { partIsOn } from './wordsFeatures';
import { formatAmount, type Currency } from './currencies';
import { kitItemsText } from './newCharacterFlow';
import { moneyRows } from './newCharacter';
import { classImprovements, improvementsText } from './improvements';
import { backCells, backHeads, backNote } from './usesBack';
import { firstKind, takesHeads, takesNote, takesWords } from './actionKinds';

/** backend choicesImport.js MAX_BYTES, held equal by a test. */
export const MAX_BYTES = 200_000;

/** What changed in one part of an option or feature, as the server says it. */
export interface ImportPart { part: 'description' | 'requires' | 'die' | 'roll' | 'gives' | 'money' | 'improvements' | 'level' | 'words' | 'uses' | 'refill' | 'back' | 'also' | 'also back' | 'takes' | 'swaps'; from: string | number; to: string | number }
/** A preview: the list as it would be, what is new and what changes, and each line skipped and why. */
export interface ImportPreview {
  list: ChoiceList;
  added: {
    options: { line: number; option: string; requires?: string }[];
    features: { line: number; option: string; feature: string; level?: number; uses?: string; refill?: string }[];
  };
  changed: {
    options: { line: number; option: string; parts: ImportPart[] }[];
    features: { line: number; option: string; feature: string; parts: ImportPart[] }[];
  };
  same: number;
  skipped: { line: number; message: string }[];
  notes: { line: number; message: string }[];
  changes: number;
}

type Obj = Record<string, unknown>;
const isObject = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);

/**
 * One cell as a spreadsheet writes it. A cell can't hold a line break or a tab (the reader splits
 * lines first, and one tab makes the whole file tab-separated), so those become spaces; quoted when
 * it holds a separator or a quote, has spaces at its ends, or starts with # (a note otherwise).
 */
const cell = (v: unknown): string => {
  const s = (v === undefined || v === null ? '' : String(v)).replace(/[\r\n\t]+/g, ' ');
  return /[",;]|^\s|\s$|^#/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const row = (...cells: unknown[]) => cells.map(cell).join(', ');

/** A file name's part from a system's or list's name. */
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'system';
export const fileName = (def: Definition, list: ChoiceList, kind: 'example' | 'list') =>
  `${slug(typeof def.name === 'string' ? def.name : '')}-${slug(list.many || list.id)}${kind === 'example' ? '-example' : ''}.csv`;

/** The rests a file names, by name where that is how the reader finds them: on and named once. */
const restNames = (def: Definition) => {
  const rests = restList(def);
  const named = (name: string) => rests.filter((r) => r.on && r.name.trim().toLowerCase() === name.trim().toLowerCase()).length === 1;
  return {
    offered: rests.filter((r) => r.on).map((r) => r.name),
    of: (id: string) => { const r = rests.find((x) => x.id === id); return r && r.on && named(r.name) ? r.name : id; },
  };
};

/** The names a formula in the file can read, for the notes at its top. */
const readable = (def: Definition, list: ChoiceList): string[] => {
  const own = [...allStats(def).map((s) => s.id), ...formulaList(def).map((f) => f.id)].filter((id): id is string => typeof id === 'string');
  const levelled = choiceLists(def).filter((c) => c.levelled);
  const levels = [
    ...(levelled.length && !own.includes('level') ? ['level'] : []),
    ...levelled.map((c) => `${c.id}_level`),
  ];
  const shown = own.slice(0, 16).map((n) => `@${n}`);
  const more = own.length > 16 ? [`and ${own.length - 16} more`] : [];
  const option = list.levelled ? list.options[0]?.id : levelled[0]?.options[0]?.id;
  return [...shown, ...more, ...levels.map((n) => `@${n}`), ...(levelled.length ? [`each option's own level, like @${option ?? 'soldier'}_level`] : [])];
};

const head = (def: Definition, list: ChoiceList, rests: string[], intro: string[]): string[] => {
  const many = (list.many || list.id).toUpperCase();
  const names = readable(def, list);
  const followed = followedBy(def, list).map((o) => (o.label || o.id).toUpperCase());
  return [
    ...intro,
    '# Lines starting with # are notes and are skipped. A cell with a comma in it needs "quotes".',
    `# Matched by name: a name already in ${many} is updated, a new name is added. Nothing is deleted.`,
    '# An empty cell leaves that part as it is; write - to clear it.',
    '#',
    `# requires and uses are formulas, as in the builder. They can read ${names.length ? names.join(', ') : 'numbers only (this system has no stats yet)'}.`,
    ...(list.levelled ? ['# die is an option\'s die, like d10: what it heals with as recovery dice, and rolls for health on level-up.'] : []),
    ...(tableOf(list) ? [`# roll is what a ${list.table} roll gives it on the table: a number, or a range like 3-4.`] : []),
    '# gives is what a new character holding it starts with: "Rope, Lantern, 3x Rations".',
    ...(partIsOn(def, 'bank') ? [`# money is what they start with too, a number or a roll: ${moneyExample(def)}.`] : []),
    ...(improving(def, list) ? [`# improvements is where it gives each improvement made on LEVELS, its levels or every so many from one: "${improvementsExample(def)[0]}".`] : []),
    ...(swapping(list) ? ['# swaps is how many of the spells it taught may be swapped at a level up, over all its features.'] : []),
    `# refill is one of this system's rests, by name: ${rests.length ? rests.join(', ') : 'none (it has none on)'}. It needs uses.`,
    ...backNote(list.options.flatMap(featureList)),
    unlocksByLevel(def, list)
      ? `# level is when a feature unlocks, 1 to 30${followed.length ? `: the level of the pick that opened it (${followed.join(', ')})` : ''}. Features of one name at several levels are told apart by level.`
      : `# ${many} has no levels, so features have no level.`,
    ...takesNote(def),
    '# Modifiers, rolls and the lists a feature opens are set in the builder; an import never changes them.',
  ];
};

/**
 * The options' columns: a levelled list's have a die (R1a), a list with a table's a roll (7a5b); each what
 * it gives (7c4e), the money only with the bank on, and a class's improvements (8L2b) where LEVELS has one ON EACH CLASS.
 */
const optionColumns = (def: Definition, list: ChoiceList) => ['name, description, requires', ...(list.levelled ? ['die'] : []), ...(tableOf(list) ? ['roll'] : []), 'gives', ...(partIsOn(def, 'bank') ? ['money'] : []), ...(improving(def, list) ? ['improvements'] : []), ...(swapping(list) ? ['swaps'] : [])].join(', ');
/** Whether an option of it says how many spells it MAY SWAP (2026-12-29): a column only then, though a file may always give one. */
const swapping = (list: ChoiceList) => list.options.some((o) => o.swaps !== undefined);

/** Whether a list's options place improvements: a class, in a system with one ON EACH CLASS (backend choicesImport.js). */
const improving = (def: Definition, list: ChoiceList) => list.levelled === true && classImprovements(def).length > 0;

/** The example's two cells: the first improvement at D&D's levels, then every 4 from 4. */
const improvementsExample = (def: Definition): [string, string] => {
  const [first] = classImprovements(def);
  const name = first ? first.label || first.id : '';
  return [`${name}: 4 8 12 16 19`, `${name}: every 4 from 4`];
};

/** An option's die, roll, gifts and improvements cells, where it has them. */
const optionExtras = (def: Definition, list: ChoiceList, die: string, roll: string, gives: string, money: string, improvements = '') => [
  ...(list.levelled ? [die] : []), ...(tableOf(list) ? [roll] : []), gives, ...(partIsOn(def, 'bank') ? [money] : []), ...(improving(def, list) ? [improvements] : []),
];

/** What an option's money reads as in a file (backend creation.js giftMoneyText). */
export const giftMoneyText = (def: Definition, money: Record<string, unknown> | undefined): string => moneyRows(def)
  .filter((r) => isObject(money?.[r.id]))
  .map((r) => {
    const one = money?.[r.id] as { how: string; amount?: number; each?: string };
    const value = one.how === 'roll' ? String(one.each) : r.currency ? formatAmount(r.currency as Currency, one.amount ?? 0) : String(one.amount);
    return r.currency ? `${r.name}: ${value}` : value;
  }).join('; ');

/** The money cell a file's notes and example show: the system's first currency, or bare. */
const moneyExample = (def: Definition): string => {
  const [first] = moneyRows(def);
  return first.currency ? `${first.name}: 3d6 * 10` : '3d6 * 10';
};

/** The example's two options' rolls: the table shared between them. */
const evenTwo = (list: ChoiceList): [string, string] => {
  const rolls = list.table ? evenRolls([{ id: 'a' }, { id: 'b' }], list.table) : {};
  return [rolls.a ?? '', rolls.b ?? ''];
};

const featureColumns = (def: Definition, list: ChoiceList) => ['option, feature', ...(unlocksByLevel(def, list) ? ['level'] : []), 'words, uses, refill', ...backHeads(list.options.flatMap(featureList)), ...takesHeads(def)].join(', ');

/** DOWNLOAD EXAMPLE: a file in the right shape for this list, with made-up rows to replace. */
export const exampleFile = (def: Definition, list: ChoiceList): string => {
  const many = (list.many || list.id).toUpperCase();
  const rests = restNames(def).offered;
  const [first, second] = [rests[0] ?? '', rests[1] ?? rests[0] ?? ''];
  const stat = allStats(def).map((s) => s.id).find((id) => typeof id === 'string');
  const byLevel = unlocksByLevel(def, list);
  const f = (option: string, feature: string, level: number, words: string, uses = '', refill = '') =>
    row(option, feature, ...(byLevel ? [level] : []), words, uses, uses ? refill : '', ...backHeads(list.options.flatMap(featureList)).map(() => ''), ...takesHeads(def).map(() => (uses ? firstKind(def) : '')));
  return [
    ...head(def, list, rests, [
      `# ${many} for ${def.name || 'this system'}, to import on the builder's CHOICES page (IMPORT on the ${many} list).`,
      '# The rows below are made up, to show the shape: replace them with your own.',
    ]),
    '',
    '[options]',
    optionColumns(def, list),
    row('Veteran', 'Has seen worse, and says so.', stat ? `@${stat} >= 13` : '', ...optionExtras(def, list, 'd10', evenTwo(list)[0], 'Crowbar, 3x Rations', moneyExample(def), improvementsExample(def)[0]), ...(swapping(list) ? [1] : [])),
    row('Scholar', 'Reads everything twice.', '', ...optionExtras(def, list, 'd6', evenTwo(list)[1], '', '', improvementsExample(def)[1]), ...(swapping(list) ? [''] : [])),
    '',
    '[features]',
    featureColumns(def, list),
    f('Veteran', 'Hard to Rattle', 1, 'Keeps a cool head when it counts.'),
    f('Veteran', 'Second Wind', 2, 'Catch your breath and keep going.', '1', first),
    f('Scholar', 'Flash of Insight', 1, 'Know the answer, once.', '2', second),
    ...(byLevel ? [f('Scholar', 'Training', 4, 'Raise one stat.'), f('Scholar', 'Training', 8, 'Raise one stat.')] : []),
    '',
  ].join('\n');
};

const ALSO: Record<string, string> = { healing: 'healing', spends: 'what it spends', putsOn: 'the condition it puts on', modifier: 'modifiers', resistance: 'resistances', roll: 'rolls it gives', change: 'roll changes', choice: 'a list it opens' };

/** DOWNLOAD THIS LIST: what the list holds now, to keep as a copy or edit and import back. */
export const listFile = (def: Definition, list: ChoiceList): string => {
  const many = (list.many || list.id).toUpperCase();
  const rests = restNames(def);
  const byLevel = unlocksByLevel(def, list);
  const lines = [
    ...head(def, list, rests.offered, [
      `# ${many} in ${def.name || 'this system'} as it is now. Edit it and import it back on the same list; rows left as they are change nothing.`,
    ]),
    '',
    '[options]',
    optionColumns(def, list),
    ...list.options.map((o) => row(o.label, o.description ?? '', o.requires ?? '', ...optionExtras(def, list, Number.isInteger(o.die) ? `d${o.die}` : '', o.roll ?? '', kitItemsText(o.gives?.items ?? []), giftMoneyText(def, o.gives?.money), improvementsText(def, o.improvements)), ...(swapping(list) ? [o.swaps ?? ''] : []))),
    '',
    '[features]',
    featureColumns(def, list),
  ];
  const all = list.options.flatMap(featureList);
  for (const o of list.options) {
    for (const f of featureList(o)) {
      const also = kindsOf(f).filter((k) => ALSO[k]).map((k) => ALSO[k]);
      if (also.length) lines.push(`# ${o.label} · ${f.label} also has ${also.join(', ')}, set in the builder`);
      const uses = isObject(f.uses) && f.uses.count !== undefined ? String(f.uses.count) : '';
      const refill = uses && typeof f.uses?.refill === 'string' ? rests.of(f.uses.refill) : '';
      lines.push(row(o.label, f.label, ...(byLevel ? [levelOf(f)] : []), f.text ?? '', uses, refill, ...backCells(all, f, rests.of), ...takesHeads(def).map(() => takesWords(def, f.takes))));
    }
  }
  return [...lines, ''].join('\n');
};

/** The definition with a previewed list put in place of the one of its id. */
export const withImported = (def: Definition, list: ChoiceList): Definition => ({
  ...def,
  choices: (Array.isArray(def.choices) ? def.choices : []).map((c) => (isObject(c) && c.id === list.id ? list : c)),
});

/** Where line `line` (from 1) is in `text`, to select it. */
export const lineRange = (text: string, line: number): { from: number; to: number } => {
  let from = 0;
  for (let n = 1; n < line; n += 1) {
    const next = text.indexOf('\n', from);
    if (next < 0) return { from: text.length, to: text.length };
    from = next + 1;
  }
  const end = text.indexOf('\n', from);
  return { from, to: (end < 0 ? text.length : end) - (text[end - 1] === '\r' ? 1 : 0) };
};

const PART_NAMES: Record<ImportPart['part'], string> = { description: 'WHAT IT IS', requires: 'REQUIRES', die: 'HIT DIE', roll: 'ROLL', gives: 'GIVES', money: 'STARTING MONEY', improvements: 'IMPROVEMENTS', level: 'LEVEL', words: 'WORDS', uses: 'USES', refill: 'REFILL', back: 'GIVES BACK', also: 'ALSO AT', 'also back': 'ALSO GIVES BACK', takes: 'TAKES', swaps: 'MAY SWAP' };
const short = (s: string) => (s.length > 60 ? `${s.slice(0, 59)}…` : s);

/** One change as the preview says it: WHAT IT IS "Reads the weave." → "Reads it, and bends it.". */
export const partText = (def: Definition, p: ImportPart): string => {
  const rests = restList(def);
  const shown = (v: string | number) => {
    if (v === '' || v === undefined || v === null) return 'nothing';
    if (p.part === 'refill') return (rests.find((r) => r.id === v)?.name ?? String(v)).toUpperCase();
    return p.part === 'description' || p.part === 'words' ? `"${short(String(v))}"` : String(v);
  };
  return `${PART_NAMES[p.part]} ${shown(p.from)} → ${shown(p.to)}`;
};

/** A new feature as the preview says it: SOLDIER · RALLY · LEVEL 2 · 1 USE, SHORT REST. */
export const addedFeatureText = (def: Definition, f: ImportPreview['added']['features'][number]): string => {
  const rest = f.refill ? restList(def).find((r) => r.id === f.refill)?.name ?? f.refill : '';
  return [f.option, f.feature, ...(f.level ? [`LEVEL ${f.level}`] : []),
    ...(f.uses ? [`${f.uses} USE${f.uses === '1' ? '' : 'S'}${rest ? `, ${rest}` : ''}`] : [])].join(' · ').toUpperCase();
};
