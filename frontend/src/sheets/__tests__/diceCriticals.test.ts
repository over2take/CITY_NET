import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
import { diceCriticalOf, diceCriticalWords, LIMITS, START, withDiceCritical, type DiceCritical } from '../diceCriticals';
import { waitingOn, withHouseRules, withoutHouseRule } from '../houseRules';
import type { Definition } from '../systemsApi';

/** A critical from the damage dice as the builder reads and writes it (approved mockup rolls-that-change-things, part 3), held to the server's. */

const req = createRequire(import.meta.url);
const server = req('../../../../backend/systemBuilder/diceCriticals.js');
const serverRules = req('../../../../backend/systemBuilder/houseRules.js');
const { checkDefinition } = req('../../../../backend/systemBuilder/definition.js');

const GAME = { format: 1, name: 'Gore', house_rules: [{ id: 'gore', name: 'GORE' }], stats: [{ id: 'main', label: 'MAIN', stats: [{ id: 'might', label: 'Might' }] }] } as unknown as Definition;
const said = (def: Definition) => (def.damage as { dice_critical?: object } | undefined)?.dice_critical;

it('the same limits and start; every setting made passes the server\'s checks and is read the same', () => {
  expect(LIMITS).toEqual(server.LIMITS);
  expect(START.many).toBe(server.START.many);
  const patches: Partial<DiceCritical>[] = [{}, { many: 3 }, { face: 5 }, { adds: '1d6 + @might' }, { stops: true }, { says: 'Ouch.' }, { with: 'gore' }, { many: 99, face: 999 }, { many: 0, face: 0 }];
  for (const patch of patches) {
    const def = withDiceCritical(GAME, { on: true, ...patch });
    expect(checkDefinition(def).problems, JSON.stringify(patch)).toEqual([]);
    const c = diceCriticalOf(def);
    expect(server.diceCriticalOf(def)).toEqual({ many: c.many, face: c.face, adds: c.adds || null, past: !c.stops, says: c.says || null });
  }
});
it('stores only what is said, and keeps it while it is off', () => {
  expect(said(withDiceCritical(GAME, { on: true }))).toEqual({ on: true });
  const on = withDiceCritical({ ...GAME, damage: { apply: 'auto' } } as Definition, { on: true, adds: '5', many: 3 });
  expect(on.damage).toEqual({ apply: 'auto', dice_critical: { on: true, many: 3, adds: '5' } });
  expect(said(withDiceCritical(on, { on: false }))).toEqual({ many: 3, adds: '5' });
  expect(withDiceCritical(on, { on: false, many: 2, adds: ' ' }).damage).toEqual({ apply: 'auto' });
});
it('in words', () => {
  const words = (patch: Partial<DiceCritical>) => diceCriticalWords(withDiceCritical(GAME, { on: true, ...patch }));
  expect(diceCriticalWords(GAME)).toBe('The damage\'s own dice make no critical.');
  expect(words({})).toBe('For example: a rifle does 4d6. If 2 or more of those dice show their highest face, a 6 on a d6, the hit is critical.');
  expect(words({ face: 5, adds: '5', says: 'Ouch' })).toBe('For example: a rifle does 4d6. If 2 or more of those dice show 5 or more, the hit is critical and does 5 more, which armor doesn\'t stop. The log says "Ouch".');
  expect(words({ adds: '5', stops: true })).toContain('does 5 more, before armor.');
});
it('waits on its house rule: said there, off with it as the server has it, freed when the rule goes', () => {
  const def = withDiceCritical({ ...GAME, damage: { critical: { is: 'face', only_with: 'gore' } } } as Definition, { on: true, with: 'gore' });
  expect(waitingOn(def, 'gore').map((w) => w.label)).toEqual(['Critical hits', 'From the damage dice']);
  for (const on of [new Set<string>(), new Set(['gore'])]) expect(withHouseRules(def, on).damage).toEqual(serverRules.withHouseRules(def, on).damage);
  expect(diceCriticalOf(withHouseRules(def, new Set())).on).toBe(false);
  expect(withoutHouseRule(def, 'gore').damage).toEqual({ critical: { is: 'face' }, dice_critical: { on: true } });
});
