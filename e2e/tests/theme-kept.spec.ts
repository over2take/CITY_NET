import { test, expect } from '@playwright/test';
import { signInAsPlayer, signInAsGm, gmToken, approvedPlayer, asGm, skipBoot } from './helpers';
import type { Page } from '@playwright/test';
import { GM } from '../playwright.config';

/** Signed in from the login screen as it is, not loaded again: a theme picked on it this visit goes with the sign-in. */
const signInHere = async (page: Page, who: { username: string; password: string }) => {
  await page.getByPlaceholder('OPERATOR_ID').fill(who.username);
  await page.getByPlaceholder('PASSWORD').fill(who.password);
  await page.getByRole('button', { name: 'LOGIN', exact: true }).click();
};

// A theme picked in the game is kept (2026-12-12: it went back to Classic on a refresh or a sign-in): in the browser, so a
// refresh keeps it, and on the account, so signing in on another computer brings it. A player's own, not the GM's: the GM's
// account is shared by every journey in a part.

test('a theme picked in the game: kept after a refresh, and on another computer', async ({ browser, request }, info) => {
  const again = info.retry ? `_${info.retry + 1}` : '';
  const gm = await gmToken(request);
  const player = { username: `e2e_themekeeper${again}`, password: 'e2e-player-password' };
  await approvedPlayer(request, gm, player);
  const themed = (page: import('@playwright/test').Page) => page.locator('.crt-container').first();

  const first = await browser.newContext({ baseURL: info.project.use.baseURL });
  const page = await first.newPage();
  await signInAsPlayer(page, player);
  await page.getByRole('button', { name: 'SYSTEM_INFO' }).click();
  await page.getByRole('combobox', { name: 'Theme' }).selectOption('ocean');
  await expect(themed(page)).toHaveClass(/theme-ocean/);

  // A refresh: still Ocean, signed in again.
  await page.reload();
  await signInAsPlayer(page, player);
  await expect(themed(page)).toHaveClass(/theme-ocean/);
  await first.close();

  // Another computer: a browser that has never seen it, the account's theme brought in at sign-in.
  const second = await browser.newContext({ baseURL: info.project.use.baseURL });
  const other = await second.newPage();
  await signInAsPlayer(other, player);
  await expect(themed(other)).toHaveClass(/theme-ocean/);
  await second.close();
});

test('two accounts on one computer each keep their own theme: Crimson and Oceanic, signing in one after the other', async ({ browser, request }, info) => {
  test.setTimeout(120_000);
  const again = info.retry ? `_${info.retry + 1}` : '';
  const gm = await gmToken(request);
  const crimson = { username: `e2e_themecrimson${again}`, password: 'e2e-player-password' };
  const oceanic = { username: `e2e_themeoceanic${again}`, password: 'e2e-player-password' };
  await approvedPlayer(request, gm, crimson);
  await approvedPlayer(request, gm, oceanic);
  const context = await browser.newContext({ baseURL: info.project.use.baseURL });
  const page = await context.newPage();
  const themed = page.locator('.crt-container').first();
  const pick = async (theme: string) => {
    await page.getByRole('button', { name: 'SYSTEM_INFO' }).click();
    await page.getByRole('combobox', { name: 'Theme' }).selectOption(theme);
    await expect(themed).toHaveClass(new RegExp(`theme-${theme}`));
  };
  const signOut = async () => {
    await page.getByRole('button', { name: 'TERMINATE_SESSION' }).click();
    await expect(page.getByPlaceholder('OPERATOR_ID')).toBeVisible({ timeout: 15_000 });
  };

  await signInAsPlayer(page, crimson);
  await pick('crimson');
  await signOut();
  // Picked on the login screen once signed out: Oceanic's, as she signs in, never Crimson's, signed out before it.
  await page.getByRole('button', { name: /^THEMES/ }).click();
  await page.getByRole('button', { name: 'OCEANIC' }).click();
  await signInHere(page, oceanic);
  await expect(page.getByRole('button', { name: 'CHARACTER_CONTROLS', exact: true })).toBeVisible({ timeout: 30_000 });
  await expect(themed).toHaveClass(/theme-ocean/);
  await signOut();
  // Each again, in the same browser: their own, not the last one picked.
  await signInAsPlayer(page, crimson);
  await expect(themed).toHaveClass(/theme-crimson/);
  await signOut();
  await signInAsPlayer(page, oceanic);
  await expect(themed).toHaveClass(/theme-ocean/);
  await context.close();
});

test('the GM\'s theme picked on the login screen is their account\'s, brought on another computer', async ({ browser, request }, info) => {
  const gm = await gmToken(request);
  try {
    const first = await browser.newContext({ baseURL: info.project.use.baseURL });
    const page = await first.newPage();
    await skipBoot(page);
    await page.goto('/');
    await page.getByRole('button', { name: /^THEMES/ }).click();
    await page.getByRole('button', { name: 'SOLAR' }).click();
    await signInHere(page, GM);
    await expect(page.getByRole('button', { name: 'GAME', exact: true })).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('.crt-container').first()).toHaveClass(/theme-solar/);
    await expect.poll(async () => (await asGm(request, gm, 'get', '/api/me/settings')).theme, { timeout: 15_000 }).toBe('solar');
    await first.close();
    const second = await browser.newContext({ baseURL: info.project.use.baseURL });
    const other = await second.newPage();
    await signInAsGm(other);
    await expect(other.locator('.crt-container').first()).toHaveClass(/theme-solar/);
    await second.close();
  } finally {
    // The GM's account is every journey's in a part: back to Classic, as it starts.
    await asGm(request, gm, 'put', '/api/me/settings', { theme: 'classic' });
  }
});
