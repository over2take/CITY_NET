import { test, expect } from '@playwright/test';
import { signInAsGm, signInAsPlayer, gmToken, asGm, runningSystem, approvedPlayer, sheetTab, openBuilder, builderPage } from './helpers';

// SHOW WHAT EACH ROLLS on a group of stats (2026-12-29; approved mockup docs/mockups/features-and-dice.html, part 9). By clicks in the builder,
// on STATS & RULES. At the table: a player's sheet says what Sneak adds beside its ROLL, follows a change, and the roll adds just that.

const GAME = (name: string, shown: boolean) => ({
  format: 1, name, core: { health: { model: 'pool' } },
  stats: [{ id: 'skills', label: 'SKILLS', ...(shown ? { rolls: true } : {}), stats: [{ id: 'sneak', label: 'Sneak' }] }],
  rolls: [{ id: 'check', label: 'Check', by: ['skills'], dice: [{ count: '1', sides: 20 }], add: '@this * 2 + 3' }],
});

test('SHOW WHAT EACH ROLLS, by clicks in the builder, saved as made', async ({ page, request }, info) => {
  test.setTimeout(60_000);
  const name = `Tallymoor${info.retry ? ` ${info.retry + 1}` : ''}`;
  const gm = await gmToken(request);
  const id = await runningSystem(request, gm, GAME(name, false));
  await page.setViewportSize({ width: 1280, height: 800 });
  await signInAsGm(page);
  await openBuilder(page);
  const card = page.getByTestId(/^system-/).filter({ hasText: name.toUpperCase() });
  await expect(card).toBeVisible();
  if (!(await card.getByText('OPEN NOW', { exact: true }).first().isVisible())) {
    if (!(await card.getByRole('button', { name: 'OPEN', exact: true }).isVisible())) await card.getByRole('button').first().click();
    await card.getByRole('button', { name: 'OPEN', exact: true }).click();
  }
  await builderPage(page, 'STATS & RULES');
  const shown = page.getByRole('switch', { name: 'Show what each of SKILLS rolls' });
  await expect(shown).toHaveAttribute('aria-checked', 'false');
  await shown.click();
  await expect(shown).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByTestId('save-status')).toHaveText(/· SAVED /, { timeout: 15_000 });
  const saved = await asGm(request, gm, 'get', `/api/systems/${id}`);
  expect(saved.problems).toEqual([]);
  expect(saved.draft.stats[0].rolls).toBe(true);
});

test('at the table: ROLL says +7, follows the stat, and the roll adds the same', async ({ page, request }, info) => {
  test.setTimeout(60_000);
  const again = info.retry ? `_${info.retry + 1}` : '';
  const gm = await gmToken(request);
  const system = await runningSystem(request, gm, GAME(`Tallyhold${again}`, true));
  const player = { username: `e2e_tally${again}`, password: 'e2e-player-password' };
  await approvedPlayer(request, gm, player);
  await page.setViewportSize({ width: 1280, height: 900 });
  await signInAsPlayer(page, player);
  await page.getByRole('button', { name: 'CHARACTER_CONTROLS', exact: true }).click();
  await page.getByRole('button', { name: 'CHARACTER_SHEET', exact: true }).click();
  await sheetTab(page, 'STATS');
  await asGm(request, gm, 'put', `/api/sheets/user/${player.username}`, { system, fields: { sneak: 2 } });
  const roll = page.getByRole('button', { name: 'Roll Check' }).first();
  await expect(roll).toHaveText(/ROLL\s*\+7/, { timeout: 15_000 });
  await asGm(request, gm, 'put', `/api/sheets/user/${player.username}`, { system, fields: { sneak: 4 } });
  await expect(roll).toHaveText(/ROLL\s*\+11/, { timeout: 15_000 });
  await roll.click();
  if (!(await page.getByTestId('dice-history').isVisible())) await page.getByTitle('TOGGLE_HISTORY').click();
  await expect(page.getByTestId('dice-history').locator('> div').filter({ hasText: /rolled Check \(Sneak\) \[\d+ \+ 11 = \d+\]/ })).toHaveCount(1, { timeout: 15_000 });
});
