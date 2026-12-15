import { test, expect } from '@playwright/test';
import { signInAsGm, openBuilder, builderPage, gmToken, asGm } from './helpers';

// A class's SPELL HIT and SAVE DC in the builder (9d6e2a; approved mockup docs/mockups/class-spell-hit.html, 2026-12-12, answer
// 3A): on the Mage's casting pool the GM writes what its spells roll to hit and what their saves are against, each said in
// words as it is typed; a preset picked after writes the pool over and keeps both; the draft saves them as the server reads
// them, with no problems, kept after a reload.

test('a class\'s SPELL HIT and SAVE DC on its casting pool: written, kept through a preset, saved (9d6e2a)', async ({ page, request }, info) => {
  const name = `Hitting Spire ${info.retry + 1}`;
  const token = await gmToken(request);
  const { id } = await asGm(request, token, 'post', '/api/systems', { definition: { format: 1, name,
    stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'wits', label: 'Wits' }] }],
    choices: [{ id: 'classes', one: 'Class', many: 'Classes', levelled: true, options: [{ id: 'mage', label: 'Mage',
      features: [{ id: 'arcana', label: 'Arcana', pool: { name: 'SPELL SLOTS', shape: 'level', levels: { 1: '2' } } }] }] }],
  } });
  const openPool = async () => {
    await signInAsGm(page);
    await openBuilder(page);
    const card = page.getByTestId(/^system-/).filter({ hasText: name.toUpperCase() });
    if (!(await card.getByRole('button', { name: 'OPEN', exact: true }).isVisible())) await card.getByRole('button').first().click();
    await card.getByRole('button', { name: 'OPEN', exact: true }).click();
    await builderPage(page, 'CHOICES');
    const mage = page.getByRole('region', { name: 'Mage option' });
    await mage.getByRole('button', { name: /ARCANA/ }).click();
    return mage.getByRole('group', { name: 'Casting pool' });
  };
  let pool = await openPool();
  await pool.getByRole('textbox', { name: 'Spell hit' }).fill('1d20 + @wits + 2');
  await pool.getByRole('textbox', { name: 'Save DC' }).fill('8 + @wits + 2');
  await expect(pool.getByText('1d20 + Wits + 2 · sample Wits 0: 3 to 22')).toBeVisible({ timeout: 15_000 });
  await expect(pool.getByText('8 + Wits + 2 · sample Wits 0: DC 10')).toBeVisible({ timeout: 15_000 });
  if (process.env.SHOT) await pool.screenshot({ path: process.env.SHOT });

  // A preset writes the pool over: its slots, not what the class rolls.
  await pool.getByRole('button', { name: 'FULL CASTER' }).click();
  await expect(pool.getByRole('textbox', { name: 'Slots at spell level 9' })).toBeVisible();
  await expect(pool.getByRole('textbox', { name: 'Spell hit' })).toHaveValue('1d20 + @wits + 2');

  await expect.poll(async () => (await asGm(request, token, 'get', `/api/systems/${id}`)).draft.choices[0].options[0].features[0].pool, { timeout: 20_000 })
    .toMatchObject({ name: 'SPELL SLOTS', hit: '1d20 + @wits + 2', dc: '8 + @wits + 2', levels: { 9: expect.any(String) } });
  expect((await asGm(request, token, 'get', `/api/systems/${id}`)).problems).toEqual([]);

  // Kept after a reload.
  await page.reload();
  pool = await openPool();
  await expect(pool.getByRole('textbox', { name: 'Spell hit' })).toHaveValue('1d20 + @wits + 2');
  await expect(pool.getByRole('textbox', { name: 'Save DC' })).toHaveValue('8 + @wits + 2');
});

