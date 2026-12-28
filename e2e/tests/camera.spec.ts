import { test, expect, type Page, type APIRequestContext } from '@playwright/test';
import { signInAsGm, gmToken, asGm, someFrames } from './helpers';

// The camera, for real (the user, 2026-12-24: "There is a bug somewhere in that camera"): a zoom from QUICK_ACCESS ends on the place, a
// battle map is whole on the screen and leaves the city as it was, and the stream shows what the GM sees.

interface Cam { position: { x: number; y: number; z: number; clone: () => { set: (x: number, y: number, z: number) => { project: (c: unknown) => { x: number; y: number } } } }; zoom: number; updateMatrixWorld: () => void }
/** Where a place on the map is on the screen, in shares of the window's half: 0, 0 is its middle and 1 its edge. */
const seen = (page: Page, place: number[]) => page.evaluate(([x, y, z]) => {
  const c = (window as unknown as { globalCamera: Cam }).globalCamera;
  c.updateMatrixWorld();
  const at = c.position.clone().set(x, y, z).project(c);
  return [at.x, at.y];
}, place);
const pose = (page: Page) => page.evaluate(() => {
  const c = (window as unknown as { globalCamera?: Cam }).globalCamera;
  return c ? [c.position.x, c.position.y, c.position.z, c.zoom] : null;
});
const apart = (a: number[], b: number[]) => Math.hypot(...a.map((n, i) => n - b[i]));
/** The most any of three places is apart in two windows, in shares of the window's half. */
const apartOn = async (one: Page, other: Page) => {
  let most = 0;
  for (const p of [[0, 0, 0], [60, 10, -40], [-50, 0, 30]]) most = Math.max(most, apart(await seen(one, p), await seen(other, p)));
  return most;
};
/** Once the camera has come to rest: the same twice, a third of a second and a few frames apart. */
const atRest = async (page: Page) => {
  await expect.poll(async () => { const was = await pose(page); await page.waitForTimeout(300); await someFrames(page); const now = await pose(page); return was && now ? apart(was, now) : 99; }, { timeout: 20_000 }).toBeLessThan(0.02);
  return (await pose(page))!;
};
/** Until the map has the mouse there: not while the city is still loading (its sign is up, and the map takes no presses), nor under a window. */
const onMap = (page: Page, at: [number, number]) => expect.poll(() => page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.tagName, at), { message: 'the map under the mouse', timeout: 20_000 }).toBe('CANVAS');
/** A drag on the map, which has to have moved it. Where the camera then is. */
const drag = async (page: Page, button: 'left' | 'right', from: [number, number], to: [number, number]) => {
  await onMap(page, from);
  const was = await atRest(page);
  await page.mouse.move(...from);
  await page.mouse.down({ button });
  await page.mouse.move(...to, { steps: 8 });
  // Held as long as a hand would: over between two frames, it moves nothing.
  await someFrames(page);
  await page.mouse.up({ button });
  const now = await atRest(page);
  expect(apart(was, now), `a ${button} drag`).toBeGreaterThan(3);
  return now;
};

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
/** A named building off to the side of the map, with a battle map. */
const building = async (request: APIRequestContext, gm: string, name: string) => {
  const made = await asGm(request, gm, 'post', '/api/locations', { name, description: 'Far from the middle.', shape: 'box', x: 60, y: 0, z: -40, width: 10, height: 10, depth: 10 });
  const res = await request.post(`/api/locations/${made.data[0].id}/battle_maps`, {
    headers: { Authorization: `Bearer ${gm}` }, multipart: { designation: 'GROUND', image: { name: 'map.png', mimeType: 'image/png', buffer: PNG } },
  });
  expect(res.ok(), await res.text()).toBe(true);
};
const ready = async (page: Page) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await signInAsGm(page);
  await page.getByRole('button', { name: 'HIDE_DASHBOARD', exact: true }).click();
  await expect.poll(() => pose(page), { timeout: 15_000 }).not.toBeNull();
};
/** QUICK_ACCESS, opened: a press on the map closes it. */
const quickAccess = async (page: Page) => {
  const panel = page.locator('.quick-access-panel');
  await expect(panel).toHaveCount(0);
  await page.getByRole('button', { name: 'QUICK_ACCESS', exact: true }).click();
  return panel;
};
/** The building's line in it. */
const lineOf = async (page: Page, name: string) => {
  const panel = await quickAccess(page);
  await panel.getByText(/DEFINED_STRUCTURES/).click();
  return panel.locator('.list-item').filter({ hasText: name });
};

