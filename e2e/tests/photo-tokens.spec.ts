import path from 'node:path';
import fs from 'node:fs';
import { test, expect, type Page } from '@playwright/test';
import { signInAsGm, signInAsPlayer, approvedPlayer, gmToken, asGm, openGameSystem, gameChoice, gamePicked } from './helpers';

// Photo tokens (approved mockup docs/mockups/photo-tokens.html): the GM's TOKEN_STYLE turns every player's token into their picture on a ring in their
// color; each player picks their own ring, and whether anything moves on their own map.

const HEAD = fs.readFileSync(path.join(__dirname, '..', '..', 'frontend', 'public', 'npc-headshots', '1.png'));
/** Where the token is: in the middle of the map, a screen of 1000 by 700. */
const SPOT = { x: 440, y: 260, width: 120, height: 180 };
const PINK = '#ff20c0';

test.afterEach(async ({ request }) => { await asGm(request, await gmToken(request), 'post', '/api/settings', { key: 'token_style', value: 'rhombus' }); });

/** How many dots there are of the token's own pink, and of the gray of the head on it. */
const seen = async (page: Page) => {
  const shot = (await page.screenshot({ clip: SPOT })).toString('base64');
  return page.evaluate(async (png) => {
    const img = new Image();
    img.src = `data:image/png;base64,${png}`;
    await img.decode();
    const k = Object.assign(document.createElement('canvas'), { width: img.width, height: img.height }), g = k.getContext('2d')!;
    g.drawImage(img, 0, 0);
    const { data } = g.getImageData(0, 0, k.width, k.height);
    let pink = 0, gray = 0;
    for (let i = 0; i < data.length; i += 4) {
      const [r, gr, b] = [data[i], data[i + 1], data[i + 2]];
      if (r > 120 && r > gr * 2 && b > gr * 1.5) pink += 1;
      if (Math.max(r, gr, b) > 60 && Math.max(r, gr, b) - Math.min(r, gr, b) < 45) gray += 1;
    }
    return { pink, gray };
  }, shot);
};

