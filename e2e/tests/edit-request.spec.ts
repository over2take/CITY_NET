import { test, expect } from '@playwright/test';
import { signInAsGm, signInAsPlayer, gmToken, asGm, approvedPlayer } from './helpers';

// A player asks to edit a building (2026-12-17, a request from overseas the GM never saw): asked for while the GM is away, it is waiting
// when they sign in, on the dashboard's PLAYERS tab; still there after a reload; with the dashboard open on another tab, PLAYERS says one is
// waiting; APPROVE opens the player's editor, and the request is gone.
test('an edit request reaches a GM who was away, survives a reload, and is approved (2026-12-17)', async ({ browser, request }, info) => {
  test.setTimeout(120_000);
  const again = info.retry ? `_${info.retry + 1}` : '';
  const gm = await gmToken(request);
  const name = `ASKHALL${again}`;
  const hall = await asGm(request, gm, 'post', '/api/locations', { name, description: '', shape: 'box', x: 0, y: 0, z: 0, width: 24, height: 8, depth: 24 });
  const player = { username: `e2e_asker${again}`, password: 'e2e-player-password' };
  await approvedPlayer(request, gm, player);
  const open = () => browser.newContext({ baseURL: info.project.use.baseURL, viewport: { width: 1280, height: 800 } });

  // The player, with no GM here: picks the building on the map and asks.
  const theirs = await open();
  const mine = await theirs.newPage();
  await signInAsPlayer(mine, player);
  const ask = mine.getByRole('button', { name: 'REQUEST_EDITING_RIGHTS' });
  await expect(async () => {
    await mine.mouse.click(640, 400);
    await expect(ask).toBeVisible({ timeout: 1_500 });
  }).toPass({ timeout: 45_000 });
  await ask.click();

  const gms = await open();
  const page = await gms.newPage();
  await signInAsGm(page);
  const card = page.getByRole('heading', { name: `EDIT_REQUEST: ${player.username}` });
  const dashboard = page.getByRole('button', { name: 'SHOW_DASHBOARD' });
  if (await dashboard.isVisible()) await dashboard.click();
  const tab = page.getByRole('button', { name: /^PLAYERS/ });
  await expect(tab).toHaveText('PLAYERS [1]', { timeout: 15_000 });
  await tab.click();
  await expect(card).toBeVisible();

  // Reloaded: still waiting, and the dashboard opened on it.
  await page.reload();
  await signInAsGm(page);
  await expect(tab).toHaveText('PLAYERS [1]', { timeout: 15_000 });
  await page.getByRole('button', { name: 'CITY', exact: true }).click();
  await expect(tab).toHaveClass(/unread-flash/);
  await tab.click();
  await page.getByRole('button', { name: 'APPROVE', exact: true }).click();
  await expect(card).toHaveCount(0);
  await expect(tab).toHaveText('PLAYERS');
  await expect(mine.getByText(name).first()).toBeVisible({ timeout: 15_000 });
  await theirs.close();
  await gms.close();
  // Off the map's middle again, for whatever runs after.
  await request.delete(`/api/locations/${hall.data[0].id}`, { headers: { Authorization: `Bearer ${gm}` } });
});
