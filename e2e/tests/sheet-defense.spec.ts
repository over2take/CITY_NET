import { test, expect } from '@playwright/test';
import { signInAsPlayer, signInAsGm, openBuilder, builderPage, gmToken, runningSystem, approvedPlayer, asGm, clearMap, openNpc } from './helpers';

// What an attack must beat, FROM THE SHEET (approved mockup docs/mockups/hits-and-defense.html, section 2, 2026-12-28). In the builder, by
// clicks: FROM THE SHEET, a formula, and a stat against ranged attacks, saved as made. At the table: a player's token has what their sheet
// comes to and follows it as they type a stat, theirs only to read; the GM types over an NPC's in ID.EXE, sees how far it is from the
// sheet's, and goes BACK TO THE SHEET'S.

const GAME = (name: string, more: object = {}) => ({
  format: 1, name, core: { health: { model: 'pool' } },
  stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'agility', label: 'Agility' }] }],
  derived: [{ id: 'guard', label: 'Guard', formula: '10 + @agility' }], ...more,
});

test('WHAT AN ATTACK MUST BEAT on DAMAGE TYPES: made by clicks, saved as made', async ({ page, request }, info) => {
  test.setTimeout(180_000);
  const name = `Guardfall${info.retry ? ` ${info.retry + 1}` : ''}`;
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
  await builderPage(page, 'DAMAGE TYPES');
  const panel = page.getByRole('region', { name: 'What an attack must beat' });
  const words = panel.getByRole('status', { name: 'What an attack must beat in words' });
  await expect(words).toHaveText('As today: typed on each token, or in the box on its sheet.');
  await panel.getByRole('button', { name: 'FROM THE SHEET' }).click();
  await panel.getByRole('combobox', { name: 'IT IS' }).selectOption({ label: 'GUARD' });
  await panel.getByRole('combobox', { name: 'AGAINST RANGED' }).selectOption({ label: 'AGILITY' });
  await expect(words).toHaveText('Each token with a sheet has what this comes to on it, and follows it. A token with no sheet keeps the number typed on it.');
  await expect(page.getByTestId('save-status')).toHaveText(/· SAVED /, { timeout: 15_000 });
  const saved = await asGm(request, gm, 'get', `/api/systems/${id}`);
  expect(saved.problems).toEqual([]);
  expect(saved.draft.damage).toEqual({ defense: { is: 'guard', ranged: 'agility' } });
});

test('at the table: a token follows its sheet, the GM types over it and goes back to the sheet\'s', async ({ browser, page, request }, info) => {
  test.setTimeout(180_000);
  const again = info.retry ? `_${info.retry + 1}` : '';
  const gm = await gmToken(request);
  await clearMap(request, gm);
  await runningSystem(request, gm, GAME(`Wardenhold${again}`, { damage: { defense: { is: 'guard' } } }));
  const player = { username: `e2e_guard${again}`, password: 'e2e-player-password' };
  await approvedPlayer(request, gm, player);
  await asGm(request, gm, 'post', '/api/locations', {
    name: player.username, description: '', shape: 'rhombus', owner: player.username, x: 0, y: 0, z: 0, width: 1, height: 1, depth: 1, hp_current: 20, hp_max: 20, hp_temp: 0, battle_map_id: -1, floor_index: -1,
  });
  const ogre = `Ogre Guard${again}`;
  const npc = (await asGm(request, gm, 'post', '/api/locations', { name: ogre, description: 'An NPC', shape: 'friendly_rhombus', x: 20, y: 0, z: 0, width: 1, height: 1, depth: 1, hp_current: 20, hp_max: 20, hp_temp: 0 })).data[0].id as number;
  const sheet = await asGm(request, gm, 'post', '/api/sheets/npcs', { npc_label: ogre, data: { name: ogre, agility: 1 } });
  await asGm(request, gm, 'post', `/api/sheets/npcs/${sheet.id}/link`, { location_id: npc });
  type Row = { id: number; owner?: string; shape?: string; melee_ac: number };
  const guard = async (which: (l: Row) => boolean) => (await asGm(request, gm, 'get', '/api/locations') as Row[]).find(which)?.melee_ac;
  const theirs = (l: Row) => l.shape === 'rhombus' && l.owner === player.username;

  // The player's: read on their sheet, following the stat they type.
  const context = await browser.newContext({ baseURL: info.project.use.baseURL });
  const mine = await context.newPage();
  await signInAsPlayer(mine, player);
  await mine.getByRole('button', { name: 'CHARACTER_CONTROLS', exact: true }).click();
  await mine.getByRole('button', { name: 'CHARACTER_SHEET', exact: true }).click();
  await expect(mine.getByRole('group', { name: 'Vitals' })).toBeVisible({ timeout: 15_000 });
  await mine.getByLabel('Agility', { exact: true }).first().fill('4');
  await mine.keyboard.press('Tab');
  await expect(mine.getByRole('note', { name: 'AC 14' })).toBeVisible({ timeout: 15_000 });
  await expect(mine.getByRole('button', { name: 'AC 14' })).toHaveCount(0);
  await expect.poll(() => guard(theirs), { timeout: 15_000 }).toBe(14);
  await context.close();

  // The Ogre's: 11 off its sheet; the GM types 13.
  await page.setViewportSize({ width: 1280, height: 900 });
  await signInAsGm(page);
  await openNpc(page, ogre);
  await page.getByRole('tab', { name: /HEALTH/ }).click();
  const its = page.locator('.win95-window').filter({ hasText: `ID.EXE · ${ogre}` }).first();
  await expect(its.getByText('ON THE SHEET', { exact: true })).toBeVisible({ timeout: 15_000 });
  await expect.poll(() => guard((l) => l.id === npc)).toBe(11);
  await its.getByRole('button', { name: 'EDIT_AC' }).click();
  await its.getByLabel('Melee AC').fill('13');
  await its.getByRole('button', { name: 'SAVE', exact: true }).click();
  await expect(its.getByText('+2 BY THE GM')).toBeVisible({ timeout: 15_000 });
  // It still moves with the sheet, 2 over it.
  await asGm(request, gm, 'put', `/api/sheets/npcs/${sheet.id}`, { fields: { agility: 3 } });
  await expect.poll(() => guard((l) => l.id === npc), { timeout: 15_000 }).toBe(15);
  await its.getByRole('button', { name: 'BACK TO THE SHEET\'S' }).click();
  await expect(its.getByText('+2 BY THE GM')).toHaveCount(0, { timeout: 15_000 });
  await expect.poll(() => guard((l) => l.id === npc), { timeout: 15_000 }).toBe(13);
});
