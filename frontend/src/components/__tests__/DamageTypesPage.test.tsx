import React, { useState } from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup, within, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRequire } from 'module';

import { DamageTypesPage } from '../DamageTypesPage';
import type { Definition, systemsApi } from '../../sheets/systemsApi';
import { HINTS } from '../../sheets/builderHelp';
import { BLANK_DRAWN } from '../../sheets/drawings';

/**
 * The builder's DAMAGE TYPES page (8b1b). Approved mockup damage-pipeline (2026-11-23, section 1): what RESIST, IMMUNE and
 * VULNERABLE mean, the starter set with switches, a system's own added and deleted, each one's name (its trouble said),
 * picture (a drawn icon of 32, an upload, or a drawing on the pad) and words. Every change is held to the server's checks.
 */

const { checkDefinition } = createRequire(import.meta.url)('../../../../backend/systemBuilder/definition.js');
afterEach(cleanup);

const H: Definition = { format: 1, name: 'Hearth' };
type Api = ReturnType<typeof systemsApi>;
const UPLOADED = `/uploads/condition_icons/${'d'.repeat(64)}.png`;

const open = (start: Definition = H, api?: Partial<Api>, published?: Definition | null) => {
  const edits: Definition[] = [];
  const Harness = () => {
    const [def, setDef] = useState(start);
    return <DamageTypesPage definition={def} edit={(next) => { edits.push(next); setDef(next); }} api={api as Api | undefined} published={published} />;
  };
  render(<Harness />);
  return { edits, last: () => edits[edits.length - 1] };
};
const list = () => within(screen.getByRole('list', { name: 'Damage types' }));
const detail = (name: RegExp | string) => within(screen.getByRole('region', { name }));
const types = (def: Definition) => (def.damage as { types?: Record<string, Record<string, unknown>> } | undefined)?.types;
const problems = (def: Definition) => checkDefinition(def).problems;

describe('the list', () => {
  it('the 17 starter types with switches, 13 on, and the count against forty; the first open', () => {
    open();
    expect(list().getAllByRole('switch')).toHaveLength(17);
    expect(list().getAllByRole('switch').filter((s) => s.getAttribute('aria-checked') === 'true')).toHaveLength(13);
    expect(screen.getByText('13 ON · 17 OF 40')).toBeTruthy();
    expect(list().getByRole('switch', { name: 'Physical on' }).getAttribute('aria-checked')).toBe('false');
    expect(screen.getByRole('region', { name: 'Fire damage type' })).toBeTruthy();
  });

  it('a switch turns a starter one off and on again, storing only what differs', async () => {
    const { last } = open();
    await userEvent.click(list().getByRole('switch', { name: 'Fire on' }));
    expect(types(last())).toEqual({ fire: { on: false } });
    expect(screen.getByText('12 ON · 17 OF 40')).toBeTruthy();
    await userEvent.click(list().getByRole('switch', { name: 'Fire on' }));
    expect(last().damage).toBeUndefined();
    await userEvent.click(list().getByRole('switch', { name: 'EMP on' }));
    expect(types(last())).toEqual({ emp: { on: true } });
  });

  it('+ TYPE adds one of its own, open to be named; DELETE asks first', async () => {
    const { last } = open();
    await userEvent.click(screen.getByRole('button', { name: '+ TYPE' }));
    expect(types(last())).toEqual({ new_type: { name: 'New type' } });
    const own = detail('New type damage type');
    expect(own.getByText('ONE OF THIS SYSTEM\'S OWN')).toBeTruthy();
    expect(list().getByText('OWN')).toBeTruthy();
    expect(problems(last())).toEqual([]);
    await userEvent.click(own.getByRole('button', { name: 'DELETE' }));
    await userEvent.click(own.getByRole('button', { name: 'KEEP' }));
    expect(types(last())).toEqual({ new_type: { name: 'New type' } });
    await userEvent.click(own.getByRole('button', { name: 'DELETE' }));
    await userEvent.click(own.getByRole('button', { name: 'DELETE' }));
    expect(last().damage).toBeUndefined();
    // A starter one has no DELETE.
    expect(detail('Fire damage type').queryByRole('button', { name: 'DELETE' })).toBeNull();
  });

  it('at forty, + TYPE waits', () => {
    const own = Object.fromEntries(Array.from({ length: 23 }, (_, i) => [`own_${i}`, { name: `Own ${i}` }]));
    open({ ...H, damage: { types: own } });
    expect((screen.getByRole('button', { name: '+ TYPE' }) as HTMLButtonElement).disabled).toBe(true);
  });
});

