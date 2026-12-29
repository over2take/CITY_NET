import React, { useState } from 'react';
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup, within, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRequire } from 'module';

import { StatsRulesPage } from '../StatsRulesPage';
import { systemsApi, type Definition } from '../../sheets/systemsApi';
import { HINTS } from '../../sheets/builderHelp';

/**
 * The builder's STATS & RULES page, STATS and TABLES (4b2d1). Approved mockup builder-stats-rules
 * (2026-10-06): stats in groups with a SAMPLE column; tables as "up to / gives" rows with TRY IT.
 */

afterEach(() => cleanup());

const open = (start: Definition = { format: 1, name: 'Hearth' }) => {
  const edits: Definition[] = [];
  const Harness = () => {
    const [def, setDef] = useState(start);
    return <StatsRulesPage definition={def} edit={(next) => { edits.push(next); setDef(next); }} />;
  };
  render(<Harness />);
  return { edits, last: () => edits[edits.length - 1] };
};
const HEARTH: Definition = { format: 1, name: 'Hearth', stats: [
  { id: 'abilities', label: 'ABILITIES', stats: [{ id: 'str', label: 'Strength', min: 3, max: 18 }, { id: 'dex', label: 'Dexterity' }] },
  { id: 'skills', label: 'SKILLS', stats: [{ id: 'shoot', label: 'Shoot', tie: 'dex' }] },
], samples: { str: 16 } };
const stat = (id: string) => screen.getByTestId(`stat-${id}`);

describe('STATS', () => {
  it('shows each group with its stats, ids, ranges, ties and samples', () => {
    open(HEARTH);
    expect(screen.getByRole('tab', { name: 'STATS' }).getAttribute('aria-selected')).toBe('true');
    expect(screen.getAllByLabelText('Group name').map((i) => (i as HTMLInputElement).value)).toEqual(['ABILITIES', 'SKILLS']);
    expect(stat('str').textContent).toContain('@str');
    expect((within(stat('str')).getByLabelText('Strength lowest') as HTMLInputElement).value).toBe('3');
    expect((within(stat('dex')).getByLabelText('Dexterity lowest') as HTMLInputElement).value).toBe('');
    expect((within(stat('shoot')).getByLabelText('Shoot tied to') as HTMLSelectElement).value).toBe('dex');
    expect((within(stat('str')).getByLabelText('Strength sample') as HTMLInputElement).value).toBe('16');
    expect((within(stat('dex')).getByLabelText('Dexterity sample') as HTMLInputElement).value).toBe('');
  });

  it('adds a group and a stat, and renames them', async () => {
    const { last } = open();
    await userEvent.click(screen.getByText('+ GROUP'));
    await userEvent.click(screen.getByText('+ STAT'));
    expect(last().stats).toEqual([{ id: 'new_group', label: 'NEW GROUP', stats: [{ id: 'new_stat', label: 'New stat', min: 0, max: 10 }] }]);
    const group = screen.getByLabelText('Group name');
    await userEvent.clear(group);
    await userEvent.type(group, 'ABILITIES');
    const name = screen.getByLabelText('New stat name');
    await userEvent.clear(name);
    await userEvent.type(name, 'Grit');
    expect(last().stats).toEqual([{ id: 'new_group', label: 'ABILITIES', stats: [{ id: 'new_stat', label: 'Grit', min: 0, max: 10 }] }]);
  });

  it('SHOW WHAT EACH ROLLS (2026-12-29): the switch of a group, off to start and off again storing nothing; kept through a rename', async () => {
    const { last } = open({ format: 1, name: 'Tally', stats: [{ id: 'skills', label: 'SKILLS', stats: [] }, { id: 'abilities', label: 'ABILITIES', stats: [] }] } as Definition);
    const shown = () => screen.getByRole('switch', { name: 'Show what each of SKILLS rolls' });
    expect(shown().getAttribute('aria-checked')).toBe('false');
    await userEvent.click(shown());
    expect(last().stats).toEqual([{ id: 'skills', label: 'SKILLS', stats: [], rolls: true }, { id: 'abilities', label: 'ABILITIES', stats: [] }]);
    fireEvent.change(screen.getAllByLabelText('Group name')[0], { target: { value: 'TALENTS' } });
    expect((last().stats as object[])[0]).toEqual({ id: 'skills', label: 'TALENTS', stats: [], rolls: true });
    const now = screen.getByRole('switch', { name: 'Show what each of TALENTS rolls' });
    expect(now.getAttribute('aria-checked')).toBe('true');
    await userEvent.click(now);
    expect((last().stats as object[])[0]).toEqual({ id: 'skills', label: 'TALENTS', stats: [] });
  });

  it('sets and clears a range, a tie and a sample', async () => {
    const { last } = open(HEARTH);
    fireEvent.change(within(stat('str')).getByLabelText('Strength highest'), { target: { value: '' } });
    fireEvent.change(within(stat('dex')).getByLabelText('Dexterity lowest'), { target: { value: '2.6' } });
    await userEvent.selectOptions(within(stat('shoot')).getByLabelText('Shoot tied to'), '');
    fireEvent.change(within(stat('dex')).getByLabelText('Dexterity sample'), { target: { value: '14' } });
    fireEvent.change(within(stat('str')).getByLabelText('Strength sample'), { target: { value: '' } });
    const stats = (last().stats as { stats: object[] }[]).flatMap((g) => g.stats);
    expect(stats).toEqual([{ id: 'str', label: 'Strength', min: 3 }, { id: 'dex', label: 'Dexterity', min: 3 }, { id: 'shoot', label: 'Shoot' }]);
    expect(last().samples).toEqual({ dex: 14 });
  });

  it('offers any other stat to tie to, never itself', () => {
    open(HEARTH);
    const options = [...(within(stat('shoot')).getByLabelText('Shoot tied to') as HTMLSelectElement).options].map((o) => o.textContent);
    expect(options).toEqual(['none', 'Strength', 'Dexterity']);
  });

  it('removes a stat, and a whole group', async () => {
    const { last } = open(HEARTH);
    await userEvent.click(screen.getByLabelText('Remove Strength'));
    expect('samples' in last()).toBe(false);
    await userEvent.click(screen.getByLabelText('Remove the SKILLS group'));
    expect(last().stats).toEqual([{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'dex', label: 'Dexterity' }] }]);
  });
});

