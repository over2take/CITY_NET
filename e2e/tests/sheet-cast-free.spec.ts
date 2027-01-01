import { test, expect, type Page } from '@playwright/test';
import { signInAsPlayer, signInAsGm, gmToken, runningSystem, approvedPlayer, asGm, sheetTab, openBuilder, builderPage } from './helpers';

// Spells, uses and levels (approved mockup docs/mockups/spells-attacks-rerolls.html, 2026-12-29, parts 1 to 7). By clicks: PAID WITH its own
// uses, ALSO AT another rest, THEY PICK how many. At the table: a spell cast free, its TARGETS said, and a cost picked when pressed. And points
// an option gives, spent while the character is being made.

const FEATURES = [
  { id: 'focus', label: 'Focus', uses: { count: '4', refill: 'long_rest' } },
  { id: 'night', label: 'Night Blood', uses: { count: '1', refill: 'long_rest' }, learns: { these: ['veil'], paid: 'uses' } },
  { id: 'burst', label: 'Burst', spends: { feature: 'focus', upto: '3' }, healing: { dice: '@spent d4', how: 'self' } },
];
const GAME = (name: string, features: object[]) => ({
  format: 1, name, core: { health: { model: 'pool' }, advancement: ['milestone'] }, stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'wits', label: 'Wits' }, { id: 'charm', label: 'Charm' }] }],
  choices: [{ id: 'classes', one: 'Class', many: 'Classes', levelled: true, options: [{ id: 'dusk', label: 'Duskling', features }] }],
  items: { types: [{ id: 'spells', label: 'SPELLS', one: 'Spell', cast: 'pools', on_sheet: 'usable', columns: [{ id: 'level', label: 'LEVEL', kind: 'number' }] }],
    list: [{ id: 'veil', label: 'Veil', type: 'spells', values: { level: 2 }, targets: { count: 1, more: 1 } }] },
});
const openSheet = async (page: Page) => {
  await page.getByRole('button', { name: 'CHARACTER_CONTROLS', exact: true }).click();
  await page.getByRole('button', { name: 'CHARACTER_SHEET', exact: true }).click();
};

test('PAID WITH ITS OWN USES, ALSO AT and THEY PICK, by clicks, saved as made', async ({ page, request }, info) => {
  test.setTimeout(60_000);
  const name = `Duskwold${info.retry ? ` ${info.retry + 1}` : ''}`;
  const gm = await gmToken(request);
  const id = await runningSystem(request, gm, GAME(name, [{ id: 'focus', label: 'Focus', uses: { count: '4', refill: 'long_rest' }, learns: { these: ['veil'] } }, { id: 'burst', label: 'Burst', spends: { feature: 'focus' } }]));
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
  await page.getByRole('button', { name: /DUSKLING/ }).first().click();
  await page.getByRole('button', { name: /▸ FOCUS/ }).click();
  await page.getByRole('combobox', { name: 'Another rest' }).selectOption('short_rest');
  await page.getByRole('group', { name: 'Paid with' }).getByRole('button', { name: 'ITS OWN USES' }).click();
  await page.getByRole('button', { name: /▸ BURST/ }).click();
  await page.getByRole('group', { name: 'Set, or they pick' }).getByRole('button', { name: 'THEY PICK' }).click();
  await page.getByRole('textbox', { name: 'The most it spends' }).fill('3');
  await expect(page.getByTestId('save-status')).toHaveText(/· SAVED /, { timeout: 15_000 });
  const saved = await asGm(request, gm, 'get', `/api/systems/${id}`);
  expect(saved.problems).toEqual([]);
  expect(saved.draft.choices[0].options[0].features).toMatchObject([
    { uses: { count: '4', refill: 'long_rest', also: { rest: 'short_rest', back: '1' } }, learns: { these: ['veil'], paid: 'uses' } }, { spends: { feature: 'focus', upto: '3' } }]);
});