describe('the open type', () => {
  it('renamed, its trouble said beside it and in red in the list, as the server says it', async () => {
    const { last } = open();
    const box = screen.getByRole('textbox', { name: 'NAME' });
    expect(box.getAttribute('placeholder')).toBe('Fire');
    await userEvent.type(box, 'Cold');
    expect(types(last())).toEqual({ fire: { name: 'Cold' } });
    // The server names the second of the two, COLD; the one just renamed says why too, and both are red in the list.
    expect(problems(last()).map((p: { where: string; message: string }) => `${p.where}: ${p.message}`))
      .toEqual(['damage type cold, name: COLD is already the name of damage type fire; a hit names its type, so each needs its own']);
    expect(screen.getByRole('alert').textContent).toBe('COLD is also the name of damage type cold; a hit names its type, so each needs its own');
    expect(box.getAttribute('aria-invalid')).toBe('true');
    expect(list().getAllByText('COLD').map((b) => (b as HTMLElement).style.color)).toEqual(['var(--danger)', 'var(--danger)']);
    await userEvent.click(list().getAllByText('COLD')[1]);
    expect(screen.getByRole('alert').textContent).toBe('COLD is already the name of damage type fire; a hit names its type, so each needs its own');
    await userEvent.click(list().getAllByText('COLD')[0]);
    const again = screen.getByRole('textbox', { name: 'NAME' });
    await userEvent.clear(again);
    await userEvent.type(again, 'Flame');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(problems(last())).toEqual([]);
    expect(screen.getByLabelText('Read as').textContent).toBe('"2d6 FLAME DMG" on a line, any case; FLAME on a resistance.');
  });

  it('a drawn icon of 32, damage\'s five among them; or an upload', async () => {
    const { last } = open(H, { uploadIcon: async () => ({ ok: true as const, value: { icon: UPLOADED } }) } as Partial<Api>);
    const icons = screen.getByRole('radiogroup', { name: 'Icon' });
    expect(within(icons).getAllByRole('radio')).toHaveLength(32);
    expect(within(icons).getByRole('radio', { name: 'flame' }).getAttribute('aria-checked')).toBe('true');
    await userEvent.click(within(icons).getByRole('radio', { name: 'blade' }));
    expect(types(last())).toEqual({ fire: { icon: 'blade' } });
    const file = new File(['x'], 'i.png', { type: 'image/png' });
    await userEvent.upload(screen.getByLabelText('Upload an icon for Fire'), file);
    await screen.findByRole('radio', { name: 'Uploaded icon' });
    expect(types(last())).toEqual({ fire: { icon: UPLOADED } });
    expect(problems(last())).toEqual([]);
  });

  it('DRAW: the pad, with how it looks on the HEALTH page; a square drawn kept; an icon picked takes the drawing off', async () => {
    const { last } = open();
    await userEvent.click(screen.getByRole('button', { name: 'DRAW' }));
    expect(types(last())).toEqual({ fire: { drawn: BLANK_DRAWN } });
    const pad = screen.getByRole('group', { name: 'Drawing of Fire' });
    expect(screen.getByText('ON THE HEALTH PAGE')).toBeTruthy();
    fireEvent.click(within(pad).getByRole('button', { name: 'Square 1, 1' }), { detail: 0 });
    expect((types(last())!.fire.drawn as string[])[0]).toBe('8000');
    expect(problems(last())).toEqual([]);
    expect(screen.getByRole('img', { name: 'FIRE drawn' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'DRAW · EDIT' }).getAttribute('aria-pressed')).toBe('true');
    // No icon checked while it is drawn.
    expect(within(screen.getByRole('radiogroup', { name: 'Icon' })).getAllByRole('radio').some((r) => r.getAttribute('aria-checked') === 'true')).toBe(false);
    await userEvent.click(screen.getByRole('button', { name: 'DONE' }));
    expect(screen.queryByRole('group', { name: 'Drawing of Fire' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'DRAW · EDIT' }));
    expect(screen.getByRole('group', { name: 'Drawing of Fire' })).toBeTruthy();
    await userEvent.click(within(screen.getByRole('radiogroup', { name: 'Icon' })).getByRole('radio', { name: 'ray' }));
    expect(types(last())).toEqual({ fire: { icon: 'ray' } });
    expect(screen.queryByRole('group', { name: 'Drawing of Fire' })).toBeNull();
  });

  it('its words', async () => {
    const { last } = open();
    const words = screen.getByRole('textbox', { name: 'DESCRIPTION' });
    await userEvent.clear(words);
    await userEvent.type(words, 'Hot.');
    expect(types(last())).toEqual({ fire: { description: 'Hot.' } });
  });
});

