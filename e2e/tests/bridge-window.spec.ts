import { test, expect, type Page, type Locator } from '@playwright/test';
import { signInAsGm, signInAsPlayer, gmToken, asGm, approvedPlayer, someFrames } from './helpers';

// A bridge works like a building (CG/bridge-window; owner, 2026-12-24): clicked on the map it opens BRIDGE.EXE, the GM names it and writes about it in
// the admin panel, and it is then in everyone's QUICK_ACCESS and on the stream while picked. A road raised over dry land is a piece of street, so a click on it does nothing.

/** A place on the map as a point on the screen, by the map's own camera. */
const seen = (page: Page, at: [number, number, number]) => page.evaluate(([x, y, z]) => {
  type M = { elements: number[] };
  const camera = (window as unknown as { globalCamera: { matrixWorldInverse: M; projectionMatrix: M } }).globalCamera;
  const by = ({ elements: e }: M, v: number[]) => [0, 1, 2, 3].map((r) => v.reduce((sum, n, c) => sum + n * e[c * 4 + r], 0));
  const [a, b, , w] = by(camera.projectionMatrix, by(camera.matrixWorldInverse, [x, y, z, 1]));
  const box = document.querySelector('canvas')!.getBoundingClientRect();
  return { x: box.left + ((a / w + 1) / 2) * box.width, y: box.top + ((1 - b / w) / 2) * box.height };
}, at);
const clickMap = async (page: Page, at: [number, number, number]) => {
  const { x, y } = await seen(page, at);
  await page.mouse.click(x, y);
};
/** The middle of the one token on the map as it is drawn, once it is: a player's, 3.75 across, larger and lifted the further out the camera is
 * (Rhombuses.tsx, PlayerRhombus; utils/tokenGem.ts, liftOff). */
const tokenAt = (page: Page) => page.evaluate(() => {
  type Place = { x: number; y: number; z: number };
  const { activeRhombuses, globalCamera: { position: from } } = window as unknown as { activeRhombuses?: Record<number, Place>; globalCamera: { position: Place } };
  const [at] = Object.values(activeRhombuses ?? {});
  if (!at) return undefined;
  const across = 3.75 * Math.max(1, Math.hypot(from.x - at.x, from.y - at.y, from.z - at.z) / 100);
  return [at.x, at.y + Math.max(0, 0.625 * across + 0.05 - 3.75 / 2), at.z] as [number, number, number];
});
/** Clicked until it answers: a slow machine can still be putting the map up. */
const clickUntil = (page: Page, at: [number, number, number], what: Locator) => expect(async () => {
  await clickMap(page, at);
  await expect(what).toBeVisible({ timeout: 2_000 });
}).toPass({ timeout: 40_000 });

const title = (page: Page, name: string) => page.getByText(`BRIDGE.EXE · ${name}`, { exact: true });
const anyWindow = (page: Page) => page.getByText(/^BRIDGE\.EXE/);
const close = (page: Page) => page.locator('.win95-window').filter({ hasText: 'BRIDGE.EXE' }).locator('.win95-close-btn', { hasText: '×' }).click();
/** Two pictures on, by when a click that opens something has opened it. */
const settled = (page: Page) => page.evaluate(() => new Promise((done) => { requestAnimationFrame(() => requestAnimationFrame(done)); }));

/** From left to right, 6 up, with its middle at that z. */
const across = (z: number, from: number, to: number, look?: object) => ({
  points: [{ x: from, z, ...(look ? { eased: true, look } : {}) }, { x: to, z }], height: 6, width: 8, ramp_length: 12, pillar_spacing: 12,
});
/** Up on the road, a little off the middle, clear of a tower. */
const NEW: [number, number, number] = [-8, 6.3, 10];
const OLD: [number, number, number] = [-8, 6.3, -22];
const DRY: [number, number, number] = [52, 6.3, 24];

// Also when it fails: a bridge left here would be under another journey's clicks.
test.afterEach(async ({ request }) => { await asGm(request, await gmToken(request), 'post', '/api/maps/clear'); });

