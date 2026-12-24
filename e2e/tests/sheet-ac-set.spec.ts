import { test, expect, type Page } from '@playwright/test';
import { signInAsPlayer, gmToken, runningSystem, approvedPlayer, asGm } from './helpers';

// The armor class typed on the sheet (the user, 2026-12-22: health and AC off the token panel, AC clicked on the sheet as MAX is). In a
// built game with no armor field: AC 10 clicked in SHEET.EXE and typed 15, a ranged one 12 set apart; on the tab the ranged one blanked,
// both windows following; Escape leaving it. CHARACTER_CONTROLS holds the token's color and no health or armor.

test('AC typed on the sheet, melee and ranged, in SHEET.EXE and the tab; off the token panel (2026-12-22)', async ({ browser, request }, info) => {
  test.setTimeout(120_000);
  const again = info.retry ? `_${info.retry + 1}` : '';
  const gm = await gmToken(request);
  await runningSystem(request, gm, {
    format: 1, name: `Guardkeep${again}`, core: { health: { model: 'pool' } },
    stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'might', label: 'Might' }] }],
  });
  const player = { username: `e2e_acset${again}`, password: 'e2e-player-password' };
  await approvedPlayer(request, gm, player);
  await asGm(request, gm, 'post', '/api/locations', {
    name: player.username, description: '', shape: 'rhombus', owner: player.username, x: 0, y: 0, z: 0, width: 1, height: 1, depth: 1,
    hp_current: 20, hp_max: 20, hp_temp: 0, battle_map_id: -1, floor_index: -1,
  });
  const armorOf = async () => {
    const t = (await asGm(request, gm, 'get', '/api/locations')).find((l: { owner?: string; shape?: string }) => l.shape === 'rhombus' && l.owner === player.username);
    return [t.melee_ac, t.ranged_ac];
  };
  const ac = (p: Page, name: string) => p.getByRole('button', { name, exact: true });
  const typed = (p: Page, name: string) => p.getByRole('group', { name: 'Set AC' }).getByRole('spinbutton', { name, exact: true });

  const context = await browser.newContext({ baseURL: info.project.use.baseURL, viewport: { width: 1280, height: 800 } });
  const mine = await context.newPage();
  await signInAsPlayer(mine, player);
  await mine.getByRole('button', { name: 'CHARACTER_CONTROLS', exact: true }).click();
  const panel = mine.locator('.sidebar-panel').filter({ hasText: 'CHARACTER_CONTROLS' });
  await expect(panel.getByText('TOKEN_COLOR')).toBeVisible();
  await expect(panel.getByText(/MAX HEALTH|ARMOR|SAVE_STATS/)).toHaveCount(0);
  await mine.getByRole('button', { name: 'CHARACTER_SHEET', exact: true }).click();

  // SHEET.EXE: 15, and 12 against a ranged attack.
  await ac(mine, 'AC 10').click({ timeout: 15_000 });
  await typed(mine, 'AC').fill('15');
  await typed(mine, 'RANGED AC').fill('12');
  await mine.screenshot({ path: info.outputPath('ac-typed.png') });
  await typed(mine, 'RANGED AC').press('Enter');
  await expect.poll(armorOf, { timeout: 15_000 }).toEqual([15, 12]);
  await expect(ac(mine, 'AC 15, RANGED AC 12')).toBeVisible({ timeout: 15_000 });

  // The tab: the ranged one blanked, by leaving the box; SHEET.EXE follows.
  const [tab] = await Promise.all([context.waitForEvent('page'), mine.getByRole('button', { name: 'Open in new tab' }).click()]);
  await tab.waitForLoadState();
  await ac(tab, 'AC 15, RANGED AC 12').click({ timeout: 15_000 });
  await typed(tab, 'RANGED AC').fill('');
  await tab.getByRole('spinbutton', { name: 'Amount of HP' }).click();
  await expect.poll(armorOf, { timeout: 15_000 }).toEqual([15, null]);
  await expect(ac(tab, 'AC 15')).toBeVisible({ timeout: 15_000 });
  await expect(ac(mine, 'AC 15')).toBeVisible({ timeout: 15_000 });

  // Escape leaves it as it was, in a real browser too, where the box closing takes the focus with it.
  await ac(mine, 'AC 15').click();
  await typed(mine, 'AC').fill('3');
  await typed(mine, 'AC').press('Escape');
  await expect(ac(mine, 'AC 15')).toBeVisible();
  await mine.getByRole('button', { name: 'HEAL', exact: true }).click();
  expect(await armorOf()).toEqual([15, null]);
  await context.close();
});
