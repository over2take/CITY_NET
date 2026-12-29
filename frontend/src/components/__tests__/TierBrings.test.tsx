import React, { useState } from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup, within, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRequire } from 'module';

import { TierBrings } from '../TierBrings';
import type { Definition } from '../../sheets/systemsApi';
import { LIMITS, tierList, tidyBrings, type Brought, type Tier } from '../../sheets/npcs';
import { withoutItem } from '../../sheets/items';
import { withoutColumn, withoutType } from '../../sheets/itemTypes';
import { newThing, thingAs, thingWords, withThing, THING_ID } from '../../sheets/tierThings';

/**
 * What an NPC tier brings (approved mockup features-and-dice, 2026-12-28): items found by name, things of its own written here, and what
 * it resists. What each change makes is checked by the server's own code.
 */

const req = createRequire(import.meta.url);
const { checkDefinition } = req('../../../../backend/systemBuilder/definition.js');
const { LIMITS: SERVER } = req('../../../../backend/systemBuilder/tierBrings.js');

afterEach(cleanup);

const BITE: Brought = { name: 'Bite', type: 'weapons', values: { hit: '1d20 + 7', damage: '1d6 PIERCING', heavy: true } };
const game = (tier: Partial<Tier> = {}): Definition => ({
  format: 1, name: 'Fangs', core: { health: { model: 'pool' } },
  items: {
    types: [
      { id: 'things', label: 'THINGS', one: 'THING', columns: [{ id: 'note', label: 'NOTE', kind: 'text' }, { id: 'price', label: 'PRICE', kind: 'number' }] },
      { id: 'weapons', label: 'WEAPONS', one: 'WEAPON', columns: [{ id: 'hit', label: 'HIT', kind: 'dice' }, { id: 'damage', label: 'DAMAGE', kind: 'damage' }, { id: 'heavy', label: 'HEAVY', kind: 'mark' }, { id: 'note', label: 'NOTE', kind: 'text' }] },
    ],
    list: [{ id: 'club', label: 'Club', type: 'weapons' }, { id: 'draught', label: 'Healing Draught', type: 'things' }],
  },
  npc: { tiers: [{ id: 'troll', label: 'TROLL', ...tier }, { id: 'rat', label: 'RAT' }] },
}) as unknown as Definition;

const open = (start = game()) => {
  const kept = { def: start };
  const Harness = () => {
    const [def, setDef] = useState(start);
    return <TierBrings definition={def} edit={(next) => { kept.def = next; setDef(next); }} tier={tierList(def)[0]} />;
  };
  render(<Harness />);
  return { tier: () => tierList(kept.def)[0], def: () => kept.def };
};
const problems = (def: Definition) => checkDefinition(def).problems;
const click = (name: string | RegExp) => userEvent.click(screen.getByRole('button', { name }));

