import React, { useState } from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { FeaturesEditor } from '../FeaturesEditor';
import { ConditionsPage } from '../ConditionsPage';
import { choiceLists, featureList, optionsToName, withList, OPTIONS_SHOWN, type ChoiceList, type Feature } from '../../sheets/choices';
import { listShown, underFeature, featureDoes, conditionWords, workedOn, type ChoiceListShown, type FeatureShown } from '../../sheets/choicesShown';
import { picksAsked, unlockedBy } from '../../sheets/levelUpFlow';
import { modifierText } from '../../sheets/tokenConditions';
import type { SheetTemplate } from '../../sheets/types';
import type { Definition } from '../../sheets/systemsApi';

/** What only a first class gives, which of a list a feature offers, and a condition's AT LEAST (mockup features-and-dice, part 5, 2026-12-28). */

afterEach(() => cleanup());

const GAME = {
  format: 1, name: 'Firstfall', stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'grit', label: 'Grit' }] }],
  choices: [{ id: 'classes', one: 'Class', many: 'Classes', levelled: true, options: [{ id: 'fighter', label: 'Fighter', features: [{ id: 'drill', label: 'Drill' }] }] },
    { id: 'skills', one: 'Skill', many: 'Skills', picked: 'features', options: [{ id: 'climb', label: 'Climb', features: [{ id: 'grip', label: 'Grip' }] }, { id: 'swim', label: 'Swim' }] },
    { id: 'feats', one: 'Feat', many: 'Feats', picked: 'features', options: [{ id: 'tough', label: 'Tough' }] }],
  conditions: { bark: { name: 'Barkskin', ends: 'removed', applied: true, modifiers: [{ target: 'grit', amount: 16 }] } },
} as unknown as Definition;
const open = async (listAt: number, name: RegExp) => {
  const edits: Definition[] = [GAME];
  const Harness = () => {
    const [def, setDef] = useState(GAME);
    const list = choiceLists(def)[listAt];
    return <FeaturesEditor definition={def} edit={(next) => { edits.push(next); setDef(next); }} list={list} option={list.options[0]} />;
  };
  render(<Harness />);
  await userEvent.click(screen.getByRole('button', { name }));
  return { feature: (): Feature => featureList(choiceLists(edits[edits.length - 1])[listAt].options[0])[0] };
};

describe('in the builder', () => {
  it('ONLY FOR THEIR FIRST CLASS, on a class\'s feature and no other\'s', async () => {
    const { feature } = await open(0, /DRILL/);
    const first = screen.getByRole('switch', { name: 'ONLY FOR THEIR FIRST CLASS' });
    await userEvent.click(first);
    expect(feature().first).toBe(true);
    await userEvent.click(first);
    expect(feature()).not.toHaveProperty('first');
    cleanup();
    await open(1, /GRIP/);
    expect(screen.queryByRole('switch', { name: /ONLY FOR THEIR FIRST/ })).toBeNull();
  });
  it('ONLY names some of the list it opens; none is all; another list starts again', async () => {
    const { feature } = await open(0, /DRILL/);
    expect(screen.queryByRole('group', { name: 'Only' })).toBeNull();
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'OPENS A LIST' }), 'skills');
    const only = within(screen.getByRole('group', { name: 'Only' }));
    expect(screen.getByText('None chosen: the whole list.')).toBeTruthy();
    await userEvent.click(only.getByRole('button', { name: '+ OPTION' }));
    await userEvent.type(only.getByRole('searchbox', { name: 'Find an option' }), 'sw');
    expect(within(only.getByRole('group', { name: 'Add an option' })).getAllByRole('button').map((b) => b.textContent)).toEqual(['SWIM']);
    await userEvent.click(only.getByRole('button', { name: 'SWIM' }));
    expect(feature().only).toEqual(['swim']);
    expect(screen.queryByText('None chosen: the whole list.')).toBeNull();
    await userEvent.click(only.getByRole('button', { name: 'Take off Swim' }));
    expect(feature()).not.toHaveProperty('only');
    await userEvent.click(only.getByRole('button', { name: 'SWIM' }));
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'OPENS A LIST' }), 'feats');
    expect(feature()).not.toHaveProperty('only');
  });
  it('LEVELLED off takes FIRST with it', () => {
    const def = { ...GAME, choices: [{ ...(GAME.choices as object[])[0], options: [{ id: 'fighter', label: 'Fighter', features: [{ id: 'drill', label: 'Drill', first: true }] }] }] } as unknown as Definition;
    expect(featureList(choiceLists(withList(def, 'classes', { levelled: false }))[0].options[0])[0]).not.toHaveProperty('first');
    expect(featureList(choiceLists(withList(def, 'classes', { again: true }))[0].options[0])[0].first).toBe(true);
  });
  it('+ OPTION lists the first few', () => {
    const many = { id: 'x', one: 'X', many: 'X', options: Array.from({ length: 20 }, (_, i) => ({ id: `o${i}`, label: `Option ${i}` })) } as ChoiceList;
    expect(optionsToName(many, ['o0'])).toMatchObject({ more: 19 - OPTIONS_SHOWN });
    expect(optionsToName(many, ['o0']).shown[0].id).toBe('o1');
  });
  it('a condition\'s modifier AT LEAST', async () => {
    const edits: Definition[] = [];
    const Harness = () => { const [def, setDef] = useState(GAME); return <ConditionsPage definition={def} edit={(next: Definition) => { edits.push(next); setDef(next); }} />; };
    render(<Harness />);
    await userEvent.click(screen.getAllByRole('button', { name: /Barkskin/i })[0]);
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Modifier 1 way' }), 'least');
    expect((edits[edits.length - 1].conditions as Record<string, { modifiers: unknown[] }>).bark.modifiers).toEqual([{ target: 'grit', amount: 16, way: 'least' }]);
  });
});

