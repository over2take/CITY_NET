import { test, expect, type Page } from '@playwright/test';
import { signInAsGm, gmToken, asGm, approvedPlayer, runningSystem, openGameSystem } from './helpers';

// PLAYER CHARACTERS in NPC_LIBRARY.EXE (Phase 9; approved mockup docs/mockups/dead-characters.html): the GM finds a player's
// characters under their name, looks at a dead one put away, brings them back, has them played again, makes an NPC of one by
// dragging it onto a folder, and removes one for good.

/** A player's first character, as their own sheet begins it: asked as the GM over a socket of its own, sparing the test a second sign-in. */
const firstCharacter = (page: Page, token: string, username: string) => page.evaluate(async ({ token: t, username: u }) => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- the server's own client script, on window
  const socket = (window as any).io({ transports: ['websocket'], forceNew: true });
  await new Promise((ok) => socket.on('connect', ok));
  socket.emit('identify', { userName: 'gm', isAdmin: true, token: t });
  const answer = await new Promise<{ ok: boolean; error?: string }>((ok) => socket.emit('newCharacter', { username: u }, ok));
  socket.close();
  return answer;
}, { token, username });

test('the GM\'s PLAYER CHARACTERS: one put away opened, brought back, played, made an NPC and removed', async ({ page, request }, info) => {
  test.setTimeout(150_000);
  const again = info.retry ? `_${info.retry + 1}` : '';
  const gm = await gmToken(request);
  await runningSystem(request, gm, {
    format: 1, name: `Shelfhold${again}`, core: { health: { model: 'pool' } },
    stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'might', label: 'Might' }] }],
    dying: { word: 'Bleeding', way: 'count', save: { dice: '1d20', way: 'at_least', target: '10' }, to_live: 3, to_die: 3, hurt: 'dead' },
  });
  const player = { username: `e2e_shelfkes${again}`, password: 'e2e-player-password' };
  const who = player.username.toUpperCase();
  const crypt = `Shelf Crypt${again}`;
  await approvedPlayer(request, gm, player);
  await asGm(request, gm, 'post', '/api/sheets/npc-folders', { name: crypt });
  const token = async () => (await asGm(request, gm, 'get', '/api/locations')).find((l: { owner?: string; shape?: string }) => l.shape === 'rhombus' && l.owner === player.username);
  const named = (name: string) => asGm(request, gm, 'put', `/api/sheets/user/${player.username}`, { fields: { name, might: 14 } });

  // Wren, on the map, killed.
  await page.goto('/');
  await page.addScriptTag({ url: '/socket.io/socket.io.js' });
  expect(await firstCharacter(page, gm, player.username)).toMatchObject({ ok: true });
  await named('Wren');
  const { data: [{ id }] } = await asGm(request, gm, 'post', '/api/locations', {
    name: 'Wren', description: '', shape: 'rhombus', owner: player.username, x: 0, y: 0, z: 0, width: 1, height: 1, depth: 1, battle_map_id: -1, floor_index: -1,
  });
  await asGm(request, gm, 'put', `/api/locations/${id}/health`, { hp_current: 20, hp_max: 20 });
  for (const state of ['dying', 'dead']) {
    await asGm(request, gm, 'put', `/api/locations/${id}/health`, { action: 'damage', amount: 25 });
    await expect.poll(async () => JSON.parse((await token()).dying ?? '{}').state, { timeout: 15_000 }).toBe(state);
  }

  await signInAsGm(page);
  await openGameSystem(page);
  await page.getByRole('button', { name: 'NPC_LIBRARY', exact: true }).click();
  const lib = page.locator('.win95-window').filter({ hasText: 'NPC_LIBRARY.EXE' });
  const tab = (name: string) => lib.getByRole('tab', { name: new RegExp(`^${name}, `, 'i') });
  const said = lib.getByRole('status', { name: 'Library' });
  const button = (name: string) => lib.getByRole('button', { name, exact: true });
  const group = lib.getByRole('group', { name: who, exact: true });
  const row = (name: string) => group.getByRole('option', { name });
  await expect(tab('ALL')).toHaveAttribute('aria-selected', 'true');
  const height = (await lib.boundingBox())!.height;
  await tab('PLAYER CHARACTERS').click();
  // Moss begun in their place by the + beside their player.
  await expect(group.getByRole('option')).toHaveCount(1);
  await button(`New character for ${who}`).click();
  await expect(said).toHaveText(`A NEW CHARACTER FOR ${who}. THE LAST ONE IS PUT AWAY`);
  await expect(row('NO NAME YET')).toContainText('PLAYING');
  await named('Moss');
  await expect(row('MOSS')).toContainText('PLAYING');
  await expect(row('WREN')).toContainText('PUT AWAY · DEAD');
  await expect(row('WREN')).toContainText('0/20');
  expect((await lib.boundingBox())!.height).toBe(height);

  // Wren as they were left, to look at only, and saved from there.
  await row('WREN').dblclick();
  const sheet = page.locator('.win95-window').filter({ hasText: 'SHEET.EXE · WREN · PUT AWAY' });
  await expect(sheet.getByLabel('Might', { exact: true })).toHaveValue('14', { timeout: 15_000 });
  await expect(sheet.getByLabel('Might', { exact: true })).toHaveAttribute('readonly', '');
  await sheet.getByRole('button', { name: 'EXPORT', exact: true }).click();
  const saving = page.locator('.win95-window').filter({ hasText: 'EXPORT.EXE · WREN' });
  await expect(saving.getByRole('row', { name: 'HP 0 20' })).toBeVisible({ timeout: 15_000 });
  await saving.locator('.win95-title-bar').getByRole('button').last().click();
  await sheet.locator('.win95-title-bar').getByRole('button').last().click();
  await expect(sheet).toHaveCount(0);

  // Back, then played: the token is Wren again, at 1.
  await row('WREN').click();
  await button('BRING BACK').click();
  await expect(said).toHaveText('WREN IS BACK, PUT AWAY UNTIL PLAYED');
  await expect(row('WREN')).toContainText('1/20');
  expect((await lib.boundingBox())!.height).toBe(height);
  await button('PLAY').click();
  await expect(said).toHaveText(`WREN IS NOW PLAYED BY ${who}`);
  await expect.poll(async () => { const t = await token(); return [t.name, t.hp_current, t.hp_max, t.dying]; }, { timeout: 15_000 }).toEqual(['Wren', 1, 20, null]);

  // An NPC of Wren by dragging them onto a folder; the player keeps theirs.
  await row('WREN').dragTo(tab(crypt));
  await expect(said).toHaveText(`WREN IS NOW AN NPC TOO, IN ${crypt.toUpperCase()}`);
  await expect(group.getByRole('option')).toHaveCount(2);
  await expect(tab(crypt)).toContainText('1');

  // Moss removed for good, once said yes to.
  await row('MOSS').click();
  await button('REMOVE').click();
  await expect(lib.getByRole('alertdialog', { name: 'Remove' })).toContainText('REMOVE MOSS FOR GOOD?');
  await button('YES, REMOVE').click();
  await expect(said).toHaveText('MOSS REMOVED');
  await expect(group.getByRole('option')).toHaveCount(1);
  await tab(crypt).click();
  await expect(lib.getByRole('option', { name: 'WREN' })).toContainText('20');
});
