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
