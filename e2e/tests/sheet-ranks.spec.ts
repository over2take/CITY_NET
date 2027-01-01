import { test, expect } from '@playwright/test';
import { signInAsPlayer, gmToken, asGm, runningSystem, approvedPlayer, sheetTab } from './helpers';

// A ranked stat on the sheet (7f1c1; approved mockup docs/mockups/ranks-and-xp.html, 2026-11-12): the player picks
// Athletics' rank by name, its worth shows beside it, and a formula reading it follows; the server keeps the step and
// works the worth out.

test('a rank picked on the sheet: its worth beside it, a formula reading it, the step kept (7f1c1)', async ({ browser, request }, info) => {
  test.setTimeout(120_000);
  const again = info.retry ? `_${info.retry + 1}` : '';
  const gm = await gmToken(request);
  await runningSystem(request, gm, {
    format: 1, name: `Rankhold${again}`, core: { health: { model: 'pool' } },
    stats: [
      { id: 'basics', label: 'BASICS', stats: [{ id: 'level', label: 'Level' }] },
      { id: 'skills', label: 'SKILLS', stats: [{ id: 'athletics', label: 'Athletics', rank: 'proficiency' }] },
    ],
    ranks: [{ id: 'proficiency', label: 'PROFICIENCY', list: [{ name: 'UNTRAINED', worth: '0' }, { name: 'TRAINED', worth: '2 + @level' }, { name: 'EXPERT', worth: '4 + @level' }] }],
    derived: [{ id: 'climb', label: 'Climb', formula: '@athletics + 1' }],
  });
  const player = { username: `e2e_ranked${again}`, password: 'e2e-player-password' };
  await approvedPlayer(request, gm, player);
  const sheetOf = async () => (await asGm(request, gm, 'get', `/api/sheets/user/${player.username}`)).data;

  const context = await browser.newContext({ baseURL: info.project.use.baseURL });
  const mine = await context.newPage();
  await signInAsPlayer(mine, player);
  await mine.getByRole('button', { name: 'CHARACTER_CONTROLS', exact: true }).click();
  await mine.getByRole('button', { name: 'CHARACTER_SHEET', exact: true }).click();
  await mine.getByLabel('Level', { exact: true }).fill('3');
  await expect.poll(async () => (await sheetOf()).level, { timeout: 15_000 }).toBe(3);

  // The picker: the lowest to start, worth 0; EXPERT picked, worth 4 + 3.
  const athletics = mine.getByRole('combobox', { name: 'Athletics', exact: true });
  await expect(athletics.locator('option')).toHaveText(['UNTRAINED', 'TRAINED', 'EXPERT']);
  await athletics.selectOption({ label: 'EXPERT' });
  await expect(mine.getByTestId('worth-athletics')).toHaveText('= 7', { timeout: 15_000 });
  await expect.poll(async () => { const d = await sheetOf(); return [d.athletics_rank, d.athletics, d.climb]; }, { timeout: 15_000 }).toEqual(['2', 7, 8]);
  // The formula reading it, on the sheet.
  await expect(mine.getByLabel('Climb', { exact: true })).toHaveValue('8', { timeout: 15_000 });
  await context.close();
});

