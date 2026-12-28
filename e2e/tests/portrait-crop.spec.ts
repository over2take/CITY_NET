import fs from 'node:fs';
import path from 'node:path';
import { test, expect, type Page } from '@playwright/test';
import { signInAsPlayer, signInAsGm, gmToken, asGm, approvedPlayer, openGameSystem, openHealth } from './helpers';
import { gmTracker, nav, rows, startFight, tracker } from './initiative';

// CROP.EXE (2026-12-27; approved mockup docs/mockups/photo-tokens.html): a player says where the face is in their portrait, the GM in an NPC's; a
// background cut out by hand is a second file and the uploaded picture stays; the cards and lists show the crop.

const HEAD = fs.readFileSync(path.join(__dirname, '..', '..', 'frontend', 'public', 'npc-headshots', '1.png'));
const crop = (page: Page) => page.locator('.win95-window').filter({ hasText: 'CROP.EXE' });
const readCrop = (kept: string | null) => (kept ? JSON.parse(kept) : null);
/** What a picture is where it was painted: a head on a plain wall. */
const WALL = '#2060a0';

/** How see-through a picture is, corner and middle, as the browser reads it. */
const solidAt = (page: Page, url: string) => page.evaluate(async (src) => {
  const img = new Image(); img.src = src; await img.decode();
  const k = document.createElement('canvas'); k.width = img.width; k.height = img.height;
  const g = k.getContext('2d')!; g.drawImage(img, 0, 0);
  return [[2, 2], [img.width / 2, img.height / 2]].map(([x, y]) => g.getImageData(x, y, 1, 1).data[3]);
}, url);

