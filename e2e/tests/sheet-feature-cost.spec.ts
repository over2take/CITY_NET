import { test, expect } from '@playwright/test';
import { signInAsPlayer, signInAsGm, gmToken, runningSystem, approvedPlayer, asGm, sheetTab, openBuilder, builderPage } from './helpers';

// A feature that SPENDS another's uses, or a slot (approved mockup docs/mockups/features-and-dice.html, 2026-12-28, part 2). In the builder, by
// clicks: BLOW spends two of FOCUS's. At the table: USE takes them and says so to everyone, then is off with too few left; SMITE asks
// which slot, as CAST does.

const GAME = (name: string, blow: object) => ({
  format: 1, name, core: { health: { model: 'pool' } }, stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'heart', label: 'Heart' }] }],
  choices: [{ id: 'classes', one: 'Class', many: 'Classes', levelled: true, options: [{ id: 'monk', label: 'Monk', features: [
    { id: 'blow', label: 'Blow', ...blow },
    { id: 'focus', label: 'Focus', uses: { count: '3', refill: 'short_rest' } },
    { id: 'slots', label: 'Slots', pool: { name: 'SLOTS', shape: 'level', levels: { 1: '2', 2: '1' }, refill: { rests: ['long_rest'], how: 'all' } } },
    { id: 'smite', label: 'Smite', spends: { slot: 2 } },
  ] }] }],
});

test('SPENDS: another\'s uses, picked in the builder and saved as made', async ({ page, request }, info) => {
  test.setTimeout(60_000);
  const name = `Costwold${info.retry ? ` ${info.retry + 1}` : ''}`;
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
  await page.getByRole('button', { name: /MONK/ }).first().click();
  await page.getByRole('button', { name: /▸ BLOW/ }).click();
  await page.getByRole('group', { name: 'Spends' }).getByRole('button', { name: 'ANOTHER\'S USES' }).click();
  await expect(page.getByRole('combobox', { name: 'Whose uses' })).toHaveValue('focus');
  await page.getByRole('spinbutton', { name: 'How many it spends' }).fill('2');
  await expect(page.getByTestId('save-status')).toHaveText(/· SAVED /, { timeout: 15_000 });
  const saved = await asGm(request, gm, 'get', `/api/systems/${id}`);
  expect(saved.problems).toEqual([]);
  expect(saved.draft.choices[0].options[0].features.find((f: { id: string }) => f.id === 'blow')).toEqual({ id: 'blow', label: 'Blow', spends: { feature: 'focus', count: 2 } });
});

test('SPENDS at the table: USE takes them and says so, off when there are too few; a slot is picked first', async ({ page, request }, info) => {
  test.setTimeout(60_000);
  const again = info.retry ? `_${info.retry + 1}` : '';
  const gm = await gmToken(request);
  await runningSystem(request, gm, GAME(`Costhold${again}`, { spends: { feature: 'focus', count: 2 } }));
  const player = { username: `e2e_spender${again}`, password: 'e2e-player-password' };
  await approvedPlayer(request, gm, player);
  await page.setViewportSize({ width: 1280, height: 900 });
  await signInAsPlayer(page, player);
  const sheetOf = async () => (await asGm(request, gm, 'get', `/api/sheets/user/${player.username}`)).data;
  await page.getByRole('button', { name: 'CHARACTER_CONTROLS', exact: true }).click();
  await page.getByRole('button', { name: 'CHARACTER_SHEET', exact: true }).click();
  await sheetTab(page, 'CHARACTER');
  await page.getByRole('group', { name: 'Pick a Class' }).getByRole('button', { name: 'MONK' }).click();
  await expect.poll(async () => (await sheetOf())._choices?.classes?.[0]?.option, { timeout: 15_000 }).toBe('monk');
  await sheetTab(page, 'ACTIONS');
  const uses = page.getByRole('region', { name: 'USES band' });
  const use = uses.getByRole('button', { name: 'Use Blow' });
  await expect(uses.getByText('SPENDS 2 FOCUS')).toBeVisible({ timeout: 15_000 });
  await use.click();
  await expect.poll(async () => (await sheetOf())._uses?.focus, { timeout: 15_000 }).toBe(2);
  await expect(use).toBeDisabled();
  await expect(use).toHaveAttribute('title', 'Only 1 FOCUS left');
  await uses.getByRole('button', { name: 'Use Smite' }).click();
  await uses.getByRole('group', { name: 'Pay for Smite' }).getByRole('button', { name: 'SLOTS · 2ND (1 LEFT)' }).click();
  await expect.poll(async () => (await sheetOf())._pools?.slots, { timeout: 15_000 }).toEqual({ 2: 1 });
  // Nothing was rolled, so the sidebar's dice are still folded away.
  await page.getByRole('button', { name: 'DICE_ROLLER', exact: true }).click();
  await page.getByRole('button', { name: 'DICE_TRAY.exe', exact: true }).click();
  await page.getByTitle('TOGGLE_HISTORY').click();
  const log = page.getByTestId('dice-history').locator('> div');
  await expect(log.filter({ hasText: /used BLOW · 2 FOCUS · 1 LEFT/ })).toHaveCount(1, { timeout: 15_000 });
  await expect(log.filter({ hasText: /used SMITE · SLOTS AT 2ND LEVEL · 0 LEFT/ })).toHaveCount(1);
});
