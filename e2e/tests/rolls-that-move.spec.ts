import { test, expect } from '@playwright/test';
import { signInAsPlayer, signInAsGm, gmToken, runningSystem, approvedPlayer, asGm, sheetTab, openBuilder, builderPage } from './helpers';

// Rolls that change things (approved mockup docs/mockups/rolls-that-change-things.html, all A, 2026-12-29). In the builder, by clicks: AFTER THE
// ROLL moves a number on a failure, and FROM THE DAMAGE DICE makes a critical of the damage's own dice, saved as made. At the table, in a game with
// no levels: a pick's points asked for on the sheet and spent, a check that always fails moving HUNGER, and a DAMAGE whose dice always strike.

const GAME = (name: string, more: object = {}, roll: object = {}) => ({
  format: 1, name, core: { health: { model: 'pool' } },
  stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'grit', label: 'Grit' }, { id: 'wile', label: 'Wile' }] }],
  gauges: { on: true, list: [{ id: 'hunger', name: 'Hunger', most: '5' }] },
  rolls: [{ id: 'rouse', label: 'Rouse', by: ['abilities'], dice: [{ count: '1', sides: 10 }], against: '40', ...roll }],
  items: { types: [{ id: 'weapons', label: 'WEAPONS', one: 'Weapon', columns: [{ id: 'damage', label: 'DAMAGE', kind: 'damage' }] }], list: [{ id: 'rifle', label: 'Rifle', type: 'weapons', values: { damage: '4d6' } }] },
  ...more,
});

test('what a roll moves, and a critical from the damage dice: by clicks in the builder, saved as made', async ({ page, request }, info) => {
  test.setTimeout(90_000);
  const name = `Rousemere${info.retry ? ` ${info.retry + 1}` : ''}`;
  const gm = await gmToken(request);
  const { id } = await asGm(request, gm, 'post', '/api/systems', { definition: GAME(name) });
  await page.setViewportSize({ width: 1280, height: 800 });
  await signInAsGm(page);
  await openBuilder(page);
  const card = page.getByTestId(/^system-/).filter({ hasText: name.toUpperCase() });
  if (!(await card.getByRole('button', { name: 'OPEN', exact: true }).isVisible())) await card.getByRole('button').first().click();
  await card.getByRole('button', { name: 'OPEN', exact: true }).click();
  await builderPage(page, 'STATS & RULES');
  await page.getByRole('tab', { name: 'ROLLS', exact: true }).click();
  await page.getByRole('button', { name: '+ MOVE A NUMBER' }).click();
  const moves = page.getByRole('status', { name: 'What it moves in words' });
  await expect(moves).toHaveText('For example: when KES fails, HUNGER goes up by 1. The log says so.');
  await page.getByLabel('Moves 1: when').selectOption({ label: 'ON ANY ROLL' });
  await page.getByLabel('Moves 1: which way').selectOption({ label: 'TAKES' });
  await page.getByLabel('Moves 1: how much, a number or dice').fill('1d3');
  await page.getByLabel('Moves 1: what').selectOption({ label: 'FROM GRIT' });
  await expect(moves).toHaveText('For example: when KES rolls it, GRIT goes down by 1d3. The log says so.');
  await builderPage(page, 'DAMAGE TYPES');
  const words = page.getByRole('status', { name: 'A critical from the damage dice in words' });
  await page.getByRole('group', { name: 'From the damage dice' }).getByRole('button', { name: 'ON', exact: true }).click();
  await page.getByRole('textbox', { name: 'How much damage it adds' }).fill('5');
  await expect(words).toHaveText('For example: a rifle does 4d6. If 2 or more of those dice show their highest face, a 6 on a d6, the hit is critical and does 5 more, which armor doesn\'t stop.');
  await page.getByRole('button', { name: 'STOPS IT TOO' }).click();
  await expect(words).toContainText('does 5 more, before armor.');
  await expect(page.getByTestId('save-status')).toHaveText(/· SAVED /, { timeout: 15_000 });
  const saved = await asGm(request, gm, 'get', `/api/systems/${id}`);
  expect(saved.problems).toEqual([]);
  expect(saved.draft.rolls[0].after).toEqual([{ when: 'any', way: 'takes', amount: '1d3', to: 'grit' }]);
  expect(saved.draft.damage.dice_critical).toEqual({ on: true, adds: '5', armor: 'stops' });
});

