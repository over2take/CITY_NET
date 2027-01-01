import { test, expect } from '@playwright/test';
import { signInAsPlayer, gmToken, runningSystem, approvedPlayer, asGm, sheetTab } from './helpers';

// Stopped by a condition (2026-12-17; approved mockup docs/mockups/actions-tab.html, section 6, all A): a player in a fight with STUNNED on
// their token sees on ACTIONS what it stops and their pips crossed out; their Cutlass still rolls, ticks nothing, and the log says it was
// used while STUNNED. STUNNED off, it is all back.
test('STUNNED: said on ACTIONS, pips crossed, the Cutlass still rolled and said in the log; off, back (2026-12-17)', async ({ page, request }, info) => {
  test.setTimeout(150_000);
  const again = info.retry ? `_${info.retry + 1}` : '';
  const gm = await gmToken(request);
  await runningSystem(request, gm, {
    format: 1, name: `Stunwell${again}`, core: { health: { model: 'pool' } },
    action_kinds: { list: [{ id: 'action', label: 'ACTION' }, { id: 'bonus', label: 'BONUS ACTION' }] },
    items: {
      types: [{ id: 'weapons', label: 'WEAPONS', one: 'Weapon', on_sheet: 'equipped', takes: 'action', columns: [{ id: 'damage', label: 'DAMAGE', kind: 'damage' }] }],
      list: [{ id: 'cutlass', label: 'Cutlass', type: 'weapons', values: { damage: '1d8' } }],
    },
  });
  const player = { username: `e2e_stunned${again}`, password: 'e2e-player-password' };
  await approvedPlayer(request, gm, player);
  const made = await asGm(request, gm, 'post', '/api/locations', { name: player.username, description: '', shape: 'rhombus', owner: player.username, x: 0, y: 0, z: 0, width: 1, height: 1, depth: 1, hp_current: 10, hp_max: 10, hp_temp: 0 });
  const tokenId = made.data[0].id as number;
  const conditions = (list: { id: string }[]) => asGm(request, gm, 'put', `/api/locations/${tokenId}/conditions`, { conditions: list });
  const turn = async () => (await asGm(request, gm, 'get', `/api/sheets/user/${player.username}`)).data._turn;

  await page.setViewportSize({ width: 1280, height: 900 });
  await signInAsPlayer(page, player);
  await page.getByRole('button', { name: 'CHARACTER_CONTROLS', exact: true }).click();
  await page.getByRole('button', { name: 'CHARACTER_SHEET', exact: true }).click();
  await expect.poll(async () => (await request.get(`/api/sheets/user/${player.username}`, { headers: { Authorization: `Bearer ${gm}` } })).ok(), { timeout: 15_000 }).toBe(true);
  // In a fight, as the tracker would have them.
  await asGm(request, gm, 'put', `/api/sheets/user/${player.username}`, { fields: { name: 'Wren', _turn: { fight: true, spent: {} },
    inventory: JSON.stringify([{ name: 'Cutlass', qty: 1, enc: '', bundled: false, carry: 'readied', location: '', type: 'weapons' }]) } });
  await sheetTab(page, 'ACTIONS');
  const show = page.getByRole('group', { name: 'Show by kind of action' });
  await expect(show.getByRole('group', { name: 'ACTION this turn: 1 of 1 left', exact: true })).toBeVisible({ timeout: 15_000 });
  // STUNNED put on by the GM, the sheet open: said at once.
  await conditions([{ id: 'stunned' }]);

  await expect(page.getByRole('note', { name: 'Stopped', exact: true })).toHaveText('STUNNED: NO ACTION OR BONUS ACTION UNTIL IT ENDS', { timeout: 15_000 });
  await expect(show.getByRole('group', { name: 'ACTION this turn: stopped', exact: true })).toBeVisible();
  await expect(page.getByRole('note', { name: 'Cutlass is stopped' })).toBeVisible();

  // Still rolled; nothing ticked; said in the log.
  await page.getByRole('button', { name: 'Roll Cutlass DAMAGE' }).click();
  await expect.poll(turn, { timeout: 15_000 }).toEqual({ fight: true, spent: {}, used: { 'line:0': 'action' } });
  if (!(await page.getByTestId('dice-history').isVisible().catch(() => false))) await page.getByTitle('TOGGLE_HISTORY').click();
  await expect(page.getByTestId('dice-history')).toContainText('Wren used Cutlass · while STUNNED', { timeout: 15_000 });

  // STUNNED off: nothing stopped.
  await conditions([]);
  await expect(show.getByRole('group', { name: 'ACTION this turn: 1 of 1 left', exact: true })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole('note', { name: 'Stopped', exact: true })).toHaveCount(0);
});
