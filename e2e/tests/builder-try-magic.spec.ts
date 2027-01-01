import { test, expect } from '@playwright/test';
import { signInAsGm, openBuilder, builderPage, gmToken, asGm } from './helpers';

// Magic on TRY IT (approved mockup docs/mockups/try-it-magic.html, 2026-12-16, all A): a draft's healer picked and given its spells; a
// SPLIT cast from its pool, its HEALING sent from the docked tray between the two made-up allies, one back up, the log saying each; the
// rest of it, AS THE GM, to the NPC to fight; then REFILL POOLS gives the slot back.

const DRAFT = (name: string) => ({
  format: 1, name, core: { health: { model: 'pool' } }, npc: { tiers: [{ id: 'brute', label: 'BRUTE', hp: 18, defense: 10 }] },
  stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'wits', label: 'Wits' }] }],
  choices: [{ id: 'classes', one: 'Class', many: 'Classes', levelled: true, options: [{ id: 'healer', label: 'Healer', features: [
    { id: 'prayers', label: 'Prayers', pool: { name: 'PRAYERS', shape: 'level', levels: { 1: '2' }, refill: { rests: ['long_rest'] } } },
  ] }] }],
  items: {
    types: [{ id: 'spells', label: 'SPELLS', one: 'Spell', cast: 'pools', columns: [{ id: 'level', label: 'LEVEL', kind: 'number' }, { id: 'healing', label: 'HEALING', kind: 'heal' }] }],
    // 12 and no die, so what is left is known.
    list: [{ id: 'grace', label: 'Shared Grace', type: 'spells', heals: 'split', values: { level: 1, healing: '12' } }],
  },
});

test('a healing spell CAST on TRY IT, shared between its allies and the NPC; REFILL POOLS (2026-12-16)', async ({ page, request }, info) => {
  test.setTimeout(180_000);
  const name = `Gracetry${info.retry ? ` ${info.retry + 1}` : ''}`;
  const gm = await gmToken(request);
  await asGm(request, gm, 'post', '/api/systems', { definition: DRAFT(name) });
  await page.setViewportSize({ width: 1280, height: 900 });
  await signInAsGm(page);
  await openBuilder(page);
  const card = page.getByTestId(/^system-/).filter({ hasText: name.toUpperCase() });
  if (!(await card.getByRole('button', { name: 'OPEN', exact: true }).isVisible())) await card.getByRole('button').first().click();
  await card.getByRole('button', { name: 'OPEN', exact: true }).click();
  await builderPage(page, 'TRY IT');

  const sheet = page.getByRole('region', { name: 'Made-up character' });
  const hand = page.getByRole('region', { name: 'The GM\'s hand' });
  const allies = page.getByRole('region', { name: 'Allies to heal' });
  const log = page.getByTestId('try-log');
  await sheet.getByRole('button', { name: 'CHARACTER', exact: true }).click();
  await sheet.getByRole('group', { name: 'Pick a Class' }).getByRole('button', { name: 'HEALER' }).click();
  await expect(sheet.getByRole('group', { name: 'Healer', exact: true })).toBeVisible({ timeout: 15_000 });
  await hand.getByRole('button', { name: 'ADD EVERY ITEM' }).click();
  await expect(log).toContainText('GAVE EVERY ITEM', { timeout: 15_000 });
  await sheet.getByRole('button', { name: 'ACTIONS', exact: true }).click();
  const slot = (n: number) => sheet.getByRole('group', { name: 'PRAYERS pool' }).getByRole('button', { name: new RegExp(` slot ${n}$`) });
  await expect(slot(2)).toBeVisible();
  await page.getByRole('region', { name: 'An NPC to fight' }).getByRole('button', { name: 'MAKE AN NPC' }).click();

  // CAST: one slot spent, its HEALING in the docked tray, 12 to share.
  await sheet.getByRole('button', { name: /^CAST/ }).first().click();
  await sheet.getByRole('button', { name: /PRAYERS · 1ST \(2 LEFT\)/ }).click();
  const tray = page.getByRole('region', { name: 'Dice tray' });
  const open = tray.getByRole('button', { name: 'Heal with Shared Grace' });
  if (!(await tray.getByTestId('dice-history').isVisible())) await page.getByTitle('TOGGLE_HISTORY').click();
  await open.click({ timeout: 20_000 });
  const picker = tray.getByRole('group', { name: /HEAL WITH SHARED GRACE/ });
  await expect(picker.getByRole('checkbox')).toHaveCount(3);
  await picker.getByRole('checkbox', { name: 'ALLY 1' }).check();
  await picker.getByRole('textbox', { name: 'How much to ALLY 1' }).fill('4');
  await picker.getByRole('checkbox', { name: 'ALLY 2' }).check();
  await picker.getByRole('textbox', { name: 'How much to ALLY 2' }).fill('5');
  await picker.getByRole('button', { name: 'HEAL', exact: true }).click();
  await expect(allies.getByRole('spinbutton', { name: 'ALLY 1 health' })).toHaveValue('10');
  await expect(allies.getByRole('spinbutton', { name: 'ALLY 2 health' })).toHaveValue('5');
  await expect(log).toContainText('→ ALLY 2 · HEALS 5 · BACK UP · 5 / 18');
  await expect(tray.getByTestId('heal-left')).toHaveText('3 OF 12 LEFT');

  // AS THE GM, the NPC may have the rest; a player was never offered it.
  await page.getByRole('button', { name: 'AS THE GM' }).click();
  await open.click();
  await picker.getByRole('checkbox', { name: 'BRUTE' }).check();
  await picker.getByRole('textbox', { name: 'How much to BRUTE' }).fill('3');
  await picker.getByRole('button', { name: 'HEAL', exact: true }).click();
  await expect(log).toContainText('→ BRUTE · HEALS 0 · 18 / 18');
  await expect(open).toHaveCount(0);

  // REFILL POOLS: both slots to spend again.
  await hand.getByRole('button', { name: 'REFILL POOLS' }).click();
  await expect(log).toContainText('REFILLED THE CASTING POOLS', { timeout: 15_000 });
  await sheet.getByRole('button', { name: /^CAST/ }).first().click();
  await expect(sheet.getByRole('button', { name: /PRAYERS · 1ST \(2 LEFT\)/ })).toBeVisible();
});
