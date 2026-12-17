import { test, expect } from '@playwright/test';
import { signInAsGm, signInAsPlayer, gmToken, asGm, runningSystem, approvedPlayer, sheetTab, equipAndAct } from './helpers';

// The sheet's ACTIONS tab (approved mockup docs/mockups/actions-tab.html, 2026-12-16): a player's carried weapons and potion, SECOND WIND,
// the game's MOVES and CHECKS in one place, each with the kind of action it TAKES; FIRE, RELOAD, HIT, USE and a check from there, landing on
// the sheet and in the log; only what is equipped, GEAR asking to EQUIP anything else before it is used; a band closed stays closed. The CHARACTER_SHEET tab has the same, and
// so does an NPC the GM gave a player, its own.
const SYSTEM = (name: string) => ({
  format: 1, name, core: { health: { model: 'pool' } },
  stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'might', label: 'Might' }, { id: 'grace', label: 'Grace' }] }],
  rolls: [{ id: 'check', label: 'Check', dice: [{ count: '1', sides: 20 }], add: '@this', by: ['might'] }],
  action_kinds: { list: [{ id: 'action', label: 'ACTION', color: '#ffcc00' }, { id: 'bonus', label: 'BONUS ACTION', color: '#33bbff' }, { id: 'reaction', label: 'REACTION' }] },
  moves: { list: [{ id: 'dodge', label: 'DODGE', text: 'Anyone attacking you rolls twice and keeps the worse.', takes: 'action' }, { id: 'shout', label: 'SHOUT', text: 'A few words.' }] },
  choices: [{ id: 'classes', one: 'Class', many: 'Classes', levelled: true, options: [{ id: 'fighter', label: 'Fighter', features: [
    { id: 'wind', label: 'Second Wind', text: 'Catch your breath.', uses: { count: '2', refill: 'short_rest' }, takes: 'bonus' }, { id: 'parry', label: 'Parry', text: 'Turn a blow aside.', takes: 'reaction' }, { id: 'calm', label: 'Calm' }] }] }],
  items: {
    types: [
      { id: 'weapons', label: 'WEAPONS', one: 'Weapon', on_sheet: 'equipped', takes: 'action', columns: [{ id: 'hit', label: 'HIT', kind: 'dice' }, { id: 'damage', label: 'DAMAGE', kind: 'damage' },
        { id: 'ammo', label: 'AMMO', kind: 'count', button: 'FIRE', reload: ['rounds'], reload_takes: 'bonus' }, { id: 'range', label: 'RANGE', kind: 'text' }] },
      { id: 'potions', label: 'POTIONS', one: 'Potion', on_sheet: 'usable', columns: [{ id: 'healing', label: 'HEALING', kind: 'heal' }] },
      { id: 'gear', label: 'GEAR', one: 'Gear', columns: [{ id: 'weight', label: 'WEIGHT', kind: 'number' }] },
    ],
    list: [
      { id: 'cutlass', label: 'Cutlass', type: 'weapons', values: { hit: '1d20 + @grace', damage: '1d8 + @might' } }, { id: 'pistol', label: 'Pistol', type: 'weapons', values: { hit: '1d20 + 6', damage: '2d6', ammo: 6, range: '30 m' } },
      { id: 'old', label: 'Old Sword', type: 'weapons', values: { damage: '1d6' } }, { id: 'draught', label: 'Healing Draught', type: 'potions', values: { healing: '2d4 + 2' }, takes: 'bonus' },
      { id: 'rounds', label: 'Rounds', type: 'gear' }, { id: 'rope', label: 'Rope', type: 'gear', values: { weight: 5 } },
    ],
  },
});
const line = (name: string, type: string, more: object = {}) => ({ name, qty: 1, enc: '', bundled: false, carry: 'readied', location: '', type, ...more });

