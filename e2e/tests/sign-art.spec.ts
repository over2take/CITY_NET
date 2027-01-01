import { test, expect, type Page } from '@playwright/test';
import { signInAsGm, signInAsPlayer, gmToken, approvedPlayer } from './helpers';

// SIGN_ART (2026-12-26): the GM's own picture on one of the city's signs, cut to size in the browser, fitted another way, there after a reload and
// on a player's screen, and put back.

/** A picture made in the page: red on the left, blue on the right, wider than it is high. */
const picture = (page: Page) => page.evaluate(() => {
  const canvas = document.createElement('canvas'), g = canvas.getContext('2d')!;
  canvas.width = 400;
  canvas.height = 200;
  g.fillStyle = '#ff0000';
  g.fillRect(0, 0, 200, 200);
  g.fillStyle = '#0000ff';
  g.fillRect(200, 0, 200, 200);
  return canvas.toDataURL('image/png').split(',')[1];
});

test('a GM hangs their own picture on a sign, everyone gets it, and it can be put back', async ({ browser, request }, info) => {
  test.setTimeout(120_000);
  const gm = await gmToken(request), player = { username: `e2e_signgazer${info.retry ? `_${info.retry + 1}` : ''}`, password: 'e2e-player-password' };
  await approvedPlayer(request, gm, player);
  await request.delete('/api/sign-art', { headers: { Authorization: `Bearer ${gm}` } });
  const open = () => browser.newContext({ baseURL: info.project.use.baseURL, viewport: { width: 1280, height: 800 } });
  const gms = await open(), theirs = await open(), page = await gms.newPage(), mine = await theirs.newPage();
  const there = async () => (await (await request.get('/api/sign-art')).json()) as { kind: string; cell: number; url: string; fit: string }[];
  /** How big the picture everyone gets is, and its colors a tenth in from the left, right, top and bottom. */
  const seen = (url: string) => mine.evaluate(async (from) => {
    const image = await createImageBitmap(await (await fetch(from)).blob()), canvas = document.createElement('canvas'), g = canvas.getContext('2d')!, { width: w, height: h } = image;
    canvas.width = w;
    canvas.height = h;
    g.drawImage(image, 0, 0);
    const at = (x: number, y: number) => { const [r, , b] = g.getImageData(Math.round(x * w), Math.round(y * h), 1, 1).data; return r > 150 && b < 90 ? 'red' : b > 150 && r < 90 ? 'blue' : 'dark'; };
    return { size: [w, h], at: [at(.1, .5), at(.9, .5), at(.1, .1), at(.9, .9)] };
  }, url);
  const signArt = async () => {
    await signInAsGm(page);
    const show = page.getByRole('button', { name: 'SHOW_DASHBOARD' });
    await expect(show.or(page.getByRole('button', { name: 'HIDE_DASHBOARD' }))).toBeVisible({ timeout: 15_000 });
    if (await show.isVisible()) await show.click();
    await page.getByRole('button', { name: 'CITY', exact: true }).click();
    await page.getByRole('checkbox', { name: 'SIGNAGE' }).check();
    await page.getByRole('button', { name: 'SIGN_ART', exact: true }).click();
    await expect(page.getByRole('img', { name: /^BANNER 3/ })).toBeVisible();
  };

  await signInAsPlayer(mine, player);
  await signArt();
  // The player's own page asks again as soon as there is a change.
  const told = mine.waitForResponse(async (r) => r.url().endsWith('/api/sign-art') && (await r.json()).length === 1, { timeout: 30_000 });
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Replace BANNER 3', exact: true }).click();
  await (await chooser).setFiles({ name: 'mine.png', mimeType: 'image/png', buffer: Buffer.from(await picture(page), 'base64') });
  await expect(page.getByRole('img', { name: 'BANNER 3, yours' })).toBeVisible({ timeout: 15_000 });
  await told;
  let [sign] = await there();
  expect(sign).toMatchObject({ kind: 'banner', cell: 2, fit: 'zoom' });
  expect(sign).not.toHaveProperty('original');
  expect(await seen(sign.url)).toEqual({ size: [448, 1008], at: ['red', 'blue', 'red', 'blue'] });

  await page.getByRole('button', { name: 'WHOLE PICTURE' }).click();
  await expect.poll(async () => (await there())[0]?.fit, { timeout: 15_000 }).toBe('whole');
  [sign] = await there();
  expect(await seen(sign.url)).toEqual({ size: [448, 1008], at: ['red', 'blue', 'dark', 'dark'] });

  await page.reload();
  await signArt();
  await expect(page.getByRole('img', { name: 'BANNER 3, yours' })).toBeVisible();
  await page.getByRole('button', { name: 'How BANNER 3 fits', exact: true }).click();
  await expect(page.getByRole('button', { name: 'WHOLE PICTURE' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Put back BANNER 3', exact: true }).click();
  await expect(page.getByRole('img', { name: 'BANNER 3', exact: true })).toBeVisible({ timeout: 15_000 });
  expect(await there()).toEqual([]);
  expect((await request.get(sign.url)).status()).toBe(404);
  // As it was, for whatever runs after.
  await page.getByRole('checkbox', { name: 'SIGNAGE' }).uncheck();
  await theirs.close();
  await gms.close();
});
