import { test, expect } from '@playwright/test';
import { signInAsGm, signInAsPlayer, gmToken, asGm, runningSystem, approvedPlayer, sheetTab } from './helpers';
import { tracker, rows, gmTracker, startFight } from './initiative';

// THIS TURN at the table (2026-12-17; approved mockup docs/mockups/actions-tab.html, all A): a player joins the GM's fight, and ACTIONS
// says THIS TURN with a pip for each kind they have; they tick their ACTION; the GM's NEXT comes round to them again and gives it back,
// REACTION staying used till the round's start; the GM's END takes THIS TURN off. city:0's fight is everyone's, so this ends what it starts.
test('THIS TURN: in the GM\'s fight a pip for each kind, ticked by the player, given back on their turn, gone at the end (2026-12-17)', async ({ page, browser, request }, info) => {
  test.setTimeout(180_000);
  const again = info.retry ? `_${info.retry + 1}` : '';
  const gm = await gmToken(request);
  await runningSystem(request, gm, {
    format: 1, name: `Turnpips${again}`, core: { health: { model: 'pool' } },
    action_kinds: { list: [{ id: 'action', label: 'ACTION' }, { id: 'bonus', label: 'BONUS ACTION', count: '2' }, { id: 'legend', label: 'LEGENDARY', count: '0' }] },
    items: {
      types: [{ id: 'weapons', label: 'WEAPONS', one: 'Weapon', on_sheet: 'equipped', takes: 'action', columns: [{ id: 'damage', label: 'DAMAGE', kind: 'damage' }] }],
      list: [{ id: 'cutlass', label: 'Cutlass', type: 'weapons', values: { damage: '1d8' } }],
    },
  });
  const player = { username: `e2e_turnpips${again}`, password: 'e2e-player-password' };
  await approvedPlayer(request, gm, player);
  await asGm(request, gm, 'post', '/api/locations', { name: player.username, description: '', shape: 'rhombus', owner: player.username, x: 0, y: 0, z: 0, width: 1, height: 1, depth: 1, hp_current: 10, hp_max: 10, hp_temp: 0 });
  const turn = async () => (await asGm(request, gm, 'get', `/api/sheets/user/${player.username}`)).data._turn;

  await page.setViewportSize({ width: 1280, height: 800 });
  await signInAsGm(page);
  await gmTracker(page);
  const context = await browser.newContext({ baseURL: info.project.use.baseURL, viewport: { width: 1280, height: 900 } });
  try {
    const mine = await context.newPage();
    await signInAsPlayer(mine, player);
    await mine.getByRole('button', { name: 'CHARACTER_CONTROLS', exact: true }).click();
    await mine.getByRole('button', { name: 'CHARACTER_SHEET', exact: true }).click();
    await expect.poll(async () => (await request.get(`/api/sheets/user/${player.username}`, { headers: { Authorization: `Bearer ${gm}` } })).ok(), { timeout: 15_000 }).toBe(true);
    await asGm(request, gm, 'put', `/api/sheets/user/${player.username}`, { fields: { name: 'Wren', inventory: JSON.stringify([{ name: 'Cutlass', qty: 1, enc: '', bundled: false, carry: 'readied', location: '', type: 'weapons' }]) } });
    await sheetTab(mine, 'ACTIONS');
    const show = mine.getByRole('group', { name: 'Show by kind of action' });
    // Out of a fight: SHOW alone.
    await expect(show.getByText('SHOW', { exact: true })).toBeVisible({ timeout: 15_000 });

    // The GM's fight, and the player in it.
    await startFight(page);
    await expect(tracker(mine)).toBeVisible({ timeout: 15_000 });
    await tracker(mine).getByRole('button', { name: 'JOIN INITIATIVE' }).click();
    await expect(rows(page).filter({ hasText: player.username.toUpperCase() })).toHaveCount(1, { timeout: 15_000 });
    await expect(show.getByText('THIS TURN', { exact: true })).toBeVisible({ timeout: 15_000 });
    await expect(show.getByRole('group', { name: 'ACTION this turn: 1 of 1 left' })).toBeVisible();
    await expect(show.getByRole('group', { name: 'BONUS ACTION this turn: 2 of 2 left' })).toBeVisible();
    await expect(show.getByRole('group', { name: /^LEGENDARY this turn/ })).toHaveCount(0);
    // On the GM's tracker, beside their name: small pips, never words (2026-12-17).
    const theirs = rows(page).filter({ hasText: player.username.toUpperCase() }).getByRole('img', { name: /this turn/ });
    await expect(theirs).toHaveAttribute('aria-label', `${player.username.toUpperCase()} this turn: ACTION 1 of 1, BONUS ACTION 2 of 2 left`, { timeout: 15_000 });
    // Each kind's pips under its own button (the user, 2026-12-17).
    const button = (await show.getByRole('button', { name: 'Show only BONUS ACTION' }).boundingBox())!;
    const pips = (await show.getByRole('group', { name: 'BONUS ACTION this turn: 2 of 2 left' }).boundingBox())!;
    expect(pips.y).toBeGreaterThanOrEqual(button.y + button.height - 1);
    expect(Math.abs((pips.x + pips.width / 2) - (button.x + button.width / 2))).toBeLessThan(2);

    // On their own tracker too: their own pips, as PLAYERS SEE EACH OTHER'S is off (2026-12-17).
    await expect(rows(mine).filter({ hasText: player.username.toUpperCase() }).getByRole('img', { name: /this turn/ })).toBeVisible({ timeout: 15_000 });
    // Joining rolled initiative into the tray, and the tracker opened: both over the sheet, closed as a player would.
    const win = (title: string) => mine.locator('.win95-window').filter({ has: mine.locator('.win95-title-text', { hasText: title }) });
    await expect(win('DICE_TRAY.EXE')).toBeVisible({ timeout: 15_000 });
    for (const title of ['DICE_TRAY.EXE', 'INITIATIVE.EXE']) if (await win(title).isVisible()) await win(title).getByRole('button', { name: '×', exact: true }).click();
    await expect(win('DICE_TRAY.EXE')).toHaveCount(0);

    // Ticked by the player; the Cutlass still rolls.
    await show.getByRole('button', { name: 'ACTION 1', exact: true }).click();
    await expect(show.getByRole('group', { name: 'ACTION this turn: 0 of 1 left' })).toBeVisible({ timeout: 15_000 });
    await expect.poll(turn, { timeout: 15_000 }).toEqual({ fight: true, spent: { action: 1 } });
    await expect(theirs).toHaveAttribute('aria-label', /ACTION 0 of 1/, { timeout: 15_000 });
    await expect(mine.getByRole('button', { name: 'Roll Cutlass DAMAGE' })).toBeEnabled();

    // The GM's NEXT, round to them again: given back.
    await tracker(page).getByRole('button', { name: /^(NEXT|BEGIN ROUND 1)$/ }).first().click();
    await expect(show.getByRole('group', { name: 'ACTION this turn: 1 of 1 left' })).toBeVisible({ timeout: 15_000 });

    // The Cutlass's DAMAGE rolled: its ACTION ticked by itself (2026-12-17); once a thing a turn, however often it is rolled (this_turn, ActionsTab tests).
    await mine.getByRole('button', { name: 'Roll Cutlass DAMAGE' }).click();
    await expect(show.getByRole('group', { name: 'ACTION this turn: 0 of 1 left' })).toBeVisible({ timeout: 15_000 });
    await expect.poll(turn, { timeout: 15_000 }).toEqual({ fight: true, spent: { action: 1 }, used: { 'line:0': 'action' } });

    // END: THIS TURN gone.
    await tracker(page).getByRole('button', { name: /^END / }).click();
    await expect(show.getByText('SHOW', { exact: true })).toBeVisible({ timeout: 15_000 });
    await expect.poll(turn, { timeout: 15_000 }).toBeUndefined();
  } finally {
    const end = tracker(page).getByRole('button', { name: /^END / });
    if (await end.isVisible().catch(() => false)) await end.click();
    await context.close();
  }
});
