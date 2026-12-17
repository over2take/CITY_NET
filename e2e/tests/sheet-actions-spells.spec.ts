import { test, expect } from '@playwright/test';
import { signInAsPlayer, gmToken, asGm, runningSystem, approvedPlayer, sheetTab } from './helpers';

// SPELLS on the sheet's ACTIONS tab (approved mockup docs/mockups/actions-tab.html; 2026-12-17): CASTING at the top, the spells that can be
// cast now by level, the rest in SPELLBOOK.EXE; a cantrip CAST rolls its HIT and DAMAGE, then its HIT alone for another beam; a 1st-level
// spell paid from a higher slot rolls more; its DC said in the log, nothing spent; its words, a click for all of them; and PREPARE in the
// book puts one on the tab.
test('a Mage casts from ACTIONS: CAST and its slot, a HIT alone, a DC said, and one more prepared (2026-12-17)', async ({ browser, request }, info) => {
  test.setTimeout(150_000);
  const again = info.retry ? `_${info.retry + 1}` : '';
  const gm = await gmToken(request);
  await runningSystem(request, gm, {
    format: 1, name: `Actspell${again}`, core: { health: { model: 'pool' } },
    stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'wits', label: 'Wits' }] }],
    action_kinds: { list: [{ id: 'action', label: 'ACTION' }] },
    choices: [{ id: 'classes', one: 'Class', many: 'Classes', levelled: true, options: [{ id: 'mage', label: 'Mage', features: [
      { id: 'arcana', label: 'Arcana', pool: { name: 'SPELL SLOTS', shape: 'level', levels: { 1: '2', 2: '1' }, hit: '1d20 + @wits', dc: '10 + @wits', prepares: true } }] }] }],
    items: {
      slots: [{ id: 'prepared', label: 'PREPARED', count: 2 }],
      types: [{ id: 'spells', label: 'SPELLS', one: 'Spell', cast: 'pools', prepared: 'prepared', takes: 'action', columns: [{ id: 'level', label: 'LEVEL', kind: 'number' }, { id: 'classes', label: 'CLASSES', kind: 'classes' }, { id: 'hit', label: 'HIT', kind: 'dice' },
        { id: 'save', label: 'SAVE', kind: 'text' }, { id: 'damage', label: 'DAMAGE', kind: 'damage' }, { id: 'more', label: 'AT HIGHER LEVELS', kind: 'per_level' }, { id: 'range', label: 'RANGE', kind: 'text' }, { id: 'materials', label: 'MATERIALS', kind: 'items' }] }],
      list: [
        { id: 'ray', label: 'Force Ray', type: 'spells', description: 'A beam for each thing you point at. '.repeat(12).trim(), values: { level: 0, classes: ['mage'], damage: '1d10', range: '40 m' }, spell_hit: { from: 'class' } },
        { id: 'fan', label: 'Ember Fan', type: 'spells', values: { level: 1, classes: ['mage'], damage: '3d6', more: '1d6', save: 'GRACE · HALF', materials: [{ item: 'sulfur', count: 1, used: true }] }, spell_dc: { from: 'class' } },
        { id: 'sulfur', label: 'Sulfur Pinch' },
        { id: 'ward', label: 'Glass Ward', type: 'spells', values: { level: 1, classes: ['mage'] } },
      ],
    },
  });
  const player = { username: `e2e_actmage${again}`, password: 'e2e-player-password' };
  await approvedPlayer(request, gm, player);
  const context = await browser.newContext({ baseURL: info.project.use.baseURL, viewport: { width: 1280, height: 900 } });
  const mine = await context.newPage();
  await signInAsPlayer(mine, player);
  await mine.getByRole('button', { name: 'CHARACTER_CONTROLS', exact: true }).click();
  await mine.getByRole('button', { name: 'CHARACTER_SHEET', exact: true }).click();
  await expect.poll(async () => (await request.get(`/api/sheets/user/${player.username}`, { headers: { Authorization: `Bearer ${gm}` } })).ok(), { timeout: 15_000 }).toBe(true);
  const line = (name: string) => ({ name, qty: 1, enc: '', bundled: false, carry: 'stowed', location: '', type: 'spells' });
  await asGm(request, gm, 'put', `/api/sheets/user/${player.username}`, { fields: { name: 'Wren', wits: 4, _choices: { classes: [{ option: 'mage', level: 1 }] }, _worn: { fan: { attuned: true } }, inventory: JSON.stringify(['Ember Fan', 'Force Ray', 'Glass Ward'].map(line)) } });
  const sheet = async () => (await asGm(request, gm, 'get', `/api/sheets/user/${player.username}`)).data;

  await sheetTab(mine, 'ACTIONS');
  const band = mine.getByRole('region', { name: 'SPELLS band' });
  await expect(band.getByRole('group', { name: 'SPELL SLOTS 1ST: 2 of 2 left' })).toBeVisible({ timeout: 15_000 });
  await expect(band.getByTestId(/^action-line-/)).toHaveCount(2);
  const ray = mine.getByTestId('action-line-1');
  const fan = mine.getByTestId('action-line-0');
  await expect(ray.getByRole('button', { name: 'Roll Force Ray HIT' })).toHaveText('+4', { timeout: 15_000 });
  await expect(ray.getByRole('note', { name: 'Force Ray takes ACTION' })).toBeVisible();
  // Two lines of what it does, then all of it.
  const words = ray.getByRole('button', { name: 'What Force Ray does' });
  const short = (await words.boundingBox())!.height;
  await words.click();
  expect((await words.boundingBox())!.height).toBeGreaterThan(short + 5);
  await words.click();

  // However much a row holds, its buttons stand on its first line, each column's under the last (the user, 2026-12-17).
  await expect(fan.getByRole('checkbox', { name: /^USE SULFUR PINCH ×1/ })).toBeVisible();
  const at = async (line: typeof ray, name: RegExp) => { const b = (await line.getByRole('button', { name }).first().boundingBox())!; return { left: b.x, right: b.x + b.width, middle: b.y + b.height / 2 }; };
  const rows = [await Promise.all([/^Roll .* HIT/, /^Roll .* DAMAGE/, /^CAST/].map((n) => at(ray, n))), await Promise.all([/^Say the save/, /^Roll .* DAMAGE/, /^CAST/].map((n) => at(fan, n)))];
  for (const row of rows) for (const b of row) expect(Math.abs(b.middle - row[0].middle)).toBeLessThanOrEqual(2);
  expect(Math.abs(rows[0][0].left - rows[1][0].left)).toBeLessThanOrEqual(1);
  expect(Math.abs(rows[0][1].left - rows[1][1].left)).toBeLessThanOrEqual(1);
  expect(Math.abs(rows[0][2].right - rows[1][2].right)).toBeLessThanOrEqual(1);

  // The DC said first, nothing spent; then CAST from the 2nd-level slot, one die more.
  await fan.getByRole('button', { name: 'Say the save of Ember Fan: SAVE GRACE · DC 14' }).click();
  await fan.getByRole('button', { name: 'CAST Ember Fan' }).click();
  await fan.getByRole('group', { name: 'Pay for Ember Fan' }).getByRole('button', { name: 'SPELL SLOTS · 2ND (1 LEFT)' }).click();
  await expect(mine.getByText('DICE_TRAY.EXE', { exact: true })).toBeVisible({ timeout: 15_000 });
  await mine.getByTitle('TOGGLE_HISTORY').click();
  const log = mine.getByTestId('dice-history');
  await expect(log).toContainText('Wren: EMBER FAN · SAVE: GRACE · DC 14 · HALF', { timeout: 15_000 });
  await expect(log).toContainText(/Wren cast EMBER FAN · SPELL SLOTS at 2nd level/);
  await expect(log.locator('> div').filter({ hasText: /rolled Ember Fan DAMAGE/ })).toHaveCount(1, { timeout: 15_000 });
  await expect(band.getByRole('group', { name: 'SPELL SLOTS 2ND: 0 of 1 left' })).toBeVisible({ timeout: 15_000 });
  await expect(band.getByRole('group', { name: 'SPELL SLOTS 1ST: 2 of 2 left' })).toBeVisible();

  // The cantrip: one CAST, its HIT and DAMAGE, then a HIT alone for the next beam.
  const hits = log.locator('> div').filter({ hasText: /rolled Force Ray HIT/ });
  await ray.getByRole('button', { name: 'CAST Force Ray' }).click();
  await expect(hits).toHaveCount(1, { timeout: 15_000 });
  await expect(log.locator('> div').filter({ hasText: /rolled Force Ray DAMAGE/ })).toHaveCount(1, { timeout: 15_000 });
  await ray.getByRole('button', { name: 'Roll Force Ray HIT' }).click();
  await expect(hits).toHaveCount(2, { timeout: 15_000 });
  await expect(log.locator('> div').filter({ hasText: /cast FORCE RAY/ })).toHaveCount(1);

  // One more from the book.
  await expect(band.getByRole('note', { name: 'In the book' })).toHaveText('1 MORE IN THE BOOK');
  await band.getByRole('button', { name: 'SPELLBOOK ▸' }).click();
  await mine.getByRole('tab', { name: '1ST' }).click();
  await mine.getByRole('button', { name: 'PREPARE Glass Ward' }).click();
  await expect(mine.getByTestId('action-line-2').getByRole('button', { name: 'CAST Glass Ward' })).toBeVisible({ timeout: 15_000 });
  expect((await sheet())._worn.ward).toEqual({ attuned: true });
  await context.close();
});