describe('in this game', () => {
  it('what RESIST, IMMUNE and VULNERABLE mean, the app\'s words until typed over', async () => {
    const { last } = open();
    const resist = screen.getByRole('textbox', { name: 'RESIST' });
    expect([resist, screen.getByRole('textbox', { name: 'IMMUNE' }), screen.getByRole('textbox', { name: 'VULNERABLE' })].map((b) => b.getAttribute('placeholder')))
      .toEqual(['Takes half, rounded down.', 'Takes none.', 'Takes double.']);
    await userEvent.type(resist, 'Half.');
    expect(last().damage).toEqual({ resist: { means: 'Half.' } });
    await userEvent.clear(resist);
    expect(last().damage).toBeUndefined();
  });

  it('WORKS OUT AS beside each word, as the system has it; picked, kept as the server reads it, the words untouched', async () => {
    const { last } = open({ ...H, damage: { resist: { means: 'Half.', works_out: 'none' } } });
    const resist = screen.getByRole('combobox', { name: 'RESIST works out as' });
    expect(resist).toHaveProperty('value', 'none');
    expect([...resist.querySelectorAll('option')].map((o) => o.textContent)).toEqual(['HALF', 'NONE', 'DOUBLE', 'WORDS ONLY']);
    expect(screen.getByRole('combobox', { name: 'IMMUNE works out as' })).toHaveProperty('value', 'none');
    expect(screen.getByRole('combobox', { name: 'VULNERABLE works out as' })).toHaveProperty('value', 'double');
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'VULNERABLE works out as' }), 'WORDS ONLY');
    expect(last().damage).toEqual({ resist: { means: 'Half.', works_out: 'none' }, vulnerable: { works_out: 'words' } });
    await userEvent.selectOptions(resist, 'HALF');
    expect(last().damage).toEqual({ resist: { means: 'Half.' }, vulnerable: { works_out: 'words' } });
    expect(problems(last())).toEqual([]);
  });

  it('WORK IT OUT: on to start; off said, and WORKS OUT AS faded beside it', async () => {
    const { last } = open();
    const sw = screen.getByRole('switch', { name: 'Work out resistances' });
    expect(sw.getAttribute('aria-checked')).toBe('true');
    expect(screen.getByRole('region', { name: 'In this game' }).textContent).toContain('On: a hit\'s number changes as each word WORKS OUT AS says.');
    expect(screen.getByRole('combobox', { name: 'RESIST works out as' }).style.opacity).toBe('1');
    expect(screen.getAllByText('WORKS OUT AS').map((l) => l.style.opacity)).toEqual(['0.75', '0.75', '0.75']);
    await userEvent.click(sw);
    expect(last().damage).toEqual({ work_out: false });
    expect(screen.getByRole('region', { name: 'In this game' }).textContent).toContain('Off: every hit is taken as rolled, its resistances said beside it.');
    expect(screen.getByRole('combobox', { name: 'RESIST works out as' }).style.opacity).toBe('0.5');
    expect(screen.getAllByText('WORKS OUT AS').map((l) => l.style.opacity)).toEqual(['0.4', '0.4', '0.4']);
    await userEvent.click(sw);
    expect(last().damage).toBeUndefined();
  });

  it('CRITICAL HITS: NONE to start; each way with its own box, given back when picked again; kept as the server reads it', async () => {
    const { last } = open();
    const panel = within(screen.getByRole('region', { name: 'Critical hits' }));
    const is = within(panel.getByRole('group', { name: 'A critical is' }));
    const words = () => panel.getByRole('status', { name: 'Critical hits in words' }).textContent;
    expect(is.getAllByRole('button').map((b) => [b.textContent, b.getAttribute('aria-pressed')])).toEqual([['NONE', 'true'], ['A FACE', 'false'], ['BEATEN BY', 'false']]);
    expect(words()).toBe('No criticals.');
    expect(panel.queryByRole('combobox', { name: 'IT DOES' })).toBeNull();
    await userEvent.click(is.getByRole('button', { name: 'A FACE' }));
    expect(last().damage).toEqual({ critical: { is: 'face' } });
    const face = () => panel.getByRole('textbox', { name: 'Critical on this face or higher' }) as HTMLInputElement;
    expect(face().placeholder).toBe('20');
    await userEvent.type(face(), '19');
    await userEvent.selectOptions(panel.getByRole('combobox', { name: 'IT DOES' }), 'DOUBLE THE TOTAL');
    expect(last().damage).toEqual({ critical: { is: 'face', at: '19', does: 'total' } });
    expect(words()).toBe('A hit whose die shows 19 or higher is critical: its damage is doubled, the dice and what is added.');
    await userEvent.click(is.getByRole('button', { name: 'BEATEN BY' }));
    const by = panel.getByRole('textbox', { name: 'Critical when beaten by at least' }) as HTMLInputElement;
    expect([by.value, by.placeholder]).toEqual(['', '10']);
    await userEvent.type(by, '5');
    expect(last().damage).toEqual({ critical: { is: 'beaten', by: '5', does: 'total' } });
    await userEvent.click(is.getByRole('button', { name: 'NONE' }));
    expect(last().damage).toBeUndefined();
    await userEvent.click(is.getByRole('button', { name: 'A FACE' }));
    expect([face().value, last().damage]).toEqual(['19', { critical: { is: 'face', at: '19', does: 'total' } }]);
    await userEvent.click(panel.getByRole('button', { name: 'ALWAYS HITS' }));
    await userEvent.click(panel.getByRole('button', { name: 'ALWAYS MISSES' }));
    expect(last().damage).toEqual({ critical: { is: 'face', at: '19', does: 'total', highest: 'hits', lowest: 'misses' } });
    expect(problems(last())).toEqual([]);
    await userEvent.click(within(panel.getByRole('group', { name: 'Lowest face' })).getByRole('button', { name: 'COUNTS AS ROLLED' }));
    expect(last().damage).toEqual({ critical: { is: 'face', at: '19', does: 'total', highest: 'hits' } });
  });

  it('CRITICAL HITS: more dice, by a condition, and each only with a house rule', async () => {
    const { last } = open({ ...H, house_rules: [{ id: 'crits', name: 'CRITS' }, { id: 'fury', name: 'FURY' }], conditions: { stunned: { critical: 'melee' } }, damage: { critical: { is: 'face' } } } as Definition);
    const panel = within(screen.getByRole('region', { name: 'Critical hits' }));
    const critical = () => (last().damage as { critical: object }).critical;
    expect(panel.getByText('STUNNED (MELEE)')).toBeTruthy();
    expect(panel.queryByRole('group', { name: 'More dice for' })).toBeNull();
    expect(panel.queryByRole('combobox', { name: 'THOSE ONLY WITH' })).toBeNull();
    fireEvent.change(panel.getByRole('textbox', { name: 'How many more of its first die' }), { target: { value: '2' } });
    const way = within(panel.getByRole('group', { name: 'More dice for' }));
    expect(way.getAllByRole('button').map((b) => [b.textContent, b.getAttribute('aria-pressed')])).toEqual([['MELEE', 'false'], ['ANY', 'true']]);
    await userEvent.click(way.getByRole('button', { name: 'MELEE' }));
    await userEvent.selectOptions(panel.getByRole('combobox', { name: 'ONLY WITH' }), 'CRITS');
    await userEvent.selectOptions(panel.getByRole('combobox', { name: 'THOSE ONLY WITH' }), 'FURY');
    await userEvent.selectOptions(panel.getByRole('combobox', { name: 'THAT ONLY WITH' }), 'CRITS');
    expect(critical()).toEqual({ is: 'face', more: '2', more_for: 'melee', only_with: 'crits', more_with: 'fury', conditions_with: 'crits' });
    expect(problems(last())).toEqual([]);
    await userEvent.selectOptions(panel.getByRole('combobox', { name: 'ONLY WITH' }), '— always —');
    expect(critical()).not.toHaveProperty('only_with');
    // NONE, and back: all of it as it was.
    const is = within(panel.getByRole('group', { name: 'A critical is' }));
    await userEvent.click(is.getByRole('button', { name: 'NONE' }));
    expect(last().damage).toBeUndefined();
    await userEvent.click(is.getByRole('button', { name: 'A FACE' }));
    expect(critical()).toEqual({ is: 'face', more: '2', more_for: 'melee', more_with: 'fury', conditions_with: 'crits' });
    // No house rules and no such condition: nothing to pick, and where to make one.
    cleanup();
    open({ ...H, house_rules: [{ id: 'crits', name: 'CRITS' }], damage: { critical: { is: 'face' } } } as Definition);
    expect(screen.queryByRole('combobox', { name: 'THAT ONLY WITH' })).toBeNull();
    cleanup();
    open({ ...H, damage: { critical: { is: 'face' } } } as Definition);
    expect(screen.queryByRole('combobox', { name: /ONLY WITH/ })).toBeNull();
    expect(screen.getByText('None yet: set A HIT ON THEM on a condition, on CONDITIONS.')).toBeTruthy();
  });

  it('WHAT AN ATTACK MUST BEAT: typed on the token to start; from the sheet a formula or stat, another against ranged; given back when picked again', async () => {
    const GAME = { ...H, stats: [{ id: 'main', label: 'MAIN', stats: [{ id: 'dodge', label: 'Dodge' }] }], derived: [{ id: 'guard', label: 'Guard', formula: '10 + @dodge' }] };
    const { last } = open(GAME);
    const panel = within(screen.getByRole('region', { name: 'What an attack must beat' }));
    const words = () => panel.getByRole('status', { name: 'What an attack must beat in words' }).textContent;
    const pressed = () => within(panel.getByRole('group', { name: 'Defense' })).getAllByRole('button').map((b) => [b.textContent, b.getAttribute('aria-pressed')]);
    expect(pressed()).toEqual([['TYPED ON THE TOKEN', 'true'], ['FROM THE SHEET', 'false']]);
    expect(words()).toBe('As today: typed on each token, or in the box on its sheet.');
    expect(panel.queryByRole('combobox')).toBeNull();
    await userEvent.click(panel.getByRole('button', { name: 'FROM THE SHEET' }));
    expect(pressed()).toEqual([['TYPED ON THE TOKEN', 'false'], ['FROM THE SHEET', 'true']]);
    expect(words()).toBe('Pick the stat or formula it is.');
    expect(problems(last())).not.toEqual([]);
    const is = () => panel.getByRole('combobox', { name: 'IT IS' }) as HTMLSelectElement;
    expect([...is().options].map((o) => o.textContent)).toEqual(['PICK ONE', 'GUARD', 'DODGE']);
    await userEvent.selectOptions(is(), 'GUARD');
    const ranged = panel.getByRole('combobox', { name: 'AGAINST RANGED' }) as HTMLSelectElement;
    expect(ranged.selectedOptions[0].textContent).toBe('THE SAME');
    await userEvent.selectOptions(ranged, 'DODGE');
    expect(last().damage).toEqual({ defense: { is: 'guard', ranged: 'dodge' } });
    expect(problems(last())).toEqual([]);
    expect([...is().options].map((o) => o.textContent)).toEqual(['GUARD', 'DODGE']);
    await userEvent.click(panel.getByRole('button', { name: 'TYPED ON THE TOKEN' }));
    expect(last().damage).toBeUndefined();
    await userEvent.click(panel.getByRole('button', { name: 'FROM THE SHEET' }));
    expect(last().damage).toEqual({ defense: { is: 'guard', ranged: 'dodge' } });
    // A formula since removed still shows, by its id.
    cleanup();
    open({ ...H, damage: { defense: { is: 'guard' } } });
    expect((screen.getByRole('combobox', { name: 'IT IS' }) as HTMLSelectElement).selectedOptions[0].textContent).toBe('guard');
  });

  it('APPLY DAMAGE: CONFIRM to start, one of three pressed, each said', async () => {
    const { last } = open();
    const group = within(screen.getByRole('group', { name: 'Apply damage' }));
    expect(group.getAllByRole('button').map((b) => [b.textContent, b.getAttribute('aria-pressed')])).toEqual([['AUTO', 'false'], ['CONFIRM', 'true'], ['OFF', 'false']]);
    const said = () => screen.getByRole('region', { name: 'In this game' }).textContent;
    expect(said()).toContain('CONFIRM: a hit waits on its target\'s HEALTH');
    await userEvent.click(group.getByRole('button', { name: 'OFF' }));
    expect(last().damage).toEqual({ apply: 'off' });
    expect(said()).toContain('OFF: rolled and logged only');
    await userEvent.click(group.getByRole('button', { name: 'AUTO' }));
    expect(said()).toContain('AUTO: a hit is taken off its target\'s health at once');
    expect(group.getByRole('button', { name: 'AUTO' }).getAttribute('aria-pressed')).toBe('true');
    await userEvent.click(group.getByRole('button', { name: 'CONFIRM' }));
    expect(last().damage).toBeUndefined();
  });

  it('NOT PUBLISHED where the draft differs from what the table runs; gone once they agree; none never published', async () => {
    open(H, undefined, { ...H, damage: { apply: 'auto' } });
    const notes = () => screen.queryAllByText(/^NOT PUBLISHED/).map((n) => n.textContent);
    expect(notes()).toEqual(['NOT PUBLISHED: the table still uses AUTO']);
    await userEvent.click(screen.getByRole('switch', { name: 'Work out resistances' }));
    expect(notes()).toEqual(['NOT PUBLISHED: the table still works them out', 'NOT PUBLISHED: the table still uses AUTO']);
    expect(screen.getByText('NOT PUBLISHED: the table still uses AUTO').style.color).toBe('var(--warning)');
    await userEvent.click(screen.getByRole('switch', { name: 'Work out resistances' }));
    await userEvent.click(within(screen.getByRole('group', { name: 'Apply damage' })).getByRole('button', { name: 'AUTO' }));
    expect(notes()).toEqual([]);
    cleanup();
    open({ ...H, damage: { apply: 'off' } }, undefined, null);
    expect(notes()).toEqual([]);
  });

  it('every setting has its words beside it, each of the page\'s hints shown', () => {
    open({ ...H, house_rules: [{ id: 'crits', name: 'CRITS' }], conditions: { stunned: { critical: 'any' } }, damage: { critical: { is: 'face', more: '1' }, dice_critical: { on: true }, defense: { is: 'guard' } } } as Definition);
    // WHAT ARMOR TAKES OFF's are in ArmorTakesOff.test.tsx.
    const keys = Object.keys(HINTS).filter((k) => k.startsWith('damage.') && !k.startsWith('damage.armor')) as (keyof typeof HINTS)[];
    expect(keys).toHaveLength(28);
    // BY AT LEAST is there instead of THIS OR HIGHER.
    for (const k of keys.filter((x) => x !== 'damage.criticalBy')) expect(screen.getAllByRole('note', { name: HINTS[k] }).length, k).toBeGreaterThan(0);
    // One for each of the three words.
    expect(screen.getAllByRole('note', { name: HINTS['damage.means'] })).toHaveLength(3);
    expect(screen.getAllByRole('note', { name: HINTS['damage.worksOut'] })).toHaveLength(3);
    cleanup();
    open({ ...H, damage: { critical: { is: 'beaten' } } });
    expect(screen.getAllByRole('note', { name: HINTS['damage.criticalBy'] })).toHaveLength(1);
  });
});
