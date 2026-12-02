import { test, expect } from '@playwright/test';
import { signInAsGm, signInAsPlayer, openBuilder, builderPage, gmToken, asGm, runningSystem, approvedPlayer, sheetTab } from './helpers';

// TURN INTO AN IMPROVEMENT (8L4; approved mockup docs/mockups/feature-at-levels.html, section 2B). A system made before
// improvements, the Soldier's Ability Score Improvement a copy at 2 and at 3; a character has spent the points at 2 and taken
// Tough in place of them at 3. The GM turns the copies into one improvement by clicks on CHOICES and publishes: the character
// keeps both, each now a time of the improvement on the sheet (· LV 2 SPENT · +2 MIGHT, · LV 3 with Tough under it).

test('copies turned into an improvement and published: a character keeps what they spent and picked (8L4)', async ({ page, browser, request }, info) => {
  test.setTimeout(150_000);
  const again = info.retry ? `_${info.retry + 1}` : '';
  const name = `Copyfall${again}`;
  const gm = await gmToken(request);
  const INC = { points: 2, stats: 'abilities', cap: 20, instead: 'feats' };
  const id = await runningSystem(request, gm, {
    format: 1, name, core: { health: { model: 'pool' }, advancement: ['levels'] },
    stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'might', label: 'Might' }, { id: 'wits', label: 'Wits' }] }],
    levels: { top: 5, first: 100, ranges: [{ to: 5, x: 2 }] },
    choices: [
      { id: 'classes', one: 'Class', many: 'Classes', levelled: true, options: [{ id: 'soldier', label: 'Soldier', features: [
        { id: 'asi', label: 'Ability Score Improvement', at: 2, increase: INC },
        { id: 'asi_3', label: 'Ability Score Improvement', at: 3, increase: INC },
      ] }] },
      { id: 'feats', one: 'Feat', many: 'Feats', picked: 'features', options: [{ id: 'tough', label: 'Tough' }, { id: 'quick', label: 'Quick' }] },
    ],
  });
  const player = { username: `e2e_copier${again}`, password: 'e2e-player-password' };
  await approvedPlayer(request, gm, player);
  // Signed in, so their sheet is there.
  // Their sheet made as they open it, Might typed.
  const first = await browser.newContext({ baseURL: info.project.use.baseURL });
  const opening = await first.newPage();
  await signInAsPlayer(opening, player);
  await opening.getByRole('button', { name: 'CHARACTER_CONTROLS', exact: true }).click();
  await opening.getByRole('button', { name: 'CHARACTER_SHEET', exact: true }).click();
  await opening.getByLabel('Might', { exact: true }).fill('14');
  await expect.poll(async () => (await asGm(request, gm, 'get', `/api/sheets/user/${player.username}`)).data.might, { timeout: 15_000 }).toBe(14);
  await first.close();
  // The character as it was: Soldier 3, the points at 2 spent on Might, Tough taken at 3.
  await asGm(request, gm, 'put', `/api/sheets/user/${player.username}`, { fields: {
    _xp: 300, _choices: { classes: [{ option: 'soldier', level: 3 }], feats: [{ option: 'tough', from: 'asi_3' }] }, _increases: { asi: { might: 2 } },
  } });

  // The GM turns the copies by clicks.
  await signInAsGm(page);
  await openBuilder(page);
  const card = page.getByTestId(/^system-/).filter({ hasText: name.toUpperCase() });
  // The running system may be open in the builder already.
  await expect(card).toBeVisible();
  if (!(await card.getByText('OPEN NOW', { exact: true }).first().isVisible())) {
    if (!(await card.getByRole('button', { name: 'OPEN', exact: true }).isVisible())) await card.getByRole('button').first().click();
    await card.getByRole('button', { name: 'OPEN', exact: true }).click();
  }
  await builderPage(page, 'CHOICES');
  const soldier = page.getByRole('region', { name: 'Soldier option' });
  await soldier.getByRole('button', { name: /ABILITY SCORE IMPROVEMENT/ }).first().click();
  await soldier.getByRole('button', { name: 'TURN INTO AN IMPROVEMENT' }).click();
  const asking = soldier.getByRole('group', { name: 'Turn Ability Score Improvement into an improvement' });
  await expect(asking.getByText('2 copies of Ability Score Improvement, the same increase: SOLDIER 2 3.')).toBeVisible();
  await asking.getByRole('button', { name: 'TURN THEM' }).click();
  await expect(soldier.getByRole('status')).toHaveText('At Soldier levels 2 and 3: 2 times by level 5.');
  await expect(page.getByTestId('save-status')).toHaveText(/· SAVED /, { timeout: 15_000 });
  const saved = await asGm(request, gm, 'get', `/api/systems/${id}`);
  expect(saved.problems).toEqual([]);
  expect(saved.draft.levels.improvements).toEqual([{ id: 'ability_score_improvement', label: 'Ability Score Improvement', increase: INC, was: { soldier: { 2: 'asi', 3: 'asi_3' } } }]);
  await asGm(request, gm, 'post', `/api/systems/${id}/publish`);

  // The player, signed in again: both kept, each now a time of the improvement.
  const context = await browser.newContext({ baseURL: info.project.use.baseURL });
  const mine = await context.newPage();
  await signInAsPlayer(mine, player);
  await mine.getByRole('button', { name: 'CHARACTER_CONTROLS', exact: true }).click();
  await mine.getByRole('button', { name: 'CHARACTER_SHEET', exact: true }).click();
  await sheetTab(mine, 'CHARACTER');
  const held = mine.getByRole('region', { name: 'Classes' }).getByRole('group', { name: 'Soldier' });
  await expect(held.getByText('· LV 2')).toBeVisible({ timeout: 15_000 });
  await expect(held.getByText('SPENT · +2 MIGHT')).toBeVisible();
  await expect(held.getByText('· LV 3')).toBeVisible();
  await expect(held.getByRole('group', { name: 'Tough' })).toBeVisible();
  await sheetTab(mine, 'STATS');
  await expect(mine.getByTitle('14 → 16 (Ability Score Improvement +2)')).toBeVisible({ timeout: 15_000 });
  await context.close();
});
