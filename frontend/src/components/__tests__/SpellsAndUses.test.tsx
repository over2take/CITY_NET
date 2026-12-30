import React, { useState } from 'react';
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup, within, fireEvent, waitFor } from '@testing-library/react';

import { FeaturesEditor } from '../FeaturesEditor';
import { ChoicesPage } from '../ChoicesPage';
import { ItemsPage } from '../ItemsPage';
import { ChoicesSection } from '../ChoicesSection';
import { FeatureHeal } from '../FeatureHeal';
import { FeatureUse } from '../FeatureUse';
import { FeatureRolls } from '../FeatureRolls';
import { LevelUpSpells } from '../LevelUpSpells';
import { UseBoxes } from '../UseBoxes';
import { OnActions } from './helpers/OnActions';
import { choiceLists, featureList, increaseWords, type Feature } from '../../sheets/choices';
import { itemList } from '../../sheets/items';
import { stepAnswered } from '../../sheets/newCharacterFlow';
import { trainable, statsToLeaveOut, withLeftOut } from '../../sheets/increaseTrains';
import { spentOfRoll } from '../../sheets/featureRolls';
import { insertGroups } from '../../sheets/formulaBox';
import type { SheetTemplate } from '../../sheets/types';
import type { FeatureShown, Worked } from '../../sheets/choicesShown';
import type { Definition } from '../../sheets/systemsApi';

/** Spells, uses and levels (2026-12-29; approved mockup docs/mockups/spells-attacks-rerolls.html, parts 1 to 7), in the builder and on the sheet. */
afterEach(cleanup);

const GAME = {
  format: 1, name: 'Usefall', core: { advancement: ['milestone'], health: { model: 'pool' } }, levels: { top: 20 },
  ranks: [{ id: 'training', label: 'Training', list: [{ name: 'UNTRAINED', worth: '0' }, { name: 'PROFICIENT', worth: '2' }] }],
  stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'wits', label: 'Wits' }, { id: 'nerve', label: 'Nerve' }, { id: 'charm', label: 'Charm' }] },
    { id: 'saves', label: 'SAVES', stats: [{ id: 'wits_save', label: 'Wits Save', rank: 'training', tie: 'wits' }] }],
  rolls: [{ id: 'burst', label: 'Burst', dice: [{ count: '@spent', sides: 6 }], by: ['wits'] }],
  choices: [{ id: 'classes', one: 'Class', many: 'Classes', levelled: true, options: [{ id: 'monk', label: 'Monk', features: [{ id: 'focus', label: 'Focus', uses: { count: '3', refill: 'long_rest' } }, { id: 'burst', label: 'Burst' }] }] }],
  items: { types: [{ id: 'spells', label: 'SPELLS', one: 'Spell', cast: 'pools', columns: [{ id: 'level', label: 'LEVEL', kind: 'number' }, { id: 'healing', label: 'HEALING', kind: 'heal' }, { id: 'higher', label: 'HIGHER', kind: 'per_level' }] }],
    list: [{ id: 'ward', label: 'Ward', type: 'spells', values: { level: 1, healing: '1d4', higher: '5' } }] },
} as unknown as Definition;
const FEATURE = (at: number, more: object) => { const def = structuredClone(GAME) as unknown as { choices: { options: { features: object[] }[] }[] }; Object.assign(def.choices[0].options[0].features[at], more); return def as unknown as Definition; };
/** The builder on one feature: what it is after each change. */
const feature = (at: number, name: RegExp, start: Definition = GAME) => {
  let now = start;
  const Harness = () => {
    const [def, setDef] = useState(start);
    const list = choiceLists(def)[0];
    return <FeaturesEditor definition={def} edit={(next) => { now = next; setDef(next); }} list={list} option={list.options[0]} />;
  };
  render(<Harness />);
  fireEvent.click(screen.getByRole('button', { name }));
  return (): Feature => featureList(choiceLists(now)[0].options[0])[at];
};
const press = (name: string | RegExp, within_: ReturnType<typeof within> | typeof screen = screen) => fireEvent.click(within_.getByRole('button', { name }));
const pick = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

