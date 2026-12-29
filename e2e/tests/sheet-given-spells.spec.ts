import { test, expect } from '@playwright/test';
import { signInAsPlayer, signInAsGm, gmToken, runningSystem, approvedPlayer, asGm, sheetTab, openBuilder, builderPage } from './helpers';

// Spells a feature gives by name, cast with ITS OWN, and a class's MODIFIER as @cast_mod (approved mockup docs/mockups/features-and-dice.html,
// 2026-12-28, part 4). In the builder, by clicks; then at the table: the spells are in the book, ready, and roll with whose they are.

const GAME = (name: string, given: object[]) => ({
  format: 1, name, core: { health: { model: 'pool' } }, stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'might', label: 'Might' }, { id: 'charm', label: 'Charm' }] }],
  choices: [{ id: 'classes', one: 'Class', many: 'Classes', levelled: true, options: [{ id: 'warden', label: 'Warden', features: [
    { id: 'rites', label: 'Rites', pool: { name: 'RITES', shape: 'level', levels: { 1: '2' }, hit: '1d20 + @might', dc: '8', mod: '13' } }, ...given] }] }],
  items: { types: [{ id: 'spells', label: 'SPELLS', one: 'Spell', cast: 'pools', on_sheet: 'usable', columns: [{ id: 'level', label: 'LEVEL', kind: 'number' }, { id: 'damage', label: 'DAMAGE', kind: 'damage' }] }],
    list: ['Spark', 'Glimmer'].map((label) => ({ id: label.toLowerCase(), label, type: 'spells', values: { level: 0, damage: '1d4 + @cast_mod' } })) },
});

test('THESE SPELLS, ITS OWN and a MODIFIER, by clicks, saved as made', async ({ page, request }, info) => {
  test.setTimeout(60_000);
  const name = `Ritewold${info.retry ? ` ${info.retry + 1}` : ''}`;
  const gm = await gmToken(request);
  const id = await runningSystem(request, gm, GAME(name, [{ id: 'gifts', label: 'Gifts' }]));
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
  await page.getByRole('button', { name: /WARDEN/ }).first().click();
  await page.getByRole('button', { name: /▸ GIFTS/ }).click();
  await page.getByRole('switch', { name: 'TEACHES SPELLS', exact: true }).click();
  const learns = page.getByRole('group', { name: 'Learns spells' });
  await learns.getByRole('button', { name: 'THESE SPELLS' }).click();
  await learns.getByRole('button', { name: '+ SPELL' }).click();
  await learns.getByRole('searchbox', { name: 'Find a spell' }).fill('glim');
  await learns.getByRole('button', { name: 'GLIMMER', exact: true }).click();
  await learns.getByRole('button', { name: 'ITS OWN', exact: true }).click();
  await learns.getByRole('textbox', { name: 'Its own modifier' }).fill('@charm');
  await expect(learns.getByRole('note', { name: 'What it teaches' })).toHaveText('Gives GLIMMER: always ready, not counted. Cast with its own MODIFIER.');
  await expect(page.getByTestId('save-status')).toHaveText(/· SAVED /, { timeout: 15_000 });
  const saved = await asGm(request, gm, 'get', `/api/systems/${id}`);
  expect(saved.problems).toEqual([]);
  expect(saved.draft.choices[0].options[0].features.find((f: { id: string }) => f.id === 'gifts').learns).toEqual({ these: ['glimmer'], with: { mod: '@charm' } });
});

test('at the table: in the book and ready, each rolling with whose it is', async ({ page, request }, info) => {
  test.setTimeout(60_000);
  const again = info.retry ? `_${info.retry + 1}` : '';
  const gm = await gmToken(request);
  await runningSystem(request, gm, GAME(`Ritehold${again}`, [
    { id: 'oath', label: 'Oath', learns: { these: ['spark'] } }, { id: 'gifts', label: 'Gifts', learns: { these: ['glimmer'], with: { mod: '15' } } }]));
  const player = { username: `e2e_warden${again}`, password: 'e2e-player-password' };
  await approvedPlayer(request, gm, player);
  await page.setViewportSize({ width: 1280, height: 900 });
  await signInAsPlayer(page, player);
  await page.getByRole('button', { name: 'CHARACTER_CONTROLS', exact: true }).click();
  await page.getByRole('button', { name: 'CHARACTER_SHEET', exact: true }).click();
  await sheetTab(page, 'CHARACTER');
  await page.getByRole('group', { name: 'Pick a Class' }).getByRole('button', { name: 'WARDEN' }).click();
  await expect(page.getByRole('status', { name: 'Gifts: learned' })).toHaveText('GIVES GLIMMER · ALWAYS PREPARED', { timeout: 15_000 });
  await sheetTab(page, 'ACTIONS');
  // The class's MODIFIER, 13; the gift's own, 15.
  const roll = (name: string) => page.getByRole('button', { name: `Roll ${name} DAMAGE` });
  await expect(roll('Spark')).toContainText('1d4+13', { timeout: 15_000 });
  await expect(roll('Glimmer')).toContainText('1d4+15');
  await roll('Glimmer').click();
  const toggle = page.getByTitle('TOGGLE_HISTORY');
  await expect(toggle).toBeVisible({ timeout: 15_000 });
  const log = page.getByTestId('dice-history');
  if (!(await log.isVisible())) await toggle.click();
  await expect(log.getByText(/rolled Glimmer DAMAGE 1d4 \+ 15 \[\d \+ 15 = 1[6-9]\]/)).toHaveCount(1, { timeout: 15_000 });
});