describe('FORMULAS', () => {
  const req = createRequire(import.meta.url);
  const { previewDerived } = req('../../../../backend/systemBuilder/derived.js');
  const { previewFormulas } = req('../../../../backend/systemBuilder/formulaPreview.js');
  /** The routes' own work, done here with the server's engine: the values, and each formula read for the box (formula box 3). */
  const server = vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
    const { definition, formulas } = JSON.parse(String(init!.body));
    const body = String(url).includes('preview-formulas')
      ? { results: previewFormulas(definition, formulas), sampleLevel: 3 }
      : previewDerived({ lookups: definition.lookups, derived: definition.derived }, definition.samples || {});
    return { ok: true, status: 200, json: async () => body } as unknown as Response;
  });
  const valueCalls = () => server.mock.calls.filter((c) => String(c[0]).includes('preview-values')).length;
  const SYSTEM: Definition = { ...HEARTH, samples: { str: 16, dex: 14 },
    lookups: { mod: { bands: [{ upTo: 7, value: -1 }, { upTo: 13, value: 0 }, { value: 1 }] } },
    derived: [{ id: 'str_mod', label: 'Strength mod', formula: 'mod(@str)' }, { id: 'save', label: 'Save', formula: '16 - @str_mod' }] };
  const openFormulas = async (start: Definition = SYSTEM) => {
    const edits: Definition[] = [];
    const Harness = () => {
      const [def, setDef] = useState(start);
      return <StatsRulesPage definition={def} api={systemsApi('gm', server as typeof fetch)} edit={(next) => { edits.push(next); setDef(next); }} />;
    };
    render(<Harness />);
    await userEvent.click(screen.getByRole('tab', { name: 'FORMULAS' }));
    return { last: () => edits[edits.length - 1] };
  };
  const value = (id: string) => screen.getByTestId(`value-${id}`).textContent;

  it('shows each formula with its name, id, users, and its value for the sample', async () => {
    await openFormulas();
    expect(screen.getByTestId('formula-str_mod').textContent).toContain('@str_mod · used by Save');
    await waitFor(() => expect(value('save')).toBe('15'));
    expect(value('str_mod')).toBe('1');
  });

  it('works the values out again a moment after typing stops', async () => {
    await openFormulas();
    await waitFor(() => expect(value('save')).toBe('15'));
    const calls = valueCalls();
    const formula = screen.getByLabelText('Save formula');
    await userEvent.clear(formula);
    await userEvent.type(formula, '20 - @str_mod');
    await waitFor(() => expect(value('save')).toBe('19'));
    // Asked once for the whole burst of typing, not once a key.
    expect(valueCalls() - calls).toBeLessThanOrEqual(2);
  });

  it('says each formula in words under it, and a name the system hasn\'t got in red with its fix (formula box 3)', async () => {
    const { last } = await openFormulas({ ...SYSTEM, derived: [...(SYSTEM.derived as object[]), { id: 'grip', label: 'Grip', formula: '@strr' }] });
    const row = within(screen.getByTestId('formula-grip'));
    await waitFor(() => expect(row.getByTestId('formula-words').textContent).toBe("@strr isn't one of this system's names" + 'USE @str'));
    const box = screen.getByLabelText('Grip formula');
    expect(box.getAttribute('aria-invalid')).toBe('true');
    expect(box.getAttribute('aria-describedby')).toBe(row.getByTestId('formula-words').id);
    // Read with its box, not called out as it changes: twenty of them sit on this page.
    expect(row.getByTestId('formula-words').getAttribute('role')).toBeNull();
    await userEvent.click(row.getByRole('button', { name: 'USE @str' }));
    expect((last().derived as { id: string; formula: string }[]).find((f) => f.id === 'grip')!.formula).toBe('@str');
    await waitFor(() => expect(row.getByTestId('formula-words').textContent).toBe('your Strength'));
    expect(box.hasAttribute('aria-invalid')).toBe(false);
    expect(within(screen.getByTestId('formula-save')).getByTestId('formula-words').textContent).toBe('worked out from Strength mod');
  });

  it('marks only the part of a condition with a misspelt name, its fix under that part', async () => {
    const { last } = await openFormulas({ ...SYSTEM, derived: [...(SYSTEM.derived as object[]), { id: 'hurt', label: 'Hurt', kind: 'condition', when: '@str < 5', then: '1', else: '@str_md' }] });
    const row = within(screen.getByTestId('formula-hurt'));
    await waitFor(() => expect(row.getByRole('button', { name: 'USE @str_mod' })).toBeInTheDocument());
    expect(row.getAllByTestId('formula-words')).toHaveLength(1);
    expect(screen.getByLabelText('Hurt else').getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByLabelText('Hurt if').hasAttribute('aria-invalid')).toBe(false);
    await userEvent.click(row.getByRole('button', { name: 'USE @str_mod' }));
    expect((last().derived as { id: string; else: string }[]).find((f) => f.id === 'hurt')!.else).toBe('@str_mod');
    await waitFor(() => expect(row.queryByTestId('formula-words')).toBeNull());
  });

  it('never lets a late answer for an older formula overwrite a newer one', async () => {
    const answers: ((body: object) => void)[] = [];
    // Only the values are held back; the words (formula box 3) come at once, and say nothing here.
    const slow = vi.fn((url: RequestInfo | URL) => (String(url).includes('preview-values')
      ? new Promise<Response>((resolve) => {
        answers.push((body) => resolve({ ok: true, status: 200, json: async () => body } as unknown as Response));
      })
      : Promise.resolve({ ok: true, status: 200, json: async () => ({ results: [], sampleLevel: 3 }) } as unknown as Response)));
    const Harness = () => {
      const [def, setDef] = useState<Definition>(SYSTEM);
      return <StatsRulesPage definition={def} api={systemsApi('gm', slow as unknown as typeof fetch)} edit={setDef} />;
    };
    render(<Harness />);
    await userEvent.click(screen.getByRole('tab', { name: 'FORMULAS' }));
    await waitFor(() => expect(answers).toHaveLength(1));
    const formula = screen.getByLabelText('Save formula');
    await userEvent.clear(formula);
    await userEvent.type(formula, '20');
    await waitFor(() => expect(answers).toHaveLength(2));
    answers[1]({ values: { save: 20 }, problems: [] });
    await waitFor(() => expect(value('save')).toBe('20'));
    answers[0]({ values: { save: 15 }, problems: [] });
    await new Promise((r) => setTimeout(r, 50));
    expect(value('save')).toBe('20');
  });

  it('shows a mistake under its formula, keeping the others\' values', async () => {
    await openFormulas({ ...SYSTEM, derived: [...(SYSTEM.derived as object[]), { id: 'broken', formula: 'mod(' }] });
    expect((await screen.findByRole('alert')).textContent).toMatch(/.+/);
    expect(screen.getByLabelText('broken formula').getAttribute('aria-invalid')).toBe('true');
    expect(value('broken')).toBe('·');
    expect(value('save')).toBe('15');
  });

  it('names, adds and removes formulas', async () => {
    const { last } = await openFormulas({ format: 1, name: 'Hearth' });
    await userEvent.click(screen.getByText('+ FORMULA'));
    expect(last().derived).toEqual([{ id: 'new_formula', label: 'New formula', formula: '0' }]);
    const name = screen.getByLabelText('New formula name');
    await userEvent.clear(name);
    expect(last().derived).toEqual([{ id: 'new_formula', formula: '0' }]);
    await userEvent.click(screen.getByLabelText('Remove new_formula'));
    expect('derived' in last()).toBe(false);
  });

  it('the cursor after a name put in, though the screen catches up before the next click (2026-12-18: CI, slower, put max() at the end)', async () => {
    // A frame comes at once, the order a slow machine gave CI: the cursor must already be in place, whenever the next click comes.
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => { cb(0); return 0; });
    try {
      const { last } = await openFormulas();
      const formula = screen.getByLabelText('Save formula') as HTMLInputElement;
      await userEvent.click(formula);
      formula.setSelectionRange(2, 2);
      fireEvent.select(formula);
      await userEvent.click(screen.getByRole('button', { name: '@dex' }));
      await userEvent.click(screen.getByRole('button', { name: 'max()' }));
      expect((last().derived as { id: string; formula: string }[]).find((f) => f.id === 'save')!.formula).toBe('16@dexmax() - @str_mod');
    } finally { vi.unstubAllGlobals(); }
  });

  it('puts a name from INSERT at the cursor, once a formula is clicked', async () => {
    const { last } = await openFormulas();
    const chip = screen.getByRole('button', { name: '@dex' });
    expect((chip as HTMLButtonElement).disabled).toBe(true);
    const formula = screen.getByLabelText('Save formula') as HTMLInputElement;
    await userEvent.click(formula);
    formula.setSelectionRange(2, 2);
    fireEvent.select(formula);
    await userEvent.click(screen.getByRole('button', { name: '@dex' }));
    expect((last().derived as { id: string; formula: string }[]).find((f) => f.id === 'save')!.formula).toBe('16@dex - @str_mod');
    await userEvent.click(screen.getByRole('button', { name: 'max()' }));
    expect((last().derived as { id: string; formula: string }[]).find((f) => f.id === 'save')!.formula).toBe('16@dexmax() - @str_mod');
    expect(screen.getByRole('button', { name: 'mod()' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '@str_mod' })).toBeTruthy();
  });

  // Conditions written in FORMS as on the map (5b6a): IF, THEN and ELSE, worked out by the server's engine.
  const HURT: Definition = { ...SYSTEM, derived: [...(SYSTEM.derived as object[]), { id: 'hurt', label: 'Hurt', kind: 'condition', when: '@str < 5', then: '1', else: '@str_mod' }] };
  const hurt = (last: () => Definition) => (last().derived as Record<string, string>[]).find((f) => f.id === 'hurt')!;

  it('shows a condition as IF, THEN and ELSE, each written like a formula and worked out on the sample', async () => {
    const { last } = await openFormulas(HURT);
    expect((screen.getByLabelText('Hurt if') as HTMLInputElement).value).toBe('@str < 5');
    expect((screen.getByLabelText('Hurt then') as HTMLInputElement).value).toBe('1');
    expect((screen.getByLabelText('Hurt else') as HTMLInputElement).value).toBe('@str_mod');
    expect(screen.queryByLabelText('Hurt formula')).toBeNull();
    await waitFor(() => expect(value('hurt')).toBe('1'));
    const when = screen.getByLabelText('Hurt if');
    await userEvent.clear(when);
    await userEvent.type(when, '@str > 5');
    const then = screen.getByLabelText('Hurt then');
    await userEvent.clear(then);
    await userEvent.type(then, '3');
    expect(hurt(last)).toEqual({ id: 'hurt', label: 'Hurt', kind: 'condition', when: '@str > 5', then: '3', else: '@str_mod' });
    await waitFor(() => expect(value('hurt')).toBe('3'));
    // What reads a formula counts a condition's parts.
    expect(screen.getByTestId('formula-str_mod').textContent).toContain('used by Save, Hurt');
  });

  it('marks all three boxes when a condition has a mistake', async () => {
    await openFormulas({ ...SYSTEM, derived: [{ id: 'odd', kind: 'condition', when: '@str >', then: '1', else: '0' }] });
    expect((await screen.findByRole('alert')).textContent).toMatch(/.+/);
    for (const part of ['if', 'then', 'else']) expect(screen.getByLabelText(`odd ${part}`).getAttribute('aria-invalid')).toBe('true');
  });

  it('adds a condition with + CONDITION, comparing the first stat', async () => {
    const { last } = await openFormulas(HEARTH);
    await userEvent.click(screen.getByText('+ CONDITION'));
    expect(last().derived).toEqual([{ id: 'new_condition', label: 'New condition', kind: 'condition', when: '@str > 0', then: '1', else: '0' }]);
  });

  it('puts a name from INSERT in whichever box of a condition was clicked', async () => {
    const { last } = await openFormulas(HURT);
    const otherwise = screen.getByLabelText('Hurt else') as HTMLInputElement;
    await userEvent.click(otherwise);
    otherwise.setSelectionRange(0, 0);
    fireEvent.select(otherwise);
    await userEvent.click(screen.getByRole('button', { name: '@dex' }));
    expect(hurt(last).else).toBe('@dex@str_mod');
    expect(hurt(last).when).toBe('@str < 5');
    // INSERT puts the cursor back in its box a frame later. On a slow runner that frame came after
    // the click below and took the cursor back to ELSE, so max() went there: wait for it first.
    await waitFor(() => expect(document.activeElement).toBe(otherwise));
    const when = screen.getByLabelText('Hurt if') as HTMLInputElement;
    await userEvent.click(when);
    when.setSelectionRange(4, 4);
    fireEvent.select(when);
    await userEvent.click(screen.getByRole('button', { name: 'max()' }));
    expect(hurt(last).when).toBe('@strmax() < 5');
  });
});

