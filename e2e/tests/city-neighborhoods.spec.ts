import { test, expect, type Page } from '@playwright/test';
import { signInAsGm, gmToken, asGm } from './helpers';

// NEIGHBORHOODS in CITY_GENERATOR, as a GM uses it: it starts on NORMAL and says when the area picked is too small for them, OVERPASSES
// has the shapes of the ramps behind its cog, a city comes out with streets and buildings that lean and a highway over its river with ramps in a shape
// that is ticked, and with OFF the same area and seed is straight.
// What stands on the map is read from the server.

type Row = Record<string, number | string | null>;

/** The generator's own report, read and put away. */
const generated = async (page: Page) => {
  const notice = page.locator('.admin-notice');
  await expect(notice).toContainText(/CITY GENERATED: \d+ SECTORS/, { timeout: 90_000 });
  await notice.getByRole('button', { name: 'ACKNOWLEDGE', exact: true }).click();
  await expect(notice).toBeHidden();
};

test.afterEach(async ({ request }) => {
  await asGm(request, await gmToken(request), 'post', '/api/maps/clear');
});

test('a city in neighborhoods: room for them, streets and buildings that lean, and straight again with OFF', async ({ page, request }) => {
  test.setTimeout(180_000);
  const gm = await gmToken(request);
  await asGm(request, gm, 'post', '/api/maps/clear');
  // Nor a player's token that an earlier journey left, which the city would be built around.
  for (const { id } of await asGm(request, gm, 'get', '/api/locations') as { id: number }[]) await asGm(request, gm, 'delete', `/api/locations/${id}`);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('dialog', (d) => void d.accept());
  await page.setViewportSize({ width: 1366, height: 700 });
  await signInAsGm(page);
  await page.getByRole('button', { name: '+ CITY_GEN', exact: true }).click();
  await expect(page.getByText('SYSTEM_PROMPT: LEFT-CLICK + DRAG TO SELECT GENERATION AREA')).toBeVisible();
  await page.mouse.move(250, 150);
  await page.mouse.down();
  await page.mouse.move(650, 550, { steps: 8 });
  await page.mouse.up();

  const tab = (name: string) => page.getByRole('tab', { name, exact: true });
  const setting = (name: string) => page.getByRole('group', { name, exact: true });
  const size = async (width: string, depth: string) => {
    await tab('PLAN').click();
    await page.getByLabel('WIDTH', { exact: true }).fill(width);
    await page.getByLabel('DEPTH', { exact: true }).fill(depth);
    await expect(page.getByText(new RegExp(`^${width} × ${depth} · METROPOLIS`))).toBeVisible();
    await tab('STREETS').click();
  };

  // Too small for two of them: it says so, and the city will be an ordinary one, OVERPASSES and all.
  await size('200', '180');
  await expect(setting('NEIGHBORHOODS').getByRole('button', { name: 'NORMAL', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(setting('NEIGHBORHOODS').getByText(/^THIS AREA IS TOO SMALL.*280 × 280$/)).toBeVisible();
  await expect(setting('OVERPASSES').getByRole('button', { name: 'ON', exact: true })).toBeEnabled();
  // Large enough. OVERPASSES has a highway with ramps in every shape, less the one that isn't ticked.
  await size('460', '420');
  await expect(setting('NEIGHBORHOODS').getByText(/TOO SMALL/)).toHaveCount(0);
  await expect(setting('OVERPASSES').getByText('RAMPS: ALL 5 SHAPES', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Details of OVERPASSES', exact: true }).click();
  await page.getByRole('checkbox', { name: /^TRUMPET/ }).uncheck();
  await expect(setting('OVERPASSES').getByText('RAMPS: DIAMOND · TWO LOOPS · CLOVERLEAF · NEAR SIDE', { exact: true })).toBeVisible();

  await setting('WATER').getByRole('button', { name: 'RIVER', exact: true }).click();
  await tab('PLAN').click();
  await page.getByLabel('SEED', { exact: true }).fill('988');

  /** What came of it: how many streets away from the water run neither across nor up, how many of the larger buildings stand like that, the raised roads, and the shapes of the ramps. */
  const made = async () => {
    const [roads, locations, overpasses] = await Promise.all(['roads', 'locations', 'overpasses'].map((part) => asGm(request, gm, 'get', `/api/${part}`) as Promise<Row[]>));
    const long = roads.filter((r) => Math.hypot(Number(r.x1) - Number(r.x2), Number(r.z1) - Number(r.z2)) > 20);
    const leaning = long.filter((r) => Math.abs(Number(r.x1) - Number(r.x2)) > 3 && Math.abs(Number(r.z1) - Number(r.z2)) > 3);
    const large = locations.filter((l) => Number(l.y) < 1 && Number(l.width) * Number(l.depth) > 60 && Number(l.height) > 4);
    const turned = large.filter((l) => Math.abs(Math.sin(2 * Number(l.rotation ?? 0))) > 0.05);
    const first = overpasses.map((o) => JSON.parse(String(o.points))[0] as { highway?: boolean; shape?: { name: string } });
    return { streets: leaning.length / long.length, buildings: turned.length / large.length, highways: first.filter((p) => p.highway).length, ramps: first.flatMap((p) => p.shape?.name ?? []) };
  };
  await page.getByRole('button', { name: 'GENERATE_CITY_GRID', exact: true }).click();
  await generated(page);
  const hoods = await made();
  expect(hoods.streets).toBeGreaterThan(0.6);
  // About half of them, 47 to 53 in 100 by the browser and where the mouse put the area, where a straight city has about 16.
  expect(hoods.buildings).toBeGreaterThan(0.35);
  expect(hoods.highways).toBe(1);
  expect(hoods.ramps.length).toBeGreaterThan(1);
  expect(hoods.ramps).not.toContain('TRUMPET');
  // RESULT has the highway and each shape that was ticked, and goes to one that was made.
  await expect(page.getByRole('button', { name: /Highway/ })).toBeEnabled();
  await expect(page.getByText('Trumpet')).toHaveCount(0);
  await page.getByRole('button', { name: /Near side ramps|Diamond ramps|Two loops|Cloverleaf/ }).and(page.locator(':enabled')).first().click();

  // OFF, the same area and seed: straight streets.
  await tab('STREETS').click();
  await setting('NEIGHBORHOODS').getByRole('button', { name: 'OFF', exact: true }).click();
  await expect(page.getByText('CHANGES PENDING · REGENERATE TO SEE THEM', { exact: true })).toBeVisible();
  await expect(setting('OVERPASSES').getByRole('button', { name: 'ON', exact: true })).toBeEnabled();
  await page.getByRole('button', { name: 'REGENERATE', exact: true }).click();
  await generated(page);
  const straight = await made();
  expect(straight.streets).toBeLessThan(0.45);
  expect(straight.buildings).toBeLessThan(0.3);
  expect(errors).toEqual([]);
});
