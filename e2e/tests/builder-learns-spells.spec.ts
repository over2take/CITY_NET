import { test, expect } from '@playwright/test';
import { signInAsGm, openBuilder, builderPage, gmToken, asGm } from './helpers';

// LEARNS SPELLS set in the builder (9d4c; approved mockups magic-pools 12A and learning-spells, all A): the GM switches a
// Domains list to ITS OPTIONS HAVE SPELL LISTS, then gives the Mage's Arcana LEARNS SPELLS: 3 spells from the Mage and Storm
// Domain lists, 1st up to a formula, UP TO 1 changing at a level up, ALWAYS PREPARED. The draft saves it as the server reads
// it, with no problems, and it is all there after a reload. The sheet's side of each setting has its own journeys
// (sheet-learn-spells, sheet-level-up-spells, sheet-whole-list).

test('LEARNS SPELLS on a class\'s feature and a list\'s SPELL LISTS, set, saved and kept (9d4c)', async ({ page, request }, info) => {
  const name = `Learning Spire ${info.retry + 1}`;
  const token = await gmToken(request);
  const { id } = await asGm(request, token, 'post', '/api/systems', { definition: { format: 1, name,
    choices: [
      { id: 'classes', one: 'Class', many: 'Classes', levelled: true, options: [{ id: 'mage', label: 'Mage', features: [{ id: 'arcana', label: 'Arcana' }] }] },
      { id: 'domains', one: 'Domain', many: 'Domains', picked: 'features', options: [{ id: 'storm', label: 'Storm Domain' }] },
    ],
    items: { types: [{ id: 'spells', label: 'SPELLS', one: 'Spell', cast: 'pools', columns: [{ id: 'level', label: 'LEVEL', kind: 'number' }, { id: 'classes', label: 'CLASSES', kind: 'classes' }] }] },
  } });
  const openIt = async () => {
    await signInAsGm(page);
    await openBuilder(page);
    const card = page.getByTestId(/^system-/).filter({ hasText: name.toUpperCase() });
    if (!(await card.getByRole('button', { name: 'OPEN', exact: true }).isVisible())) await card.getByRole('button').first().click();
    await card.getByRole('button', { name: 'OPEN', exact: true }).click();
    await builderPage(page, 'CHOICES');
  };
  await openIt();

  // The domains are subclasses with spells of their own.
  const lists = page.getByRole('list', { name: 'Lists' });
  await lists.getByRole('button', { name: /^DOMAINS/ }).click();
  await page.getByRole('switch', { name: 'ITS OPTIONS HAVE SPELL LISTS' }).click();
  await expect(page.getByRole('switch', { name: 'ITS OPTIONS HAVE SPELL LISTS' })).toHaveAttribute('aria-checked', 'true');

  // The Mage's Arcana teaches.
  await lists.getByRole('button', { name: /^CLASSES/ }).click();
  const mage = page.getByRole('region', { name: 'Mage option' });
  await mage.getByRole('button', { name: /ARCANA/ }).click();
  const arcana = mage.getByRole('group', { name: 'Feature Arcana' });
  await arcana.getByRole('switch', { name: 'TEACHES SPELLS' }).click();
  const learns = arcana.getByRole('group', { name: 'Learns spells' });
  await learns.getByRole('spinbutton', { name: 'HOW MANY' }).fill('3');
  const from = learns.getByRole('group', { name: 'From the lists of' });
  await from.getByRole('checkbox', { name: 'MAGE' }).check();
  await from.getByRole('checkbox', { name: 'STORM DOMAIN' }).check();
  await learns.getByRole('button', { name: 'UP TO', exact: true }).click();
  await learns.getByRole('switch', { name: 'ALWAYS PREPARED' }).click();
  const words = learns.getByRole('note', { name: 'What it teaches' });
  await expect(words).toHaveText('Teaches 3 spells from the MAGE, STORM DOMAIN lists, 1st up to ceil(@mage_level / 2); at a level up, up to 1 may change. ALWAYS PREPARED: ready without preparing, not counted.');

  await expect(page.getByTestId('save-status')).toHaveText(/· SAVED /, { timeout: 15_000 });
  const saved = await asGm(request, token, 'get', `/api/systems/${id}`);
  expect(saved.problems).toEqual([]);
  expect(saved.draft.choices[0].options[0].features[0].learns).toEqual({ count: 3, least: 1, most: 'ceil(@mage_level / 2)', classes: ['mage', 'storm'], change: 1, always: true });
  expect(saved.draft.choices[1].spell_lists).toBe(true);

  // Kept after a reload, said the same.
  await page.reload();
  await openIt();
  await page.getByRole('region', { name: 'Mage option' }).getByRole('button', { name: /ARCANA/ }).click();
  await expect(page.getByRole('group', { name: 'Learns spells' }).getByRole('note', { name: 'What it teaches' })).toHaveText(/^Teaches 3 spells from the MAGE, STORM DOMAIN lists/);
});
