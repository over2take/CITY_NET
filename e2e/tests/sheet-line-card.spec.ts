import { test, expect } from '@playwright/test';
import { signInAsPlayer, gmToken, runningSystem, approvedPlayer, asGm, sheetTab } from './helpers';

// All a line's card asks (2026-12-17, the user: "we will need this for custom items and weapons too"): a player writes a spell of their own in
// with a RITUAL mark, a material each cast uses and its WORDS, a potion that SPLITS its healing, and a dagger with words; each is on ACTIONS as
// the game's own would be, and a cast takes the material. The game's Draught changed the same way is UNIQUE, and THE ITEM'S puts it back.
test('a spell, a potion and a weapon written by hand, with marks, materials, words and who it heals (2026-12-17)', async ({ page, request }, info) => {
  test.setTimeout(150_000);
  const again = info.retry ? `_${info.retry + 1}` : '';
  const gm = await gmToken(request);
  await runningSystem(request, gm, {
    format: 1, name: `Handwrought${again}`, core: { health: { model: 'pool' } },
    items: {
      types: [
        { id: 'weapons', label: 'WEAPONS', one: 'Weapon', on_sheet: 'equipped', columns: [{ id: 'damage', label: 'DAMAGE', kind: 'damage' }] },
        { id: 'potions', label: 'POTIONS', one: 'Potion', on_sheet: 'usable', columns: [{ id: 'healing', label: 'HEALING', kind: 'heal' }] },
        { id: 'gear', label: 'GEAR', one: 'Gear', columns: [] },
        { id: 'spells', label: 'SPELLS', one: 'Spell', cast: 'pools', columns: [{ id: 'level', label: 'LEVEL', kind: 'number' }, { id: 'ritual', label: 'RITUAL', kind: 'mark' }, { id: 'materials', label: 'MATERIALS', kind: 'items' }] },
      ],
      list: [
        { id: 'sulfur', label: 'Sulfur Pinch', type: 'gear' },
        { id: 'draught', label: 'Draught', type: 'potions', values: { healing: '1d4' }, heals: 'each', description: 'Bitter, but it works.' },
      ],
    },
  });
  const player = { username: `e2e_handwright${again}`, password: 'e2e-player-password' };
  await approvedPlayer(request, gm, player);
  const gear = async () => JSON.parse((await asGm(request, gm, 'get', `/api/sheets/user/${player.username}`)).data.inventory) as { name: string; qty: number; heals?: string; description?: string; values?: object; changed?: object }[];
  const named = async (name: string) => (await gear()).find((l) => l.name === name);

  await page.setViewportSize({ width: 1280, height: 900 });
  await signInAsPlayer(page, player);
  await page.getByRole('button', { name: 'CHARACTER_CONTROLS', exact: true }).click();
  await page.getByRole('button', { name: 'CHARACTER_SHEET', exact: true }).click();
  await expect.poll(async () => (await request.get(`/api/sheets/user/${player.username}`, { headers: { Authorization: `Bearer ${gm}` } })).ok(), { timeout: 15_000 }).toBe(true);
  const line = (name: string, type: string, more: object = {}) => ({ name, qty: 1, enc: '', bundled: false, carry: 'readied', location: '', type, ...more });
  await asGm(request, gm, 'put', `/api/sheets/user/${player.username}`, { fields: { name: 'Wren', inventory: JSON.stringify([
    line('Moth Light', 'spells', { values: { level: 0 } }), line('My Brew', 'potions', { values: { healing: '2d4' } }), line('My Dagger', 'weapons', { values: { damage: '1d4' } }), line('Draught', 'potions'), line('Sulfur Pinch', 'gear', { qty: 2 }),
  ]) } });

  // The spell, on ACTIONS.
  await sheetTab(page, 'ACTIONS');
  const moth = page.getByTestId('action-line-0');
  await moth.getByRole('button', { name: 'Edit Moth Light' }).click({ timeout: 15_000 });
  await moth.getByRole('switch', { name: 'Item 1 RITUAL' }).click();
  await moth.getByLabel('Item 1 MATERIALS: add an item it needs').fill('sulf');
  await moth.getByRole('button', { name: 'Sulfur Pinch', exact: true }).click();
  await moth.getByRole('button', { name: 'Sulfur Pinch: used by each use' }).click();
  await moth.getByLabel('Item 1 words', { exact: true }).fill('A hundred pale moths, each a candle.');
  await expect.poll(() => named('Moth Light'), { timeout: 15_000 }).toMatchObject({ description: 'A hundred pale moths, each a candle.', values: { level: 0, ritual: true, materials: [{ item: 'sulfur', count: 1, used: true }] } });
  await moth.getByRole('button', { name: 'DONE', exact: true }).click();
  await expect(moth.getByRole('note', { name: 'Moth Light is RITUAL' })).toBeVisible();
  await expect(moth.getByRole('button', { name: 'What Moth Light does' })).toHaveText('A hundred pale moths, each a candle.');
  // USE ticked, its cast takes one.
  const use = moth.getByRole('checkbox', { name: /^USE SULFUR PINCH ×1/ });
  await use.click();
  await expect(use).toBeChecked({ timeout: 15_000 });
  await moth.getByRole('button', { name: 'CAST Moth Light' }).click();
  await expect.poll(async () => (await named('Sulfur Pinch'))?.qty, { timeout: 15_000 }).toBe(1);

  // The potion and the dagger, on GEAR.
  await sheetTab(page, 'GEAR');
  await page.getByRole('button', { name: 'My Brew, item 2' }).click();
  await page.getByRole('group', { name: 'Item 2 heals' }).getByRole('button', { name: 'SPLIT BETWEEN THEM' }).click();
  await page.getByRole('button', { name: 'My Dagger, item 3' }).click();
  await page.getByLabel('Item 3 words', { exact: true }).fill('My mother’s.');
  await expect.poll(async () => [(await named('My Brew'))?.heals, (await named('My Dagger'))?.description], { timeout: 15_000 }).toEqual(['split', 'My mother’s.']);
  // The game's, made to heal one: UNIQUE, by whom, and put back.
  await page.getByRole('button', { name: 'Draught, item 4' }).click();
  await page.getByRole('group', { name: 'Item 4 heals' }).getByRole('button', { name: 'ONE', exact: true }).click();
  await expect(page.getByRole('note', { name: 'Item 4 is unique' })).toBeVisible();
  await expect.poll(async () => (await named('Draught'))?.changed, { timeout: 15_000 }).toEqual({ _heals: { by: player.username, at: expect.any(String) } });
  await page.getByRole('button', { name: "Item 4 HEALS: the item's" }).click();
  await expect(page.getByRole('note', { name: 'Item 4 is unique' })).toHaveCount(0);

  // And to act with: who each heals, and what each does.
  await sheetTab(page, 'ACTIONS');
  const brew = page.getByTestId('action-line-1');
  await expect(brew).toContainText('SPLIT BETWEEN THEM');
  await expect(page.getByTestId('action-line-3')).toContainText('HEALS EACH, IN FULL');
  await expect(page.getByTestId('action-line-2').getByRole('button', { name: 'What My Dagger does' })).toHaveText('My mother’s.');
  await brew.getByRole('button', { name: 'Roll My Brew HEALING' }).click();
  await page.getByTitle('TOGGLE_HISTORY').click();
  await expect(page.getByTestId('dice-history')).toContainText(/My Brew HEALING/i, { timeout: 15_000 });
  // Split, in the player's own tray: an amount for each, what is left said.
  await page.getByTestId('dice-history').getByRole('button', { name: 'Heal with My Brew' }).click({ timeout: 15_000 });
  await expect(page.getByTestId('dice-history').getByRole('group', { name: /^HEAL WITH MY BREW/ })).toContainText('SPLIT BETWEEN THEM', { timeout: 15_000 });
});