test('a player crops their portrait, cuts a background out by hand and starts again (2026-12-27)', async ({ browser, request }, info) => {
  test.setTimeout(120_000);
  const again = info.retry ? `_${info.retry + 1}` : '';
  const player = { username: `e2e_cropped${again}`, password: 'e2e-player-password' };
  const gm = await gmToken(request);
  await asGm(request, gm, 'put', '/api/sheets/system', { system: 'generic' });
  await approvedPlayer(request, gm, player);
  await asGm(request, gm, 'post', '/api/locations', { name: player.username, owner: player.username, x: 0, y: 0, z: 0, width: 1, height: 1, depth: 1, hp_current: 10, hp_max: 10, hp_temp: 0, shape: 'rhombus', color: '#ff4fd8' });
  const stored = async () => asGm(request, gm, 'get', `/api/sheets/user/${player.username}`);
  const kept = async () => readCrop((await stored()).portrait_crop);

  const context = await browser.newContext({ baseURL: info.project.use.baseURL });
  const page = await context.newPage();
  await signInAsPlayer(page, player);
  await page.getByRole('button', { name: 'CHARACTER_CONTROLS', exact: true }).click();
  await page.getByRole('button', { name: 'CHARACTER_SHEET', exact: true }).click();
  const sheet = page.locator('.win95-window').filter({ hasText: 'SHEET.EXE' });
  const upload = async (name: string, buffer: Buffer) => {
    const was = (await stored())?.portrait_url ?? null;
    await sheet.locator('label', { hasText: 'UPLOAD' }).locator('input').setInputFiles({ name, mimeType: 'image/png', buffer });
    await expect.poll(async () => (await stored()).portrait_url, { timeout: 15_000 }).not.toBe(was);
  };

  // Nothing to crop till there is a picture. One with no background comes out over the ring by itself.
  await expect(sheet.getByText('BEST WITH NO BACKGROUND')).toBeVisible();
  await expect(sheet.getByRole('button', { name: 'CROP', exact: true })).toHaveCount(0);
  await upload('head.png', HEAD);
  await sheet.getByRole('button', { name: 'CROP', exact: true }).click();
  const says = crop(page).getByRole('status');
  await expect(says).toContainText('Above the dashed line it comes out over the ring', { timeout: 15_000 });
  const picture = crop(page).getByRole('img', { name: 'The picture, as it will sit on the ring' });
  if (process.env.CROP_SHOTS) await crop(page).screenshot({ path: path.join(process.env.CROP_SHOTS, 'open.png') });

  // Dragged, zoomed by the wheel, saved.
  await crop(page).getByRole('button', { name: 'SAVE' }).click();
  await expect(says).toHaveText('SAVED', { timeout: 15_000 });
  const first = await kept();
  expect(first).toMatchObject({ open: true, line: 0, a: 1 });
  await picture.hover();
  await page.mouse.wheel(0, -200);
  const box = (await picture.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 30, box.y + box.height / 2 + 20, { steps: 4 });
  await page.mouse.up();
  await crop(page).getByRole('button', { name: 'SAVE' }).click();
  await expect(says).toHaveText('SAVED', { timeout: 15_000 });
  const second = await kept();
  expect(second.z).toBeGreaterThan(first.z);
  expect([second.x < first.x, second.y < first.y]).toEqual([true, true]);
  if (process.env.CROP_SHOTS) await page.screenshot({ path: path.join(process.env.CROP_SHOTS, 'sheet.png') });
  await page.keyboard.press('Escape');
  await expect(crop(page)).toHaveCount(0);
  // Their card has it too.
  await page.getByRole('button', { name: 'MY_CHARACTERS', exact: true }).click();
  const cards = page.locator('.win95-window').filter({ hasText: 'MY_CHARACTERS.EXE' });
  await expect(cards.locator('.my-card-face img')).toHaveCSS('object-fit', 'fill', { timeout: 15_000 });
  if (process.env.CROP_SHOTS) await cards.screenshot({ path: path.join(process.env.CROP_SHOTS, 'card.png') });
  await page.keyboard.press('Escape');
  await expect(cards).toHaveCount(0);
  // And ID.EXE: a cut-out person whole, as tall as their part of the window.
  await openHealth(page, player.username);
  const face = page.getByTestId('token-preview');
  await expect(face.getByRole('img', { name: 'portrait' })).not.toHaveCSS('object-fit', 'cover', { timeout: 15_000 });
  if (process.env.CROP_SHOTS) await page.screenshot({ path: path.join(process.env.CROP_SHOTS, 'map.png') });
  await page.keyboard.press('Escape');
  await expect(face).toHaveCount(0);

  // A picture with a background: inside the ring, till the wall is clicked away. The picture itself is never changed.
  const wall = await page.evaluate(async (color) => {
    const k = document.createElement('canvas'); k.width = 300; k.height = 400;
    const g = k.getContext('2d')!; g.fillStyle = color; g.fillRect(0, 0, 300, 400);
    g.fillStyle = '#e0a080'; g.beginPath(); g.arc(150, 170, 80, 0, 7); g.fill(); g.fillStyle = '#402020'; g.fillRect(60, 250, 180, 150);
    return k.toDataURL('image/png').split(',')[1];
  }, WALL);
  await upload('wall.png', Buffer.from(wall, 'base64'));
  expect(await kept()).toBeNull();
  await sheet.getByRole('button', { name: 'CROP', exact: true }).click();
  await expect(says).toContainText('This picture has a background', { timeout: 15_000 });
  await expect(crop(page).getByText('OFF: DO STEP 1 FIRST')).toBeVisible();
  if (process.env.CROP_SHOTS) await crop(page).screenshot({ path: path.join(process.env.CROP_SHOTS, 'shut.png') });
  await expect(crop(page).getByRole('slider', { name: 'HOW FAR DOWN IT COMES OUT' })).toBeDisabled();
  await expect(picture).toHaveCSS('cursor', 'grab');
  await crop(page).getByRole('button', { name: 'CLICK IT AWAY' }).click();
  await expect(picture).toHaveCSS('cursor', 'crosshair');
  // Beside the head, on the wall.
  await picture.click({ position: { x: box.width * 0.3, y: box.height * 0.3 } });
  await expect(crop(page).getByRole('slider', { name: 'HOW FAR DOWN IT COMES OUT' })).toBeEnabled();
  await crop(page).getByRole('button', { name: 'MOVE', exact: true }).click();
  if (process.env.CROP_SHOTS) await crop(page).screenshot({ path: path.join(process.env.CROP_SHOTS, 'cut.png') });
  await crop(page).getByRole('button', { name: 'SAVE' }).click();
  await expect(says).toHaveText('SAVED', { timeout: 15_000 });
  const cut = await kept();
  expect(cut).toMatchObject({ open: true, a: 0.75 });
  expect(await solidAt(page, cut.cut)).toEqual([0, 255]);
  expect(await solidAt(page, (await stored()).portrait_url)).toEqual([255, 255]);
  // The sheet's own portrait is the crop, on the tab too.
  const onSheet = sheet.getByRole('img', { name: 'portrait' });
  await expect(onSheet).toHaveAttribute('src', cut.cut, { timeout: 15_000 });
  if (process.env.CROP_SHOTS) await page.screenshot({ path: path.join(process.env.CROP_SHOTS, 'after.png') });

  // The standalone tab has CROP too, on the picture as it was left.
  await page.keyboard.press('Escape');
  const [tab] = await Promise.all([context.waitForEvent('page'), sheet.getByRole('button', { name: 'Open in new tab' }).click()]);
  await expect(tab.getByRole('img', { name: 'portrait' })).toHaveAttribute('src', cut.cut, { timeout: 15_000 });
  await tab.getByRole('button', { name: 'CROP', exact: true }).click({ timeout: 15_000 });
  await expect(crop(tab).getByRole('status')).toContainText('comes out over the ring', { timeout: 15_000 });
  await tab.close();

  // Opened again it is as it was left; START AGAIN brings the background back.
  await sheet.getByRole('button', { name: 'CROP', exact: true }).click();
  await expect(says).toContainText('comes out over the ring', { timeout: 15_000 });
  await crop(page).getByRole('button', { name: 'SAVE' }).click();
  await expect(says).toHaveText('SAVED', { timeout: 15_000 });
  expect(await kept()).toEqual(cut);
  // Rubbed out in the middle of the ring: what the circle covers, and no more.
  await crop(page).getByRole('button', { name: 'ERASE' }).click();
  await crop(page).getByRole('slider', { name: 'BRUSH SIZE' }).fill('0.1');
  await picture.hover();
  // The circle is the pointer, held down too.
  await expect(picture).toHaveCSS('cursor', 'none');
  const circle = (await crop(page).getByTestId('crop-brush').boundingBox())!;
  expect(Math.abs(circle.width - box.width * 0.1)).toBeLessThan(2);
  expect(Math.abs(circle.x + circle.width / 2 - (await picture.boundingBox())!.x - box.width / 2)).toBeLessThan(2);
  if (process.env.CROP_SHOTS) await crop(page).screenshot({ path: path.join(process.env.CROP_SHOTS, 'brush.png') });
  await page.mouse.down();
  await expect(picture).toHaveCSS('cursor', 'none');
  await page.mouse.up();
  await crop(page).getByRole('button', { name: 'SAVE' }).click();
  await expect(says).toHaveText('SAVED', { timeout: 15_000 });
  const rubbed = await kept();
  // In the circle and just out of it, 0.03 and 0.07 of the canvas from its middle; the ring's inside is 0.612 of it.
  expect(await page.evaluate(async ({ cut: src, x, y, z }) => {
    const img = new Image(); img.src = src; await img.decode();
    const k = document.createElement('canvas'); k.width = img.width; k.height = img.height;
    const g = k.getContext('2d')!; g.drawImage(img, 0, 0);
    const one = Math.min(img.width, img.height) / 0.612 / z;
    return [0, 0.03, 0.07].map((by) => g.getImageData(Math.round(x * img.width + by * one), Math.round(y * img.height), 1, 1).data[3]);
  }, rubbed)).toEqual([0, 0, 255]);
  // Brought back, over what was never rubbed out too: whole again, with no trace of the brush's edge.
  await crop(page).getByRole('button', { name: 'RESTORE' }).click();
  for (const size of ['0.2', '0.1', '0.14']) {
    await crop(page).getByRole('slider', { name: 'BRUSH SIZE' }).fill(size);
    await picture.click();
    await picture.click();
  }
  await crop(page).getByRole('button', { name: 'SAVE' }).click();
  await expect(says).toHaveText('SAVED', { timeout: 15_000 });
  expect(await page.evaluate(async ({ cut: src, x, y, z }) => {
    const img = new Image(); img.src = src; await img.decode();
    const k = document.createElement('canvas'); k.width = img.width; k.height = img.height;
    const g = k.getContext('2d')!; g.drawImage(img, 0, 0);
    const far = Math.floor((0.13 * Math.min(img.width, img.height)) / 0.612 / z);
    const { data } = g.getImageData(Math.round(x * img.width) - far, Math.round(y * img.height), 2 * far, 1);
    return Math.min(...data.filter((_, i) => i % 4 === 3));
  }, await kept())).toBeGreaterThan(250);
  await crop(page).getByRole('button', { name: 'START AGAIN' }).click();
  await expect(says).toContainText('This picture has a background');
  await crop(page).getByRole('button', { name: 'SAVE' }).click();
  await expect(says).toHaveText('SAVED', { timeout: 15_000 });
  expect(await kept()).toEqual({ x: 0.5, y: 0.5, z: 1, line: 0, a: 0.75, open: false });
  await context.close();
});