test('at the table: CAST FREE spends its use, and a cost is picked when pressed', async ({ page, request }, info) => {
  test.setTimeout(60_000);
  const again = info.retry ? `_${info.retry + 1}` : '';
  const gm = await gmToken(request);
  await runningSystem(request, gm, GAME(`Duskhold${again}`, FEATURES));
  const player = { username: `e2e_duskling${again}`, password: 'e2e-player-password' };
  await approvedPlayer(request, gm, player);
  await page.setViewportSize({ width: 1280, height: 900 });
  await signInAsPlayer(page, player);
  const sheetOf = async () => (await asGm(request, gm, 'get', `/api/sheets/user/${player.username}`)).data;
  await openSheet(page);
  await sheetTab(page, 'CHARACTER');
  await page.getByRole('group', { name: 'Pick a Class' }).getByRole('button', { name: 'DUSKLING' }).click();
  await expect.poll(async () => (await sheetOf())._choices?.classes?.[0]?.option, { timeout: 15_000 }).toBe('dusk');
  await sheetTab(page, 'ACTIONS');
  await expect(page.getByRole('button', { name: 'CAST Veil', exact: true })).toHaveText('CAST · 1 TARGET', { timeout: 15_000 });
  const free = page.getByRole('button', { name: 'CAST Veil FREE with Night Blood' });
  await expect(free).toHaveText('CAST FREE · 1 LEFT');
  await free.click();
  await expect.poll(async () => (await sheetOf())._uses?.night, { timeout: 15_000 }).toBe(1);
  await expect(free).toBeDisabled();
  const uses = page.getByRole('region', { name: 'USES band' });
  await uses.getByRole('button', { name: 'More FOCUS' }).click();
  await uses.getByRole('button', { name: 'More FOCUS' }).click();
  await expect(uses.getByRole('button', { name: 'More FOCUS' })).toBeDisabled();
  await uses.getByRole('button', { name: /^Heal .*Burst/i }).click();
  await expect.poll(async () => (await sheetOf())._uses?.focus, { timeout: 15_000 }).toBe(3);
  const toggle = page.getByTitle('TOGGLE_HISTORY');
  await expect(toggle).toBeVisible({ timeout: 15_000 });
  const log = page.getByTestId('dice-history');
  if (!(await log.isVisible())) await toggle.click();
  await expect(log.locator('> div').filter({ hasText: /cast VEIL · NIGHT BLOOD, NO SLOT · 0 LEFT · 1 TARGET/ })).toHaveCount(1, { timeout: 15_000 });
  await expect(log.locator('> div').filter({ hasText: /rolled Burst HEALING 3d4 \[.*3 FOCUS · 1 LEFT/ })).toHaveCount(1);
});

test('points an option gives, spent while making the character: NEXT waits for them', async ({ page, request }, info) => {
  test.setTimeout(60_000);
  const again = info.retry ? `_${info.retry + 1}` : '';
  const gm = await gmToken(request);
  await runningSystem(request, gm, { ...GAME(`Duskborn${again}`, [{ id: 'gift', label: 'Dusk Gift', increase: { points: 2, most: 1, stats: 'abilities' } }]), creation: { on: true } });
  const player = { username: `e2e_duskborn${again}`, password: 'e2e-player-password' };
  await approvedPlayer(request, gm, player);
  await page.setViewportSize({ width: 1280, height: 900 });
  await signInAsPlayer(page, player);
  const sheetOf = async () => (await asGm(request, gm, 'get', `/api/sheets/user/${player.username}`)).data;
  await openSheet(page);
  await page.getByRole('button', { name: 'BEGIN' }).click();
  await page.getByRole('textbox', { name: 'Name' }).fill('Wren');
  const next = page.getByRole('button', { name: /^(NEXT|FINISH)$/ });
  await next.click();
  await page.getByRole('spinbutton', { name: 'Wits' }).fill('10');
  await page.getByRole('spinbutton', { name: 'Charm' }).fill('10');
  await expect.poll(async () => (await sheetOf()).charm, { timeout: 15_000 }).toBe(10);
  await next.click();
  await page.getByRole('group', { name: 'Pick a Class' }).getByRole('button', { name: 'DUSKLING' }).click();
  await expect(page.getByText('DUSK GIFT · 0 OF 2 POINTS SPENT')).toBeVisible({ timeout: 15_000 });
  await expect(next).toBeDisabled();
  await page.getByRole('button', { name: 'More Wits' }).click();
  await page.getByRole('button', { name: 'More Charm' }).click();
  await page.getByRole('button', { name: 'SPEND', exact: true }).click();
  await expect(page.getByText('SPENT · +1 WITS, +1 CHARM')).toBeVisible({ timeout: 15_000 });
  await expect(next).toBeEnabled();
  expect((await sheetOf())._increases).toEqual({ gift: { wits: 1, charm: 1 } });
  await page.getByRole('button', { name: "Take back Dusk Gift's points" }).click();
  await expect(next).toBeDisabled({ timeout: 15_000 });
});
