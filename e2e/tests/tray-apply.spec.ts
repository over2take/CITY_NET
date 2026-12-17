import { test, expect } from '@playwright/test';
import { signInAsPlayer, signInAsGm, gmToken, runningSystem, approvedPlayer, asGm, sheetTab } from './helpers';

// APPLY from the dice tray (8w1; approved mockup docs/mockups/waiting-hits-quicker.html, section 1). Under APPLY DAMAGE CONFIRM a
// player rolls a Flame Tongue's "4 SLASHING + 6 FIRE DMG" from their GEAR and the GM SENDs it FULL to an NPC that RESISTS FIRE:
// its line in the GM's tray says WAITING ON ITS HEALTH with APPLY and DISMISS under it. APPLY takes 7 (4 + 6 halved to 3) off
// the NPC's 20 with nothing opened, and the line says APPLIED. The player, who made it but doesn't play the NPC, has no APPLY.

const SETTINGS = ['apply_damage', 'work_out_resistances', 'hit_totals_gm_only'];

test("the GM APPLYs a waiting hit from its line in the dice tray: 7 taken, the line says APPLIED; the player has no APPLY (8w1)", async ({ page, browser, request }, info) => {
  test.setTimeout(180_000);
  const again = info.retry ? `_${info.retry + 1}` : '';
  const gm = await gmToken(request);
  await runningSystem(request, gm, {
    format: 1, name: `Trayfall${again}`, core: { health: { model: 'pool' } },
    stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'might', label: 'Might' }] }],
    items: {
      types: [{ id: 'weapons', label: 'WEAPONS', one: 'Weapon', columns: [{ id: 'damage', label: 'DAMAGE', kind: 'damage' }] }],
      list: [{ id: 'tongue', label: 'Flame Tongue', type: 'weapons', values: { damage: '4 SLASHING + 6 FIRE DMG' } }],
    },
    damage: { apply: 'confirm' },
  });
  for (const key of SETTINGS) await asGm(request, gm, 'post', '/api/settings', { key, value: '' });
  const player = { username: `e2e_trayer${again}`, password: 'e2e-player-password' };
  await approvedPlayer(request, gm, player);
  const wight = `Ash Wight${again}`;
  const WIGHT = wight.toUpperCase();
  const sheet = await asGm(request, gm, 'post', '/api/sheets/npcs', { npc_label: wight, data: { name: wight, _resistances: [{ kind: 'resist', type: 'fire' }] } });
  const made = await asGm(request, gm, 'post', '/api/locations', { name: wight, description: 'An NPC', shape: 'friendly_rhombus', x: 0, y: 0, z: 0, width: 1, height: 1, depth: 1, hp_current: 20, hp_max: 20, hp_temp: 0 });
  const id = made.data[0].id;
  await asGm(request, gm, 'post', `/api/sheets/npcs/${sheet.id}/link`, { location_id: id });
  const hp = async () => (await asGm(request, gm, 'get', '/api/locations') as { id: number; hp_current: number }[]).find((l) => l.id === id)?.hp_current;

  await page.setViewportSize({ width: 1280, height: 900 });
  await signInAsGm(page);
  const context = await browser.newContext({ baseURL: info.project.use.baseURL, viewport: { width: 1280, height: 900 } });
  const mine = await context.newPage();
  await signInAsPlayer(mine, player);
  await mine.getByRole('button', { name: 'CHARACTER_CONTROLS', exact: true }).click();
  await mine.getByRole('button', { name: 'CHARACTER_SHEET', exact: true }).click();
  await sheetTab(mine, 'GEAR');
  const weapons = mine.getByRole('region', { name: 'WEAPONS gear' });
  await mine.getByRole('group', { name: 'Add by hand' }).getByRole('button', { name: 'Add a Weapon by hand' }).click();
  await weapons.getByLabel('Item 1 name', { exact: true }).fill('Flame Tongue');
  await expect.poll(async () => JSON.parse(String((await asGm(request, gm, 'get', `/api/sheets/user/${player.username}`)).data.inventory ?? '[]'))[0]?.name, { timeout: 15_000 }).toBe('Flame Tongue');
  await weapons.getByRole('button', { name: 'DONE', exact: true }).click();
  await weapons.getByRole('button', { name: 'Roll Item 1 DAMAGE' }).click();
  await weapons.getByRole('button', { name: 'EQUIP AND ROLL' }).click();
  await mine.getByTitle('TOGGLE_HISTORY').click();
  const theirs = mine.getByTestId('dice-history');
  await expect(theirs.locator('> div').filter({ hasText: new RegExp(`^${player.username}:\\s*rolled Flame Tongue DAMAGE`) })).toHaveCount(1, { timeout: 15_000 });

  // The GM's tray, its history showing.
  await page.getByRole('button', { name: 'DICE_ROLLER', exact: true }).click();
  const toggle = page.getByTitle('TOGGLE_HISTORY');
  await expect(async () => {
    if (!(await toggle.isVisible())) await page.getByRole('button', { name: 'DICE_TRAY.exe', exact: true }).click();
    await expect(toggle).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 15_000 });
  if (!(await page.getByTestId('dice-history').isVisible())) await toggle.click();
  const history = page.getByTestId('dice-history');
  const rolled = history.locator('> div').filter({ hasText: new RegExp(`^${player.username}:\\s*rolled Flame Tongue DAMAGE`) }).last();
  await rolled.getByRole('button', { name: 'Send Flame Tongue to' }).click({ timeout: 15_000 });
  const picker = rolled.getByRole('group', { name: 'SEND FLAME TONGUE (10 SLASHING + FIRE) TO' });
  await picker.getByRole('checkbox', { name: WIGHT, exact: true }).check();
  await expect(picker.getByTestId('send-would')).toContainText('WOULD TAKE 7', { timeout: 15_000 });
  await picker.getByRole('button', { name: 'SEND', exact: true }).click();

  // The sent line waits, with APPLY and DISMISS under it.
  const waiting = history.locator('> div').filter({ hasText: new RegExp(`SENT BY GM .*→ ${WIGHT} · .*WAITING ON ITS HEALTH`) }).last();
  const buttons = waiting.getByRole('group', { name: 'The waiting hit' });
  await expect(buttons.getByRole('button', { name: 'APPLY', exact: true })).toBeVisible({ timeout: 15_000 });
  await expect(buttons.getByRole('button', { name: 'DISMISS', exact: true })).toBeVisible();
  expect(await hp()).toBe(20);

  // The player's copy of that line: no APPLY, the NPC isn't theirs.
  const theirLine = theirs.locator('> div').filter({ hasText: new RegExp(`SENT BY GM .*→ ${WIGHT}`) }).last();
  await expect(theirLine).toBeVisible({ timeout: 15_000 });
  await expect(theirLine.getByRole('group', { name: 'The waiting hit' })).toHaveCount(0);

  // APPLY: taken off, nothing opened, the line says so.
  await buttons.getByRole('button', { name: 'APPLY', exact: true }).click();
  await expect(waiting.getByTestId('waiting-done')).toHaveText('APPLIED', { timeout: 15_000 });
  await expect.poll(hp, { timeout: 15_000 }).toBe(13);
  await expect(page.locator('.win95-window').filter({ hasText: `ID.EXE · ${wight}` })).toHaveCount(0);
  await context.close();
});