describe('TABLES', () => {
  const MOD: Definition = { format: 1, name: 'Hearth', lookups: { mod: { label: 'Attribute modifier', bands: [{ upTo: 7, value: -1 }, { upTo: 13, value: 0 }, { value: 1 }] } } };
  const tables = () => userEvent.click(screen.getByRole('tab', { name: 'TABLES' }));

  it('shows each table\'s rows, the last catching everything higher, and tries a number', async () => {
    open(MOD);
    await tables();
    expect((screen.getByLabelText('Table name') as HTMLInputElement).value).toBe('Attribute modifier');
    expect(screen.getByText('mod()')).toBeTruthy();
    expect(screen.getByTestId('band-mod-2').textContent).toContain('anything higher');
    expect(screen.getByTestId('try-mod').textContent).toBe('0');
    fireEvent.change(screen.getByLabelText('Try Attribute modifier'), { target: { value: '15' } });
    expect(screen.getByTestId('try-mod').textContent).toBe('1');
    fireEvent.change(screen.getByLabelText('Try Attribute modifier'), { target: { value: '3' } });
    expect(screen.getByTestId('try-mod').textContent).toBe('-1');
  });

  it('adds, sets and removes rows', async () => {
    const { last } = open(MOD);
    await tables();
    await userEvent.click(screen.getByText('+ ROW'));
    const bands = () => (last().lookups as { mod: { bands: object[] } }).mod.bands;
    expect(bands()).toEqual([{ upTo: 7, value: -1 }, { upTo: 13, value: 0 }, { upTo: 14, value: 0 }, { value: 1 }]);
    fireEvent.change(screen.getByLabelText('Row 3 gives'), { target: { value: '5' } });
    fireEvent.change(screen.getByLabelText('Row 1 up to'), { target: { value: '6' } });
    expect(bands()).toEqual([{ upTo: 6, value: -1 }, { upTo: 13, value: 0 }, { upTo: 14, value: 5 }, { value: 1 }]);
    await userEvent.click(screen.getByLabelText('Remove row 2'));
    expect(bands()).toEqual([{ upTo: 6, value: -1 }, { upTo: 14, value: 5 }, { value: 1 }]);
    expect(screen.queryByLabelText('Remove row 3')).toBeNull();
  });

  it('adds, renames and removes a table', async () => {
    const { last } = open();
    await tables();
    await userEvent.click(screen.getByText('+ TABLE'));
    expect(last().lookups).toEqual({ new_table: { label: 'New table', bands: [{ value: 0 }] } });
    const name = screen.getByLabelText('Table name');
    await userEvent.clear(name);
    await userEvent.type(name, 'Armor');
    expect((last().lookups as { new_table: { label: string } }).new_table.label).toBe('Armor');
    await userEvent.click(screen.getByLabelText('Remove the Armor table'));
    expect('lookups' in last()).toBe(false);
  });
});