// The spell's side (9d6e2b): on ITEMS, Frost Dart's CLASS HIT, its caster's class's plus 8, then its OWN HIT and back, what
// each had kept; its SAVE written brings the class's DC. Saved as the server reads them, and kept after a reload.
test('a spell rolls to hit with its class\'s SPELL HIT, a MODIFIER, or its OWN; its SAVE the same (9d6e2b)', async ({ page, request }, info) => {
  const name = `Darting Spire ${info.retry + 1}`;
  const token = await gmToken(request);
  const { id } = await asGm(request, token, 'post', '/api/systems', { definition: { format: 1, name,
    choices: [{ id: 'classes', one: 'Class', many: 'Classes', levelled: true, options: [{ id: 'mage', label: 'Mage',
      features: [{ id: 'arcana', label: 'Arcana', pool: { name: 'SPELL SLOTS', shape: 'level', levels: { 1: '2' }, hit: '1d20 + 5', dc: '13' } }] }] }],
    items: {
      types: [{ id: 'spells', label: 'SPELLS', one: 'Spell', cast: 'pools', columns: [
        { id: 'hit', label: 'HIT', kind: 'dice' }, { id: 'classes', label: 'CLASSES', kind: 'classes' }, { id: 'save', label: 'SAVE', kind: 'text' }] }],
      list: [{ id: 'dart', label: 'Frost Dart', type: 'spells', values: { classes: ['mage'] } }],
    },
  } });
  const openDart = async () => {
    await signInAsGm(page);
    await openBuilder(page);
    const card = page.getByTestId(/^system-/).filter({ hasText: name.toUpperCase() });
    if (!(await card.getByRole('button', { name: 'OPEN', exact: true }).isVisible())) await card.getByRole('button').first().click();
    await card.getByRole('button', { name: 'OPEN', exact: true }).click();
    await builderPage(page, 'ITEMS');
    await page.getByRole('tablist', { name: 'Items' }).getByRole('tab', { name: 'ITEMS', exact: true }).click();
    const dart = page.getByRole('region', { name: 'Frost Dart item' });
    if (!(await dart.isVisible())) await page.getByRole('region', { name: 'Items', exact: true }).getByRole('button', { name: /^FROST DART/i }).click();
    return dart;
  };
  let dart = await openDart();
  const hit = () => dart.getByRole('textbox', { name: 'Frost Dart HIT' });
  await expect(hit()).toBeDisabled();
  await dart.getByRole('switch', { name: 'Frost Dart CLASS HIT' }).click();
  await dart.getByRole('textbox', { name: 'Frost Dart MODIFIER', exact: true }).pressSequentially('+8');
  await expect(dart.getByRole('status', { name: 'Frost Dart: its hit in words' })).toHaveText('Its caster\'s class\'s SPELL HIT + 8: MAGE 1d20 + 5 + 8.');
  // Its OWN HIT, and back: the +8 and the formula are each kept.
  await dart.getByRole('switch', { name: 'Frost Dart OWN HIT' }).click();
  await expect(dart.getByRole('switch', { name: 'Frost Dart CLASS HIT' })).toHaveAttribute('aria-checked', 'false');
  await hit().fill('1d20 + 9');
  await dart.getByRole('switch', { name: 'Frost Dart CLASS HIT' }).click();
  await expect(hit()).toBeDisabled();
  await expect(dart.getByRole('textbox', { name: 'Frost Dart MODIFIER', exact: true })).toHaveValue('+8');
  await dart.getByLabel('SAVE', { exact: true }).fill('MIGHT');
  await expect(dart.getByRole('switch', { name: 'Frost Dart CLASS DC' })).toHaveAttribute('aria-checked', 'true');
  await dart.getByRole('switch', { name: 'Frost Dart OWN DC' }).click();
  await dart.getByRole('textbox', { name: 'Frost Dart own DC' }).fill('8 + @mage_level');

  await expect.poll(async () => (await asGm(request, token, 'get', `/api/systems/${id}`)).draft.items.list[0], { timeout: 20_000 }).toMatchObject({
    values: { hit: '1d20 + 9', save: 'MIGHT' }, spell_hit: { from: 'class', mod: 8 }, spell_dc: { from: 'own', formula: '8 + @mage_level' },
  });
  expect((await asGm(request, token, 'get', `/api/systems/${id}`)).problems).toEqual([]);

  await page.reload();
  dart = await openDart();
  await expect(dart.getByRole('textbox', { name: 'Frost Dart MODIFIER', exact: true })).toHaveValue('+8');
  await expect(hit()).toHaveValue('1d20 + 9');
  await expect(hit()).toBeDisabled();
  await expect(dart.getByRole('textbox', { name: 'Frost Dart own DC' })).toHaveValue('8 + @mage_level');
});