// Found by looking (2026-12-28): a bonus lay over a long name, a rank was cut to its first letters, a raised one read as its step's number.
test('ranks and long names in the boxes: a raised rank by its name, each in full, no bonus over a name, a long line inside its card (2026-12-28)', async ({ browser, request }, info) => {
  test.setTimeout(120_000);
  const again = info.retry ? `_${info.retry + 1}` : '';
  const gm = await gmToken(request);
  const abilities = [['str', 'Strength'], ['dex', 'Dexterity'], ['con', 'Constitution'], ['int', 'Intelligence'], ['wis', 'Wisdom'], ['cha', 'Charisma']];
  await runningSystem(request, gm, {
    format: 1, name: `Longname${again}`, core: { health: { model: 'pool' } },
    stats: [
      { id: 'abilities', label: 'ABILITIES', stats: abilities.map(([id, label]) => ({ id, label })) },
      { id: 'saves', label: 'SAVES', stats: abilities.slice(0, 5).map(([id, label]) => ({ id: `${id}_save`, label: `${label} save`, rank: 'training' })) },
    ],
    ranks: [{ id: 'training', label: 'TRAINING', list: [{ name: 'NOT TRAINED', worth: '0' }, { name: 'PROFICIENT', worth: '2' }] }],
    choices: [{ id: 'kin', one: 'Kin', many: 'Kin', options: [{ id: 'many_gifts', label: 'Many Gifts', features: [
      { id: 'gifted', label: 'Gifted', modifiers: [...abilities.map(([id]) => ({ target: id, amount: '1' })), { target: 'con_save', amount: '1' }] }] }] }],
  });
  const player = { username: `e2e_longname${again}`, password: 'e2e-player-password' };
  await approvedPlayer(request, gm, player);
  const context = await browser.newContext({ baseURL: info.project.use.baseURL });
  const mine = await context.newPage();
  await signInAsPlayer(mine, player);
  await mine.getByRole('button', { name: 'CHARACTER_CONTROLS', exact: true }).click();
  await mine.getByRole('button', { name: 'CHARACTER_SHEET', exact: true }).click();
  await mine.getByLabel('Constitution', { exact: true }).fill('13');
  await expect.poll(async () => (await asGm(request, gm, 'get', `/api/sheets/user/${player.username}`)).data.con, { timeout: 15_000 }).toBe(13);
  await sheetTab(mine, 'CHARACTER');
  await mine.getByRole('group', { name: 'Pick a Kin' }).getByRole('button', { name: 'MANY GIFTS' }).click();
  // A feature raising many: its line stays inside its card.
  const line = mine.getByText(/\+ STRENGTH, DEXTERITY, CONSTITUTION/);
  await expect(line).toBeVisible({ timeout: 15_000 });
  expect(await line.evaluate((el) => el.getBoundingClientRect().right - el.parentElement!.getBoundingClientRect().right)).toBeLessThanOrEqual(1);
  await sheetTab(mine, 'STATS');

  await expect(mine.getByTitle('NOT TRAINED → PROFICIENT (Gifted +1)')).toHaveText('PROFICIENT', { timeout: 15_000 });
  await expect(mine.getByTitle('13 → 14 (Gifted +1)')).toHaveText('14');
  /** What lies over its neighbor, reaches out of its box, or is a rank its picker has no room for. */
  const wrong = () => mine.locator('.win95-content').first().evaluate((w) => {
    const out: string[] = [];
    for (const badge of w.querySelectorAll('span[title*="→"]')) {
      const b = badge.getBoundingClientRect(); const box = badge.parentElement!.parentElement!.getBoundingClientRect();
      const words = document.createRange(); words.selectNodeContents(badge.previousElementSibling!); const n = words.getBoundingClientRect();
      if (Math.min(b.right, n.right) - Math.max(b.left, n.left) > 1 && Math.min(b.bottom, n.bottom) - Math.max(b.top, n.top) > 1) out.push(`over ${badge.previousElementSibling!.textContent}`);
      if (b.right > box.right + 1 || b.left < box.left - 1 || n.right > box.right + 1 || n.left < box.left - 1) out.push(`out of its box: ${badge.previousElementSibling!.textContent}`);
    }
    const pen = document.createElement('canvas').getContext('2d')!;
    for (const s of w.querySelectorAll<HTMLSelectElement>('select[aria-label$=" save"]')) {
      const css = getComputedStyle(s); pen.font = `${css.fontWeight} ${css.fontSize} ${css.fontFamily}`;
      if (s.clientWidth < pen.measureText(s.selectedOptions[0].text).width) out.push(`no room: ${s.getAttribute('aria-label')}`);
    }
    return out;
  });
  expect(await mine.locator('.win95-content').first().locator('span[title*="→"]').count()).toBeGreaterThanOrEqual(7);
  expect(await wrong()).toEqual([]);
  await context.close();
});

// Found in a real game's file (2026-12-29): a ranked stat's box had no ROLL, on STATS or ACTIONS.
test('a ranked stat rolls from its box, with its rank in the total (2026-12-29)', async ({ page, request }, info) => {
  test.setTimeout(60_000);
  const again = info.retry ? `_${info.retry + 1}` : '';
  const gm = await gmToken(request);
  await runningSystem(request, gm, {
    format: 1, name: `Rankroll${again}`, core: { health: { model: 'pool' }, dice: ['d20'] },
    stats: [{ id: 'skills', label: 'SKILLS', rolls: true, stats: [{ id: 'sneak', label: 'Sneak', rank: 'training' }] }],
    ranks: [{ id: 'training', label: 'TRAINING', list: [{ name: 'NOT TRAINED', worth: '0' }, { name: 'TRAINED', worth: '6' }] }],
    rolls: [{ id: 'check', label: 'Check', dice: [{ count: '1', sides: 20 }], add: '@this + 1', by: ['sneak'] }],
  });
  const player = { username: `e2e_rankroll${again}`, password: 'e2e-player-password' };
  await approvedPlayer(request, gm, player);
  await page.setViewportSize({ width: 1280, height: 900 });
  await signInAsPlayer(page, player);
  await page.getByRole('button', { name: 'CHARACTER_CONTROLS', exact: true }).click();
  await page.getByRole('button', { name: 'CHARACTER_SHEET', exact: true }).click();
  await sheetTab(page, 'STATS');
  await page.getByRole('combobox', { name: 'Sneak', exact: true }).selectOption({ label: 'TRAINED' });
  const roll = page.getByRole('button', { name: 'Roll Check' });
  await expect(roll).toHaveText(/ROLL\s*\+7/, { timeout: 15_000 });
  await roll.click();
  if (!(await page.getByTestId('dice-history').isVisible())) await page.getByTitle('TOGGLE_HISTORY').click();
  await expect(page.getByTestId('dice-history').locator('> div').filter({ hasText: /rolled Check \(Sneak\) \[\d+ \+ 7 = \d+\]/ })).toHaveCount(1, { timeout: 15_000 });
});
