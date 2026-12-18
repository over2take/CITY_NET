import { test, expect } from '@playwright/test';
import { signInAsPlayer, gmToken, runningSystem, approvedPlayer, asGm, sheetTab } from './helpers';

// One of the game's renamed stays what it is (2026-12-17, the user: a Cutlass renamed "should still be a cutlass just unique with a new name";
// Spark renamed Spark D had become a spell written by hand). A player renames their Cutlass Glimmer on GEAR: still a weapon, its DAMAGE the
// Cutlass's, UNIQUE by its NAME; on ACTIONS as Glimmer. They rename Spark in the book: still the game's spell, cast from ACTIONS.
test('the Cutlass and a spell renamed stay what they are, UNIQUE by their name (2026-12-17)', async ({ page, request }, info) => {
  test.setTimeout(150_000);
  const again = info.retry ? `_${info.retry + 1}` : '';
  const gm = await gmToken(request);
  await runningSystem(request, gm, {
    format: 1, name: `Renamehold${again}`, core: { health: { model: 'pool' } },
    items: {
      types: [
        { id: 'weapons', label: 'WEAPONS', one: 'Weapon', on_sheet: 'equipped', columns: [{ id: 'damage', label: 'DAMAGE', kind: 'damage' }] },
        { id: 'gear', label: 'GEAR', one: 'Gear', columns: [] },
        { id: 'spells', label: 'SPELLS', one: 'Spell', cast: 'pools', columns: [{ id: 'level', label: 'LEVEL', kind: 'number' }, { id: 'damage', label: 'DAMAGE', kind: 'damage' }] },
      ],
      list: [
        { id: 'cutlass', label: 'Cutlass', type: 'weapons', values: { damage: '1d8' } },
        { id: 'spark', label: 'Spark', type: 'spells', values: { level: 0, damage: '1d10' } },
      ],
    },
  });
  const player = { username: `e2e_renamer${again}`, password: 'e2e-player-password' };
  await approvedPlayer(request, gm, player);
  const gear = async () => JSON.parse((await asGm(request, gm, 'get', `/api/sheets/user/${player.username}`)).data.inventory) as { name: string; item?: string; changed?: object }[];

  await page.setViewportSize({ width: 1280, height: 900 });
  await signInAsPlayer(page, player);
  await page.getByRole('button', { name: 'CHARACTER_CONTROLS', exact: true }).click();
  await page.getByRole('button', { name: 'CHARACTER_SHEET', exact: true }).click();
  await expect.poll(async () => (await request.get(`/api/sheets/user/${player.username}`, { headers: { Authorization: `Bearer ${gm}` } })).ok(), { timeout: 15_000 }).toBe(true);
  const line = (name: string, type: string) => ({ name, qty: 1, enc: '', bundled: false, carry: 'readied', location: '', type });
  await asGm(request, gm, 'put', `/api/sheets/user/${player.username}`, { fields: { name: 'Wren', inventory: JSON.stringify([line('Cutlass', 'weapons'), line('Spark', 'spells')]) } });

  // The Cutlass, on GEAR.
  await sheetTab(page, 'GEAR');
  await page.getByRole('button', { name: 'Cutlass, item 1' }).click({ timeout: 15_000 });
  await page.getByLabel('Item 1 name', { exact: true }).fill('Glimmer');
  await expect.poll(async () => (await gear())[0], { timeout: 15_000 }).toMatchObject({ name: 'Glimmer', item: 'cutlass', changed: { _name: { by: player.username } } });
  await expect(page.getByRole('group', { name: 'Item 1 NAME is unique' })).toContainText("the item's: Cutlass");
  await page.getByRole('button', { name: 'DONE', exact: true }).click();
  await expect(page.getByRole('region', { name: 'WEAPONS gear' })).toContainText('Glimmer');
  await expect(page.getByRole('note', { name: 'Item 1 is unique' })).toBeVisible();

  // On ACTIONS: Glimmer, with the Cutlass's DAMAGE.
  await sheetTab(page, 'ACTIONS');
  await expect(page.getByRole('button', { name: 'Roll Glimmer DAMAGE' })).toHaveText('1d8', { timeout: 15_000 });

  // Spark, renamed by its ✎ on ACTIONS: the game's spell still, never one written by hand, and cast.
  const spark = page.getByTestId('action-line-1');
  await spark.getByRole('button', { name: 'Edit Spark' }).click();
  await spark.getByLabel('Item 2 name', { exact: true }).fill('Spark D');
  await expect.poll(async () => (await gear())[1], { timeout: 15_000 }).toMatchObject({ name: 'Spark D', item: 'spark' });
  await spark.getByRole('button', { name: 'DONE', exact: true }).click();
  await expect(spark).not.toContainText('BY HAND');
  await expect(spark.getByRole('note', { name: 'Spark D is unique' })).toBeVisible();
  await expect(spark.getByRole('button', { name: 'Roll Spark D DAMAGE' })).toHaveText('1d10');
  await spark.getByRole('button', { name: 'CAST Spark' }).click();
  await page.getByTitle('TOGGLE_HISTORY').click();
  await expect(page.getByTestId('dice-history')).toContainText(/Spark/i, { timeout: 15_000 });
});
