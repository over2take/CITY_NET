import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
import type { Definition } from '../systemsApi';
import { choiceLists, withFeature } from '../choices';
import { listFile, exampleFile, partText } from '../choicesImport';
import { itemsListFile, exampleItemsFile } from '../itemsImport';

/** GIVES BACK SOME (2026-12-29) in the files: a `back` column where something has it, read back by the server unchanged; and what is kept. */
const req = createRequire(import.meta.url);
const { readChoicesFile } = req('../../../../backend/systemBuilder/choicesImport.js');
const { readItemsFile } = req('../../../../backend/systemBuilder/itemsImport.js');

const GAME = (back?: string): Definition => ({
  format: 1, name: 'Wandmoor',
  stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'wit', label: 'Wit' }] }],
  choices: [{ id: 'kits', one: 'Kit', many: 'Kits', options: [{ id: 'mage', label: 'Mage', features: [{ id: 'spark', label: 'Spark', uses: { count: '5', refill: 'short_rest', ...(back ? { back } : {}) } }, { id: 'hum', label: 'Hum' }] }] }],
  items: { list: [{ id: 'wand', label: 'Wand', features: [{ id: 'fear', label: 'Fear', uses: { count: '7', refill: 'long_rest', ...(back ? { back } : {}) } }, { id: 'glow', label: 'Glow' }] }] },
} as unknown as Definition);
const NOTE = '# back is how many uses that rest gives back';

describe('the files', () => {
  it('a list\'s: the column and its note, and back in unchanged', () => {
    const def = GAME('1d6 + 1');
    const list = choiceLists(def)[0];
    const file = listFile(def, list);
    expect(file).toContain('\noption, feature, words, uses, refill, back\nMage, Spark, , 5, Short rest, 1d6 + 1\nMage, Hum, , , , \n');
    expect(file).toContain(NOTE);
    expect(readChoicesFile(def, 'kits', file)).toMatchObject({ ok: true, changes: 0, skipped: [], list });
    expect(readChoicesFile(def, 'kits', exampleFile(def, list)).skipped).toEqual([]);
    expect(partText(def, { part: 'back', from: '', to: '1d4' })).toBe('GIVES BACK nothing → 1d4');
  });

  it('the items\', the same', () => {
    const def = GAME('1d6 + 1');
    const file = itemsListFile(def);
    expect(file).toContain('\nitem, feature, words, uses, refill, back\nWand, Fear, , 7, Long rest, 1d6 + 1\nWand, Glow, , , , \n');
    expect(file).toContain(NOTE);
    expect(readItemsFile(def, file)).toMatchObject({ ok: true, changes: 0, skipped: [], items: def.items });
    expect(readItemsFile(def, exampleItemsFile(def)).skipped).toEqual([]);
  });

  it('a game with none: neither the column nor the note', () => {
    const def = GAME();
    for (const file of [listFile(def, choiceLists(def)[0]), exampleFile(def, choiceLists(def)[0]), itemsListFile(def), exampleItemsFile(def)]) {
      expect(file).toContain('uses, refill\n');
      expect(file).not.toContain(NOTE);
    }
  });
});

it('kept only where a rest refills them', () => {
  const uses = (patch: object) => (choiceLists(withFeature(GAME('2'), 'kits', 'mage', 'spark', { uses: patch } as never))[0].options[0].features as { uses?: object }[])[0].uses;
  expect(uses({ count: '5', refill: 'short_rest', back: '3' })).toEqual({ count: '5', refill: 'short_rest', back: '3' });
  expect(Object.keys(uses({ count: '5', refill: 'short_rest', back: undefined })!)).toEqual(['count', 'refill']);
  expect(uses({ count: '5', refill: '', back: '3' })).toEqual({ count: '5' });
});
