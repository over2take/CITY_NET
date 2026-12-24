import { test, expect, type Page } from '@playwright/test';
import { signInAsPlayer, gmToken, runningSystem, approvedPlayer, asGm, sheetTab, equipAndAct } from './helpers';

// The to-hit from the sheet (the user, 2026-12-01: "I attack as me and roll the HIT option on the sheet but it remains"). A player
// picks ATTACK on an NPC (AC 0), then rolls their Cleaver's HIT from ACTIONS (1d20 + 30) instead of DICE_ROLLER's d20: the attack is
// answered, AWAITING_ROLL goes, the log says → TARGET · HIT, and the Cleaver's DAMAGE then reaches the NPC (AUTO, 5 off its 20).

const SETTINGS = ['apply_damage', 'work_out_resistances', 'hit_totals_gm_only'];

const openToken = async (page: Page, name: string) => {
  const list = page.locator('.quick-access-panel');
  await expect(async () => {
    if (!(await list.isVisible())) await page.getByRole('button', { name: 'QUICK_ACCESS', exact: true }).click();
    await expect(list).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 15_000 });
  if (!(await list.getByText(name, { exact: true }).isVisible())) await list.getByText(/DEFINED_STRUCTURES/).click();
  await list.getByText(name, { exact: true }).click();
};

test("a player answers their ATTACK with their weapon's HIT from ACTIONS: the attack resolves, HIT said, the DAMAGE reaches the NPC", async ({ page, request }, info) => {
  test.setTimeout(180_000);
  const again = info.retry ? `_${info.retry + 1}` : '';
  const gm = await gmToken(request);
  await runningSystem(request, gm, {
    format: 1, name: `Cleavefall${again}`, core: { health: { model: 'pool' } },
    stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'might', label: 'Might' }] }],
    items: {
      types: [{ id: 'weapons', label: 'WEAPONS', one: 'Weapon', columns: [{ id: 'hit', label: 'HIT', kind: 'dice' }, { id: 'damage', label: 'DAMAGE', kind: 'damage' }] }],
      list: [{ id: 'cleaver', label: 'Cleaver', type: 'weapons', values: { hit: '1d20 + 30', damage: '5' } }],
    },
    damage: { apply: 'auto' },
  });
  for (const key of SETTINGS) await asGm(request, gm, 'post', '/api/settings', { key, value: '' });
  const player = { username: `e2e_cleaver${again}`, password: 'e2e-player-password' };
  await approvedPlayer(request, gm, player);
  const rat = `Bilge Rat${again}`;
  const token = { name: rat, description: 'An NPC', shape: 'friendly_rhombus', x: 0, y: 0, z: 0, width: 1, height: 1, depth: 1 };
  const id = (await asGm(request, gm, 'post', '/api/locations', { ...token, hp_current: 20, hp_max: 20, hp_temp: 0 })).data[0].id as number;
  await asGm(request, gm, 'put', `/api/locations/${id}`, { ...token, melee_ac: 0, ranged_ac: 0 });
  const hp = async () => (await asGm(request, gm, 'get', '/api/locations') as { id: number; hp_current: number }[]).find((l) => l.id === id)?.hp_current;

  await page.setViewportSize({ width: 1280, height: 900 });
  await signInAsPlayer(page, player);
  await page.getByRole('button', { name: 'CHARACTER_CONTROLS', exact: true }).click();
  await page.getByRole('button', { name: 'CHARACTER_SHEET', exact: true }).click();
  await sheetTab(page, 'GEAR');
  const weapons = page.getByRole('region', { name: 'WEAPONS gear' });
  await page.getByRole('group', { name: 'Add by hand' }).getByRole('button', { name: 'Add a Weapon by hand' }).click();
  await weapons.getByLabel('Item 1 name', { exact: true }).fill('Cleaver');
  await expect.poll(async () => JSON.parse(String((await asGm(request, gm, 'get', `/api/sheets/user/${player.username}`)).data.inventory ?? '[]'))[0]?.name, { timeout: 15_000 }).toBe('Cleaver');
  await weapons.getByRole('button', { name: 'DONE', exact: true }).click();
  await equipAndAct(page, 'Cleaver');
  // The sheet left on GEAR, then closed: the attack opens it on ACTIONS by itself (2026-12-18; one open turns there, ActionsTab.test).
  await sheetTab(page, 'GEAR');
  const sheetWindow = page.locator('.win95-window').filter({ hasText: 'SHEET.EXE' });
  await sheetWindow.locator('.win95-close-btn', { hasText: '×' }).first().click();
  await expect(sheetWindow).toHaveCount(0);

  // ATTACK on the NPC, one button in a game made in the builder: the attack waits for its roll.
  await openToken(page, rat);
  await expect(page.getByRole('button', { name: /MELEE|RANGED/ })).toHaveCount(0);
  await page.getByRole('button', { name: '⚔ ATTACK', exact: true }).click();
  await expect(page.getByText(/AWAITING_ROLL/).first()).toBeVisible({ timeout: 15_000 });
  // The attack box says it may be a weapon's HIT from ACTIONS.
  await expect(page.getByTestId('attack-hit-hint')).toHaveText("ROLL A d20 BELOW, A WEAPON'S HIT ON YOUR SHEET'S ACTIONS, OR CAST A SPELL");
  await page.locator('.win95-window').filter({ hasText: `ID.EXE · ${rat}` }).locator('.win95-close-btn', { hasText: '×' }).first().click();

  // The Cleaver's HIT from ACTIONS answers it, the sheet opened on ACTIONS with no tab pressed.
  await expect(sheetWindow).toHaveCount(1);
  await expect(page.getByRole('button', { name: 'Roll Cleaver HIT' })).toBeVisible({ timeout: 15_000 });
  await page.getByRole('button', { name: 'Roll Cleaver HIT' }).click();
  await expect(page.getByText(/AWAITING_ROLL/)).toHaveCount(0, { timeout: 15_000 });
  expect(await hp()).toBe(20);

  // Its DAMAGE reaches the NPC: only a HIT leaves it waiting for that (the log's words are the server tests', attack_as).
  await page.getByRole('button', { name: 'Roll Cleaver DAMAGE' }).click();
  await expect.poll(hp, { timeout: 15_000 }).toBe(15);
});

