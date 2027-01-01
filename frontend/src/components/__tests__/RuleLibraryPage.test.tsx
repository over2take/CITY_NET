import React, { useState } from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup, within, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRequire } from 'module';

import { RuleLibraryPage } from '../RuleLibraryPage';
import type { Definition } from '../../sheets/systemsApi';
import { HINTS } from '../../sheets/builderHelp';

/**
 * The builder's RULE LIBRARY page (8c2; approved mockup docs/mockups/rule-library.html, 2026-11-26): WHEN HEALTH RUNS OUT, its
 * switch (DEATH SAVES on PARTS), its presets, and each number shown for the way picked. Every change held to the server's checks.
 */

const { checkDefinition } = createRequire(import.meta.url)('../../../../backend/systemBuilder/definition.js');
afterEach(cleanup);

const H: Definition = { format: 1, name: 'Hearth', stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'body', label: 'Body' }] }] };
const open = (start: Definition = H) => {
  const edits: Definition[] = [];
  const Harness = () => {
    const [def, setDef] = useState(start);
    return <RuleLibraryPage definition={def} edit={(next) => { edits.push(next); setDef(next); }} />;
  };
  render(<Harness />);
  return { edits, last: () => edits[edits.length - 1] };
};
const card = () => within(screen.getByRole('region', { name: 'When health runs out' }));
const pressed = (group: string) => card().getByRole('group', { name: group }).querySelector('[aria-pressed="true"]')?.textContent;
const dying = (def: Definition) => def.dying as Record<string, unknown>;
const turnOn = () => userEvent.click(card().getByRole('switch', { name: 'When health runs out' }));

