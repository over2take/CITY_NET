import { test, expect, type Page, type APIRequestContext, type Response } from '@playwright/test';
import { signInAsGm, signInAsPlayer, gmToken, asGm, approvedPlayer, someFrames } from './helpers';

// City Gen 2.0 from the GM's side (CG/city-journey): an area dragged out on the map and given an exact size, a METROPOLIS
// city with a river made from a seed and sent to a player who is watching, looked around with the area kept, made again the
// same from the same seed, brought back with UNDO, and kept through SAVE, NEW_MAP and LOAD. What stands on the map is read from the server each time.

type Row = Record<string, unknown> & { id: number };
type City = { locations: Row[]; roads: Row[]; overpasses: Row[]; water: Row[] };
const PARTS = ['locations', 'roads', 'overpasses', 'water'] as const;

/** The city's own rows. The players' tokens are in the same list as the buildings, and stay whatever becomes of the city:
 * a journey run before this one can have left some. */
const cityRows = (rows: Row[]) => rows.filter((row) => row.shape !== 'rhombus');
const cityOf = async (request: APIRequestContext, gm: string): Promise<City> => Object.fromEntries(
  await Promise.all(PARTS.map(async (part) => [part, cityRows(await asGm(request, gm, 'get', `/api/${part}`))]))) as City;
const sizeOf = (city: City) => PARTS.map((part) => city[part].length);
/** The city itself, whatever numbers its rows were given. */
const plan = (city: City) => JSON.stringify([
  city.roads.map(({ x1, z1, x2, z2, width, joined }) => [x1, z1, x2, z2, width, joined]),
  city.overpasses.map(({ points, height, width }) => [points, height, width]),
  city.water.map(({ points_json }) => points_json),
  city.locations.map(({ x, y, z, width, height, depth, rotation, shape }) => [x, y, z, width, height, depth, rotation, shape]).sort(),
]);

/** The generator's own report, read and put away. */
const generated = async (page: Page) => {
  const notice = page.locator('.admin-notice');
  await expect(notice).toContainText(/CITY GENERATED: \d+ SECTORS/, { timeout: 90_000 });
  await notice.getByRole('button', { name: 'ACKNOWLEDGE', exact: true }).click();
  await expect(notice).toBeHidden();
};

test.afterEach(async ({ request }) => {
  // Thousands of buildings, which the next journey's map would have to draw.
  await asGm(request, await gmToken(request), 'post', '/api/maps/clear');
});

