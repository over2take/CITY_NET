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

/** Where a place on the ground is on the screen, once the map has stopped moving. */
const onScreen = async (page: Page, x: number, z: number) => {
  const now = () => page.evaluate(([x, z]) => {
    type M = { elements: number[] };
    const camera = (window as unknown as { globalCamera: { matrixWorldInverse: M; projectionMatrix: M } }).globalCamera;
    const by = ({ elements: e }: M, v: number[]) => [0, 1, 2, 3].map((r) => v.reduce((sum, n, c) => sum + n * e[c * 4 + r], 0));
    const [a, b, , w] = by(camera.projectionMatrix, by(camera.matrixWorldInverse, [x, 0, z, 1])), box = document.querySelector('canvas')!.getBoundingClientRect();
    return { x: box.left + ((a / w + 1) / 2) * box.width, y: box.top + ((1 - b / w) / 2) * box.height };
  }, [x, z]);
  // The first look is only something to compare with: the poll asks a second time at once.
  let at = { x: Infinity, y: Infinity };
  await expect.poll(async () => { const was = at; at = await now(); return Number.isFinite(was.x) ? Math.hypot(at.x - was.x, at.y - was.y) : Infinity; }, { intervals: [300] }).toBeLessThan(.05);
  return at;
};

/** The SYSTEM_ALERT said, then put away. */
const alertSays = async (page: Page, words: RegExp) => {
  const alert = page.getByText('!! SYSTEM_ALERT !!').locator('..');
  await expect(alert).toContainText(words);
  await alert.getByRole('button', { name: 'ACKNOWLEDGE', exact: true }).click();
  await expect(alert).toBeHidden();
};

/** DRAW_ROADS and DRAW_WATER stay open until their X is pressed. */
const leave = (page: Page, tool: string) => page.getByRole('heading', { name: tool, exact: true }).locator('..').getByRole('button', { name: 'X', exact: true }).click();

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

  // STRAIGHT: only where the drag began and ended, one segment, higher up the screen. The page is still open for it.
  await page.getByRole('button', { name: 'STRAIGHT', exact: true }).click();
  await drag(page, 220, 250, 600);
  await page.getByRole('button', { name: 'GENERATE_FROM_DRAWINGS', exact: true }).click();
  await alertSays(page, /DRAWN NETWORK GENERATED: 1 SEGMENTS/);
  await expect.poll(async () => (await roadsOf(request, gm)).filter((r) => !known.has(r.id)).length).toBe(1);
  const straight = (await roadsOf(request, gm)).filter((r) => !known.has(r.id));
  for (const r of straight) known.add(r.id);

  // OVERPASS, on the same tool: one span.
  const overpassesBefore = (await overpassesOf(request, gm)).length;
  await page.getByRole('button', { name: 'OVERPASS', exact: true }).click();
  await drag(page, 580, 250, 600);
  await page.getByRole('button', { name: 'GENERATE_FROM_DRAWINGS', exact: true }).click();
  await alertSays(page, /OVERPASS GENERATED: 1 SPAN(?!S)/);
  await expect.poll(async () => (await overpassesOf(request, gm)).length).toBe(overpassesBefore + 1);

  // PURGE_ROADS. The ERASER, to start: a click on the straight road takes that one segment, and one in the free road's
  // middle takes only that one, leaving the path in two.
  expect(free.length, 'segments enough for both halves to have several').toBeGreaterThanOrEqual(4);
  await leave(page, 'DRAW_ROADS');
  await page.getByRole('button', { name: 'CLEAN_UP', exact: true }).click();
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

