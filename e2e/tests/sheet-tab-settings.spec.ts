import { test, expect } from '@playwright/test';
import { signInAsPlayer, gmToken, approvedPlayer, asGm } from './helpers';

// The CHARACTER_SHEET tab's ⚙ (2026-12-18; approved mockup docs/mockups/user-fonts.html, section 2): THEME, FONT and TEXT SIZE picked in
// the tab change the tab, and the main app, open beside it, follows each; a pick in the main app's SYSTEM_INFO reaches the tab too.

test('the sheet tab\'s ⚙: THEME, FONT and TEXT SIZE picked there, the main app following; SYSTEM_INFO\'s pick reaching the tab (2026-12-18)', async ({ browser, request }, info) => {
  test.setTimeout(120_000);
  const again = info.retry ? `_${info.retry + 1}` : '';
  const gm = await gmToken(request);
  const player = { username: `e2e_tabcog${again}`, password: 'e2e-player-password' };
  // Its own game: whichever ran before may open NEW_CHARACTER.EXE instead of the sheet.
  await asGm(request, gm, 'put', '/api/sheets/system', { system: 'generic' });
  await approvedPlayer(request, gm, player);

  const context = await browser.newContext({ baseURL: info.project.use.baseURL });
  const main = await context.newPage();
  await signInAsPlayer(main, player);
  await main.getByRole('button', { name: 'CHARACTER_CONTROLS', exact: true }).click();
  await main.getByRole('button', { name: 'CHARACTER_SHEET', exact: true }).click();
  const [tab] = await Promise.all([context.waitForEvent('page'), main.getByRole('button', { name: 'Open in new tab' }).click()]);
  const tabRoot = tab.locator('.crt-container');
  const mainRoot = main.locator('.crt-container').first();
  await expect(tabRoot).toHaveCount(1);

  // The ⚙, top left: its three, as the main app has them.
  await tab.getByRole('button', { name: 'Settings' }).click();
  const menu = tab.getByRole('group', { name: 'Settings' });
  await expect(menu.getByRole('combobox', { name: 'Font' })).toHaveValue('theme');
  await menu.getByRole('combobox', { name: 'Theme' }).selectOption('ocean');
  await menu.getByRole('combobox', { name: 'Font' }).selectOption('readable');
  await menu.getByRole('combobox', { name: 'Text size' }).selectOption('1.25');
  await expect(tabRoot).toHaveClass(/theme-ocean/);
  await expect(tabRoot).toHaveClass(/has-user-font/);
  await expect.poll(() => tab.getByTestId('sheet-tab-page').evaluate((el) => getComputedStyle(el).zoom)).toBe('1.25');

  // The main app follows each.
  await expect(mainRoot).toHaveClass(/theme-ocean/, { timeout: 15_000 });
  await expect(mainRoot).toHaveClass(/has-user-font/);
  await main.getByRole('button', { name: 'SYSTEM_INFO' }).click();
  await expect(main.getByRole('combobox', { name: 'Text size' })).toHaveValue('1.25');

  // And a pick there reaches the tab.
  await main.getByRole('combobox', { name: 'Font' }).selectOption('theme');
  await expect(tabRoot).not.toHaveClass(/has-user-font/, { timeout: 15_000 });
  await expect(menu.getByRole('combobox', { name: 'Font' })).toHaveValue('theme');
  await context.close();
});