describe('the card', () => {
  it('off to start, saying what it is and what starts it; nothing to fill in', () => {
    open();
    expect(card().getByRole('switch', { name: 'When health runs out' }).getAttribute('aria-checked')).toBe('false');
    expect(card().getByText(/It starts when this game's health runs out/).textContent).toContain('0 HP');
    expect(card().queryByRole('group', { name: 'Presets' })).toBeNull();
  });

  it('on: D&D 5E, its numbers shown, each with its "?"', async () => {
    const { last } = open();
    await turnOn();
    expect(dying(last()).way).toBe('count');
    expect(pressed('Presets')).toBe('D&D 5E');
    expect(pressed('How it goes')).toBe('SAVES COUNTED');
    expect((card().getByLabelText('THE SHEET SAYS') as HTMLInputElement).value).toBe('DYING');
    expect((card().getByRole('textbox', { name: 'The save\'s dice' }) as HTMLInputElement).value).toBe('1d20');
    expect((card().getByRole('textbox', { name: 'The save\'s target' }) as HTMLInputElement).value).toBe('10');
    expect(pressed('The save is')).toBe('AT LEAST');
    expect((card().getByLabelText('SUCCESSES TO LIVE') as HTMLInputElement).value).toBe('3');
    expect((card().getByLabelText('Natural 1') as HTMLInputElement).value).toBe('20');
    expect((card().getByLabelText('Natural 1 does') as HTMLSelectElement).value).toBe('back_up');
    expect(pressed('Hurt while down')).toBe('A FAILURE');
    expect(card().queryByLabelText('TURNS LEFT')).toBeNull();
    expect(card().queryByLabelText('GETS HARDER')).toBeNull();
    for (const k of ['library.presets', 'library.word', 'library.way', 'library.save', 'library.count', 'library.naturals', 'library.hurt', 'library.who'] as const) {
      expect(screen.getAllByLabelText(HINTS[k]).length, k).toBeGreaterThan(0);
    }
  });

  it('a preset writes its numbers; Cyberpunk RED under BODY, harder each save, no count', async () => {
    const { last } = open();
    await turnOn();
    await userEvent.click(card().getByRole('button', { name: 'CYBERPUNK RED' }));
    expect(dying(last())).toMatchObject({ way: 'once', word: 'MORTALLY WOUNDED', harder: 1, save: { dice: '1d10', way: 'under', target: '@body' } });
    expect(pressed('How it goes')).toBe('ONE FAIL IS DEATH');
    expect((card().getByLabelText('GETS HARDER') as HTMLInputElement).value).toBe('1');
    expect(card().queryByLabelText('SUCCESSES TO LIVE')).toBeNull();
    expect(checkDefinition(last()).problems).toEqual([]);
  });

  it('TURNS LEFT asks only for the turns; NO ROLL for neither', async () => {
    const { last } = open();
    await turnOn();
    await userEvent.click(within(card().getByRole('group', { name: 'How it goes' })).getByRole('button', { name: 'TURNS LEFT' }));
    expect(card().queryByRole('textbox', { name: 'The save\'s dice' })).toBeNull();
    expect(card().queryByRole('group', { name: 'On a natural' })).toBeNull();
    const turns = card().getByLabelText('TURNS LEFT') as HTMLInputElement;
    await userEvent.clear(turns);
    await userEvent.type(turns, '4');
    expect(dying(last()).turns).toBe(4);
    expect(pressed('Presets')).toBeUndefined();
    await userEvent.click(within(card().getByRole('group', { name: 'How it goes' })).getByRole('button', { name: 'NO ROLL' }));
    expect(card().queryByLabelText('TURNS LEFT')).toBeNull();
    expect(card().getByText(/the table decides what happens/)).toBeTruthy();
    expect(checkDefinition(last()).problems).toEqual([]);
  });

  it('the word, the save, the count, a natural and HURT WHILE DOWN, each as typed or picked', async () => {
    const { last, edits } = open();
    await turnOn();
    const word = card().getByLabelText('THE SHEET SAYS');
    await userEvent.clear(word);
    expect(word.getAttribute('aria-invalid')).toBe('true');
    await userEvent.type(word, 'Bleeding Out');
    expect(dying(last()).word).toBe('Bleeding Out');
    await userEvent.click(within(card().getByRole('group', { name: 'The save is' })).getByRole('button', { name: 'UNDER' }));
    expect(dying(last()).save).toMatchObject({ way: 'under' });
    const target = card().getByRole('textbox', { name: 'The save\'s target' });
    await userEvent.clear(target);
    await userEvent.type(target, '@body');
    expect((dying(last()).save as { target: string }).target).toBe('@body');
    const die = card().getByLabelText('FAILURES TO DIE');
    await userEvent.clear(die);
    await userEvent.type(die, '2');
    expect(dying(last()).to_die).toBe(2);
    await userEvent.selectOptions(card().getByLabelText('Natural 2 does'), 'dead');
    expect((dying(last()).naturals as unknown[])[1]).toEqual({ face: 1, then: 'dead' });
    await userEvent.click(card().getByRole('button', { name: 'Take off natural 1' }));
    expect(dying(last()).naturals).toEqual([{ face: 1, then: 'dead' }]);
    await userEvent.click(card().getByRole('button', { name: '+ NATURAL' }));
    expect(dying(last()).naturals).toEqual([{ face: 1, then: 'dead' }, { face: 20, then: 'dead' }]);
    // Six naturals at most: + NATURAL then can't be pressed.
    for (let i = 0; i < 4; i += 1) await userEvent.click(card().getByRole('button', { name: '+ NATURAL' }));
    expect((dying(last()).naturals as unknown[]).length).toBe(6);
    expect((card().getByRole('button', { name: '+ NATURAL' }) as HTMLButtonElement).disabled).toBe(true);
    // A number box written only with a whole number: something else typed writes nothing.
    const writes = edits.length;
    await userEvent.type(die, 'x');
    expect(edits.length).toBe(writes);
    await userEvent.click(within(card().getByRole('group', { name: 'Hurt while down' })).getByRole('button', { name: 'DEAD' }));
    expect(dying(last()).hurt).toBe('dead');
    expect(checkDefinition(last()).problems).toEqual([]);
  });

  it('DEAD MEANS (2026-12-22): the GM\'s words for DEAD, beside STABLE\'s', async () => {
    const { last } = open();
    await turnOn();
    const box = card().getByLabelText('DEAD MEANS');
    expect(box.getAttribute('placeholder')).toBe('HEAL on their HEALTH, or a rest, brings them back. Nothing on the sheet is lost.');
    fireEvent.change(box, { target: { value: 'Only a priest brings them back.' } });
    expect(dying(last()).dead_means).toBe('Only a priest brings them back.');
    expect(dying(last())).not.toHaveProperty('stable_means');
    expect((card().getByLabelText('STABLE MEANS') as HTMLInputElement).value).toBe('');
  });

  it('STABLE MEANS (8t4b): the GM\'s words for STABLE, typed; the box\'s own as the placeholder; emptied, gone', async () => {
    const { last } = open();
    await turnOn();
    const box = card().getByLabelText('STABLE MEANS');
    expect(box.getAttribute('placeholder')).toBe('No more saves. Healing above 0 clears it.');
    fireEvent.change(box, { target: { value: 'Back with 1 HP after 1d4 hours.' } });
    expect(dying(last()).stable_means).toBe('Back with 1 HP after 1d4 hours.');
    expect(card().getByRole('button', { name: 'D&D 5E' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.change(box, { target: { value: '' } });
    expect(dying(last())).not.toHaveProperty('stable_means');
  });

  it('WHO GOES DOWN: friendly and enemy NPCs each ticked, kept through a preset', async () => {
    const { last } = open();
    await turnOn();
    const enemy = card().getByRole('button', { name: 'ENEMY NPCS' });
    expect(enemy.getAttribute('aria-pressed')).toBe('false');
    await userEvent.click(enemy);
    expect(dying(last()).npcs).toEqual({ friendly: false, enemy: true });
    await userEvent.click(enemy);
    expect(dying(last()).npcs).toEqual({ friendly: false, enemy: false });
    await userEvent.click(card().getByRole('button', { name: 'ENEMY NPCS' }));
    await userEvent.click(card().getByRole('button', { name: 'FRIENDLY NPCS' }));
    await userEvent.click(card().getByRole('button', { name: 'CITIES WITHOUT NUMBER' }));
    expect(dying(last()).npcs).toEqual({ friendly: true, enemy: true });
    expect(card().getByRole('button', { name: 'ENEMY NPCS' }).getAttribute('aria-pressed')).toBe('true');
  });

  it('off again hides it and keeps it', async () => {
    const { last } = open();
    await turnOn();
    await userEvent.click(card().getByRole('button', { name: 'CYBERPUNK RED' }));
    await turnOn();
    expect(last().parts).toEqual({ death: { on: false } });
    expect(card().queryByRole('group', { name: 'Presets' })).toBeNull();
    await turnOn();
    expect(pressed('Presets')).toBe('CYBERPUNK RED');
  });
});

describe("STABILIZE (8c4b1)", () => {
  const HEALERS: Definition = {
    format: 1, name: 'Healers',
    stats: [{ id: 'skills', label: 'SKILLS', stats: [{ id: 'heal', label: 'Heal' }, { id: 'medicine', label: 'Medicine' }] }],
    rolls: [
      { id: 'check', label: 'Check', dice: [{ count: '1', sides: 20 }], add: '@this', by: ['heal', 'medicine'] },
      { id: 'hard', label: 'Hard', dice: [{ count: '2', sides: 6 }], add: '@this', by: ['heal'] },
    ],
    conditions: { frail: { name: 'Frail' } },
  };
  const part = () => within(screen.getByRole('region', { name: 'Stabilize' }));
  const stab = (def: Definition) => (def.dying as { stabilize?: Record<string, unknown> }).stabilize;

  it('a game with no rolls: none, the GM says, and why', async () => {
    open();
    await turnOn();
    expect((part().getByLabelText('THE HELPER ROLLS') as HTMLSelectElement).value).toBe('');
    expect(part().getByText(/this game has no rolls yet/)).toBeTruthy();
    expect(part().queryByLabelText('VS')).toBeNull();
  });

  it('D&D 5E finds MEDICINE; the field, its roll, VS, THEN, AND GET and DEAD AT ONCE each picked', async () => {
    const { last } = open(HEALERS);
    await turnOn();
    expect((part().getByLabelText('THE HELPER ROLLS') as HTMLSelectElement).value).toBe('medicine');
    expect((part().getByLabelText('VS') as HTMLInputElement).value).toBe('10');
    expect(part().queryByLabelText('Its roll')).toBeNull();
    await userEvent.selectOptions(part().getByLabelText('THE HELPER ROLLS'), 'heal');
    await userEvent.selectOptions(part().getByLabelText('Its roll'), 'hard');
    const vs = part().getByLabelText('VS');
    await userEvent.clear(vs);
    expect(vs.getAttribute('aria-invalid')).toBe('true');
    await userEvent.type(vs, '8 + @turns');
    await userEvent.click(within(part().getByRole('group', { name: 'Then they are' })).getByRole('button', { name: 'BACK WITH 1 HP' }));
    expect(part().queryByRole('switch', { name: 'Dead at once down again with it' })).toBeNull();
    await userEvent.selectOptions(part().getByLabelText('AND GET'), 'frail');
    await userEvent.click(part().getByRole('switch', { name: 'Dead at once down again with it' }));
    expect(part().getByText('DEAD AT ONCE')).toBeTruthy();
    // And off again.
    await userEvent.click(part().getByRole('switch', { name: 'Dead at once down again with it' }));
    expect(stab(last())!.again).toBeUndefined();
    await userEvent.click(part().getByRole('switch', { name: 'Dead at once down again with it' }));
    expect(stab(last())).toEqual({ field: 'heal', roll: 'hard', vs: '8 + @turns', then: 'back_up', gets: 'frail', again: true });
    expect(checkDefinition(last()).problems).toEqual([]);
    for (const k of ['library.helper', 'library.vs', 'library.then', 'library.gets', 'library.again'] as const) expect(screen.getAllByLabelText(HINTS[k]).length, k).toBeGreaterThan(0);
    // None: the GM says, and the rest goes with it.
    await userEvent.selectOptions(part().getByLabelText('THE HELPER ROLLS'), '');
    expect(stab(last())).toBeUndefined();
    expect(part().queryByLabelText('VS')).toBeNull();
  });

  it('CITIES WITHOUT NUMBER: HEAL vs 8 + @turns, BACK WITH 1 HP, FRAIL, dead at once', async () => {
    const { last } = open(HEALERS);
    await turnOn();
    await userEvent.click(card().getByRole('button', { name: 'CITIES WITHOUT NUMBER' }));
    expect(stab(last())).toEqual({ field: 'heal', vs: '8 + @turns', then: 'back_up', gets: 'frail', again: true });
    expect((part().getByLabelText('AND GET') as HTMLSelectElement).value).toBe('frail');
    expect(part().getByRole('switch', { name: 'Dead at once down again with it' }).getAttribute('aria-checked')).toBe('true');
  });
});

describe("LUCK (8c5b)", () => {
  const LUCKY: Definition = {
    format: 1, name: 'Lucky',
    stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'aim', label: 'Aim' }, { id: 'luck', label: 'Luck' }] }],
    rolls: [{ id: 'shoot', label: 'Shoot', dice: [{ count: '2', sides: 6 }], add: '@this', by: ['aim'] }],
  };
  const luckCard = () => within(screen.getByRole('region', { name: 'Luck' }));
  const luck = (def: Definition) => def.luck as Record<string, unknown>;

  it('off to start; on as CYBERPUNK RED, THE MOST the system\'s LUCK, each part with its "?"', async () => {
    const { last } = open(LUCKY);
    const sw = luckCard().getByRole('switch', { name: 'Luck' });
    expect(sw.getAttribute('aria-checked')).toBe('false');
    expect(luckCard().queryByRole('group', { name: 'Luck presets' })).toBeNull();
    await userEvent.click(sw);
    expect(luck(last())).toEqual({ name: 'LUCK', most: '@luck', each: 'plus', on: 'all', refills: ['end_of_session'] });
    expect(luckCard().getByRole('group', { name: 'Luck presets' }).querySelector('[aria-pressed="true"]')?.textContent).toBe('CYBERPUNK RED');
    expect((luckCard().getByRole('textbox', { name: 'The most luck' }) as HTMLInputElement).value).toBe('@luck');
    for (const k of ['library.luckPresets', 'library.luckName', 'library.luckMost', 'library.luckEach', 'library.luckOn', 'library.luckRefills'] as const) {
      expect(screen.getAllByLabelText(HINTS[k]).length, k).toBeGreaterThan(0);
    }
  });

  it('A DICE POOL GAME, then each part: CALLED, THE MOST, A DIE, ONLY THESE ROLLS, REFILLED BY', async () => {
    const { last } = open(LUCKY);
    await userEvent.click(luckCard().getByRole('switch', { name: 'Luck' }));
    await userEvent.click(luckCard().getByRole('button', { name: 'A DICE POOL GAME' }));
    expect(luck(last())).toMatchObject({ name: 'EDGE', each: 'die', refills: ['end_of_scene'] });
    const name = luckCard().getByLabelText('CALLED');
    await userEvent.clear(name);
    expect(name.getAttribute('aria-invalid')).toBe('true');
    await userEvent.type(name, 'Fate');
    const most = luckCard().getByRole('textbox', { name: 'The most luck' });
    await userEvent.clear(most);
    await userEvent.type(most, '@luck + 1');
    await userEvent.click(within(luckCard().getByRole('group', { name: 'Each point' })).getByRole('button', { name: 'ADDS +1' }));
    expect(luckCard().queryByRole('group', { name: "Luck's rolls" })).toBeNull();
    await userEvent.click(within(luckCard().getByRole('group', { name: 'Luck is on' })).getByRole('button', { name: 'ONLY THESE ROLLS' }));
    await userEvent.click(within(luckCard().getByRole('group', { name: "Luck's rolls" })).getByRole('button', { name: 'SHOOT' }));
    await userEvent.click(within(luckCard().getByRole('group', { name: 'Refilled by' })).getByRole('button', { name: 'LONG REST' }));
    // And one unticked.
    await userEvent.click(within(luckCard().getByRole('group', { name: 'Refilled by' })).getByRole('button', { name: 'END OF SCENE' }));
    expect(luck(last())).toEqual({ name: 'Fate', most: '@luck + 1', each: 'plus', on: ['shoot'], refills: ['long_rest'] });
    expect(checkDefinition(last()).problems).toEqual([]);
    await userEvent.click(within(luckCard().getByRole('group', { name: 'Luck is on' })).getByRole('button', { name: 'EVERY ROLL' }));
    expect(luck(last()).on).toBe('all');
  });

  it('ONLY THESE ROLLS in a game with no rolls: says why', async () => {
    open();
    await userEvent.click(luckCard().getByRole('switch', { name: 'Luck' }));
    await userEvent.click(within(luckCard().getByRole('group', { name: 'Luck is on' })).getByRole('button', { name: 'ONLY THESE ROLLS' }));
    expect(luckCard().getByText(/this game has no rolls yet/)).toBeTruthy();
  });
});

describe('KINDS OF ACTION (approved mockup actions-tab, section 2)', () => {
  const kinds = () => within(screen.getByRole('region', { name: 'Kinds of action' }));
  const flip = () => userEvent.click(kinds().getByRole('switch', { name: 'Kinds of action' }));
  const said = (def: Definition) => def.action_kinds as { on?: boolean; list: Record<string, unknown>[] };
  const name = (n: string) => kinds().getByRole('textbox', { name: `${n} name` });

  it('off to start; on, the three it starts with; off again, kept', async () => {
    const { last } = open();
    expect(kinds().queryByRole('table')).toBeNull();
    await flip();
    expect(said(last()).list.map((k) => k.label)).toEqual(['ACTION', 'BONUS ACTION', 'REACTION']);
    expect((kinds().getByRole('textbox', { name: 'ACTION a turn' }) as HTMLInputElement).value).toBe('1');
    expect(checkDefinition(last()).problems).toEqual([]);
    await flip();
    expect(said(last())).toMatchObject({ on: false, list: [{ id: 'action' }, { id: 'bonus_action' }, { id: 'reaction' }] });
    expect(kinds().queryByRole('table')).toBeNull();
  });

  it('a kind renamed, given more a turn, back each round, added and taken off, each sound', async () => {
    const { last } = open();
    await flip();
    const color = kinds().getByLabelText('ACTION color') as HTMLInputElement;
    expect(color.value).toBe('#ffcc00');
    fireEvent.change(color, { target: { value: '#123abc' } });
    fireEvent.change(name('ACTION'), { target: { value: 'Primary' } });
    fireEvent.change(kinds().getByRole('textbox', { name: 'PRIMARY a turn' }), { target: { value: '1 + @body' } });
    await userEvent.selectOptions(kinds().getByRole('combobox', { name: 'PRIMARY comes back' }), 'START OF THE ROUND');
    expect(said(last()).list[0]).toEqual({ id: 'action', label: 'Primary', color: '#123abc', count: '1 + @body', back: 'round' });
    await userEvent.click(kinds().getByRole('button', { name: '+ KIND' }));
    expect(said(last()).list[3]).toEqual({ id: 'kind_4', label: 'KIND 4', color: '#ffcc00' }); // ACTION's, free since it was given another.
    // Nothing takes it: gone at a click.
    await userEvent.click(kinds().getByRole('button', { name: 'Delete KIND 4' }));
    expect(said(last()).list).toHaveLength(3);
    expect(checkDefinition(last()).problems).toEqual([]);
  });

  it('one that things take asks first, and leaves none of them naming it', async () => {
    const items = { types: [{ id: 'arms', label: 'ARMS', columns: [], takes: 'reaction' }], list: [{ id: 'knife', label: 'Knife', type: 'arms', takes: { kind: 'reaction', count: 2 } }] };
    const { edits, last } = open({ ...H, items });
    await flip();
    const before = edits.length;
    await userEvent.click(kinds().getByRole('button', { name: 'Delete REACTION' }));
    expect(kinds().getByText(/Delete REACTION\? 2 things take it/)).toBeTruthy();
    await userEvent.click(kinds().getByRole('button', { name: 'KEEP' }));
    expect(edits).toHaveLength(before);
    await userEvent.click(kinds().getByRole('button', { name: 'Delete REACTION' }));
    await userEvent.click(kinds().getByRole('button', { name: 'DELETE' }));
    expect(said(last()).list).toHaveLength(2);
    expect(JSON.stringify(last().items)).not.toContain('reaction');
    expect(checkDefinition(last()).problems).toEqual([]);
  });

  it('+ KIND stops at the most there can be', () => {
    open({ ...H, action_kinds: { list: Array.from({ length: 10 }, (_, i) => ({ id: `k${i}`, label: `K${i}` })) } });
    expect((kinds().getByRole('button', { name: '+ KIND' }) as HTMLButtonElement).disabled).toBe(true);
  });
});

describe('A TURN\'s examples (the user, 2026-12-17: "show how complex it can be")', () => {
  const kinds = () => within(screen.getByRole('region', { name: 'Kinds of action' }));
  const examples = () => kinds().getByRole('group', { name: 'A TURN examples' }).querySelectorAll('code');
  const CLASSED: Definition = { ...H, stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'body', label: 'Body' }, { id: 'extra_bonus', label: 'Extra bonus' }] }],
    choices: [{ id: 'classes', one: 'Class', many: 'Classes', levelled: true, options: [{ id: 'rogue', label: 'Rogue', features: [] }] }],
    action_kinds: { list: [{ id: 'action', label: 'ACTION' }] } } as unknown as Definition;

  it('in the game\'s own names: its first class, its levels; none of a level or class it hasn\'t', () => {
    open(CLASSED);
    expect([...examples()].map((c) => c.textContent)).toEqual(['2', 'if(@level >= 5, 2, 1)', 'if(@rogue_level >= 2, 2, 1)', '1 + @extra_bonus', '0']);
    expect(kinds().getByText(/A second for a ROGUE from their level 2/)).toBeTruthy();
    cleanup();
    open({ ...H, action_kinds: { list: [{ id: 'action', label: 'ACTION' }] } } as unknown as Definition);
    expect([...examples()].map((c) => c.textContent)).toEqual(['2', '1 + @extra_bonus', '0']);
  });

  it('each one a count the server takes, typed into A TURN', () => {
    open(CLASSED);
    for (const formula of [...examples()].map((c) => c.textContent!)) {
      const def = { ...CLASSED, action_kinds: { list: [{ id: 'action', label: 'ACTION', count: formula }] } };
      expect(checkDefinition(def).problems, formula).toEqual([]);
    }
  });

  it('none with no kinds yet', async () => {
    open({ ...H, action_kinds: { list: [] } } as unknown as Definition);
    expect(kinds().queryByRole('group', { name: 'A TURN examples' })).toBeNull();
  });
});