test('water drawn on the map: DRAWING_MODE saves the line SMOOTH or AS_DRAWN, and UNDO takes each back', async ({ page, request }) => {
  type P = { x: number; z: number };
  const gm = await gmToken(request);
  const waterOf = async () => (await asGm(request, gm, 'get', '/api/water')) as { id: number; points_json: string }[];
  const known = (await waterOf()).map((w) => w.id);
  const area = (p: P[]) => Math.abs(p.reduce((sum, a, i) => sum + a.x * p[(i + 1) % p.length].z - p[(i + 1) % p.length].x * a.z, 0)) / 2;
  /** How far the line turns, all told: a full circle is one. */
  const turns = (p: P[]) => p.reduce((sum, b, i) => {
    const a = p[(i + p.length - 1) % p.length], c = p[(i + 1) % p.length];
    return sum + Math.abs(Math.atan2((b.x - a.x) * (c.z - b.z) - (b.z - a.z) * (c.x - b.x), (b.x - a.x) * (c.x - b.x) + (b.z - a.z) * (c.z - b.z)));
  }, 0) / (2 * Math.PI);

  await page.setViewportSize({ width: 1280, height: 800 });
  await signInAsGm(page);
  await page.getByRole('button', { name: '+ DRAW_WATER', exact: true }).click();
  // SMOOTH unless the GM picks otherwise.
  await expect(page.getByRole('button', { name: 'SMOOTH', exact: true })).toHaveAttribute('aria-pressed', 'true');

  // The same lake twice, by a hand that shakes: every other point is 8 pixels farther out. It's saved when the button is let go.
  const saved: P[][] = [];
  for (const mode of ['AS_DRAWN', 'SMOOTH']) {
    await page.getByRole('button', { name: mode, exact: true }).click();
    await expect(page.getByRole('button', { name: mode, exact: true })).toHaveAttribute('aria-pressed', 'true');
    const at = (i: number): [number, number] => {
      const out = 120 + (i % 2) * 8, t = (i / 60) * 2 * Math.PI;
      return [420 + out * Math.cos(t), 420 + out * Math.sin(t)];
    };
    await page.mouse.move(...at(0));
    await page.mouse.down();
    for (let i = 1; i < 60; i++) await page.mouse.move(...at(i));
    await page.mouse.up();
    const fresh = async () => (await waterOf()).filter((w) => !known.includes(w.id));
    await expect.poll(async () => (await fresh()).length, { message: mode }).toBe(1);
    saved.push(JSON.parse((await fresh())[0].points_json) as P[]);
    await page.getByRole('button', { name: '⟲ UNDO', exact: true }).click();
    await expect.poll(async () => (await fresh()).length, { message: `${mode} undone` }).toBe(0);
  }
  const [drawn, smooth] = saved;
  expect(turns(drawn)).toBeGreaterThan(3);
  expect(turns(smooth)).toBeLessThan(1.5);
  expect(area(smooth) / area(drawn)).toBeGreaterThan(0.95);
  expect(area(smooth) / area(drawn)).toBeLessThan(1.05);
});

test('CLEAR_MAP in CLEAN_UP: asks about what is not saved, then empties the map and leaves the players on it', async ({ page, request }) => {
  const gm = await gmToken(request);
  const names = async () => ((await asGm(request, gm, 'get', '/api/locations')) as { name: string }[]).map((l) => l.name);
  await page.setViewportSize({ width: 1280, height: 800 });
  await signInAsGm(page);
  await page.getByRole('button', { name: 'CLEAN_UP', exact: true }).click();
  const thing = { description: '', x: 0, y: 0, z: 0, width: 4, height: 4, depth: 4 };
  await asGm(request, gm, 'post', '/api/locations', { ...thing, name: 'CLEARED_TOWER', shape: 'box' });
  await asGm(request, gm, 'post', '/api/locations', { ...thing, name: 'CLEAR_MAP_PLAYER', shape: 'rhombus', owner: 'CLEAR_MAP_PLAYER' });
  // The GM's page has heard of both, so it knows that something is not saved.
  await expect.poll(() => page.evaluate(() => (window as { hasUnsavedChanges?: boolean }).hasUnsavedChanges)).toBe(true);
  await page.getByRole('button', { name: 'CLEAR_MAP', exact: true }).click();
  await expect(page.getByText('UNSAVED_CHANGES_DETECTED. PROCEED_WITH_NEW_MAP?')).toBeVisible();
  await page.getByRole('button', { name: 'PROCEED', exact: true }).click();
  await expect(page.getByText('CLEAR_ACTIVE_MAP?')).toBeVisible();
  expect(await names()).toContain('CLEARED_TOWER');
  await page.getByRole('button', { name: 'PURGE_MAP', exact: true }).click();
  await expect.poll(names).not.toContain('CLEARED_TOWER');
  expect(await names()).toContain('CLEAR_MAP_PLAYER');
  await expect(page.getByRole('button', { name: 'CLEAR_MAP', exact: true })).toBeEnabled();
});

