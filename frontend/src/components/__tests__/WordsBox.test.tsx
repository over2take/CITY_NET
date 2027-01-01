import React, { useState } from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { WordsBox } from '../WordsBox';
import { ItemsPage } from '../ItemsPage';
import { FeaturesEditor } from '../FeaturesEditor';
import { LevelsPage } from '../LevelsPage';
import { RuleLibraryPage } from '../RuleLibraryPage';
import type { Definition, systemsApi } from '../../sheets/systemsApi';
import type { FormulaRead } from '../../sheets/formulaBox';
import { choiceLists } from '../../sheets/choices';

/** The builder's WORDS box (2026-12-22): the sample's words under it, a slip with its fix, and formulas put in with their braces. */
const DEF = {
  format: 1, name: 'Hearth', core: { advancement: ['milestone'] },
  stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'str', label: 'Strength' }] }],
  levels: { improvements: [{ id: 'asi', label: 'Rise', text: 'Up {@level}.', increase: { points: 2, most: 2, stats: 'abilities' } }] },
  choices: [{ id: 'classes', one: 'Class', many: 'Classes', levelled: true, options: [{ id: 'mage', label: 'Mage', features: [{ id: 'ward', label: 'Ward', text: 'Holds {@level}.' }] }] }],
  moves: { list: [{ id: 'dash', label: 'DASH', text: 'Move {@level}.' }] },
  items: { list: [{ id: 'ring', label: 'Ring', description: 'Glows {@level} m.' }] },
} as unknown as Definition;
const answer = (text: string): FormulaRead => (text.includes('@lvl') ? { ok: false, problem: "@lvl isn't one of this system's names", name: 'lvl', suggest: 'level' }
  : { ok: true, value: 3, reads: [{ id: 'level', label: 'Level', value: 3 }] });
const server = () => ({ previewFormulas: vi.fn(async (_d: Definition, f: { text: string }[]) => ({ ok: true, value: { results: f.map((x) => answer(x.text)), sampleLevel: 3 } })) }) as unknown as ReturnType<typeof systemsApi> & { previewFormulas: ReturnType<typeof vi.fn> };

function Harness({ start = '', api, most = 1000 }: { start?: string; api?: ReturnType<typeof systemsApi>; most?: number }) {
  const [text, setText] = useState(start);
  return <WordsBox definition={DEF} api={api} value={text} onChange={setText} label="Ray words" maxLength={most} inputStyle={{}} />;
}
const box = () => screen.getByRole('textbox', { name: 'Ray words' }) as HTMLTextAreaElement;

describe('a words box', () => {
  it('says what the sample reads, and nothing for plain words', async () => {
    const api = server();
    const { unmount } = render(<Harness start="You fire {@level} beams." api={api} />);
    await waitFor(() => expect(screen.getByTestId('words-read').textContent).toBe('sample Level 3 reads: You fire 3 beams.'));
    expect(api.previewFormulas).toHaveBeenCalledWith(DEF, [{ text: '@level', kind: 'formula' }]);
    expect(box().getAttribute('aria-invalid')).toBeNull();
    unmount();
    render(<Harness start="Plain words." api={api} />);
    expect(screen.queryByTestId('words-read')).toBeNull();
  });

  it('says a slip shows as typed, and USE @name puts it right', async () => {
    render(<Harness start="You fire {@lvl} beams." api={server()} />);
    await waitFor(() => expect(screen.getByTestId('words-read').textContent).toContain("{@lvl} shows as typed: @lvl isn't one of this system's names"));
    expect(box().getAttribute('aria-invalid')).toBe('true');
    await userEvent.click(screen.getByRole('button', { name: 'USE @level' }));
    expect(box().value).toBe('You fire {@level} beams.');
    await waitFor(() => expect(screen.getByTestId('words-read').textContent).toBe('sample Level 3 reads: You fire 3 beams.'));
  });

  it('puts a ready-made formula in at the cursor with its braces, then a name inside them; typing goes on from there', async () => {
    render(<Harness start="Fire  now" />);
    expect(screen.queryByRole('group', { name: 'Help writing Ray words' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Help writing Ray words' }));
    const help = screen.getByRole('group', { name: 'Help writing Ray words' });
    await userEvent.click(box());
    box().setSelectionRange(5, 5);
    await userEvent.click(within(help).getByRole('button', { name: 'HALF LEVEL' }));
    expect(box().value).toBe('Fire {floor(@level / 2)} now');
    await userEvent.keyboard('!');
    expect(box().value).toBe('Fire {floor(@level / 2)}! now');
    box().setSelectionRange(6, 6);
    await userEvent.click(within(help).getByRole('button', { name: /^@str / }));
    expect(box().value).toBe('Fire {@strfloor(@level / 2)}! now');
  });

  it('never puts in more than the box holds', async () => {
    render(<Harness start="12345678" most={10} />);
    await userEvent.click(screen.getByRole('button', { name: 'Help writing Ray words' }));
    await userEvent.click(screen.getByRole('button', { name: 'PER LEVEL' }));
    expect(box().value).toBe('12345678');
  });
});

describe('where words are written', () => {
  const edit = vi.fn();
  const said = async (words: string) => { await waitFor(() => expect(screen.getAllByTestId('words-read').map((e) => e.textContent)).toContain(`sample Level 3 reads: ${words}`)); };
  it('an item\'s', async () => {
    render(<ItemsPage definition={DEF} edit={edit} api={server()} />);
    if (!screen.queryByRole('button', { name: 'Help writing Ring words' })) {
      const tab = screen.queryByRole('tab', { name: 'ITEMS' }); if (tab) await userEvent.click(tab);
      await userEvent.click(within(screen.getByRole('region', { name: 'Items' })).getByRole('button', { name: /^Ring/i }));
    }
    await said('Glows 3 m.');
  });
  it('a feature\'s', async () => {
    const list = choiceLists(DEF)[0];
    render(<FeaturesEditor definition={DEF} edit={edit} list={list} option={list.options[0]} api={server()} />);
    await userEvent.click(screen.getByRole('button', { name: /WARD/ }));
    await said('Holds 3.');
  });
  it('on LEVELS, an improvement\'s', async () => {
    render(<LevelsPage definition={DEF} edit={edit} api={server()} />);
    if (!screen.queryByRole('group', { name: 'Improvement Rise' })) await userEvent.click(screen.getByRole('button', { name: /Rise/i }));
    await said('Up 3.');
  });
  it('a move\'s, its box still named by the move', async () => {
    render(<RuleLibraryPage definition={DEF} edit={edit} api={server()} />);
    expect(screen.getByRole('textbox', { name: 'DASH words' })).toBeTruthy();
    await said('Move 3.');
  });
});
