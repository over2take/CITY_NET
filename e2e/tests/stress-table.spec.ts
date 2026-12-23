import { test, expect, type Page } from '@playwright/test';
import { signInAsPlayer, signInAsGm, gmToken, runningSystem, approvedPlayer, asGm, openGameSystem, sheetTab } from './helpers';

// Stress and sanity at the table (approved mockup docs/mockups/stress.html, 2026-12-23): on the player's sheet, − and + by a number or dice; its points
// putting conditions on their token, taking one off again and starting over; what is said told to the player and the GM, never another
// player; formulas reading it; a rest giving it back; and an NPC having only the one NPCS HAVE IT TOO says.

const SYSTEM = (name: string) => ({
  format: 1, name, core: { health: { model: 'pool' } },
  stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'will', label: 'Will' }] }],
  derived: [{ id: 'nerve', label: 'Nerve', formula: 'floor(@sanity / 10)' }],
  conditions: { shaken: { name: 'Shaken', short: 'SHAKEN' }, reeling: { name: 'Reeling', short: 'REELING' }, distant: { name: 'Distant', short: 'DISTANT' } },
  gauges: { list: [
    { id: 'stress', name: 'STRESS', most: '3', points: [{ at: 3, put: 'shaken', say: 'Too much.', again: true }] },
    { id: 'sanity', name: 'SANITY', way: 'down', most: '@will * 5', npcs: true, rests: [{ rest: 'long_rest' }],
      points: [{ when: 'changes', at: 15, put: 'reeling', say: 'You freeze.' }, { at: 20, put: 'distant', off: true }] },
  ] },
});
type Row = { id: number; name: string; owner?: string; shape?: string; conditions?: string | null };
/** The dice tray's history, opened where it isn't yet. */
const history = async (page: Page) => {
  const toggle = page.getByTitle('TOGGLE_HISTORY');
  const tray = page.getByRole('button', { name: 'DICE_TRAY.exe', exact: true });
  await expect(async () => {
    if (!(await tray.isVisible())) await page.getByRole('button', { name: 'DICE_ROLLER', exact: true }).click();
    if (!(await toggle.isVisible())) await tray.click({ timeout: 2_000 });
    await expect(toggle).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 15_000 });
  const log = page.getByTestId('dice-history');
  if (!(await log.isVisible())) await toggle.click();
  return log;
};