// CG/curved-decks (2026-12-30): an overpass drawn around a bend has the look of City Gen 2.0, and LEGACY draws one as before.
test('an overpass drawn around a bend: smooth, with lanes, and LEGACY as it was', async ({ page, request }) => {
  test.setTimeout(90_000);
  type Raised = { id: number; points: string; width: number; ramp_length: number };
  const gm = await gmToken(request), all = async (): Promise<Raised[]> => asGm(request, gm, 'get', '/api/overpasses');
  const known = new Set((await all()).map((o) => o.id)), fresh = async () => (await all()).filter((o) => !known.has(o.id));
  await page.setViewportSize({ width: 1280, height: 800 });
  await signInAsGm(page);
  /** Across the map and then up it. */
  const bend = async () => {
    await page.mouse.move(200, 640);
    await page.mouse.down();
    await page.mouse.move(520, 640, { steps: 16 });
    await page.mouse.move(520, 260, { steps: 16 });
    await page.mouse.up();
  };
  await page.getByRole('button', { name: '+ DRAW_ROADS', exact: true }).click();
  const draw = async (look: string) => {
    await page.getByRole('button', { name: 'OVERPASS', exact: true }).click();
    // As wide as four lanes.
    await page.getByText(/^ROAD_THICKNESS:/).locator('..').getByRole('slider').fill('9');
    await page.getByRole('button', { name: look, exact: true }).click();
    await bend();
    await page.getByRole('button', { name: 'GENERATE_FROM_DRAWINGS', exact: true }).click();
    await alertSays(page, /OVERPASS GENERATED: 1 SPAN(?!S)/);
  };
  await draw('2.0');
  await expect.poll(async () => (await fresh()).length).toBe(1);
  const [made] = await fresh(), points = JSON.parse(made.points) as { x: number; z: number; look?: { lanes?: number } }[];
  expect(points[0].look?.lanes).toBe(4);
  // The corner is a bend: nowhere does it turn more than a little from one point to the next.
  const turns = points.slice(1, -1).map((b, i) => {
    const a = points[i], c = points[i + 2], [x, z, u, v] = [b.x - a.x, b.z - a.z, c.x - b.x, c.z - b.z];
    return Math.abs(Math.atan2(x * v - z * u, x * u + z * v));
  });
  expect(Math.max(...turns)).toBeLessThan(0.35);
  expect(turns.reduce((sum, t) => sum + t, 0)).toBeGreaterThan(1.2);
  known.add(made.id);

  await draw('LEGACY');
  await expect.poll(async () => (await fresh()).length).toBe(1);
  expect(JSON.parse((await fresh())[0].points)[0].look).toBeUndefined();
});

// CG/raised-junctions (2026-12-30): HEIGHT decides where two overpasses cross. At the same height they join, and between that and going
// well over it the page says so and builds nothing.
test('an overpass drawn across another: too close is said and not built, and at the same height the two join', async ({ page, request }) => {
  test.setTimeout(90_000);
  type Raised = { id: number; points: string; height: number };
  const gm = await gmToken(request), all = async (): Promise<Raised[]> => asGm(request, gm, 'get', '/api/overpasses');
  // Nothing of an earlier test for these to cross.
  for (const { id } of await all()) await asGm(request, gm, 'delete', `/api/overpasses/${id}`);
  await page.setViewportSize({ width: 1280, height: 800 });
  await signInAsGm(page);
  const open = async () => {
    await page.getByRole('button', { name: '+ DRAW_ROADS', exact: true }).click();
    await page.getByRole('button', { name: 'OVERPASS', exact: true }).click();
    await page.getByText(/^ROAD_THICKNESS:/).locator('..').getByRole('slider').fill('9');
    // Short slopes, so both are level where they cross.
    await page.getByText('RAMP_LENGTH', { exact: true }).locator('../..').getByRole('slider').fill('15');
  };
  const height = (n: string) => page.getByText(/^HEIGHT:/).locator('..').getByRole('slider').fill(n);
  const generate = page.getByRole('button', { name: 'GENERATE_FROM_DRAWINGS', exact: true });
  await open();
  await drag(page, 420, 160, 760);
  await generate.click();
  await alertSays(page, /OVERPASS GENERATED: 1 SPAN(?!S)/);

  await height('10');
  await page.mouse.move(460, 200);
  await page.mouse.down();
  await page.mouse.move(460, 700, { steps: 24 });
  await page.mouse.up();
  await expect(page.getByRole('status').filter({ hasText: 'TOO CLOSE TO THE OVERPASS IT CROSSES' })).toContainText('OR TO 8 TO JOIN IT');
  await generate.click();
  await alertSays(page, /SET HEIGHT TO 13 OR MORE TO GO OVER IT/);
  expect(await all()).toHaveLength(1);

  await height('8');
  await expect(page.getByRole('status').filter({ hasText: /JOIN/ })).toHaveCount(0);
  await generate.click();
  await alertSays(page, /OVERPASS GENERATED: 1 SPAN(?!S)/);
  await expect.poll(async () => (await all()).map((o) => [o.height, JSON.parse(o.points)[0].joins])).toEqual([[8, true], [8, true]]);
});

