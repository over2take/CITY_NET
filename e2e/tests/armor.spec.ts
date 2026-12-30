import { test, expect } from '@playwright/test';
import { signInAsPlayer, signInAsGm, openBuilder, builderPage, gmToken, runningSystem, approvedPlayer, asGm, clearMap, closeTray, openNpc, sheetTab } from './helpers';

// Armor that takes damage off (approved mockup docs/mockups/armor.html, all A, 2026-12-29). In the builder, by clicks: WHAT ARMOR TAKES OFF
// with its examples, and a blade that halves armor, saved as made. At the table: the GM sends an Ogre's 18 damage to a player whose panel
// soaks 15 and whose vest stops the rest, then again, now through the vest, which wears down; the player's own sheet shows what is left.

const count = (id: string, label: string) => ({ id, label, kind: 'count', button: 'USE' });
const GAME = (name: string, more: object = {}) => ({
  format: 1, name, core: { health: { model: 'pool' } },
  stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'might', label: 'Might' }] }],
  items: {
    types: [
      { id: 'weapons', label: 'WEAPONS', one: 'Weapon', columns: [{ id: 'damage', label: 'DAMAGE', kind: 'damage' }] },
      { id: 'armor', label: 'ARMOR', one: 'Armor', columns: [count('plate', 'PLATE')] },
      { id: 'shields', label: 'SHIELDS', one: 'Shield', columns: [count('left', 'SHIELD')] },
    ],
    list: [
      { id: 'maul', label: 'Maul', type: 'weapons', needs: 'carried', values: { damage: '18' } },
      { id: 'vest', label: 'Vest', type: 'armor', needs: 'carried', values: { plate: 11 } },
      { id: 'panel', label: 'Panel', type: 'shields', needs: 'carried', values: { left: 15 } },
    ],
  },
  ...more,
});
const lines = (...names: string[]) => JSON.stringify(names.map((name) => ({ name, qty: 1, enc: '', bundled: false, carry: 'readied', location: '' })));

test('WHAT ARMOR TAKES OFF on DAMAGE TYPES and ARMOR COUNTS on an item: made by clicks, saved as made', async ({ page, request }, info) => {
  test.setTimeout(180_000);
  const name = `Platefall${info.retry ? ` ${info.retry + 1}` : ''}`;
  const gm = await gmToken(request);
  const id = await runningSystem(request, gm, GAME(name));
  await page.setViewportSize({ width: 1280, height: 800 });
  await signInAsGm(page);
  await openBuilder(page);
  const card = page.getByTestId(/^system-/).filter({ hasText: name.toUpperCase() });
  await expect(card).toBeVisible();
  if (!(await card.getByText('OPEN NOW', { exact: true }).first().isVisible())) {
    if (!(await card.getByRole('button', { name: 'OPEN', exact: true }).isVisible())) await card.getByRole('button').first().click();
    await card.getByRole('button', { name: 'OPEN', exact: true }).click();
  }
  await builderPage(page, 'DAMAGE TYPES');
  const panel = page.getByRole('region', { name: 'What armor takes off' });
  const words = panel.getByRole('status', { name: 'What armor takes off in words' });
  await expect(words).toHaveText('Armor stops none of a hit\'s damage. It can still make somebody harder to hit.');
  await panel.getByRole('button', { name: 'SOME OF IT' }).click();
  await panel.getByRole('combobox', { name: 'HOW MUCH' }).selectOption({ label: 'ARMOR · PLATE (WHAT IS LEFT)' });
  await panel.getByRole('button', { name: 'WHEN ANY GETS THROUGH' }).click();
  await expect(panel.getByRole('note', { name: 'How much, an example' })).toContainText('ARMOR STOPS 11 · TAKES 7 OF 18 · PLATE WEARS DOWN 11 → 10');
  await panel.getByRole('button', { name: 'UNTIL IT RUNS OUT' }).click();
  await panel.getByRole('combobox', { name: 'HOW MUCH' }).last().selectOption({ label: 'SHIELDS · SHIELD (WHAT IS LEFT)' });
  await expect(words).toHaveText('SHIELD takes the whole hit until it runs out. Whatever is left is then lowered by PLATE, everything worn added up. Resistances count on what gets through. PLATE goes down by 1 each time any gets through.');
  await builderPage(page, 'ITEMS');
  await page.getByRole('tab', { name: 'ITEMS' }).click();
  await page.getByRole('region', { name: 'Items' }).getByRole('button', { name: /^Maul/i }).click();
  await page.getByRole('combobox', { name: 'ARMOR COUNTS' }).selectOption({ label: 'HALF, ROUNDED UP' });
  await expect(page.getByTestId('save-status')).toHaveText(/· SAVED /, { timeout: 15_000 });
  const saved = await asGm(request, gm, 'get', `/api/systems/${id}`);
  expect(saved.problems).toEqual([]);
  expect(saved.draft.damage).toEqual({ armor: { is: 'armor.plate', wears: 'through', soak: 'shields.left' } });
  expect(saved.draft.items.list[0].armor_counts).toBe('half');
});

