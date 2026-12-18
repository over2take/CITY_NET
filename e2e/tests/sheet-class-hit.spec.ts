import { test, expect } from '@playwright/test';
import { signInAsPlayer, gmToken, asGm, runningSystem, approvedPlayer, sheetTab, spellLine } from './helpers';

// A spell rolled with its caster's class at the table (9d6e3a; approved mockup docs/mockups/class-spell-hit.html, 2026-12-12, all
// A): a Mage with Wits 3 reads Frost Dart's HIT as +13 (3 + 2 for the Mage, 8 for the spell), its "?" saying whose, and Ember
// Fan's SAVE as MIGHT · DC 13; CAST rolls the HIT, the class named in the log, then the DAMAGE; Ember Fan, with no HIT, its
// DAMAGE alone, its DC on the SAVE's line. The sheet in its own tab says the same.

test('CLASS HIT and CLASS DC on the sheet and in the log (9d6e3a)', async ({ browser, request }, info) => {
  test.setTimeout(120_000);
  const again = info.retry ? `_${info.retry + 1}` : '';
  const gm = await gmToken(request);
  await runningSystem(request, gm, {
    format: 1, name: `Classgrove${again}`, core: { health: { model: 'pool' } },
    stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'wits', label: 'Wits' }] }],
    choices: [{ id: 'classes', one: 'Class', many: 'Classes', levelled: true, options: [{ id: 'mage', label: 'Mage', features: [
      { id: 'arcana', label: 'Arcana', pool: { name: 'SPELL SLOTS', shape: 'level', levels: { 1: '3' }, hit: '1d20 + @wits + 2', dc: '8 + @wits + 2' } }] }] }],
    items: {
      types: [{ id: 'spells', label: 'SPELLS', one: 'Spell', cast: 'pools', columns: [
        { id: 'hit', label: 'HIT', kind: 'dice' }, { id: 'level', label: 'LEVEL', kind: 'number' }, { id: 'classes', label: 'CLASSES', kind: 'classes' },
        { id: 'damage', label: 'DAMAGE', kind: 'damage' }, { id: 'save', label: 'SAVE', kind: 'text' }] }],
      list: [
        // Its own HIT is kept but off: never shown, never rolled.
        { id: 'dart', label: 'Frost Dart', type: 'spells', values: { hit: '1d20 + 99', level: 0, classes: ['mage'], damage: '2d8 COLD' }, spell_hit: { from: 'class', mod: 8 } },
        { id: 'fan', label: 'Ember Fan', type: 'spells', values: { hit: '1d20 + 99', level: 0, classes: ['mage'], damage: '3d6 FIRE', save: 'MIGHT' }, spell_hit: { from: 'none' }, spell_dc: { from: 'class' } },
        // A SAVE and no DAMAGE (9d6e3b): its cast says it.
        { id: 'gale', label: 'Gale', type: 'spells', values: { level: 0, classes: ['mage'], save: 'MIGHT · PUSHED BACK' }, spell_dc: { from: 'class' } },
      ],
    },
  });
  const player = { username: `e2e_classcaster${again}`, password: 'e2e-player-password' };
  await approvedPlayer(request, gm, player);
  const sheetOf = async () => (await asGm(request, gm, 'get', `/api/sheets/user/${player.username}`)).data;
  const line = (name: string) => ({ name, qty: 1, enc: '', bundled: false, carry: 'stowed', location: '', type: 'spells' });

  const context = await browser.newContext({ baseURL: info.project.use.baseURL, viewport: { width: 1280, height: 800 } });
  const mine = await context.newPage();
  await signInAsPlayer(mine, player);
  await mine.getByRole('button', { name: 'CHARACTER_CONTROLS', exact: true }).click();
  await mine.getByRole('button', { name: 'CHARACTER_SHEET', exact: true }).click();
  await mine.getByLabel('Wits', { exact: true }).fill('3');
  await expect.poll(async () => (await sheetOf())?.wits, { timeout: 15_000 }).toBe(3);
  await sheetTab(mine, 'CHARACTER');
  await mine.getByRole('group', { name: 'Pick a Class' }).getByRole('button', { name: 'MAGE' }).click();
  await expect.poll(async () => (await sheetOf())._choices?.classes?.[0]?.option, { timeout: 15_000 }).toBe('mage');
  await asGm(request, gm, 'put', `/api/sheets/user/${player.username}`, { fields: { inventory: JSON.stringify([line('Frost Dart'), line('Ember Fan'), line('Gale')]) } });
  await sheetTab(mine, 'ACTIONS');

  // The pool's own HIT and DC on the CASTING band (9d6e3b).
  await expect(mine.getByRole('group', { name: 'SPELL SLOTS pool' }).getByText('HIT +5 · DC 13')).toBeVisible({ timeout: 15_000 });
  const spells = mine.getByRole('region', { name: 'SPELLS band' });
  await expect(spells.getByRole('button', { name: 'Roll Frost Dart HIT' })).toHaveText('+13', { timeout: 15_000 });
  await expect(spells.getByRole('note', { name: /^MAGE'S SPELL HIT \+ 8: 1d20 \+ @wits \+ 2 \+ 8/ })).toBeVisible();
  await expect(spells.getByRole('button', { name: 'Say the save of Ember Fan: SAVE MIGHT · DC 13' })).toBeVisible();
  await expect(spells.getByRole('button', { name: 'Roll Ember Fan HIT' })).toHaveCount(0);

  // Gale rolls nothing, so the tray stays shut: its SAVE and DC go in the log under the cast itself, read once it opens (9d6e3b).
  await spellLine(mine, 'Gale').getByRole('button', { name: 'CAST Gale' }).click();
  // CAST: the HIT with the class named, then the DAMAGE.
  await spellLine(mine, 'Frost Dart').getByRole('button', { name: 'CAST Frost Dart' }).click();
  const tray = mine.getByText('DICE_TRAY.EXE', { exact: true });
  await expect(tray).toBeVisible({ timeout: 15_000 });
  await mine.getByTitle('TOGGLE_HISTORY').click();
  const history = mine.getByTestId('dice-history').locator('> div');
  await expect(history.filter({ hasText: /rolled Frost Dart HIT \(MAGE\) 1d20 \+ @wits \+ 2 \+ 8 .* \+ 13/ })).toHaveCount(1, { timeout: 15_000 });
  await expect(history.filter({ hasText: /rolled Frost Dart DAMAGE 2d8 COLD/ })).toHaveCount(1, { timeout: 15_000 });
  await expect(history.filter({ hasText: /cast GALE/ })).toContainText('SAVE: MIGHT · DC 13 · PUSHED BACK', { timeout: 15_000 });

  // Ember Fan: no HIT, its DAMAGE and the DC.
  await mine.keyboard.press('Escape');
  await expect(tray).toBeHidden();
  await spellLine(mine, 'Ember Fan').getByRole('button', { name: 'CAST Ember Fan' }).click();
  await expect(tray).toBeVisible({ timeout: 15_000 });
  if (!(await mine.getByTestId('dice-history').isVisible())) await mine.getByTitle('TOGGLE_HISTORY').click();
  await expect(history.filter({ hasText: /rolled Ember Fan DAMAGE 3d6 FIRE/ })).toContainText('SAVE: MIGHT · DC 13', { timeout: 15_000 });
  await expect(history.filter({ hasText: /rolled Ember Fan HIT/ })).toHaveCount(0);
  await mine.keyboard.press('Escape');
  await expect(tray).toBeHidden();

  // The sheet in a tab of its own says the same.
  const [tab] = await Promise.all([context.waitForEvent('page'), mine.getByRole('button', { name: 'Open in new tab' }).click()]);
  await tab.waitForLoadState();
  await sheetTab(tab, 'ACTIONS');
  await expect(tab.getByRole('button', { name: 'Roll Frost Dart HIT' })).toHaveText('+13', { timeout: 15_000 });
  await expect(tab.getByRole('button', { name: 'Say the save of Ember Fan: SAVE MIGHT · DC 13' })).toBeVisible();
  await context.close();
});