// CG/street-or-highway (2026-12-30): a road that ends at a highway goes on as two one-way ramps, and what was picked stays picked.
test('a STREET drawn up to a highway gets its two ramps, and a HIGHWAY is drawn and saved as one', async ({ page, request }) => {
  test.setTimeout(90_000);
  type Raised = { id: number; points: string; width: number };
  const gm = await gmToken(request), all = async (): Promise<Raised[]> => asGm(request, gm, 'get', '/api/overpasses');
  for (const { id } of await all()) await asGm(request, gm, 'delete', `/api/overpasses/${id}`);
  // Longer than the map's first view, so it is level all along that.
  await asGm(request, gm, 'post', '/api/overpasses', { height: 8, width: 9, ramp_length: 40, pillar_spacing: 12,
    points: [{ x: -250, z: -30, eased: true, highway: true, look: { style: 'plain', sky: 0, banks: [0, 500], walk: false, lanes: 4 } }, { x: 250, z: -30 }] });
  await page.setViewportSize({ width: 1280, height: 800 });
  await signInAsGm(page);
  const open = async () => {
    await page.getByRole('button', { name: '+ DRAW_ROADS', exact: true }).click();
    await page.getByRole('button', { name: 'OVERPASS', exact: true }).click();
    await page.getByText(/^ROAD_THICKNESS:/).locator('..').getByRole('slider').fill('9');
    await page.getByText('RAMP_LENGTH', { exact: true }).locator('../..').getByRole('slider').fill('15');
  };
  const kind = page.getByRole('group', { name: 'THIS ROAD IS A' }), lanes = async () => (await all()).map((o) => JSON.parse(o.points)[0].look.lanes).sort();
  await open();
  await expect(kind.getByRole('button', { name: 'STREET' })).toHaveAttribute('aria-pressed', 'true');
  // Not from the lowest 40 of the screen: the map moves on by itself there.
  await page.mouse.move(420, 750);
  await page.mouse.down();
  await page.mouse.move(420, 145, { steps: 30 });
  await page.mouse.up();
  await expect(page.getByRole('status').filter({ hasText: 'RAMPS' })).toHaveText('TWO ONE-WAY RAMPS, ON AND OFF, FOR THE SIDE IT COMES TO.');
  await page.getByRole('button', { name: 'GENERATE_FROM_DRAWINGS', exact: true }).click();
  await alertSays(page, /OVERPASS GENERATED: 1 SPAN \/ 2 RAMPS/);
  await expect.poll(lanes).toEqual([1, 1, 4, 4]);

  await kind.getByRole('button', { name: 'HIGHWAY' }).click();
  await drag(page, 640, 560, 830);
  await page.getByRole('button', { name: 'GENERATE_FROM_DRAWINGS', exact: true }).click();
  await alertSays(page, /OVERPASS GENERATED: 1 SPAN(?!S)/);
  await expect.poll(async () => (await all()).filter((o) => JSON.parse(o.points)[0].highway).length).toBe(2);
  await leave(page, 'DRAW_ROADS');
  await open();
  await expect(kind.getByRole('button', { name: 'HIGHWAY' })).toHaveAttribute('aria-pressed', 'true');
});

