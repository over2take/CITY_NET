import { test, expect } from '@playwright/test';
import { signInAsPlayer, gmToken, approvedPlayer } from './helpers';
import type { Page } from '@playwright/test';

// Each person's FONT (2026-12-18; approved mockup docs/mockups/user-fonts.html): picked in SYSTEM_INFO under THEME, every window's text
// drawn in it, the dyslexia font shipped with the app and loaded; kept after a refresh and brought to another computer by the account;
// THE THEME'S puts the theme's back. A player's own: the GM's account is shared by every journey in a part.

test('a FONT picked in SYSTEM_INFO: the text in it, DYSLEXIA FRIENDLY loaded, kept after a refresh and on another computer (2026-12-18)', async ({ browser, request }, info) => {
  test.setTimeout(120_000);
  const again = info.retry ? `_${info.retry + 1}` : '';
  const gm = await gmToken(request);
  const player = { username: `e2e_fontkeeper${again}`, password: 'e2e-player-password' };
  await approvedPlayer(request, gm, player);
  /** The font a panel's text is drawn in. */
  const drawnIn = (page: Page) => page.getByText('OPERATOR_ID:').evaluate((el) => getComputedStyle(el).fontFamily);

  const first = await browser.newContext({ baseURL: info.project.use.baseURL });
  const page = await first.newPage();
  await signInAsPlayer(page, player);
  await page.getByRole('button', { name: 'SYSTEM_INFO' }).click();
  const themes = await drawnIn(page);
  await page.getByRole('combobox', { name: 'Font' }).selectOption('dyslexic');
  await expect(page.locator('.crt-container').first()).toHaveClass(/has-user-font/);
  await expect.poll(() => drawnIn(page)).toContain('OpenDyslexic');
  // Shipped with the app: its file comes once it is used.
  await expect.poll(() => page.evaluate(async () => { await document.fonts.ready; return document.fonts.check('16px OpenDyslexic'); }), { timeout: 15_000 }).toBe(true);

  // A refresh: still it.
  await page.reload();
  await signInAsPlayer(page, player);
  await page.getByRole('button', { name: 'SYSTEM_INFO' }).click();
  await expect.poll(() => drawnIn(page)).toContain('OpenDyslexic');
  await first.close();

  // Another computer: the account's, brought in at sign-in; THE THEME'S puts the theme's back.
  const second = await browser.newContext({ baseURL: info.project.use.baseURL });
  const other = await second.newPage();
  await signInAsPlayer(other, player);
  await other.getByRole('button', { name: 'SYSTEM_INFO' }).click();
  await expect.poll(() => drawnIn(other)).toContain('OpenDyslexic');
  await expect(other.getByRole('combobox', { name: 'Font' })).toHaveValue('dyslexic');
  await other.getByRole('combobox', { name: 'Font' }).selectOption('theme');
  await expect(other.locator('.crt-container').first()).not.toHaveClass(/has-user-font/);
  await expect.poll(() => drawnIn(other)).toBe(themes);
  await second.close();
});
