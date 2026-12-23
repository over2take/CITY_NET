import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { signInAsPlayer, gmToken, runningSystem, approvedPlayer, asGm } from './helpers';

// MY_CHARACTERS.EXE (Phase 9; approved mockup docs/mockups/dead-characters.html, section 1): a player's characters as cards, opened
// from the token panel. One given a picture, another begun and made, the first looked at and played again as they were, a saved one
// brought in as a new character; and the table's setting, which holds all of it but looking.

/** One black pixel. */
const PIXEL = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');

test('MY_CHARACTERS: one put away for a new one, looked at, played again, and a file brought in as another', async ({ page, request }, info) => {
  test.setTimeout(150_000);
  const again = info.retry ? `_${info.retry + 1}` : '';
  const gm = await gmToken(request);
  const game = `Manyfold${again}`;
  await runningSystem(request, gm, {
    format: 1, name: game, core: { health: { model: 'pool' }, advancement: ['levels'] },
    stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'might', label: 'Might' }] }],
    choices: [
      { id: 'species', one: 'Species', many: 'Species', options: [{ id: 'dwarf', label: 'Dwarf' }] },
      { id: 'classes', one: 'Class', many: 'Classes', levelled: true, options: [{ id: 'soldier', label: 'Soldier', die: 10 }] },
    ],
  });
  const player = { username: `e2e_manykes${again}`, password: 'e2e-player-password' };
  await approvedPlayer(request, gm, player);
  const { data: [{ id }] } = await asGm(request, gm, 'post', '/api/locations', {
    name: 'Wren', description: '', shape: 'rhombus', owner: player.username, x: 0, y: 0, z: 0, width: 1, height: 1, depth: 1,
    hp_current: 7, hp_max: 20, hp_temp: 0, battle_map_id: -1, floor_index: -1,
  });
  const token = async () => { const t = (await asGm(request, gm, 'get', '/api/locations')).find((l: { id: number }) => l.id === id); return [t.name, t.hp_current, t.hp_max]; };
  const fill = (fields: object) => asGm(request, gm, 'put', `/api/sheets/user/${player.username}`, { fields });

  await signInAsPlayer(page, player);
  await page.getByRole('button', { name: 'CHARACTER_CONTROLS', exact: true }).click();
  await page.getByRole('button', { name: 'MY_CHARACTERS', exact: true }).click();
  const mine = page.locator('.win95-window').filter({ hasText: 'MY_CHARACTERS.EXE' });
  const card = (name: string) => mine.getByRole('article', { name, exact: true });
  const does = (name: string, what: string) => card(name).getByRole('button', { name: what, exact: true });
  const plus = mine.getByRole('button', { name: /NEW CHARACTER/ });
  const count = (n: number) => expect(mine.getByText(`${game.toUpperCase()} · ${n} OF 20 CHARACTERS`)).toBeVisible({ timeout: 15_000 });
  /** SHEET.EXE opens over the cards for each new one. */
  const closeSheet = () => page.locator('.win95-window').filter({ has: page.getByRole('group', { name: 'Vitals' }) }).locator('.win95-title-bar').getByRole('button').last().click();
  await count(0);

  // Their first, with no guided steps here: the sheet opens to make them.
  await plus.click();
  await expect(page.getByLabel('Might', { exact: true })).toBeVisible({ timeout: 15_000 });
  await closeSheet();
  await fill({ name: 'Wren', might: 14, _choices: { species: [{ option: 'dwarf' }], classes: [{ option: 'soldier', level: 4 }] } });
  await asGm(request, gm, 'put', `/api/locations/${id}/health`, { hp_current: 7, hp_max: 20 });
  await expect(card('Wren')).toContainText('LEVEL 4 | DWARF | SOLDIER', { timeout: 15_000 });
  await expect(card('Wren')).toContainText('PLAYING NOW');
  await expect(card('Wren')).toContainText('7/20 HP', { timeout: 15_000 });
  await mine.getByLabel('Backdrop for Wren').setInputFiles({ name: 'sea.png', mimeType: 'image/png', buffer: PIXEL });
  await expect(card('Wren').getByRole('button', { name: "Remove Wren's backdrop" })).toBeVisible({ timeout: 15_000 });

  // A second: Wren is put away with their health, picture and all.
  await plus.click();
  await expect(card('NO NAME YET')).toContainText('BEING MADE', { timeout: 15_000 });
  await expect(plus).toBeDisabled();
  await closeSheet();
  await fill({ name: 'Moss', might: 9 });
  await expect(card('Moss')).toContainText('PLAYING NOW', { timeout: 15_000 });
  await expect(card('Wren')).toContainText('PUT AWAY');
  await expect(card('Wren')).toContainText('7/20 HP');
  await expect(card('Wren').getByRole('button', { name: "Remove Wren's backdrop" })).toBeVisible();
  await expect.poll(token, { timeout: 15_000 }).toEqual(['Moss', null, null]);

  // Looked at, and nothing on it to change; saved from their card.
  await does('Wren', 'VIEW').click();
  const seen = page.locator('.win95-window').filter({ hasText: 'SHEET.EXE · WREN · PUT AWAY' });
  await expect(seen.getByLabel('Might', { exact: true })).toHaveValue('14', { timeout: 15_000 });
  await expect(seen.getByLabel('Might', { exact: true })).toHaveAttribute('readonly', '');
  await seen.locator('.win95-title-bar').getByRole('button').last().click();
  await does('Wren', 'EXPORT').click();
  const [saved] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'SAVE WREN.JSON' }).click()]);
  const file = JSON.parse(await readFile(await saved.path(), 'utf8'));
  expect(file).toMatchObject({ citynet_character: 1, name: 'Wren' });
  await page.locator('.win95-window').filter({ hasText: 'EXPORT.EXE' }).locator('.win95-title-bar').getByRole('button').last().click();

  // Played again: the token is Wren, as hurt as they were.
  await does('Wren', 'PLAY').click();
  await expect(mine.getByRole('status')).toHaveText('Wren IS BEING PLAYED', { timeout: 15_000 });
  await expect(does('Wren', 'OPEN SHEET')).toBeVisible();
  await expect.poll(token, { timeout: 15_000 }).toEqual(['Wren', 7, 20]);

  // The file as a third, named apart, rested; Wren put away for them.
  await mine.getByRole('button', { name: 'IMPORT', exact: true }).click();
  await page.getByLabel('Upload a JSON file').setInputFiles({ name: 'fern.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ ...file, name: 'Fern', sheet: { ...file.sheet, name: 'Fern' } })) });
  await page.getByRole('button', { name: 'BRING THEM IN AS A NEW CHARACTER' }).click();
  await expect(card('Fern')).toContainText('20/20 HP', { timeout: 15_000 });
  await expect(card('Fern')).toContainText('PLAYING NOW');
  await count(3);
  await page.locator('.win95-window').filter({ hasText: 'IMPORT.EXE' }).locator('.win95-title-bar').getByRole('button').last().click();

  // Another begun and left with no name, then deleted: only asked. Moss needs his name, typed as it is on his sheet.
  await plus.click();
  await expect(card('NO NAME YET')).toContainText('BEING MADE', { timeout: 15_000 });
  await closeSheet();
  await does('Fern', 'PLAY').click();
  await expect(card('Fern')).toContainText('PLAYING NOW', { timeout: 15_000 });
  await does('NO NAME YET', 'DELETE').click();
  await mine.getByRole('button', { name: 'YES, DELETE' }).click();
  await count(3);
  await does('Moss', 'DELETE').click();
  const sure = mine.getByRole('alertdialog', { name: 'Delete Moss' });
  await sure.getByRole('textbox').fill('moss');
  await expect(sure.getByRole('button', { name: 'DELETE', exact: true })).toBeDisabled();
  await sure.getByRole('textbox').fill('Moss');
  await sure.getByRole('button', { name: 'DELETE', exact: true }).click();
  await count(2);
  await expect(card('Moss')).toHaveCount(0);

  // ONLY THE GM, set as they look: held, and said why.
  await asGm(request, gm, 'post', '/api/settings', { key: 'character_switching', value: 'gm' });
  try {
    await expect(mine.getByText('At this table your GM makes and switches characters')).toBeVisible({ timeout: 15_000 });
    await expect(does('Wren', 'PLAY')).toBeDisabled();
    await expect(plus).toBeDisabled();
    await expect(does('Wren', 'DELETE')).toBeDisabled();
    await expect(does('Wren', 'VIEW')).toBeEnabled();
  } finally {
    await asGm(request, gm, 'post', '/api/settings', { key: 'character_switching', value: 'any' });
  }
  await expect(does('Wren', 'PLAY')).toBeEnabled({ timeout: 15_000 });
});