test('a player acts from ACTIONS: weapons, a potion, uses, moves and checks, on both their sheets (2026-12-16)', async ({ browser, request }, info) => {
  test.setTimeout(180_000);
  const again = info.retry ? `_${info.retry + 1}` : '';
  const gm = await gmToken(request);
  await runningSystem(request, gm, SYSTEM(`Actswell${again}`));
  const player = { username: `e2e_actor${again}`, password: 'e2e-player-password' };
  await approvedPlayer(request, gm, player);
  const context = await browser.newContext({ baseURL: info.project.use.baseURL, viewport: { width: 1280, height: 900 } });
  const mine = await context.newPage();
  await signInAsPlayer(mine, player);
  await mine.getByRole('button', { name: 'CHARACTER_CONTROLS', exact: true }).click();
  await mine.getByRole('button', { name: 'CHARACTER_SHEET', exact: true }).click();
  await expect.poll(async () => (await request.get(`/api/sheets/user/${player.username}`, { headers: { Authorization: `Bearer ${gm}` } })).ok(), { timeout: 15_000 }).toBe(true);
  await asGm(request, gm, 'put', `/api/sheets/user/${player.username}`, { fields: { might: 2, grace: 3, _choices: { classes: [{ option: 'fighter', level: 1 }] }, inventory: JSON.stringify([
    line('Old Sword', 'weapons', { carry: 'stash' }), line('Pistol', 'weapons', { carry: 'stowed', counts: { ammo: 4 } }), line('Cutlass', 'weapons'), line('Healing Draught', 'potions', { qty: 3 }), line('Rounds', 'gear', { qty: 9 }), line('Rope', 'gear')]) } });
  const sheet = async () => (await asGm(request, gm, 'get', `/api/sheets/user/${player.username}`)).data;

  await sheetTab(mine, 'ACTIONS');
  const band = (name: string) => mine.getByRole('region', { name: `${name} band` });
  // Only what is equipped: the stowed Pistol, the stashed sword and the Rope, with nothing to press, left out.
  await expect(band('ATTACKS').getByTestId(/^action-line-/)).toHaveCount(1, { timeout: 15_000 });
  // GEAR is a plain list (2026-12-17): nothing to roll or fire, and EQUIP on the stowed Pistol, which puts it in hand and on ACTIONS.
  await sheetTab(mine, 'GEAR');
  await expect(mine.getByRole('button', { name: 'EQUIP Pistol' })).toBeVisible();
  await expect(mine.getByRole('button', { name: /^(Roll|FIRE|Reload|USE) / })).toHaveCount(0);
  await expect(mine.getByRole('button', { name: 'EQUIP Cutlass' })).toHaveCount(0);
  await equipAndAct(mine, 'Pistol');
  await expect.poll(async () => JSON.parse((await sheet()).inventory)[1].carry, { timeout: 15_000 }).toBe('readied');
  await expect(band('ATTACKS').getByTestId(/^action-line-/)).toHaveCount(2, { timeout: 15_000 });
  const cutlass = mine.getByTestId('action-line-2');
  await expect(cutlass.getByRole('button', { name: 'Roll Cutlass HIT' })).toHaveText('+3', { timeout: 15_000 });
  await expect(cutlass.getByRole('note', { name: 'Cutlass takes ACTION' })).toBeVisible();
  await expect(band('ITEMS')).toContainText('Healing Draught');
  await expect(mine.getByTestId('actions-tab')).not.toContainText(/Old Sword|Rope/);

  // Shown by kind of action (2026-12-17): a BONUS ACTION is the Pistol's RELOAD, the potion and SECOND WIND; ALL, everything again.
  const show = mine.getByRole('group', { name: 'Show by kind of action' });
  await show.getByRole('button', { name: 'Show only BONUS ACTION' }).click();
  await expect(mine.getByTestId(/^action-line-/)).toHaveCount(2);
  await expect(mine.getByRole('button', { name: 'Roll Cutlass HIT' })).toHaveCount(0);
  await expect(band('USES').getByRole('group', { name: 'Second Wind', exact: true })).toBeVisible();
  await expect(band('USES')).not.toContainText('PARRY');
  await expect(band('CHECKS')).toHaveCount(0);
  // Kept at the top as the tab scrolls under it.
  const gap = await show.evaluate((el) => {
    let box = el.parentElement;
    while (box && !(box.scrollHeight > box.clientHeight && /(auto|scroll)/.test(getComputedStyle(box).overflowY))) box = box.parentElement;
    if (!box) return null;
    box.scrollTop = box.scrollHeight;
    const at = { scrolled: box.scrollTop, gap: Math.abs(el.getBoundingClientRect().top - box.getBoundingClientRect().top) };
    box.scrollTop = 0;
    return at;
  });
  expect(gap!.scrolled).toBeGreaterThan(20);
  expect(gap!.gap).toBeLessThanOrEqual(2);
  // A band closes while one kind is shown, and opens again.
  await band('ATTACKS').getByRole('button', { name: /ATTACKS/ }).click();
  await expect(mine.getByTestId('action-line-1')).toHaveCount(0);
  await band('ATTACKS').getByRole('button', { name: /ATTACKS/ }).click();
  await expect(mine.getByTestId('action-line-1')).toHaveCount(1);
  await show.getByRole('button', { name: 'Show only REACTION' }).click();
  await expect(mine.getByTestId(/^action-line-/)).toHaveCount(0);
  await expect(band('USES')).toContainText('PARRY');
  await show.getByRole('button', { name: 'Show all' }).click();
  await expect(mine.getByTestId(/^action-line-/)).toHaveCount(3);
  await expect(band('CHECKS')).toBeVisible();

  // FIRE and RELOAD, and the potion's healing.
  const pistol = mine.getByTestId('action-line-1');
  await pistol.getByRole('button', { name: 'FIRE Pistol AMMO' }).click();
  await expect(pistol.getByRole('note', { name: 'Pistol AMMO: 3 / 6' })).toBeVisible({ timeout: 15_000 });
  await expect(pistol.getByRole('note', { name: 'Reloading Pistol takes BONUS ACTION' })).toBeVisible();
  await pistol.getByRole('button', { name: 'Reload Pistol AMMO' }).click();
  await expect(pistol.getByRole('note', { name: 'Pistol AMMO: 6 / 6' })).toBeVisible({ timeout: 15_000 });
  await band('ITEMS').getByRole('button', { name: 'One fewer Healing Draught' }).click();
  await expect.poll(async () => JSON.parse((await sheet()).inventory).map((l: { qty: number }) => l.qty), { timeout: 15_000 }).toEqual([1, 1, 1, 2, 6, 1]);

  // A feature's use, one with none to count, and the moves.
  await band('USES').getByRole('button', { name: 'Use Second Wind', exact: true }).click();
  await expect(band('USES').getByRole('group', { name: 'Second Wind uses' })).toContainText('1 OF 2', { timeout: 15_000 });
  await expect(band('USES').getByRole('note', { name: 'Parry takes REACTION' })).toBeVisible();
  await expect(band('USES')).not.toContainText('CALM');
  await expect(band('MOVES').getByRole('group', { name: 'DODGE' })).toContainText('Anyone attacking you rolls twice');

  // A check and a HIT, in the log.
  await band('CHECKS').getByRole('button', { name: 'Roll Might' }).click();
  await expect(mine.getByText('DICE_TRAY.EXE', { exact: true })).toBeVisible({ timeout: 15_000 });
  await mine.getByTitle('TOGGLE_HISTORY').click();
  const log = mine.getByTestId('dice-history');
  await expect(log).toContainText(/Might/i, { timeout: 15_000 });

  // The CHARACTER_SHEET tab: the same tab, its HIT in the same log; a band closed there is closed when it opens again.
  const [tab] = await Promise.all([context.waitForEvent('page'), mine.getByRole('button', { name: 'Open in new tab' }).click()]);
  await sheetTab(tab, 'ACTIONS');
  await expect(tab.getByTestId('action-line-2').getByRole('button', { name: 'Roll Cutlass HIT' })).toHaveText('+3', { timeout: 15_000 });
  await expect(tab.getByRole('group', { name: 'Second Wind uses' })).toContainText('1 OF 2');
  await tab.getByTestId('action-line-2').getByRole('button', { name: 'Roll Cutlass HIT' }).click();
  await expect(log).toContainText(/Cutlass HIT/i, { timeout: 15_000 });
  await tab.getByRole('region', { name: 'MOVES band' }).getByRole('button', { name: /MOVES/ }).click();
  await tab.reload();
  await sheetTab(tab, 'ACTIONS');
  await expect(tab.getByRole('region', { name: 'MOVES band' }).getByRole('button', { name: /MOVES/ })).toHaveAttribute('aria-expanded', 'false');
  await expect(tab.getByRole('group', { name: 'DODGE' })).toHaveCount(0);
  await context.close();
});