describe('on the sheet', () => {
  const lists = [
    { id: 'classes', one: 'Class', many: 'Classes', picks: 1, again: true, levelled: true, options: [
      { id: 'fighter', label: 'Fighter', features: [{ id: 'drill', label: 'Drill', at: 1, first: 'Class' }, { id: 'skills_f', label: 'Fighter Skills', at: 1, opens: 'skills', opensOnly: ['climb'] }, { id: 'surge', label: 'Surge', at: 2, first: 'Class' }] },
      { id: 'rogue', label: 'Rogue', features: [{ id: 'nerve', label: 'Nerve', at: 1, first: 'Class' }] }] },
    { id: 'skills', one: 'Skill', many: 'Skills', picks: 1, again: false, levelled: false, picked: 'features', options: [{ id: 'climb', label: 'Climb', features: [] }, { id: 'swim', label: 'Swim', features: [] }] },
  ] as unknown as ChoiceListShown[];
  const data = (picks: object[], opens: object[] = []) => ({ _worked: { picks, opens } });
  const [fighter] = lists[0].options;
  it('a class taken later shows none of it, and nothing of it next', () => {
    const shown = listShown(lists[0], workedOn(data([{ list: 'classes', option: 'rogue', level: 1 }, { list: 'classes', option: 'fighter', level: 1, later: true }])));
    expect(shown.picks.map((p) => p.unlocked.map((f) => f.id))).toEqual([['nerve'], ['skills_f']]);
    expect(shown.picks[1].next).toBeNull();
    expect(featureDoes(fighter.features[0], lists)).toEqual(['FIRST CLASS ONLY']);
  });
  it('offers only what the feature names', () => {
    const worked = workedOn(data([{ list: 'classes', option: 'fighter', level: 1 }], [{ feature: 'skills_f', list: 'skills', count: 1, used: 0 }]));
    expect(underFeature(fighter.features[1], lists, worked)?.open.map((o) => o.option.id)).toEqual(['climb']);
    expect(underFeature({ id: 'any', label: 'Any', opens: 'skills' } as FeatureShown, lists, worked)?.open).toHaveLength(2);
  });
  it('LEVEL UP unlocks what is for a first class only on it, and asks for what is offered', () => {
    const template = { choices: lists } as unknown as SheetTemplate;
    const up = (picks: object[], option: string, level: number) => unlockedBy(template, data(picks), { list: 'classes', option, level } as never);
    const F = { list: 'classes', option: 'fighter', level: 1 }; const R = { list: 'classes', option: 'rogue', level: 1 };
    expect(up([F], 'fighter', 1).map((u) => u.id)).toEqual(['surge']);
    expect(up([R, { ...F, later: true }], 'fighter', 1)).toEqual([]);
    expect(up([F], 'rogue', 0)).toEqual([]);
    const unlocked = up([], 'fighter', 0);
    expect(unlocked.map((u) => u.id)).toEqual(['drill', 'skills_f']);
    expect(picksAsked(template, data([]), unlocked)[0].options.map((o) => o.option.id)).toEqual(['climb']);
  });
  it('AT LEAST in words, under the number and in the HEALTH folder', () => {
    expect(conditionWords({ feature: 'Barkskin', amount: 16, least: true }, 'Defense')).toBe('BARKSKIN: Defense at least 16');
    expect(modifierText({ target: 'defense', amount: 16, way: 'least' })).toBe('DEFENSE at least 16');
    expect(modifierText({ target: 'defense', amount: '@value', way: 'least' }, 3)).toBe('DEFENSE AT LEAST 3');
  });
});