test('a bridge is clicked, named and found like a building, and an overpass is not (2026-12-24)', async ({ page, browser, request }, info) => {
  test.setTimeout(150_000);
  const gm = await gmToken(request);
  await asGm(request, gm, 'post', '/api/maps/clear');
  // Alone on the map: another test's token could be in front of it.
  for (const l of await asGm(request, gm, 'get', '/api/locations') as { id: number }[]) await request.delete(`/api/locations/${l.id}`, { headers: { Authorization: `Bearer ${gm}` } });
  const river = [{ x: -18, z: -70 }, { x: 18, z: -70 }, { x: 18, z: 70 }, { x: -18, z: 70 }];
  await asGm(request, gm, 'post', '/api/water', { points: river });
  // One of City Gen 2.0's, one drawn by hand, and one over dry land.
  const look = { style: 'needle', sky: 40, banks: [4, 52], walk: true };
  await asGm(request, gm, 'post', '/api/overpasses', across(10, -28, 28, look));
  const { id: old } = await asGm(request, gm, 'post', '/api/overpasses', across(-22, -30, 30));
  await asGm(request, gm, 'post', '/api/overpasses', across(24, 34, 70));
  await asGm(request, gm, 'post', '/api/locations', { name: 'Tollhouse', description: 'Shut.', shape: 'box', x: -60, y: 0, z: 30, width: 8, height: 10, depth: 8, color: '', owner: '' });
  type Saved = { id: number; name: string | null; description: string | null; npcs: string | null; isDanger: number };
  const saved = async () => (await asGm(request, gm, 'get', '/api/overpasses') as Saved[]).find((o) => o.id === old);

  page.setDefaultTimeout(30_000);
  await page.setViewportSize({ width: 1100, height: 760 });
  await signInAsGm(page);
  await page.getByRole('button', { name: 'HIDE_DASHBOARD', exact: true }).click();

  // The one from the generator, by a click on its road.
  await clickUntil(page, NEW, title(page, 'BRIDGE 1'));
  await expect(page.getByText(/^NEEDLE TOWER · [\d.]+ FT LONG/)).toBeVisible();
  await close(page);
  await expect(anyWindow(page)).toHaveCount(0);
  // The road over dry land is no bridge.
  await clickMap(page, DRY);
  await settled(page);
  await expect(anyWindow(page)).toHaveCount(0);

  // The hand-drawn one, named in the admin panel.
  await page.getByRole('button', { name: 'SHOW_DASHBOARD', exact: true }).click();
  await clickUntil(page, OLD, page.getByText('BRIDGE 2', { exact: true }));
  await page.getByRole('button', { name: 'EDIT', exact: true }).click();
  const form = page.getByRole('form', { name: 'Edit bridge' });
  await form.getByLabel('NAME', { exact: true }).fill('Rustwater Span');
  await form.getByLabel('DESCRIPTION', { exact: true }).fill('Half its lamps are out.');
  await form.getByLabel("WHO'S HERE", { exact: true }).fill('A toll gang');
  await form.getByRole('button', { name: 'Critical', exact: true }).click();
  await expect(form.getByLabel('GM NOTES')).toBeEnabled();
  await form.getByLabel('GM NOTES').fill('The gang works for the mayor.');
  await form.getByRole('button', { name: 'UPDATE_BRIDGE', exact: true }).click();
  await expect(page.getByText('CHANGES_SAVED', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'ACKNOWLEDGE', exact: true }).click();
  await expect(page.getByText('Rustwater Span', { exact: true })).toBeVisible();
  expect(await saved()).toMatchObject({ name: 'Rustwater Span', description: 'Half its lamps are out.', npcs: 'A toll gang', isDanger: 1 });
  expect(await asGm(request, gm, 'get', `/api/overpasses/${old}/gm-notes`)).toMatchObject({ notes: 'The gang works for the mayor.' });

  // Still picked, so the stream says what it is.
  const feedContext = await browser.newContext({ baseURL: info.project.use.baseURL, viewport: { width: 640, height: 360 } });
  const feed = await feedContext.newPage();
  await feed.goto('/?streamer=true');
  await expect(feed.getByText('Half its lamps are out.', { exact: true })).toBeVisible({ timeout: 30_000 });
  await expect(feed.getByText('Rustwater Span', { exact: true })).toBeInViewport();
  await feedContext.close();

  // A player finds it in QUICK_ACCESS and reads about it, without the GM's part.
  const player = { username: `e2e_bridgewindow${info.retry ? `_${info.retry + 1}` : ''}`, password: 'e2e-player-password' };
  await approvedPlayer(request, gm, player);
  const context = await browser.newContext({ baseURL: info.project.use.baseURL, viewport: { width: 1100, height: 760 } });
  const theirs = await context.newPage();
  theirs.setDefaultTimeout(30_000);
  await signInAsPlayer(theirs, player);
  await theirs.getByRole('button', { name: 'QUICK_ACCESS', exact: true }).click();
  await theirs.getByText('CRITICAL_SITES (1)').click();
  // Its row has the ! of a dangerous place before the name.
  await theirs.getByText('!Rustwater Span', { exact: true }).click();
  await expect(title(theirs, 'Rustwater Span')).toBeVisible();
  await expect(theirs.getByRole('tabpanel')).toHaveText('Half its lamps are out.');
  await theirs.getByRole('tab', { name: "WHO'S HERE" }).click();
  await expect(theirs.getByRole('tabpanel')).toHaveText('A toll gang');
  await expect(theirs.getByRole('tab', { name: 'GM NOTES' })).toHaveCount(0);
  await expect(theirs.getByRole('button', { name: 'BROADCAST_THIS' })).toHaveCount(0);
  // One thing is picked at a time, a bridge or a building.
  await theirs.getByText('DEFINED_STRUCTURES (1)').click();
  await theirs.getByText('Tollhouse', { exact: true }).click();
  await expect(theirs.getByText('SITE.EXE · Tollhouse', { exact: true })).toBeVisible();
  await expect(anyWindow(theirs)).toHaveCount(0);
  await theirs.getByText('!Rustwater Span', { exact: true }).click();
  await expect(title(theirs, 'Rustwater Span')).toBeVisible();
  await expect(theirs.getByText(/^SITE\.EXE/)).toHaveCount(0);
  await close(theirs);

  // Putting their token on a bridge with a click is not a click on the bridge.
  await theirs.getByRole('button', { name: 'CHARACTER_CONTROLS', exact: true }).click();
  await theirs.getByRole('button', { name: 'PLACE_MY_TOKEN' }).click();
  await someFrames(theirs);
  await clickMap(theirs, NEW);
  await expect(theirs.getByRole('button', { name: 'TOKEN_PLACED' })).toBeVisible();
  await settled(theirs);
  await expect(anyWindow(theirs)).toHaveCount(0);
  // Nor is one on the token that now stands there: that opens the token.
  await expect.poll(() => tokenAt(theirs)).toBeTruthy();
  // It is still growing in at first.
  await clickUntil(theirs, (await tokenAt(theirs))!, theirs.getByText(/^ID\.EXE/));
  await expect(anyWindow(theirs)).toHaveCount(0);

  // Taken down, it's gone for everyone.
  await page.getByRole('button', { name: 'DEL', exact: true }).click();
  await expect(page.getByText('DELETE BRIDGE [Rustwater Span]?')).toBeVisible();
  await page.getByRole('button', { name: 'CONFIRM', exact: true }).click();
  await expect.poll(saved).toBeUndefined();
  await theirs.getByRole('button', { name: 'QUICK_ACCESS', exact: true }).click();
  await expect(theirs.getByText(/CRITICAL_SITES/)).toHaveCount(0);

  await context.close();
});

