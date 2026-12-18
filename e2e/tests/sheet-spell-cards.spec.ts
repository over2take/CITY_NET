import { test, expect } from '@playwright/test';
import { signInAsPlayer, gmToken, asGm, runningSystem, approvedPlayer, sheetTab } from './helpers';

// A spell changed by its ✎ (2026-12-17, the user: "marked as unique, so it's not replaced or changed with the original spell"): a Mage opens
// Ember Fan's card in SPELLBOOK.EXE and makes it 2nd level; it says UNIQUE there and on ACTIONS, with who and what it was, and CAST takes a
// 2nd-level slot. The GM publishes a new Ember Fan: theirs keeps its LEVEL, and takes the rest. + SPELL writes one of their own in, PREPAREd, cast from a slot and UNPREPAREd as any other.
test('a spell changed in the book is UNIQUE, cast as theirs, and kept through a new version; + SPELL writes one in (2026-12-17)', async ({ browser, request }, info) => {
  test.setTimeout(150_000);
  const again = info.retry ? `_${info.retry + 1}` : '';
  const gm = await gmToken(request);
  const game = (level: number, damage: string) => ({
    format: 1, name: `Cardgrove${again}`, core: { health: { model: 'pool' } },
    stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'wits', label: 'Wits' }] }],
    choices: [{ id: 'classes', one: 'Class', many: 'Classes', levelled: true, options: [{ id: 'mage', label: 'Mage', features: [
      { id: 'arcana', label: 'Arcana', pool: { name: 'SPELL SLOTS', shape: 'level', levels: { 1: '2', 2: '1' }, prepares: true, dc: '10 + @wits' } }] }] }],
    action_kinds: { list: [{ id: 'action', label: 'ACTION' }, { id: 'bonus', label: 'BONUS ACTION' }] },
    items: {
      slots: [{ id: 'prepared', label: 'PREPARED', count: 2 }],
      types: [{ id: 'spells', label: 'SPELLS', one: 'Spell', cast: 'pools', prepared: 'prepared', columns: [{ id: 'level', label: 'LEVEL', kind: 'number' }, { id: 'classes', label: 'CLASSES', kind: 'classes' }, { id: 'damage', label: 'DAMAGE', kind: 'damage' }, { id: 'save', label: 'SAVE', kind: 'text' }] }],
      list: [{ id: 'fan', label: 'Ember Fan', type: 'spells', values: { level, classes: ['mage'], damage } }],
    },
  });
  const id = await runningSystem(request, gm, game(1, '3d6'));
  const player = { username: `e2e_cardmage${again}`, password: 'e2e-player-password' };
  await approvedPlayer(request, gm, player);
  const context = await browser.newContext({ baseURL: info.project.use.baseURL, viewport: { width: 1280, height: 900 } });
  const mine = await context.newPage();
  await signInAsPlayer(mine, player);
  await mine.getByRole('button', { name: 'CHARACTER_CONTROLS', exact: true }).click();
  await mine.getByRole('button', { name: 'CHARACTER_SHEET', exact: true }).click();
  await expect.poll(async () => (await request.get(`/api/sheets/user/${player.username}`, { headers: { Authorization: `Bearer ${gm}` } })).ok(), { timeout: 15_000 }).toBe(true);
  await asGm(request, gm, 'put', `/api/sheets/user/${player.username}`, { fields: { name: 'Wren', wits: 3, _choices: { classes: [{ option: 'mage', level: 1 }] }, _worn: { fan: { attuned: true } },
    inventory: JSON.stringify([{ name: 'Ember Fan', qty: 1, enc: '', bundled: false, carry: 'stowed', location: '', type: 'spells' }]) } });
  const gear = async () => JSON.parse((await asGm(request, gm, 'get', `/api/sheets/user/${player.username}`)).data.inventory) as { name: string; values?: object; changed?: object }[];

  await sheetTab(mine, 'ACTIONS');
  const band = mine.getByRole('region', { name: 'SPELLS band' });
  await band.getByRole('button', { name: 'SPELLBOOK ▸' }).click({ timeout: 15_000 });
  const book = mine.locator('.win95-window').filter({ hasText: 'SPELLBOOK.EXE · WREN' });
  await book.getByRole('button', { name: 'Edit Ember Fan' }).click();
  await book.getByLabel('Item 1 LEVEL', { exact: true }).fill('2');
  await expect.poll(gear, { timeout: 15_000 }).toEqual([expect.objectContaining({ values: { level: 2 }, changed: { level: { by: player.username, at: expect.any(String) } } })]);
  await book.getByRole('button', { name: 'DONE', exact: true }).click();
  await expect(book.getByRole('tab', { name: '2ND' })).toHaveAttribute('aria-selected', 'true');
  await expect(book.getByRole('note', { name: 'Ember Fan is unique' })).toHaveAttribute('title', new RegExp(`LEVEL 2, the item's: 1 · changed by ${player.username}`));

  // One of their own, beside it.
  await book.getByRole('button', { name: 'Write a Spell in' }).click();
  await book.getByLabel('Item 2 name', { exact: true }).fill('Moth Light');
  await expect(book.getByText('WRITTEN BY HAND')).toBeVisible();
  await book.getByLabel('Item 2 SAVE', { exact: true }).fill('WITS · HALF');
  // What it takes of a turn, theirs to say.
  await book.getByLabel('Item 2 takes', { exact: true }).selectOption({ label: 'BONUS ACTION' });
  await expect.poll(async () => ((await gear())[1] as { takes?: unknown })?.takes, { timeout: 15_000 }).toBe('bonus');
  await expect.poll(async () => (await gear()).map((l) => [l.name, l.values]), { timeout: 15_000 }).toEqual([['Ember Fan', { level: 2 }], ['Moth Light', { save: 'WITS · HALF' }]]);
  await book.getByRole('button', { name: 'DONE', exact: true }).click();
  // Prepared like any other, and counted.
  await book.getByRole('button', { name: 'PREPARE Moth Light' }).click({ timeout: 15_000 });
  await expect(book.getByRole('status', { name: 'Prepared' })).toHaveText('SPELLS · PREPARED 2 OF 2', { timeout: 15_000 });
  await book.locator('.win95-close-btn', { hasText: '×' }).first().click();

  // The game's own Ember Fan changes: theirs keeps the LEVEL they gave it, the DAMAGE follows.
  await asGm(request, gm, 'put', `/api/systems/${id}/draft`, { definition: game(1, '8d6') });
  await asGm(request, gm, 'post', `/api/systems/${id}/publish`);
  const fan = mine.getByTestId('action-line-0');
  await expect(fan.getByRole('button', { name: 'Roll Ember Fan DAMAGE' })).toHaveText('8d6', { timeout: 15_000 });
  await expect(fan.getByRole('note', { name: 'Ember Fan is unique' })).toBeVisible();

  // CAST: only a 2nd-level slot pays.
  await fan.getByRole('button', { name: 'CAST Ember Fan' }).click();
  const pay = fan.getByRole('group', { name: 'Pay for Ember Fan' });
  await expect(pay.getByRole('button', { name: /1ST/ })).toHaveCount(0);
  await pay.getByRole('button', { name: 'SPELL SLOTS · 2ND (1 LEFT)' }).click();
  await expect(band.getByRole('group', { name: 'SPELL SLOTS 2ND: 0 of 1 left' })).toBeVisible({ timeout: 15_000 });
  await expect(band.getByRole('group', { name: 'SPELL SLOTS 1ST: 2 of 2 left' })).toBeVisible();
  // Theirs is cast from a slot too; UNPREPAREd, it leaves ACTIONS for the book.
  const moth = mine.getByTestId('action-line-1');
  await expect(moth.getByRole('note', { name: 'Moth Light takes BONUS ACTION' })).toBeVisible();
  // Its SAVE against their class's DC, 10 and their Wits; one typed in is the one.
  await expect(moth.getByRole('button', { name: 'Say the save of Moth Light: SAVE WITS · DC 13' })).toBeVisible({ timeout: 15_000 });
  await moth.getByRole('button', { name: 'Edit Moth Light' }).click();
  await moth.getByLabel('Item 2 SAVE', { exact: true }).fill('WITS · DC 19');
  await moth.getByRole('button', { name: 'DONE', exact: true }).click();
  await expect(moth.getByRole('button', { name: 'Say the save of Moth Light: SAVE WITS · DC 19' })).toBeVisible({ timeout: 15_000 });
  await moth.getByRole('button', { name: 'CAST Moth Light' }).click();
  await moth.getByRole('button', { name: 'SPELL SLOTS · 1ST (2 LEFT)' }).click();
  await expect(band.getByRole('group', { name: 'SPELL SLOTS 1ST: 1 of 2 left' })).toBeVisible({ timeout: 15_000 });
  await band.getByRole('button', { name: 'SPELLBOOK ▸' }).click();
  await book.getByRole('tab', { name: '1ST' }).click();
  await book.getByRole('button', { name: 'PREPARED · UNPREPARE Moth Light' }).click();
  await expect(moth).toHaveCount(0, { timeout: 15_000 });
  await expect(band.getByRole('note', { name: 'In the book' })).toHaveText('1 MORE IN THE BOOK');
  await context.close();
});
