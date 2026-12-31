import { test, expect, type Page } from '@playwright/test';
import { signInAsGm, gmToken, asGm } from './helpers';

// A city around a highway that is on the map already, as a GM makes one: it stays where it is, streets go on below it, nothing stands
// under it, it gets ramps, and RESULT has it. REGENERATE with another seed keeps it, and has other ramps on it.
// What stands on the map is read from the server.

type Row = Record<string, number | string | null>;
type Place = { x: number; z: number; shape?: { name: string } };

const generated = async (page: Page) => {
  const notice = page.locator('.admin-notice');
  await expect(notice).toContainText(/CITY GENERATED: \d+ SECTORS/, { timeout: 90_000 });
  await notice.getByRole('button', { name: 'ACKNOWLEDGE', exact: true }).click();
  await expect(notice).toBeHidden();
};

test.afterEach(async ({ request }) => {
  await asGm(request, await gmToken(request), 'post', '/api/maps/clear');
});

test('a city goes around a drawn highway, and so does the next one', async ({ page, request }) => {
  test.setTimeout(180_000);
  const gm = await gmToken(request);
  await asGm(request, gm, 'post', '/api/maps/clear');
  // Bent, and high all the way across the area. As DRAW_ROADS saves one.
  const height = (x: number) => 30 * Math.sin(x / 130);
  const line: Place[] = Array.from({ length: 101 }, (_, i) => ({ x: i * 8 - 400, z: height(i * 8 - 400) }));
  const look = { style: 'plain', sky: 0, banks: [0, 820], walk: false, lanes: 4 };
  const { id } = await asGm(request, gm, 'post', '/api/overpasses', {
    points: line.map((p, i) => (i ? p : { ...p, eased: true, highway: true, look, hand: true })), height: 9, width: 14, ramp_length: 60, pillar_spacing: 20,
  });

  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('dialog', (d) => void d.accept());
  await page.setViewportSize({ width: 1366, height: 700 });
  await signInAsGm(page);
  await page.getByRole('button', { name: '+ CITY_GEN', exact: true }).click();
  await page.mouse.move(250, 150);
  await page.mouse.down();
  await page.mouse.move(650, 550, { steps: 8 });
  await page.mouse.up();
  await page.getByRole('tab', { name: 'PLAN', exact: true }).click();
  await page.getByLabel('WIDTH', { exact: true }).fill('460');
  await page.getByLabel('DEPTH', { exact: true }).fill('400');
  await page.getByLabel('SEED', { exact: true }).fill('5');

  /** What came of it: the streets that cross below the highway, the buildings in its way, and the ids of the ramps. */
  const made = async () => {
    const [roads, locations, overpasses] = await Promise.all(['roads', 'locations', 'overpasses'].map((part) => asGm(request, gm, 'get', `/api/${part}`) as Promise<Row[]>));
    const side = (x: unknown, z: unknown) => Number(z) - height(Number(x)), first = overpasses.map((o) => ({ id: o.id, start: (JSON.parse(String(o.points)) as Place[])[0] }));
    return {
      below: roads.filter((r) => side(r.x1, r.z1) * side(r.x2, r.z2) < 0).length,
      inTheWay: locations.filter((l) => Number(l.height) > 1 && Math.abs(side(l.x, l.z)) < 6).length, buildings: locations.length,
      highways: first.filter(({ start }) => !start.shape).map((o) => o.id), ramps: first.filter(({ start }) => start.shape).map((o) => o.id),
    };
  };
  await page.getByRole('button', { name: 'GENERATE_CITY_GRID', exact: true }).click();
  await generated(page);
  const one = await made();
  expect(one.highways).toEqual([id]);
  expect(one.ramps.length).toBeGreaterThan(1);
  expect(one.below).toBeGreaterThan(1);
  expect(one.buildings).toBeGreaterThan(300);
  expect(one.inTheWay).toBe(0);
  await expect(page.getByRole('button', { name: /Overpasses that were here/ })).toBeEnabled();

  await page.getByRole('tab', { name: 'PLAN', exact: true }).click();
  await page.getByLabel('SEED', { exact: true }).fill('6');
  await page.getByRole('button', { name: 'REGENERATE', exact: true }).click();
  await generated(page);
  const two = await made();
  expect(two.highways).toEqual([id]);
  expect(two.ramps.length).toBeGreaterThan(1);
  expect(two.ramps.filter((ramp) => one.ramps.includes(ramp))).toEqual([]);
  expect(two.inTheWay).toBe(0);
  expect(errors).toEqual([]);
});
