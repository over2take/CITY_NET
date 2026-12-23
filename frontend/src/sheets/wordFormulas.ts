// Numbers in words (2026-12-22; approved mockup docs/mockups/actions-tab.html, section 5): a {formula} in a description reads as what it
// comes to on the character, "You fire {if(@level >= 5, 2, 1)} beams" as "You fire 2 beams". The server works each out
// (backend systemBuilder/wordFormulas.js), by its text, into `_worked.words`; here they are only put in place. One with no number (a
// slip, no character to read it on) stays as typed. Pure.

/** What each formula comes to, by its text, as the server worked it out. */
export type WordNumbers = Record<string, number>;

/** A worked value's numbers, those that are numbers. */
export const wordNumbers = (v: unknown): WordNumbers => (v && typeof v === 'object' && !Array.isArray(v)
  ? Object.fromEntries(Object.entries(v as Record<string, unknown>).filter((e): e is [string, number] => typeof e[1] === 'number' && Number.isFinite(e[1]))) : {});

/** `text` with each {formula} the character has a number for put in its place. */
export const readWords = (text: string, numbers: WordNumbers): string => (!text.includes('{') ? text
  : text.replace(/\{([^{}]*)\}/g, (raw, f: string) => {
    const key = f.trim();
    if (!Object.prototype.hasOwnProperty.call(numbers, key)) return raw;
    const n = numbers[key];
    return n < 0 ? `−${-n}` : String(n);
  }));
