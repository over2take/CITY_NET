import { test, expect, type Page, type Route } from '@playwright/test';
import { signInAsGm, signInAsPlayer, skipBoot, gmToken, asGm, approvedPlayer } from './helpers';

// The loading sign (CG/map-loading; approved mockup docs/mockups/map-loading.html). While the GM puts another saved city in place it says so above
// every window, to the GM with the city's name and to a player without it. A building's window of the old city closes, the map and the city tools wait,
// and chat works on. With no answer from the server the sign says that, and TRY AGAIN has it back.

/** Requests for that address wait until told. */
const hold = async (page: Page, address: string | RegExp) => {
  let release!: () => void;
  const gate = new Promise<void>((done) => { release = done; });
  const held: Promise<void>[] = [];
  await page.route(address, (route: Route) => { const sent = gate.then(() => route.continue()); held.push(sent); return sent; });
  // Sent on before the hold is taken off, or Playwright sends them on too.
  return async () => { release(); await Promise.all(held); await page.unroute(address); };
};
/** The building's row in QUICK_ACCESS. */
const row = async (page: Page, name: string) => {
  await page.getByRole('button', { name: 'QUICK_ACCESS', exact: true }).click();
  const list = page.locator('.quick-access-panel');
  await list.getByText(/DEFINED_STRUCTURES/).click();
  return list.getByText(name, { exact: true });
};
const sign = (page: Page) => page.getByLabel('The map is loading');
/** What is on top in the middle of the screen is the sign. */
const onTop = (page: Page) => page.evaluate(() => !!document.elementFromPoint(innerWidth / 2, innerHeight / 2)?.closest('.map-loading'));
/** The map itself, at a place no window covers. */
const mapPressed = (page: Page) => page.evaluate(() => getComputedStyle(document.querySelector('canvas')!).pointerEvents !== 'none');

test('another city: the sign for the GM and a player, the old building closed, chat working on, and no answer said so', async ({ page, browser, request }, info) => {
  const again = info.retry ? `_${info.retry + 1}` : '';
  const gm = await gmToken(request);
  const player = { username: `e2e_newcomer${again}`, password: 'e2e-player-password' };
  await approvedPlayer(request, gm, player);
  const city = `LANTERN BAY${again}`, tower = `Lantern Tower${again}`;
  await asGm(request, gm, 'post', '/api/locations', { name: tower, description: 'By the bay', shape: 'box', x: 0, y: 0, z: 0, width: 6, height: 12, depth: 6 });
  await asGm(request, gm, 'post', '/api/maps/save', { name: city });

  await signInAsGm(page);
  await expect(sign(page)).toHaveCount(0);
  const context = await browser.newContext({ baseURL: info.project.use.baseURL, viewport: { width: 1280, height: 800 } });
  const theirs = await context.newPage();
  theirs.setDefaultTimeout(30_000);
  await signInAsPlayer(theirs, player);
  await (await row(theirs, tower)).click();
  const site = theirs.getByText(`SITE.EXE · ${tower}`, { exact: true });
  await expect(site).toBeVisible();

  // The GM presses LOAD: named to them at once, and the panel and the map wait. The server has not said yes, so nothing closes for anyone.
  const answered = await hold(page, /\/api\/maps\/load\//);
  await page.getByRole('button', { name: 'CITY_DATA_BASE', exact: true }).click();
  await page.locator('.list-item').filter({ hasText: city }).getByRole('button', { name: 'LOAD', exact: true }).click();
  const unsaved = page.getByRole('button', { name: 'OVERWRITE_CURRENT', exact: true });
  if (await unsaved.isVisible()) await unsaved.click();
  await expect(sign(page)).toContainText(`LOADING ${city}`);
  await expect(sign(page)).toContainText('… Put the saved map in place');
  expect(await onTop(page)).toBe(true);
  expect(await mapPressed(page)).toBe(false);
  await expect(page.locator('[inert] .admin-panel')).toBeVisible();
  await expect(site).toBeVisible();

  // The server says yes: the player is told, without the name. The old city's window goes.
  const received = await hold(theirs, /\/api\/locations\?/);
  await answered();
  await expect(sign(theirs)).toContainText('THE GM IS CHANGING THE MAP');
  await expect(sign(theirs)).toContainText('… Receive the map');
  await expect(sign(theirs)).not.toContainText(city);
  await expect(site).toHaveCount(0);
  expect(await onTop(theirs)).toBe(true);
  expect(await mapPressed(theirs)).toBe(false);
  // Chat works on, and opens under the sign.
  await theirs.getByRole('button', { name: 'GLOBAL_CHAT', exact: true }).click();
  const line = theirs.getByPlaceholder('TYPE_GLOBAL_BROADCAST...');
  await line.fill('is it a new city?');
  await line.press('Enter');
  await expect(theirs.getByText('is it a new city?')).toBeVisible();
  expect(await onTop(theirs)).toBe(true);

  // It is there: the sign goes and the map answers again.
  await received();
  await expect(sign(theirs)).toHaveCount(0);
  await expect(sign(page)).toHaveCount(0);
  await expect.poll(() => mapPressed(theirs)).toBe(true);
  await expect(page.locator('[inert]')).toHaveCount(0);

  // Opening the map with no answer from the server: said so, asked again by itself or by the button.
  await skipBoot(theirs);
  await theirs.route(/\/api\/locations\?/, (route) => route.abort());
  await signInAsPlayer(theirs, player);
  await expect(sign(theirs)).toContainText('FAILED · Receive the map: no answer from the server. Trying again.');
  await expect(sign(theirs)).toContainText('LOADING THE MAP');
  await theirs.unroute(/\/api\/locations\?/);
  await sign(theirs).getByRole('button', { name: 'TRY AGAIN', exact: true }).click();
  await expect(sign(theirs)).toHaveCount(0);
  await expect(await row(theirs, tower)).toBeVisible();

  // NEW_MAP only empties the map, so there is no sign on either page, however long the server takes (owner, 2026-12-27).
  for (const p of [page, theirs]) await p.evaluate(() => {
    const seen = window as unknown as { signSeen: boolean };
    seen.signSeen = false;
    new MutationObserver(() => { seen.signSeen ||= !!document.querySelector('.map-loading'); }).observe(document.body, { childList: true, subtree: true });
  });
  const emptied = await hold(page, '**/api/maps/clear');
  await page.getByRole('button', { name: 'NEW_MAP', exact: true }).click();
  await page.getByRole('button', { name: 'PURGE_MAP', exact: true }).click();
  await expect(page.getByRole('button', { name: 'NEW_MAP', exact: true })).toBeDisabled();
  await page.waitForTimeout(700); // longer than the sign would wait
  await emptied();
  await expect(theirs.locator('.quick-access-panel').getByText(tower, { exact: true })).toHaveCount(0);
  await expect(page.getByPlaceholder('MAP_DESIGNATION')).toHaveValue('');
  for (const p of [page, theirs]) expect(await p.evaluate(() => (window as unknown as { signSeen: boolean }).signSeen)).toBe(false);
  await context.close();
});
