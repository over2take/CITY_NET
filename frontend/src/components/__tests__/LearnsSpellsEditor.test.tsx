import React, { useState } from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup, within, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { FeaturesEditor, ItemFeaturesEditor } from '../FeaturesEditor';
import { LevelsPage } from '../LevelsPage';
import { ChoicesPage } from '../ChoicesPage';
import type { Definition } from '../../sheets/systemsApi';
import { HINTS } from '../../sheets/builderHelp';
import { choiceLists, featureList, type Feature } from '../../sheets/choices';
import { improvementsOf } from '../../sheets/improvements';
import { itemList } from '../../sheets/items';

/**
 * LEARNS SPELLS in the builder (9d4c; approved mockups magic-pools 12A and learning-spells, all A): a switch on a pick's
 * feature and on an improvement, held while the game has no type of spells; on, PICK A NUMBER or THE WHOLE LIST, how many,
 * FROM which classes' lists, LEVELS, CHANGE AT LEVEL UP and ALWAYS PREPARED, said in words. And a list's switch ITS OPTIONS
 * HAVE SPELL LISTS, so a subclass's spells can be taught.
 */

afterEach(() => cleanup());

const GAME = {
  format: 1, name: 'Learned', core: { advancement: ['milestone'] }, levels: { top: 20 },
  stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'wits', label: 'Wits' }] }],
  choices: [
    { id: 'classes', one: 'Class', many: 'Classes', levelled: true, options: [
      { id: 'mage', label: 'Mage', features: [{ id: 'arcana', label: 'Arcana' }] },
      { id: 'priest', label: 'Priest', features: [{ id: 'devotion', label: 'Devotion' }] },
    ] },
    { id: 'domains', one: 'Domain', many: 'Domains', picked: 'features', options: [{ id: 'storm', label: 'Storm Domain', features: [{ id: 'storm_prayers', label: 'Storm Prayers' }] }] },
    { id: 'feats', one: 'Feat', many: 'Feats', options: [{ id: 'initiate', label: 'Initiate', features: [{ id: 'spark', label: 'Spark' }] }] },
  ],
  items: { types: [{ id: 'gear', label: 'GEAR' }, { id: 'spells', label: 'SPELLS', cast: 'pools' }], list: [{ id: 'staff', label: 'Staff', features: [{ id: 'glow', label: 'Glow' }] }] },
} as unknown as Definition;
const NO_SPELLS = { ...GAME, items: { types: [{ id: 'gear', label: 'GEAR' }] } } as unknown as Definition;

const open = async (listId: string, optionId: string, name: string, start: Definition = GAME) => {
  const edits: Definition[] = [start];
  const Harness = () => {
    const [def, setDef] = useState(start);
    const list = choiceLists(def).find((c) => c.id === listId)!;
    const option = list.options.find((o) => o.id === optionId)!;
    return <FeaturesEditor definition={def} edit={(next) => { edits.push(next); setDef(next); }} list={list} option={option} />;
  };
  render(<Harness />);
  await userEvent.click(screen.getByRole('button', { name: new RegExp(name.toUpperCase()) }));
  const feature = (): Feature => featureList(choiceLists(edits[edits.length - 1]).find((c) => c.id === listId)!.options.find((o) => o.id === optionId)!)[0];
  return { edits, feature, form: within(screen.getByRole('group', { name: `Feature ${name}` })) };
};
const panel = () => within(screen.getByRole('group', { name: 'Learns spells' }));
const words = () => panel().getByRole('note', { name: 'What it teaches' }).textContent;
const pressed = (name: string) => panel().getByRole('button', { name }).getAttribute('aria-pressed');