describe('PLAYERS SEE EACH OTHER\'S PIPS (the user, 2026-12-17)', () => {
  const kinds = () => within(screen.getByRole('region', { name: 'Kinds of action' }));
  const others = () => kinds().getByRole('switch', { name: 'Players see each other\'s pips' });

  it('off to start, each player their own; on, every character\'s; off again, unsaid; a hint beside it', async () => {
    const { last } = open({ ...H, action_kinds: { list: [{ id: 'action', label: 'ACTION' }] } } as unknown as Definition);
    expect([others().getAttribute('aria-checked'), kinds().getByText(/each player sees only what their own character has left/)]).toEqual(['false', expect.anything()]);
    await userEvent.click(others());
    expect(last().action_kinds).toEqual({ list: [{ id: 'action', label: 'ACTION' }], others: true });
    expect(kinds().getByText(/every player sees what each character has left/)).toBeTruthy();
    expect(checkDefinition(last()).problems).toEqual([]);
    await userEvent.click(others());
    expect(last().action_kinds).toEqual({ list: [{ id: 'action', label: 'ACTION' }] });
    expect(kinds().getByRole('note', { name: HINTS['library.kindOthers'] })).toBeTruthy();
  });
});

describe('MOVES (approved mockup actions-tab, section 3)', () => {
  const moves = () => within(screen.getByRole('region', { name: 'Moves' }));
  const said = (def: Definition) => (def.moves as { list: Record<string, unknown>[] }).list;
  const flip = () => userEvent.click(moves().getByRole('switch', { name: 'Moves' }));

  it('off to start; on, none until made or taken from a preset; no TAKES until the game has kinds of action', async () => {
    const { last } = open();
    expect(moves().queryByRole('button', { name: '+ MOVE' })).toBeNull();
    await flip();
    expect(moves().queryByRole('table')).toBeNull();
    const preset = () => moves().getByRole('button', { name: 'A FANTASY GAME' }) as HTMLButtonElement;
    await userEvent.click(preset());
    expect(said(last()).map((m) => m.label)).toEqual(['DASH', 'DISENGAGE', 'DODGE', 'HELP', 'HIDE', 'READY', 'SEARCH']);
    expect(preset().disabled).toBe(true);
    expect(moves().queryByRole('combobox')).toBeNull();
    expect(moves().getByText(/Switch on KINDS OF ACTION/)).toBeTruthy();
    expect(checkDefinition(last()).problems).toEqual([]);
  });

  it('one made, worded, taking a REACTION and deleted', async () => {
    const { last } = open({ ...H, action_kinds: { list: [{ id: 'reaction', label: 'REACTION' }] } });
    await flip();
    await userEvent.click(moves().getByRole('button', { name: '+ MOVE' }));
    fireEvent.change(moves().getByRole('textbox', { name: 'NEW MOVE name' }), { target: { value: 'Parry' } });
    fireEvent.change(moves().getByRole('textbox', { name: 'PARRY words' }), { target: { value: 'Turn a blow aside.' } });
    await userEvent.selectOptions(moves().getByRole('combobox', { name: 'PARRY takes' }), 'REACTION');
    expect(said(last())).toEqual([{ id: 'new_move', label: 'Parry', text: 'Turn a blow aside.', takes: 'reaction' }]);
    expect(checkDefinition(last()).problems).toEqual([]);
    await userEvent.click(moves().getByRole('button', { name: 'Delete PARRY' }));
    expect(said(last())).toEqual([]);
  });

  it('+ MOVE stops at the most there can be', () => {
    open({ ...H, moves: { list: Array.from({ length: 30 }, (_, i) => ({ id: `m${i}`, label: `M${i}` })) } });
    expect((moves().getByRole('button', { name: '+ MOVE' }) as HTMLButtonElement).disabled).toBe(true);
    expect((moves().getByRole('button', { name: 'A FANTASY GAME' }) as HTMLButtonElement).disabled).toBe(true);
  });
});

