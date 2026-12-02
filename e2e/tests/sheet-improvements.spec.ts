import { test, expect } from '@playwright/test';
import { signInAsPlayer, gmToken, asGm, runningSystem, approvedPlayer, sheetTab } from './helpers';

// Improvements at the table (8L3; approved mockup docs/mockups/feature-at-levels.html, 2026-12-02). ABILITY SCORE IMPROVEMENT,
// made once on LEVELS and placed on the Soldier at 2 and 3: LEVEL UP asks for each time (SOLDIER 2 · 1 OF 2, then 3 · 2 OF 2),
// each spent on its own, and the sheet keeps each on its own line (· LV 2, · LV 3) with what it was spent on, NEXT naming the one to come. TALENT, ONE FOR
// ALL at character level 1: under IMPROVEMENTS, every character's, its Feat picked under it on the sheet.

test('an improvement asked for at each of its levels, each its own line; one for all picked under it (8L3)', async ({ browser, request }, info) => {
  test.setTimeout(150_000);
  const again = info.retry ? `_${info.retry + 1}` : '';
  const gm = await gmToken(request);
  await runningSystem(request, gm, {
    format: 1, name: `Improvefall${again}`, core: { health: { model: 'pool' }, advancement: ['levels'] },
    stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'might', label: 'Might' }, { id: 'wits', label: 'Wits' }] }],
    levels: { top: 5, first: 100, ranges: [{ to: 5, x: 2 }], improvements: [
      { id: 'asi', label: 'Ability Score Improvement', increase: { points: 2, stats: 'abilities', cap: 20 } },
      { id: 'talent', label: 'Talent', choice: 'feats', on: 'all', at: [1] },
    ] },
    choices: [
      { id: 'classes', one: 'Class', many: 'Classes', levelled: true, options: [{ id: 'soldier', label: 'Soldier', improvements: { asi: [2, 3] } }] },
      { id: 'feats', one: 'Feat', many: 'Feats', picked: 'features', options: [{ id: 'tough', label: 'Tough' }, { id: 'quick', label: 'Quick' }] },
    ],
  });
  const player = { username: `e2e_improver${again}`, password: 'e2e-player-password' };
  await approvedPlayer(request, gm, player);
  const sheetOf = async () => (await asGm(request, gm, 'get', `/api/sheets/user/${player.username}`)).data;

  const context = await browser.newContext({ baseURL: info.project.use.baseURL });
  const mine = await context.newPage();
  await signInAsPlayer(mine, player);
  await mine.getByRole('button', { name: 'CHARACTER_CONTROLS', exact: true }).click();
  await mine.getByRole('button', { name: 'CHARACTER_SHEET', exact: true }).click();
  await mine.getByLabel('Might', { exact: true }).fill('14');
  await expect.poll(async () => (await sheetOf()).might, { timeout: 15_000 }).toBe(14);
  await sheetTab(mine, 'CHARACTER');
  await mine.getByRole('group', { name: 'Pick a Class' }).getByRole('button', { name: 'SOLDIER' }).click();
  const soldier = mine.getByRole('region', { name: 'Classes' }).getByRole('group', { name: 'Soldier' });
  await expect(soldier.getByText('NEXT · LV 2: Ability Score Improvement')).toBeVisible({ timeout: 15_000 });

  // TALENT, every character's at level 1: under IMPROVEMENTS, LEVEL, a Feat picked under it.
  const level = mine.getByRole('region', { name: 'Improvements' }).getByRole('group', { name: 'Level' });
  await expect(level.getByText('· LV 1')).toBeVisible();
  await level.getByRole('button', { name: 'TOUGH' }).click();
  await expect.poll(async () => (await sheetOf())._choices?.feats, { timeout: 15_000 }).toEqual([{ option: 'tough', from: 'talent@1' }]);

  // Level 2: the first time, SOLDIER 2 · 1 OF 2, its points spent.
  await asGm(request, gm, 'put', `/api/sheets/user/${player.username}`, { fields: { _xp: 100 } });
  await mine.getByRole('button', { name: 'LEVEL UP READY' }).click();
  await mine.getByRole('button', { name: 'NEXT', exact: true }).click();
  let spend = mine.getByRole('group', { name: 'Spend Ability Score Improvement' });
  await expect(spend.getByText('· Soldier 2 · 1 OF 2')).toBeVisible();
  await spend.getByRole('button', { name: 'More Might' }).click();
  await spend.getByRole('button', { name: 'More Might' }).click();
  await mine.getByRole('button', { name: 'FINISH', exact: true }).click();
  await expect.poll(async () => (await sheetOf())._increases, { timeout: 15_000 }).toEqual({ 'asi@soldier@2': { might: 2 } });
  await expect(soldier.getByText('NEXT · LV 3: Ability Score Improvement')).toBeVisible({ timeout: 15_000 });

  // Level 3: the second time, 2 OF 2, spent on its own.
  await asGm(request, gm, 'put', `/api/sheets/user/${player.username}`, { fields: { _xp: 300 } });
  await mine.getByRole('button', { name: 'LEVEL UP READY' }).click();
  await mine.getByRole('button', { name: 'NEXT', exact: true }).click();
  spend = mine.getByRole('group', { name: 'Spend Ability Score Improvement' });
  await expect(spend.getByText('· Soldier 3 · 2 OF 2')).toBeVisible();
  await spend.getByRole('button', { name: 'More Wits' }).click();
  await spend.getByRole('button', { name: 'More Might' }).click();
  await mine.getByRole('button', { name: 'FINISH', exact: true }).click();
  await expect.poll(async () => (await sheetOf())._increases, { timeout: 15_000 })
    .toEqual({ 'asi@soldier@2': { might: 2 }, 'asi@soldier@3': { might: 1, wits: 1 } });

  // On the sheet, each time its own line, named by its level; nothing more to come.
  await expect(soldier.getByText('· LV 2')).toBeVisible({ timeout: 15_000 });
  await expect(soldier.getByText('· LV 3')).toBeVisible();
  await expect(soldier.getByText('SPENT · +2 MIGHT')).toBeVisible();
  await expect(soldier.getByText('SPENT · +1 MIGHT, +1 WITS')).toBeVisible();
  await expect(soldier.getByText(/^NEXT ·/)).toHaveCount(0);
  await sheetTab(mine, 'STATS');
  await expect(mine.getByTitle('14 → 17 (Ability Score Improvement +2, Ability Score Improvement +1)')).toBeVisible({ timeout: 15_000 });
  await context.close();
});
