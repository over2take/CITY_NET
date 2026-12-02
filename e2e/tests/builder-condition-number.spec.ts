import { test, expect } from '@playwright/test';
import { signInAsGm, openBuilder, builderPage, gmToken, asGm } from './helpers';

// A condition's NUMBER on the builder's CONDITIONS page (8d2a; approved mockup docs/mockups/condition-number.html, 2026-11-27):
// EXHAUSTED switched to A NUMBER by clicks, THE MOST 6, UNCONSCIOUS put on at the most, lowered by 1 at a long rest, the
// words at 1, and ALL ROLLS -2 × @value. FRIGHTENED ending WHEN ITS NUMBER REACHES 0, keeping the higher, lowered at the end of
// its turn. CLUMSY, one of the system's own, from the PF2E preset (8d2b): this system has no Dexterity, which it says. Saved as
// made, the server with nothing to fix, there after a reload. At the table it is 8d3's.

test('CONDITIONS: EXHAUSTED and FRIGHTENED with a number, CLUMSY from a preset; saved and kept (8d2a, 8d2b)', async ({ page, request }, info) => {
  const name = `Weariness ${info.retry + 1}`;
  const token = await gmToken(request);
  const { id } = await asGm(request, token, 'post', '/api/systems', { definition: { format: 1, name, core: { health: { model: 'pool' } },
    stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'might', label: 'Might' }] }] } });
  const openIt = async () => {
    await signInAsGm(page);
    await openBuilder(page);
    const card = page.getByTestId(/^system-/).filter({ hasText: name.toUpperCase() });
    if (!(await card.getByRole('button', { name: 'OPEN', exact: true }).isVisible())) await card.getByRole('button').first().click();
    await card.getByRole('button', { name: 'OPEN', exact: true }).click();
    await builderPage(page, 'CONDITIONS');
  };
  await openIt();
  const list = page.getByRole('list', { name: 'Conditions' });

  // EXHAUSTED: A NUMBER switched on, UNCONSCIOUS at the most, a long rest lowers it, words at 1, ALL ROLLS -2 × @value.
  await list.getByRole('button', { name: 'EXHAUSTED' }).click();
  const tired = page.getByRole('region', { name: 'Exhausted condition' });
  await tired.getByRole('switch', { name: 'A number' }).click();
  await tired.getByRole('button', { name: 'ANOTHER CONDITION' }).click();
  await tired.getByRole('combobox', { name: 'At the most, put on' }).selectOption('unconscious');
  await tired.getByRole('switch', { name: 'Lowered by a rest' }).click();
  await tired.getByRole('group', { name: 'Lowered at' }).getByRole('checkbox', { name: 'LONG REST' }).click();
  await tired.getByRole('button', { name: '+ WORDS AT 1' }).click();
  await tired.getByRole('textbox', { name: 'At 1, words' }).fill('Disadvantage on checks');
  await tired.getByRole('button', { name: '+ MODIFIER' }).click();
  await tired.getByRole('textbox', { name: 'Modifier 1 amount' }).fill('-2 * @value');
  // The box reads @value as its number, 2 for the sample: no name it hasn't got.
  await expect(tired.getByRole('group', { name: 'Modifier 1' }).getByTestId('formula-words')).toHaveText('worked out from its number · sample its number 2: −4');

  // FRIGHTENED: ENDS WHEN ITS NUMBER REACHES 0, keeps the higher, lowered at the end of its turn.
  await list.getByRole('button', { name: 'FRIGHTENED' }).click();
  const scared = page.getByRole('region', { name: 'Frightened condition' });
  await scared.getByRole('combobox', { name: 'ENDS' }).selectOption('number');
  await scared.getByRole('textbox', { name: 'The most' }).fill('4');
  await scared.getByRole('button', { name: 'KEEPS THE HIGHER' }).click();
  await scared.getByRole('switch', { name: 'Lowered at the end of their turn' }).click();

  // CLUMSY (PF2E), a preset into one of the system's own: no Dexterity here, so its modifier isn't placed, and it says so.
  await page.getByTestId('conditions-page').getByRole('button', { name: '+ CONDITION' }).click();
  const fresh = page.getByRole('region', { name: 'New condition condition' });
  await fresh.getByRole('switch', { name: 'A number' }).click();
  await fresh.getByRole('group', { name: 'Presets' }).getByRole('button', { name: 'CLUMSY (PF2E)' }).click();
  const clumsy = page.getByRole('region', { name: 'Clumsy condition' });
  await expect(clumsy.getByRole('status', { name: 'Preset put in' })).toHaveText('CLUMSY (PF2E) put in; not placed: DEXTERITY −@value: no Dexterity in this system');
  await expect(clumsy.getByRole('button', { name: 'KEEPS THE HIGHER' })).toHaveAttribute('aria-pressed', 'true');

  await expect(page.getByTestId('save-status')).toHaveText(/· SAVED /, { timeout: 15_000 });
  const saved = await asGm(request, token, 'get', `/api/systems/${id}`);
  expect(saved.problems).toEqual([]);
  expect(saved.draft.conditions).toEqual({
    exhausted: { ends: 'number', number: { most: 6, at_most: { condition: 'unconscious' }, rest: { at: ['long_rest'], by: 1 }, steps: ['Disadvantage on checks'] },
      modifiers: [{ target: 'all_rolls', amount: '-2 * @value' }] },
    frightened: { ends: 'number', number: { most: 4, again: 'higher', turn: { by: 1 } } },
    new_condition: { name: 'Clumsy', short: 'CLU', ends: 'number', number: { most: 4, again: 'higher' } },
  });

  // Kept: a reload finds each as made.
  await page.reload();
  await openIt();
  await list.getByRole('button', { name: 'EXHAUSTED' }).click();
  const again = page.getByRole('region', { name: 'Exhausted condition' });
  await expect(again.getByRole('switch', { name: 'A number' })).toHaveAttribute('aria-checked', 'true');
  await expect(again.getByRole('combobox', { name: 'At the most, put on' })).toHaveValue('unconscious');
  await expect(again.getByRole('textbox', { name: 'At 1, words' })).toHaveValue('Disadvantage on checks');
  await expect(again.getByRole('textbox', { name: 'Modifier 1 amount' })).toHaveValue('-2 * @value');
  await list.getByRole('button', { name: 'FRIGHTENED' }).click();
  const scaredAgain = page.getByRole('region', { name: 'Frightened condition' });
  await expect(scaredAgain.getByRole('combobox', { name: 'ENDS' })).toHaveValue('number');
  await expect(scaredAgain.getByRole('button', { name: 'KEEPS THE HIGHER' })).toHaveAttribute('aria-pressed', 'true');
});
