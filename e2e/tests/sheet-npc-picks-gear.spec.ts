import { test, expect } from '@playwright/test';
import { signInAsGm, gmToken, asGm, runningSystem, sheetTab } from './helpers';

// An NPC's sheet works as a player's (the user, 2026-12-15: "NPC sheets shouldn't be much different from a player's"): the GM opens an
// Ogre from its token, makes it a Mage though it isn't met, level 3, its Guard worked out from it; on GEAR its Bow is worn and
// attuned, its +2 Wits counting, and FIRE takes a shot. Kept on the Ogre's sheet, and the GM's own character isn't touched.

test('the GM gives an NPC a class and levels, and it wears, attunes and fires its gear (2026-12-15)', async ({ page, request }, info) => {
  test.setTimeout(120_000);
  const again = info.retry ? `_${info.retry + 1}` : '';
  const gm = await gmToken(request);
  await runningSystem(request, gm, {
    format: 1, name: `Ogregrove${again}`, core: { health: { model: 'pool' } },
    stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'wits', label: 'Wits' }] }],
    derived: [{ id: 'guard', label: 'Guard', formula: '10 + @mage_level' }],
    choices: [{ id: 'classes', one: 'Class', many: 'Classes', levelled: true, options: [{ id: 'mage', label: 'Mage', requires: '@wits >= 13' }] }],
    items: {
      slots: [{ id: 'attuned', label: 'ATTUNED', count: 1 }],
      types: [{ id: 'weapons', label: 'WEAPONS', one: 'Weapon', on_sheet: 'equipped', columns: [{ id: 'ammo', label: 'AMMO', kind: 'count', button: 'FIRE' }] }],
      list: [{ id: 'bow', label: 'Bow', type: 'weapons', needs: 'attuned', values: { ammo: 6 }, features: [{ id: 'keen', label: 'Keen', modifiers: [{ target: 'wits', amount: '2' }] }] }],
    },
  });
  const ogre = `Ogre Grove${again}`;
  const shape = { name: ogre, description: 'An NPC', shape: 'friendly_rhombus', x: 0, y: 0, z: 0, width: 1, height: 1, depth: 1 };
  const tokenId = (await asGm(request, gm, 'post', '/api/locations', { ...shape, hp_current: 20, hp_max: 20, hp_temp: 0 })).data[0].id as number;
  const line = { name: 'Bow', qty: 1, enc: '', bundled: false, carry: 'readied', location: '', type: 'weapons' };
  const npc = await asGm(request, gm, 'post', '/api/sheets/npcs', { npc_label: ogre, data: { name: ogre, wits: 10, inventory: JSON.stringify([line]) } });
  await asGm(request, gm, 'post', `/api/sheets/npcs/${npc.id}/link`, { location_id: tokenId });
  const sheetOf = async () => (await asGm(request, gm, 'get', `/api/sheets/npcs/${npc.id}`)).data;

  await page.setViewportSize({ width: 1280, height: 900 });
  await signInAsGm(page);
  await page.getByRole('button', { name: 'QUICK_ACCESS', exact: true }).click();
  const list = page.locator('.quick-access-panel');
  if (!(await list.getByText(ogre, { exact: true }).isVisible())) await list.getByText(/DEFINED_STRUCTURES/).click();
  await list.getByText(ogre, { exact: true }).click();
  await page.getByRole('button', { name: 'OPEN_SHEET', exact: true }).click();
  await sheetTab(page, 'CHARACTER');
  await page.getByRole('group', { name: 'Pick a Class' }).getByRole('button', { name: 'MAGE' }).click();
  const mage = page.getByRole('group', { name: 'Mage', exact: true });
  await mage.getByRole('button', { name: 'Mage level up' }).click();
  await expect.poll(async () => (await sheetOf())._choices?.classes?.[0]?.level, { timeout: 15_000 }).toBe(2);
  await mage.getByRole('button', { name: 'Mage level up' }).click();
  await expect.poll(async () => (await sheetOf()).guard, { timeout: 15_000 }).toBe(13);

  await sheetTab(page, 'GEAR');
  const bow = page.getByTestId('gear-item-bow');
  await bow.getByRole('button', { name: 'WEAR Bow' }).click();
  await bow.getByRole('button', { name: 'ATTUNE Bow' }).click();
  await expect.poll(async () => (await sheetOf())._worked?.from?.wits?.[0]?.amount, { timeout: 15_000 }).toBe(2);
  await sheetTab(page, 'ACTIONS');
  await page.getByRole('button', { name: 'FIRE Bow AMMO' }).click();
  await expect(page.getByRole('note', { name: 'Bow AMMO: 5 / 6' })).toBeVisible({ timeout: 15_000 });
  expect(JSON.parse((await sheetOf()).inventory)[0].counts).toEqual({ ammo: 5 });
});
