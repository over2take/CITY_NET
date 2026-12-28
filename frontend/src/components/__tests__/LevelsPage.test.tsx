// @vitest-environment jsdom
import React, { useState } from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, within, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { LevelsPage } from '../LevelsPage';
import type { Definition } from '../../sheets/systemsApi';
import { HINTS } from '../../sheets/builderHelp';

/**
 * The builder's LEVELS page (7d1). What it works out is tested in sheets/__tests__/levels.test.ts: here, that
 * it draws that and every control writes.
 */

const held: { current: Definition } = { current: { format: 1, name: 'L' } };
function Harness({ start, onGoTo }: { start: Definition; onGoTo?: (p: string) => void }) {
  const [definition, setDefinition] = useState(start);
  return <LevelsPage definition={definition} edit={(next) => { held.current = next; setDefinition(next); }} onGoTo={onGoTo as never} />;
}
const open = (over: Record<string, unknown> = {}, onGoTo?: (p: string) => void) =>
  render(<Harness start={{ format: 1, name: 'L', core: { advancement: ['levels'] }, ...over }} onGoTo={onGoTo} />);
const press = (name: string | RegExp) => userEvent.click(screen.getByRole('button', { name }));
const total = (level: number) => screen.getByRole('textbox', { name: `Level ${level} total` }) as HTMLInputElement;

afterEach(cleanup);

describe('the "?" beside each setting', () => {
  it('has its words, each of them shown', () => {
    open({ levels: { health: { how: 'formula', formula: '10' } } });
    const perLevel = ['levels.healthDie', 'levels.healthGain', 'levels.healthAverage', 'levels.healthAdds', 'levels.beatWay', 'levels.beatPool', 'levels.beatGain'];
    // SPEND XP's (7f2b), with a stat to raise and an option to buy.
    const spending = ['levels.buys', 'levels.buyIn', 'levels.buyCost', 'levels.buyMost', 'levels.buyFrom', 'levels.optionCost', 'levels.wait'];
    // IMPROVE BY USE's (7f3a2).
    const improving = Object.keys(HINTS).filter((k) => k.startsWith('levels.improve'));
    expect(improving).toHaveLength(7);
    // An improvement's (8L2a), shown once one is open: ImprovementsSection.test.
    const improvement = ['levels.impName', 'levels.impGives', 'levels.impPick', 'levels.impOn', 'levels.impAt'];
    for (const [key, text] of Object.entries(HINTS).filter(([k]) => k.startsWith('levels.') && !perLevel.includes(k) && !spending.includes(k) && !improving.includes(k) && !improvement.includes(k))) {
      expect(screen.getByRole('note', { name: text }), key).toBeTruthy();
    }
    cleanup();
    open({ levels: { health: { how: 'level', gain: 'beat' } } });
    for (const [key, text] of Object.entries(HINTS).filter(([k]) => perLevel.includes(k) && k !== 'levels.healthAverage')) {
      expect(screen.getByRole('note', { name: text }), key).toBeTruthy();
    }
    cleanup();
    // THE AVERAGE IS, wherever a level can take one.
    open({ levels: { health: { how: 'level' } } });
    expect(screen.getByRole('note', { name: HINTS['levels.healthAverage'] })).toBeTruthy();
    cleanup();
    open({ core: { advancement: ['spend'] }, spend: { buys: [{ id: 'a', what: 'stat', cost: '1' }, { id: 'b', what: 'option', cost: '1' }] } });
    for (const key of spending) expect(screen.getByRole('note', { name: HINTS[key] }), key).toBeTruthy();
    cleanup();
    open({ core: { advancement: ['use'] } });
    for (const key of improving) expect(screen.getByRole('note', { name: HINTS[key] }), key).toBeTruthy();
  });
});

