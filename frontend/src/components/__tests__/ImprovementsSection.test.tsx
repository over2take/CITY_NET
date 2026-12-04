// @vitest-environment jsdom
import React, { useState } from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, within, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { LevelsPage } from '../LevelsPage';
import { ChoicesPage } from '../ChoicesPage';
import type { Definition } from '../../sheets/systemsApi';
import { HINTS } from '../../sheets/builderHelp';
import { improvementsOf } from '../../sheets/improvements';
import { choiceLists } from '../../sheets/choices';

/**
 * IMPROVEMENTS on LEVELS and each class's row on CHOICES (8L2a; approved mockup docs/mockups/feature-at-levels.html,
 * 2026-12-02). What they work out is tested in sheets/__tests__/improvements.test.ts: here, that they draw it and every
 * control writes.
 */

afterEach(cleanup);

const SYSTEM: Definition = {
  format: 1, name: 'Improved', core: { advancement: ['milestone'] }, levels: { top: 20 },
  stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'might', label: 'Might' }] }],
  choices: [
    { id: 'classes', one: 'Class', many: 'Classes', levelled: true, options: [{ id: 'fighter', label: 'Fighter' }, { id: 'rogue', label: 'Rogue' }] },
    { id: 'feats', one: 'Feat', many: 'Feats', picked: 'features', options: [{ id: 'tough', label: 'Tough' }] },
    { id: 'styles', one: 'Style', many: 'Styles', options: [{ id: 'defense', label: 'Defense' }] },
  ],
} as unknown as Definition;
const held: { current: Definition } = { current: SYSTEM };
function Levels({ start, onGoTo }: { start: Definition; onGoTo?: (p: string) => void }) {
  const [def, setDef] = useState(start);
  return <LevelsPage definition={def} edit={(next) => { held.current = next; setDef(next); }} onGoTo={onGoTo as never} />;
}
function Choices({ start }: { start: Definition }) {
  const [def, setDef] = useState(start);
  return <ChoicesPage definition={def} edit={(next) => { held.current = next; setDef(next); }} />;
}
const section = () => within(screen.getByRole('region', { name: 'Improvements' }));
const form = (name: string) => within(screen.getByRole('group', { name: `Improvement ${name}` }));
const imps = () => improvementsOf(held.current);
const ASI = { id: 'asi', label: 'Ability Score Improvement', increase: { points: 2, instead: 'feats' } };
const withAsi = (over: Record<string, unknown> = {}) => ({ ...SYSTEM, levels: { top: 20, improvements: [{ ...ASI, ...over }] } }) as Definition;