test('an NPC the GM gave a player is played from its own ACTIONS (2026-12-16)', async ({ browser, request }, info) => {
  test.setTimeout(150_000);
  const again = info.retry ? `_${info.retry + 1}` : '';
  const gm = await gmToken(request);
  await runningSystem(request, gm, SYSTEM(`Actsother${again}`));
  const player = { username: `e2e_actnpc${again}`, password: 'e2e-player-password' };
  await approvedPlayer(request, gm, player);
  const guard = `Acting Guard${again}`;
  const token = (await asGm(request, gm, 'post', '/api/locations', { name: guard, description: 'An NPC', shape: 'friendly_rhombus', x: 0, y: 0, z: 0, width: 1, height: 1, depth: 1, hp_current: 9, hp_max: 9, hp_temp: 0 })).data[0].id as number;
  const npc = await asGm(request, gm, 'post', '/api/sheets/npcs', { npc_label: guard, data: { name: guard, might: 1, grace: 4, inventory: JSON.stringify([line('Pistol', 'weapons')]), _choices: { classes: [{ option: 'fighter', level: 1 }] } } });
  await asGm(request, gm, 'post', `/api/sheets/npcs/${npc.id}/link`, { location_id: token });
  const open = async (who: 'gm' | 'player') => {
    // ID.EXE, opened with the token, leaves the dashboard's EDIT clear at this width (2026-12-17).
    const context = await browser.newContext({ baseURL: info.project.use.baseURL, viewport: { width: 1280, height: 900 } });
    const p = await context.newPage();
    if (who === 'gm') await signInAsGm(p); else await signInAsPlayer(p, player);
    await p.getByRole('button', { name: 'QUICK_ACCESS', exact: true }).click();
    const list = p.locator('.quick-access-panel');
    if (!(await list.getByText(guard, { exact: true }).isVisible())) await list.getByText(/DEFINED_STRUCTURES/).click();
    await list.getByText(guard, { exact: true }).click();
    return { context, p };
  };
  const { context: gms, p: page } = await open('gm');
  await page.locator('.selection-panel').getByRole('button', { name: 'EDIT', exact: true }).click();
  await page.getByLabel('Grant control').selectOption({ label: 'ALL PLAYERS' });
  await expect.poll(async () => JSON.parse((await asGm(request, gm, 'get', '/api/locations') as { id: number; controllers?: string }[]).find((l) => l.id === token)?.controllers || '{}').all, { timeout: 15_000 }).toBe(true);
  await gms.close();

  const { context, p: mine } = await open('player');
  await mine.getByRole('button', { name: 'OPEN_SHEET', exact: true }).click();
  await sheetTab(mine, 'ACTIONS');
  const pistol = mine.getByTestId('action-line-0');
  await expect(pistol.getByRole('button', { name: 'Roll Pistol HIT' })).toHaveText('+6', { timeout: 15_000 });
  await pistol.getByRole('button', { name: 'FIRE Pistol AMMO' }).click();
  await expect(pistol.getByRole('note', { name: 'Pistol AMMO: 5 / 6' })).toBeVisible({ timeout: 15_000 });
  await mine.getByRole('button', { name: 'Use Second Wind', exact: true }).click();
  await expect(mine.getByRole('group', { name: 'Second Wind uses' })).toContainText('1 OF 2', { timeout: 15_000 });
  // On the Guard's sheet, not the player's.
  const kept = (await asGm(request, gm, 'get', `/api/sheets/npcs/${npc.id}`)).data;
  expect(JSON.parse(kept.inventory)[0].counts).toEqual({ ammo: 5 });
  expect(kept._worked.uses.wind).toEqual({ max: 2, spent: 1 });
  await context.close();
});