describe('in the builder', () => {
  it('ALSO AT: another rest, some or all, gone with none', () => {
    const f = feature(0, /FOCUS/);
    const other = screen.getByLabelText('Another rest') as HTMLSelectElement;
    expect([...other.options].map((o) => o.value)).not.toContain('long_rest');
    pick('Another rest', 'short_rest');
    expect(f().uses).toEqual({ count: '3', refill: 'long_rest', also: { rest: 'short_rest', back: '1' } });
    pick('How many come back at the other rest', '2');
    expect(f().uses!.also!.back).toBe('2');
    press('All at the other rest');
    expect(f().uses!.also).toEqual({ rest: 'short_rest' });
    press('Some at the other rest');
    expect(f().uses!.also).toEqual({ rest: 'short_rest', back: '1' });
    pick('Another rest', '');
    expect(f().uses).toEqual({ count: '3', refill: 'long_rest' });
  });

  it('SPENDS: SET, or THEY PICK up to a formula, that its dice may read', () => {
    const f = feature(1, /BURST/, FEATURE(1, { spends: { feature: 'focus', count: 2 }, rolls: ['burst'] }));
    press('THEY PICK');
    expect(f().spends).toEqual({ feature: 'focus', count: 2, upto: '@level' });
    pick('The most it spends', '5');
    pick('How many it spends', '1');
    expect(f().spends).toEqual({ feature: 'focus', upto: '5' });
    press('SET');
    expect(f().spends).toEqual({ feature: 'focus' });
    expect([spentOfRoll(FEATURE(1, { spends: { feature: 'focus', count: 2, upto: '5' }, rolls: ['burst'] }), 'burst'), spentOfRoll(FEATURE(1, { spends: { feature: 'focus' }, rolls: ['burst'] }), 'burst')]).toEqual([2, undefined]);
    const inserts = (spent: boolean) => insertGroups(GAME, 'refill', false, false, false, spent).some((g) => g.items.some((i) => i.token === '@spent'));
    expect([inserts(true), inserts(false)]).toEqual([true, false]);
  });

  it('PAID WITH: a slot, its own uses where it has some, or nothing', () => {
    const f = feature(0, /FOCUS/, FEATURE(0, { learns: { these: ['ward'] } }));
    const paid = within(screen.getByRole('group', { name: 'Paid with' }));
    press('ITS OWN USES', paid);
    expect(f().learns!.paid).toBe('uses');
    press('NOTHING', paid);
    expect(f().learns!.paid).toBe('free');
    expect(screen.getByRole('note', { name: 'What it teaches' }).textContent).toMatch(/Each can be cast with no slot/);
    press('A SLOT', paid);
    expect(f().learns).toEqual({ these: ['ward'] });
    cleanup();
    feature(1, /BURST/, FEATURE(1, { learns: { these: ['ward'] } }));
    expect((within(screen.getByRole('group', { name: 'Paid with' })).getByRole('button', { name: 'ITS OWN USES' }) as HTMLButtonElement).disabled).toBe(true);
  });
  it('its own uses taken away: back to a slot', () => {
    const f = feature(0, /FOCUS/, FEATURE(0, { learns: { these: ['ward'], paid: 'uses' } }));
    fireEvent.click(screen.getByRole('switch', { name: /USES/ }));
    expect(f().uses).toBeUndefined();
    expect(f().learns).toEqual({ these: ['ward'] });
  });

  it('INCREASE: BUT NOT and ALSO TRAINS, said in words', () => {
    const f = feature(1, /BURST/, FEATURE(1, { increase: { points: 1, stats: 'abilities' } }));
    const not = within(screen.getByRole('group', { name: 'But not' }));
    press('+ STAT', not);
    press('CHARM', not);
    expect(f().increase).toEqual({ points: 1, stats: 'abilities', not: ['charm'] });
    press('NERVE', not);
    // The last one stays: something is left to raise.
    expect((not.getByRole('button', { name: '+ STAT' }) as HTMLButtonElement).disabled).toBe(true);
    press('Take off Nerve', not);
    pick('What it also trains', 'saves');
    expect(f().increase!.trains).toEqual({ group: 'saves', step: 1 });
    expect(increaseWords(GAME, f().increase!)).toContain('FROM ABILITIES BUT CHARM');
    expect(increaseWords(GAME, f().increase!)).toContain('ALSO THE SAVES TIED TO IT, TO PROFICIENT');
    pick('What it also trains', '');
    press('Take off Charm', not);
    expect(f().increase).toEqual({ points: 1, stats: 'abilities' });
    expect(trainable(GAME)).toEqual([{ id: 'saves', label: 'SAVES', ranks: ['PROFICIENT'] }]);
    // Not a group whose ranks are tied to nothing, nor one with a single rank to hold.
    const more = structuredClone(GAME) as unknown as { ranks: object[]; stats: { id: string; label: string; stats: object[] }[] };
    more.ranks.push({ id: 'mark', label: 'Mark', list: [{ name: 'MARKED', worth: '1' }] });
    more.stats.push({ id: 'crafts', label: 'CRAFTS', stats: [{ id: 'smithing', label: 'Smithing', rank: 'training' }] }, { id: 'marks', label: 'MARKS', stats: [{ id: 'sign', label: 'Sign', rank: 'mark', tie: 'wits' }] });
    expect(trainable(more as unknown as Definition).map((g) => g.id)).toEqual(['saves']);
    expect(JSON.stringify(withLeftOut({ points: 1, not: ['charm'] }, 'charm', false))).toBe('{"points":1}');
    expect(statsToLeaveOut(GAME, { points: 1 }, 'save').shown.map((s) => s.id)).toEqual(['wits_save']);
  });

  it('MAY SWAP on a class whose features teach a number of spells', () => {
    const page = (start: Definition) => {
      let now = start;
      const Harness = () => { const [def, setDef] = useState(start); return <ChoicesPage definition={def} edit={(next) => { now = next; setDef(next); }} />; };
      render(<Harness />);
      return () => choiceLists(now)[0].options[0].swaps;
    };
    page(GAME);
    expect(screen.queryByLabelText('MAY SWAP')).toBeNull();
    cleanup();
    const swaps = page(FEATURE(1, { learns: { count: 2 } }));
    pick('MAY SWAP', '1');
    expect(swaps()).toBe(1);
    pick('MAY SWAP', '');
    expect(swaps()).toBeUndefined();
  });

  it('an item: GIVES TEMPORARY HEALTH, EVERY 2 LEVELS, TARGETS and more', () => {
    let now = GAME;
    const Harness = () => { const [def, setDef] = useState(GAME); return <ItemsPage definition={def} edit={(next) => { now = next; setDef(next); }} />; };
    render(<Harness />);
    fireEvent.click(screen.getByRole('tab', { name: 'ITEMS' }));
    if (!screen.queryByRole('group', { name: 'Ward gives' })) press(/^Ward/);
    press('TEMPORARY HEALTH', within(screen.getByRole('group', { name: 'Ward gives' })));
    pick('Ward: every how many levels above', '2');
    expect((screen.getByLabelText('Ward: more targets for each level above') as HTMLInputElement).disabled).toBe(true);
    pick('TARGETS', '1');
    pick('Ward: more targets for each level above', '1');
    expect(itemList(now)[0]).toMatchObject({ temp: true, higher_every: 2, targets: { count: 1, more: 1 } });
  });
});