describe('IMPROVEMENTS on LEVELS', () => {
  it('none yet, then + IMPROVEMENT makes one open: D&D\'s 2 points, ON EACH CLASS', async () => {
    render(<Levels start={SYSTEM} />);
    expect(section().getByText('IMPROVEMENTS · 0 OF 30')).toBeTruthy();
    expect(section().getByText(/None yet\. An improvement comes again and again/)).toBeTruthy();
    await userEvent.click(section().getByRole('button', { name: '+ IMPROVEMENT' }));
    expect(imps()).toEqual([{ id: 'improvement', label: 'IMPROVEMENT', increase: { points: 2 } }]);
    const f = form('IMPROVEMENT');
    expect(f.getByRole('button', { name: 'POINTS' }).getAttribute('aria-pressed')).toBe('true');
    expect(f.getByRole('button', { name: 'ON EACH CLASS' }).getAttribute('aria-pressed')).toBe('true');
    expect(f.getByLabelText('IMPROVEMENT in words').textContent).toBe('2 points across any stat. No class places it yet: set its levels on each class on CHOICES, under HIT DIE.');
    fireEvent.change(f.getByLabelText('NAME'), { target: { value: 'Ability Score Improvement' } });
    expect(imps()[0].label).toBe('Ability Score Improvement');
    fireEvent.change(form('Ability Score Improvement').getByLabelText('POINTS'), { target: { value: '3' } });
    expect(imps()[0].increase).toEqual({ points: 3 });
  });

  it('opened and closed with its ✎', async () => {
    render(<Levels start={withAsi()} />);
    expect(screen.queryByRole('group', { name: 'Improvement Ability Score Improvement' })).toBeNull();
    expect(section().getByText('ABILITY SCORE IMPROVEMENT')).toBeTruthy();
    await userEvent.click(section().getByRole('button', { name: 'Edit Ability Score Improvement' }));
    expect(form('Ability Score Improvement').getByLabelText('NAME')).toBeTruthy();
    await userEvent.click(section().getByRole('button', { name: 'Edit Ability Score Improvement' }));
    expect(screen.queryByRole('group', { name: 'Improvement Ability Score Improvement' })).toBeNull();
  });

  it('GIVES: A PICK from a list, OR INSTEAD with the points; a list picked on its own said; MAKE A LIST ON CHOICES', async () => {
    const onGoTo = vi.fn();
    render(<Levels start={withAsi()} onGoTo={onGoTo} />);
    await userEvent.click(section().getByRole('button', { name: 'Edit Ability Score Improvement' }));
    const f = () => form('Ability Score Improvement');
    expect(f().getByRole('button', { name: 'POINTS OR A PICK' }).getAttribute('aria-pressed')).toBe('true');
    expect((f().getByLabelText('OR INSTEAD') as HTMLSelectElement).value).toBe('feats');
    expect([...(f().getByLabelText('OR INSTEAD') as HTMLSelectElement).options].map((o) => o.text)).toEqual(['A FEAT', 'A STYLE']);
    await userEvent.click(f().getByRole('button', { name: 'A PICK' }));
    expect(imps()[0]).toEqual({ id: 'asi', label: 'Ability Score Improvement', choice: 'feats' });
    expect(f().queryByLabelText('POINTS')).toBeNull();
    fireEvent.change(f().getByLabelText('PICKS'), { target: { value: 'styles' } });
    expect(imps()[0].choice).toBe('styles');
    expect(f().getByText('STYLES is picked on its own, so there is nothing to pick here. Set it to THROUGH FEATURES or BOTH on its page.')).toBeTruthy();
    expect(f().getByLabelText('Ability Score Improvement in words').textContent).toMatch(/^A pick from Styles\./);
    await userEvent.click(f().getByRole('button', { name: 'MAKE A LIST ON CHOICES' }));
    expect(onGoTo).toHaveBeenCalledWith('choices');
    await userEvent.click(f().getByRole('button', { name: 'POINTS' }));
    expect(imps()[0]).toEqual({ id: 'asi', label: 'Ability Score Improvement', increase: { points: 2 } });
    expect(f().queryByLabelText('OR INSTEAD')).toBeNull();
  });

  it('with no list to pick from, says so', async () => {
    render(<Levels start={withAsi({ increase: undefined, choice: 'gone' }) && { ...withAsi({ increase: undefined, choice: 'gone' }), choices: [SYSTEM.choices![0]] } as Definition} />);
    await userEvent.click(section().getByRole('button', { name: 'Edit Ability Score Improvement' }));
    expect(form('Ability Score Improvement').getByText('No list to pick from yet: make one on CHOICES, like Feats or Talents.')).toBeTruthy();
    expect(form('Ability Score Improvement').queryByRole('combobox', { name: 'PICKS' })).toBeNull();
  });

  it('ONE FOR ALL: its character levels here, LISTED or EVERY, with where it comes and the words', async () => {
    render(<Levels start={withAsi()} />);
    await userEvent.click(section().getByRole('button', { name: 'Edit Ability Score Improvement' }));
    const f = () => form('Ability Score Improvement');
    await userEvent.click(f().getByRole('button', { name: 'ONE FOR ALL' }));
    expect(imps()[0]).toMatchObject({ on: 'all', at: { every: 4, from: 4 } });
    expect(f().getByRole('status').textContent).toBe('Every 4 levels from level 4: 5 times by level 20 (4, 8, 12, 16 and 20).');
    const strip = f().getByLabelText('Ability Score Improvement: where it comes');
    expect(strip.children).toHaveLength(20);
    fireEvent.change(f().getByRole('textbox', { name: 'Ability Score Improvement: every so many levels' }), { target: { value: '5' } });
    expect(imps()[0].at).toEqual({ every: 5, from: 4 });
    await userEvent.click(within(f().getByRole('group', { name: 'Ability Score Improvement: its levels' })).getByRole('button', { name: 'LISTED' }));
    expect(imps()[0].at).toEqual([4, 9, 14, 19]);
    const box = f().getByRole('textbox', { name: 'Ability Score Improvement: levels' });
    fireEvent.change(box, { target: { value: '19, 4, 8' } });
    expect(imps()[0].at).toEqual([4, 9, 14, 19]);
    fireEvent.blur(box);
    expect(imps()[0].at).toEqual([4, 8, 19]);
    expect(f().getByLabelText('Ability Score Improvement in words').textContent).toBe('2 points across any stat, or a Feat instead. By character level, whatever the class.');
    await userEvent.click(f().getByRole('button', { name: 'ON EACH CLASS' }));
    expect(imps()[0]).toEqual(ASI);
  });

  it('DELETE asks first, and takes every class\'s levels for it', async () => {
    const start = { ...withAsi(), choices: [{ ...SYSTEM.choices![0] as object, options: [{ id: 'fighter', label: 'Fighter', improvements: { asi: [4] } }] }, SYSTEM.choices![1]] } as Definition;
    render(<Levels start={start} />);
    await userEvent.click(section().getByRole('button', { name: 'Edit Ability Score Improvement' }));
    await userEvent.click(form('Ability Score Improvement').getByRole('button', { name: 'DELETE IMPROVEMENT' }));
    const asking = within(screen.getByRole('group', { name: 'Delete Ability Score Improvement' }));
    expect(asking.getByText('Delete Ability Score Improvement, and every class\'s levels for it?')).toBeTruthy();
    await userEvent.click(asking.getByRole('button', { name: 'KEEP' }));
    expect(imps()).toHaveLength(1);
    await userEvent.click(form('Ability Score Improvement').getByRole('button', { name: 'DELETE IMPROVEMENT' }));
    await userEvent.click(within(screen.getByRole('group', { name: 'Delete Ability Score Improvement' })).getByRole('button', { name: 'DELETE' }));
    expect(imps()).toEqual([]);
    expect(choiceLists(held.current)[0].options[0]).not.toHaveProperty('improvements');
  });

  it('each name has its "?" words', async () => {
    render(<Levels start={withAsi({ on: 'all', at: [4] })} />);
    await userEvent.click(section().getByRole('button', { name: 'Edit Ability Score Improvement' }));
    for (const key of ['levels.imps', 'levels.impName', 'levels.impGives', 'levels.impPick', 'levels.impOn', 'levels.impAt'] as (keyof typeof HINTS)[]) {
      expect(screen.getByRole('note', { name: HINTS[key] }), key).toBeTruthy();
    }
  });
});