/** How much of the map is lit around a place on it, in pixels: the lines of a building or a bridge, not the ground or the water.
 *  A selected one is lime, so red counts too. Measured with and without a graphics card (CI has none): arches add 500 or more. */
const litAround = async (page: Page, at: [number, number, number]) => {
  const { x, y } = await seen(page, at), size = 60;
  const shot = await page.screenshot({ clip: { x: x - size / 2, y: y - size / 2, width: size, height: size } });
  return page.evaluate(async (data) => {
    const picture = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
    const on = new OffscreenCanvas(picture.width, picture.height).getContext('2d')!;
    on.drawImage(picture, 0, 0);
    const { data: px } = on.getImageData(0, 0, picture.width, picture.height);
    let lit = 0;
    for (let i = 0; i < px.length; i += 4) if (px[i + 1] > 150 && px[i + 1] > px[i] + 40) lit++;
    return lit;
  }, shot.toString('base64'));
};

test('a bridge drawn by hand is given arches, seen before it is saved, and goes back to how it was (2026-12-24)', async ({ page, browser, request }, info) => {
  test.setTimeout(150_000);
  const gm = await gmToken(request);
  await asGm(request, gm, 'post', '/api/maps/clear');
  for (const l of await asGm(request, gm, 'get', '/api/locations') as { id: number }[]) await request.delete(`/api/locations/${l.id}`, { headers: { Authorization: `Bearer ${gm}` } });
  await asGm(request, gm, 'post', '/api/water', { points: [{ x: -18, z: -70 }, { x: 18, z: -70 }, { x: 18, z: 70 }, { x: -18, z: 70 }] });
  // Drawn in the app, a straight line has a point every few steps.
  const { id } = await asGm(request, gm, 'post', '/api/overpasses', { ...across(0, -30, 30), points: [-30, -12, 4, 19, 30].map((x) => ({ x, z: 0 })) });
  await asGm(request, gm, 'post', '/api/overpasses', { ...across(40, -30, 30), points: [{ x: -30, z: 40 }, { x: 0, z: 46 }, { x: 30, z: 40 }] });
  // A long wall close beside it: room for arches, and none for gates.
  await asGm(request, gm, 'post', '/api/locations', { name: '', description: '', shape: 'box', x: 0, y: 0, z: -11, width: 60, height: 8, depth: 8, color: '', owner: '' });
  type Saved = { id: number; style: string | null; tower_height: number | null; has_sidewalk: number | null; stands: string | null };
  const saved = async () => (await asGm(request, gm, 'get', '/api/overpasses') as Saved[]).find((o) => o.id === id);

  page.setDefaultTimeout(30_000);
  await page.setViewportSize({ width: 1100, height: 760 });
  await signInAsGm(page);
  const edit = page.getByRole('button', { name: 'EDIT', exact: true }), form = page.getByRole('form', { name: 'Edit bridge' });
  // A bent one has no styles.
  await clickUntil(page, [15, 6.3, 43], page.getByText('BRIDGE 2', { exact: true }));
  await edit.click();
  await expect(form.getByText('STYLES ARE FOR STRAIGHT BRIDGES. THIS ONE BENDS.')).toBeVisible();
  await expect(form.getByRole('group', { name: 'STYLE' })).toHaveCount(0);
  await form.getByRole('button', { name: 'CANCEL' }).click();

  await clickUntil(page, [-8, 6.3, 0], page.getByText('BRIDGE 1', { exact: true }));
  await edit.click();
  const style = form.getByRole('group', { name: 'STYLE' }), height = form.getByRole('slider', { name: 'TOWER HEIGHT' });
  await expect(style.getByRole('button', { name: 'AUTOMATIC (AS IT WAS)' })).toHaveAttribute('aria-pressed', 'true');
  await expect(height).toBeDisabled();
  await expect(style.getByRole('button', { name: 'NEON GATES' })).toBeDisabled();
  await expect(style.getByText('NEON GATES: A BUILDING IS IN THE WAY', { exact: true })).toBeVisible();
  // The top of an arch, where there is nothing yet.
  const crown: [number, number, number] = [0, 6.25 + 11.4, 5.95], before = await litAround(page, crown);
  await style.getByRole('button', { name: 'ARCHES' }).click();
  await expect.poll(() => litAround(page, crown)).toBeGreaterThan(before + 300);
  expect(await saved()).toMatchObject({ style: null, stands: null });
  // Left alone, it is as it was.
  await form.getByRole('button', { name: 'CANCEL' }).click();
  await expect.poll(() => litAround(page, crown)).toBeLessThan(before + 100);

  await edit.click();
  await style.getByRole('button', { name: 'ARCHES' }).click();
  await expect(form.getByText(/^TOWER HEIGHT: \d+ · AUTOMATIC$/)).toBeVisible();
  await height.focus();
  await height.press('End');
  await expect(form.getByText(/^TOWER HEIGHT: 40$/)).toBeVisible();
  await form.getByRole('group', { name: 'SIDEWALK' }).getByRole('button', { name: 'OFF' }).click();
  await form.getByRole('button', { name: 'UPDATE_BRIDGE', exact: true }).click();
  await expect(page.getByText('CHANGES_SAVED', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'ACKNOWLEDGE', exact: true }).click();
  expect(await saved()).toMatchObject({ style: 'arches', tower_height: 40, has_sidewalk: 0 });

  // Everyone reads what it is now.
  const player = { username: `e2e_bridgestyle${info.retry ? `_${info.retry + 1}` : ''}`, password: 'e2e-player-password' };
  await approvedPlayer(request, gm, player);
  const context = await browser.newContext({ baseURL: info.project.use.baseURL, viewport: { width: 1100, height: 760 } });
  const theirs = await context.newPage();
  theirs.setDefaultTimeout(30_000);
  await signInAsPlayer(theirs, player);
  await clickUntil(theirs, [-8, 6.3, 0], title(theirs, 'BRIDGE 1'));
  await expect(theirs.getByText(/^ARCHES · [\d.]+ FT LONG · [\d.]+ FT HIGH$/)).toBeVisible();

  // Back to how it was drawn.
  await edit.click();
  await expect(style.getByRole('button', { name: 'ARCHES' })).toHaveAttribute('aria-pressed', 'true');
  await style.getByRole('button', { name: 'AUTOMATIC (AS IT WAS)' }).click();
  await form.getByRole('button', { name: 'UPDATE_BRIDGE', exact: true }).click();
  await expect(page.getByText('CHANGES_SAVED', { exact: true })).toBeVisible();
  expect(await saved()).toMatchObject({ style: null, tower_height: null, has_sidewalk: null, stands: null });
  await expect(theirs.getByText(/^BRIDGE · [\d.]+ FT LONG$/)).toBeVisible();
  await context.close();
});