describe('SHARED SPELL SLOTS (approved mockup shared-slots, section 1)', () => {
  const pool = (id: string) => ({ name: 'SLOTS', shape: 'level', levels: { 1: `@${id}_level` } });
  const TWO = { ...H, choices: [{ id: 'classes', one: 'Class', many: 'Classes', levelled: true, options: ['mage', 'priest'].map((id) => ({ id, label: id, features: [{ id: `${id}_magic`, label: 'Magic', pool: pool(id) }] })) }] } as unknown as Definition;
  const shared = () => within(screen.getByRole('region', { name: 'Shared spell slots' }));
  const on = () => userEvent.click(shared().getByRole('switch', { name: 'Shared spell slots' }));
  const said = (def: Definition) => def.shared_slots as Record<string, unknown>;
  const box = (name: string) => shared().getByRole('textbox', { name }) as HTMLInputElement;

  it('off to start, nothing to fill in; on, a FULL CASTER\'s table and who shares; off again, kept', async () => {
    const { last } = open(TWO);
    expect(shared().queryByRole('table')).toBeNull();
    await on();
    expect(said(last())).toEqual({});
    expect(shared().getByRole('status', { name: 'Who shares' }).textContent).toContain('Sharing: MAGE, PRIEST.');
    expect(within(shared().getByRole('table')).getAllByRole('row')).toHaveLength(21);
    expect([box('Casting level 5, 1ST').value, box('Casting level 5, 3RD').value, box('Casting level 5, 4TH').value]).toEqual(['4', '2', '']);
    expect((shared().getByRole('button', { name: /BACK TO A FULL CASTER/ }) as HTMLButtonElement).disabled).toBe(true);
    await on();
    expect(said(last())).toEqual({ on: false });
    expect(checkDefinition(last()).problems).toEqual([]);
  });

  it('said where there aren\'t two classes to share yet', async () => {
    open();
    await on();
    expect(shared().getByRole('status', { name: 'Who shares' }).textContent).toContain('Nothing to share yet');
  });

  it('its name, rests and a number changed, each sound; back to a FULL CASTER\'s', async () => {
    const { last } = open(TWO);
    await on();
    fireEvent.change(box('CALLED'), { target: { value: 'THE WEAVE' } });
    await userEvent.click(within(shared().getByRole('group', { name: 'Shared slots refilled by' })).getAllByRole('button')[0]);
    fireEvent.change(box('Casting level 1, 2ND'), { target: { value: '3x' } });
    expect(said(last())).toMatchObject({ name: 'THE WEAVE', slots: expect.arrayContaining([[2, 3]]) });
    expect(said(last()).refills).toHaveLength(2);
    expect(checkDefinition(last()).problems).toEqual([]);
    fireEvent.change(box('Casting level 1, 2ND'), { target: { value: '' } });
    expect(said(last())).not.toHaveProperty('slots');
    fireEvent.change(box('Casting level 2, 1ST'), { target: { value: '9' } });
    await userEvent.click(shared().getByRole('button', { name: /BACK TO A FULL CASTER/ }));
    expect(said(last())).not.toHaveProperty('slots');
  });
});