test('at the table: a panel soaks a hit, a vest stops some of the next and wears down, and the player\'s sheet shows it', async ({ browser, page, request }, info) => {
  test.setTimeout(180_000);
  const again = info.retry ? `_${info.retry + 1}` : '';
  const gm = await gmToken(request);
  await clearMap(request, gm);
  await runningSystem(request, gm, GAME(`Shieldmere${again}`, { damage: { apply: 'auto', armor: { is: 'armor.plate', wears: 'through', soak: 'shields.left' } } }));
  for (const key of ['apply_damage', 'work_out_resistances']) await asGm(request, gm, 'post', '/api/settings', { key, value: '' });
  const player = { username: `e2e_plated${again}`, password: 'e2e-player-password' };
  await approvedPlayer(request, gm, player);
  await asGm(request, gm, 'post', '/api/locations', {
    name: player.username, description: '', shape: 'rhombus', owner: player.username, x: 0, y: 0, z: 0, width: 1, height: 1, depth: 1, hp_current: 20, hp_max: 20, hp_temp: 0, battle_map_id: -1, floor_index: -1,
  });
  const ogre = `Ogre Plate${again}`;
  const npc = (await asGm(request, gm, 'post', '/api/locations', { name: ogre, description: 'An NPC', shape: 'friendly_rhombus', x: 20, y: 0, z: 0, width: 1, height: 1, depth: 1, hp_current: 20, hp_max: 20, hp_temp: 0 })).data[0].id;
  const sheet = await asGm(request, gm, 'post', '/api/sheets/npcs', { npc_label: ogre, data: { name: ogre, inventory: lines('Maul', 'Vest') } });
  await asGm(request, gm, 'post', `/api/sheets/npcs/${sheet.id}/link`, { location_id: npc });

  // The player's sheet: what soaks as a bar under their health, and what their armor stops.
  const context = await browser.newContext({ baseURL: info.project.use.baseURL, viewport: { width: 1280, height: 900 } });
  const mine = await context.newPage();
  await signInAsPlayer(mine, player);
  await mine.getByRole('button', { name: 'CHARACTER_CONTROLS', exact: true }).click();
  await mine.getByRole('button', { name: 'CHARACTER_SHEET', exact: true }).click();
  await expect(mine.getByRole('group', { name: 'Vitals' })).toBeVisible({ timeout: 15_000 });
  // Its sheet is there once it is written to: until then the server has none to give things to.
  await mine.getByLabel('Might', { exact: true }).first().fill('4');
  await mine.keyboard.press('Tab');
  await expect.poll(async () => (await request.get(`/api/sheets/user/${player.username}`, { headers: { Authorization: `Bearer ${gm}` } })).ok(), { timeout: 15_000 }).toBe(true);
  await asGm(request, gm, 'put', `/api/sheets/user/${player.username}`, { fields: { inventory: lines('Vest', 'Panel') } });
  const armor = mine.getByRole('group', { name: 'Armor', exact: true });
  await expect(armor.getByRole('meter', { name: 'SHIELD' })).toHaveAttribute('aria-valuenow', '15', { timeout: 15_000 });
  await expect(armor).toContainText('ARMOR · PLATE 11 OF 11');

  // The GM rolls the Ogre's Maul from its sheet twice, the tray put away each time as it opens over the sheet, and sends them each.
  await page.setViewportSize({ width: 1280, height: 900 });
  await signInAsGm(page);
  await openNpc(page, ogre);
  await page.getByRole('button', { name: 'OPEN_SHEET', exact: true }).click();
  await sheetTab(page, 'ACTIONS');
  const history = page.getByTestId('dice-history').locator('> div');
  const WHO = player.username.toUpperCase();
  const tray = page.getByText('DICE_TRAY.EXE', { exact: true });
  for (let n = 0; n < 2; n += 1) {
    await page.getByTestId('actions-tab').getByRole('button', { name: /^Roll Maul DAMAGE$/ }).click({ timeout: 15_000 });
    await expect(tray).toBeVisible({ timeout: 15_000 });
    await closeTray(page);
  }
  const trayButton = page.getByRole('button', { name: 'DICE_TRAY.exe', exact: true });
  if (!(await trayButton.isVisible())) await page.getByRole('button', { name: 'DICE_ROLLER', exact: true }).click({ timeout: 15_000 });
  const toggle = page.getByTitle('TOGGLE_HISTORY');
  await expect(async () => {
    if (!(await toggle.isVisible())) await trayButton.click({ timeout: 2_000 });
    await expect(toggle).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 15_000 });
  if (!(await page.getByTestId('dice-history').isVisible())) await toggle.click();
  const rolled = history.filter({ hasText: /rolled Maul DAMAGE/ });
  await expect(rolled).toHaveCount(2, { timeout: 15_000 });
  const send = async (n: number, said: string) => {
    const line = rolled.nth(n - 1);
    await line.getByRole('button', { name: 'Send Maul to' }).click({ timeout: 15_000 });
    const picker = line.getByRole('group', { name: /^SEND MAUL/ });
    await picker.getByRole('checkbox', { name: WHO, exact: true }).check({ timeout: 15_000 });
    await picker.getByRole('button', { name: 'SEND', exact: true }).click({ timeout: 15_000 });
    await expect(history.filter({ hasText: said })).toHaveCount(1, { timeout: 15_000 });
  };
  await send(1, 'SHIELD STOPS 15: 15 → 0 · ARMOR STOPS 3 (UP TO 11) · TAKES 0 OF 18');
  await expect(armor.getByRole('meter', { name: 'SHIELD' })).toHaveAttribute('aria-valuenow', '0', { timeout: 15_000 });
  await expect(armor).toContainText('ARMOR · PLATE 11 OF 11');
  await send(2, 'ARMOR STOPS 11 · TAKES 7 OF 18 · PLATE WEARS DOWN 11 → 10');
  await expect(armor).toContainText('ARMOR · PLATE 10 OF 11', { timeout: 15_000 });
  await expect(mine.getByLabel('Current HP')).toHaveText('13', { timeout: 15_000 });

  // The Ogre's own: not told to players until the GM says so, in its HEALTH, in the ID.EXE under its sheet.
  await closeTray(page);
  await page.locator('.win95-window').filter({ hasText: 'NPC_SHEET.EXE' }).locator('.win95-close-btn', { hasText: '×' }).first().click();
  await page.getByRole('tab', { name: /HEALTH/ }).click({ timeout: 15_000 });
  await page.getByRole('button', { name: 'Reveal its armor to players' }).click({ timeout: 15_000 });
  await expect(page.getByText('PLAYERS SEE ITS ARMOR')).toBeVisible({ timeout: 15_000 });
  await context.close();
});