test('at the table: points spent under their pick, a failed roll moves HUNGER, and the damage dice strike', async ({ page, request }, info) => {
  test.setTimeout(90_000);
  const again = info.retry ? `_${info.retry + 1}` : '';
  const gm = await gmToken(request);
  await runningSystem(request, gm, GAME(`Rousehold${again}`, {
    choices: [{ id: 'bloods', one: 'Blood', many: 'Bloods', options: [{ id: 'old', label: 'Old Blood', features: [{ id: 'gift', label: 'Old Gift', increase: { points: 2, most: 1, stats: 'abilities' } }] }] }],
    damage: { dice_critical: { on: true, many: 4, face: 1, adds: '5', says: 'Critical injury.' } },
  }, { after: [{ when: 'failure', way: 'adds', amount: '1', to: 'hunger' }] }));
  const player = { username: `e2e_rouse${again}`, password: 'e2e-player-password' };
  await approvedPlayer(request, gm, player);
  const sheetOf = async () => { const { data } = await asGm(request, gm, 'get', `/api/sheets/user/${player.username}`); return typeof data === 'string' ? JSON.parse(data) : data; };
  await page.setViewportSize({ width: 1280, height: 900 });
  await signInAsPlayer(page, player);
  await page.getByRole('button', { name: 'CHARACTER_CONTROLS', exact: true }).click();
  await page.getByRole('button', { name: 'CHARACTER_SHEET', exact: true }).click();
  await sheetTab(page, 'CHARACTER');
  await page.getByRole('group', { name: 'Pick a Blood' }).getByRole('button', { name: 'OLD BLOOD' }).click();
  const spend = page.getByRole('group', { name: 'Old Gift: points to spend' });
  await expect(spend).toContainText('0 OF 2 POINTS SPENT', { timeout: 15_000 });
  await spend.getByRole('button', { name: 'More Grit' }).click();
  await spend.getByRole('button', { name: 'More Wile' }).click();
  await spend.getByRole('button', { name: 'SPEND', exact: true }).click();
  await expect.poll(async () => (await sheetOf())._increases, { timeout: 15_000 }).toEqual({ gift: { grit: 1, wile: 1 } });
  await expect(spend).toHaveCount(0);

  await sheetTab(page, 'STATS');
  await page.getByRole('button', { name: 'Roll Rouse' }).first().click();
  if (!(await page.getByTestId('dice-history').isVisible())) await page.getByTitle('TOGGLE_HISTORY').click();
  // Their own lines only: the log is the whole table's, and a second try on CI finds those of the first there.
  const log = page.getByTestId('dice-history').locator('> div').filter({ hasText: new RegExp(`${player.username}\\b`, 'i') });
  await expect(log.filter({ hasText: /rolled Rouse \(Grit\).*HUNGER 0 → 1/ })).toHaveCount(1, { timeout: 15_000 });
  await expect.poll(async () => String((await sheetOf()).hunger), { timeout: 15_000 }).toBe('1');

  await asGm(request, gm, 'put', `/api/sheets/user/${player.username}`, { fields: { inventory: JSON.stringify([{ name: 'Rifle', qty: 1, enc: '', bundled: false, carry: 'readied', location: '' }]) } });
  await sheetTab(page, 'ACTIONS');
  await page.getByRole('button', { name: 'Roll Rifle DAMAGE' }).press('Enter');
  await expect(log.filter({ hasText: /Rifle DAMAGE.*CRITICAL, 4 DICE: 5 MORE = \d+ · Critical injury\./ })).toHaveCount(1, { timeout: 15_000 });
});
