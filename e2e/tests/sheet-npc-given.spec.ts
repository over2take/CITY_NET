import { test, expect } from '@playwright/test';
import { signInAsGm, signInAsPlayer, gmToken, asGm, runningSystem, approvedPlayer, sheetTab, spellLine } from './helpers';

// An NPC the GM gives a player, played and not changed (the user, 2026-12-15): the GM grants a friendly Ogre Mage to the players; the
// player opens it from its token, its Bow's HIT worked out (+3), FIREs, CASTs Gale from its slots, the log saying it by the Ogre's
// name; nothing of it can be picked, added or opened to change, and all of it lands on the Ogre's sheet, not their own.

test('a player plays the NPC the GM gave them: worked-out rolls, FIRE and CAST on its sheet, nothing to change (2026-12-15)', async ({ page, browser, request }, info) => {
  test.setTimeout(150_000);
  const again = info.retry ? `_${info.retry + 1}` : '';
  const gm = await gmToken(request);
  await runningSystem(request, gm, {
    format: 1, name: `Givengrove${again}`, core: { health: { model: 'pool' } },
    stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'wits', label: 'Wits' }] }],
    choices: [{ id: 'classes', one: 'Class', many: 'Classes', levelled: true, options: [{ id: 'mage', label: 'Mage', features: [
      { id: 'arcana', label: 'Arcana', pool: { name: 'SPELL SLOTS', shape: 'level', levels: { 1: '2' }, dc: '8 + @wits' } }] }] }],
    items: {
      types: [
        { id: 'weapons', label: 'WEAPONS', one: 'Weapon', on_sheet: 'equipped', columns: [{ id: 'hit', label: 'HIT', kind: 'dice' }, { id: 'ammo', label: 'AMMO', kind: 'count', button: 'FIRE' }] },
        { id: 'spells', label: 'SPELLS', one: 'Spell', cast: 'pools', columns: [{ id: 'level', label: 'LEVEL', kind: 'number' }, { id: 'save', label: 'SAVE', kind: 'text' }] }],
      list: [{ id: 'bow', label: 'Bow', type: 'weapons', values: { hit: '1d20 + @wits', ammo: 6 } }, { id: 'gale', label: 'Gale', type: 'spells', values: { level: 1, save: 'MIGHT' }, spell_dc: { from: 'class' } }],
    },
  });
  const player = { username: `e2e_npcplayer${again}`, password: 'e2e-player-password' };
  await approvedPlayer(request, gm, player);
  const ogre = `Given Ogre${again}`;
  const shape = { name: ogre, description: 'An NPC', shape: 'friendly_rhombus', x: 0, y: 0, z: 0, width: 1, height: 1, depth: 1 };
  const tokenId = (await asGm(request, gm, 'post', '/api/locations', { ...shape, hp_current: 20, hp_max: 20, hp_temp: 0 })).data[0].id as number;
  const line = (name: string, type: string) => ({ name, qty: 1, enc: '', bundled: false, carry: 'readied', location: '', type });
  const npc = await asGm(request, gm, 'post', '/api/sheets/npcs', { npc_label: ogre, data: { name: ogre, wits: 3, inventory: JSON.stringify([line('Bow', 'weapons'), line('Gale', 'spells')]),
    _choices: { classes: [{ option: 'mage', level: 1 }] } } });
  await asGm(request, gm, 'post', `/api/sheets/npcs/${npc.id}/link`, { location_id: tokenId });
  const sheetOf = async () => (await asGm(request, gm, 'get', `/api/sheets/npcs/${npc.id}`)).data;

  // The GM: the Ogre's token, EDIT, PLAYER_CONTROL to ALL PLAYERS.
  const pickOut = async (p: typeof page) => {
    await p.getByRole('button', { name: 'QUICK_ACCESS', exact: true }).click();
    const list = p.locator('.quick-access-panel');
    if (!(await list.getByText(ogre, { exact: true }).isVisible())) await list.getByText(/DEFINED_STRUCTURES/).click();
    await list.getByText(ogre, { exact: true }).click();
  };
  // ID.EXE, opened with the token, leaves the dashboard's EDIT clear (2026-12-17).
  await page.setViewportSize({ width: 1280, height: 900 });
  await signInAsGm(page);
  await pickOut(page);
  await page.locator('.selection-panel').getByRole('button', { name: 'EDIT', exact: true }).click();
  await page.getByLabel('Grant control').selectOption({ label: 'ALL PLAYERS' });
  await expect.poll(async () => JSON.parse((await asGm(request, gm, 'get', '/api/locations') as { id: number; controllers?: string }[]).find((l) => l.id === tokenId)?.controllers || '{}').all, { timeout: 15_000 }).toBe(true);

  const context = await browser.newContext({ baseURL: info.project.use.baseURL, viewport: { width: 1280, height: 900 } });
  const mine = await context.newPage();
  await signInAsPlayer(mine, player);
  await pickOut(mine);
  await mine.getByRole('button', { name: 'OPEN_SHEET', exact: true }).click();
  await expect(mine.getByText('THE GM GAVE YOU THIS NPC · YOU PLAY IT · ONLY THE GM CHANGES ITS SHEET')).toBeVisible({ timeout: 15_000 });
  await sheetTab(mine, 'ACTIONS');
  await expect(mine.getByRole('button', { name: /^Roll .* HIT$/ }).first()).toHaveText('+3', { timeout: 15_000 });
  await mine.getByRole('button', { name: /^FIRE .* AMMO$/ }).click();
  await expect(mine.getByRole('note', { name: /AMMO: 5 \/ 6$/ })).toBeVisible({ timeout: 15_000 });
  await sheetTab(mine, 'GEAR');
  await expect(mine.getByRole('button', { name: '+ WEAPON' })).toHaveCount(0);
  await expect(mine.getByRole('button', { name: /^EQUIP / })).toHaveCount(0);
  await sheetTab(mine, 'ACTIONS');
  const gale = spellLine(mine, 'Gale');
  await gale.getByRole('button', { name: 'CAST Gale' }).click();
  await gale.getByRole('group', { name: 'Pay for Gale' }).getByRole('button', { name: 'SPELL SLOTS · 1ST (2 LEFT)' }).click();
  await expect(mine.getByRole('group', { name: 'SPELL SLOTS 1ST: 1 of 2 left' })).toBeVisible({ timeout: 15_000 });

  // Its class: shown, with nothing to pick, raise or drop.
  await sheetTab(mine, 'CHARACTER');
  await expect(mine.getByRole('group', { name: 'Mage', exact: true })).toBeVisible();
  await expect(mine.getByRole('button', { name: /Mage level|Drop Mage/ })).toHaveCount(0);

  // On the Ogre's sheet; the log by its name.
  expect(JSON.parse((await sheetOf()).inventory)[0].counts).toEqual({ ammo: 5 });
  await sheetTab(mine, 'ACTIONS');
  await mine.getByRole('button', { name: /^Roll .* HIT$/ }).first().click();
  await expect(mine.getByText('DICE_TRAY.EXE', { exact: true })).toBeVisible({ timeout: 15_000 });
  await mine.getByTitle('TOGGLE_HISTORY').click();
  await expect(mine.getByTestId('dice-history').locator('> div').filter({ hasText: `${ogre} cast GALE` })).toContainText('SAVE: MIGHT · DC 11', { timeout: 15_000 });
  await context.close();
});