// The same with the sheet in its own tab (2026-12-23, the user: "rolling a hit or attack from a standalone character sheet in another tab
// doesn't hit the target"): the attack is picked on the map, its HIT and DAMAGE rolled in the tab, and the map's ATTACK ROLL box goes.
test("the sheet in its own tab: its HIT answers the ATTACK picked on the map, its DAMAGE reaches the NPC", async ({ browser, request }, info) => {
  test.setTimeout(180_000);
  const again = info.retry ? `_${info.retry + 1}` : '';
  const gm = await gmToken(request);
  await runningSystem(request, gm, {
    format: 1, name: `Tabcleave${again}`, core: { health: { model: 'pool' } },
    stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'might', label: 'Might' }] }],
    items: {
      types: [{ id: 'weapons', label: 'WEAPONS', one: 'Weapon', columns: [{ id: 'hit', label: 'HIT', kind: 'dice' }, { id: 'damage', label: 'DAMAGE', kind: 'damage' }] }],
      list: [{ id: 'gaff', label: 'Gaff', type: 'weapons', values: { hit: '1d20 + 30', damage: '5' } }],
    },
    damage: { apply: 'auto' },
  });
  for (const key of SETTINGS) await asGm(request, gm, 'post', '/api/settings', { key, value: '' });
  const player = { username: `e2e_gaffer${again}`, password: 'e2e-player-password' };
  await approvedPlayer(request, gm, player);
  const eel = `Lock Eel${again}`;
  const token = { name: eel, description: 'An NPC', shape: 'friendly_rhombus', x: 0, y: 0, z: 0, width: 1, height: 1, depth: 1 };
  const id = (await asGm(request, gm, 'post', '/api/locations', { ...token, hp_current: 20, hp_max: 20, hp_temp: 0 })).data[0].id as number;
  await asGm(request, gm, 'put', `/api/locations/${id}`, { ...token, melee_ac: 0, ranged_ac: 0 });
  const hp = async () => (await asGm(request, gm, 'get', '/api/locations') as { id: number; hp_current: number }[]).find((l) => l.id === id)?.hp_current;

  const context = await browser.newContext({ baseURL: info.project.use.baseURL, viewport: { width: 1280, height: 900 } });
  const map = await context.newPage();
  await signInAsPlayer(map, player);
  await map.getByRole('button', { name: 'CHARACTER_CONTROLS', exact: true }).click();
  await map.getByRole('button', { name: 'CHARACTER_SHEET', exact: true }).click();
  const [tab] = await Promise.all([context.waitForEvent('page'), map.getByRole('button', { name: 'Open in new tab' }).click()]);
  await tab.waitForLoadState();
  await sheetTab(tab, 'GEAR');
  const weapons = tab.getByRole('region', { name: 'WEAPONS gear' });
  await tab.getByRole('group', { name: 'Add by hand' }).getByRole('button', { name: 'Add a Weapon by hand' }).click();
  await weapons.getByLabel('Item 1 name', { exact: true }).fill('Gaff');
  await expect.poll(async () => JSON.parse(String((await asGm(request, gm, 'get', `/api/sheets/user/${player.username}`)).data.inventory ?? '[]'))[0]?.name, { timeout: 15_000 }).toBe('Gaff');
  await weapons.getByRole('button', { name: 'DONE', exact: true }).click();
  await equipAndAct(tab, 'Gaff');

  await openToken(map, eel);
  await map.getByRole('button', { name: '⚔ ATTACK', exact: true }).click();
  await expect(map.getByText(`ATTACK ROLL — vs ${eel}`)).toBeVisible({ timeout: 15_000 });
  await tab.getByRole('button', { name: 'Roll Gaff HIT' }).click();
  await expect(map.getByText(`ATTACK ROLL — vs ${eel}`)).toHaveCount(0, { timeout: 15_000 });
  await expect(map.getByText(/AWAITING_ROLL/)).toHaveCount(0);
  expect(await hp()).toBe(20);
  await tab.getByRole('button', { name: 'Roll Gaff DAMAGE' }).click();
  await expect.poll(hp, { timeout: 15_000 }).toBe(15);
  await context.close();
});