describe('BRINGS', () => {
  it('finds an item by name, and brings as many as said', async () => {
    const { tier, def } = open();
    await click('+ FROM ITEMS');
    await userEvent.type(screen.getByLabelText('Find an item it brings'), 'heal');
    expect(screen.queryByRole('button', { name: 'CLUB' })).toBeNull();
    await click('HEALING DRAUGHT');
    expect(tier().brings).toEqual([{ item: 'draught' }]);
    expect(screen.queryByLabelText('Find an item it brings')).toBeNull();
    fireEvent.change(screen.getByLabelText('How many Healing Draught'), { target: { value: '3' } });
    expect(tier().brings).toEqual([{ item: 'draught', qty: 3 }]);
    fireEvent.change(screen.getByLabelText('How many Healing Draught'), { target: { value: '0' } });
    expect(tier().brings).toEqual([{ item: 'draught', qty: 3 }]);
    fireEvent.change(screen.getByLabelText('How many Healing Draught'), { target: { value: '1' } });
    expect(tier().brings).toEqual([{ item: 'draught' }]);
    expect(screen.getByTestId('brings-1').textContent).toContain('From ITEMS, as it is there.');
    expect(screen.queryByRole('button', { name: 'Edit Healing Draught' })).toBeNull();
    // One brought already isn't offered again; Enter takes the first found.
    await click('+ FROM ITEMS');
    expect(screen.queryByRole('button', { name: 'HEALING DRAUGHT' })).toBeNull();
    await userEvent.type(screen.getByLabelText('Find an item it brings'), '{Enter}');
    expect(tier().brings).toEqual([{ item: 'draught' }, { item: 'club' }]);
    expect(problems(def())).toEqual([]);
  });

  it('writes one of its own, an attack where a type attacks, on no list', async () => {
    const { tier, def } = open();
    await click('+ WRITE ONE');
    expect(tier().brings).toEqual([{ name: 'Attack', type: 'weapons' }]);
    fireEvent.change(screen.getByLabelText('Thing name'), { target: { value: 'Claws' } });
    fireEvent.change(screen.getByLabelText('HIT'), { target: { value: '1d20 + 7' } });
    fireEvent.change(screen.getByLabelText('NOTE'), { target: { value: 'reach' } });
    expect(tier().brings).toEqual([{ name: 'Claws', type: 'weapons', values: { hit: '1d20 + 7', note: 'reach' } }]);
    expect(screen.getByTestId('brings-1').textContent).toContain('HIT 1d20 + 7 · NOTE reach');
    expect(JSON.stringify(def().items)).toBe(JSON.stringify(game().items));
    expect(problems(def())).toEqual([]);
    // Another type keeps the columns both have; a price is asked of nobody.
    await userEvent.selectOptions(screen.getByLabelText('TYPE'), 'things');
    expect(tier().brings).toEqual([{ name: 'Claws', type: 'things', values: { note: 'reach' } }]);
    expect(screen.queryByLabelText('PRICE')).toBeNull();
    fireEvent.change(screen.getByLabelText('NOTE'), { target: { value: '' } });
    expect(tier().brings).toEqual([{ name: 'Claws', type: 'things' }]);
    await click('DONE');
    expect(screen.queryByLabelText('Thing name')).toBeNull();
    await click('Edit Claws');
    expect(screen.getByLabelText('Thing name')).toBeTruthy();
    await click('Remove Claws');
    expect(tier()).not.toHaveProperty('brings');
  });

  it('how its own attack attacks and what it plays, as an item says them; gone where it can\'t attack (2026-12-29)', async () => {
    const { tier, def } = open(game({ brings: [BITE] }));
    await click('Edit Bite');
    const pick = (name: string, value: string) => fireEvent.change(screen.getByRole('combobox', { name }), { target: { value } });
    expect(within(screen.getByRole('combobox', { name: 'ATTACKS' })).getAllByRole('option').map((o) => o.textContent)).toEqual(['AS ITS TYPE: MELEE', 'MELEE', 'RANGED']);
    pick('ATTACKS', 'ranged');
    expect(tier().brings).toEqual([{ ...BITE, attacks: 'ranged' }]);
    expect(screen.getByRole('option', { name: 'AS RANGED STARTS: SHOT' })).toBeTruthy();
    pick('ANIMATION', 'blast');
    expect(tier().brings).toEqual([{ ...BITE, attacks: 'ranged', animation: 'blast' }]);
    expect((screen.getByRole('combobox', { name: 'ANIMATION' }) as HTMLSelectElement).value).toBe('blast');
    // Its other fields leave both.
    fireEvent.change(screen.getByLabelText('HIT'), { target: { value: '1d20 + 8' } });
    expect(tier().brings![0]).toMatchObject({ attacks: 'ranged', animation: 'blast' });
    expect(problems(def())).toEqual([]);
    pick('ATTACKS', ''); pick('ANIMATION', '');
    expect(Object.keys(tier().brings![0])).toEqual(['name', 'type', 'values']);
    pick('ATTACKS', 'ranged'); pick('ANIMATION', 'blast'); pick('TYPE', 'things');
    expect(Object.keys(tier().brings![0]).sort()).toEqual(['name', 'type', 'values'].filter((k) => k in tier().brings![0]).sort());
    expect(screen.queryByRole('combobox', { name: 'ATTACKS' })).toBeNull();
  });

  it('stops at the most, the server\'s own', () => {
    expect([LIMITS.brings, LIMITS.thing, LIMITS.qty]).toEqual([SERVER.brings, SERVER.name, SERVER.qty]);
    open(game({ brings: Array.from({ length: LIMITS.brings }, (_, i) => ({ name: `T${i}` })) }));
    expect((screen.getByRole('button', { name: '+ WRITE ONE' }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole('button', { name: '+ FROM ITEMS' }) as HTMLButtonElement).disabled).toBe(true);
  });
});

describe('RESISTANCES', () => {
  it('are kept as a feature\'s, and gone with the last', async () => {
    const { tier, def } = open();
    const group = within(screen.getByRole('group', { name: 'Resists' }));
    await userEvent.click(group.getByRole('button', { name: '+ RESISTANCE' }));
    await userEvent.selectOptions(group.getByLabelText('Resistance 1: kind'), 'vulnerable');
    await userEvent.selectOptions(group.getByLabelText('Resistance 1: type'), 'fire');
    expect(tier().resistances).toEqual([{ kind: 'vulnerable', type: 'fire' }]);
    expect(problems(def())).toEqual([]);
    await userEvent.click(group.getByRole('button', { name: 'Remove resistance 1' }));
    expect(tier()).not.toHaveProperty('resistances');
  });
});

describe('what is taken off the ITEMS page', () => {
  const start = game({ brings: [{ item: 'club' }, BITE, { item: 'draught' }] });
  const brings = (def: Definition) => tierList(def)[0].brings;

  it('an item goes from every tier', () => {
    expect(brings(withoutItem(start, 'club'))).toEqual([BITE, { item: 'draught' }]);
    expect(tierList(withoutItem(game({ brings: [{ item: 'club' }] }), 'club'))[0]).toEqual({ id: 'troll', label: 'TROLL' });
  });

  it('a column takes its value, a type all of them', () => {
    expect(brings(withoutColumn(start, 'weapons', 'heavy'))![1]).toEqual({ ...BITE, values: { hit: '1d20 + 7', damage: '1d6 PIERCING' } });
    expect(brings(withoutType(start, 'weapons'))![1]).toEqual({ name: 'Bite', type: 'things' });
    expect(brings(withoutType(game({ brings: [{ ...BITE, attacks: 'ranged', animation: 'blast' }] }), 'weapons'))).toEqual([{ name: 'Bite', type: 'things' }]);
    expect(brings(withoutColumn(game({ brings: [{ ...BITE, attacks: 'ranged' }] }), 'weapons', 'heavy'))![0].attacks).toBe('ranged');
    expect(problems(withoutType(start, 'weapons'))).toEqual([]);
  });

  it('nothing else is touched', () => {
    expect(tidyBrings(start, ['club', 'draught'], [{ id: 'weapons', columns: [{ id: 'hit' }, { id: 'damage' }, { id: 'heavy' }] }])).toBe(start);
  });
});

describe('a thing of its own', () => {
  it('is in the draft only for its form, with an id no item has', () => {
    expect(THING_ID).not.toMatch(/^[a-z]/);
    expect((withThing(game(), BITE).items as { list: unknown[] }).list).toHaveLength(3);
  });
  it('is a plain thing in a game with no types, and says its marks by name', () => {
    expect(newThing({ format: 1, name: 'P' } as Definition)).toEqual({ name: 'Thing' });
    expect(thingWords(game(), BITE)).toBe('HIT 1d20 + 7 · DAMAGE 1d6 PIERCING · HEAVY');
    expect(thingAs(game(), BITE, 'things')).toEqual({ name: 'Bite', type: 'things' });
    // A column of one name but another kind isn't the same one.
    const other = JSON.parse(JSON.stringify(game()).replace('{"id":"note","label":"NOTE","kind":"text"},{"id":"price"', '{"id":"note","label":"NOTE","kind":"number"},{"id":"price"')) as Definition;
    expect(thingAs(other, { name: 'Hook', type: 'weapons', values: { note: 'barbed' } }, 'things')).toEqual({ name: 'Hook', type: 'things' });
  });
});
