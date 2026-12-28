import { test, expect } from '@playwright/test';
import { signInAsGm, signInAsPlayer, gmToken, asGm, approvedPlayer } from './helpers';

// A player asks to edit a building (2026-12-17, a request from overseas the GM never saw): asked for while the GM is away, it is waiting
// when they sign in, on the dashboard's PLAYERS tab; still there after a reload; with the dashboard open on another tab, PLAYERS says one is
// waiting; APPROVE opens the player's editor, and the request is gone.
test('an edit request reaches a GM who was away, survives a reload, and is approved (2026-12-17)', async ({ browser, request }, info) => {
  test.setTimeout(120_000);
  const again = info.retry ? `_${info.retry + 1}` : '';
  const gm = await gmToken(request);
  const name = `ASKHALL${again}`;
  const hall = await asGm(request, gm, 'post', '/api/locations', { name, description: '', shape: 'box', x: 0, y: 0, z: 0, width: 24, height: 8, depth: 24 });
  const player = { username: `e2e_asker${again}`, password: 'e2e-player-password' };
  await approvedPlayer(request, gm, player);
  const open = () => browser.newContext({ baseURL: info.project.use.baseURL, viewport: { width: 1280, height: 800 } });

  // The player, with no GM here: picks the building on the map and asks.
  const theirs = await open();
  const mine = await theirs.newPage();
  await signInAsPlayer(mine, player);
  const ask = mine.getByRole('button', { name: 'REQUEST_EDITING_RIGHTS' });
  await expect(async () => {
    await mine.mouse.click(640, 400);
    await expect(ask).toBeVisible({ timeout: 1_500 });
  }).toPass({ timeout: 45_000 });
  await ask.click();

  const gms = await open();
  const page = await gms.newPage();
  await signInAsGm(page);
  const card = page.getByRole('heading', { name: `EDIT_REQUEST: ${player.username}` });
  const dashboard = page.getByRole('button', { name: 'SHOW_DASHBOARD' });
  if (await dashboard.isVisible()) await dashboard.click();
  const tab = page.getByRole('button', { name: /^PLAYERS/ });
  await expect(tab).toHaveText('PLAYERS [1]', { timeout: 15_000 });
  await tab.click();
  await expect(card).toBeVisible();

  // Reloaded: still waiting, and the dashboard opened on it.
  await page.reload();
  await signInAsGm(page);
  await expect(tab).toHaveText('PLAYERS [1]', { timeout: 15_000 });
  await page.getByRole('button', { name: 'CITY', exact: true }).click();
  await expect(tab).toHaveClass(/unread-flash/);
  await tab.click();
  await page.getByRole('button', { name: 'APPROVE', exact: true }).click();
  await expect(card).toHaveCount(0);
  await expect(tab).toHaveText('PLAYERS');
  // In front of the building's own window, or the click has nowhere to land.
  await mine.getByPlaceholder('Description', { exact: true }).click({ timeout: 15_000 });
  await expect(mine.getByPlaceholder('Name', { exact: true })).toHaveValue(name);
  await theirs.close();
  await gms.close();
  // Off the map's middle again, for whatever runs after.
  await request.delete(`/api/locations/${hall.data[0].id}`, { headers: { Authorization: `Bearer ${gm}` } });
});

// The same for a bridge (CG/bridge-requests, 2026-12-24): asked for in its window, approved by its name, written about in the form that opens,
// without its looks, which are the GM's. Kicked out while editing, the player is a player again and can ask again.
test('a player is let in to write about a bridge, and kicked out the second time (2026-12-24)', async ({ browser, request }, info) => {
  test.setTimeout(150_000);
  const again = info.retry ? `_${info.retry + 1}` : '';
  const gm = await gmToken(request);
  const name = `ASKSPAN${again}`;
  await asGm(request, gm, 'post', '/api/water', { points: [{ x: -18, z: -70 }, { x: 18, z: -70 }, { x: 18, z: 70 }, { x: -18, z: 70 }] });
  const { id } = await asGm(request, gm, 'post', '/api/overpasses', { points: [{ x: -30, z: 0 }, { x: 30, z: 0 }], height: 6, width: 8, ramp_length: 12, pillar_spacing: 12 });
  await asGm(request, gm, 'put', `/api/overpasses/${id}`, { name });
  const player = { username: `e2e_spanasker${again}`, password: 'e2e-player-password' };
  await approvedPlayer(request, gm, player);
  const open = async () => {
    const context = await browser.newContext({ baseURL: info.project.use.baseURL, viewport: { width: 1280, height: 800 } });
    const page = await context.newPage();
    page.setDefaultTimeout(30_000);
    return page;
  };
  const [mine, page] = [await open(), await open()];
  await signInAsPlayer(mine, player);
  await signInAsGm(page);
  await page.getByRole('button', { name: /^PLAYERS/ }).click();

  await mine.getByRole('button', { name: 'QUICK_ACCESS', exact: true }).click();
  await mine.getByText(/DEFINED_STRUCTURES/).click();
  await mine.getByText(name, { exact: true }).click();
  const ask = mine.getByRole('button', { name: 'REQUEST_EDITING_RIGHTS' }), form = mine.getByRole('form', { name: 'Edit bridge' });
  const letIn = async () => {
    await ask.click();
    await expect(page.getByText(`TARGET: ${name}`, { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'APPROVE', exact: true }).click();
    await expect(form).toBeVisible();
  };
  await letIn();
  await expect(form.getByRole('group', { name: 'STYLE' })).toHaveCount(0);
  await expect(form.getByLabel('GM NOTES')).toHaveCount(0);
  // Clicked first: filling one in works even with a window in front of it, as there once was.
  await form.getByLabel('DESCRIPTION', { exact: true }).click();
  await form.getByLabel('DESCRIPTION', { exact: true }).fill('We hid here all winter.');
  await form.getByRole('button', { name: 'UPDATE_BRIDGE', exact: true }).click();
  await expect(form).toHaveCount(0);
  // A player again, reading what they wrote. What the page tells them goes with a click.
  const told = (words: string) => mine.getByRole('heading', { name: words });
  await told('TEMPORARY_ADMIN_ACCESS_REVOKED').click();
  await expect(mine.getByRole('tabpanel')).toHaveText('We hid here all winter.');
  expect((await asGm(request, gm, 'get', '/api/overpasses') as { id: number }[]).find((o) => o.id === id)).toMatchObject({ name, description: 'We hid here all winter.' });

  await letIn();
  await page.getByRole('button', { name: 'KICK_EDITOR', exact: true }).click();
  await expect(form).toHaveCount(0);
  await told('ACCESS_TO_DATA_POINT_REVOKED').click();
  await expect(mine.getByRole('button', { name: /_DASHBOARD$/ })).toHaveCount(0);
  await expect(ask).toBeVisible();
  await mine.context().close();
  await page.context().close();
});

// A bridge left here would be under another journey's clicks.
test.afterEach(async ({ request }) => { await asGm(request, await gmToken(request), 'post', '/api/maps/clear'); });
