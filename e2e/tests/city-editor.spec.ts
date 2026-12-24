import { test, expect, type Page, type APIRequestContext } from '@playwright/test';
import { signInAsGm, gmToken, asGm } from './helpers';

// The city editor's roads (CG/city-journey: the city editor had server tests and no journey). Drawn on the map itself
// by holding the left button and dragging, as a GM does: + DRAW_ROADS, FREE_DRAW and STRAIGHT, GENERATE_FROM_DRAWINGS; an
// OVERPASS on the same tool; then PURGE_ROADS, the ERASER taking one segment, the SELECTOR a whole path, and PURGE ALL
// OVERPASSES asked first. Each step checked on the server. Drawn left of the GM's panel, which covers the map's right.

type Seg = { id: number; x1: number; z1: number; x2: number; z2: number };
const roadsOf = async (request: APIRequestContext, gm: string): Promise<Seg[]> => asGm(request, gm, 'get', '/api/roads');
const overpassesOf = async (request: APIRequestContext, gm: string): Promise<{ id: number }[]> => asGm(request, gm, 'get', '/api/overpasses');

/** A drag across the map, left to right, at a height on the screen: what holding the button down and moving draws. */
const drag = async (page: Page, y: number, from: number, to: number) => {
  await page.mouse.move(from, y);
  await page.mouse.down();
  for (let x = from; x <= to; x += 15) await page.mouse.move(x, y, { steps: 2 });
  await page.mouse.up();
};

/**
 * A click on a road while PURGE_ROADS is open, until as many of these are left as there should be. Clicked again if not:
 * a road the map has just been given is hit only once it's drawn, which a click made at once can beat. Where a road was
 * taken from nothing is left to hit, so a click too many takes nothing.
 */
const clickRoad = async (page: Page, request: APIRequestContext, gm: string, x: number, y: number, of: Seg[], left: (n: number) => boolean) => {
  await expect(page.getByText(/^ROAD_SEGMENTS: \d+$/)).toHaveText(`ROAD_SEGMENTS: ${(await roadsOf(request, gm)).length}`);
  await expect(async () => {
    await page.mouse.move(x, y);
    await page.mouse.click(x, y);
    await expect.poll(async () => left((await roadsOf(request, gm)).filter((r) => of.some((o) => o.id === r.id)).length), { timeout: 2_000 }).toBe(true);
  }).toPass({ timeout: 30_000 });
};

/** The SYSTEM_ALERT said, then put away. */
const alertSays = async (page: Page, words: RegExp) => {
  const alert = page.getByText('!! SYSTEM_ALERT !!').locator('..');
  await expect(alert).toContainText(words);
  await alert.getByRole('button', { name: 'ACKNOWLEDGE', exact: true }).click();
  await expect(alert).toBeHidden();
};

test('roads drawn on the map: FREE_DRAW and STRAIGHT, an OVERPASS, then the ERASER, the SELECTOR and PURGE ALL OVERPASSES', async ({ page, request }) => {
  test.setTimeout(120_000);
  const gm = await gmToken(request);
  const before = await roadsOf(request, gm);
  const known = new Set(before.map((r) => r.id));
  await page.setViewportSize({ width: 1280, height: 800 });
  await signInAsGm(page);

  // FREE_DRAW: a path dragged along, made into segments.
  await page.getByRole('button', { name: '+ DRAW_ROADS', exact: true }).click();
  await expect(page.getByText('SYSTEM_PROMPT: HOLD LEFT-CLICK + DRAG TO DRAW PATH')).toBeVisible();
  await drag(page, 400, 250, 600);
  await expect(page.getByText('PATHS_DRAWN: 1', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'GENERATE_FROM_DRAWINGS', exact: true }).click();
  await alertSays(page, /DRAWN NETWORK GENERATED: \d+ SEGMENTS/);
  await expect.poll(async () => (await roadsOf(request, gm)).filter((r) => !known.has(r.id)).length).toBeGreaterThan(1);
  const free = (await roadsOf(request, gm)).filter((r) => !known.has(r.id));
  for (const r of free) known.add(r.id);

  // STRAIGHT: only where the drag began and ended, one segment, higher up the screen.
  await page.getByRole('button', { name: '+ DRAW_ROADS', exact: true }).click();
  await page.getByRole('button', { name: 'STRAIGHT', exact: true }).click();
  await drag(page, 220, 250, 600);
  await page.getByRole('button', { name: 'GENERATE_FROM_DRAWINGS', exact: true }).click();
  await alertSays(page, /DRAWN NETWORK GENERATED: 1 SEGMENTS/);
  await expect.poll(async () => (await roadsOf(request, gm)).filter((r) => !known.has(r.id)).length).toBe(1);
  const straight = (await roadsOf(request, gm)).filter((r) => !known.has(r.id));
  for (const r of straight) known.add(r.id);

  // OVERPASS, on the same tool: one span.
  const overpassesBefore = (await overpassesOf(request, gm)).length;
  await page.getByRole('button', { name: '+ DRAW_ROADS', exact: true }).click();
  await page.getByRole('button', { name: 'OVERPASS', exact: true }).click();
  await drag(page, 580, 250, 600);
  await page.getByRole('button', { name: 'GENERATE_FROM_DRAWINGS', exact: true }).click();
  await alertSays(page, /OVERPASS GENERATED: 1 SPAN(?!S)/);
  await expect.poll(async () => (await overpassesOf(request, gm)).length).toBe(overpassesBefore + 1);

  // PURGE_ROADS. The ERASER, to start: a click on the straight road takes that one segment, and one in the free road's
  // middle takes only that one, leaving the path in two.
  expect(free.length, 'segments enough for both halves to have several').toBeGreaterThanOrEqual(4);
  await page.getByRole('button', { name: 'PURGE_ROADS', exact: true }).click();
  await expect(page.getByText('ERASER MODE: CLICK SEGMENT TO DELETE')).toBeVisible();
  await clickRoad(page, request, gm, 425, 220, straight, (n) => n === 0);
  await clickRoad(page, request, gm, 425, 400, free, (n) => n === free.length - 1);
  // The SELECTOR: a click on each half takes all of it, the rest of the free road gone in two clicks.
  await page.getByRole('button', { name: 'SELECTOR', exact: true }).click();
  await expect(page.getByText('SELECTOR MODE: CLICK SEGMENT TO DELETE PATH')).toBeVisible();
  await clickRoad(page, request, gm, 265, 400, free, (n) => n > 0 && n < free.length - 1);
  await clickRoad(page, request, gm, 540, 400, free, (n) => n === 0);
  // Every road there was before is still there.
  expect((await roadsOf(request, gm)).filter((r) => before.some((b) => b.id === r.id))).toHaveLength(before.length);

  // PURGE_ALL_OVERPASSES asks first: CANCEL keeps them, CONFIRM takes them all.
  await page.getByRole('button', { name: 'PURGE_ALL_OVERPASSES', exact: true }).click();
  await expect(page.getByText(/^PURGE ALL \d+ OVERPASSES\?$/)).toBeVisible();
  await page.getByRole('button', { name: 'CANCEL', exact: true }).click();
  expect((await overpassesOf(request, gm)).length).toBe(overpassesBefore + 1);
  await page.getByRole('button', { name: 'PURGE_ALL_OVERPASSES', exact: true }).click();
  await page.getByRole('button', { name: 'CONFIRM', exact: true }).click();
  await alertSays(page, /ALL OVERPASSES PURGED/);
  await expect.poll(async () => (await overpassesOf(request, gm)).length).toBe(0);
});
