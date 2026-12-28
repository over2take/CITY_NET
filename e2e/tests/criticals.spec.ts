import { test, expect } from '@playwright/test';
import { signInAsGm, openBuilder, builderPage, gmToken, asGm, runningSystem, sheetTab, clearMap, openNpc } from './helpers';

// Critical hits (approved mockup docs/mockups/hits-and-defense.html, section 1, 2026-12-28). In the builder, by clicks: A FACE, 19,
// DOUBLE THE TOTAL, ALWAYS MISSES, and one weapon's own 18, saved as made. At the table, in a game where every face is critical and its
// damage doubled: the GM's Ogre hits the Scarecrow with a d20, the map and the log say CRITICAL, and its DAMAGE of 5 takes 10, once.

const WEAPONS = (values: object) => ({
  types: [{ id: 'weapons', label: 'WEAPONS', one: 'Weapon', columns: [{ id: 'hit', label: 'HIT', kind: 'dice' }, { id: 'damage', label: 'DAMAGE', kind: 'damage' }] }],
  list: [{ id: 'axe', label: 'Greataxe', type: 'weapons', values }],
});
const STATS = [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'might', label: 'Might' }] }];

test('CRITICAL HITS on DAMAGE TYPES, and a weapon\'s own on ITEMS: made by clicks, saved as made', async ({ page, request }, info) => {
  test.setTimeout(180_000);
  const name = `Keenfall${info.retry ? ` ${info.retry + 1}` : ''}`;
  const gm = await gmToken(request);
  const id = await runningSystem(request, gm, { format: 1, name, core: { health: { model: 'pool' } }, stats: STATS, items: WEAPONS({ hit: '1d20', damage: '1d12' }) });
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
  const panel = page.getByRole('region', { name: 'Critical hits' });
  const words = panel.getByRole('status', { name: 'Critical hits in words' });
  await expect(words).toHaveText('No criticals.');
  await panel.getByRole('button', { name: 'A FACE' }).click();
  await panel.getByRole('textbox', { name: 'Critical on this face or higher' }).fill('19');
  await panel.getByRole('combobox', { name: 'IT DOES' }).selectOption({ label: 'DOUBLE THE TOTAL' });
  await panel.getByRole('button', { name: 'ALWAYS MISSES' }).click();
  await expect(words).toHaveText('A hit whose die shows 19 or higher is critical: its damage is doubled, the dice and what is added. Its lowest always misses.');

  await builderPage(page, 'ITEMS');
  await page.getByRole('tab', { name: 'ITEMS' }).click();
  await page.getByRole('region', { name: 'Items' }).getByRole('button', { name: /^Greataxe/i }).click();
  await page.getByRole('textbox', { name: 'Greataxe critical on' }).fill('18');

  await expect(page.getByTestId('save-status')).toHaveText(/· SAVED /, { timeout: 15_000 });
  const saved = await asGm(request, gm, 'get', `/api/systems/${id}`);
  expect(saved.problems).toEqual([]);
  expect(saved.draft.damage).toEqual({ critical: { is: 'face', at: '19', does: 'total', lowest: 'misses' } });
  expect(saved.draft.items.list[0].critical).toBe('18');
});