test('the GM crops an NPC\'s portrait, and the NPC library and the tracker show it (2026-12-27)', async ({ page, request }, info) => {
  test.setTimeout(120_000);
  const name = `Crop Fixer${info.retry ? ` ${info.retry + 1}` : ''}`;
  const gm = await gmToken(request);
  await asGm(request, gm, 'put', '/api/sheets/system', { system: 'generic' });
  const { id } = await asGm(request, gm, 'post', '/api/sheets/npcs', { npc_label: name });
  await asGm(request, gm, 'post', '/api/sheets/portrait-url', { npc_id: id, url: '/npc-headshots/2.png' });
  const { data: [{ id: token }] } = await asGm(request, gm, 'post', '/api/locations', { name, x: 0, y: 0, z: 0, width: 1, height: 1, depth: 1, shape: 'enemy_rhombus', color: '#ff0000' });
  await asGm(request, gm, 'post', `/api/sheets/npcs/${id}/link`, { location_id: token });
  await signInAsGm(page);
  await openGameSystem(page);
  await page.getByRole('button', { name: 'NPC_LIBRARY', exact: true }).click();
  const row = page.locator('.win95-window').filter({ hasText: 'NPC_LIBRARY.EXE' }).getByRole('option', { name });
  await expect(row.locator('img')).toHaveCSS('object-fit', 'cover');
  await row.dblclick();
  const sheet = page.locator('.win95-window').filter({ hasText: 'NPC_SHEET.EXE' });
  // UPLOAD, SHADOW and CROP stay under the portrait, on one line, clear of what is beside it.
  const under = (await sheet.getByText('BEST WITH NO BACKGROUND').boundingBox())!;
  const [shadow, last] = await Promise.all([/^SHADOW/, /^CROP$/].map(async (b) => (await sheet.getByRole('button', { name: b }).boundingBox())!));
  expect(last.x + last.width).toBeLessThanOrEqual(under.x + under.width + 0.5);
  expect(last.y).toBe(shadow.y);
  if (process.env.CROP_SHOTS) await sheet.screenshot({ path: path.join(process.env.CROP_SHOTS, 'npc-sheet.png') });
  await sheet.getByRole('button', { name: 'CROP', exact: true }).click();
  const zoom = crop(page).getByRole('slider', { name: 'ZOOM' });
  await expect(zoom).toBeEnabled({ timeout: 15_000 });
  await zoom.fill('3');
  await crop(page).getByRole('button', { name: 'SAVE' }).click();
  await expect(crop(page).getByRole('status')).toHaveText('SAVED', { timeout: 15_000 });
  await expect(sheet.getByRole('img', { name: 'portrait' })).toHaveCSS('object-fit', 'fill');
  await expect(row.locator('img')).toHaveCSS('object-fit', 'fill', { timeout: 15_000 });
  const wide = (await row.locator('img').boundingBox())!.width;
  expect(wide).toBeGreaterThan((await row.locator('span', { has: page.locator('img') }).last().boundingBox())!.width * 2);
  if (process.env.CROP_SHOTS) await page.screenshot({ path: path.join(process.env.CROP_SHOTS, 'npc.png') });

  // Its token's entry in the tracker.
  for (const _ of [crop(page), sheet]) await page.keyboard.press('Escape');
  await expect(sheet).toHaveCount(0);
  await gmTracker(page);
  await startFight(page);
  try {
    await nav(page).getByRole('button', { name: 'ROLL ENEMIES' }).click();
    await expect(rows(page).filter({ hasText: name.toUpperCase() }).locator('img')).toHaveCSS('object-fit', 'fill', { timeout: 15_000 });
  } finally {
    await tracker(page).getByRole('button', { name: /^END / }).click();
  }
});
