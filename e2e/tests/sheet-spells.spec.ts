import { test, expect } from '@playwright/test';
import { signInAsPlayer, gmToken, asGm, runningSystem, approvedPlayer, sheetTab, spellLine } from './helpers';

// Spells at the table (9d3c; approved mockup docs/mockups/spells-at-the-table.html, 2026-12-09): the CASTING band over the
// gear, a spell PREPAREd in place of WEAR, the slot full past one, CAST paying from the pool it picks then its DAMAGE rolled,
// a cantrip cast for nothing, UNPREPARE. The pool is a carried Wand's, so no class needs taking. Set up through the API.

test('spells on ACTIONS, none on GEAR: the CASTING band, PREPARE, CAST paid from a pool then its DAMAGE, a free cantrip, UNPREPARE (9d3c)', async ({ browser, request }, info) => {
  test.setTimeout(120_000);
  const again = info.retry ? `_${info.retry + 1}` : '';
  const gm = await gmToken(request);
  await runningSystem(request, gm, {
    format: 1, name: `Spellgrove${again}`, core: { health: { model: 'pool' } },
    stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'wits', label: 'Wits' }] }],
    items: {
      slots: [{ id: 'prepared', label: 'PREPARED', count: 1 }],
      types: [
        { id: 'spells', label: 'SPELLS', one: 'Spell', cast: 'pools', prepared: 'prepared', columns: [
          { id: 'level', label: 'LEVEL', kind: 'number' }, { id: 'damage', label: 'DAMAGE', kind: 'damage' }] },
        { id: 'gear', label: 'GEAR', one: 'Gear', columns: [] },
      ],
      list: [
        { id: 'wand', label: 'Wand', type: 'gear', needs: 'carried', features: [{ id: 'focus', label: 'Focus', pool: { name: 'SPELL SLOTS', shape: 'level', levels: { 1: '2' } } }] },
        { id: 'spark', label: 'Spark', type: 'spells', values: { level: 0, damage: '1d4' } },
        { id: 'bolt', label: 'Arc Bolt', type: 'spells', values: { level: 1, damage: '2d6' } },
        { id: 'ward', label: 'Glass Ward', type: 'spells', values: { level: 1 } },
        // 2nd level, and the Wand's slots are 1st only (9d3d): marked, a player can't prepare it.
        { id: 'starfall', label: 'Starfall', type: 'spells', values: { level: 2 } },
      ],
    },
  });
  const player = { username: `e2e_spellcaster${again}`, password: 'e2e-player-password' };
  await approvedPlayer(request, gm, player);
  const line = (name: string, type: string) => ({ name, qty: 1, enc: '', bundled: false, carry: 'stowed', location: '', type });
  const sheetOf = async () => (await asGm(request, gm, 'get', `/api/sheets/user/${player.username}`)).data;

  const context = await browser.newContext({ baseURL: info.project.use.baseURL, viewport: { width: 1280, height: 800 } });
  const mine = await context.newPage();
  await signInAsPlayer(mine, player);
  await mine.getByRole('button', { name: 'CHARACTER_CONTROLS', exact: true }).click();
  await mine.getByRole('button', { name: 'CHARACTER_SHEET', exact: true }).click();
  await mine.getByLabel('Wits', { exact: true }).fill('12');
  // The sheet is made once opened; then the GM gives the Wand and the book, the sheet told it changed.
  await expect.poll(async () => (await request.get(`/api/sheets/user/${player.username}`, { headers: { Authorization: `Bearer ${gm}` } })).ok(), { timeout: 15_000 }).toBe(true);
  await asGm(request, gm, 'put', `/api/sheets/user/${player.username}`, { fields: { inventory: JSON.stringify([
    line('Wand', 'gear'), line('Spark', 'spells'), line('Arc Bolt', 'spells'), line('Glass Ward', 'spells'), line('Starfall', 'spells'), { ...line('Rope', 'gear'), type: undefined },
  ]) } });
  // GEAR has none of them (2026-12-17), nor CASTING; the Rope, naming no type, is its, though SPELLS is the game's first type.
  await sheetTab(mine, 'GEAR');
  await expect(mine.getByRole('region', { name: 'PACK band' }).getByRole('region', { name: 'GEAR gear' }).getByText('Rope', { exact: true })).toBeVisible({ timeout: 15_000 });
  await expect(mine.getByText(/Spark|Arc Bolt|Glass Ward|Starfall/)).toHaveCount(0);
  await expect(mine.getByRole('button', { name: /SPELL/ })).toHaveCount(0);
  await expect(mine.getByRole('group', { name: 'Casting' })).toHaveCount(0);

  // On ACTIONS, only what can be cast now (2026-12-09): Spark, under CANTRIPS, the rest counted for the book.
  await sheetTab(mine, 'ACTIONS');
  const spells = mine.getByRole('region', { name: 'SPELLS band' });
  await expect(spells.getByTestId(/^action-line-/)).toHaveCount(1, { timeout: 15_000 });
  await expect(spells.getByRole('group', { name: 'CANTRIPS' }).getByRole('button', { name: 'CAST Spark' })).toBeVisible();
  await expect(spells.getByRole('note', { name: 'In the book' })).toHaveText('3 MORE IN THE BOOK');

  // The Wand's pool over the spells.
  const pool = mine.getByRole('group', { name: 'Casting' }).getByRole('group', { name: 'SPELL SLOTS pool' });
  await expect(pool.getByRole('group', { name: 'SPELL SLOTS 1ST: 2 of 2 left' })).toBeVisible({ timeout: 15_000 });
  // Kept in view (9d6d3d): the tab scrolled to the band's end, the band still at its top, SPELLBOOK ▸ in its head.
  const band = mine.getByRole('group', { name: 'Casting' });
  await expect(band.getByRole('button', { name: 'SPELLBOOK ▸' })).toBeVisible();
  // A short screen, so one cantrip is enough to scroll.
  await mine.setViewportSize({ width: 1280, height: 480 });
  const kept = await band.evaluate((el) => {
    let box = el.parentElement;
    while (box && !(box.scrollHeight > box.clientHeight && /(auto|scroll)/.test(getComputedStyle(box).overflowY))) box = box.parentElement;
    if (!box) return { scrolls: false, gap: NaN };
    // As far as its own band goes under it.
    box.scrollTop += el.getBoundingClientRect().top - box.getBoundingClientRect().top + 20;
    return { scrolls: box.scrollTop > 0, gap: Math.abs(el.getBoundingClientRect().top - box.getBoundingClientRect().top) };
  });
  expect(kept.scrolls).toBe(true);
  expect(kept.gap).toBeLessThanOrEqual(2);
  await mine.setViewportSize({ width: 1280, height: 800 });
  await band.evaluate((el) => { let box = el.parentElement; while (box && !/(auto|scroll)/.test(getComputedStyle(box).overflowY)) box = box.parentElement; if (box) box.scrollTop = 0; });

  // PREPARE in the book: Arc Bolt then on ACTIONS, under its level with the slots left, with CAST; the one slot full.
  const bolt = spellLine(mine, 'Arc Bolt');
  const ward = spellLine(mine, 'Glass Ward');
  const bookWindow = mine.locator('.win95-window', { has: mine.getByText(/^SPELLBOOK\.EXE/) });
  await mine.getByRole('button', { name: 'SPELLBOOK ▸' }).click();
  await bookWindow.getByRole('tab', { name: '1ST' }).click();
  await bookWindow.getByRole('button', { name: 'PREPARE Arc Bolt' }).click();
  await expect(bookWindow.getByRole('button', { name: 'PREPARED · UNPREPARE Arc Bolt' })).toBeVisible({ timeout: 15_000 });
  await expect(bookWindow.getByRole('button', { name: 'PREPARE Glass Ward' })).toBeDisabled();
  await bookWindow.getByRole('button', { name: '×' }).click();
  await expect(spells.getByRole('group', { name: '1ST LEVEL' }).getByRole('button', { name: 'CAST Arc Bolt' })).toBeVisible({ timeout: 15_000 });
  await expect(spells.getByRole('note', { name: '1ST LEVEL left' })).toHaveText('2 OF 2 SPELL SLOTS');
  await expect(mine.getByRole('group', { name: 'PREPARED slots' })).toHaveText('PREPARED 1 OF 1');
  await expect(spells.getByRole('note', { name: 'In the book' })).toHaveText('2 MORE IN THE BOOK');

  // CAST: PAY WITH the slots, the cast in the log, then its DAMAGE rolled.
  await bolt.getByRole('button', { name: 'CAST Arc Bolt' }).click();
  await bolt.getByRole('group', { name: 'Pay for Arc Bolt' }).getByRole('button', { name: 'SPELL SLOTS · 1ST (2 LEFT)' }).click();
  await expect(pool.getByRole('group', { name: 'SPELL SLOTS 1ST: 1 of 2 left' })).toBeVisible({ timeout: 15_000 });
  await expect.poll(async () => (await sheetOf())._pools, { timeout: 15_000 }).toEqual({ focus: { 1: 1 } });
  const tray = mine.getByText('DICE_TRAY.EXE', { exact: true });
  await expect(tray).toBeVisible({ timeout: 15_000 });
  await mine.getByTitle('TOGGLE_HISTORY').click();
  const history = mine.getByTestId('dice-history').locator('> div');
  await expect(history.filter({ hasText: 'cast ARC BOLT · SPELL SLOTS at 1st level' })).toHaveCount(1, { timeout: 15_000 });
  await expect(history.filter({ hasText: /rolled Arc Bolt DAMAGE 2d6/ })).toHaveCount(1, { timeout: 15_000 });

  // A cantrip: always ready, cast for nothing, the pool as it was; the tray closed first, as it covers the sheet.
  await mine.keyboard.press('Escape');
  await expect(tray).toBeHidden();
  const spark = spellLine(mine, 'Spark');
  await spark.getByRole('button', { name: 'CAST Spark' }).click();
  await expect(tray).toBeVisible({ timeout: 15_000 });
  if (!(await mine.getByTestId('dice-history').isVisible())) await mine.getByTitle('TOGGLE_HISTORY').click();
  await expect(history.filter({ hasText: 'cast SPARK · a cantrip, nothing spent' })).toHaveCount(1, { timeout: 15_000 });
  await expect(history.filter({ hasText: /rolled Spark DAMAGE 1d4/ })).toHaveCount(1, { timeout: 15_000 });
  await expect(pool.getByRole('group', { name: 'SPELL SLOTS 1ST: 1 of 2 left' })).toBeVisible();

  // The tray closed: a slot spent by mistake (2026-12-09), its pip clicked, put back.
  await mine.keyboard.press('Escape');
  await expect(tray).toBeHidden();
  await pool.getByRole('button', { name: 'SPELL SLOTS 1ST slot 1' }).click();
  await expect(pool.getByRole('group', { name: 'SPELL SLOTS 1ST: 2 of 2 left' })).toBeVisible({ timeout: 15_000 });
  await expect.poll(async () => (await sheetOf())._pools ?? {}, { timeout: 15_000 }).toEqual({});

  // UNPREPARE: back to the book, the slot free again.
  await mine.getByRole('button', { name: 'SPELLBOOK ▸' }).click();
  await bookWindow.getByRole('tab', { name: '1ST' }).click();
  await bookWindow.getByRole('button', { name: 'PREPARED · UNPREPARE Arc Bolt' }).click();
  await expect(bolt).toHaveCount(0, { timeout: 15_000 });
  await expect(spells.getByRole('note', { name: 'In the book' })).toHaveText('3 MORE IN THE BOOK');
  await expect.poll(async () => (await sheetOf())._worn ?? {}, { timeout: 15_000 }).toEqual({});

  // SPELLBOOK.EXE (9d3d): a folder per level, FIND across them, PREPARE from the book, the meter and ACTIONS following.
  const book = mine.locator('.win95-window', { has: mine.getByText(/^SPELLBOOK\.EXE/) });
  await expect(book.getByRole('tab')).toHaveText(['CANTRIPS · 1', '1ST · 2', '2ND · 1']);
  // The folders start level with the box they open, not with the words over it (2026-12-12, "the tabs are too high").
  const topOf = async (l: import('@playwright/test').Locator) => (await l.boundingBox())?.y ?? NaN;
  await expect.poll(async () => Math.abs(await topOf(book.getByRole('tab').first()) - await topOf(book.getByRole('tabpanel'))), { timeout: 15_000 }).toBeLessThanOrEqual(2);
  // Starfall, 2nd level with only 1st-level slots: marked, PREPARE held, and why.
  await book.getByRole('tab', { name: '2ND' }).click();
  const starfall = book.getByTestId('book-spell-starfall');
  await expect(starfall.getByText('2ND LEVEL: NO SLOT THAT HIGH YET')).toBeVisible();
  await expect(starfall.getByRole('button', { name: 'PREPARE Starfall' })).toBeDisabled();
  await expect(starfall.getByRole('button', { name: 'PREPARE Starfall' })).toHaveAttribute('title', 'No slot that high yet: ask your GM');
  await expect(book.getByRole('status', { name: 'Prepared' })).toHaveText('SPELLS · PREPARED 0 OF 1');
  await book.getByRole('searchbox', { name: 'Find a spell' }).fill('ward');
  await expect(book.getByTestId(/^book-spell-/)).toHaveCount(1);
  await book.getByRole('button', { name: 'PREPARE Glass Ward' }).click();
  await expect(book.getByRole('status', { name: 'Prepared' })).toHaveText('SPELLS · PREPARED 1 OF 1', { timeout: 15_000 });
  await expect(book.getByRole('button', { name: 'PREPARED · UNPREPARE Glass Ward' })).toBeVisible();
  await expect(ward.getByRole('button', { name: 'CAST Glass Ward' })).toBeVisible();
  // Full: Arc Bolt can't be, and the book says why.
  await book.getByRole('tab', { name: '1ST' }).click();
  await expect(book.getByRole('button', { name: 'PREPARE Arc Bolt' })).toBeDisabled();
  await expect(book.getByRole('note', { name: 'Spellbook note' })).toHaveText('Every slot is taken: UNPREPARE one to prepare another.');
  await expect.poll(async () => (await sheetOf())._worn, { timeout: 15_000 }).toEqual({ ward: { attuned: true } });
  await context.close();
});
