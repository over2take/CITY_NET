import { test, expect, type Page } from '@playwright/test';
import { signInAsGm, signInAsPlayer, gmToken, runningSystem, approvedPlayer, asGm, sheetTab } from './helpers';

// What a condition stops, on an NPC's own sheet (2026-12-22), as on a player's (sheet-stopped.spec.ts): two tokens share one sheet and only
// the second is STUNNED. The GM's window opened from it says so, and the player the GM gave it to sees the same; its Cutlass still rolls,
// and the log says it was used while STUNNED. Opened from the first token, nothing is stopped. STUNNED off, it is gone from both.
// Each window shows the health of the token it was opened from (the user, 2026-12-22: the second goblin's showed the first's).
test('an NPC\'s sheet says what its token\'s condition stops, for the GM and the player given it (2026-12-22)', async ({ page, browser, request }, info) => {
  test.setTimeout(150_000);
  const again = info.retry ? `_${info.retry + 1}` : '';
  const gm = await gmToken(request);
  await runningSystem(request, gm, {
    format: 1, name: `Npcstunwell${again}`, core: { health: { model: 'pool' } },
    action_kinds: { list: [{ id: 'action', label: 'ACTION' }, { id: 'bonus', label: 'BONUS ACTION' }] },
    items: {
      types: [{ id: 'weapons', label: 'WEAPONS', one: 'Weapon', on_sheet: 'equipped', takes: 'action', columns: [{ id: 'damage', label: 'DAMAGE', kind: 'damage' }] }],
      list: [{ id: 'cutlass', label: 'Cutlass', type: 'weapons', values: { damage: '1d8' } }],
    },
  });
  const player = { username: `e2e_npcstun${again}`, password: 'e2e-player-password' };
  await approvedPlayer(request, gm, player);
  const [standing, reeling] = [`Standing Stunbrute${again}`, `Reeling Stunbrute${again}`];
  const token = async (name: string, x: number, hp: number) => {
    const shape = { name, description: 'An NPC', shape: 'friendly_rhombus', x, y: 0, z: 0, width: 1, height: 1, depth: 1 };
    return (await asGm(request, gm, 'post', '/api/locations', { ...shape, hp_current: hp, hp_max: 20, hp_temp: 0 })).data[0].id as number;
  };
  const first = await token(standing, 0, 20);
  const second = await token(reeling, 30, 7);
  const npc = await asGm(request, gm, 'post', '/api/sheets/npcs', { npc_label: 'Stunbrute', data: { name: 'Stunbrute' } });
  // In a fight, as the tracker would have it.
  await asGm(request, gm, 'put', `/api/sheets/npcs/${npc.id}`, { fields: { _turn: { fight: true, spent: {} },
    inventory: JSON.stringify([{ name: 'Cutlass', qty: 1, enc: '', bundled: false, carry: 'readied', location: '', type: 'weapons' }]) } });
  for (const id of [first, second]) await asGm(request, gm, 'post', `/api/sheets/npcs/${npc.id}/link`, { location_id: id });
  const conditions = (list: { id: string }[]) => asGm(request, gm, 'put', `/api/locations/${second}/conditions`, { conditions: list });

  const pickOut = async (p: Page, name: string) => {
    const list = p.locator('.quick-access-panel');
    // Pressed again, it would close.
    if (!(await list.isVisible())) await p.getByRole('button', { name: 'QUICK_ACCESS', exact: true }).click();
    if (!(await list.getByText(name, { exact: true }).isVisible())) await list.getByText(/DEFINED_STRUCTURES/).click();
    await list.getByText(name, { exact: true }).click();
  };
  const openSheet = async (p: Page, name: string) => {
    await pickOut(p, name);
    await p.getByRole('button', { name: 'OPEN_SHEET', exact: true }).click();
    await sheetTab(p, 'ACTIONS');
  };
  const health = (p: Page) => p.locator('.win95-window').filter({ hasText: 'NPC_SHEET.EXE' }).getByTitle(/^Synced with your token/);
  const says = (p: Page) => p.getByRole('note', { name: 'Stopped', exact: true });
  const WORDS = 'STUNNED: NO ACTION OR BONUS ACTION UNTIL IT ENDS';

  await conditions([{ id: 'stunned' }]);
  await page.setViewportSize({ width: 1280, height: 900 });
  await signInAsGm(page);
  // Given to the players: EDIT, PLAYER_CONTROL.
  await pickOut(page, reeling);
  await page.locator('.selection-panel').getByRole('button', { name: 'EDIT', exact: true }).click();
  await page.getByLabel('Grant control').selectOption({ label: 'ALL PLAYERS' });
  await expect.poll(async () => JSON.parse((await asGm(request, gm, 'get', '/api/locations') as { id: number; controllers?: string }[]).find((l) => l.id === second)?.controllers || '{}').all, { timeout: 15_000 }).toBe(true);
  await page.goto('/');
  await signInAsGm(page);
  await openSheet(page, reeling);
  await expect(says(page)).toHaveText(WORDS, { timeout: 15_000 });
  await expect(page.getByRole('note', { name: 'Cutlass is stopped' })).toBeVisible();
  await expect(health(page)).toContainText(/HP\s*7\s*\/\s*20/);

  // The player given it, from the same token.
  const context = await browser.newContext({ baseURL: info.project.use.baseURL, viewport: { width: 1280, height: 900 } });
  const mine = await context.newPage();
  await signInAsPlayer(mine, player);
  await openSheet(mine, reeling);
  await expect(says(mine)).toHaveText(WORDS, { timeout: 15_000 });
  await expect(health(mine)).toContainText(/HP\s*7\s*\/\s*20/);
  await mine.getByRole('button', { name: 'Roll Cutlass DAMAGE' }).click();
  const log = mine.getByTestId('dice-history');
  await expect(mine.getByText('DICE_TRAY.EXE', { exact: true })).toBeVisible({ timeout: 15_000 });
  if (!(await log.isVisible().catch(() => false))) await mine.getByTitle('TOGGLE_HISTORY').click();
  await expect(log).toContainText('Stunbrute used Cutlass · while STUNNED', { timeout: 15_000 });

  // Off: gone from both, the windows still open.
  await conditions([]);
  await expect(says(page)).toHaveCount(0, { timeout: 15_000 });
  await expect(says(mine)).toHaveCount(0, { timeout: 15_000 });
  await context.close();

  // The other token of the same sheet: STUNNED on the second again, the first's window says nothing of it.
  await conditions([{ id: 'stunned' }]);
  await expect(says(page)).toHaveText(WORDS, { timeout: 15_000 });
  await page.locator('.win95-window').filter({ hasText: 'NPC_SHEET.EXE' }).locator('.win95-close-btn', { hasText: '×' }).first().click();
  await page.locator('.win95-window').filter({ hasText: 'ID.EXE' }).locator('.win95-close-btn', { hasText: '×' }).first().click();
  await openSheet(page, standing);
  await expect(page.getByRole('button', { name: 'Roll Cutlass DAMAGE' })).toBeVisible({ timeout: 15_000 });
  await expect(says(page)).toHaveCount(0);
  await expect(health(page)).toContainText(/HP\s*20\s*\/\s*20/);
});
