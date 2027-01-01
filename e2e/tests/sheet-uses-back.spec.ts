import { test, expect } from '@playwright/test';
import { signInAsGm, signInAsPlayer, gmToken, asGm, runningSystem, approvedPlayer, sheetTab, openBuilder, builderPage } from './helpers';

// GIVES BACK on a feature's uses (2026-12-29; approved mockup docs/mockups/features-and-dice.html, part 9). By clicks in the builder: SOME, 1d4 + 1.
// At the table: a player with all seven spent takes a rest from their sheet, and two of them come back, said in the log.

const GAME = (name: string, back?: string) => ({
  format: 1, name, core: { health: { model: 'pool' } },
  stats: [{ id: 'traits', label: 'TRAITS', stats: [{ id: 'wit', label: 'Wit' }] }],
  choices: [{ id: 'classes', one: 'Class', many: 'Classes', levelled: true, options: [{ id: 'mage', label: 'Mage', features: [{ id: 'spark', label: 'Spark', uses: { count: '7', refill: 'long_rest', ...(back ? { back } : {}) } }] }] }],
  resting: { finish: 'sheet' },
});

test('GIVES BACK SOME, by clicks in the builder, saved as made', async ({ page, request }, info) => {
  test.setTimeout(60_000);
  const name = `Sparkmoor${info.retry ? ` ${info.retry + 1}` : ''}`;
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
  await builderPage(page, 'CHOICES');
  await page.getByRole('button', { name: /^MAGE/ }).first().click();
  await page.getByRole('button', { name: /▸ SPARK/ }).click();
  const back = page.getByRole('group', { name: 'Gives back', exact: true });
  await expect(back.getByRole('button', { name: 'ALL', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await back.getByRole('button', { name: 'SOME', exact: true }).click();
  await back.getByRole('textbox', { name: 'How many come back' }).fill('1d4 + 1');
  await expect(page.getByTestId('save-status')).toHaveText(/· SAVED /, { timeout: 15_000 });
  const saved = await asGm(request, gm, 'get', `/api/systems/${id}`);
  expect(saved.problems).toEqual([]);
  expect(saved.draft.choices[0].options[0].features[0].uses).toEqual({ count: '7', refill: 'long_rest', back: '1d4 + 1' });
});

test('at the table: a rest gives two back of seven, and the log says so', async ({ page, request }, info) => {
  test.setTimeout(60_000);
  const again = info.retry ? `_${info.retry + 1}` : '';
  const gm = await gmToken(request);
  const system = await runningSystem(request, gm, GAME(`Sparkhold${again}`, '2'));
  const player = { username: `e2e_sparker${again}`, password: 'e2e-player-password' };
  await approvedPlayer(request, gm, player);
  await page.setViewportSize({ width: 1280, height: 900 });
  await signInAsPlayer(page, player);
  await page.getByRole('button', { name: 'CHARACTER_CONTROLS', exact: true }).click();
  await page.getByRole('button', { name: 'CHARACTER_SHEET', exact: true }).click();
  await sheetTab(page, 'CHARACTER');
  await page.getByRole('group', { name: 'Pick a Class' }).getByRole('button', { name: 'MAGE' }).click();
  const uses = page.getByRole('group', { name: 'Spark uses' }).first();
  await expect(uses.getByText('7 OF 7 · LONG REST, 2 BACK')).toBeVisible({ timeout: 15_000 });
  await uses.getByRole('button', { name: 'Spark use 7' }).click();
  await expect(uses.getByText(/^0 OF 7/)).toBeVisible({ timeout: 15_000 });
  await sheetTab(page, 'STATS');
  await page.getByRole('button', { name: /^REST/ }).click();
  await page.getByRole('group', { name: 'Rests' }).getByRole('button', { name: 'LONG REST' }).click();
  await page.getByRole('group', { name: 'Take a Long rest?' }).getByRole('button', { name: 'REST' }).click();
  await expect.poll(async () => (await asGm(request, gm, 'get', `/api/sheets/user/${player.username}?system=${system}`)).data._uses?.spark, { timeout: 15_000 }).toBe(5);
});
