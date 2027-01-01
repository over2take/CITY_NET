import { test, expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { signInAsPlayer, gmToken, runningSystem, approvedPlayer, asGm } from './helpers';

// A character saved to a file and brought back in (Phase 9; approved mockup docs/mockups/dead-characters.html, section 4):
// EXPORT on a hurt character's sheet shows what the file has instead and saves them rested; another player brings the file in
// over the character they play, in their sheet's tab, and it is the same one, down to the file it saves again.

const read = async (page: Page, name: RegExp) => {
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name }).click()]);
  return { name: download.suggestedFilename(), path: await download.path(), file: JSON.parse(await readFile(await download.path(), 'utf8')) };
};

test('a hurt character is exported rested, and another player brings them in over their own', async ({ browser, request }, info) => {
  test.setTimeout(180_000);
  const again = info.retry ? `_${info.retry + 1}` : '';
  const gm = await gmToken(request);
  await runningSystem(request, gm, {
    format: 1, name: `Filehold${again}`, core: { health: { model: 'pool' }, advancement: ['levels'] },
    stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'might', label: 'Might' }] }],
    choices: [{ id: 'classes', one: 'Class', many: 'Classes', levelled: true, options: [{ id: 'soldier', label: 'Soldier', die: 10 }] }],
  });
  const players = { wren: { username: `e2e_filewren${again}`, password: 'e2e-player-password' }, sam: { username: `e2e_filesam${again}`, password: 'e2e-player-password' } };
  const tokenOf = async (owner: string) => (await asGm(request, gm, 'get', '/api/locations')).find((l: { owner?: string; shape?: string }) => l.shape === 'rhombus' && l.owner === owner);
  const sheetOf = async (owner: string) => (await asGm(request, gm, 'get', `/api/sheets/user/${owner}`)).data;

  /** A player on the map with this health, their sheet open and filled in. */
  const playing = async (player: { username: string; password: string }, name: string, hp: number, max: number, fields: object) => {
    await approvedPlayer(request, gm, player);
    await asGm(request, gm, 'post', '/api/locations', {
      name, description: '', shape: 'rhombus', owner: player.username, x: 0, y: 0, z: 0, width: 1, height: 1, depth: 1,
      hp_current: hp, hp_max: max, hp_temp: 0, battle_map_id: -1, floor_index: -1,
    });
    const context = await browser.newContext({ baseURL: info.project.use.baseURL });
    const page = await context.newPage();
    await signInAsPlayer(page, player);
    await page.getByRole('button', { name: 'CHARACTER_CONTROLS', exact: true }).click();
    await page.getByRole('button', { name: 'CHARACTER_SHEET', exact: true }).click();
    await expect(page.getByLabel('Might', { exact: true })).toBeVisible({ timeout: 15_000 });
    await asGm(request, gm, 'put', `/api/sheets/user/${player.username}`, { fields: { name, ...fields } });
    return { context, page };
  };
  const wren = await playing(players.wren, 'Wren', 7, 20, { might: 14, _choices: { classes: [{ option: 'soldier', level: 4 }] }, inventory: JSON.stringify([{ name: 'Rope', qty: 2 }]) });
  const sam = await playing(players.sam, 'Sam', 3, 9, { might: 8 });

  // EXPORT in SHEET.EXE: 7 right now, 20 in the file; and the table's health stays.
  await wren.page.getByRole('button', { name: 'EXPORT', exact: true }).click();
  await expect(wren.page.getByText('EXPORT.EXE · WREN')).toBeVisible({ timeout: 15_000 });
  await expect(wren.page.getByRole('row', { name: 'HP 7 20' })).toBeVisible();
  const saved = await read(wren.page, /^SAVE WREN\.JSON$/);
  expect(saved.name).toBe('wren.json');
  expect(saved.file).toMatchObject({ citynet_character: 1, name: 'Wren', health: { max: 20 }, sheet: { might: 14 } });
  expect((await tokenOf(players.wren.username)).hp_current).toBe(7);

  // Sam's tab: IMPORT, the file, over Sam.
  const [tab] = await Promise.all([sam.context.waitForEvent('page'), sam.page.getByRole('button', { name: 'Open in new tab' }).click()]);
  await tab.waitForLoadState();
  await tab.getByRole('button', { name: 'IMPORT', exact: true }).click();
  await tab.getByLabel('Upload a JSON file').setInputFiles(saved.path);
  const box = tab.getByRole('group', { name: 'Bring them in' });
  await expect(box).toContainText('WREN · SOLDIER 4 · 20 HP · 1 ITEM', { timeout: 15_000 });
  // In sight at once, as the window scrolls.
  await expect(box.getByRole('button', { name: 'BRING THEM IN OVER SAM' })).toBeInViewport({ ratio: 1 });
  await box.getByRole('button', { name: 'BRING THEM IN OVER SAM' }).click();
  await expect(box.getByRole('status')).toHaveText('Wren is in play, rested.', { timeout: 15_000 });
  await expect(tab.getByLabel('Might', { exact: true })).toHaveValue('14', { timeout: 15_000 });
  await expect(sam.page.getByLabel('Might', { exact: true })).toHaveValue('14', { timeout: 15_000 });
  expect(await tokenOf(players.sam.username)).toMatchObject({ name: 'Wren', hp_current: 20, hp_max: 20 });
  expect((await sheetOf(players.sam.username))._choices.classes).toEqual([{ option: 'soldier', level: 4 }]);

  // Saved again from there, they are the same: nothing left to rest.
  await tab.getByRole('button', { name: 'EXPORT', exact: true }).click();
  await expect(tab.getByText('WREN is rested already.', { exact: false })).toBeVisible({ timeout: 15_000 });
  const second = await read(tab, /^SAVE WREN\.JSON$/);
  expect({ ...second.file, saved: '' }).toEqual({ ...saved.file, saved: '' });
  await wren.context.close();
  await sam.context.close();
});
