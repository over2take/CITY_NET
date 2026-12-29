import { test, expect } from '@playwright/test';
import { signInAsPlayer, signInAsGm, gmToken, runningSystem, approvedPlayer, asGm, sheetTab, openBuilder, builderPage } from './helpers';

// COUNTS AT LEAST on a feature's CHANGES A ROLL (approved mockup docs/mockups/features-and-dice.html, part 7, 2026-12-28). In the builder, by
// clicks: the total of a check at least 15, only with something in the stat. At the table: a die that always counts as at least 40, so
// whatever falls is said as both numbers, and a stat with nothing in it rolls as ever.

const GAME = (name: string, changes: object[]) => ({
  format: 1, name, core: { health: { model: 'pool' } },
  stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'sneak', label: 'Sneak' }, { id: 'lore', label: 'Lore' }] }],
  rolls: [{ id: 'check', label: 'Check', by: ['abilities'], dice: [{ count: '1', sides: 20 }], add: '@this' }],
  choices: [{ id: 'classes', one: 'Class', many: 'Classes', levelled: true, options: [{ id: 'scout', label: 'Scout', features: [{ id: 'steady', label: 'Steady Hand', ...(changes.length ? { changes } : {}) }] }] }],
});

test('COUNTS AT LEAST, by clicks in the builder, saved as made', async ({ page, request }, info) => {
  test.setTimeout(60_000);
  const name = `Steadmoor${info.retry ? ` ${info.retry + 1}` : ''}`;
  const gm = await gmToken(request);
  const id = await runningSystem(request, gm, GAME(name, []));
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
  await page.getByRole('button', { name: /SCOUT/ }).first().click();
  await page.getByRole('button', { name: /▸ STEADY HAND/ }).click();
  await page.getByRole('button', { name: '+ CHANGE' }).click();
  const change = page.getByRole('group', { name: 'Change 1', exact: true });
  await change.getByRole('textbox', { name: 'Change 1: counts at least' }).fill('15');
  await change.getByRole('button', { name: 'THE TOTAL' }).click();
  await change.getByRole('textbox', { name: 'Change 1: only if' }).fill('@this > 0');
  await expect(change.getByText(/only with rolled stat over 0/)).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId('save-status')).toHaveText(/· SAVED /, { timeout: 15_000 });
  const saved = await asGm(request, gm, 'get', `/api/systems/${id}`);
  expect(saved.problems).toEqual([]);
  expect(saved.draft.choices[0].options[0].features[0].changes).toEqual([{ roll: 'check', least: '15', of: 'total', if: '@this > 0' }]);
});

test('at the table: the log says what it was and what it counts as, only where it should', async ({ page, request }, info) => {
  test.setTimeout(60_000);
  const again = info.retry ? `_${info.retry + 1}` : '';
  const gm = await gmToken(request);
  const system = await runningSystem(request, gm, GAME(`Steadhold${again}`, [{ roll: 'check', least: '40', of: 'total', if: '@this > 0' }]));
  const player = { username: `e2e_steady${again}`, password: 'e2e-player-password' };
  await approvedPlayer(request, gm, player);
  await page.setViewportSize({ width: 1280, height: 900 });
  await signInAsPlayer(page, player);
  await page.getByRole('button', { name: 'CHARACTER_CONTROLS', exact: true }).click();
  await page.getByRole('button', { name: 'CHARACTER_SHEET', exact: true }).click();
  await sheetTab(page, 'CHARACTER');
  await page.getByRole('group', { name: 'Pick a Class' }).getByRole('button', { name: 'SCOUT' }).click();
  await expect(page.getByText(/AT LEAST 40 ON CHECK IF @?THIS > 0/i).first()).toBeVisible({ timeout: 15_000 });
  await asGm(request, gm, 'put', `/api/sheets/user/${player.username}`, { system, fields: { sneak: 7 } });
  await sheetTab(page, 'STATS');
  await page.getByRole('button', { name: 'Roll Check' }).first().click();
  if (!(await page.getByTestId('dice-history').isVisible())) await page.getByTitle('TOGGLE_HISTORY').click();
  const log = page.getByTestId('dice-history').locator('> div');
  await expect(log.filter({ hasText: /rolled Check \(Sneak\) \[\d+ \+ 7 = \d+ → 40\]/ })).toHaveCount(1, { timeout: 15_000 });
  await page.getByRole('button', { name: 'Roll Check' }).nth(1).press('Enter');
  await expect(log.filter({ hasText: /rolled Check \(Lore\) \[\d+\]/ })).toHaveCount(1, { timeout: 15_000 });
});
