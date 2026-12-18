import { test, expect } from '@playwright/test';
import { signInAsPlayer, gmToken, asGm, runningSystem, approvedPlayer, sheetTab } from './helpers';

// A new version reaches the sheets already saved (2026-12-15): a player's sheet, open, has DEFENSE 13; the GM publishes a version
// working it out another way, and it reads 15 there and then, with nothing typed, the player's own Agility as it was. Before, it kept
// the old number until something on the sheet was saved.

test('a version published changes the numbers on a sheet already open, with nothing saved on it (2026-12-15)', async ({ browser, request }, info) => {
  const again = info.retry ? `_${info.retry + 1}` : '';
  const gm = await gmToken(request);
  const game = (formula: string) => ({
    format: 1, name: `Publishfall${again}`, core: { health: { model: 'pool' } },
    stats: [{ id: 'attributes', label: 'ATTRIBUTES', stats: [{ id: 'agility', label: 'Agility' }] }],
    derived: [{ id: 'defense', label: 'Defense', formula }],
  });
  const id = await runningSystem(request, gm, game('10 + @agility'));
  const player = { username: `e2e_published${again}`, password: 'e2e-player-password' };
  await approvedPlayer(request, gm, player);
  const sheetOf = async () => (await asGm(request, gm, 'get', `/api/sheets/user/${player.username}`)).data;

  const context = await browser.newContext({ baseURL: info.project.use.baseURL });
  const mine = await context.newPage();
  await signInAsPlayer(mine, player);
  await mine.getByRole('button', { name: 'CHARACTER_CONTROLS', exact: true }).click();
  await mine.getByRole('button', { name: 'CHARACTER_SHEET', exact: true }).click();
  await mine.getByLabel('Agility', { exact: true }).fill('3');
  await expect.poll(async () => (await sheetOf())?.defense, { timeout: 15_000 }).toBe(13);
  const defense = mine.getByLabel('Defense', { exact: true });
  await expect(defense).toHaveValue('13', { timeout: 15_000 });

  await asGm(request, gm, 'put', `/api/systems/${id}/draft`, { definition: game('12 + @agility') });
  await asGm(request, gm, 'post', `/api/systems/${id}/publish`);
  await expect(defense).toHaveValue('15', { timeout: 15_000 });
  await expect(mine.getByLabel('Agility', { exact: true })).toHaveValue('3');
  expect((await sheetOf()).defense).toBe(15);
  await context.close();
});

// Gear changed by hand through a new version (the user, 2026-12-15: "what if an item or spell is unique"): an Axe made 3d12 on the
// sheet stays 3d12 while its RANGE, never touched, follows the new version; and the Axe renamed in that version is renamed on the sheet.
test('a unique Axe keeps its 3d12 through a version that changes and renames it, the rest following (2026-12-15)', async ({ browser, request }, info) => {
  const again = info.retry ? `_${info.retry + 1}` : '';
  const gm = await gmToken(request);
  const game = (label: string, damage: string, range: string) => ({
    format: 1, name: `Axefall${again}`, core: { health: { model: 'pool' } },
    stats: [{ id: 'attributes', label: 'ATTRIBUTES', stats: [{ id: 'might', label: 'Might' }] }],
    items: { types: [{ id: 'weapons', label: 'WEAPONS', one: 'Weapon', columns: [{ id: 'damage', label: 'DAMAGE', kind: 'damage' }, { id: 'range', label: 'RANGE', kind: 'text' }] }],
      list: [{ id: 'axe', label, type: 'weapons', values: { damage, range } }] },
  });
  const id = await runningSystem(request, gm, game('Axe', '1d8', 'near'));
  const player = { username: `e2e_axeowner${again}`, password: 'e2e-player-password' };
  await approvedPlayer(request, gm, player);

  const context = await browser.newContext({ baseURL: info.project.use.baseURL });
  const mine = await context.newPage();
  await signInAsPlayer(mine, player);
  await mine.getByRole('button', { name: 'CHARACTER_CONTROLS', exact: true }).click();
  await mine.getByRole('button', { name: 'CHARACTER_SHEET', exact: true }).click();
  await mine.getByLabel('Might', { exact: true }).fill('3');
  const sheetOf = async () => (await asGm(request, gm, 'get', `/api/sheets/user/${player.username}`)).data;
  await expect.poll(async () => (await sheetOf())?.might, { timeout: 15_000 }).toBe(3);
  await asGm(request, gm, 'put', `/api/sheets/user/${player.username}`, { fields: { inventory: JSON.stringify([
    { name: 'Axe', qty: 1, enc: '', bundled: false, carry: 'stowed', location: '', type: 'weapons', values: { damage: '3d12' } }]) } });
  await sheetTab(mine, 'GEAR');
  await expect(mine.getByRole('note', { name: 'Item 1 RANGE: near' })).toBeVisible({ timeout: 15_000 });

  await asGm(request, gm, 'put', `/api/systems/${id}/draft`, { definition: game('Great Axe', '1d10', 'far') });
  await asGm(request, gm, 'post', `/api/systems/${id}/publish`);
  await expect(mine.getByRole('note', { name: 'Item 1 RANGE: far' })).toBeVisible({ timeout: 15_000 });
  await expect(mine.getByText('Great Axe', { exact: true }).first()).toBeVisible();
  // The DAMAGE the player gave it, still its own, in its card.
  await mine.getByRole('button', { name: 'Edit item 1' }).click();
  await expect(mine.getByLabel('Item 1 DAMAGE', { exact: true })).toHaveValue('3d12');
  await context.close();
});