describe('how they advance', () => {
  it('says so for each answer, the table only with XP', async () => {
    open({ core: { advancement: [] } });
    expect(screen.getByText(/^Off: characters don't go up here/)).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'The XP table' })).toBeNull();
    await press('MILESTONE');
    expect(screen.getByText(/^No XP is kept/)).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'The XP table' })).toBeNull();
    await press('XP LEVELS');
    expect(screen.getByText(/^Both: the GM awards XP/)).toBeTruthy();
    expect(screen.getByRole('region', { name: 'The XP table' })).toBeTruthy();
    await press('MILESTONE');
    expect(screen.getByText(/^The GM awards XP, and the sheet counts/)).toBeTruthy();
    expect(held.current.core).toEqual({ advancement: ['levels'] });
  });

  it('IMPROVE BY USE (7f3a2): its own button, what it says alone and beside SPEND XP, and its section', async () => {
    open({ core: { advancement: [] } });
    await press('IMPROVE BY USE');
    expect(held.current.core).toEqual({ advancement: ['use'] });
    expect(screen.getByRole('button', { name: 'IMPROVE BY USE' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByText('No levels here: characters go up by what they use.')).toBeTruthy();
    expect(screen.getByText('A stat used is marked, and at a rest it rolls to improve, below.')).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Improve by use' })).toBeTruthy();
    // THE WORD is XP's: not for IMPROVE BY USE alone.
    expect(screen.queryByText('THE WORD')).toBeNull();
    await press('SPEND XP');
    expect(screen.getByText('No levels here: characters go up by what they buy, and by what they use.')).toBeTruthy();
    await press('IMPROVE BY USE');
    expect(screen.queryByRole('region', { name: 'Improve by use' })).toBeNull();
    expect(screen.getByText('No levels here: characters go up by what they buy.')).toBeTruthy();
    // Nothing said to come later any more.
    expect(screen.queryByText(/^SETUP also picks/)).toBeNull();
  });

  it('SPEND XP (7f2b): its own button, the word, and what it says beside each other answer', async () => {
    open({ core: { advancement: [] }, words: { xp: { short: 'KARMA' } } });
    expect(screen.queryByText('THE WORD')).toBeNull();
    await press('SPEND KARMA');
    expect(held.current.core).toEqual({ advancement: ['spend'] });
    expect(screen.getByRole('button', { name: 'SPEND KARMA' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByText('THE WORD')).toBeTruthy();
    expect(screen.getByText('No levels here: characters go up by what they buy.')).toBeTruthy();
    expect(screen.getByText('The GM awards KARMA, and characters spend it on what it buys, below.')).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Spend KARMA' })).toBeTruthy();
    await press('MILESTONE');
    expect(screen.getByText('No KARMA counts toward a level. The GM levels up whoever they tick.')).toBeTruthy();
    await press('XP LEVELS');
    expect(screen.getByText('The GM awards KARMA, and characters spend it on what it buys, below. Levels count all KARMA ever awarded, so spending never loses one.')).toBeTruthy();
    await press('SPEND KARMA');
    expect(screen.queryByRole('region', { name: 'Spend KARMA' })).toBeNull();
    expect(screen.getByText(/^Both: the GM awards KARMA/)).toBeTruthy();
    await press('XP LEVELS');
    expect(screen.getByText('No KARMA is kept. The GM levels up whoever they tick.')).toBeTruthy();
  });
});

describe('the word', () => {
  it('shows it, and goes to WORDS to rename it', async () => {
    const onGoTo = vi.fn();
    open({ words: { xp: { short: 'KARMA' } } }, onGoTo);
    expect(screen.getByText('TOTAL KARMA TO REACH EACH LEVEL. TYPE OVER ANY OF THEM.')).toBeTruthy();
    await press('RENAME ON WORDS');
    expect(onGoTo).toHaveBeenCalledWith('words');
  });
});

describe('the table', () => {
  it('starts from the defaults, in one range', () => {
    open();
    expect(total(2).value).toBe('300');
    expect(total(3).value).toBe('900');
    expect(total(10).value).toBe(String(300 * (2 ** 9 - 1)));
    expect(screen.queryByRole('textbox', { name: 'Level 1 total' })).toBeNull();
    expect(within(screen.getByRole('listitem', { name: 'Levels 1 to 10' })).getByRole('button', { name: '× 2' }).getAttribute('aria-pressed')).toBe('true');
  });

  it('what level 2 costs moves it', () => {
    open();
    fireEvent.change(screen.getByRole('textbox', { name: 'Level 2 costs' }), { target: { value: '100' } });
    expect(total(3).value).toBe('300');
    expect(held.current.levels).toMatchObject({ first: 100 });
  });

  it('the highest level sets how many there are, the box keeping what is typed', () => {
    open();
    const top = screen.getByRole('textbox', { name: 'Highest level' }) as HTMLInputElement;
    fireEvent.change(top, { target: { value: '4' } });
    expect(screen.queryByRole('textbox', { name: 'Level 5 total' })).toBeNull();
    expect(total(4)).toBeTruthy();
    fireEvent.change(top, { target: { value: '1' } });
    expect(top.value).toBe('1');
  });

  it('+ ANOTHER RANGE splits the last, and each has its own multiplier', async () => {
    open();
    await press('+ ANOTHER RANGE');
    const high = within(screen.getByRole('listitem', { name: 'Levels 6 to 10' }));
    await userEvent.click(high.getByRole('button', { name: '× 3' }));
    expect(held.current.levels).toMatchObject({ ranges: [{ to: 5, x: 2 }, { to: 10, x: 3 }] });
    expect(total(6).value).toBe(String(300 + 600 + 1200 + 2400 + 7200));
  });

  it('a range ends where it is left, not on each key, and the next starts after it', async () => {
    open();
    await press('+ ANOTHER RANGE');
    const end = screen.getByRole('textbox', { name: 'Levels 1 to 5 ends at' }) as HTMLInputElement;
    fireEvent.change(end, { target: { value: '7' } });
    expect(screen.getByRole('listitem', { name: 'Levels 1 to 5' })).toBeTruthy();
    fireEvent.blur(end);
    expect(screen.getByRole('listitem', { name: 'Levels 1 to 7' })).toBeTruthy();
    expect(screen.getByRole('listitem', { name: 'Levels 8 to 10' })).toBeTruthy();
  });

  it('Enter ends it too, and what doesn\'t read goes back', async () => {
    open();
    await press('+ ANOTHER RANGE');
    const end = screen.getByRole('textbox', { name: 'Levels 1 to 5 ends at' }) as HTMLInputElement;
    fireEvent.change(end, { target: { value: 'x' } });
    fireEvent.blur(end);
    expect(end.value).toBe('5');
    fireEvent.change(end, { target: { value: '3' } });
    fireEvent.keyDown(end, { key: 'Enter' });
    expect(screen.getByRole('listitem', { name: 'Levels 1 to 3' })).toBeTruthy();
  });

  it('the last range\'s end isn\'t a box, and one range has nothing to take off', async () => {
    open();
    expect(screen.queryByRole('textbox', { name: /ends at/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Take off/ })).toBeNull();
    await press('+ ANOTHER RANGE');
    await press('Take off Levels 1 to 5');
    expect(screen.getByRole('listitem', { name: 'Levels 1 to 10' })).toBeTruthy();
  });

  it('+ ANOTHER RANGE is off with no room', () => {
    open({ levels: { top: 2, ranges: [{ to: 2, x: 2 }] } });
    expect((screen.getByRole('button', { name: '+ ANOTHER RANGE' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('typing over a level marks it, keeps focus, and says one that doesn\'t climb', () => {
    open();
    const box = total(3);
    box.focus();
    fireEvent.change(box, { target: { value: '100' } });
    expect(total(3)).toBe(box);
    expect(document.activeElement).toBe(box);
    expect(box.style.color).toBe('var(--cyan)');
    expect(total(2).style.color).toBe('var(--green)');
    expect(screen.getByText('Level 3 needs more than level 2, 300')).toBeTruthy();
  });
});

describe('FILL IT AGAIN', () => {
  it('only once something is typed, asking first', async () => {
    open();
    expect(screen.queryByRole('button', { name: 'FILL IT AGAIN' })).toBeNull();
    fireEvent.change(total(3), { target: { value: '5000' } });
    await press('FILL IT AGAIN');
    const asking = within(screen.getByRole('alertdialog', { name: 'Fill it again' }));
    await userEvent.click(asking.getByRole('button', { name: 'CANCEL' }));
    expect(total(3).value).toBe('5000');
    await press('FILL IT AGAIN');
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'FILL IT AGAIN' }));
    expect(total(3).value).toBe('900');
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(screen.queryByRole('button', { name: 'FILL IT AGAIN' })).toBeNull();
  });
});

describe('MAX HEALTH (7d4)', () => {
  it('AS IT IS to start, saying so; A FORMULA shows its box, its words and what it does', async () => {
    open();
    const group = screen.getByRole('group', { name: 'Max health' });
    expect(within(group).getByRole('button', { name: 'AS IT IS' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByText('The number on each token, as the GM or the player sets it.')).toBeTruthy();
    expect(screen.queryByRole('textbox', { name: 'Max health formula' })).toBeNull();
    await userEvent.click(within(group).getByRole('button', { name: 'A FORMULA' }));
    const box = screen.getByRole('textbox', { name: 'Max health formula' });
    await userEvent.type(box, '10 + 2');
    expect((box as HTMLInputElement).value).toBe('10 + 2');
    expect(screen.getByText(/^The token's max health is worked out from the sheet after every change/)).toBeTruthy();
    expect(screen.queryByText(/^TOKEN HEALTH is off/)).toBeNull();
    await userEvent.click(within(group).getByRole('button', { name: 'AS IT IS' }));
    expect(screen.queryByRole('textbox', { name: 'Max health formula' })).toBeNull();
    await userEvent.click(within(group).getByRole('button', { name: 'A FORMULA' }));
    expect((screen.getByRole('textbox', { name: 'Max health formula' }) as HTMLInputElement).value).toBe('10 + 2');
  });

  it('says the formula waits with TOKEN HEALTH off', () => {
    open({ parts: { token_health: { on: false } }, levels: { health: { how: 'formula', formula: '10' } } });
    expect(screen.getByText(/^TOKEN HEALTH is off on SETUP/)).toBeTruthy();
  });
});

describe('MAX HEALTH: PER LEVEL (7d5a)', () => {
  const CLASSES = [{ id: 'classes', one: 'Class', many: 'Classes', levelled: true, options: [{ id: 'fighter', label: 'Fighter', die: 10 }, { id: 'monk', label: 'Monk' }] }];
  it('its die on each class, each one named, one with none said; or one for all, picked', async () => {
    open({ choices: CLASSES });
    await userEvent.click(within(screen.getByRole('group', { name: 'Max health' })).getByRole('button', { name: 'PER LEVEL' }));
    expect(screen.getByLabelText("Each class's die").textContent).toBe('FIGHTER D10 · MONK NO HIT DIE');
    expect(screen.queryByRole('combobox', { name: 'The die for every level' })).toBeNull();
    expect(screen.getByText('A class with no HIT DIE gains only what each level adds. Set one on CHOICES.')).toBeTruthy();
    expect(screen.getByRole('combobox', { name: 'How health is gained' })).toHaveProperty('value', 'average');
    expect(screen.getByLabelText('How a level gains it').textContent).toBe('The average of the die, every time. Nothing to roll.');
    // THE AVERAGE IS: half the die to start, or rounded up, with what it comes to under it.
    const average = screen.getByRole('group', { name: 'The average is' });
    expect(within(average).getByRole('button', { name: 'HALF THE DIE' })).toHaveProperty('ariaPressed', 'true');
    expect(screen.getByLabelText('What the average comes to').textContent).toBe('The average: 3 on a D6, 4 on a D8, 5 on a D10, 6 on a D12.');
    await userEvent.click(within(average).getByRole('button', { name: 'ROUNDED UP' }));
    expect(within(average).getByRole('button', { name: 'ROUNDED UP' })).toHaveProperty('ariaPressed', 'true');
    expect(within(average).getByRole('button', { name: 'HALF THE DIE' })).toHaveProperty('ariaPressed', 'false');
    expect(screen.getByLabelText('What the average comes to').textContent).toBe('The average: 4 on a D6, 5 on a D8, 6 on a D10, 7 on a D12.');
    await userEvent.click(within(average).getByRole('button', { name: 'HALF THE DIE' }));
    expect(screen.getByLabelText('What the average comes to').textContent).toMatch(/5 on a D10/);
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'How health is gained' }), 'roll');
    expect(screen.getByRole('combobox', { name: 'How health is gained' })).toHaveProperty('value', 'roll');
    expect(screen.getByLabelText('How a level gains it').textContent).toMatch(/^Rolled each level in the tray/);
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'How health is gained' }), 'choose');
    expect(screen.getByLabelText('How a level gains it').textContent).toMatch(/^Each level, the player takes the average or rolls/);
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'How health is gained' }), 'reroll');
    expect(screen.getByLabelText('How a level gains it').textContent).toMatch(/As Cities Without Number does\.$/);
    expect(screen.queryByRole('group', { name: 'What is rolled to beat' })).toBeNull();
    // ROLL TO BEAT (7d5d): a pool to start, its dice and what is gained, an example under it; or a die per level.
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'How health is gained' }), 'beat');
    // Nothing is averaged there.
    expect(screen.queryByRole('group', { name: 'The average is' })).toBeNull();
    expect(screen.queryByLabelText('What the average comes to')).toBeNull();
    expect(screen.getByLabelText('An example').textContent).toMatch(/^Example: Mörk Borg rolls 6d10/);
    expect((screen.getByRole('textbox', { name: 'Dice in the pool' }) as HTMLInputElement).value).toBe('6');
    await userEvent.clear(screen.getByRole('textbox', { name: 'Dice in the pool' }));
    await userEvent.type(screen.getByRole('textbox', { name: 'Dice in the pool' }), '4');
    await userEvent.selectOptions(screen.getByRole('combobox', { name: "The pool's die" }), '8');
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'The die gained when beaten' }), '4');
    expect((screen.getByRole('combobox', { name: "The pool's die" }) as HTMLSelectElement).value).toBe('8');
    expect((screen.getByRole('combobox', { name: 'The die gained when beaten' }) as HTMLSelectElement).value).toBe('4');
    await userEvent.click(within(screen.getByRole('group', { name: 'What is rolled to beat' })).getByRole('button', { name: 'A DIE PER LEVEL' }));
    expect(screen.getByLabelText('An example').textContent).toMatch(/^Example: roll a die for every level/);
    expect(screen.queryByRole('textbox', { name: 'Dice in the pool' })).toBeNull();
    expect(screen.getByRole('textbox', { name: 'Each level adds' })).toBeTruthy();
    expect(screen.getByText(/^Level 1 has the full die/)).toBeTruthy();
    await userEvent.click(within(screen.getByRole('group', { name: 'Where the die is set' })).getByRole('button', { name: 'ONE FOR ALL' }));
    const die = screen.getByRole('combobox', { name: 'The die for every level' }) as HTMLSelectElement;
    expect(die.value).toBe('8');
    await userEvent.selectOptions(die, '12');
    expect((screen.getByRole('combobox', { name: 'The die for every level' }) as HTMLSelectElement).value).toBe('12');
    expect(screen.queryByLabelText("Each class's die")).toBeNull();
  });

  it('with no class list, says to pick one for all', async () => {
    open({ levels: { health: { how: 'level' } } });
    expect(screen.getByLabelText("Each class's die").textContent).toBe('No list here has levels: pick ONE FOR ALL, or make a list levelled on CHOICES.');
    expect(screen.queryByText(/^A class with no HIT DIE/)).toBeNull();
  });

  it('TOKEN HEALTH off: it waits', () => {
    open({ parts: { token_health: { on: false } }, levels: { health: { how: 'level' } } });
    expect(screen.getByText(/^TOKEN HEALTH is off on SETUP/)).toBeTruthy();
  });
});

