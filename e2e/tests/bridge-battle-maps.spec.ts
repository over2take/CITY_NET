import { test, expect, type Page } from '@playwright/test';
import { signInAsGm, signInAsPlayer, gmToken, asGm, approvedPlayer } from './helpers';
import { tracker, nav, gmTracker, startFight } from './initiative';

// Battle maps on bridges (CG/bridge-maps; owner, 2026-12-23: "reuse what we use for buildings", "each bridge should have their own battle maps"). The
// GM puts two on a bridge from its form; a player goes onto them from BRIDGE.EXE; and everything on a building's works there: floors, tokens, the
// scale, the stream, a fight and the way back to it. The building beside it has none of them.

/** A 1x1 PNG, enough of a map to enter. */
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

/** Picked from QUICK_ACCESS, so nothing hangs on where things are on the screen. */
const pick = async (page: Page, name: string) => {
  const list = page.locator('.quick-access-panel');
  if (!(await list.isVisible())) await page.getByRole('button', { name: 'QUICK_ACCESS', exact: true }).click();
  if (!(await list.getByText(name, { exact: true }).isVisible())) await list.getByText(/DEFINED_STRUCTURES/).click();
  await list.getByText(name, { exact: true }).click();
};
/** Which floor that page is on, by the name over the map. */
const floor = (page: Page, name: string) => page.getByRole('heading', { name, exact: true });
const exit = (page: Page) => page.getByRole('button', { name: 'EXIT', exact: true });
const swords = (page: Page) => page.locator('.battle-indicator');

// Also when it fails: a bridge or a fight left here would be in another journey's way.
test.afterEach(async ({ request }) => { await asGm(request, await gmToken(request), 'post', '/api/maps/clear'); });

