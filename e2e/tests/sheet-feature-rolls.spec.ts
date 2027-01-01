import { test, expect } from '@playwright/test';
import { signInAsPlayer, signInAsGm, gmToken, runningSystem, approvedPlayer, asGm, sheetTab, openBuilder, builderPage } from './helpers';

// A button for each roll a feature gives (approved mockup docs/mockups/hits-and-defense.html, part 3, 2026-12-28). In the builder, by clicks:
// TRICK gives TRICK DIE, and rolling SPARE DICE spends nothing. At the table: the button rolls and spends, is off with none left, and SPARE
// DICE's never is.

const USES = { count: '1', refill: 'short_rest' };
const GAME = (name: string, given: object) => ({
  format: 1, name, core: { health: { model: 'pool' } }, stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'eyes', label: 'Eyes' }] }],
  rolls: [{ id: 'trick_die', label: 'Trick die', dice: [{ count: '1', sides: 8 }] }, { id: 'notice', label: 'Notice', by: ['eyes'], dice: [{ count: '1', sides: 20 }], add: '@this' }],
  choices: [{ id: 'classes', one: 'Class', many: 'Classes', levelled: true, options: [{ id: 'ranger', label: 'Ranger', features: [
    { id: 'trick', label: 'Trick Shot', uses: USES, rolls: ['trick_die'] },
    { id: 'spare', label: 'Spare Dice', uses: USES, ...given },
    { id: 'keen', label: 'Keen Senses', rolls: ['notice'] },
  ] }] }],
});

test('ROLLING IT, by clicks in the builder, saved as made', async ({ page, request }, info) => {
  test.setTimeout(60_000);
  const name = `Trickwold${info.retry ? ` ${info.retry + 1}` : ''}`;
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
  await page.getByRole('button', { name: /RANGER/ }).first().click();
  await page.getByRole('button', { name: /▸ SPARE DICE/ }).click();
  await page.getByRole('group', { name: 'Gives rolls' }).getByRole('button', { name: /^trick die$/i }).click();
  await page.getByRole('group', { name: 'Rolling it' }).getByRole('button', { name: 'SPENDS NOTHING' }).click();
  await expect(page.getByTestId('save-status')).toHaveText(/· SAVED /, { timeout: 15_000 });
  const saved = await asGm(request, gm, 'get', `/api/systems/${id}`);
  expect(saved.problems).toEqual([]);
  expect(saved.draft.choices[0].options[0].features.find((f: { id: string }) => f.id === 'spare')).toEqual({ id: 'spare', label: 'Spare Dice', uses: USES, rolls: ['trick_die'], roll_free: true });
});

test('at the table: the button rolls and spends, off with none left; one that spends nothing never is', async ({ page, request }, info) => {
  test.setTimeout(60_000);
  const again = info.retry ? `_${info.retry + 1}` : '';
  const gm = await gmToken(request);
  await runningSystem(request, gm, GAME(`Trickhold${again}`, { rolls: ['trick_die'], roll_free: true }));
  const player = { username: `e2e_trickster${again}`, password: 'e2e-player-password' };
  await approvedPlayer(request, gm, player);
  await page.setViewportSize({ width: 1280, height: 900 });
  await signInAsPlayer(page, player);
  const uses = async () => (await asGm(request, gm, 'get', `/api/sheets/user/${player.username}`)).data._uses ?? {};
  await page.getByRole('button', { name: 'CHARACTER_CONTROLS', exact: true }).click();
  await page.getByRole('button', { name: 'CHARACTER_SHEET', exact: true }).click();
  await sheetTab(page, 'CHARACTER');
  await page.getByRole('group', { name: 'Pick a Class' }).getByRole('button', { name: 'RANGER' }).click();
  // Beside the feature on CHARACTER too.
  const trick = page.getByRole('button', { name: 'Roll Trick die with Trick Shot' });
  await expect(trick).toBeEnabled({ timeout: 15_000 });
  await sheetTab(page, 'ACTIONS');
  await expect(page.getByRole('button', { name: 'Roll Notice with Keen Senses' })).toBeEnabled();
  await trick.click();
  await expect.poll(uses, { timeout: 15_000 }).toEqual({ trick: 1 });
  await expect(trick).toBeDisabled();
  await expect(trick).toHaveAttribute('title', 'None left');
  if (!(await page.getByTestId('dice-history').isVisible())) await page.getByTitle('TOGGLE_HISTORY').click();
  const log = page.getByTestId('dice-history').locator('> div');
  await expect(log.filter({ hasText: /rolled Trick die \[\d\] · 0 LEFT/ })).toHaveCount(1, { timeout: 15_000 });
  // The tray came to the front: the sheet's own button again, by its keyboard.
  await page.getByRole('button', { name: 'Roll Trick die with Spare Dice' }).press('Enter');
  await expect(log.filter({ hasText: /rolled Trick die \[\d\]$/ })).toHaveCount(1, { timeout: 15_000 });
  expect(await uses()).toEqual({ trick: 1 });
});
