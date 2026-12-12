import { test, expect } from '@playwright/test';
import { signInAsPlayer, gmToken, approvedPlayer } from './helpers';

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