describe('each class\'s row on CHOICES, under HIT DIE', () => {
  const option = (name: string) => within(screen.getByRole('region', { name: `${name} option` }));
  it('one for each improvement ON EACH CLASS: NONE, then LISTED and EVERY, written to the class', async () => {
    render(<Choices start={{ ...withAsi(), levels: { top: 20, improvements: [ASI, { id: 'boost', label: 'Boost', increase: { points: 1 }, on: 'all', at: [5] }] } } as Definition} />);
    const fighter = () => option('Fighter');
    // Only ON EACH CLASS: Boost is by character level.
    expect(fighter().getByText('ABILITY SCORE IMPROVEMENT')).toBeTruthy();
    expect(fighter().queryByText('BOOST')).toBeNull();
    expect(fighter().getByRole('note', { name: HINTS['choices.impAt'] })).toBeTruthy();
    const levels = () => within(fighter().getByRole('group', { name: 'Ability Score Improvement: its levels' }));
    expect(levels().getByRole('button', { name: 'NONE' }).getAttribute('aria-pressed')).toBe('true');
    await userEvent.click(levels().getByRole('button', { name: 'LISTED' }));
    expect(choiceLists(held.current)[0].options[0].improvements).toEqual({ asi: [4] });
    const box = fighter().getByRole('textbox', { name: 'Ability Score Improvement: levels' });
    fireEvent.change(box, { target: { value: '4, 6, 8, 12, 14, 16, 19' } });
    fireEvent.blur(box);
    expect(choiceLists(held.current)[0].options[0].improvements).toEqual({ asi: [4, 6, 8, 12, 14, 16, 19] });
    expect(fighter().getByRole('status').textContent).toBe('At Fighter levels 4, 6, 8, 12, 14, 16 and 19: 7 times by level 20.');
    await userEvent.click(levels().getByRole('button', { name: 'EVERY' }));
    expect(choiceLists(held.current)[0].options[0].improvements).toEqual({ asi: { every: 4, from: 4 } });
    await userEvent.click(levels().getByRole('button', { name: 'NONE' }));
    expect(choiceLists(held.current)[0].options[0]).not.toHaveProperty('improvements');
  });

  it('a list without levels has no row', async () => {
    render(<Choices start={withAsi()} />);
    await userEvent.click(within(screen.getByRole('list', { name: 'Lists' })).getByRole('button', { name: /FEATS/ }));
    expect(option('Tough').queryByText('ABILITY SCORE IMPROVEMENT')).toBeNull();
  });
});

