import { test, expect } from '@playwright/test';
import { signInAsGm, openBuilder, builderPage, gmToken, asGm } from './helpers';

// A spell's materials in the builder (9d6d2a; approved mockup docs/mockups/material-components.html, 2026-12-12): the SPELL
// preset makes MATERIALS, a column of ITEMS NEEDED; on Ember Fan the GM finds Sulfur Pinch by typing and takes it with Enter,
// clicks Chalk in the list, makes it two, and turns USED on for the sulfur; the draft saves them as the server reads them, with
// no problems, kept after a reload. (9d6d2b) Phoenix Ash, no item yet, is made from the box with + MAKE IT, opened under the
// spell and given its price there; ✎ opens Chalk there too. What they do at the table is the sheet's (9d6d3).

test('a spell\'s MATERIALS picked on ITEMS: found, made, counted, USED, saved and kept (9d6d2a, 9d6d2b)', async ({ page, request }, info) => {
  const name = `Material Spire ${info.retry + 1}`;
  const token = await gmToken(request);
  const { id } = await asGm(request, token, 'post', '/api/systems', { definition: { format: 1, name,
    items: { list: [{ id: 'fan', label: 'Ember Fan' }, { id: 'sulfur', label: 'Sulfur Pinch' }, { id: 'chalk', label: 'Chalk' }] },
  } });
  const openIt = async () => {
    await signInAsGm(page);
    await openBuilder(page);
    const card = page.getByTestId(/^system-/).filter({ hasText: name.toUpperCase() });
    if (!(await card.getByRole('button', { name: 'OPEN', exact: true }).isVisible())) await card.getByRole('button').first().click();
    await card.getByRole('button', { name: 'OPEN', exact: true }).click();
    await builderPage(page, 'ITEMS');
  };
  const openFan = async () => {
    await page.getByRole('tablist', { name: 'Items' }).getByRole('tab', { name: 'ITEMS', exact: true }).click();
    if (!(await fan.isVisible())) await page.getByRole('region', { name: 'Items', exact: true }).getByRole('button', { name: /^EMBER FAN/i }).click();
  };
  const fan = page.getByRole('region', { name: 'Ember Fan item' });
  await openIt();

  // The SPELL preset, with MATERIALS.
  const types = page.getByRole('region', { name: 'Item types' });
  await types.getByRole('group', { name: 'Add an item type' }).getByRole('button', { name: 'SPELL', exact: true }).click();
  await expect(page.getByRole('region', { name: 'SPELLS type' }).getByTestId('column-spells-materials')).toBeVisible();

  // Ember Fan made a spell, its materials picked.
  await openFan();
  await fan.getByRole('combobox', { name: 'TYPE', exact: true }).selectOption('spells');
  const box = fan.getByRole('textbox', { name: 'Ember Fan: add an item it needs' });
  await box.fill('sulf');
  await box.press('Enter');
  const needs = fan.getByRole('group', { name: 'Ember Fan needs' });
  await expect(needs.getByRole('spinbutton', { name: 'How many Sulfur Pinch' })).toHaveValue('1');
  await box.click();
  await fan.getByRole('group', { name: 'Items Ember Fan could need' }).getByRole('button', { name: 'Chalk' }).click();
  await needs.getByRole('spinbutton', { name: 'How many Chalk' }).fill('2');
  await needs.getByRole('button', { name: 'Sulfur Pinch: used by each use' }).click();
  await expect(needs.getByRole('button', { name: 'Sulfur Pinch: used by each use' })).toHaveAttribute('aria-pressed', 'true');

  // + MAKE IT (9d6d2b): made, needed, opened here, its price given here; DONE folds it.
  await box.fill('Phoenix Ash');
  await fan.getByRole('button', { name: 'Make Phoenix Ash and need it' }).click();
  const here = fan.getByRole('region', { name: 'Phoenix Ash, opened here' });
  await expect(here.getByText('NEW ITEM · MADE AND NEEDED BY EMBER FAN')).toBeVisible();
  await here.getByRole('region', { name: 'Phoenix Ash item' }).getByLabel('PRICE', { exact: true }).fill('25');
  await here.getByRole('button', { name: 'DONE' }).click();
  await expect(here).toBeHidden();
  await expect(needs.getByRole('spinbutton', { name: 'How many Phoenix Ash' })).toHaveValue('1');
  // ✎ opens one it needs here, and DONE folds it.
  await needs.getByRole('button', { name: 'Open Chalk here' }).click();
  await expect(fan.getByRole('region', { name: 'Chalk, opened here' }).getByText('CHALK · A CHANGE HERE IS A CHANGE WHEREVER IT IS USED')).toBeVisible();
  await fan.getByRole('region', { name: 'Chalk, opened here' }).getByRole('button', { name: 'DONE' }).click();

  await expect(page.getByTestId('save-status')).toHaveText(/· SAVED /, { timeout: 15_000 });
  const saved = await asGm(request, token, 'get', `/api/systems/${id}`);
  expect(saved.problems).toEqual([]);
  const ash = saved.draft.items.list.find((i: { label: string }) => i.label === 'Phoenix Ash');
  // Of the first type that isn't spells, GEAR, whose own PRICE column holds what was typed.
  expect(ash).toMatchObject({ type: 'gear', in_shops: true, values: { price: 25 } });
  expect(saved.draft.items.list.find((i: { id: string }) => i.id === 'fan')).toMatchObject({ type: 'spells',
    values: { materials: [{ item: 'sulfur', count: 1, used: true }, { item: 'chalk', count: 2 }, { item: ash.id, count: 1 }] } });

  // Kept after a reload.
  await page.reload();
  await openIt();
  await openFan();
  await expect(needs.getByRole('spinbutton', { name: 'How many Chalk' })).toHaveValue('2');
  await expect(needs.getByRole('button', { name: 'Sulfur Pinch: used by each use' })).toHaveAttribute('aria-pressed', 'true');
  await expect(needs.getByRole('button', { name: 'Chalk: used by each use' })).toHaveAttribute('aria-pressed', 'false');
});