// CG/its-ramps (2026-12-30): what each pick of ITS RAMPS makes of the same line, and what is saved.
test('ITS RAMPS at a highway: two on the NEAR SIDE, four with ALL WAYS, and AUTO picks what fits', async ({ page, request }) => {
  test.setTimeout(90_000);
  type Raised = { id: number; points: string };
  const gm = await gmToken(request), all = async (): Promise<Raised[]> => asGm(request, gm, 'get', '/api/overpasses');
  for (const { id } of await all()) await asGm(request, gm, 'delete', `/api/overpasses/${id}`);
  // Level all along what is seen of it, however far the wheel takes the map.
  await asGm(request, gm, 'post', '/api/overpasses', { height: 8, width: 9, ramp_length: 40, pillar_spacing: 12,
    points: [{ x: -600, z: 0, eased: true, highway: true, look: { style: 'plain', sky: 0, banks: [0, 1200], walk: false, lanes: 4 } }, { x: 600, z: 0 }] });
  await page.setViewportSize({ width: 1280, height: 800 });
  await signInAsGm(page);
  await page.getByRole('button', { name: '+ DRAW_ROADS', exact: true }).click();
  await page.getByRole('button', { name: 'OVERPASS', exact: true }).click();
  await page.getByText(/^ROAD_THICKNESS:/).locator('..').getByRole('slider').fill('9');
  await page.getByText('RAMP_LENGTH', { exact: true }).locator('../..').getByRole('slider').fill('15');
  const ways = page.getByRole('group', { name: 'ITS RAMPS' }), says = page.getByRole('status').filter({ hasText: 'RAMPS' }), pick = (name: string) => ways.getByRole('button', { name, exact: true }).click();
  await expect(ways.getByRole('button', { name: 'NEAR SIDE' })).toHaveAttribute('aria-pressed', 'true');
  // From farther off over the middle of the map, which stays where it is, until the lower half has room for all of it.
  const high = () => page.evaluate(() => (window as unknown as { globalCamera: { position: { y: number } } }).globalCamera.position.y), first = await high();
  await page.mouse.move(640, 400);
  await expect.poll(async () => { if (await high() < first * 4) await page.mouse.wheel(0, 300); return high(); }, { timeout: 30_000 }).toBeGreaterThan(first * 4);
  // From above the lowest 40 of the screen, where the map moves on by itself for as long as the mouse is there, to where the highway is seen.
  const end = await onScreen(page, 0, 2);
  await page.mouse.move(end.x, 740);
  await page.mouse.down();
  await page.mouse.move(end.x, end.y, { steps: 30 });
  await page.mouse.up();
  await expect(says).toHaveText('TWO ONE-WAY RAMPS, ON AND OFF, FOR THE SIDE IT COMES TO.');
  await pick('ALL WAYS');
  await expect(says).toHaveText('FOUR ONE-WAY RAMPS, EVERY WAY ON AND OFF, WITH A BRIDGE AND A LOOP.');
  await pick('AUTO');
  await expect(says).toHaveText(/^AUTO: ALL WAYS FITS HERE\. FOUR ONE-WAY RAMPS/);
  await page.getByRole('button', { name: 'GENERATE_FROM_DRAWINGS', exact: true }).click();
  await alertSays(page, /OVERPASS GENERATED: 1 SPAN \/ 4 RAMPS/);
  await expect.poll(async () => (await all()).map((o) => JSON.parse(o.points)[0].look.lanes).sort()).toEqual([1, 1, 1, 1, 4, 4]);
  // Still picked the next time.
  await leave(page, 'DRAW_ROADS');
  await page.getByRole('button', { name: '+ DRAW_ROADS', exact: true }).click();
  await expect(ways.getByRole('button', { name: 'AUTO' })).toHaveAttribute('aria-pressed', 'true');
});

// CG/highways-go-on (2026-12-30): a highway drawn on from the dot at the end of another is that one, only longer.
test('a HIGHWAY drawn on from the dot at the end of one makes that one longer, and one UNDO makes it as it was', async ({ page, request }) => {
  test.setTimeout(90_000);
  type Raised = { id: number; points: string; height: number; description: string | null };
  const gm = await gmToken(request), all = async (): Promise<Raised[]> => asGm(request, gm, 'get', '/api/overpasses');
  const ends = async () => (await all()).map((o) => { const p = JSON.parse(o.points); return [Math.round(p[0].x / 10) * 10, Math.round(p[p.length - 1].x / 10) * 10]; });
  for (const { id } of await all()) await asGm(request, gm, 'delete', `/api/overpasses/${id}`);
  await asGm(request, gm, 'post', '/api/overpasses', { height: 6, width: 9, ramp_length: 40, pillar_spacing: 12,
    points: [{ x: -300, z: 0, eased: true, highway: true, look: { style: 'plain', sky: 0, banks: [0, 290], walk: false, lanes: 4 } }, { x: -10, z: 0 }] });
  const [{ id }] = await all();
  await asGm(request, gm, 'put', `/api/overpasses/${id}`, { description: 'Tolls after dark.' });
  await page.setViewportSize({ width: 1280, height: 800 });
  await signInAsGm(page);
  await page.getByRole('button', { name: '+ DRAW_ROADS', exact: true }).click();
  await page.getByRole('button', { name: 'OVERPASS', exact: true }).click();
  await page.getByText(/^ROAD_THICKNESS:/).locator('..').getByRole('slider').fill('9');
  const kind = page.getByRole('group', { name: 'THIS ROAD IS A' });
  await kind.getByRole('button', { name: 'HIGHWAY' }).click();
  const from = await onScreen(page, -10, 0);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + 330, from.y - 60, { steps: 30 });
  await page.mouse.up();
  await expect(page.getByRole('status').filter({ hasText: 'GOES ON' })).toHaveText('IT GOES ON FROM THE HIGHWAY THERE, 6 HIGH AND 9 WIDE.');
  await page.getByRole('button', { name: 'GENERATE_FROM_DRAWINGS', exact: true }).click();
  await alertSays(page, /OVERPASS GENERATED: 1 SPAN(?!S)/);
  await expect.poll(async () => { const [o, ...more] = await all(); return [more.length, o.id, o.height, o.description, (await ends())[0][0], (await ends())[0][1] > 0]; }).toEqual([0, id, 6, 'Tolls after dark.', -300, true]);
  await asGm(request, gm, 'post', '/api/undo');
  await expect.poll(ends).toEqual([[-300, -10]]);
});

