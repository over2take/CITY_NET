import path from 'node:path';
import fs from 'node:fs';
import { test, expect, type Page } from '@playwright/test';
import { signInAsGm, signInAsPlayer, approvedPlayer, gmToken, asGm, clearMap, openNpc } from './helpers';

// How an NPC looks on the map is the GM's (the user, 2026-12-27: "more GM agency with NPCs"): with TOKEN_STYLE at PHOTO an enemy is its picture on a
// ring in its side's red, till the GM gives it a color and a ring of its own on its sheet's TOKEN, seen on a player's map too; SHADOW hides its face
// from the player alone; and QUICK_ACCESS lists no NPC.

const HEAD = fs.readFileSync(path.join(__dirname, '..', '..', 'frontend', 'public', 'npc-headshots', '1.png'));
/** Round where the token is, clear of the GM's windows and the player's rail: the middle of the map, low down (helpers.ts, openNpc). */
const SPOT = { x: 560, y: 690, width: 160, height: 170 };

test.afterEach(async ({ request }) => { await asGm(request, await gmToken(request), 'post', '/api/settings', { key: 'token_style', value: 'rhombus' }); });

/** How many dots there are of a red, of a violet and of the grays of a face. */
const seen = async (page: Page) => {
  const shot = (await page.screenshot({ clip: SPOT })).toString('base64');
  return page.evaluate(async (png) => {
    const img = new Image();
    img.src = `data:image/png;base64,${png}`;
    await img.decode();
    const k = Object.assign(document.createElement('canvas'), { width: img.width, height: img.height }), g = k.getContext('2d')!;
    g.drawImage(img, 0, 0);
    const { data } = g.getImageData(0, 0, k.width, k.height);
    let red = 0, violet = 0, gray = 0;
    for (let i = 0; i < data.length; i += 4) {
      const [r, gr, b] = [data[i], data[i + 1], data[i + 2]];
      if (r > 120 && r > gr * 2 && r > b * 2) red += 1;
      if (b > 120 && b > gr * 2 && r > gr * 1.5 && b > r) violet += 1;
      if (Math.max(r, gr, b) > 90 && Math.max(r, gr, b) - Math.min(r, gr, b) < 40) gray += 1;
    }
    return { red, violet, gray };
  }, shot);
};

test('the GM gives an enemy its picture, a color and a ring; a player sees them, and with SHADOW on not its face (2026-12-27)', async ({ page, browser, request }, info) => {
  test.setTimeout(150_000);
  const again = info.retry ? `_${info.retry + 1}` : '';
  const gm = await gmToken(request);
  await clearMap(request, gm);
  await asGm(request, gm, 'put', '/api/sheets/system', { system: 'generic' });
  await asGm(request, gm, 'post', '/api/settings', { key: 'token_style', value: 'photo' });
  const player = { username: `e2e_npclook${again}`, password: 'e2e-player-password' };
  await approvedPlayer(request, gm, player);
  const lurker = `Violet Lurker${again}`;
  const id = (await asGm(request, gm, 'post', '/api/locations', { name: lurker, description: 'An NPC', shape: 'enemy_rhombus', x: 0, y: 0, z: 125, width: 1, height: 1, depth: 1, color: 'var(--danger)', hp_current: 9, hp_max: 9, hp_temp: 0 })).data[0].id as number;
  const npc = await asGm(request, gm, 'post', '/api/sheets/npcs', { npc_label: lurker, data: { name: lurker } });
  await asGm(request, gm, 'post', `/api/sheets/npcs/${npc.id}/link`, { location_id: id });
  await request.post(`/api/sheets/portrait?npc_id=${npc.id}`, { headers: { Authorization: `Bearer ${gm}` }, multipart: { portrait: { name: 'head.png', mimeType: 'image/png', buffer: HEAD } } });

  const context = await browser.newContext({ baseURL: info.project.use.baseURL, viewport: { width: 1280, height: 900 } });
  const theirs = await context.newPage();
  await signInAsPlayer(theirs, player);
  // Its picture, on a ring in its side's color.
  await expect.poll(async () => { const s = await seen(theirs); return s.red > 60 && s.gray > 150 && s.violet < 20; }, { timeout: 30_000 }).toBe(true);
  const face = (await seen(theirs)).gray;
  // No NPC in QUICK_ACCESS: nothing else is on the map, so there is nothing to list.
  await theirs.getByRole('button', { name: 'QUICK_ACCESS', exact: true }).click();
  const list = theirs.locator('.quick-access-panel');
  await expect(list).toBeVisible();
  await expect(list.getByText('NO_DEFINED_DATA_POINTS')).toBeVisible();
  await theirs.getByRole('button', { name: 'QUICK_ACCESS', exact: true }).click();
  await theirs.mouse.move(100, 880);

  // The GM, on its sheet: a violet of its own, and HAZARD.
  await page.setViewportSize({ width: 1280, height: 900 });
  await signInAsGm(page);
  await openNpc(page, lurker);
  await page.getByRole('button', { name: 'OPEN_SHEET', exact: true }).click();
  const sheet = page.locator('.win95-window').filter({ hasText: 'NPC_SHEET.EXE' });
  await sheet.getByRole('button', { name: 'TOKEN', exact: true }).click();
  await expect(sheet.getByLabel('TOKEN_COLOR')).toHaveValue('#ff0000');
  await expect(sheet.getByRole('button', { name: 'RESET', exact: true })).toBeDisabled();
  await sheet.getByLabel('TOKEN_COLOR').fill('#8a2be2');
  await expect.poll(async () => { const s = await seen(theirs); return s.violet > 60 && s.red < 20; }, { timeout: 20_000 }).toBe(true);
  const plain = (await seen(theirs)).violet;
  await sheet.getByRole('button', { name: 'TOKEN_RING: PLAIN' }).click();
  await sheet.getByRole('button', { name: 'HAZARD', exact: true }).click();
  await expect.poll(async () => (await seen(theirs)).violet, { timeout: 20_000 }).toBeLessThan(plain * 0.85);

  // SHADOW: the player is sent no face any more, and their map has none; the ring is as it was.
  await sheet.getByRole('button', { name: /^SHADOW/ }).click();
  await expect.poll(async () => (await seen(theirs)).gray, { timeout: 20_000 }).toBeLessThan(face * 0.4);
  expect((await seen(theirs)).violet).toBeGreaterThan(30);
  const told = await theirs.evaluate(async (n) => (await (await fetch('/api/locations')).json() as { id: number; portrait_url: string | null; token_color: string }[]).find((l) => l.id === n)!, id);
  expect([told.portrait_url, told.token_color]).toEqual([null, '#8a2be2']);

  // RESET: red again.
  await sheet.getByRole('button', { name: 'RESET', exact: true }).click();
  await expect.poll(async () => { const s = await seen(theirs); return s.red > 30 && s.violet < 20; }, { timeout: 20_000 }).toBe(true);
  if (process.env.SHOT) { await page.screenshot({ path: `${process.env.SHOT}-gm.png` }); await theirs.screenshot({ path: `${process.env.SHOT}-pl.png` }); }
  await context.close();
});
