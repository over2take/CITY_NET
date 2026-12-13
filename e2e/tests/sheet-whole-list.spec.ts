import { test, expect } from '@playwright/test';
import { signInAsPlayer, gmToken, asGm, runningSystem, approvedPlayer, sheetTab } from './helpers';

// A class that knows its whole spell list (9d4b3; approved mockup docs/mockups/learning-spells.html, answers 1A and 7A): a
// player picks Priest, then War Domain, and nothing more: the Priest's 1st-level spells are in the book to prepare, the
// domain's on GEAR, ALWAYS PREPARED and outside the count. One removed from the sheet comes back; at level 3 the next
// level's arrive by themselves.

const UP_TO = 'ceil(@priest_level / 2)';
const spell = (id: string, label: string, level: number, of: string) => ({ id, label, type: 'spells', values: { level, classes: [of] } });

test('THE WHOLE LIST and ALWAYS PREPARED: a Priest\'s book fills itself, its domain\'s spells ready, the next level\'s arriving (9d4b3)', async ({ browser, request }, info) => {
  test.setTimeout(120_000);
  const again = info.retry ? `_${info.retry + 1}` : '';
  const player = { username: `e2e_faithful${again}`, password: 'e2e-player-password' };
  const gm = await gmToken(request);
  await runningSystem(request, gm, {
    format: 1, name: `Faithfall${again}`, core: { health: { model: 'pool' } },
    stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'wis', label: 'Wisdom' }] }],
    choices: [
      { id: 'classes', one: 'Class', many: 'Classes', levelled: true, options: [{ id: 'priest', label: 'Priest', features: [
        { id: 'devotion', label: 'Devotion', learns: { all: true, least: 1, most: UP_TO }, pool: { name: 'PRAYERS', shape: 'level', levels: { 1: '2', 2: 'if(@priest_level >= 3, 1, 0)' }, prepares: true } },
        { id: 'calling', label: 'Calling', choice: 'domains' },
      ] }] },
      { id: 'domains', one: 'Domain', many: 'Domains', picked: 'features', spell_lists: true, options: [
        { id: 'war', label: 'War Domain', features: [{ id: 'war_prayers', label: 'War Prayers', learns: { all: true, always: true, least: 1, most: UP_TO } }] },
      ] },
    ],
    items: {
      slots: [{ id: 'prepared', label: 'PREPARED', count: 1 }],
      types: [{ id: 'spells', label: 'SPELLS', one: 'Spell', cast: 'pools', prepared: 'prepared', columns: [{ id: 'level', label: 'LEVEL', kind: 'number' }, { id: 'classes', label: 'CLASSES', kind: 'classes' }] }],
      list: [spell('bless', 'Bless', 1, 'priest'), spell('heal', 'Mend Flesh', 1, 'priest'), spell('silence', 'Silence', 2, 'priest'), spell('favor', 'Battle Favor', 1, 'war'), spell('hammer', 'Spirit Hammer', 2, 'war')],
    },
  });
  await approvedPlayer(request, gm, player);
  const stored = async () => (await asGm(request, gm, 'get', `/api/sheets/user/${player.username}`)).data;
  const book = async () => (JSON.parse((await stored()).inventory ?? '[]') as { name: string }[]).map((l) => l.name);

  const context = await browser.newContext({ baseURL: info.project.use.baseURL, viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  await signInAsPlayer(page, player);
  await page.getByRole('button', { name: 'CHARACTER_CONTROLS', exact: true }).click();
  await page.getByRole('button', { name: 'CHARACTER_SHEET', exact: true }).click();
  await sheetTab(page, 'CHARACTER');
  await page.getByRole('group', { name: 'Pick a Class' }).getByRole('button', { name: 'PRIEST' }).click();
  await page.getByRole('button', { name: 'WAR DOMAIN' }).click({ timeout: 15_000 });
  // CHOICES says it knows them; nothing to learn.
  const devotion = page.getByRole('group', { name: 'Devotion: learn spells' });
  await expect(devotion.getByRole('status')).toHaveText('KNOWS THE WHOLE LIST · 2 SPELLS IN THE BOOK', { timeout: 15_000 });
  await expect(devotion.getByRole('button')).toHaveCount(0);
  await expect(page.getByRole('group', { name: 'War Prayers: learn spells' }).getByRole('status')).toHaveText('KNOWS THE WHOLE LIST · 1 SPELL IN THE BOOK · ALWAYS PREPARED', { timeout: 15_000 });

  // GEAR: the domain's spell ready, the Priest's two for the book.
  await sheetTab(page, 'GEAR');
  const spells = page.getByRole('region', { name: 'SPELLS band' });
  const favor = spells.getByTestId('gear-item-favor');
  await expect(favor.getByText('ALWAYS PREPARED · WAR PRAYERS')).toBeVisible({ timeout: 15_000 });
  await expect(favor.getByRole('button', { name: 'CAST Battle Favor' })).toBeVisible();
  await expect(spells.getByRole('note', { name: 'In the book' })).toHaveText('2 MORE IN THE BOOK');

  // SPELLBOOK.EXE: the one slot free still, taken by Bless.
  // In the CASTING band's head, kept in view (9d6d3d).
  await page.getByRole('group', { name: 'Casting' }).getByRole('button', { name: 'SPELLBOOK ▸' }).click();
  const win = page.locator('.win95-window', { has: page.getByText(/^SPELLBOOK\.EXE/) });
  await expect(win.getByRole('status', { name: 'Prepared' })).toHaveText('SPELLS · PREPARED 0 OF 1');
  await expect(win.getByTestId('book-spell-favor').getByText('ALWAYS PREPARED · WAR PRAYERS')).toBeVisible();
  await win.getByRole('button', { name: 'PREPARE Bless' }).click();
  await expect(win.getByRole('status', { name: 'Prepared' })).toHaveText('SPELLS · PREPARED 1 OF 1', { timeout: 15_000 });
  await win.getByRole('button', { name: '×' }).click();

  // Bless removed from the sheet: the Priest still knows it, so it comes back, at the end.
  expect(await book()).toEqual(['Bless', 'Mend Flesh', 'Battle Favor']);
  await spells.getByRole('button', { name: /^Bless, item/ }).click();
  await spells.getByRole('button', { name: /^Remove item/ }).click();
  await expect.poll(book, { timeout: 15_000 }).toEqual(['Mend Flesh', 'Battle Favor', 'Bless']);
  await expect(spells.getByTestId('gear-item-bless')).toBeVisible({ timeout: 15_000 });

  // Level 3, set by the GM: the next level's arrive, the domain's ready.
  await asGm(request, gm, 'put', `/api/sheets/user/${player.username}`, { fields: { _choices: { ...(await stored())._choices, classes: [{ option: 'priest', level: 3 }] } } });
  await expect(spells.getByTestId('gear-item-hammer').getByText('ALWAYS PREPARED · WAR PRAYERS')).toBeVisible({ timeout: 15_000 });
  expect(await book()).toEqual(['Mend Flesh', 'Battle Favor', 'Bless', 'Silence', 'Spirit Hammer']);
  await context.close();
});