describe('SPEND XP (7f2b)', () => {
  const SPEND = {
    core: { advancement: ['spend'] },
    stats: [{ id: 'attrs', label: 'Attributes', stats: [{ id: 'body', label: 'Body' }] }, { id: 'skills', label: 'Skills', stats: [{ id: 'lore', label: 'Lore' }] }],
    choices: [{ id: 'classes', one: 'Class', many: 'Classes', levelled: true, options: [] }, { id: 'feats', one: 'Feat', many: 'Feats', options: [] }, { id: 'perks', one: 'Perk', many: 'Perks', options: [] }],
  };
  const section = () => within(screen.getByRole('region', { name: 'Spend XP' }));

  it('nothing to buy to start; a stat to raise and an option to buy added, each a card', async () => {
    open(SPEND);
    expect(section().getByText('Nothing yet. Add a stat to raise, or a list to buy from.')).toBeTruthy();
    await userEvent.click(section().getByRole('button', { name: '+ RAISE A STAT' }));
    await userEvent.click(section().getByRole('button', { name: '+ AN OPTION' }));
    expect(held.current.spend).toEqual({ buys: [
      { id: 'raise', what: 'stat', stats: 'attrs', cost: '@new * 5' }, { id: 'option', what: 'option', list: 'feats', cost: '10' },
    ] });
    const stat = within(section().getByRole('group', { name: 'RAISE A STAT 1' }));
    // IN: every stat, or a group with stats.
    const groups = stat.getByRole('combobox', { name: 'RAISE A STAT 1: in' }) as HTMLSelectElement;
    expect([...groups.options].map((o) => o.textContent)).toEqual(['EVERY STAT', 'ATTRIBUTES', 'SKILLS']);
    await userEvent.selectOptions(groups, 'skills');
    expect(held.current.spend).toMatchObject({ buys: [{ stats: 'skills' }, {}] });
    await userEvent.selectOptions(groups, '');
    expect((held.current.spend as { buys: object[] }).buys[0]).not.toHaveProperty('stats');
    // AN OPTION's FROM: lists without levels, and no UP TO.
    const option = within(section().getByRole('group', { name: 'AN OPTION 2' }));
    const from = option.getByRole('combobox', { name: 'AN OPTION 2: from' }) as HTMLSelectElement;
    expect([...from.options].map((o) => o.textContent)).toEqual(['FEATS', 'PERKS']);
    await userEvent.selectOptions(from, 'perks');
    expect(held.current.spend).toMatchObject({ buys: [{}, { list: 'perks' }] });
    expect(option.queryByRole('textbox', { name: 'AN OPTION 2: up to' })).toBeNull();
  });

  it('COSTS written; UP TO a whole number, blank for no end, anything else put back', async () => {
    open({ ...SPEND, spend: { buys: [{ id: 'raise', what: 'stat', cost: '@new * 5' }] } });
    const card = within(section().getByRole('group', { name: 'RAISE A STAT 1' }));
    const cost = card.getByRole('textbox', { name: 'RAISE A STAT 1: costs' });
    fireEvent.change(cost, { target: { value: '@new * 2' } });
    expect(held.current.spend).toMatchObject({ buys: [{ cost: '@new * 2' }] });
    const most = card.getByRole('textbox', { name: 'RAISE A STAT 1: up to' }) as HTMLInputElement;
    expect(most.placeholder).toBe('NO END');
    await userEvent.type(most, '12');
    expect((held.current.spend as { buys: object[] }).buys[0]).not.toHaveProperty('most');
    fireEvent.blur(most);
    expect(held.current.spend).toMatchObject({ buys: [{ most: 12 }] });
    const again = card.getByRole('textbox', { name: 'RAISE A STAT 1: up to' }) as HTMLInputElement;
    await userEvent.clear(again);
    await userEvent.type(again, 'lots{Enter}');
    expect(again.value).toBe('12');
    await userEvent.clear(again);
    fireEvent.blur(again);
    expect((held.current.spend as { buys: object[] }).buys[0]).not.toHaveProperty('most');
  });

  it('a cost\'s help: a stat\'s raised so much for each point of the new rating, an option\'s a number', async () => {
    open({ ...SPEND, spend: { buys: [{ id: 'raise', what: 'stat', cost: '1' }, { id: 'option', what: 'option', list: 'feats', cost: '1' }] } });
    await userEvent.click(section().getByRole('button', { name: 'Help writing RAISE A STAT 1: costs' }));
    const help = within(section().getByRole('group', { name: 'Help writing RAISE A STAT 1: costs' }));
    expect(help.getByText('THE STAT RAISED')).toBeTruthy();
    await userEvent.click(help.getByRole('button', { name: 'NEW RATING TIMES' }));
    expect(held.current.spend).toMatchObject({ buys: [{ cost: '@new * 5' }, {}] });
    expect(help.getByRole('spinbutton', { name: 'How many' }).parentElement!.textContent).toBe('COSTSFOR EACH POINT OF THE NEW RATING');
    fireEvent.change(help.getByRole('spinbutton', { name: 'How many' }), { target: { value: '3' } });
    expect(held.current.spend).toMatchObject({ buys: [{ cost: '@new * 3' }, {}] });
    await userEvent.click(section().getByRole('button', { name: 'Help writing AN OPTION 2: costs' }));
    const price = within(section().getByRole('group', { name: 'Help writing AN OPTION 2: costs' }));
    expect(price.queryByRole('button', { name: 'NEW RATING TIMES' })).toBeNull();
    expect(price.queryByText('THE STAT RAISED')).toBeNull();
    await userEvent.click(price.getByRole('button', { name: 'A NUMBER' }));
    expect(price.getByRole('spinbutton', { name: 'How many' }).parentElement!.textContent).toBe('COSTS');
  });

  it('taken off; PURCHASES WAIT FOR THE GM, said either way', async () => {
    open({ ...SPEND, spend: { buys: [{ id: 'raise', what: 'stat', cost: '1' }, { id: 'option', what: 'option', list: 'feats', cost: '1' }] } });
    expect(section().getByText('A purchase is made at once. The GM can undo any, giving its XP back.')).toBeTruthy();
    await userEvent.click(section().getByRole('switch', { name: /PURCHASES WAIT FOR THE GM/ }));
    expect(held.current.spend).toMatchObject({ wait: true });
    expect(section().getByText('A player\'s purchase waits, its XP held, until the GM approves or declines it. The GM\'s own never wait.')).toBeTruthy();
    await userEvent.click(section().getByRole('button', { name: 'Take off RAISE A STAT 1' }));
    expect(held.current.spend).toEqual({ buys: [{ id: 'option', what: 'option', list: 'feats', cost: '1' }], wait: true });
  });

  it('says what can\'t be bought yet; a list or group gone still shown, to be put right', () => {
    open({ ...SPEND, spend: { buys: [{ id: 'raise', what: 'stat', stats: 'gone', cost: '' }, { id: 'option', what: 'option', list: 'classes', cost: '1' }, { id: 'o2', what: 'option', cost: '1' }] } });
    expect(section().getAllByRole('note').map((n) => n.textContent).filter((t) => /^(RAISE|AN OPTION)/.test(t ?? ''))).toEqual([
      'RAISE A STAT 1: write what it costs, a number or a formula',
      'RAISE A STAT 1: no group of stats with stats in it is called gone',
      'AN OPTION 2: Classes goes up by LEVEL UP, never bought',
      'AN OPTION 3: pick the list it buys from. Make one on CHOICES',
    ]);
    expect((section().getByRole('combobox', { name: 'RAISE A STAT 1: in' }) as HTMLSelectElement).value).toBe('gone');
    expect((section().getByRole('combobox', { name: 'AN OPTION 2: from' }) as HTMLSelectElement).value).toBe('classes');
    expect([...(section().getByRole('combobox', { name: 'AN OPTION 3: from' }) as HTMLSelectElement).options].map((o) => o.textContent)).toEqual(['PICK A LIST', 'FEATS', 'PERKS']);
  });
});

