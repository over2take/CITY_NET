import { test, expect, type Page } from '@playwright/test';
import { signInAsGm, signInAsPlayer, gmToken, asGm, approvedPlayer, someFrames } from './helpers';

// Tokens on a raised road of the city map (CG/tokens-on-bridges; owner, 2026-12-24: "always on top"). An enemy dragged from the street onto
// an overpass is up on it, for the GM and for a player; at the top and on the ramp; and back on the street once dragged off. Its height comes
// from where it stands: what the server keeps of it never changes, not even by saving its form.

type Place = { x: number; y: number; z: number };
/** Where a token is drawn on that page's map. */
const drawn = (page: Page, id: number) => page.evaluate((n) => {
  const p = (window as unknown as { activeRhombuses?: Record<number, Place> }).activeRhombuses?.[n];
  return p ? { x: p.x, y: p.y, z: p.z } : null;
}, id);
/** A place on the map as a point on the screen, by the map's own camera. */
const seen = (page: Page, at: [number, number, number]) => page.evaluate(([x, y, z]) => {
  type M = { elements: number[] };
  const camera = (window as unknown as { globalCamera: { matrixWorldInverse: M; projectionMatrix: M } }).globalCamera;
  const by = ({ elements: e }: M, v: number[]) => [0, 1, 2, 3].map((r) => v.reduce((sum, n, c) => sum + n * e[c * 4 + r], 0));
  const [a, b, , w] = by(camera.projectionMatrix, by(camera.matrixWorldInverse, [x, y, z, 1]));
  const box = document.querySelector('canvas')!.getBoundingClientRect();
  return { x: box.left + ((a / w + 1) / 2) * box.width, y: box.top + ((1 - b / w) / 2) * box.height };
}, at);

test('an enemy dragged onto an overpass stands on it, for the GM and a player, and is back on the street once dragged off (2026-12-24)', async ({ page, browser, request }, info) => {
  test.setTimeout(120_000);
  const gm = await gmToken(request);
  await asGm(request, gm, 'post', '/api/maps/clear');
  // Alone on the map: another test's token could be in front of it.
  for (const l of await asGm(request, gm, 'get', '/api/locations') as { id: number }[]) await request.delete(`/api/locations/${l.id}`, { headers: { Authorization: `Bearer ${gm}` } });
  // From left to right through the middle, 10 up and 10 wide, a ramp of 25 at each end.
  await asGm(request, gm, 'post', '/api/overpasses', { points: [{ x: -50, z: 0 }, { x: 50, z: 0 }], height: 10, width: 10, ramp_length: 25, pillar_spacing: 12 });
  const made = await asGm(request, gm, 'post', '/api/locations', { name: 'Span Lurker', description: '', shape: 'enemy_rhombus', x: 0, y: 0.1, z: 25, width: 2, height: 2, depth: 2, color: '#ff0000', owner: 'SYSTEM' });
  const id = made.data[0].id as number;
  const kept = async () => (await asGm(request, gm, 'get', '/api/locations') as (Place & { id: number })[]).find((l) => l.id === id)!;

  await page.setViewportSize({ width: 1000, height: 700 });
  await signInAsGm(page);
  await page.getByRole('button', { name: 'HIDE_DASHBOARD', exact: true }).click();
  const player = { username: `e2e_onbridge${info.retry ? `_${info.retry + 1}` : ''}`, password: 'e2e-player-password' };
  await approvedPlayer(request, gm, player);
  const context = await browser.newContext({ baseURL: info.project.use.baseURL, viewport: { width: 640, height: 480 } });
  const theirs = await context.newPage();
  await signInAsPlayer(theirs, player);

  /** How high it is drawn, its middle half a unit over what it stands on. */
  const height = async (on: Page) => (await drawn(on, id))?.y ?? -1;
  await expect.poll(() => height(page), { timeout: 30_000 }).toBeCloseTo(0.6, 1);
  /** An enemy is drawn this much over its place, clear of the road: it grows as the camera goes further out, and is lifted as much as it
   * grows (Rhombuses.tsx, EnemyRhombus; utils/tokenGem.ts, liftOff). Aimed at any lower, it depends on how it is turned. */
  const lift = (at: Place) => page.evaluate(({ x, y, z }) => {
    const from = (window as unknown as { globalCamera: { position: { x: number; y: number; z: number } } }).globalCamera.position;
    const across = 1.875 * Math.max(1, Math.hypot(from.x - x, from.y - y, from.z - z) / 120);
    return 0.625 * across + 0.05 - 0.5;
  }, at);
  /** Picked up by its middle and let go with its middle over that spot. */
  const drag = async (to: [number, number, number]) => {
    // Lying still: it glides to where it was let go.
    await expect.poll(async () => { const [a, l] = [(await drawn(page, id))!, await kept()]; return Math.hypot(a.x - l.x, a.z - l.z); }, { timeout: 20_000 }).toBeLessThan(0.1);
    const { x, y, z } = (await drawn(page, id))!;
    const up = await lift({ x, y, z });
    const [from, end] = [await seen(page, [x, y + up, z]), await seen(page, [to[0], to[1] + up, to[2]])];
    // Its name shows once the pointer is on it: before that it may still be growing in, which takes 3 seconds.
    await expect(async () => {
      await page.mouse.move(from.x, from.y - 150);
      await someFrames(page);
      await page.mouse.move(from.x, from.y);
      await expect(page.getByText('Span Lurker', { exact: true })).toBeVisible({ timeout: 1000 });
    }).toPass({ timeout: 20_000 });
    // As slowly as a hand would: all of it in one frame, the map takes it for nothing.
    await page.mouse.down();
    await someFrames(page);
    await page.mouse.move((from.x + end.x) / 2, (from.y + end.y) / 2, { steps: 8 });
    await page.mouse.move(end.x, end.y, { steps: 8 });
    await someFrames(page);
    await page.mouse.up();
    // Saved where it was let go, at the height it had.
    await expect.poll(async () => { const l = await kept(); return Math.hypot(l.x - to[0], l.z - to[2]); }, { timeout: 15_000 }).toBeLessThan(2);
    expect((await kept()).y).toBeCloseTo(0.1, 5);
  };

  // Up on the middle of the road, on both screens.
  await drag([0, 10.75, 0]);
  for (const on of [page, theirs]) await expect.poll(() => height(on), { timeout: 20_000 }).toBeCloseTo(10.75, 1);
  // Halfway up the ramp.
  await drag([-37.5, 5.75, 0]);
  for (const on of [page, theirs]) await expect.poll(async () => Math.abs(await height(on) - 5.75), { timeout: 20_000 }).toBeLessThan(0.9);
  // Off it, in front.
  await drag([-20, 0.6, 22]);
  for (const on of [page, theirs]) await expect.poll(() => height(on), { timeout: 20_000 }).toBeCloseTo(0.6, 1);

  await context.close();
  await asGm(request, gm, 'post', '/api/maps/clear');
});
