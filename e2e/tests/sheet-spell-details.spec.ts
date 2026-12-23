import { test, expect } from '@playwright/test';
import { signInAsPlayer, gmToken, asGm, runningSystem, approvedPlayer, sheetTab, spellLine } from './helpers';

// A spell's details at the table (9d6c1; approved mockup docs/mockups/spell-details.html, 2026-12-11): on GEAR Ember Fan says
// CONCENTRATION beside its name, its SAVE and AT HIGHER LEVELS on its line; cast from a 2nd-level slot, the log's line says
// how much higher, its mark and its SAVE's words, and its DAMAGE adds 1d6 for the level above. The pool is a carried Wand's,
// and nothing is prepared, so every spell is ready. Set up through the API.

test('a spell\'s CONCENTRATION, SAVE and AT HIGHER LEVELS on ACTIONS; cast higher, its log line and its DAMAGE made more (9d6c1)', async ({ browser, request }, info) => {
  test.setTimeout(120_000);
  const again = info.retry ? `_${info.retry + 1}` : '';
  const gm = await gmToken(request);
  await runningSystem(request, gm, {
    format: 1, name: `Detailgrove${again}`, core: { health: { model: 'pool' } },
    stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'wits', label: 'Wits' }] }],
    items: {
      types: [
        { id: 'spells', label: 'SPELLS', one: 'Spell', cast: 'pools', columns: [
          { id: 'hit', label: 'HIT', kind: 'dice' }, { id: 'level', label: 'LEVEL', kind: 'number' }, { id: 'damage', label: 'DAMAGE', kind: 'damage' }, { id: 'save', label: 'SAVE', kind: 'text' },
          { id: 'higher', label: 'AT HIGHER LEVELS', kind: 'per_level' }, { id: 'ritual', label: 'RITUAL', kind: 'mark' }, { id: 'concentration', label: 'CONCENTRATION', kind: 'mark' }] },
        { id: 'gear', label: 'GEAR', one: 'Gear', columns: [] },
      ],
      list: [
        { id: 'wand', label: 'Wand', type: 'gear', needs: 'carried', features: [{ id: 'focus', label: 'Focus', pool: { name: 'SPELL SLOTS', shape: 'level', levels: { 1: '1', 2: '1' } } }] },
        { id: 'fan', label: 'Ember Fan', type: 'spells', values: { level: 1, damage: '3d6 FIRE', save: 'DEX · DC 8 + PROF + WIS · HALF', higher: '1d6', concentration: true } },
        // A cantrip that rolls to hit (9d6c2): CAST rolls its HIT, then its DAMAGE.
        { id: 'spark', label: 'Spark', type: 'spells', values: { hit: '1d20 + 5', level: 0, damage: '1d10 FIRE' } },
      ],
    },
  });
  const player = { username: `e2e_detailcaster${again}`, password: 'e2e-player-password' };
  await approvedPlayer(request, gm, player);
  const line = (name: string, type: string) => ({ name, qty: 1, enc: '', bundled: false, carry: 'stowed', location: '', type });

  const context = await browser.newContext({ baseURL: info.project.use.baseURL, viewport: { width: 1280, height: 800 } });
  const mine = await context.newPage();
  await signInAsPlayer(mine, player);
  await mine.getByRole('button', { name: 'CHARACTER_CONTROLS', exact: true }).click();
  await mine.getByRole('button', { name: 'CHARACTER_SHEET', exact: true }).click();
  await mine.getByLabel('Wits', { exact: true }).fill('12');
  await expect.poll(async () => (await request.get(`/api/sheets/user/${player.username}`, { headers: { Authorization: `Bearer ${gm}` } })).ok(), { timeout: 15_000 }).toBe(true);
  await asGm(request, gm, 'put', `/api/sheets/user/${player.username}`, { fields: { inventory: JSON.stringify([line('Wand', 'gear'), line('Ember Fan', 'spells'), line('Spark', 'spells')]) } });
  await sheetTab(mine, 'ACTIONS');

  // Before it is cast: its mark beside its name, its SAVE and what each level above adds on its line.
  const fan = spellLine(mine, 'Ember Fan');
  const spells = mine.getByRole('region', { name: 'SPELLS band' });
  await expect(spells.getByRole('note', { name: 'Ember Fan is CONCENTRATION' })).toBeVisible({ timeout: 15_000 });
  await expect(spells.getByRole('note', { name: 'Ember Fan is RITUAL' })).toHaveCount(0);
  await expect(spells.getByRole('button', { name: 'Say the save of Ember Fan: SAVE DEX · DC 8 + PROF + WIS' })).toBeVisible();
  await expect(spells.getByRole('note', { name: /AT HIGHER LEVELS: \+1d6 PER LEVEL$/ })).toBeVisible();

  // Cast from the 2nd-level slot: one level higher.
  await fan.getByRole('button', { name: 'CAST Ember Fan' }).click();
  await fan.getByRole('group', { name: 'Pay for Ember Fan' }).getByRole('button', { name: 'SPELL SLOTS · 2ND (1 LEFT)' }).click();
  const tray = mine.getByText('DICE_TRAY.EXE', { exact: true });
  await expect(tray).toBeVisible({ timeout: 15_000 });
  await mine.getByTitle('TOGGLE_HISTORY').click();
  const history = mine.getByTestId('dice-history').locator('> div');
  await expect(history.filter({ hasText: 'cast EMBER FAN · SPELL SLOTS at 2nd level (1 level higher: +1d6 each) · CONCENTRATION' }))
    .toHaveCount(1, { timeout: 15_000 });
  // Its SAVE on its DAMAGE's line, with what a made save leaves (2026-12-12).
  const fanDamage = history.filter({ hasText: /rolled Ember Fan DAMAGE 3d6 \+ 1d6 FIRE .* FIRE DMG → \d+ FIRE DMG on a save/ });
  await expect(fanDamage).toHaveCount(1, { timeout: 15_000 });
  // The SAVE's words on a line of their own, under the damage, HALF left out (the number says it).
  await expect(fanDamage).toContainText('SAVE: DEX · DC 8 + PROF + WIS');
  await expect(fanDamage).not.toContainText('HALF');
  const breaks = await fanDamage.evaluate((el) => (el.querySelector('div') ?? el).innerText.split('\n').length);
  expect(breaks).toBeGreaterThan(1);
  await expect(history.filter({ hasText: /cast EMBER FAN .*SAVE/ })).toHaveCount(0);

  // A spell with a HIT (9d6c2): CAST rolls it, then its DAMAGE, no attack waiting. The tray closed first, as it covers the sheet.
  await mine.keyboard.press('Escape');
  await expect(tray).toBeHidden();
  await spellLine(mine, 'Spark').getByRole('button', { name: 'CAST Spark' }).click();
  await expect(tray).toBeVisible({ timeout: 15_000 });
  if (!(await mine.getByTestId('dice-history').isVisible())) await mine.getByTitle('TOGGLE_HISTORY').click();
  await expect(history.filter({ hasText: /rolled Spark HIT 1d20 \+ 5/ })).toHaveCount(1, { timeout: 15_000 });
  await expect(history.filter({ hasText: /rolled Spark DAMAGE 1d10 FIRE/ })).toHaveCount(1, { timeout: 15_000 });
  // The HIT first: the history lists them as they came.
  const said = await history.allTextContents();
  expect(said.findIndex((t) => /rolled Spark HIT/.test(t))).toBeLessThan(said.findIndex((t) => /rolled Spark DAMAGE/.test(t)));
  await context.close();
});
