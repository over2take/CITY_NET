import { test, expect, type Page } from '@playwright/test';
import { signInAsGm, signInAsPlayer, gmToken, approvedPlayer } from './helpers';

// The city map's SIDEWALKS, SIGNAGE, MESH LINES and TRAFFIC (2026-12-26) are the GM's, for everyone (2026-12-17, the user: "if its off, it off for everyone no matter when
// they log in"): set before a player signs in, the player's map is told the same; after a reload the GM finds them as they were left.
test('SIDEWALKS, SIGNAGE, MESH LINES and TRAFFIC hold for a player who signs in later, and through a reload (2026-12-17)', async ({ browser, request }, info) => {
  test.setTimeout(120_000);
  const again = info.retry ? `_${info.retry + 1}` : '';
  const gm = await gmToken(request);
  const player = { username: `e2e_latecomer${again}`, password: 'e2e-player-password' };
  await approvedPlayer(request, gm, player);
  const open = () => browser.newContext({ baseURL: info.project.use.baseURL, viewport: { width: 1280, height: 800 } });
  const gms = await open();
  const page = await gms.newPage();
  const dashboard = async () => {
    await signInAsGm(page);
    const show = page.getByRole('button', { name: 'SHOW_DASHBOARD' });
    await expect(show.or(page.getByRole('button', { name: 'HIDE_DASHBOARD' }))).toBeVisible({ timeout: 15_000 });
    if (await show.isVisible()) await show.click();
    await page.getByRole('button', { name: 'CITY', exact: true }).click();
  };
  const sidewalks = page.getByRole('checkbox', { name: 'SIDEWALKS' });
  const signage = page.getByRole('checkbox', { name: 'SIGNAGE' });
  const mesh = page.getByRole('checkbox', { name: 'MESH LINES' });
  const traffic = (level: string) => page.getByRole('group', { name: 'TRAFFIC' }).getByRole('button', { name: level });
  await dashboard();
  await expect(mesh).not.toBeChecked();
  await traffic('QUIET').click();
  await mesh.check();
  await signage.check();
  await sidewalks.uncheck();
  await signage.uncheck();

  // What the player's browser is told, over either of the connection's ways (polling, then a websocket).
  const told: string[] = [];
  const listen = (p: Page) => {
    p.on('websocket', (ws) => ws.on('framereceived', (f) => told.push(String(f.payload))));
    p.on('response', (r) => { if (r.url().includes('/socket.io/')) void r.text().then((t) => told.push(t), () => {}); });
  };
  const theirs = await open();
  const mine = await theirs.newPage();
  listen(mine);
  await signInAsPlayer(mine, player);
  await expect.poll(() => told.join('\n'), { timeout: 15_000 }).toContain('["viewSettingsUpdated",{"renderSignage":false,"signageDensity":1,"renderSidewalks":false,"renderMeshLines":true,"traffic":"QUIET"}]');

  await page.reload();
  await dashboard();
  await expect(sidewalks).not.toBeChecked({ timeout: 15_000 });
  await expect(signage).not.toBeChecked();
  await expect(mesh).toBeChecked();
  await expect(traffic('QUIET')).toHaveAttribute('aria-pressed', 'true');
  told.length = 0;
  await mesh.uncheck();
  await expect.poll(() => told.join('\n'), { timeout: 15_000 }).toContain('"renderMeshLines":false');
  // As it was, for whatever runs after.
  await sidewalks.check();
  await traffic('NORMAL').click();
  await expect.poll(() => told.join('\n'), { timeout: 15_000 }).toContain('"traffic":"NORMAL"');
  await theirs.close();
  await gms.close();
});