describe('the "?"', () => {
  it('explains the columns of STATS, FORMULAS and TABLES and the table check, each header still named by its word', async () => {
  const seen = new Set<string | null>();
  const look = () => screen.queryAllByRole('note').forEach((n) => seen.add(n.getAttribute('aria-label')));
  const allSeen = (page: string, count: number) => {
    const keys = Object.keys(HINTS).filter((k) => k.startsWith(`${page}.`)) as (keyof typeof HINTS)[];
    expect(keys).toHaveLength(count);
    for (const k of keys) expect(seen.has(HINTS[k]), k).toBe(true);
  };
    open({ ...HEARTH, lookups: { mod: { bands: [{ upTo: 9, value: -1 }, { value: 1 }] } }, derived: [{ id: 'str_mod', formula: 'mod(@str)' }] });
    for (const name of ['ID', 'LOWEST', 'HIGHEST', 'TIED TO', 'SAMPLE']) expect(screen.getAllByRole('columnheader', { name }).length, name).toBe(2);
    expect(within(screen.getAllByRole('columnheader', { name: 'NAME' })[0]).queryByRole('note')).toBeNull();
    look();
    await userEvent.click(screen.getByRole('tab', { name: 'FORMULAS' }));
    for (const name of ['FORMULA', 'VALUE']) expect(screen.getByRole('columnheader', { name }), name).toBeTruthy();
    look();
    await userEvent.click(screen.getByRole('tab', { name: 'TABLES' }));
    for (const name of ['UP TO', 'GIVES']) expect(screen.getByRole('columnheader', { name }), name).toBeTruthy();
    look();
    // RANKS (7f1b): a list from a preset, its NAME and WORTH; then a stat holding it, HOLDS and AT START.
    await userEvent.click(screen.getByRole('tab', { name: 'RANKS' }));
    await userEvent.click(screen.getByRole('button', { name: '+ PROFICIENCY' }));
    for (const name of ['NAME', 'WORTH']) expect(screen.getByRole('columnheader', { name }), name).toBeTruthy();
    look();
    await userEvent.click(screen.getByRole('tab', { name: 'STATS' }));
    fireEvent.change(within(stat('shoot')).getByLabelText('Shoot holds'), { target: { value: 'proficiency' } });
    expect(screen.getAllByRole('columnheader', { name: 'HOLDS' })).toHaveLength(2);
    look();
    allSeen('rules', 16);
  });
});