// CG/highways-go-on (2026-12-30): a raised road that comes down on the side of a street stops at its sidewalk, and the view stays from one layer to the other.
test('a HIGHWAY drawn onto a street stops at its sidewalk, from the same view as the street was drawn', async ({ page, request }) => {
  type Raised = { id: number; points: string };
  const gm = await gmToken(request), all = async (): Promise<Raised[]> => asGm(request, gm, 'get', '/api/overpasses');
  for (const { id } of await all()) await asGm(request, gm, 'delete', `/api/overpasses/${id}`);
  for (const { id } of await roadsOf(request, gm)) await asGm(request, gm, 'delete', `/api/roads/${id}`);
  await asGm(request, gm, 'post', '/api/roads', [{ x1: -120, z1: 30, x2: 0, z2: 30, width: 6 }, { x1: 0, z1: 30, x2: 120, z2: 30, width: 6 }]);
  await page.setViewportSize({ width: 1280, height: 800 });
  await signInAsGm(page);
  await page.getByRole('button', { name: '+ DRAW_ROADS', exact: true }).click();
  const high = () => page.evaluate(() => (window as unknown as { globalCamera: { position: { y: number } } }).globalCamera.position.y), first = await high();
  await page.mouse.move(640, 400);
  await expect.poll(async () => { if (await high() < first * 1.3) await page.mouse.wheel(0, 300); return high(); }, { timeout: 20_000 }).toBeGreaterThan(first * 1.3);
  const street = await onScreen(page, -20, 30);
  await page.getByRole('button', { name: 'OVERPASS', exact: true }).click();
  await page.getByRole('button', { name: 'HIGHWAY', exact: true }).click();
  await page.getByText(/^ROAD_THICKNESS:/).locator('..').getByRole('slider').fill('9');
  const now = await onScreen(page, -20, 30);
  expect(Math.hypot(now.x - street.x, now.y - street.y)).toBeLessThan(3);
  await page.mouse.move(now.x, 160);
  await page.mouse.down();
  await page.mouse.move(now.x, now.y, { steps: 20 });
  await page.mouse.up();
  await page.getByRole('button', { name: 'GENERATE_FROM_DRAWINGS', exact: true }).click();
  await alertSays(page, /OVERPASS GENERATED: 1 SPAN(?!S)/);
  // Half of the street and its sidewalk, from the middle: 4.5.
  await expect.poll(async () => (await all()).map((o) => Math.abs(30 - 4.7 - JSON.parse(o.points).pop().z) < .4)).toEqual([true]);
});

