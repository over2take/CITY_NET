import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
import { problemWhere } from '../problemNames';
import type { Definition } from '../systemsApi';

/** Where a problem is, in the GM's own names (2026-12-23): the server's ids, said as what each thing is called now. */

const { checkDefinition } = createRequire(import.meta.url)('../../../../backend/systemBuilder/definition.js');

const DEF = {
  format: 1, name: 'Hearth',
  conditions: { odd: { name: 'Dizzy', ends: 'never' }, prone: { ends: 'never' } },
  choices: [{ id: 'new_list', one: 'Class', many: 'Classes', levelled: true, options: [
    { id: 'new_option', label: 'Soldier', features: [{ id: 'new_feature', label: 'Tough', modifiers: [{ target: 'nowhere', amount: '1' }] }] }] }],
  items: { list: [{ id: 'new_item_2', label: 'Spark', in_shops: true }, { id: 'lamp', label: 'Lamp', needs: 'carried', features: [{ id: 'glow', label: 'Glows', modifiers: [{ target: 'nowhere', amount: '1' }] }] }] },
  npc: { tiers: [{ id: 'new_tier', label: 'Brute', hp: '@nowhere' }] },
} as unknown as Definition;

describe('problemWhere', () => {
  it('the server\'s own problems, each by the name the GM gave', () => {
    const said = checkDefinition(DEF).problems.map((p: { where: string }) => problemWhere(DEF, p.where));
    expect(said).toContain('item SPARK, price');
    expect(said.some((w: string) => w.startsWith('list CLASSES, option SOLDIER, feature TOUGH, modifier 1'))).toBe(true);
    expect(said.some((w: string) => w.startsWith('item LAMP, feature GLOWS, modifier 1'))).toBe(true);
    expect(said.some((w: string) => w.startsWith('npc tier BRUTE'))).toBe(true);
    expect(said.some((w: string) => w.startsWith('condition DIZZY'))).toBe(true);
    expect(said.join(' ')).not.toMatch(/new_/);
  });

  it('left as it was with no name to say, or nothing by that id', () => {
    expect(problemWhere(DEF, 'condition prone, ends')).toBe('condition prone, ends');
    expect(problemWhere(DEF, 'item 3')).toBe('item 3');
    expect(problemWhere(DEF, 'item gone, price')).toBe('item gone, price');
    expect(problemWhere(DEF, 'option new_option, die')).toBe('option new_option, die');
    expect(problemWhere(DEF, 'derived odd, formula')).toBe('derived odd, formula');
    expect(problemWhere({} as Definition, 'list new_list, option new_option')).toBe('list new_list, option new_option');
  });
});