describe('TURN INTO AN IMPROVEMENT on a class\'s feature (8L4)', () => {
  const INC = { points: 2, instead: 'feats' };
  const COPIES = { ...SYSTEM, choices: [
    { ...SYSTEM.choices![0] as object, options: [
      { id: 'fighter', label: 'Fighter', features: [{ id: 'asi', label: 'Ability Score Improvement', at: 4, increase: INC }, { id: 'asi_8', label: 'Ability Score Improvement', at: 8, increase: INC }] },
      { id: 'rogue', label: 'Rogue', features: [{ id: 'asi_r', label: 'Ability Score Improvement', at: 10, increase: { points: 1 } }] },
    ] },
    SYSTEM.choices![1], SYSTEM.choices![2],
  ] } as Definition;

  it('asks first, saying the copies, those left and that characters keep theirs; KEEP AS THEY ARE changes nothing; TURN THEM makes it', async () => {
    held.current = COPIES;
    render(<Choices start={COPIES} />);
    const fighter = () => within(screen.getByRole('region', { name: 'Fighter option' }));
    await userEvent.click(fighter().getAllByRole('button', { name: /ABILITY SCORE IMPROVEMENT/ })[0]);
    await userEvent.click(fighter().getByRole('button', { name: 'TURN INTO AN IMPROVEMENT' }));
    const asking = within(screen.getByRole('group', { name: 'Turn Ability Score Improvement into an improvement' }));
    expect(asking.getByText('2 copies of Ability Score Improvement, the same increase: FIGHTER 4 8.')).toBeTruthy();
    expect(asking.getByText(/Characters who have them keep every point spent and every feat picked: nothing on their sheets changes\./)).toBeTruthy();
    expect(asking.getByText('Left as they are: ROGUE 10 (another increase).')).toBeTruthy();
    await userEvent.click(asking.getByRole('button', { name: 'KEEP AS THEY ARE' }));
    expect(screen.queryByRole('group', { name: 'Turn Ability Score Improvement into an improvement' })).toBeNull();
    expect(imps()).toEqual([]);
    await userEvent.click(fighter().getByRole('button', { name: 'TURN INTO AN IMPROVEMENT' }));
    await userEvent.click(screen.getByRole('button', { name: 'TURN THEM' }));
    expect(imps()).toEqual([{ id: 'ability_score_improvement', label: 'Ability Score Improvement', increase: INC, was: { fighter: { 4: 'asi', 8: 'asi_8' } } }]);
    // The class's row under HIT DIE now says its levels; the copies gone from its features.
    expect(fighter().getByRole('status').textContent).toBe('At Fighter levels 4 and 8: 2 times by level 20.');
    expect(fighter().queryAllByRole('button', { name: /ABILITY SCORE IMPROVEMENT/ })).toHaveLength(0);
  });

  it('not on a feature without an increase, nor on a list without levels', async () => {
    render(<Choices start={{ ...COPIES, choices: [{ ...(COPIES.choices![0] as object), options: [{ id: 'fighter', label: 'Fighter', features: [{ id: 'grit', label: 'Grit', at: 1 }] }] }, SYSTEM.choices![1]] } as Definition} />);
    await userEvent.click(within(screen.getByRole('region', { name: 'Fighter option' })).getByRole('button', { name: /GRIT/ }));
    expect(screen.queryByRole('button', { name: 'TURN INTO AN IMPROVEMENT' })).toBeNull();
  });
});