test('a zoom from QUICK_ACCESS ends right on the place, after the map was clicked and turned (2026-12-24)', async ({ page, request }, info) => {
  test.setTimeout(120_000);
  const name = `Zoom Tower${info.retry ? `_${info.retry + 1}` : ''}`;
  const gm = await gmToken(request);
  await building(request, gm, name);
  // Something behind every press, as in a city: on an empty map a click has nothing to turn around, and the zoom never missed.
  const square = await asGm(request, gm, 'post', '/api/locations', { name: '', description: '', shape: 'box', x: 0, y: 0, z: 0, width: 300, height: 1, depth: 300 });
  await ready(page);
  const tower = async () => (await lineOf(page, name)).getByRole('button', { name: '◎' });
  const origin = async () => (await quickAccess(page)).getByRole('button', { name: /RETURN_TO_ORIGIN/ });
  try {
    for (const [press, place] of [[tower, [60, 5, -40]], [origin, [0, 0, 0]]] as const) {
      await drag(page, 'right', [1000, 450], [860, 500]);
      await (await press()).click();
      await expect.poll(async () => { const [x, y] = await seen(page, [...place]); return Math.hypot(x, y); }, { timeout: 20_000 }).toBeLessThan(0.005);
      await atRest(page);
      const [x, y] = await seen(page, [...place]);
      expect(Math.hypot(x, y)).toBeLessThan(0.005);
    }
  } finally {
    await request.delete(`/api/locations/${square.data[0].id}`, { headers: { Authorization: `Bearer ${gm}` } });
  }
});

test('a battle map is whole on the screen, moves with the keys, and leaves the city as it was (2026-12-24)', async ({ page, request }, info) => {
  test.setTimeout(120_000);
  const name = `Camera Arena${info.retry ? `_${info.retry + 1}` : ''}`;
  await building(request, await gmToken(request), name);
  await ready(page);
  const city = await drag(page, 'left', [700, 450], [600, 520]);
  await (await lineOf(page, name)).click();

  await page.getByRole('button', { name: 'SHOW_DASHBOARD', exact: true }).click();
  await page.getByRole('button', { name: 'ENTER_BATTLE_MAP (1)' }).click();
  await expect(page.getByRole('button', { name: 'EXIT', exact: true })).toBeVisible({ timeout: 15_000 });
  // The map's foot, 100 from its middle, just inside the window's.
  const foot = async () => { const [x, y] = await seen(page, [0, 0, 100]); return [x, -y].map((n) => +n.toFixed(2)); };
  await expect.poll(foot, { timeout: 15_000 }).toEqual([0, 0.92]);
  await atRest(page);

  await page.locator('canvas').first().hover({ position: { x: 700, y: 120 } });
  await page.keyboard.down('KeyD');
  await expect.poll(async () => (await seen(page, [0, 0, 0]))[0], { timeout: 10_000 }).toBeLessThan(-0.1);
  await page.keyboard.up('KeyD');
  await page.locator('.quick-access-panel').getByRole('button', { name: /SHOW_WHOLE_MAP/ }).click();
  await expect.poll(foot, { timeout: 15_000 }).toEqual([0, 0.92]);

  await page.getByRole('button', { name: 'EXIT', exact: true }).click();
  await expect(page.getByRole('button', { name: 'EXIT', exact: true })).toHaveCount(0);
  await expect.poll(async () => apart((await pose(page))!, city), { timeout: 15_000 }).toBeLessThan(0.1);
});

test('the stream shows the city and a battle map as the GM sees them, in a window of another size (2026-12-24)', async ({ page, browser, request }, info) => {
  test.setTimeout(150_000);
  const name = `Stream Arena${info.retry ? `_${info.retry + 1}` : ''}`;
  await building(request, await gmToken(request), name);
  await ready(page);
  await drag(page, 'right', [700, 450], [540, 490]);
  await page.getByRole('button', { name: 'BROADCAST', exact: true }).click();
  await page.getByRole('button', { name: 'MIRROR', exact: true }).click();
  await page.getByRole('button', { name: 'BROADCAST', exact: true }).click();

  // Half the size, the same shape: everything where the GM has it.
  const context = await browser.newContext({ baseURL: info.project.use.baseURL, viewport: { width: 640, height: 360 } });
  const feed = await context.newPage();
  await feed.goto('/?streamer=true');
  const off = () => apartOn(page, feed);
  await expect.poll(() => pose(feed), { timeout: 30_000 }).not.toBeNull();
  await expect.poll(off, { timeout: 30_000 }).toBeLessThan(0.01);
  await drag(page, 'left', [700, 450], [600, 300]);
  await expect.poll(off, { timeout: 15_000 }).toBeLessThan(0.01);

  await (await lineOf(page, name)).click();
  await page.getByRole('button', { name: 'SHOW_DASHBOARD', exact: true }).click();
  await page.getByRole('button', { name: 'ENTER_BATTLE_MAP (1)' }).click();
  await expect(page.getByRole('button', { name: 'EXIT', exact: true })).toBeVisible({ timeout: 15_000 });
  await drag(page, 'left', [700, 300], [620, 340]);
  await expect.poll(off, { timeout: 20_000 }).toBeLessThan(0.01);
  expect((await pose(feed))![3]).toBeLessThan((await pose(page))![3]);
  await context.close();
});