test('the GM turns tokens into photos; a player picks their ring, which everyone sees, and stops it moving on their own map (2026-12-27)', async ({ page, browser, request }, info) => {
  test.setTimeout(150_000);
  const again = info.retry ? `_${info.retry + 1}` : '';
  const player = { username: `e2e_photo_token${again}`, password: 'e2e-player-password' };
  const gm = await gmToken(request);
  await asGm(request, gm, 'put', '/api/sheets/system', { system: 'generic' });
  await asGm(request, gm, 'post', '/api/settings', { key: 'token_style', value: 'rhombus' });
  await approvedPlayer(request, gm, player);
  // Alone on the map.
  for (const l of await asGm(request, gm, 'get', '/api/locations') as { id: number }[]) await request.delete(`/api/locations/${l.id}`, { headers: { Authorization: `Bearer ${gm}` } });
  await asGm(request, gm, 'post', '/api/locations', { name: player.username, owner: player.username, x: 0, y: 0, z: 0, width: 3.75, height: 3.75, depth: 3.75, hp_current: 10, hp_max: 10, hp_temp: 0, shape: 'rhombus', color: PINK });
  const mine = async () => (await asGm(request, gm, 'get', '/api/locations') as { owner: string; token_ring: string | null; portrait_url: string | null }[]).find((l) => l.owner === player.username)!;

  const context = await browser.newContext({ baseURL: info.project.use.baseURL, viewport: { width: 1000, height: 700 } });
  const theirs = await context.newPage();
  // Their color as they have it in this browser: another there would be put on the token as they come in.
  await theirs.addInitScript((c) => localStorage.setItem('rhombusColor', c), PINK);
  await signInAsPlayer(theirs, player);
  await theirs.getByRole('button', { name: 'CHARACTER_CONTROLS', exact: true }).click();
  await theirs.getByRole('button', { name: 'CHARACTER_SHEET', exact: true }).click();
  const sheet = theirs.locator('.win95-window').filter({ hasText: 'SHEET.EXE' });
  await sheet.locator('label', { hasText: 'UPLOAD' }).locator('input').setInputFiles({ name: 'head.png', mimeType: 'image/png', buffer: HEAD });
  await expect.poll(async () => (await mine()).portrait_url, { timeout: 15_000 }).toBeTruthy();
  await theirs.keyboard.press('Escape');
  await expect(sheet).toBeHidden();
  // A rhombus is all their color, and there is no ring to pick.
  const ring = theirs.getByRole('button', { name: /^TOKEN_RING: / });
  await expect(ring).toHaveCount(0);

  // The GM's own hand on the GAME tab: at once on everyone's map.
  await page.setViewportSize({ width: 1000, height: 700 });
  await signInAsGm(page);
  await openGameSystem(page, 'TABLE');
  const style = gamePicked(page, 'TOKEN_STYLE');
  await expect(style).toHaveText('RHOMBUS');
  await page.getByRole('button', { name: 'HIDE_DASHBOARD', exact: true }).click();
  await expect.poll(async () => (await seen(page)).pink, { timeout: 30_000 }).toBeGreaterThan(150);
  // Some gray is there already: the map's own lines, and the shade of a rhombus.
  const before = (await seen(page)).gray;
  await page.getByRole('button', { name: 'SHOW_DASHBOARD', exact: true }).click();
  await openGameSystem(page, 'TABLE');
  await gameChoice(page, 'TOKEN_STYLE').getByRole('button', { name: 'PHOTO', exact: true }).click();
  await expect(style).toHaveText('PHOTO', { timeout: 15_000 });
  await page.getByRole('button', { name: 'HIDE_DASHBOARD', exact: true }).click();
  await expect.poll(async () => (await seen(page)).gray, { timeout: 15_000 }).toBeGreaterThan(before + 200);

  // Theirs to pick, kept with their character, and on the GM's map.
  await expect(ring).toHaveAccessibleName('TOKEN_RING: PLAIN', { timeout: 15_000 });
  await ring.click();
  await expect(theirs.getByRole('group', { name: 'Rings' }).getByRole('button')).toHaveCount(13);
  const plain = (await seen(page)).pink;
  await theirs.getByRole('button', { name: 'HAZARD', exact: true }).click();
  await expect.poll(async () => (await mine()).token_ring, { timeout: 15_000 }).toBe('hazard');
  await expect.poll(async () => (await seen(page)).pink, { timeout: 15_000 }).toBeLessThan(plain * 0.8);
  await expect(ring).toHaveAccessibleName('TOKEN_RING: HAZARD');

  // It turns, till they say otherwise, on theirs alone. The clock and the map's own water and cars aren't in the shot.
  const at = theirs.getByRole('button', { name: 'CHARACTER_CONTROLS', exact: true });
  await at.click();
  const moves = async (p: Page) => { const one = await p.screenshot({ clip: SPOT }); await p.waitForTimeout(700); return !one.equals(await p.screenshot({ clip: SPOT })); };
  await expect.poll(() => moves(theirs), { timeout: 20_000 }).toBe(true);
  await theirs.getByRole('button', { name: 'SYSTEM_INFO', exact: true }).click();
  await theirs.getByRole('combobox', { name: 'Token animation' }).selectOption('off');
  await theirs.getByRole('button', { name: 'SYSTEM_INFO', exact: true }).click();
  await expect.poll(() => moves(theirs), { timeout: 20_000 }).toBe(false);
  expect(await moves(page)).toBe(true);
  await context.close();
  // Kept on their account: off in another browser of theirs too, the ring still their own.
  const elsewhere = await browser.newContext({ baseURL: info.project.use.baseURL, viewport: { width: 1000, height: 700 } });
  const there = await elsewhere.newPage();
  await signInAsPlayer(there, player);
  await there.getByRole('button', { name: 'SYSTEM_INFO', exact: true }).click();
  await expect(there.getByRole('combobox', { name: 'Token animation' })).toHaveValue('off', { timeout: 15_000 });
  await there.getByRole('button', { name: 'CHARACTER_CONTROLS', exact: true }).click();
  await expect(there.getByRole('button', { name: 'TOKEN_RING: HAZARD' })).toBeVisible({ timeout: 15_000 });
  await elsewhere.close();
});
