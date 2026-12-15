import { test, expect } from '@playwright/test';
import { signInAsGm, openBuilder, builderPage, gmToken, asGm } from './helpers';

// A spell's details in the builder (9d6b; approved mockup docs/mockups/spell-details.html, 2026-12-11): the SPELL preset makes
// HIT, SAVE, AT HIGHER LEVELS, RITUAL and CONCENTRATION; on a spell the GM switches CONCENTRATION on, writes its AT HIGHER
// LEVELS dice and its SAVE's words; the draft saves them as the server reads them, with no problems, kept after a reload.
// What they do when cast is the sheet's (9d6c).

test('a spell\'s HIT, SAVE, AT HIGHER LEVELS and marks, set on ITEMS, saved and kept (9d6b)', async ({ page, request }, info) => {
  const name = `Detail Spire ${info.retry + 1}`;
  const token = await gmToken(request);
  const { id } = await asGm(request, token, 'post', '/api/systems', { definition: { format: 1, name,
    items: { list: [{ id: 'lance', label: 'Thunder Lance' }] },
  } });
  const openIt = async () => {
    await signInAsGm(page);
    await openBuilder(page);
    const card = page.getByTestId(/^system-/).filter({ hasText: name.toUpperCase() });
    if (!(await card.getByRole('button', { name: 'OPEN', exact: true }).isVisible())) await card.getByRole('button').first().click();
    await card.getByRole('button', { name: 'OPEN', exact: true }).click();
    await builderPage(page, 'ITEMS');
  };
  await openIt();

  // The SPELL preset, with its five new columns.
  const types = page.getByRole('region', { name: 'Item types' });
  await types.getByRole('group', { name: 'Add an item type' }).getByRole('button', { name: 'SPELL', exact: true }).click();
  const spells = page.getByRole('region', { name: 'SPELLS type' });
  for (const column of ['hit', 'save', 'higher', 'ritual', 'concentration']) await expect(spells.getByTestId(`column-spells-${column}`)).toBeVisible();

  // Thunder Lance made a spell, its details set.
  await page.getByRole('tablist', { name: 'Items' }).getByRole('tab', { name: 'ITEMS', exact: true }).click();
  const lance = page.getByRole('region', { name: 'Thunder Lance item' });
  if (!(await lance.isVisible())) await page.getByRole('region', { name: 'Items', exact: true }).getByRole('button', { name: /^THUNDER LANCE/i }).click();
  await lance.getByRole('combobox', { name: 'TYPE', exact: true }).selectOption('spells');
  await lance.getByRole('switch', { name: 'Thunder Lance CONCENTRATION' }).click();
  await expect(lance.getByRole('switch', { name: 'Thunder Lance CONCENTRATION' })).toHaveAttribute('aria-checked', 'true');
  await lance.getByRole('textbox', { name: 'Thunder Lance AT HIGHER LEVELS' }).fill('1d8');
  // A HIT of its own (9d6e2b: ROLLS TO HIT, then OWN HIT opens its box).
  await lance.getByRole('switch', { name: 'Thunder Lance ROLLS TO HIT' }).click();
  await lance.getByRole('switch', { name: 'Thunder Lance OWN HIT' }).click();
  await lance.getByRole('textbox', { name: 'Thunder Lance HIT' }).fill('1d20 + 5');
  await lance.getByLabel('SAVE', { exact: true }).fill('DEX · DC 8 + PROF + WIS · HALF');

  await expect(page.getByTestId('save-status')).toHaveText(/· SAVED /, { timeout: 15_000 });
  const saved = await asGm(request, token, 'get', `/api/systems/${id}`);
  expect(saved.problems).toEqual([]);
  expect(saved.draft.items.list[0]).toMatchObject({ type: 'spells', values: { concentration: true, higher: '1d8', hit: '1d20 + 5', save: 'DEX · DC 8 + PROF + WIS · HALF' } });
  expect(saved.draft.items.list[0].values).not.toHaveProperty('ritual');

  // Kept after a reload.
  await page.reload();
  await openIt();
  await page.getByRole('tablist', { name: 'Items' }).getByRole('tab', { name: 'ITEMS', exact: true }).click();
  if (!(await lance.isVisible())) await page.getByRole('region', { name: 'Items', exact: true }).getByRole('button', { name: /^THUNDER LANCE/i }).click();
  await expect(lance.getByRole('switch', { name: 'Thunder Lance CONCENTRATION' })).toHaveAttribute('aria-checked', 'true');
  await expect(lance.getByRole('switch', { name: 'Thunder Lance RITUAL' })).toHaveAttribute('aria-checked', 'false');
  await expect(lance.getByRole('textbox', { name: 'Thunder Lance AT HIGHER LEVELS' })).toHaveValue('1d8');
});
