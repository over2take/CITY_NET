import { test, expect } from '@playwright/test';
import { signInAsGm, openBuilder, builderPage, gmToken, asGm } from './helpers';

// A number put in a description where it is written (2026-12-22), read by the real server: a GM gives a ray's WORDS a ready-made
// formula from the button beside them and reads what the sample character would; misspells a name, sees it said and takes the fix; and
// finds the draft saved with its braces.
test('the words box puts a formula in a description, says what the sample reads, and fixes a misspelt name', async ({ page, request }, info) => {
  const name = `Beamwright ${info.retry + 1}`;
  const token = await gmToken(request);
  const { id } = await asGm(request, token, 'post', '/api/systems', { definition: {
    format: 1, name, stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'wits', label: 'Wits' }] }], samples: { wits: 14 },
    choices: [{ id: 'classes', one: 'Class', many: 'Classes', levelled: true, options: [{ id: 'mage', label: 'Mage', features: [] }] }],
    items: { list: [{ id: 'ray', label: 'Force Ray', description: 'You fire beams.' }] },
  } });
  await signInAsGm(page);
  await openBuilder(page);
  const card = page.getByTestId(/^system-/).filter({ hasText: name.toUpperCase() });
  if (!(await card.getByRole('button', { name: 'OPEN', exact: true }).isVisible())) await card.getByRole('button').first().click();
  await card.getByRole('button', { name: 'OPEN', exact: true }).click();
  await builderPage(page, 'ITEMS');
  await page.getByRole('tablist', { name: 'Items' }).getByRole('tab', { name: 'ITEMS', exact: true }).click();
  await page.getByRole('region', { name: 'Items', exact: true }).getByRole('button', { name: /^Force Ray/i }).click();
  const ray = page.getByRole('region', { name: 'Force Ray item' });
  const words = ray.getByRole('textbox', { name: 'WORDS' });

  // At the cursor, before "beams", with its braces.
  await ray.getByRole('button', { name: 'Help writing Force Ray words' }).click();
  await words.click();
  await words.press('ControlOrMeta+Home');
  for (let i = 0; i < 'You fire '.length; i += 1) await words.press('ArrowRight');
  await ray.getByRole('button', { name: 'MORE FROM A LEVEL' }).click();
  await words.pressSequentially(' ');
  await expect(words).toHaveValue('You fire {if(@level >= 5, 2, 1)} beams.');
  const read = ray.getByTestId('words-read');
  await expect(read).toHaveText('sample Level 3 reads: You fire 1 beams.');

  await words.fill('You fire {@witz} beams.');
  await expect(read).toHaveText("{@witz} shows as typed: @witz isn't one of this system's namesUSE @wits");
  await ray.getByRole('button', { name: 'USE @wits' }).click();
  await expect(read).toHaveText('sample Wits 14 reads: You fire 14 beams.');

  await expect(page.getByTestId('save-status')).toContainText('· SAVED', { timeout: 15_000 });
  const saved = await asGm(request, token, 'get', `/api/systems/${id}`);
  expect(saved.draft.items.list[0].description).toBe('You fire {@wits} beams.');
});