describe('a formula\'s alternative (4j4b)', () => {
  const req = createRequire(import.meta.url);
  const { previewDerived } = req('../../../../backend/systemBuilder/derived.js');
  const server = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
    const { definition } = JSON.parse(String(init!.body));
    return { ok: true, status: 200, json: async () => previewDerived({ lookups: definition.lookups, derived: definition.derived }, definition.samples || {}) } as unknown as Response;
  });
  const RULED = { ...HEARTH, samples: { str: 16, dex: 14 },
    house_rules: [{ id: 'gritty', name: 'Gritty wounds' }],
    derived: [{ id: 'max_hp', label: 'Max HP', formula: '10 + @str' }, { id: 'hurt', kind: 'condition', when: '1', then: '1', else: '0' }] } as unknown as Definition;
  const openFormulas = async (start: Definition) => {
    const edits: Definition[] = [];
    const Harness = () => {
      const [def, setDef] = useState(start);
      return <StatsRulesPage definition={def} api={systemsApi('gm', server as typeof fetch)} edit={(next) => { edits.push(next); setDef(next); }} />;
    };
    render(<Harness />);
    await userEvent.click(screen.getByRole('tab', { name: 'FORMULAS' }));
    return { last: () => edits[edits.length - 1] };
  };
  const row = (id: string) => within(screen.getByTestId(`formula-${id}`));

  it('is picked, written, and worked out for the sample with its rule on', async () => {
    const { last } = await openFormulas(RULED);
    expect(row('hurt').queryByRole('combobox', { name: 'WITH A RULE' })).toBeNull();
    const pick = row('max_hp').getByRole('combobox', { name: 'WITH A RULE' });
    expect(within(pick).getAllByRole('option').map((o) => o.textContent)).toEqual(['— none —', 'GRITTY WOUNDS']);
    fireEvent.change(pick, { target: { value: 'gritty' } });
    expect((last().derived as object[])[0]).toEqual({ id: 'max_hp', label: 'Max HP', formula: '10 + @str', alternative: { rule: 'gritty', formula: '10 + @str' } });
    fireEvent.change(row('max_hp').getByRole('textbox', { name: 'USE INSTEAD' }), { target: { value: '@str' } });
    expect((last().derived as { alternative: object }[])[0].alternative).toEqual({ rule: 'gritty', formula: '@str' });
    await waitFor(() => expect(screen.getByTestId('alt-value-max_hp').textContent).toBe('16 with GRITTY WOUNDS on'));
    expect(screen.getByTestId('value-max_hp').textContent).toBe('26');
    for (const k of ['only.alternative', 'only.instead'] as const) expect(row('max_hp').getByRole('note', { name: HINTS[k] }), k).toBeTruthy();
  });

  it('says its own mistake under it, and goes with its rule', async () => {
    const { last } = await openFormulas({ ...RULED, derived: [{ id: 'max_hp', label: 'Max HP', formula: '10 + @str', alternative: { rule: 'gritty', formula: 'mod(' } }] } as unknown as Definition);
    expect(await row('max_hp').findByRole('alert')).toBeTruthy();
    expect(row('max_hp').getByRole('textbox', { name: 'USE INSTEAD' }).getAttribute('aria-invalid')).toBe('true');
    fireEvent.change(row('max_hp').getByRole('combobox', { name: 'WITH A RULE' }), { target: { value: '' } });
    expect((last().derived as object[])[0]).toEqual({ id: 'max_hp', label: 'Max HP', formula: '10 + @str' });
    expect(row('max_hp').queryByRole('textbox', { name: 'USE INSTEAD' })).toBeNull();
  });

  it('isn\'t there in a system with no house rules', async () => {
    await openFormulas({ ...HEARTH, derived: [{ id: 'max_hp', formula: '1' }] } as unknown as Definition);
    expect(screen.queryByRole('combobox', { name: 'WITH A RULE' })).toBeNull();
    expect(screen.queryByTestId('alternative-max_hp')).toBeNull();
  });
});