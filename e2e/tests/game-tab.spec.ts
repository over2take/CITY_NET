import { test, expect, type Page } from '@playwright/test';
import { signInAsGm, gmToken, asGm, openGameSystem, gameChoice, gamePicked } from './helpers';

// The GAME tab in pages (approved mockup docs/mockups/game-tab.html, 2026-12-30): PLAY, RULES, MONEY and TABLE under the game being run. It opens on
// the page that was open last; a house rule switched and not applied yet waits while another page is looked at; MONEY's choice is kept by the
// server; and a battle map's GAME tab is the same one, its windows opening there too.

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
const tab = (page: Page, name: string) => page.getByRole('tablist', { name: 'GAME', exact: true }).getByRole('tab', { name, exact: true });
const RULE = 'BUY ON CREDIT';

test('the GAME tab a page at a time, on the city map and a battle map', async ({ page, request }, info) => {
  test.setTimeout(150_000);
  const gm = await gmToken(request);
  // A built-in game, whose conditions and luck are on the tab; the icon and the rule as nobody has touched them.
  const was = await (await request.get('/api/sheets/system')).json();
  await asGm(request, gm, 'put', '/api/sheets/system', { system: 'cyberpunk_red' });
  const setting = async (key: string) => (await asGm(request, gm, 'get', '/api/settings') as { key: string; value: string }[]).find((r) => r.key === key)?.value;
  const icon = await setting('currency_icon'), credit = await setting('allow_overdraft');
  const name = `Tabbed Arena${info.retry || ''}`;
  const made = await asGm(request, gm, 'post', '/api/locations', { name, description: '', shape: 'box', x: 4, y: 0, z: 4, width: 2, height: 2, depth: 2 });
  const map = await request.post(`/api/locations/${made.data[0].id}/battle_maps`, {
    headers: { Authorization: `Bearer ${gm}` }, multipart: { designation: 'GROUND', image: { name: 'map.png', mimeType: 'image/png', buffer: PNG } },
  });
  expect(map.ok(), await map.text()).toBe(true);
  const shot = async (called: string) => { if (process.env.GAME_SHOTS) await page.locator('.game-tab').screenshot({ path: `${process.env.GAME_SHOTS}/${called}.png` }); };

  try {
    await page.setViewportSize({ width: 1280, height: 900 });
    await signInAsGm(page);
    // PLAY first, in a browser that never opened it.
    await page.getByRole('button', { name: 'GAME', exact: true }).click();
    await expect(tab(page, 'PLAY')).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('group', { name: 'GAME SYSTEM' })).toContainText('CYBERPUNK RED', { timeout: 15_000 });
    await page.getByRole('button', { name: 'RESET_ALL_LUCK', exact: true }).click();
    await expect(page.getByText(/^LUCK RESET — \d+ SHEETS?$/)).toBeVisible({ timeout: 15_000 });
    await shot('play');

    // RULES: one switched waits, not applied, while TABLE is looked at.
    await tab(page, 'RULES').click();
    const rules = page.getByRole('button', { name: 'HOUSE RULES', exact: true });
    await expect(rules).toContainText(/\d OF \d+ ON/, { timeout: 15_000 });
    await rules.click();
    const [from, to] = credit === '1' ? ['ON', 'OFF'] : ['OFF', 'ON'];
    await expect(gamePicked(page, RULE)).toHaveText(from);
    await gameChoice(page, RULE).getByRole('button', { name: to, exact: true }).click();
    await expect(rules).toContainText('UNSAVED CHANGES');
    await expect(page.getByRole('button', { name: 'APPLY', exact: true })).toBeEnabled();
    await shot('rules');
    await tab(page, 'TABLE').click();
    await expect(rules).toBeHidden();
    await shot('table');
    await tab(page, 'RULES').click();
    await expect(gamePicked(page, RULE)).toHaveText(to);
    await page.getByRole('button', { name: 'APPLY', exact: true }).click();
    await expect(page.getByText('HOUSE RULES APPLIED')).toBeVisible({ timeout: 15_000 });
    await expect.poll(() => setting('allow_overdraft'), { timeout: 15_000 }).toBe(to === 'ON' ? '1' : '0');

    // MONEY: kept for the table, and the page the tab opens on after a reload.
    await tab(page, 'MONEY').click();
    await gameChoice(page, 'CURRENCY_ICON').getByRole('button', { name: '€', exact: true }).click();
    await expect(gamePicked(page, 'CURRENCY_ICON')).toHaveText('€', { timeout: 15_000 });
    await shot('money');
    await page.goto('/');
    await signInAsGm(page);
    await page.getByRole('button', { name: 'GAME', exact: true }).click();
    await expect(tab(page, 'MONEY')).toHaveAttribute('aria-selected', 'true');
    await expect(gamePicked(page, 'CURRENCY_ICON')).toHaveText('€', { timeout: 15_000 });

    // On a battle map: the same tab, and the windows it opens.
    await page.getByRole('button', { name: 'QUICK_ACCESS', exact: true }).click();
    const list = page.locator('.quick-access-panel');
    await list.getByText(/DEFINED_STRUCTURES/).click();
    await list.getByText(name, { exact: true }).click();
    await page.getByRole('button', { name: 'CITY', exact: true }).click();
    await page.getByRole('button', { name: 'ENTER_BATTLE_MAP (1)' }).click({ timeout: 15_000 });
    await expect(page.getByText('BATTLE ADMIN', { exact: true })).toBeVisible({ timeout: 15_000 });
    await openGameSystem(page, 'MONEY');
    await shot('battle-money');
    await page.getByRole('button', { name: 'SHOP_CATALOGUES', exact: true }).click();
    await expect(page.getByLabel('Catalogue text')).toBeVisible({ timeout: 15_000 });
    await page.keyboard.press('Escape');
    await openGameSystem(page, 'PLAY');
    await shot('battle-play');
    await page.getByRole('button', { name: 'GIVE_ITEM', exact: true }).click();
    await expect(page.getByText('GIVE.EXE', { exact: true })).toBeVisible({ timeout: 15_000 });
  } finally {
    await asGm(request, gm, 'post', '/api/settings', { key: 'currency_icon', value: icon ?? 'credits' });
    await asGm(request, gm, 'post', '/api/settings', { key: 'allow_overdraft', value: credit ?? '0' });
    await asGm(request, gm, 'put', '/api/sheets/system', { system: was.system });
  }
});
