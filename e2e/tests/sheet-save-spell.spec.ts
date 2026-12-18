import { test, expect, type Page } from '@playwright/test';
import { signInAsPlayer, signInAsGm, gmToken, runningSystem, approvedPlayer, asGm, sheetTab, spellLine } from './helpers';

// A save spell at a target (9d6c3b; approved mockup docs/mockups/save-spell-target.html, 2026-12-12, all A). A player picks ATTACK on
// an NPC that resists fire, then CASTs Ember Fan, a cantrip with a SAVE and no HIT: the attack is answered by the cast, and its
// 13 FIRE waits on the NPC though the game applies damage at once. In the GM's tray, under its line: ALL · 6, HALF · 3, NONE;
// HALF takes 3 off the NPC's 20.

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

test('a save spell cast at an NPC being attacked: the cast answers the attack, the GM picks HALF in the tray (9d6c3b)', async ({ page, browser, request }, info) => {
  test.setTimeout(180_000);
  const again = info.retry ? `_${info.retry + 1}` : '';
  const gm = await gmToken(request);
  await runningSystem(request, gm, {
    format: 1, name: `Savefall${again}`, core: { health: { model: 'pool' } },
    stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'wits', label: 'Wits' }] }],
    items: {
      types: [{ id: 'spells', label: 'SPELLS', one: 'Spell', cast: 'pools', columns: [
        { id: 'level', label: 'LEVEL', kind: 'number' }, { id: 'damage', label: 'DAMAGE', kind: 'damage' }, { id: 'save', label: 'SAVE', kind: 'text' }] }],
      list: [{ id: 'fan', label: 'Ember Fan', type: 'spells', values: { level: 0, damage: '13 FIRE', save: 'MIGHT · DC 8 · HALF' } }],
    },
    damage: { apply: 'auto' },
  });
  for (const key of SETTINGS) await asGm(request, gm, 'post', '/api/settings', { key, value: '' });
  const player = { username: `e2e_savecaster${again}`, password: 'e2e-player-password' };
  await approvedPlayer(request, gm, player);
  const jack = `Ember Jack${again}`;
  const sheet = await asGm(request, gm, 'post', '/api/sheets/npcs', { npc_label: jack, data: { name: jack, _resistances: [{ kind: 'resist', type: 'fire' }] } });
  const token = { name: jack, description: 'An NPC', shape: 'friendly_rhombus', x: 0, y: 0, z: 0, width: 1, height: 1, depth: 1 };
  const id = (await asGm(request, gm, 'post', '/api/locations', { ...token, hp_current: 20, hp_max: 20, hp_temp: 0 })).data[0].id as number;
  await asGm(request, gm, 'put', `/api/locations/${id}`, { ...token, melee_ac: 30, ranged_ac: 30 });
  await asGm(request, gm, 'post', `/api/sheets/npcs/${sheet.id}/link`, { location_id: id });
  const hp = async () => (await asGm(request, gm, 'get', '/api/locations') as { id: number; hp_current: number }[]).find((l) => l.id === id)?.hp_current;

  // The player: Ember Fan in their book, then ATTACK on Jack.
  await page.setViewportSize({ width: 1280, height: 900 });
  await signInAsPlayer(page, player);
  await page.getByRole('button', { name: 'CHARACTER_CONTROLS', exact: true }).click();
  await page.getByRole('button', { name: 'CHARACTER_SHEET', exact: true }).click();
  await expect.poll(async () => (await request.get(`/api/sheets/user/${player.username}`, { headers: { Authorization: `Bearer ${gm}` } })).ok(), { timeout: 15_000 }).toBe(true);
  await asGm(request, gm, 'put', `/api/sheets/user/${player.username}`, { fields: { inventory: JSON.stringify([{ name: 'Ember Fan', qty: 1, enc: '', bundled: false, carry: 'stowed', location: '', type: 'spells' }]) } });
  await sheetTab(page, 'ACTIONS');
  const fan = spellLine(page, 'Ember Fan');
  await expect(fan.getByRole('button', { name: 'CAST Ember Fan' })).toBeVisible({ timeout: 15_000 });
  await openToken(page, jack);
  await page.getByRole('button', { name: '⚔ ATTACK', exact: true }).click();
  await expect(page.getByText(/AWAITING_ROLL/).first()).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId('attack-hit-hint')).toHaveText("ROLL A d20 BELOW, A WEAPON'S HIT ON YOUR SHEET'S ACTIONS, OR CAST A SPELL");
  await page.locator('.win95-window').filter({ hasText: `ID.EXE · ${jack}` }).locator('.win95-close-btn', { hasText: '×' }).first().click();

  // The tray the attack opened covers the sheet: closed with its ×, the attack still waiting.
  const trayWindow = page.locator('.win95-window').filter({ hasText: 'DICE_TRAY.EXE' });
  if (await trayWindow.isVisible()) await trayWindow.locator('.win95-close-btn', { hasText: '×' }).first().click();
  await expect(page.getByTestId('attack-hit-hint')).toBeVisible();

  // CAST: no HIT, so the cast answers the attack; its damage waits on Jack, though the game applies damage at once.
  await fan.getByRole('button', { name: 'CAST Ember Fan' }).click();
  await expect(page.getByTestId('attack-hit-hint')).toHaveCount(0, { timeout: 15_000 });
  await expect.poll(async () => (await asGm(request, gm, 'get', `/api/locations`) as { id: number }[]).some((l) => l.id === id), { timeout: 5_000 }).toBe(true);
  expect(await hp()).toBe(20);

  // The GM's tray: ALL · 6, HALF · 3, NONE under the line; HALF takes 3.
  const context = await browser.newContext({ baseURL: info.project.use.baseURL, viewport: { width: 1280, height: 900 } });
  const gmPage = await context.newPage();
  await signInAsGm(gmPage);
  await gmPage.getByRole('button', { name: 'DICE_ROLLER', exact: true }).click();
  const toggle = gmPage.getByTitle('TOGGLE_HISTORY');
  await expect(async () => {
    if (!(await toggle.isVisible())) await gmPage.getByRole('button', { name: 'DICE_TRAY.exe', exact: true }).click();
    await expect(toggle).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 15_000 });
  if (!(await gmPage.getByTestId('dice-history').isVisible())) await toggle.click();
  const lands = gmPage.getByTestId('dice-history').getByRole('group', { name: 'How the hit lands' });
  await expect(lands).toHaveCount(1, { timeout: 15_000 });
  await expect(lands.getByRole('button')).toHaveText(['ALL · 6', 'HALF · 3', 'NONE']);
  await lands.getByRole('button', { name: 'HALF · 3' }).click();
  await expect.poll(hp, { timeout: 15_000 }).toBe(17);
  await expect(gmPage.getByTestId('waiting-done')).toHaveText('SAVED: HALF · APPLIED');
  await context.close();
});