describe('LEARNS SPELLS on a class\'s feature', () => {
  it('off until turned on, with a hint; on, 2 spells from 1st up to half the class\'s level, tagged on the row', async () => {
    const { form, feature } = await open('classes', 'mage', 'Arcana');
    expect(screen.queryByRole('group', { name: 'Learns spells' })).toBeNull();
    expect(HINTS['choices.learns']).toMatch(/how a class's spells are known/);
    await userEvent.click(form.getByRole('switch', { name: 'TEACHES SPELLS' }));
    expect(feature().learns).toEqual({ count: 2, least: 1, most: 'ceil(@mage_level / 2)' });
    expect(screen.getByRole('button', { name: /ARCANA/ }).textContent).toContain('LEARNS SPELLS');
    expect(pressed('PICK A NUMBER')).toBe('true');
    expect(pressed('ANY')).toBe('true');
    expect(panel().queryByLabelText('How many may change')).toBeNull();
    expect(words()).toBe("Teaches 2 spells from its own class's list (MAGE), 1st up to ceil(@mage_level / 2); at a level up, any may change.");
    expect(panel().getByText("None ticked: its own class's list (MAGE).")).toBeTruthy();
    await userEvent.click(form.getByRole('switch', { name: 'TEACHES SPELLS' }));
    expect(feature().learns).toBeUndefined();
    expect('learns' in feature()).toBe(false);
  });

  it('how many, FROM ticked classes (a subclass among them once its list is switched), LEVELS, CHANGE, ALWAYS PREPARED', async () => {
    const start = { ...GAME, choices: (GAME.choices as object[]).map((c) => ((c as { id: string }).id === 'domains' ? { ...c, spell_lists: true } : c)) } as unknown as Definition;
    const { form, feature } = await open('classes', 'mage', 'Arcana', start);
    await userEvent.click(form.getByRole('switch', { name: 'TEACHES SPELLS' }));
    fireEvent.change(panel().getByLabelText('HOW MANY'), { target: { value: '4' } });
    expect(feature().learns!.count).toBe(4);
    const from = within(panel().getByRole('group', { name: 'From the lists of' }));
    expect(from.getAllByRole('checkbox').map((b) => b.parentElement!.textContent)).toEqual(['MAGE', 'PRIEST', 'STORM DOMAIN']);
    await userEvent.click(from.getByRole('checkbox', { name: 'PRIEST' }));
    await userEvent.click(from.getByRole('checkbox', { name: 'STORM DOMAIN' }));
    expect(feature().learns!.classes).toEqual(['priest', 'storm']);
    fireEvent.change(panel().getByLabelText('LEVELS'), { target: { value: '0' } });
    expect(feature().learns!.least).toBe(0);
    fireEvent.change(panel().getByLabelText('Up to level'), { target: { value: '3' } });
    expect(feature().learns!.most).toBe(3);
    await userEvent.click(panel().getByRole('button', { name: 'UP TO' }));
    expect(feature().learns!.change).toBe(1);
    fireEvent.change(panel().getByLabelText('How many may change'), { target: { value: '2' } });
    expect(feature().learns!.change).toBe(2);
    await userEvent.click(panel().getByRole('button', { name: 'UP TO' }));
    expect(feature().learns!.change).toBe(2);
    await userEvent.click(panel().getByRole('switch', { name: 'ALWAYS PREPARED' }));
    expect(feature().learns).toEqual({ count: 4, least: 0, most: 3, classes: ['priest', 'storm'], change: 2, always: true });
    expect(words()).toBe('Teaches 4 spells from the PRIEST, STORM DOMAIN lists, cantrips up to 3rd; at a level up, up to 2 may change. ALWAYS PREPARED: ready without preparing, not counted.');
    await userEvent.click(panel().getByRole('button', { name: 'NONE' }));
    expect(feature().learns!.change).toBe('none');
    expect(panel().queryByLabelText('How many may change')).toBeNull();
    await userEvent.click(panel().getByRole('button', { name: 'ANY' }));
    expect('change' in feature().learns!).toBe(false);
  });

  it('THE WHOLE LIST: no HOW MANY and no CHANGE AT LEVEL UP, and back again', async () => {
    const { form, feature } = await open('classes', 'priest', 'Devotion');
    await userEvent.click(form.getByRole('switch', { name: 'TEACHES SPELLS' }));
    await userEvent.click(panel().getByRole('button', { name: 'THE WHOLE LIST' }));
    expect(feature().learns).toEqual({ all: true, least: 1, most: 'ceil(@priest_level / 2)' });
    expect(panel().queryByLabelText('HOW MANY')).toBeNull();
    expect(panel().queryByRole('group', { name: 'Change at level up' })).toBeNull();
    expect(words()).toBe("Gives the whole of its own class's list (PRIEST), 1st up to ceil(@priest_level / 2), nothing to pick.");
    await userEvent.click(panel().getByRole('button', { name: 'PICK A NUMBER' }));
    expect(feature().learns).toEqual({ count: 2, least: 1, most: 'ceil(@priest_level / 2)' });
  });

  it('a subclass whose list has spells teaches its own list; a feat, every list', async () => {
    const start = { ...GAME, choices: (GAME.choices as object[]).map((c) => ((c as { id: string }).id === 'domains' ? { ...c, spell_lists: true } : c)) } as unknown as Definition;
    const { form } = await open('domains', 'storm', 'Storm Prayers', start);
    await userEvent.click(form.getByRole('switch', { name: 'TEACHES SPELLS' }));
    expect(words()).toMatch(/^Teaches 2 spells from its own class's list \(STORM DOMAIN\)/);
    cleanup();
    const feat = await open('feats', 'initiate', 'Spark');
    await userEvent.click(feat.form.getByRole('switch', { name: 'TEACHES SPELLS' }));
    expect(words()).toMatch(/^Teaches 2 spells from every list,/);
    expect(panel().getByText('None ticked: every list.')).toBeTruthy();
  });

  it('held, with why, in a game with no type of spells', async () => {
    const { form } = await open('classes', 'mage', 'Arcana', NO_SPELLS);
    expect(form.getByRole('switch', { name: 'TEACHES SPELLS' }).hasAttribute('disabled')).toBe(true);
    expect(form.getByText('No spells yet to learn: set a type CAST FROM THE CASTING POOLS on ITEMS.')).toBeTruthy();
  });

  it('an item\'s feature has none', async () => {
    const Harness = () => {
      const [def, setDef] = useState(GAME);
      return <ItemFeaturesEditor definition={def} edit={setDef} item={itemList(def)[0]} />;
    };
    render(<Harness />);
    await userEvent.click(screen.getByRole('button', { name: /GLOW/ }));
    expect(screen.queryByRole('switch', { name: 'TEACHES SPELLS' })).toBeNull();
  });
});

describe('LEARNS SPELLS on an improvement', () => {
  const held: { current: Definition } = { current: GAME };
  const Levels = ({ start }: { start: Definition }) => {
    const [def, setDef] = useState(start);
    return <LevelsPage definition={def} edit={(next) => { held.current = next; setDef(next); }} />;
  };
  const withImp = (over: Record<string, unknown> = {}) => ({ ...GAME, levels: { top: 20, improvements: [{ id: 'more', label: 'More Spells', increase: { points: 1 }, ...over }] } }) as unknown as Definition;
  const form = () => within(screen.getByRole('group', { name: 'Improvement More Spells' }));
  const edit = () => userEvent.click(screen.getByRole('button', { name: 'Edit More Spells' }));

  it('on each class it teaches from each class\'s own list; ONE FOR ALL, every list; off takes it away', async () => {
    render(<Levels start={withImp()} />);
    await edit();
    await userEvent.click(form().getByRole('switch', { name: 'TEACHES SPELLS' }));
    expect(improvementsOf(held.current)[0].learns).toEqual({ count: 2, least: 1, most: 'ceil(@level / 2)' });
    expect(words()).toBe("Teaches 2 spells from each class's own list, 1st up to ceil(@level / 2); at a level up, any may change.");
    await userEvent.click(form().getByRole('button', { name: 'ONE FOR ALL' }));
    expect(words()).toMatch(/^Teaches 2 spells from every list,/);
    fireEvent.change(panel().getByLabelText('HOW MANY'), { target: { value: '3' } });
    expect(improvementsOf(held.current)[0].learns!.count).toBe(3);
    await userEvent.click(form().getByRole('switch', { name: 'TEACHES SPELLS' }));
    expect('learns' in improvementsOf(held.current)[0]).toBe(false);
  });

  it('held, with why, in a game with no type of spells, unless it already teaches', async () => {
    render(<Levels start={{ ...withImp(), items: NO_SPELLS.items } as Definition} />);
    await edit();
    expect(form().getByRole('switch', { name: 'TEACHES SPELLS' }).hasAttribute('disabled')).toBe(true);
    cleanup();
    render(<Levels start={{ ...withImp({ learns: { count: 1 } }), items: NO_SPELLS.items } as Definition} />);
    await edit();
    expect(form().getByRole('switch', { name: 'TEACHES SPELLS' }).hasAttribute('disabled')).toBe(false);
    expect(screen.getByRole('group', { name: 'Learns spells' })).toBeTruthy();
  });
});

describe('a list\'s ITS OPTIONS HAVE SPELL LISTS', () => {
  const held: { current: Definition } = { current: GAME };
  const Choices = ({ start }: { start: Definition }) => {
    const [def, setDef] = useState(start);
    return <ChoicesPage definition={def} edit={(next) => { held.current = next; setDef(next); }} />;
  };
  const list = (id: string) => choiceLists(held.current).find((c) => c.id === id)!;

  it('on a list without levels, with a hint: on puts its options among the classes; LEVELLED takes it away', async () => {
    render(<Choices start={GAME} />);
    await userEvent.click(screen.getByRole('button', { name: /^DOMAINS/ }));
    expect(HINTS['choices.spellLists']).toMatch(/each option has spells of its own/);
    const on = screen.getByRole('switch', { name: 'ITS OPTIONS HAVE SPELL LISTS' });
    await userEvent.click(on);
    expect(list('domains').spell_lists).toBe(true);
    await userEvent.click(screen.getByRole('switch', { name: 'ITS OPTIONS HAVE SPELL LISTS' }));
    expect('spell_lists' in list('domains')).toBe(false);
    await userEvent.click(screen.getByRole('switch', { name: 'ITS OPTIONS HAVE SPELL LISTS' }));
    await userEvent.click(screen.getByRole('switch', { name: 'LEVELLED' }));
    expect(list('domains').levelled).toBe(true);
    expect('spell_lists' in list('domains')).toBe(false);
    expect(screen.queryByRole('switch', { name: 'ITS OPTIONS HAVE SPELL LISTS' })).toBeNull();
  });

  it('not offered on a list with levels, nor in a game with no spells', async () => {
    render(<Choices start={GAME} />);
    await userEvent.click(screen.getByRole('button', { name: /^CLASSES/ }));
    expect(screen.queryByRole('switch', { name: 'ITS OPTIONS HAVE SPELL LISTS' })).toBeNull();
    cleanup();
    render(<Choices start={NO_SPELLS} />);
    await userEvent.click(screen.getByRole('button', { name: /^DOMAINS/ }));
    expect(screen.queryByRole('switch', { name: 'ITS OPTIONS HAVE SPELL LISTS' })).toBeNull();
  });
});