test('a critical at the table: the d20 says CRITICAL, and the DAMAGE after it is doubled, once', async ({ page, request }, info) => {
  test.setTimeout(180_000);
  const again = info.retry ? `_${info.retry + 1}` : '';
  const gm = await gmToken(request);
  await clearMap(request, gm);
  await runningSystem(request, gm, {
    format: 1, name: `Keenstrike${again}`, core: { health: { model: 'pool' } }, stats: STATS, items: WEAPONS({ damage: '5' }),
    damage: { apply: 'auto', critical: { is: 'face', at: '1', does: 'total' } },
  });
  await asGm(request, gm, 'post', '/api/settings', { key: 'apply_damage', value: '' });
  const [ogre, scarecrow] = [`Ogre Keen${again}`, `Scarecrow Keen${again}`];
  const token = async (name: string, x: number, sheetData?: object) => {
    const shape = { name, description: 'An NPC', shape: 'friendly_rhombus', x, y: 0, z: 0, width: 1, height: 1, depth: 1 };
    const id = (await asGm(request, gm, 'post', '/api/locations', { ...shape, hp_current: 20, hp_max: 20, hp_temp: 0 })).data[0].id as number;
    await asGm(request, gm, 'put', `/api/locations/${id}`, { ...shape, melee_ac: 0, ranged_ac: 0 });
    if (sheetData) {
      const sheet = await asGm(request, gm, 'post', '/api/sheets/npcs', { npc_label: name, data: { name, ...sheetData } });
      await asGm(request, gm, 'post', `/api/sheets/npcs/${sheet.id}/link`, { location_id: id });
    }
    return id;
  };
  await token(ogre, -20, { inventory: JSON.stringify([{ name: 'Greataxe', qty: 1, enc: '', bundled: false, carry: 'readied', location: '' }]) });
  const target = await token(scarecrow, 20);
  const hp = async () => (await asGm(request, gm, 'get', '/api/locations') as { id: number; hp_current: number }[]).find((l) => l.id === target)?.hp_current;
  const close = async (title: string) => { await page.locator('.win95-window').filter({ hasText: title }).locator('.win95-close-btn', { hasText: '×' }).first().click(); };
  const tray = page.getByText('DICE_TRAY.EXE', { exact: true });
  const trayDone = async () => { await expect(tray).toBeVisible({ timeout: 15_000 }); await page.keyboard.press('Escape'); await expect(tray).toBeHidden(); };

  await page.setViewportSize({ width: 1280, height: 900 });
  await signInAsGm(page);
  await openNpc(page, scarecrow);
  await page.getByRole('button', { name: '⚔ ATTACK', exact: true }).click();
  await expect(page.getByText(/AWAITING_ROLL/).first()).toBeVisible({ timeout: 15_000 });
  const d20 = page.getByRole('button', { name: 'One more d20', exact: true });
  if (!(await d20.isVisible())) await page.getByRole('button', { name: 'DICE_ROLLER', exact: true }).click();
  await page.getByLabel('Attack as', { exact: true }).selectOption({ label: ogre.toUpperCase() });
  await d20.click();
  await page.getByRole('button', { name: /ROLL DICE/ }).click();
  await trayDone();
  // On the map, once the blow lands: CRITICAL in its box over the Scarecrow.
  await page.getByTestId('token-says').filter({ hasText: 'CRITICAL' }).waitFor({ timeout: 20_000 });
  await close(`ID.EXE · ${scarecrow}`);
  await page.getByRole('button', { name: 'DICE_ROLLER', exact: true }).click();
  await expect(d20).toBeHidden();

  // The Ogre's Greataxe, 5: doubled to 10; rolled again, with no hit waiting, only 5 and off nobody.
  await openNpc(page, ogre);
  await page.getByRole('button', { name: 'OPEN_SHEET', exact: true }).click();
  await sheetTab(page, 'ACTIONS');
  const damage = page.getByTestId('actions-tab').getByRole('button', { name: /^Roll .* DAMAGE$/ });
  await damage.click();
  await trayDone();
  await expect.poll(hp, { timeout: 15_000 }).toBe(10);
  await damage.click();
  await trayDone();

  const trayButton = page.getByRole('button', { name: 'DICE_TRAY.exe', exact: true });
  if (!(await trayButton.isVisible())) await page.getByRole('button', { name: 'DICE_ROLLER', exact: true }).click();
  const toggle = page.getByTitle('TOGGLE_HISTORY');
  await expect(async () => {
    if (!(await toggle.isVisible())) await trayButton.click();
    await expect(toggle).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 15_000 });
  if (!(await page.getByTestId('dice-history').isVisible())) await toggle.click();
  const history = page.getByTestId('dice-history').locator('> div').filter({ hasText: `${ogre}` });
  await expect(history.filter({ hasText: `→ ${scarecrow.toUpperCase()} · VS AC 0 · CRITICAL` })).toHaveCount(1);
  await expect(history.filter({ hasText: /rolled Greataxe CRITICAL DAMAGE \(DOUBLED\).*TAKES 10/ })).toHaveCount(1);
  await expect(history.filter({ hasText: /rolled Greataxe DAMAGE/ })).toHaveCount(1);
  expect(await hp()).toBe(10);
});
