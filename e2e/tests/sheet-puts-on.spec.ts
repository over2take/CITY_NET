import { test, expect } from '@playwright/test';
import { signInAsPlayer, signInAsGm, gmToken, runningSystem, approvedPlayer, asGm, sheetTab, openBuilder, builderPage } from './helpers';

// A feature that PUTS ON a condition, and temporary health (approved mockup docs/mockups/features-and-dice.html, 2026-12-28, part 3). In the
// builder, by clicks: FURY puts RAGING on. At the table: one USE spends it and the condition is on their token; BLESS is sent from the dice
// tray to who they pick; VIGOR's temporary health is theirs at once.

const GAME = (name: string, fury: object) => ({
  format: 1, name, core: { health: { model: 'pool' } }, stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'might', label: 'Might' }] }],
  conditions: { raging: { name: 'Raging', ends: 'removed' }, blessed: { name: 'Blessed', ends: 'removed' } },
  choices: [{ id: 'classes', one: 'Class', many: 'Classes', levelled: true, options: [{ id: 'reaver', label: 'Reaver', features: [
    { id: 'fury', label: 'Fury', uses: { count: '2', refill: 'long_rest' }, ...fury },
    { id: 'bless', label: 'Bless', puts_on: { condition: 'blessed', who: 'picked' } },
    { id: 'vigor', label: 'Vigor', healing: { dice: '8', how: 'self', temp: true } },
  ] }] }],
});

test('PUTS ON: a condition picked in the builder, and temporary health, saved as made', async ({ page, request }, info) => {
  test.setTimeout(60_000);
  const name = `Furywold${info.retry ? ` ${info.retry + 1}` : ''}`;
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
  await builderPage(page, 'CHOICES');
  await page.getByRole('button', { name: /REAVER/ }).first().click();
  await page.getByRole('button', { name: /▸ FURY/ }).click();
  await page.getByRole('combobox', { name: 'Puts on' }).selectOption({ label: 'RAGING' });
  await expect(page.getByRole('combobox', { name: 'On whom' })).toHaveValue('self');
  await page.getByRole('switch', { name: 'HEALS', exact: true }).click();
  await page.getByRole('group', { name: 'Who it heals' }).getByRole('button', { name: 'THEMSELVES' }).click();
  await page.getByRole('group', { name: 'What it gives' }).getByRole('button', { name: 'TEMPORARY HEALTH' }).click();
  await expect(page.getByTestId('save-status')).toHaveText(/· SAVED /, { timeout: 15_000 });
  const saved = await asGm(request, gm, 'get', `/api/systems/${id}`);
  expect(saved.problems).toEqual([]);
  expect(saved.draft.choices[0].options[0].features.find((f: { id: string }) => f.id === 'fury')).toMatchObject({ puts_on: { condition: 'raging' }, healing: { dice: '1d8', how: 'self', temp: true } });
});

test('PUTS ON at the table: on themselves with one USE, on who they pick from the tray, temporary health at once', async ({ page, request }, info) => {
  test.setTimeout(60_000);
  const again = info.retry ? `_${info.retry + 1}` : '';
  const gm = await gmToken(request);
  await runningSystem(request, gm, GAME(`Furyhold${again}`, { puts_on: { condition: 'raging' } }));
  const player = { username: `e2e_reaver${again}`, password: 'e2e-player-password' };
  await approvedPlayer(request, gm, player);
  const token = async (row: object) => (await asGm(request, gm, 'post', '/api/locations',
    { description: 'A token', x: 0, y: 0, z: 0, width: 1, height: 1, depth: 1, hp_current: 10, hp_max: 20, hp_temp: 0, ...row })).data[0].id as number;
  const friend = `Bran Fury${again}`;
  const bran = await token({ name: friend, shape: 'friendly_rhombus' });
  await page.setViewportSize({ width: 1280, height: 900 });
  await signInAsPlayer(page, player);
  await page.getByRole('button', { name: 'CHARACTER_CONTROLS', exact: true }).click();
  await page.getByRole('button', { name: 'CHARACTER_SHEET', exact: true }).click();
  await sheetTab(page, 'CHARACTER');
  await page.getByRole('group', { name: 'Pick a Class' }).getByRole('button', { name: 'REAVER' }).click();
  const all = async () => await asGm(request, gm, 'get', '/api/locations') as { id: number; owner: string | null; shape: string; conditions: unknown; hp_temp: number }[];
  const mine = async () => (await all()).find((l) => l.owner === player.username && l.shape === 'rhombus');
  const has = (l?: { conditions: unknown }) => JSON.stringify(l?.conditions ?? null);
  if (!(await mine())) await token({ name: player.username, shape: 'rhombus', owner: player.username });
  await expect.poll(async () => !!(await mine()), { timeout: 15_000 }).toBe(true);
  await sheetTab(page, 'ACTIONS');
  const uses = page.getByRole('region', { name: 'USES band' });
  await expect(uses.getByText('PUTS ON RAGING')).toBeVisible({ timeout: 15_000 });
  await uses.getByRole('button', { name: 'Use Fury' }).click();
  await expect.poll(async () => has(await mine()), { timeout: 15_000 }).toContain('raging');
  await uses.getByRole('button', { name: 'Use Bless' }).click();
  // Last, as it is rolled: that brings the dice tray up in front of the sheet.
  await uses.getByRole('button', { name: 'Heal with Vigor' }).click();
  await expect.poll(async () => (await mine())?.hp_temp, { timeout: 15_000 }).toBe(8);
  const toggle = page.getByTitle('TOGGLE_HISTORY');
  await expect(toggle).toBeVisible({ timeout: 15_000 });
  const log = page.getByTestId('dice-history');
  if (!(await log.isVisible())) await toggle.click();
  await expect(log.getByText(/used FURY · 1 LEFT · RAGING ON/)).toHaveCount(1, { timeout: 15_000 });
  await log.getByRole('button', { name: 'Put Blessed on, from Bless' }).click();
  const box = log.getByRole('group', { name: 'PUT BLESSED ON' });
  await box.getByRole('checkbox', { name: friend.toUpperCase(), exact: true }).check();
  await box.getByRole('button', { name: 'PUT ON', exact: true }).click();
  await expect.poll(async () => has((await all()).find((l) => l.id === bran)), { timeout: 15_000 }).toContain('blessed');
  await expect(log.getByTestId('healed')).toContainText([`BLESSED ON → ${friend.toUpperCase()}`]);
});
