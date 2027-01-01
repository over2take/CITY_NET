import { test, expect, type Page, type APIRequestContext } from '@playwright/test';
import { signInAsGm, signInAsPlayer, approvedPlayer, gmToken, asGm, openGameSystem, gameChoice, gamePicked } from './helpers';

// What is around a token on the city map, seen from far out (the user, 2026-12-22: "the icons and systems around tokens should always
// be above the token no matter the camera angle"). A token is drawn larger the further out the camera is; its health bar and icons
// stayed where they were, so the token covered the one and hid the other.

/** Its bar is some 65 of them, near and far; covered by the token, next to none. */
const BAR = 30;
/** How many dots of a 70% health bar's lime are around the middle of the map. */
const limeDots = async (page: Page) => {
  const shot = (await page.screenshot({ clip: { x: 440, y: 260, width: 160, height: 160 } })).toString('base64');
  return page.evaluate(async (png) => {
    const img = new Image();
    img.src = `data:image/png;base64,${png}`;
    await img.decode();
    const canvas = Object.assign(document.createElement('canvas'), { width: img.width, height: img.height });
    const draw = canvas.getContext('2d')!;
    draw.drawImage(img, 0, 0);
    const dots = draw.getImageData(0, 0, img.width, img.height).data;
    let n = 0;
    for (let i = 0; i < dots.length; i += 4) if (dots[i] > 90 && dots[i] < 200 && dots[i + 1] > 150 && dots[i + 1] > dots[i] * 1.3 && dots[i + 2] < 60) n += 1;
    return n;
  }, shot);
};

/** One token with a 70% health bar in the middle of the city map, and the bars on. */
const oneToken = async (request: APIRequestContext) => {
  const gm = await gmToken(request);
  await asGm(request, gm, 'post', '/api/settings', { key: 'show_health_bars', value: '1' });
  await asGm(request, gm, 'put', '/api/sheets/system', { system: 'generic' });
  // Alone on the map: another test's token could be in front of it.
  for (const l of await asGm(request, gm, 'get', '/api/locations') as { id: number }[]) await asGm(request, gm, 'delete', `/api/locations/${l.id}`);
  // The GM's own, as large as a player's.
  const made = await asGm(request, gm, 'post', '/api/locations', { name: 'Far Lantern', description: '', shape: 'rhombus', x: 0, y: 0, z: 0, width: 3.75, height: 3.75, depth: 3.75, color: '#4466cc', owner: 'e2e_gm', hp_current: 14, hp_max: 20, hp_temp: 0 });
  return { gm, id: made.data[0].id as number };
};

test('from far out a token\'s health bar and condition icons are still beside and above it (2026-12-22)', async ({ page, request }) => {
  test.setTimeout(120_000);
  const { gm, id } = await oneToken(request);
  await page.setViewportSize({ width: 1000, height: 700 });
  await signInAsGm(page);
  await page.getByRole('button', { name: 'HIDE_DASHBOARD', exact: true }).click();
  await expect.poll(() => limeDots(page), { timeout: 30_000 }).toBeGreaterThan(BAR);

  await asGm(request, gm, 'put', `/api/locations/${id}/conditions`, { conditions: [{ id: 'prone' }] });
  await expect(page.getByTestId('map-conditions')).toBeVisible({ timeout: 15_000 });
  // Right above it, not a token's width or more away, near and far (the user, 2026-12-22): how far the icons' foot is over the middle of
  // the screen, where the token is.
  const over = async () => { const box = await page.getByTestId('map-conditions').boundingBox(); return box ? 350 - (box.y + box.height) : 0; };
  await expect.poll(over, { timeout: 15_000 }).toBeLessThan(45);
  expect(await over()).toBeGreaterThan(8);
  // Further out twice, short of where the map is too far to be drawn. Half a second for the camera to be there each time.
  for (let i = 0; i < 2; i += 1) {
    await page.mouse.move(500, 340);
    await page.mouse.wheel(0, 400);
    await page.waitForTimeout(500);
    await expect.poll(() => limeDots(page), { timeout: 15_000 }).toBeGreaterThan(BAR);
    await expect(page.getByTestId('map-conditions')).toBeVisible();
    await expect.poll(over, { timeout: 15_000 }).toBeLessThan(45);
    expect(await over()).toBeGreaterThan(8);
  }
});

test('TOKEN_HEALTH_BARS and TOKEN_CONDITIONS on the GAME tab: off, the bar and the icons go from the GM\'s map and a player\'s at once; on, they are back (2026-12-22)', async ({ page, browser, request }, info) => {
  test.setTimeout(120_000);
  const { gm, id } = await oneToken(request);
  await asGm(request, gm, 'post', '/api/settings', { key: 'show_token_conditions', value: '1' });
  await asGm(request, gm, 'put', `/api/locations/${id}/conditions`, { conditions: [{ id: 'prone' }] });
  const player = { username: `e2e_healthbars${info.retry ? `_${info.retry + 1}` : ''}`, password: 'e2e-player-password' };
  await approvedPlayer(request, gm, player);
  await page.setViewportSize({ width: 1000, height: 700 });
  await signInAsGm(page);
  const context = await browser.newContext({ baseURL: info.project.use.baseURL, viewport: { width: 1000, height: 700 } });
  const theirs = await context.newPage();
  await signInAsPlayer(theirs, player);
  await expect.poll(() => limeDots(theirs), { timeout: 30_000 }).toBeGreaterThan(BAR);

  await openGameSystem(page, 'TABLE');
  const bars = gamePicked(page, 'TOKEN_HEALTH_BARS');
  await expect(bars).toHaveText('ON');
  await gameChoice(page, 'TOKEN_HEALTH_BARS').getByRole('button', { name: 'OFF', exact: true }).click();
  await expect(bars).toHaveText('OFF', { timeout: 15_000 });
  await expect.poll(() => limeDots(theirs), { timeout: 15_000 }).toBe(0);
  await page.getByRole('button', { name: 'HIDE_DASHBOARD', exact: true }).click();
  await expect.poll(() => limeDots(page), { timeout: 15_000 }).toBe(0);

  await page.getByRole('button', { name: 'SHOW_DASHBOARD', exact: true }).click();
  await openGameSystem(page, 'TABLE');
  await gameChoice(page, 'TOKEN_HEALTH_BARS').getByRole('button', { name: 'ON', exact: true }).click();
  await expect(bars).toHaveText('ON', { timeout: 15_000 });
  await expect.poll(() => limeDots(theirs), { timeout: 15_000 }).toBeGreaterThan(BAR);

  // The icons, the same way: the condition itself stays on.
  const icons = [page, theirs].map((p) => p.getByTestId('map-conditions'));
  for (const at of icons) await expect(at).toBeVisible({ timeout: 15_000 });
  const conditions = gamePicked(page, 'TOKEN_CONDITIONS');
  await expect(conditions).toHaveText('ON');
  await gameChoice(page, 'TOKEN_CONDITIONS').getByRole('button', { name: 'OFF', exact: true }).click();
  await expect(conditions).toHaveText('OFF', { timeout: 15_000 });
  for (const at of icons) await expect(at).toHaveCount(0, { timeout: 15_000 });
  await gameChoice(page, 'TOKEN_CONDITIONS').getByRole('button', { name: 'ON', exact: true }).click();
  await expect(conditions).toHaveText('ON', { timeout: 15_000 });
  for (const at of icons) await expect(at).toBeVisible({ timeout: 15_000 });
  await context.close();
});