test('the GM puts battle maps on a bridge, and everyone uses them like a building\'s (2026-12-24)', async ({ page, browser, request }, info) => {
  test.setTimeout(180_000);
  const gm = await gmToken(request);
  await asGm(request, gm, 'post', '/api/maps/clear');
  for (const l of await asGm(request, gm, 'get', '/api/locations') as { id: number }[]) await request.delete(`/api/locations/${l.id}`, { headers: { Authorization: `Bearer ${gm}` } });
  await asGm(request, gm, 'post', '/api/water', { points: [{ x: -18, z: -70 }, { x: 18, z: -70 }, { x: 18, z: 70 }, { x: -18, z: 70 }] });
  const { id: bridge } = await asGm(request, gm, 'post', '/api/overpasses', { points: [{ x: -30, z: 0 }, { x: 30, z: 0 }], height: 6, width: 8, ramp_length: 12, pillar_spacing: 12 });
  await asGm(request, gm, 'put', `/api/overpasses/${bridge}`, { name: 'Mercy Crossing' });
  await asGm(request, gm, 'post', '/api/locations', { name: 'Mercy Court', description: 'Next door.', shape: 'box', x: -60, y: 0, z: 30, width: 8, height: 10, depth: 8, color: '', owner: '' });
  type Token = { id: number; shape: string; battle_map_id: number | null; floor_index: number | null };
  const enemy = async () => (await asGm(request, gm, 'get', '/api/locations') as Token[]).find((l) => l.shape === 'enemy_rhombus');

  page.setDefaultTimeout(30_000);
  await page.setViewportSize({ width: 1100, height: 760 });
  await signInAsGm(page);

  // Two maps on the bridge, from its form.
  const enter = page.getByRole('button', { name: 'ENTER_BATTLE_MAP (2)', exact: true });
  await pick(page, 'Mercy Crossing');
  await page.getByRole('button', { name: 'EDIT', exact: true }).click();
  await page.getByRole('button', { name: 'BATTLE MAPS', exact: true }).click();
  const manager = page.locator('.panel').filter({ has: page.getByRole('heading', { name: 'BATTLE MAPS MANAGEMENT' }) }).last();
  for (const [which, kept] of [['LBY', '[Lobby]'], ['LEVEL', '[Level 1]']]) {
    await manager.locator('input[type=file]').setInputFiles({ name: 'deck.png', mimeType: 'image/png', buffer: PNG });
    await manager.getByRole('button', { name: which, exact: true }).click();
    await manager.getByRole('button', { name: 'UPLOAD MAP', exact: true }).click();
    await expect(manager.getByText(kept, { exact: true })).toBeVisible();
  }
  await manager.getByRole('button', { name: 'X', exact: true }).click();
  await page.getByRole('button', { name: 'CANCEL', exact: true }).click();
  await expect(enter).toBeVisible();
  // The building next door has none.
  await pick(page, 'Mercy Court');
  await expect(page.getByRole('button', { name: 'HIDE_STRUCTURE', exact: true })).toBeVisible();
  await expect(enter).toHaveCount(0);

  // A player goes onto them from the bridge's window, and swords hang over the bridge.
  const player = { username: `e2e_bridgemaps${info.retry ? `_${info.retry + 1}` : ''}`, password: 'e2e-player-password' };
  await approvedPlayer(request, gm, player);
  const context = await browser.newContext({ baseURL: info.project.use.baseURL, viewport: { width: 1000, height: 700 } });
  const theirs = await context.newPage();
  theirs.setDefaultTimeout(30_000);
  await signInAsPlayer(theirs, player);
  await pick(theirs, 'Mercy Crossing');
  await expect(swords(page)).toHaveCount(0);
  await theirs.getByRole('button', { name: 'ENTER BATTLE MAP', exact: true }).click();
  await expect(floor(theirs, 'LOBBY')).toBeVisible();
  await expect(swords(page)).toHaveCount(1);

  // The GM comes too, and takes everyone up a floor.
  await pick(page, 'Mercy Crossing');
  await enter.click();
  await expect(floor(page, 'LOBBY')).toBeVisible();
  await page.getByRole('button', { name: 'L1', exact: true }).click();
  await expect(floor(page, 'LEVEL 1')).toBeVisible();
  await expect(floor(theirs, 'LEVEL 1')).toBeVisible();
  // An enemy put down there is on this map, for the player as well.
  await page.getByRole('button', { name: 'ADD_ENEMY', exact: true }).click();
  await expect(page.getByRole('button', { name: 'STOP_PLACING', exact: true })).toBeVisible();
  // The map hears of it a moment after the button does, under a frame: sooner than anyone clicks, but not sooner than this.
  await page.evaluate(async () => { for (let i = 0; i < 3; i++) await new Promise((next) => requestAnimationFrame(next)); });
  const put = page.waitForResponse((r) => r.request().method() === 'POST' && new URL(r.url()).pathname === '/api/locations', { timeout: 15_000 });
  await page.mouse.click(600, 420);
  expect((await put).ok()).toBe(true);
  await expect.poll(enemy).toMatchObject({ battle_map_id: -1 - bridge, floor_index: 1 });
  const { id: lurker } = (await enemy())!;
  await expect.poll(() => theirs.evaluate((id) => !!(window as unknown as { activeRhombuses?: Record<number, unknown> }).activeRhombuses?.[id], lurker)).toBe(true);
  // This floor's own scale, kept with the bridge.
  await page.getByRole('spinbutton').fill('12');
  await page.getByRole('button', { name: 'APPLY', exact: true }).click();
  await expect.poll(async () => (await asGm(request, gm, 'get', '/api/overpasses') as { map_scale_multiplier: string }[])[0].map_scale_multiplier).toBe('[5,12]');
  await expect(page.getByText('MAP SCALE (FT/UNIT): 12', { exact: true })).toBeVisible();

  // A stream that opens now is there too.
  const feedContext = await browser.newContext({ baseURL: info.project.use.baseURL, viewport: { width: 640, height: 360 } });
  const feed = await feedContext.newPage();
  await feed.goto('/?streamer=true');
  await expect(feed.getByText('Level 1', { exact: true })).toBeVisible({ timeout: 30_000 });
  await feedContext.close();

  // A fight on the bridge is listed by its name, and leads back to it from the city.
  await gmTracker(page);
  await startFight(page);
  const fight = nav(page).getByRole('button', { name: /^▶ MERCY CROSSING — LEVEL 1/ });
  await expect(fight).toBeVisible();
  await exit(page).click();
  await expect(exit(page)).toHaveCount(0);
  await fight.click();
  await expect(floor(page, 'LEVEL 1')).toBeVisible();
  await tracker(page).getByRole('button', { name: /^END / }).click();
  await expect(fight).toHaveCount(0);

  // Everyone out: the swords are gone with the last of them.
  await exit(page).click();
  await expect(swords(page)).toHaveCount(1);
  await exit(theirs).click();
  await expect(exit(theirs)).toHaveCount(0);
  await expect(swords(page)).toHaveCount(0);
  await context.close();
});