// CG/ramp-shapes (2026-12-30): a shape of ramps put down on the map with the mouse, what it takes away, and one UNDO.
test('a shape of ramps is put where a highway passes over a street, asks before a building goes, and is moved, removed and undone as one', async ({ page, request }) => {
  test.setTimeout(90_000);
  type Raised = { id: number; points: string };
  const gm = await gmToken(request), list = async <T,>(what: string): Promise<T[]> => asGm(request, gm, 'get', `/api/${what}`);
  for (const { id } of await list<Raised>('overpasses')) await asGm(request, gm, 'delete', `/api/overpasses/${id}`);
  for (const { id } of await roadsOf(request, gm)) await asGm(request, gm, 'delete', `/api/roads/${id}`);
  await asGm(request, gm, 'post', '/api/overpasses', { height: 8, width: 9, ramp_length: 40, pillar_spacing: 12,
    points: [{ x: -300, z: 0, eased: true, highway: true, look: { style: 'plain', sky: 0, banks: [0, 600], walk: false, lanes: 4 } }, { x: 300, z: 0 }] });
  await asGm(request, gm, 'post', '/api/roads', [{ x1: 0, z1: 200, x2: 0, z2: -200, width: 6, joined: 1 }, { x1: 230, z1: 200, x2: 230, z2: -200, width: 6, joined: 1 }]);
  // Where a ramp of a DIAMOND comes down.
  const made = await asGm(request, gm, 'post', '/api/locations', { name: 'RAMPSIDE DINER', x: 20, y: 0, z: 20, width: 12, height: 10, depth: 12, shape: 'box' });
  const diner = async () => (await list<{ id: number }>('locations')).filter((l) => l.id === made.data[0].id).length;
  const ramps = async () => (await list<Raised>('overpasses')).filter((o) => o.points.includes('"shape"')).length, all = async () => [await ramps(), (await roadsOf(request, gm)).length, await diner()];
  expect(await all()).toEqual([0, 2, 1]);
  await signInAsGm(page);
  const open = async () => {
    await page.getByRole('button', { name: '+ DRAW_ROADS', exact: true }).click();
    await page.getByRole('button', { name: 'OVERPASS', exact: true }).click();
  };
  await open();
  const panel = page.getByRole('region', { name: 'RAMPS TO THE STREET' }), ring = page.getByRole('button', { name: /^CROSSING 1: / });
  await expect(ring).toHaveAccessibleName('CROSSING 1: NO RAMPS');
  // Held, it snaps to the ring from beside it, and a click there puts it down.
  await panel.getByRole('button', { name: 'DIAMOND', exact: true }).click();
  const at = (await ring.boundingBox())!;
  await page.mouse.move(at.x - 60, at.y + 50);
  await expect(ring).toHaveAccessibleName('CROSSING 1: DIAMOND');
  await page.mouse.click(at.x - 60, at.y + 50);
  await expect(ring).toHaveAttribute('aria-pressed', 'true');
  await expect(panel.getByRole('status')).toHaveText(/^1 BUILDING \(1 WITH A NAME\) IN THE WAY\./);
  const generate = page.getByRole('button', { name: 'GENERATE_FROM_DRAWINGS', exact: true });
  page.once('dialog', (d) => { expect(d.message()).toContain('This removes 1 building (1 with a name).'); void d.accept(); });
  await generate.click();
  await alertSays(page, /RAMPS GENERATED: 4/);
  expect(await all()).toEqual([4, 6, 0]);
  // Known again as one thing.
  await expect(ring).toHaveAccessibleName('CROSSING 1: DIAMOND');
  await ring.click();
  await panel.getByRole('button', { name: 'REMOVE', exact: true }).click();
  await expect(ring).toHaveAccessibleName('CROSSING 1: NO RAMPS');
  await generate.click();
  await alertSays(page, /RAMPS REMOVED/);
  expect(await all()).toEqual([0, 2, 0]);
  // UNDO is on the same page.
  const undo = page.getByRole('button', { name: '⟲ UNDO', exact: true });
  await undo.click();
  await expect.poll(all).toEqual([4, 6, 0]);
  await expect(undo).toBeEnabled();
  await undo.click();
  await expect.poll(all).toEqual([0, 2, 1]);
  // The other crossing is too near the end of the highway: said with a shape picked, and nothing is built.
  await page.getByRole('button', { name: /^CROSSING 2: / }).focus();
  await page.keyboard.press('Enter');
  await panel.getByRole('button', { name: 'DIAMOND', exact: true }).click();
  await expect(panel.getByRole('status')).toHaveText(/^NO ROOM FOR DIAMOND: THE HIGHWAY IS TOO SHORT\. IT NEEDS ABOUT \d+ MORE AT ONE END/);
  await generate.click();
  await alertSays(page, /THE HIGHWAY IS TOO SHORT/);
  expect(await all()).toEqual([0, 2, 1]);
});