describe('IMPROVE BY USE (7f3a2)', () => {
  const USE = {
    core: { advancement: ['use'] },
    stats: [{ id: 'skills', label: 'Skills', stats: [{ id: 'lore', label: 'Lore' }] }, { id: 'ranked', label: 'Ranked', stats: [{ id: 'climb', label: 'Climb', rank: 'dots' }] }],
    ranks: [{ id: 'dots', label: 'DOTS', list: [{ name: 'NONE', worth: '0' }] }],
  };
  const section = () => within(screen.getByRole('region', { name: 'Improve by use' }));

  it('Call of Cthulhu\'s to start, said in a line; each setting written as changed', async () => {
    open(USE);
    expect(section().getByText('At END OF SESSION, each marked stat rolls d100; over @this, it gains 1d10. The marks clear.')).toBeTruthy();
    const stats = section().getByRole('combobox', { name: 'Which stats improve' }) as HTMLSelectElement;
    expect([...stats.options].map((o) => o.textContent)).toEqual(['EVERY STAT', 'SKILLS']);
    await userEvent.selectOptions(stats, 'skills');
    await userEvent.selectOptions(section().getByRole('combobox', { name: 'Marked by' }), 'hand');
    const at = section().getByRole('combobox', { name: 'At which rest' }) as HTMLSelectElement;
    expect([...at.options].map((o) => o.textContent)).toEqual(['SHORT REST', 'LONG REST', 'END OF SCENE', 'END OF SESSION']);
    await userEvent.selectOptions(at, 'long_rest');
    fireEvent.change(section().getByRole('textbox', { name: 'Improvement roll' }), { target: { value: '1d20' } });
    fireEvent.change(section().getByRole('textbox', { name: 'Improves if over' }), { target: { value: '10' } });
    fireEvent.change(section().getByRole('textbox', { name: 'Gain' }), { target: { value: '1' } });
    const most = section().getByRole('textbox', { name: 'Improves up to' });
    await userEvent.type(most, '20{Enter}');
    expect(held.current.improve).toEqual({ stats: 'skills', marked: 'hand', at: 'long_rest', roll: '1d20', over: '10', gain: '1', most: 20 });
    expect(section().getByText('At LONG REST, each marked stat rolls 1d20; over 10, it gains 1, up to 20. The marks clear.')).toBeTruthy();
    await userEvent.selectOptions(stats, '');
    expect(held.current.improve).not.toHaveProperty('stats');
  });

  it('says what can\'t work yet; a group or rest gone still shown, to be put right; the boxes\' help offers @this', async () => {
    open({ ...USE, improve: { stats: 'ranked', at: 'gone', gain: '' } });
    expect(section().getAllByRole('note').map((n) => n.textContent).filter((t) => t !== '?')).toEqual([
      'No group of stats that can improve is called ranked: a stat held as a rank doesn\'t',
      'No rest is called gone. Pick one, or turn it on on RESTS',
      'THEN ADD: write dice or a formula',
    ]);
    expect((section().getByRole('combobox', { name: 'Which stats improve' }) as HTMLSelectElement).value).toBe('ranked');
    expect((section().getByRole('combobox', { name: 'At which rest' }) as HTMLSelectElement).value).toBe('gone');
    await userEvent.click(section().getByRole('button', { name: 'Help writing Improvement roll' }));
    const help = within(section().getByRole('group', { name: 'Help writing Improvement roll' }));
    expect(help.getByText('THE STAT RAISED')).toBeTruthy();
    expect(help.getByRole('button', { name: 'DICE' })).toBeTruthy();
  });
});
