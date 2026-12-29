import { test, expect } from '@playwright/test';
import { signInAsGm, openBuilder, builderPage, gmToken, runningSystem, asGm, clearMap, openNpc, sheetTab } from './helpers';

// What an NPC tier brings (approved mockup docs/mockups/features-and-dice.html, 2026-12-28). In the builder, by clicks: an item found by name,
// a bite of its own, and what it is weak to, saved as made. At the table: GENERATE_SHEET, and the bite is on ACTIONS and rolls, the armor
// worn and counted in its defense.

const TYPES = [
  { id: 'weapons', label: 'WEAPONS', one: 'WEAPON', columns: [{ id: 'hit', label: 'HIT', kind: 'dice' }, { id: 'damage', label: 'DAMAGE', kind: 'damage' }] },
  { id: 'armor', label: 'ARMOR', one: 'ARMOR', columns: [] },
];
const GAME = (name: string, tier: object) => ({
  format: 1, name, core: { health: { model: 'pool' } },
  stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'might', label: 'Might' }] }],
  derived: [{ id: 'guard', label: 'Guard', formula: '10 + @might' }], damage: { defense: { is: 'guard' } },
  items: { types: TYPES, list: [{ id: 'hide', label: 'Thick Hide', type: 'armor', features: [{ id: 'hide_guard', label: 'Thick Hide', modifiers: [{ target: 'guard', amount: '5' }] }] }] },
  npc: { tiers: [{ id: 'troll', label: 'TROLL', hp: 30, values: { might: 2 }, ...tier }] },
});

test('BRINGS and RESISTANCES on a tier: made by clicks, saved as made', async ({ page, request }, info) => {
  test.setTimeout(180_000);
  const name = `Trollmoor${info.retry ? ` ${info.retry + 1}` : ''}`;
  const gm = await gmToken(request);
  const id = await runningSystem(request, gm, GAME(name, {}));
  await page.setViewportSize({ width: 1280, height: 800 });
  await signInAsGm(page);
  await openBuilder(page);
  const card = page.getByTestId(/^system-/).filter({ hasText: name.toUpperCase() });
  await expect(card).toBeVisible();
  if (!(await card.getByText('OPEN NOW', { exact: true }).first().isVisible())) {
    if (!(await card.getByRole('button', { name: 'OPEN', exact: true }).isVisible())) await card.getByRole('button').first().click();
    await card.getByRole('button', { name: 'OPEN', exact: true }).click();
  }
  await builderPage(page, 'NPCS');
  await page.getByRole('tab', { name: 'TIERS', exact: true }).click();
  const brings = page.getByRole('group', { name: 'Brings' });
  await brings.getByRole('button', { name: '+ FROM ITEMS' }).click();
  await brings.getByLabel('Find an item it brings').fill('hide');
  await brings.getByRole('button', { name: 'THICK HIDE', exact: true }).click();
  await brings.getByRole('button', { name: '+ WRITE ONE' }).click();
  await brings.getByLabel('Thing name').fill('Bite');
  await brings.getByRole('textbox', { name: 'Bite HIT' }).fill('1d20 + @might');
  await brings.getByRole('combobox', { name: 'ATTACKS' }).selectOption('ranged');
  await brings.getByRole('button', { name: 'DONE' }).click();
  await expect(page.getByTestId('brings-2')).toContainText('HIT 1d20 + @might');
  const resists = page.getByRole('group', { name: 'Resists' });
  await resists.getByRole('button', { name: '+ RESISTANCE' }).click();
  await resists.getByLabel('Resistance 1: kind').selectOption('vulnerable');
  await resists.getByLabel('Resistance 1: type').selectOption('fire');
  await expect(page.getByTestId('save-status')).toHaveText(/· SAVED /, { timeout: 15_000 });
  const saved = await asGm(request, gm, 'get', `/api/systems/${id}`);
  expect(saved.problems).toEqual([]);
  expect(saved.draft.npc.tiers[0]).toMatchObject({ brings: [{ item: 'hide' }, { name: 'Bite', type: 'weapons', attacks: 'ranged', values: { hit: '1d20 + @might' } }], resistances: [{ kind: 'vulnerable', type: 'fire' }] });
});

test('GENERATE_SHEET: its bite rolls from ACTIONS, its armor is worn', async ({ page, request }, info) => {
  test.setTimeout(150_000);
  const again = info.retry ? `_${info.retry + 1}` : '';
  const gm = await gmToken(request);
  await clearMap(request, gm);
  await runningSystem(request, gm, GAME(`Trollgate${again}`, { brings: [{ item: 'hide' }, { name: 'Bite', type: 'weapons', values: { hit: '1d20 + 7', damage: '1d6 + 4 PIERCING' } }, { name: 'Rock', type: 'weapons', attacks: 'ranged', values: { hit: '1d20 + 5', damage: '2d6 PIERCING' } }] }));
  const troll = `Bridge Troll${again}`;
  const id = (await asGm(request, gm, 'post', '/api/locations', { name: troll, description: 'An NPC', shape: 'enemy_rhombus', x: 0, y: 0, z: 125, width: 1, height: 1, depth: 1, color: 'var(--danger)', hp_current: 1, hp_max: 1, hp_temp: 0 })).data[0].id as number;
  await page.setViewportSize({ width: 1280, height: 900 });
  await signInAsGm(page);
  await openNpc(page, troll);
  await page.getByRole('button', { name: 'GENERATE_SHEET', exact: true }).click();
  // Its token: the tier's health, and 10 + 2 + 5 for the hide it wears.
  await expect.poll(async () => { const t = (await asGm(request, gm, 'get', '/api/locations') as { id: number; hp_max: number; melee_ac: number }[]).find((l) => l.id === id)!; return [t.hp_max, t.melee_ac]; }).toEqual([30, 17]);
  // The notice that it was made covers the page until it is pressed.
  const made = page.getByRole('heading', { name: /NPC_SHEET_CREATED/ });
  await made.click();
  await expect(made).toBeHidden();
  const sheet = page.locator('.win95-window').filter({ hasText: 'NPC_SHEET.EXE' });
  if (!(await sheet.isVisible())) await page.getByRole('button', { name: 'OPEN_SHEET', exact: true }).click();
  await sheetTab(page, 'ACTIONS');
  // Its bite is its type's way, its rock its own (2026-12-29).
  await expect(page.getByTestId('actions-tab').getByRole('note', { name: 'Bite is melee' })).toBeVisible();
  await expect(page.getByTestId('actions-tab').getByRole('note', { name: 'Rock is ranged' })).toBeVisible();
  await page.getByTestId('actions-tab').getByRole('button', { name: /^Roll Bite HIT/ }).click();
  await expect(page.getByText('DICE_TRAY.EXE', { exact: true })).toBeVisible({ timeout: 15_000 });
  await page.getByTitle('TOGGLE_HISTORY').click();
  await expect(page.getByTestId('dice-history').locator('> div').filter({ hasText: /rolled Bite HIT .*\+ 7/ })).toHaveCount(1, { timeout: 15_000 });
});
