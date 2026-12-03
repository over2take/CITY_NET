import { test, expect, type Page } from '@playwright/test';
import { signInAsGm, openBuilder, builderPage, gmToken, asGm } from './helpers';

// TRY IT's sheet (8t2a; approved mockup docs/mockups/try-it-catch-up.html, 2026-12-02): the players' own sheet on the
// draft, every button tried on the server by the table's rules, nothing saved. A ROLL on what was typed, a class picked
// and levelled with the draft's improvement asked for, then RESET TO THE SAMPLE.

const TRYFALL = (name: string) => ({
  format: 1, name,
  stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'might', label: 'Might' }, { id: 'wits', label: 'Wits' }] }],
  rolls: [{ id: 'check', label: 'Check', dice: [{ count: '1', sides: 20 }], add: '@this', by: ['might'] }],
  levels: { improvements: [{ id: 'knack', label: 'Knack', increase: { points: 1, most: 1, stats: 'abilities' } }] },
  choices: [{ id: 'classes', one: 'Class', many: 'Classes', levelled: true, options: [
    { id: 'soldier', label: 'Soldier', improvements: { knack: [2] }, features: [{ id: 'rally', label: 'Rally', at: 1 }] },
  ] }],
  samples: { might: 3, wits: 1 },
});

const openSystem = async (page: Page, name: string) => {
  await openBuilder(page);
  const card = page.getByTestId(/^system-/).filter({ hasText: name.toUpperCase() });
  if (!(await card.getByRole('button', { name: 'OPEN', exact: true }).isVisible())) await card.getByRole('button').first().click();
  await card.getByRole('button', { name: 'OPEN', exact: true }).click();
  await builderPage(page, 'TRY IT');
};

test('TRY IT plays the players\' sheet on the draft: a ROLL, a class and its level, and back to the sample', async ({ page, request }, info) => {
  const name = `Tryfall ${info.retry + 1}`;
  const token = await gmToken(request);
  await asGm(request, token, 'post', '/api/systems', { definition: TRYFALL(name) });
  await page.setViewportSize({ width: 1440, height: 900 });
  await signInAsGm(page);
  await openSystem(page, name);

  const sheet = page.getByRole('region', { name: 'Made-up character' });
  // Typed, then rolled by the server's engine on what was typed: a d20 and the 5.
  await sheet.getByLabel('Might', { exact: true }).fill('5');
  await sheet.getByRole('button', { name: 'Roll Check' }).click();
  await expect(page.getByTestId('health-log')).toContainText(/Sample character rolled Check \(Might\) \[\d+ \+ 5 = \d+\]/);

  // A class picked on the CHARACTER tab, as on SHEET.EXE; levelled to 2, where the draft's improvement is asked for.
  await sheet.getByRole('button', { name: 'CHARACTER', exact: true }).click();
  const classes = sheet.getByRole('region', { name: 'Classes' });
  await classes.getByRole('group', { name: 'Pick a Class' }).getByRole('button', { name: 'SOLDIER' }).click();
  const soldier = classes.getByRole('group', { name: 'Soldier' });
  await expect(soldier.getByText('LV 1')).toBeVisible();
  await soldier.getByRole('button', { name: 'Soldier level up' }).click();
  await expect(classes.getByLabel('Level 2: SOLDIER 2')).toBeVisible();
  await expect(soldier.getByText('Knack', { exact: true })).toBeVisible();
  await expect(soldier.getByText('1 POINT TO SPEND')).toBeVisible();

  // Nothing kept: back to the sample, no class.
  await page.getByRole('button', { name: 'RESET TO THE SAMPLE' }).click();
  await expect(classes.getByRole('group', { name: 'Pick a Class' })).toBeVisible();
  await sheet.getByRole('button', { name: 'STATS', exact: true }).click();
  await expect(sheet.getByLabel('Might', { exact: true })).toHaveValue('3');

  // The draft itself never changed.
  const systems = await asGm(request, token, 'get', '/api/systems');
  const mine = (systems as { id: string; name: string }[]).find((s) => s.name === name)!;
  const stored = await asGm(request, token, 'get', `/api/systems/${mine.id}`);
  expect(stored.draft.samples).toEqual({ might: 3, wits: 1 });
});