test('a METROPOLIS city from a seed: made, looked around, made again the same, seen by a player, undone, saved and loaded', async ({ page, browser, request }, info) => {
  test.setTimeout(240_000);
  const gm = await gmToken(request);
  await asGm(request, gm, 'post', '/api/maps/clear');
  // Clearing the map keeps the players' tokens, and one that an earlier journey left where the bridge goes would leave the city without it.
  for (const { id } of await asGm(request, gm, 'get', '/api/locations') as Row[]) await asGm(request, gm, 'delete', `/api/locations/${id}`);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.setViewportSize({ width: 1366, height: 650 });
  await signInAsGm(page);

  // A player already at the table: how many of each part their own page was last given.
  const player = { username: `city_watcher_${info.retry + 1}`, password: 'watcher-pass-1' };
  await approvedPlayer(request, gm, player);
  const context = await browser.newContext({ baseURL: info.project.use.baseURL, viewport: { width: 640, height: 480 } });
  const watching = await context.newPage();
  const given: Record<string, number> = {};
  watching.on('response', async (res: Response) => {
    const part = PARTS.find((p) => new URL(res.url()).pathname === `/api/${p}`);
    if (part && res.ok()) given[part] = await res.json().then((rows) => cityRows(rows).length, () => given[part]);
  });
  await signInAsPlayer(watching, player);
  // Their token stands in the middle of where the city goes, and is still there after each step.
  const token = await asGm(request, gm, 'post', '/api/locations', {
    name: player.username, description: '', shape: 'rhombus', owner: player.username, x: 0, y: 0, z: 0, width: 1, height: 1, depth: 1,
  });
  const tokenStays = async (after: string) => expect(((await asGm(request, gm, 'get', '/api/locations')) as Row[])
    .filter((row) => row.owner === player.username).map((row) => row.id), after).toEqual([token.data[0].id]);

  // On a laptop's short window the panel's own buttons are all on the screen (they were past its bottom until 2026-12-24).
  await page.getByRole('button', { name: '+ CITY_GEN', exact: true }).click();
  const tab = (name: string) => page.getByRole('tab', { name, exact: true });
  const setting = (name: string) => page.getByRole('group', { name, exact: true });
  for (const at of ['BLOCKS', 'STREETS', 'PLAN']) {
    await tab(at).click();
    for (const name of ['GENERATE_CITY_GRID', 'REGENERATE']) await expect(page.getByRole('button', { name, exact: true })).toBeInViewport({ ratio: 1 });
  }

  // The area: dragged out on the map, then its size typed.
  await expect(page.getByText('SYSTEM_PROMPT: LEFT-CLICK + DRAG TO SELECT GENERATION AREA')).toBeVisible();
  await page.mouse.move(250, 150);
  await page.mouse.down();
  await page.mouse.move(650, 550, { steps: 8 });
  await page.mouse.up();
  await expect(page.getByText(/^\d+ × \d+ · METROPOLIS · DRY · SEED RANDOM$/)).toBeVisible();
  await expect(page.getByText('SYSTEM_PROMPT: LEFT-CLICK + DRAG TO SELECT GENERATION AREA')).toBeHidden();

  await page.getByLabel('WIDTH', { exact: true }).fill('200');
  await page.getByLabel('DEPTH', { exact: true }).fill('180');

  // METROPOLIS, which it starts on, with a river, parking and a seed.
  await expect(page.getByLabel('LAYOUT', { exact: true })).toHaveValue('METROPOLIS');
  await page.getByLabel('SEED', { exact: true }).fill('731');
  await tab('STREETS').click();
  await setting('WATER').getByRole('button', { name: 'RIVER', exact: true }).click();
  await tab('BLOCKS').click();
  await setting('PARKING').getByRole('button', { name: 'ON', exact: true }).click();
  await page.getByRole('button', { name: 'Details of PARKING' }).click();
  await page.getByLabel('GARAGES', { exact: true }).uncheck();
  await expect(setting('PARKING').getByText('STREET 80% · ALLEYS', { exact: true })).toBeVisible();
  const picked = page.getByText('200 × 180 · METROPOLIS · RIVER · SEED 731', { exact: true });
  await expect(picked).toBeVisible();
  await page.getByRole('button', { name: 'GENERATE_CITY_GRID', exact: true }).click();
  await generated(page);
  const first = await cityOf(request, gm);
  for (const [i, part] of PARTS.entries()) expect(sizeOf(first)[i], part).toBeGreaterThan(0);
  await expect.poll(() => PARTS.map((part) => given[part]), { timeout: 30_000 }).toEqual(sizeOf(first));

  // It goes to what was made by itself, with a line for each thing that was asked for, and the buttons are still on the short screen.
  await expect(tab('RESULT')).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByText(/^Seed 731\. /)).toBeVisible();
  await expect(page.getByRole('button', { name: /^\d+ Street lots/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /^\d+ Standalone garages/ })).toHaveCount(0);
  for (const name of ['NEW_AREA', 'GENERATE_CITY_GRID', 'REGENERATE']) await expect(page.getByRole('button', { name, exact: true })).toBeInViewport({ ratio: 1 });
  // The map is free to look around, a drag and a click on it both, and the area is still the one picked.
  const lookedFrom = () => page.evaluate(() => {
    const { position, quaternion } = (window as unknown as { globalCamera: { position: { x: number; z: number }; quaternion: { x: number } } }).globalCamera;
    return [position.x, position.z, quaternion.x].map((v) => Math.round(v * 100) / 100);
  });
  const above = await lookedFrom();
  await page.mouse.move(650, 400);
  await page.mouse.down();
  await page.mouse.move(450, 300, { steps: 6 });
  // Held as long as a hand would: the map moves only as it is drawn.
  await someFrames(page);
  await page.mouse.up();
  await expect.poll(async () => { const at = await lookedFrom(); return Math.hypot(at[0] - above[0], at[1] - above[1]); }).toBeGreaterThan(10);
  await page.mouse.move(600, 300);
  await page.mouse.down({ button: 'right' });
  await page.mouse.move(600, 150, { steps: 6 });
  await someFrames(page);
  await page.mouse.up({ button: 'right' });
  await expect.poll(async () => Math.abs((await lookedFrom())[2] - above[2])).toBeGreaterThan(0.05);
  await expect(picked).toBeVisible();
  // NEW_AREA looks straight down again to pick another, and LOOK_AROUND goes back with the same one.
  await page.getByRole('button', { name: 'NEW_AREA', exact: true }).click();
  await expect.poll(async () => Math.abs((await lookedFrom())[2] - above[2])).toBeLessThan(0.02);
  await page.getByRole('button', { name: 'LOOK_AROUND', exact: true }).click();
  await expect(picked).toBeVisible();

  // REGENERATE asks first, with how many it takes; the same seed gives the same city, down to the last building.
  const asked: string[] = [];
  page.on('dialog', (d) => { asked.push(d.message()); void d.accept(); });
  await page.getByRole('button', { name: 'REGENERATE', exact: true }).click();
  await generated(page);
  expect(asked).toEqual([expect.stringMatching(/^This removes \d+ generated structures\.$/)]);
  const again = await cityOf(request, gm);
  expect(again.locations[0].id).not.toBe(first.locations[0].id);
  expect(plan(again)).toBe(plan(first));
  await tokenStays('REGENERATE');

  // UNDO once, and the one there was is back: its own rows, not a likeness.
  const undo = async () => {
    const undone = page.waitForResponse((res) => res.url().endsWith('/api/undo'));
    await page.getByRole('button', { name: '⟲ UNDO', exact: true }).click();
    return (await undone).status();
  };
  expect(await undo()).toBe(200);
  const back = await cityOf(request, gm);
  expect(plan(back)).toBe(plan(first));
  expect(back.locations.map((l) => l.id)).toEqual(first.locations.map((l) => l.id));
  await tokenStays('UNDO');
  // Once more, and there is no city at all.
  expect(await undo()).toBe(200);
  expect(sizeOf(await cityOf(request, gm))).toEqual([0, 0, 0, 0]);
  await tokenStays('UNDO of the first');
  await page.getByRole('button', { name: 'GENERATE_CITY_GRID', exact: true }).click();
  await generated(page);

  // SAVE, NEW_MAP, LOAD: an empty map between, then the same city, bridges' looks and all.
  const name = `RIVER_CITY_${info.retry + 1}`;
  await page.getByRole('button', { name: 'CITY_DATA_BASE', exact: true }).click();
  await page.getByPlaceholder('MAP_DESIGNATION').fill(name);
  await page.getByRole('button', { name: 'SAVE', exact: true }).click();
  await expect(page.getByTitle('Populate Map Designation').filter({ hasText: name })).toBeVisible();
  await page.getByRole('button', { name: 'NEW_MAP', exact: true }).click();
  await page.getByRole('button', { name: 'PURGE_MAP', exact: true }).click();
  await expect.poll(async () => sizeOf(await cityOf(request, gm))).toEqual([0, 0, 0, 0]);
  await expect.poll(() => PARTS.map((part) => given[part]), { timeout: 30_000 }).toEqual([0, 0, 0, 0]);
  await tokenStays('NEW_MAP');
  await page.getByTitle('Populate Map Designation').filter({ hasText: name }).locator('..').getByRole('button', { name: 'LOAD', exact: true }).click();
  await expect.poll(async () => plan(await cityOf(request, gm)), { timeout: 30_000 }).toBe(plan(first));
  await expect.poll(() => PARTS.map((part) => given[part]), { timeout: 30_000 }).toEqual(sizeOf(first));
  await tokenStays('LOAD');

  expect(errors).toEqual([]);
  await context.close();
});