test('a player\'s STRESS and SANITY: their points, what is said and to whom, a formula reading it, a rest (2026-12-23)', async ({ page, browser, request }, info) => {
  test.setTimeout(180_000);
  const again = info.retry ? `_${info.retry + 1}` : '';
  const gm = await gmToken(request);
  await runningSystem(request, gm, SYSTEM(`Dreadtable${again}`));
  const player = { username: `e2e_nervous${again}`, password: 'e2e-player-password' };
  const other = { username: `e2e_calm${again}`, password: 'e2e-player-password' };
  for (const p of [player, other]) await approvedPlayer(request, gm, p);
  await asGm(request, gm, 'post', '/api/locations', {
    name: player.username, description: '', shape: 'rhombus', owner: player.username, x: 0, y: 0, z: 0, width: 1, height: 1, depth: 1,
    hp_current: 10, hp_max: 10, hp_temp: 0, battle_map_id: -1, floor_index: -1,
  });
  const on = async () => {
    const row = ((await asGm(request, gm, 'get', '/api/locations')) as Row[]).find((l) => l.shape === 'rhombus' && l.owner === player.username)!;
    return (JSON.parse(row.conditions || '[]') as (string | { id: string })[]).map((c) => (typeof c === 'string' ? c : c.id)).sort();
  };

  const context = await browser.newContext({ baseURL: info.project.use.baseURL, viewport: { width: 1280, height: 900 } });
  const mine = await context.newPage();
  await signInAsPlayer(mine, player);
  await mine.getByRole('button', { name: 'CHARACTER_CONTROLS', exact: true }).click();
  await mine.getByRole('button', { name: 'CHARACTER_SHEET', exact: true }).click();
  const stress = mine.getByRole('group', { name: 'STRESS', exact: true });
  const sanity = mine.getByRole('group', { name: 'SANITY', exact: true });
  await expect(stress).toContainText('0 / 3', { timeout: 15_000 });
  // Its most from their WILL as they type it, and down with it: 8 × 5.
  await mine.getByRole('spinbutton', { name: 'Will', exact: true }).fill('8');
  await expect(sanity).toContainText('40 / 40', { timeout: 15_000 });
  await expect(mine.getByLabel('Nerve', { exact: true })).toHaveValue('4');

  // STRESS builds to its most: SHAKEN, and back to 0.
  await stress.getByRole('button', { name: 'STRESS up' }).click();
  await expect(stress).toContainText('1 / 3', { timeout: 15_000 });
  await stress.getByRole('textbox', { name: 'STRESS by' }).fill('2');
  await stress.getByRole('button', { name: 'STRESS up' }).click();
  await expect.poll(on, { timeout: 15_000 }).toEqual(['shaken']);
  await expect(stress).toContainText('0 / 3', { timeout: 15_000 });

  // 15 of SANITY at once: REELING. Then 6 more: under 20, DISTANT; back over it, that comes off and REELING stays.
  await sanity.getByRole('textbox', { name: 'SANITY by' }).fill('15');
  await sanity.getByRole('button', { name: 'SANITY down' }).click();
  await expect.poll(on, { timeout: 15_000 }).toEqual(['reeling', 'shaken']);
  await expect(sanity).toContainText('25 / 40', { timeout: 15_000 });
  await expect(mine.getByLabel('Nerve', { exact: true })).toHaveValue('2');
  await sanity.getByRole('textbox', { name: 'SANITY by' }).fill('6');
  await sanity.getByRole('button', { name: 'SANITY down' }).click();
  await expect.poll(on, { timeout: 15_000 }).toEqual(['distant', 'reeling', 'shaken']);
  await sanity.getByRole('button', { name: 'SANITY up' }).click();
  await expect.poll(on, { timeout: 15_000 }).toEqual(['reeling', 'shaken']);
  await expect(sanity).toContainText('25 / 40', { timeout: 15_000 });

  // Told to the player as it went (the tray shows its last few lines), by dice too.
  const log = await history(mine);
  await expect(log).toContainText('You freeze.', { timeout: 15_000 });
  await expect(log).toContainText('SANITY 19 → 25');
  await sanity.getByRole('textbox', { name: 'SANITY by' }).fill('1d4');
  await sanity.getByRole('button', { name: 'SANITY down' }).click();
  await expect(log).toContainText(/1d4 = [1-4]/, { timeout: 15_000 });

  // The GM calls a long rest: all of SANITY back.
  await page.setViewportSize({ width: 1280, height: 900 });
  await signInAsGm(page);
  await openGameSystem(page);
  await page.keyboard.press('Escape');
  const rests = page.getByRole('region', { name: 'Rests' });
  await rests.getByLabel('Rest', { exact: true }).selectOption('long_rest');
  await rests.getByRole('button', { name: 'CALL LONG REST', exact: true }).click();
  await rests.getByRole('group', { name: 'Call a Long rest?' }).getByRole('button', { name: 'CALL', exact: true }).click();
  await expect(sanity).toContainText('40 / 40', { timeout: 15_000 });

  // The GM reads it as well; another player reads that they rested, and none of the rest.
  await expect(await history(page)).toContainText('DISTANT comes off', { timeout: 15_000 });
  await expect(page.getByTestId('dice-history')).toContainText(/SANITY \d+ → 40/);
  const calm = await (await browser.newContext({ baseURL: info.project.use.baseURL, viewport: { width: 1280, height: 900 } })).newPage();
  await signInAsPlayer(calm, other);
  const theirs = await history(calm);
  await expect(theirs).toContainText(/long rest/i, { timeout: 15_000 });
  await expect(theirs).not.toContainText('SANITY');
  await expect(theirs).not.toContainText('DISTANT');
  await calm.context().close();
  await context.close();
});

test('an NPC has only what NPCS HAVE IT TOO says, changed on its sheet by the GM (2026-12-23)', async ({ page, request }, info) => {
  test.setTimeout(120_000);
  const again = info.retry ? `_${info.retry + 1}` : '';
  const gm = await gmToken(request);
  await runningSystem(request, gm, SYSTEM(`Dreadnpc${again}`));
  const name = `Dread Cultist${again}`;
  const id = (await asGm(request, gm, 'post', '/api/locations',
    { name, description: 'An NPC', shape: 'friendly_rhombus', x: 0, y: 0, z: 0, width: 1, height: 1, depth: 1, hp_current: 10, hp_max: 10, hp_temp: 0 })).data[0].id as number;
  const npc = await asGm(request, gm, 'post', '/api/sheets/npcs', { npc_label: name, data: { name, will: 5 } });
  await asGm(request, gm, 'post', `/api/sheets/npcs/${npc.id}/link`, { location_id: id });

  await page.setViewportSize({ width: 1280, height: 900 });
  await signInAsGm(page);
  await page.getByRole('button', { name: 'QUICK_ACCESS', exact: true }).click();
  const list = page.locator('.quick-access-panel');
  if (!(await list.getByText(name, { exact: true }).isVisible())) await list.getByText(/DEFINED_STRUCTURES/).click();
  await list.getByText(name, { exact: true }).click();
  await page.getByRole('button', { name: 'OPEN_SHEET', exact: true }).click();
  await sheetTab(page, 'STATS');
  const sanity = page.getByRole('group', { name: 'SANITY', exact: true });
  await expect(sanity).toContainText('25 / 25', { timeout: 15_000 });
  await expect(page.getByRole('group', { name: 'STRESS', exact: true })).toHaveCount(0);
  await sanity.getByRole('textbox', { name: 'SANITY by' }).fill('5');
  await sanity.getByRole('button', { name: 'SANITY down' }).click();
  await expect(sanity).toContainText('20 / 25', { timeout: 15_000 });
  await expect.poll(async () => ((await asGm(request, gm, 'get', '/api/locations')) as Row[]).find((l) => l.id === id)?.conditions ?? '', { timeout: 15_000 }).toContain('distant');
});
