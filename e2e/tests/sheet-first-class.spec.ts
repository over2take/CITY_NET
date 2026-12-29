import { test, expect } from '@playwright/test';
import { signInAsPlayer, signInAsGm, gmToken, runningSystem, approvedPlayer, asGm, sheetTab, openBuilder, builderPage } from './helpers';

// What only a first class gives, and which of a list a feature offers (approved mockup docs/mockups/features-and-dice.html, 2026-12-28, part 5).
// In the builder, by clicks; then a character with two classes.

const SKILLS = { id: 'skills', one: 'Skill', many: 'Skills', picked: 'features', options: ['Climb', 'Swim', 'Lore'].map((label) => ({ id: label.toLowerCase(), label })) };
const GAME = (name: string, knight: object[], more: object = {}) => ({
  format: 1, name, stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'grit', label: 'Grit' }] }],
  choices: [{ id: 'classes', one: 'Class', many: 'Classes', levelled: true, again: true, options: [{ id: 'knight', label: 'Knight', features: knight },
    { id: 'thief', label: 'Thief', features: [{ id: 'gloves', label: 'Gloves', first: true }, { id: 'quick', label: 'Quick Hands' }] }] }, SKILLS], ...more,
});

test('ONLY FOR THEIR FIRST CLASS and ONLY, by clicks, saved as made', async ({ page, request }, info) => {
  test.setTimeout(60_000);
  const name = `Firstmoor${info.retry ? ` ${info.retry + 1}` : ''}`;
  const gm = await gmToken(request);
  const id = await runningSystem(request, gm, GAME(name, [{ id: 'schooling', label: 'Schooling', choice: 'skills' }]));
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
  await page.getByRole('button', { name: /KNIGHT/ }).first().click();
  await page.getByRole('button', { name: /▸ SCHOOLING/ }).click();
  await page.getByRole('switch', { name: 'ONLY FOR THEIR FIRST CLASS', exact: true }).click();
  const only = page.getByRole('group', { name: 'Only', exact: true });
  await only.getByRole('button', { name: '+ OPTION' }).click();
  await only.getByRole('button', { name: 'SWIM', exact: true }).click();
  await only.getByRole('button', { name: 'LORE', exact: true }).click();
  await expect(page.getByTestId('save-status')).toHaveText(/· SAVED /, { timeout: 15_000 });
  const saved = await asGm(request, gm, 'get', `/api/systems/${id}`);
  expect(saved.problems).toEqual([]);
  expect(saved.draft.choices[0].options[0].features[0]).toEqual({ id: 'schooling', label: 'Schooling', choice: 'skills', first: true, only: ['swim', 'lore'] });
});

test('at the table: a second class without what is for the first, and only the skills offered', async ({ page, request }, info) => {
  test.setTimeout(60_000);
  const again = info.retry ? `_${info.retry + 1}` : '';
  const gm = await gmToken(request);
  await runningSystem(request, gm, GAME(`Firsthold${again}`, [{ id: 'schooling', label: 'Schooling', choice: 'skills', first: true, only: ['swim', 'lore'] }]));
  const player = { username: `e2e_squire${again}`, password: 'e2e-player-password' };
  await approvedPlayer(request, gm, player);
  await page.setViewportSize({ width: 1280, height: 900 });
  await signInAsPlayer(page, player);
  await page.getByRole('button', { name: 'CHARACTER_CONTROLS', exact: true }).click();
  await page.getByRole('button', { name: 'CHARACTER_SHEET', exact: true }).click();
  await sheetTab(page, 'CHARACTER');
  await page.getByRole('group', { name: 'Pick a Class' }).getByRole('button', { name: 'KNIGHT' }).click();
  const skill = page.getByRole('group', { name: 'Pick a Skill' });
  await expect(skill.getByRole('button', { name: 'SWIM' })).toBeVisible({ timeout: 15_000 });
  await expect(skill.getByRole('button', { name: 'CLIMB' })).toHaveCount(0);
  await skill.getByRole('button', { name: 'LORE' }).click();
  await page.getByRole('group', { name: 'Pick a Class' }).getByRole('button', { name: 'THIEF' }).click();
  // The Thief's own, and not the Gloves a first Thief has.
  await expect(page.getByText('Quick Hands').first()).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText('Gloves')).toHaveCount(0);
});