// CG/ramps-anywhere (2026-12-30): a shape of ramps with roads of its own, on ground where nothing crosses.
test('a shape of ramps goes on empty ground, joins the street close by, a street goes on from its dot, and it moves and goes as one', async ({ page, request }) => {
  test.setTimeout(90_000);
  type Raised = { id: number; points: string };
  const gm = await gmToken(request), all = async (): Promise<Raised[]> => asGm(request, gm, 'get', '/api/overpasses');
  for (const { id } of await all()) await asGm(request, gm, 'delete', `/api/overpasses/${id}`);
  for (const { id } of await roadsOf(request, gm)) await asGm(request, gm, 'delete', `/api/roads/${id}`);
  // A building another test left there would be in the way.
  const built = (await asGm(request, gm, 'get', '/api/locations') as { id: number; shape: string }[]).filter((l) => l.shape === 'box').map((l) => l.id);
  if (built.length) await asGm(request, gm, 'post', '/api/locations/batch-delete', { ids: built });
  await asGm(request, gm, 'post', '/api/roads', [{ x1: 0, z1: 60, x2: 0, z2: 120, width: 5 }]);
  /** The highway of the shape, and how many ramps and streets there are. */
  const highway = async () => (await all()).find((o) => o.points.includes('"piece"')), counts = async () => [(await all()).length, (await roadsOf(request, gm)).length];
  const middle = async () => { const p: { x: number; z: number }[] = JSON.parse((await highway())!.points); return [p[0], p[p.length - 1]].reduce((sum, { x, z }) => [sum[0] + x / 2, sum[1] + z / 2], [0, 0]).map(Math.round); };
  await page.setViewportSize({ width: 1280, height: 800 });
  await signInAsGm(page);
  await page.getByRole('button', { name: '+ DRAW_ROADS', exact: true }).click();
  await page.getByRole('button', { name: 'OVERPASS', exact: true }).click();
  const panel = page.getByRole('region', { name: 'RAMPS TO THE STREET' }), says = panel.getByRole('status'), ring = page.getByRole('button', { name: /^CROSSING \d: DIAMOND$/ }), generate = page.getByRole('button', { name: 'GENERATE_FROM_DRAWINGS', exact: true });
  await panel.getByRole('button', { name: 'DIAMOND', exact: true }).click();
  const here = await onScreen(page, 0, 0);
  await page.mouse.move(here.x - 40, here.y);
  await page.keyboard.press('r');
  await expect(panel.getByRole('slider', { name: 'TURNED: 15°' })).toBeVisible();
  await page.keyboard.press('Shift+R');
  await expect(panel.getByRole('slider', { name: 'TURNED: 0°' })).toBeVisible();
  await page.mouse.click(here.x, here.y);
  await expect(says).toHaveText(/^FOUR RAMPS\..* JOINED TO A STREET CLOSE BY\.$/);
  await expect(ring).toHaveAccessibleName('CROSSING 1: DIAMOND');
  await generate.click();
  await alertSays(page, /OVERPASS GENERATED: 1 SPAN \/ 4 RAMPS/);
  const [raised, streets] = await counts();
  expect([raised, await middle()]).toEqual([5, [0, 0]]);
  // The street of the shape, what leads from it to the other, that one, and one at the foot of each ramp.
  expect(streets).toBeGreaterThan(6);
  // From near the dot at the other end of its street, a street drawn by hand goes on from it.
  await page.getByRole('button', { name: 'ROAD', exact: true }).click();
  const dot = await onScreen(page, 5, -37), far = await onScreen(page, 5, -60);
  await page.mouse.move(dot.x, dot.y);
  await page.mouse.down();
  await page.mouse.move(far.x, far.y, { steps: 6 });
  await page.mouse.up();
  await generate.click();
  await alertSays(page, /DRAWN NETWORK GENERATED/);
  const ends = async () => { const own: { roads: number[][] } = JSON.parse((await highway())!.points)[0].piece; const [x1, z1] = own.roads[0]; return (await roadsOf(request, gm)).filter((r) => Math.hypot(r.x1 - x1, r.z1 - z1) < .1 || Math.hypot(r.x2 - x1, r.z2 - z1) < .1).length; };
  await expect.poll(ends).toBe(2);
  const drawn = (await counts())[1] - streets, id = (await highway())!.id;
  // All of it as one: turned and moved, with the same highway, then gone. The two other streets stay.
  await page.getByRole('button', { name: 'OVERPASS', exact: true }).click();
  await ring.click();
  await panel.getByRole('button', { name: 'MOVE', exact: true }).click();
  // Clear of the end of the street that was drawn, or that is in the way, and has a ring of its own.
  const there = await onScreen(page, -40, 10);
  await page.mouse.move(there.x + 30, there.y);
  await page.mouse.click(there.x, there.y);
  await expect(ring).toHaveAttribute('aria-pressed', 'true');
  await generate.click();
  await alertSays(page, /OVERPASS GENERATED: 1 SPAN \/ 4 RAMPS/);
  expect([(await counts())[0], await middle(), (await highway())!.id]).toEqual([5, [-40, 10], id]);
  await ring.click();
  await panel.getByRole('button', { name: 'REMOVE', exact: true }).click();
  await expect(ring).toHaveCount(0);
  await generate.click();
  await alertSays(page, /RAMPS REMOVED/);
  expect(await counts()).toEqual([0, 1 + drawn]);
  const undo = page.getByRole('button', { name: '⟲ UNDO', exact: true });
  await undo.click();
  await expect.poll(async () => (await counts())[0]).toBe(5);
  await expect(undo).toBeEnabled();
  await undo.click();
  await expect.poll(async () => (await highway()) && middle()).toEqual([0, 0]);
});
