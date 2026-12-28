import { test, expect } from '@playwright/test';
import { signInAsPlayer, gmToken, approvedPlayer, asGm, sheetTab } from './helpers';

// Each person's TEXT SIZE (2026-12-18; approved mockup docs/mockups/user-fonts.html): picked in SYSTEM_INFO under FONT, SHEET.EXE grown
// by it and the sidebar's panel too, never past the screen, its tabs still in reach and its title bar still dragging it; kept after a
// refresh; 100% puts it back. A player's own: the GM's account is shared by every journey in a part.

test('TEXT SIZE 150%: SHEET.EXE grown and kept on the screen, its tabs reached, dragged; kept after a refresh; 100% as before (2026-12-18)', async ({ page, request }, info) => {
  test.setTimeout(120_000);
  const again = info.retry ? `_${info.retry + 1}` : '';
  const gm = await gmToken(request);
  const player = { username: `e2e_textsizer${again}`, password: 'e2e-player-password' };
  // Its own game: whichever ran before may open NEW_CHARACTER.EXE instead of the sheet.
  await asGm(request, gm, 'put', '/api/sheets/system', { system: 'generic' });
  await approvedPlayer(request, gm, player);
  await page.setViewportSize({ width: 1280, height: 900 });
  await signInAsPlayer(page, player);
  await page.getByRole('button', { name: 'CHARACTER_CONTROLS', exact: true }).click();
  await page.getByRole('button', { name: 'CHARACTER_SHEET', exact: true }).click();
  const sheet = page.locator('.win95-window').filter({ hasText: 'SHEET.EXE' });
  await expect(sheet).toBeVisible({ timeout: 15_000 });
  const width = async () => (await sheet.boundingBox())!.width;
  const before = await width();

  await page.getByRole('button', { name: 'SYSTEM_INFO' }).click();
  const panelText = page.getByText('OPERATOR_ID:');
  const panelBefore = (await panelText.boundingBox())!.height;
  await page.getByRole('combobox', { name: 'Text size' }).selectOption('1.5');
  // Grown half again (its border drawn inside it), the sidebar's panel with it.
  await expect.poll(async () => (await width()) / before).toBeGreaterThan(1.45);
  expect((await panelText.boundingBox())!.height).toBeGreaterThan(panelBefore * 1.4);
  // Never past the screen: its bottom and right edge on it, its tabs reached.
  await expect.poll(async () => { const b = (await sheet.boundingBox())!; return b.y + b.height <= 901 && b.x + b.width <= 1281; }).toBe(true);
  await sheetTab(page, 'NOTES');
  await expect(page.getByRole('button', { name: 'NOTES', exact: true })).toBeInViewport();

  // Dragged by its title bar: it goes where the mouse goes. The sidebar's panel shut first, or it stops there.
  await page.getByRole('button', { name: 'SYSTEM_INFO' }).click();
  const bar = (await sheet.locator('.win95-title-bar').boundingBox())!;
  const from = (await sheet.boundingBox())!;
  await page.mouse.move(bar.x + 30, bar.y + 8);
  await page.mouse.down();
  await page.mouse.move(bar.x - 70, bar.y + 8, { steps: 5 });
  await page.mouse.up();
  await expect.poll(async () => Math.round((await sheet.boundingBox())!.x)).toBe(Math.round(from.x - 100));

  // A refresh: still 150%.
  await page.reload();
  await signInAsPlayer(page, player);
  await page.getByRole('button', { name: 'CHARACTER_CONTROLS', exact: true }).click();
  await page.getByRole('button', { name: 'CHARACTER_SHEET', exact: true }).click();
  await expect(sheet).toBeVisible({ timeout: 15_000 });
  await expect.poll(async () => (await width()) / before).toBeGreaterThan(1.45);

  // 100%: as it was.
  await page.getByRole('button', { name: 'SYSTEM_INFO' }).click();
  await page.getByRole('combobox', { name: 'Text size' }).selectOption('1');
  await expect.poll(width).toBeCloseTo(before, 0);
});