test('the stream follows a GM who signs in after it opened, and again after their page is loaded anew (2026-12-24)', async ({ page, browser, request }, info) => {
  test.setTimeout(150_000);
  const name = `Reload Arena${info.retry ? `_${info.retry + 1}` : ''}`;
  await building(request, await gmToken(request), name);
  const context = await browser.newContext({ baseURL: info.project.use.baseURL, viewport: { width: 640, height: 360 } });
  const feed = await context.newPage();
  await feed.goto('/?streamer=true');
  await expect.poll(() => pose(feed), { timeout: 30_000 }).not.toBeNull();

  // Signed in, they are told a stream is open: the button has its ●.
  await ready(page);
  const broadcast = page.getByRole('button', { name: '● BROADCAST', exact: true });
  await broadcast.click({ timeout: 15_000 });
  await expect(page.getByText(/LIVE — \d/)).toBeVisible({ timeout: 10_000 });
  await page.getByRole('button', { name: 'MIRROR', exact: true }).click();
  await broadcast.click();
  const off = () => apartOn(page, feed);
  await drag(page, 'left', [700, 450], [600, 300]);
  await expect.poll(off, { timeout: 15_000 }).toBeLessThan(0.01);

  // Off a battle map by loading the page again: the stream comes along, and still moves with them.
  await (await lineOf(page, name)).click();
  await page.getByRole('button', { name: 'SHOW_DASHBOARD', exact: true }).click();
  await page.getByRole('button', { name: 'ENTER_BATTLE_MAP (1)' }).click();
  await expect(feed.getByText('GROUND', { exact: true })).toBeVisible({ timeout: 15_000 });
  await ready(page);
  await expect(feed.getByText('GROUND', { exact: true })).toHaveCount(0, { timeout: 15_000 });
  await drag(page, 'left', [700, 450], [620, 380]);
  await expect.poll(off, { timeout: 15_000 }).toBeLessThan(0.01);
  await context.close();
});

test('RENDER DISTANCE: NEAR brings the camera in and stops the zoom, kept after a refresh; NO LIMIT zooms out past it; a building is still clicked (2026-12-26)', async ({ page, request }, info) => {
  test.setTimeout(120_000);
  const name = `Reach Tower${info.retry ? `_${info.retry + 1}` : ''}`;
  // A place of its own: the other journeys' towers all stand on one spot, and a click finds whichever is on top.
  const spot = [-90, 5, 70];
  await asGm(request, await gmToken(request), 'post', '/api/locations', { name, description: '', shape: 'box', x: spot[0], y: 0, z: spot[2], width: 10, height: 10, depth: 10 });
  await ready(page);
  const away = async () => { const [x, y, z] = (await pose(page))!; return Math.hypot(x, y, z); };
  const reach = () => page.evaluate(() => (window as unknown as { globalCamera: { far: number } }).globalCamera.far);
  const pick = async (label: string) => {
    await page.getByRole('button', { name: 'SYSTEM_INFO', exact: true }).click();
    await page.getByRole('combobox', { name: 'Render distance' }).selectOption({ label });
    await page.getByRole('button', { name: 'SYSTEM_INFO', exact: true }).click();
  };
  /** The wheel, turned back over the middle of the map until the camera is that far. */
  const zoomOut = async (past: number) => {
    await page.mouse.move(700, 400);
    await expect.poll(async () => { await page.mouse.wheel(0, 600); return away(); }, { timeout: 30_000 }).toBeGreaterThan(past);
  };
  expect(await reach()).toBe(20000);
  await zoomOut(700);
  await pick('NEAR');
  await expect.poll(reach).toBe(700);
  await expect.poll(away, { timeout: 15_000 }).toBeLessThan(480);
  const near = await away();
  for (let i = 0; i < 6; i++) await page.mouse.wheel(0, 600);
  await atRest(page);
  expect(await away()).toBeLessThan(near + 80);

  await ready(page);
  await expect.poll(reach, { timeout: 15_000 }).toBe(700);
  await pick('NO LIMIT');
  await expect.poll(reach).toBe(20000);
  await zoomOut(700);

  // What is clicked is never drawn, and still catches the click.
  await (await lineOf(page, name)).getByRole('button', { name: '◎' }).click();
  await atRest(page);
  await page.getByRole('button', { name: 'QUICK_ACCESS', exact: true }).click();
  const box = (await page.locator('canvas').first().boundingBox())!, [x, y] = await seen(page, spot);
  await page.mouse.click(box.x + (x + 1) / 2 * box.width, box.y + (1 - y) / 2 * box.height);
  await expect(page.locator('.win95-title-bar').filter({ hasText: name.toUpperCase() })).toBeVisible({ timeout: 15_000 });
});
