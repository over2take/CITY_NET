// Numbers in words (the user, 2026-12-12: "Eldritch Blast telling the player how many beams they have now"; approved mockup
// docs/mockups/actions-tab.html, section 5, 2026-12-16): a formula between braces in a description is worked out for whoever reads it,
//
//   "You fire {if(@level >= 5, 2, 1)} beams."    read at level 6 as    "You fire 2 beams."
//
// It is read in the WORDS of an item (a spell), a feature, an improvement and a move, and in what a character's own gear line says of
// itself. The words are kept, and go into every file, as written; the sheet is told what each formula comes to on its character
// (`_worked.words`, by the formula's text), so wherever the words are shown they read the same.
//
// A formula that can't be worked out (a slip, a name since deleted) is left out, and the words show as typed: words never stop a
// game being published or a sheet being saved.

const { parse, evaluate, references } = require('./expression');
const { ruleValue } = require('./rules');
const { tablesOf, lookupIn } = require('./derived');

/** The most different formulas worked out for one character, and the longest: a sheet is never made to work out a book. */
const LIMITS = { formulas: 300, length: 1000 };

const isPlainObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const list = (v) => (Array.isArray(v) ? v.filter(isPlainObject) : []);
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

/** The formulas between braces in `text`, trimmed, in order; empty braces are only braces. */
const formulasIn = (text) => (typeof text !== 'string' || !text.includes('{') ? []
  : [...text.matchAll(/\{([^{}]*)\}/g)].map((m) => m[1].trim()).filter((f) => f && f.length <= LIMITS.length));

/** Every text a character may read: the game's items, features, improvements and moves, and their own gear lines'. */
const textsOf = (definition, data) => {
  const items = list(isPlainObject(definition.items) ? definition.items.list : undefined);
  const options = list(definition.choices).flatMap((c) => list(c.options));
  let lines = isPlainObject(data) ? data.inventory : undefined;
  if (typeof lines === 'string' && lines.includes('{')) { try { lines = JSON.parse(lines); } catch { lines = []; } }
  return [
    // Their own first: a line rewritten by hand is never the one left out where a game has too many.
    ...list(lines).map((l) => l.description),
    ...items.flatMap((i) => [i.description, ...list(i.features).map((f) => f.text)]),
    ...options.flatMap((o) => list(o.features).map((f) => f.text)),
    ...list(isPlainObject(definition.levels) ? definition.levels.improvements : undefined).map((i) => i.text),
    ...list(isPlainObject(definition.moves) ? definition.moves.list : undefined).map((m) => m.text),
  ];
};

/** Reads formulas on one character: the sheet with its modifiers and levels worked out once, however many are read. */
const readerOn = (definition, data) => {
  const { effectiveData, namesOf, ownableOf } = require('./choices');
  const sheet = effectiveData(definition, data);
  const names = namesOf(definition);
  const ownable = ownableOf(definition);
  const tables = tablesOf(isPlainObject(definition.lookups) ? definition.lookups : undefined);
  const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
  return (text) => {
    try {
      const tree = parse(text, (name) => own(tables, name));
      // A name the game hasn't got would quietly count as 0, and "You fire 0 beams" is worse than the formula as typed.
      const { fields, has } = references(tree);
      if ([...fields].some((f) => !names.has(f)) || [...has].some((h) => !ownable.has(h))) return null;
      const n = evaluate(tree, {
        field: (name) => num(sheet[name]),
        rule: (name) => ruleValue(name, sheet),
        table: (name, x) => lookupIn(own(tables, name) ? tables[name] : [], x),
      });
      return Number.isFinite(n) ? Math.round(n * 100) / 100 : null;
    } catch { return null; }
  };
};

/** What each formula in the words this character may read comes to, by its text; null where there are none. */
const wordsWorked = (definition, data) => {
  const formulas = [...new Set(textsOf(definition, data).flatMap(formulasIn))].slice(0, LIMITS.formulas);
  if (!formulas.length) return null;
  const read = readerOn(definition, data);
  const worked = formulas.map((f) => [f, read(f)]).filter(([, n]) => n !== null);
  return worked.length ? Object.fromEntries(worked) : null;
};

/** A number as words say it: a proper minus, no trailing zeros. */
const said = (n) => (n < 0 ? `−${-n}` : String(n));

/** `text` as this character reads it, for what the server says itself (a gift's notice): each formula its number, or as typed. */
const readWords = (definition, data, text) => {
  if (!formulasIn(text).length) return text;
  const read = readerOn(definition, data);
  return text.replace(/\{([^{}]*)\}/g, (raw, f) => { const n = f.trim() ? read(f.trim()) : null; return n === null ? raw : said(n); });
};

module.exports = { LIMITS, formulasIn, wordsWorked, readWords };
