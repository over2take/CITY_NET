import { test, expect } from '@playwright/test';
import { signInAsPlayer, signInAsGm, gmToken, runningSystem, approvedPlayer, asGm, sheetTab, openBuilder, builderPage } from './helpers';

// Rerolls (approved mockup docs/mockups/spells-attacks-rerolls.html, parts 13 and 14, 2026-12-29). In the builder, by clicks: a die of DAMAGE
// that ROLLS AGAIN, and a save that OFFERS A REROLL. At the table: a check whose die always rolls again, both numbers in the log; and, after
// seeing it, STUBBORN: ROLL AGAIN in the dice tray, once, for its one use, and gone when they roll something else.

const GAME = (name: string, stubborn: object, more: object[] = []) => ({
  format: 1, name, core: { health: { model: 'pool' } },
  stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'grit', label: 'Grit' }] }],
  rolls: [{ id: 'save', label: 'Save', by: ['abilities'], dice: [{ count: '1', sides: 20 }], add: '@this' }],
  rests: { long_rest: { name: 'Long Rest', refills: [] } },
  items: { types: [{ id: 'weapons', label: 'WEAPONS', one: 'Weapon', columns: [{ id: 'damage', label: 'DAMAGE', kind: 'damage' }, { id: 'two_hands', label: 'TWO HANDS', kind: 'damage' }] }], list: [] },
  choices: [{ id: 'paths', one: 'Path', many: 'Paths', options: [{ id: 'bold', label: 'Bold', features: [{ id: 'stubborn', label: 'Stubborn', uses: { count: '1', refill: 'long_rest' }, ...stubborn }, ...more] }] }],
});

test('ROLLS AGAIN on DAMAGE and OFFERS A REROLL on a save, by clicks in the builder, saved as made', async ({ page, request }, info) => {
  test.setTimeout(90_000);
  const name = `Rerollmoor${info.retry ? ` ${info.retry + 1}` : ''}`;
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
  await page.getByRole('button', { name: /BOLD/ }).first().click();
  await page.getByRole('button', { name: /▸ STUBBORN/ }).click();
  await page.getByRole('button', { name: '+ CHANGE' }).click();
  await page.getByRole('button', { name: '+ CHANGE' }).click();
  const change = (n: number) => page.getByRole('group', { name: `Change ${n}`, exact: true });
  await change(1).getByRole('combobox', { name: 'Change 1: roll' }).selectOption({ label: 'DAMAGE, MELEE' });
  await change(1).getByRole('textbox', { name: 'Change 1: a die showing' }).fill('2');
  await change(1).getByRole('combobox', { name: 'Change 1: whose damage' }).selectOption({ label: 'WEAPONS: TWO HANDS' });
  await expect(change(1).getByText(/a die showing 2 or less/)).toBeVisible({ timeout: 15_000 });
  await change(2).getByRole('combobox', { name: 'Change 2: which' }).selectOption({ label: 'OFFERS A REROLL' });
  await change(2).getByRole('button', { name: 'THE BETTER ONE' }).click();
  await expect(page.getByTestId('save-status')).toHaveText(/· SAVED /, { timeout: 15_000 });
  const saved = await asGm(request, gm, 'get', `/api/systems/${id}`);
  expect(saved.problems).toEqual([]);
  expect(saved.draft.choices[0].options[0].features[0].changes).toEqual([{ damage: 'melee', again: '2', column: 'weapons.two_hands' }, { roll: 'save', offer: 'again', keep: 'better' }]);
});

test('at the table: a die that rolls again says both numbers, and ROLL AGAIN after seeing it is theirs once', async ({ page, request }, info) => {
  test.setTimeout(90_000);
  const again = info.retry ? `_${info.retry + 1}` : '';
  const gm = await gmToken(request);
  const LUCKY = { id: 'lucky', label: 'Lucky', changes: [{ roll: 'save', again: '20' }] };
  const system = await runningSystem(request, gm, GAME(`Rerollhold${again}`, { changes: [{ roll: 'save', offer: 'again' }] }, [LUCKY]));
  const player = { username: `e2e_reroller${again}`, password: 'e2e-player-password' };
  await approvedPlayer(request, gm, player);
  await page.setViewportSize({ width: 1280, height: 900 });
  await signInAsPlayer(page, player);
  await page.getByRole('button', { name: 'CHARACTER_CONTROLS', exact: true }).click();
  await page.getByRole('button', { name: 'CHARACTER_SHEET', exact: true }).click();
  await sheetTab(page, 'CHARACTER');
  await page.getByRole('group', { name: 'Pick a Path' }).getByRole('button', { name: 'BOLD' }).click();
  await expect(page.getByText(/ROLL AGAIN, AFTER SEEING IT, ON SAVE/i).first()).toBeVisible({ timeout: 15_000 });
  await asGm(request, gm, 'put', `/api/sheets/user/${player.username}`, { system, fields: { grit: 7 } });
  await sheetTab(page, 'STATS');
  const roll = page.getByRole('button', { name: 'Roll Save' }).first();
  await roll.click();
  const offered = page.getByRole('group', { name: 'After seeing it' });
  await expect(offered.getByRole('button')).toHaveText(['STUBBORN: ROLL AGAIN · 1 LEFT'], { timeout: 15_000 });
  if (!(await page.getByTestId('dice-history').isVisible())) await page.getByTitle('TOGGLE_HISTORY').click();
  const log = page.getByTestId('dice-history').locator('> div');
  await expect(log.filter({ hasText: /rolled Save \(Grit\) \[\d+ → \d+ \+ 7 = \d+\]/ })).toHaveCount(1, { timeout: 15_000 });
  await offered.getByRole('button').click();
  await expect(log.filter({ hasText: /rolled again, STUBBORN: Save \(Grit\) \[\d+ → \d+ \+ 7 = \d+\] .*0 LEFT/ })).toHaveCount(1, { timeout: 15_000 });
  await expect(offered).toHaveCount(0);
  await expect.poll(async () => (await asGm(request, gm, 'get', `/api/sheets/user/${player.username}`)).data._uses, { timeout: 15_000 }).toEqual({ stubborn: 1 });
});
