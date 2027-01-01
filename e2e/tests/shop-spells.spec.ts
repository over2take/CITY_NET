import { test, expect } from '@playwright/test';
import { signInAsGm, signInAsPlayer, gmToken, asGm, runningSystem, approvedPlayer, sheetTab, openGameSystem } from './helpers';
import { playerToken, sheetOf, payPlayer } from './shops';

// Spells in a shop (9d3e; approved mockup docs/mockups/spells-in-shops.html, 2026-12-16, all A). A Mage at the Inkwell: Mend Flesh is
// PRIEST ONLY and Glow is in their book, neither with a button; Starfall warns it is too high; FOR ME leaves what they may buy.
// Frost Dart bought goes in the book. On SELL, Glow isn't bought back, as spells start, and Frost Dart, set to YES on it, is. Then the
// GM's REFILL POOLS gives back the slot they had spent.

test('a Mage buys only spells for them, sells back the one the GM lets them, and REFILL POOLS fills their slots (9d3e)', async ({ page, browser, request }, info) => {
  test.setTimeout(180_000);
  const again = info.retry ? `_${info.retry + 1}` : '';
  const gm = await gmToken(request);
  const spell = (id: string, label: string, level: number, classes: string[], price: number, more: object = {}) => ({ id, label, type: 'spells', price, values: { level, classes }, ...more });
  await runningSystem(request, gm, {
    format: 1, name: `Quillmarket${again}`, core: { health: { model: 'pool' } },
    stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'wits', label: 'Wits' }] }],
    choices: [{ id: 'classes', one: 'Class', many: 'Classes', levelled: true, options: [
      { id: 'mage', label: 'Mage', features: [{ id: 'arcana', label: 'Arcana', pool: { name: 'SLOTS', shape: 'level', levels: { 1: '2' }, refill: { rests: ['long_rest'], how: 'all' } } }] },
      { id: 'priest', label: 'Priest', features: [] },
    ] }],
    items: {
      types: [{ id: 'spells', label: 'SPELLS', one: 'Spell', cast: 'pools', sold_at: ['general_store'], columns: [{ id: 'level', label: 'LEVEL', kind: 'number' }, { id: 'classes', label: 'CLASSES', kind: 'classes' }] }],
      list: [spell('glow', 'Glow', 0, ['mage'], 10), spell('dart', 'Frost Dart', 1, ['mage'], 50, { buy_back: true }), spell('mend', 'Mend Flesh', 1, ['priest'], 50), spell('star', 'Starfall', 5, ['mage'], 900)],
    },
  });
  const player = { username: `e2e_quillbuyer${again}`, password: 'e2e-player-password' };
  await approvedPlayer(request, gm, player);
  await playerToken(request, gm, player.username);
  const shop = `QUILLMARKET_GOODS${again}`;
  const made = await asGm(request, gm, 'post', '/api/locations', { name: shop, description: '', shape: 'box', x: 10, y: 0, z: 10, width: 2, height: 2, depth: 2 });
  const typed = await request.patch(`/api/locations/${made.data[0].id}/building-type`, { data: { building_type: 'general_store', buyback_pct: 50 }, headers: { Authorization: `Bearer ${gm}` } });
  expect(typed.ok(), await typed.text()).toBe(true);

  const context = await browser.newContext({ baseURL: info.project.use.baseURL, viewport: { width: 1280, height: 800 } });
  const mine = await context.newPage();
  await signInAsPlayer(mine, player);
  await mine.getByRole('button', { name: 'CHARACTER_CONTROLS', exact: true }).click();
  await mine.getByRole('button', { name: 'CHARACTER_SHEET', exact: true }).click();
  await expect(mine.getByRole('group', { name: 'Vitals' })).toBeVisible({ timeout: 15_000 });
  // A Mage with Glow in the book and a slot spent.
  await asGm(request, gm, 'put', `/api/sheets/user/${player.username}`, { fields: {
    _choices: { classes: [{ option: 'mage', level: 1 }] }, inventory: JSON.stringify([{ name: 'Glow', qty: 1, enc: '', bundled: false, carry: 'stowed', location: '', type: 'spells' }]),
  } });
  await expect.poll(async () => (await sheetOf(request, gm, player.username))._choices, { timeout: 15_000 }).toBeTruthy();
  await mine.keyboard.press('Escape');
  await page.setViewportSize({ width: 1280, height: 800 });
  await signInAsGm(page);
  await payPlayer(page, player.username, 1000);

  await mine.getByRole('button', { name: 'QUICK_ACCESS', exact: true }).click();
  const list = mine.locator('.quick-access-panel');
  await list.getByText(/DEFINED_STRUCTURES/).click();
  await list.getByText(shop, { exact: true }).click();
  await mine.getByRole('button', { name: 'SHOP', exact: true }).click();
  const window = mine.locator('.win95-window', { has: mine.getByText(`SHOP.EXE · ${shop}`, { exact: true }) });
  const row = (name: string) => window.locator('tr', { hasText: name });
  await window.getByRole('tab', { name: 'SPELLS' }).click({ timeout: 15_000 });
  await expect(row('Mend Flesh')).toContainText('PRIEST ONLY', { timeout: 15_000 });
  await expect(row('Glow')).toContainText('IN YOUR BOOK');
  await expect(row('Starfall')).toContainText('NO SLOT THAT HIGH YET');
  await expect(row('Mend Flesh').getByRole('button')).toHaveCount(0);
  await window.getByRole('switch', { name: 'Only spells for me' }).click();
  await expect(row('Mend Flesh')).toHaveCount(0);
  await expect(row('Glow')).toHaveCount(0);

  const books = async () => (JSON.parse(String((await sheetOf(request, gm, player.username)).inventory ?? '[]')) as { name: string }[]).map((l) => l.name);
  await window.getByRole('button', { name: 'Add Frost Dart to the cart' }).click();
  await window.getByRole('tab', { name: 'CART' }).click();
  await window.getByRole('button', { name: 'CHECK OUT' }).click();
  await expect(window.getByRole('tabpanel')).toContainText('BALANCE 950cr', { timeout: 15_000 });
  await expect.poll(books, { timeout: 15_000 }).toEqual(['Glow', 'Frost Dart']);

  // SELL: Glow isn't bought back; Frost Dart is, for half.
  await window.getByRole('tab', { name: 'SELL' }).click();
  await expect(row('Glow')).toContainText('SHOPS DON\'T BUY THIS BACK', { timeout: 15_000 });
  await window.getByRole('button', { name: 'Add Frost Dart to the cart' }).click();
  await window.getByRole('tab', { name: 'CART' }).click();
  await window.getByRole('button', { name: 'CHECK OUT' }).click();
  await expect(window.getByRole('tabpanel')).toContainText('BALANCE 975cr', { timeout: 15_000 });
  await expect.poll(books, { timeout: 15_000 }).toEqual(['Glow']);

  // REFILL POOLS: a slot spent on the sheet, then back without a rest.
  await mine.keyboard.press('Escape');
  await mine.getByRole('button', { name: 'CHARACTER_CONTROLS', exact: true }).click();
  await mine.getByRole('button', { name: 'CHARACTER_SHEET', exact: true }).click();
  const pools = async () => ((await sheetOf(request, gm, player.username))._worked as { pools?: { levels?: { spent: number }[] }[] } | undefined)?.pools?.[0]?.levels?.[0]?.spent;
  await sheetTab(mine, 'ACTIONS');
  await mine.getByRole('group', { name: 'SLOTS pool' }).getByRole('button', { name: / slot 1$/ }).click();
  await expect.poll(pools, { timeout: 15_000 }).toBe(1);
  await openGameSystem(page);
  const rests = page.getByRole('button', { name: /RESTS$/ });
  if ((await rests.getAttribute('aria-expanded')) !== 'true') await rests.click();
  const refill = page.getByRole('region', { name: 'Refill POOLS' });
  await refill.getByRole('button', { name: 'REFILL POOLS' }).click();
  await expect(refill.getByRole('status')).toHaveText('1 CHARACTER BACK TO FULL', { timeout: 15_000 });
  await expect.poll(pools, { timeout: 15_000 }).toBe(0);
  await context.close();
});