const WORKED = (more: object = {}) => ({ uses: { focus: { max: 5, spent: 2 } }, heals: { mend: { text: '@spent d6' } }, spendsMost: { mend: 4 }, increasesOpen: [], learns: [], picks: [], opens: [], levels: {}, ...more }) as unknown as Worked;
const MEND = { id: 'mend', label: 'Mend', healing: { how: 'one' }, spends: { feature: 'focus', label: 'Focus', count: 1, pick: true }, rolls: ['Burst'], rollIds: ['burst'] } as unknown as FeatureShown;

describe('on the sheet', () => {
  it('a cost they pick: from its least to its most or what is left, sent with what is pressed', () => {
    const ask = vi.fn();
    render(<FeatureUse f={{ ...MEND, healing: undefined } as FeatureShown} worked={WORKED({ heals: {}, acts: ['mend'] })} pools={[]} can ask={ask} />);
    expect((screen.getByRole('button', { name: 'Fewer FOCUS' }) as HTMLButtonElement).disabled).toBe(true);
    press('More FOCUS');
    press('More FOCUS');
    expect(screen.getByText('3 FOCUS')).toBeTruthy();
    expect((screen.getByRole('button', { name: 'More FOCUS' }) as HTMLButtonElement).disabled).toBe(true);
    press('Use Mend');
    expect(ask).toHaveBeenLastCalledWith({ kind: 'useFeature', feature: 'mend', spent: 3 });
    press('Fewer FOCUS');
    press('Use Mend');
    expect(ask).toHaveBeenLastCalledWith({ kind: 'useFeature', feature: 'mend', spent: 2 });
  });
  it('HEAL and a roll it gives ask the same; its most, or none left', () => {
    const ask = vi.fn(); const onRoll = vi.fn();
    render(<><FeatureHeal f={MEND} worked={WORKED({ spendsMost: { mend: 1 } })} pools={[]} can ask={ask} /><FeatureRolls f={MEND} worked={WORKED()} pools={[]} can onRoll={onRoll} /></>);
    const more = screen.getAllByRole('button', { name: 'More FOCUS' }) as HTMLButtonElement[];
    expect(more.map((b) => b.disabled)).toEqual([true, false]);
    fireEvent.click(more[1]);
    press(/^Heal with Mend|^HEAL/i);
    expect(ask).toHaveBeenCalledWith(expect.objectContaining({ kind: 'heal', feature: 'mend', spent: 1 }));
    press(/^Roll Burst/);
    expect(onRoll).toHaveBeenCalledWith(MEND, 'burst', { spent: 2 }, undefined);
    cleanup();
    render(<FeatureRolls f={MEND} worked={WORKED({ uses: { focus: { max: 5, spent: 5 } } })} pools={[]} can onRoll={onRoll} />);
    expect((screen.getByRole('button', { name: /^Roll Burst/ }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.queryByRole('button', { name: 'More FOCUS' })).toBeNull();
  });

  it('the uses\' boxes say the other rest', () => {
    render(<UseBoxes label="Focus" use={{ max: 3, spent: 0 }} refill="Long rest" also={{ rest: 'Short rest', back: '1' }} can onSpent={() => {}} />);
    expect(document.body.textContent).toMatch(/SHORT REST/i);
  });

  it('CAST says its targets; CAST FREE beside it, by each that lets them, with none left held', async () => {
    const items = { slots: [], list: [{ id: 'veil', label: 'Veil', needs: 'worn', features: [], type: 'spells', values: { level: 2 }, targets: { count: 3 } }],
      types: [{ id: 'spells', label: 'SPELLS', one: 'Spell', cast: 'pools', columns: [{ id: 'level', label: 'LEVEL', kind: 'number' }] }] };
    const onCast = vi.fn(() => Promise.resolve({ ok: true }));
    const data = { inventory: JSON.stringify([{ name: 'Veil', qty: 1, enc: '', bundled: false, carry: 'stowed', location: '', type: 'spells' }]),
      _worked: { items: [{ id: 'veil', needs: 'carried', spell: true, ready: true, working: true, free: [{ feature: 'night', name: 'Night Blood', left: 1 }, { feature: 'dusk', name: 'Dusk', left: 0 }, { feature: 'whim', name: 'Whim', left: null }] }], slots: [], pools: [] } };
    render(<OnActions data={data as never} readOnly={false} onFieldChange={() => {}} itemsShown={items as never} onItem={vi.fn()} onGearRoll={vi.fn()} onCast={onCast as never} onChoices={vi.fn()} rests={[]} />);
    expect(screen.getByRole('button', { name: 'CAST Veil' }).textContent).toBe('CAST · 3 TARGETS');
    const free = (name: string) => screen.getByRole('button', { name: `CAST Veil FREE with ${name}` }) as HTMLButtonElement;
    expect([free('Night Blood').textContent, free('Dusk').textContent, free('Whim').textContent]).toEqual(['CAST FREE · 1 LEFT', 'CAST FREE · 0 LEFT', 'CAST FREE']);
    expect(free('Dusk').disabled).toBe(true);
    fireEvent.click(free('Night Blood'));
    await waitFor(() => expect(onCast).toHaveBeenCalledWith({ item: 'veil', free: 'night' }));
  });

  it('LEVEL_UP.EXE counts a class\'s swaps over all it taught', () => {
    const learn = (feature: string) => ({ feature, count: 1, learned: [`${feature}1`], left: 0, classes: [], least: 1, most: 2, offers: ['new'], past: [], swaps: { option: 'mage', label: 'Mage', count: 1 } });
    render(<LevelUpSpells learns={[learn('a'), learn('b')] as never} labelOf={(id: string) => id} items={['a1', 'b1', 'new'].map((id) => ({ id, label: id, needs: '', features: [], values: { level: 1 } })) as never}
      kept={{ a: [] }} gm={false} confirmed={new Set()} onTicked={() => {}} onConfirmed={() => {}} />);
    expect(screen.getAllByText(/1 OF 1 SWAPPED/)).toHaveLength(2);
  });
});

describe('making the character', () => {
  const INC = { points: 2, most: 1, stats: [{ id: 'wits', label: 'Wits' }, { id: 'nerve', label: 'Nerve' }] };
  const LISTS = [{ id: 'bloods', one: 'Blood', many: 'Bloods', picks: 1, again: false, levelled: false, options: [{ id: 'clever', label: 'Clever', features: [{ id: 'clever_blood', label: 'Clever Blood', increase: INC }] }] }];
  const data = (more: object = {}, worked: object = {}) => ({ wits: 10, nerve: 10, _worked: { picks: [{ list: 'bloods', option: 'clever' }], increasesOpen: ['clever_blood'], ...worked }, ...more });
  const show = (d: object, onLevel?: (a: object) => void) => render(<ChoicesSection lists={LISTS as never} data={d as never} readOnly={false} onChoices={() => {}} onLevel={onLevel} takeBack creation="going" />);

  it('points spent under the pick that gives them, all of them before SPEND', () => {
    const onLevel = vi.fn();
    show(data(), onLevel);
    expect(screen.getByText('CLEVER BLOOD · 0 OF 2 POINTS SPENT')).toBeTruthy();
    press('More Wits');
    expect(screen.getByText('CLEVER BLOOD · 1 OF 2 POINTS SPENT')).toBeTruthy();
    expect((screen.getByRole('button', { name: 'SPEND' }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole('button', { name: 'More Wits' }) as HTMLButtonElement).disabled).toBe(true);
    press('More Nerve');
    press('SPEND');
    expect(onLevel).toHaveBeenCalledWith({ kind: 'spendIncrease', feature: 'clever_blood', spread: { wits: 1, nerve: 1 } });
  });
  it('before the stats are set, what the points add', () => {
    show(data({ wits: '', nerve: undefined }), vi.fn());
    press('More Wits');
    expect(['Wits', 'Nerve'].map((n) => screen.getByLabelText(`${n} with the points`).textContent)).toEqual(['+1', '+0']);
    cleanup();
    show(data(), vi.fn());
    press('More Wits');
    expect(['Wits', 'Nerve'].map((n) => screen.getByLabelText(`${n} with the points`).textContent)).toEqual(['11', '10']);
  });
  it('and taken back; off the flow, the sheet says nothing of them here, as before', () => {
    const onLevel = vi.fn();
    show(data({ _increases: { clever_blood: { wits: 1, nerve: 1 } } }, { increasesOpen: [] }), onLevel);
    press('Take back Clever Blood\'s points');
    expect(onLevel).toHaveBeenCalledWith({ kind: 'clearIncrease', feature: 'clever_blood' });
    cleanup();
    show(data());
    expect(screen.queryByText(/POINTS SPENT/)).toBeNull();
  });
  describe('on the sheet of a game where nobody goes up a level', () => {
    const spent = data({ _increases: { clever_blood: { wits: 1, nerve: 1 } } }, { increasesOpen: [] });
    const sheet = (d: object, how: object) => { cleanup(); return render(<ChoicesSection lists={LISTS as never} data={d as never} readOnly={false} onChoices={() => {}} pointsHere {...how} />); };
    it('the pick asks for them; once spent, only the GM takes them back', () => {
      const onLevel = vi.fn();
      sheet(data(), { onLevel });
      press('More Wits'); press('More Nerve'); press('SPEND');
      expect(onLevel).toHaveBeenCalledWith({ kind: 'spendIncrease', feature: 'clever_blood', spread: { wits: 1, nerve: 1 } });
      sheet(spent, { onLevel });
      expect(screen.getByText(/^SPENT · /)).toBeTruthy();
      expect(screen.queryByText('TAKE BACK')).toBeNull();
      sheet(spent, { onLevel, gm: true });
      press('Take back Clever Blood\'s points');
      expect(onLevel).toHaveBeenLastCalledWith({ kind: 'clearIncrease', feature: 'clever_blood' });
    });
    it('and says so to whoever can only read it', () => {
      sheet(data(), { readOnly: true });
      expect(screen.getByText('2 POINTS TO SPEND')).toBeTruthy();
      expect(screen.queryByRole('button', { name: 'SPEND' })).toBeNull();
    });
  });
  it('NEXT waits for them, whether or not anybody goes up a level here', () => {
    const template = (more: object) => ({ id: 'x', name: 'X', sections: [], choices: LISTS, creation: { steps: ['who', 'list:bloods'], stats: [] }, ...more }) as unknown as SheetTemplate;
    const step = (d: object, t = template({ levels: {} })) => stepAnswered(t, 'list:bloods', d as never);
    expect([step(data()), step(data({}, { increasesOpen: [] })), step(data(), template({}))]).toEqual([false, true, false]);
  });
});
