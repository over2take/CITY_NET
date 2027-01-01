import { test, expect } from '@playwright/test';
import { signInAsPlayer, signInAsGm, gmToken, runningSystem, approvedPlayer, asGm, sheetTab, equipAndAct } from './helpers';

// The map's ! (8w2; approved mockup docs/mockups/waiting-hits-quicker.html, section 2). Under APPLY DAMAGE CONFIRM a player rolls a
// Flame Tongue from GEAR and the GM SENDs it to an NPC: a blinking ! shows above the NPC on the GM's map, first in its row, and
// none on the player's, who made it but doesn't play the NPC. Clicked, the NPC's window opens on HEALTH at its waiting hit; APPLY
// there takes 7 and the ! goes.

const SETTINGS = ['apply_damage', 'work_out_resistances', 'hit_totals_gm_only'];

test("a blinking ! above an NPC while a hit waits on it, the GM's alone; clicked, its HEALTH opens at the hit; applied, it goes (8w2)", async ({ page, browser, request }, info) => {
  test.setTimeout(180_000);
  const again = info.retry ? `_${info.retry + 1}` : '';
  const gm = await gmToken(request);
  await runningSystem(request, gm, {
    format: 1, name: `Bangfall${again}`, core: { health: { model: 'pool' } },
    stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'might', label: 'Might' }] }],
    items: {
      types: [{ id: 'weapons', label: 'WEAPONS', one: 'Weapon', columns: [{ id: 'damage', label: 'DAMAGE', kind: 'damage' }] }],
      list: [{ id: 'tongue', label: 'Flame Tongue', type: 'weapons', values: { damage: '4 SLASHING + 6 FIRE DMG' } }],
    },
    damage: { apply: 'confirm' },
  });
  for (const key of SETTINGS) await asGm(request, gm, 'post', '/api/settings', { key, value: '' });
  const player = { username: `e2e_banger${again}`, password: 'e2e-player-password' };
  await approvedPlayer(request, gm, player);
  const shade = `Grave Shade${again}`;
  const SHADE = shade.toUpperCase();
  const sheet = await asGm(request, gm, 'post', '/api/sheets/npcs', { npc_label: shade, data: { name: shade, _resistances: [{ kind: 'resist', type: 'fire' }] } });
  const made = await asGm(request, gm, 'post', '/api/locations', { name: shade, description: 'An NPC', shape: 'friendly_rhombus', x: 0, y: 0, z: 0, width: 1, height: 1, depth: 1, hp_current: 20, hp_max: 20, hp_temp: 0 });
  const id = made.data[0].id;
  // A larger token on the same spot: it hides neither the ! nor the icons of the one under it (2026-12-23).
  await asGm(request, gm, 'post', '/api/locations', { name: `Great Lantern${again}`, description: '', shape: 'rhombus', x: 0, y: 0, z: 0, width: 3.75, height: 3.75, depth: 3.75, color: '#4466cc', owner: 'e2e_gm', hp_current: 14, hp_max: 20, hp_temp: 0 });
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
  await equipAndAct(mine, 'Flame Tongue');
  await mine.getByRole('button', { name: 'Roll Flame Tongue DAMAGE' }).click();

  // The GM sends it from the tray.
  await page.getByRole('button', { name: 'DICE_ROLLER', exact: true }).click();
  const toggle = page.getByTitle('TOGGLE_HISTORY');
  await expect(async () => {
    if (!(await toggle.isVisible())) await page.getByRole('button', { name: 'DICE_TRAY.exe', exact: true }).click();
    await expect(toggle).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 15_000 });
  if (!(await page.getByTestId('dice-history').isVisible())) await toggle.click();
  const rolled = page.getByTestId('dice-history').locator('> div').filter({ hasText: new RegExp(`^${player.username}:\\s*rolled Flame Tongue DAMAGE`) }).last();
  await rolled.getByRole('button', { name: 'Send Flame Tongue to' }).click({ timeout: 15_000 });
  const picker = rolled.getByRole('group', { name: 'SEND FLAME TONGUE (10 SLASHING + FIRE) TO' });
  await picker.getByRole('checkbox', { name: SHADE, exact: true }).check();
  await expect(picker.getByTestId('send-would')).toContainText('WOULD TAKE 7', { timeout: 15_000 });
  await picker.getByRole('button', { name: 'SEND', exact: true }).click();
  await page.keyboard.press('Escape');

  // The ! on the GM's map, first in the NPC's row; none on the player's.
  const bang = page.getByRole('button', { name: 'A hit waits: open its HEALTH' });
  await expect(bang).toHaveCount(1, { timeout: 15_000 });
  await expect(bang).toHaveText('!');
  await expect(bang).toHaveClass('waiting-bang');
  await expect(mine.getByRole('button', { name: 'A hit waits: open its HEALTH' })).toHaveCount(0);

  // Clicked: the NPC's window, on HEALTH, its waiting hit there.
  await bang.click();
  const win = page.locator('.win95-window').filter({ hasText: `ID.EXE · ${shade}` });
  await expect(win).toBeVisible({ timeout: 15_000 });
  const box = win.getByRole('group', { name: 'Hits waiting' });
  await expect(box.getByTestId('would-take')).toHaveText('WOULD TAKE 7 OF 10', { timeout: 15_000 });
  await box.getByRole('button', { name: /^APPLY 7: Flame Tongue from / }).click();
  await expect.poll(hp, { timeout: 15_000 }).toBe(13);
  await expect(bang).toHaveCount(0, { timeout: 15_000 });
  await context.close();
});
