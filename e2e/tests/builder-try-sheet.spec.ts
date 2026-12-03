import { test, expect, type Page } from '@playwright/test';
import { signInAsGm, openBuilder, builderPage, gmToken, asGm } from './helpers';

// TRY IT's sheet (8t2a; approved mockup docs/mockups/try-it-catch-up.html, 2026-12-02): the players' own sheet on the
// draft, every button tried on the server by the table's rules, nothing saved. A ROLL on what was typed, a class picked
// and levelled with the draft's improvement asked for, THE GM'S HAND's ADD EVERY ITEM with a pistol FIRED and its DAMAGE
// rolled, then RESET TO THE SAMPLE. Its rolls (8t2b) thrown in the players' own DICE_TRAY.EXE, the draft's own dice too,
// everything else in the TRY IT LOG.

const TRYFALL = (name: string) => ({
  format: 1, name,
  stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'might', label: 'Might' }, { id: 'wits', label: 'Wits' }] }],
  rolls: [{ id: 'check', label: 'Check', dice: [{ count: '1', sides: 20 }], add: '@this', by: ['might'] }],
  levels: { improvements: [{ id: 'knack', label: 'Knack', increase: { points: 1, most: 1, stats: 'abilities' } }] },
  choices: [{ id: 'classes', one: 'Class', many: 'Classes', levelled: true, options: [
    { id: 'soldier', label: 'Soldier', improvements: { knack: [2] }, features: [{ id: 'rally', label: 'Rally', at: 1 }] },
  ] }],
  items: {
    types: [{ id: 'weapons', label: 'WEAPONS', one: 'Weapon', columns: [{ id: 'ammo', label: 'Ammo', kind: 'count', button: 'Fire' }, { id: 'damage', label: 'DAMAGE', kind: 'damage' }] },
      { id: 'gear', label: 'GEAR', one: 'Gear', columns: [] }],
    list: [{ id: 'pistol', label: 'Pistol', type: 'weapons', values: { ammo: 6, damage: '1d6+1' } }, { id: 'rope', label: 'Rope', type: 'gear' }],
  },
  samples: { might: 3, wits: 1 },
});

/** A draft with dice of its own (6c): GOOD with ✶ faces, BAD in the danger color with ✕. */
const DICEFALL = (name: string) => ({
  format: 1, name,
  stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'grit', label: 'Grit' }] }],
  symbols: [{ id: 'hit', name: 'Hit', mark: '✶', cancels: 'miss' }, { id: 'miss', name: 'Miss', mark: '✕', cancels: 'hit' }],
  dice: [{ id: 'good', name: 'Good', faces: [{}, { s: ['hit'] }, { s: ['hit', 'hit'] }] }, { id: 'bad', name: 'Bad', color: 'danger', faces: [{}, { s: ['miss'] }] }],
  rolls: [{ id: 'push', label: 'Push', dice: [{ count: '2', die: 'good' }, { count: '1', die: 'bad' }], read: 'symbols', by: ['grit'] }],
  samples: { grit: 2 },
});

const openSystem = async (page: Page, name: string) => {
  await openBuilder(page);
  const card = page.getByTestId(/^system-/).filter({ hasText: name.toUpperCase() });
  if (!(await card.getByRole('button', { name: 'OPEN', exact: true }).isVisible())) await card.getByRole('button').first().click();
  await card.getByRole('button', { name: 'OPEN', exact: true }).click();
  await builderPage(page, 'TRY IT');
};

/** The tray's history, opened: its lines that are rolls. */
const trayLines = async (page: Page) => {
  const history = page.getByTestId('dice-history');
  if (!(await history.isVisible())) await page.getByTitle('TOGGLE_HISTORY').click();
  return history.locator('> div').filter({ hasText: 'rolled' });
};

test('TRY IT plays the players\' sheet on the draft: a ROLL, a class and its level, and back to the sample', async ({ page, request }, info) => {
  const name = `Tryfall ${info.retry + 1}`;
  const token = await gmToken(request);
  await asGm(request, token, 'post', '/api/systems', { definition: TRYFALL(name) });
  await page.setViewportSize({ width: 1440, height: 900 });
  await signInAsGm(page);
  await openSystem(page, name);

  const sheet = page.getByRole('region', { name: 'Made-up character' });
  // Typed, then rolled by the server's engine on what was typed: a d20 and the 5, thrown in the players' own tray, fixed in
  // the page under the sheet (the user, 2026-12-02).
  await expect(page.getByRole('region', { name: 'Dice tray' }).getByText('DICE_TRAY.EXE', { exact: true })).toBeVisible();
  await sheet.getByLabel('Might', { exact: true }).fill('5');
  await sheet.getByRole('button', { name: 'Roll Check' }).click();
  await expect(page.getByText('DICE_TRAY.EXE', { exact: true })).toBeVisible();
  await expect((await trayLines(page)).last()).toContainText(/Sample character: rolled Check \(Might\) \[\d+ \+ 5 = \d+\]/);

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

  // THE GM'S HAND: every item onto the gear, said in the TRY IT LOG; the pistol FIRED and its DAMAGE rolled into the tray.
  await page.getByRole('region', { name: 'The GM\'s hand' }).getByRole('button', { name: 'ADD EVERY ITEM' }).click();
  await expect(page.getByTestId('try-log')).toContainText('GAVE EVERY ITEM');
  await sheet.getByRole('button', { name: 'GEAR', exact: true }).click();
  const pistol = sheet.getByTestId('gear-line-0');
  await expect(pistol.getByRole('note', { name: 'Item 1 AMMO: 6 / 6' })).toBeVisible();
  await pistol.getByRole('button', { name: 'FIRE Item 1 AMMO' }).click();
  await expect(pistol.getByRole('note', { name: 'Item 1 AMMO: 5 / 6' })).toBeVisible();
  await pistol.getByRole('button', { name: /^Roll .*DAMAGE/ }).click();
  await expect((await trayLines(page)).last()).toContainText(/Sample character: rolled Pistol DAMAGE 1d6\+1 \[\d \+ 1 = \d+\]/);
  await expect(await trayLines(page)).toHaveCount(2);
  await expect(sheet.getByTestId('gear-line-1')).toBeVisible();

  // Nothing kept: back to the sample, no class, no gear, no rolls, an empty log.
  await page.getByRole('button', { name: 'RESET TO THE SAMPLE' }).click();
  await expect(sheet.getByTestId('gear-line-0')).toHaveCount(0);
  await expect(await trayLines(page)).toHaveCount(0);
  await expect(page.getByTestId('try-log')).toHaveCount(0);
  await sheet.getByRole('button', { name: 'CHARACTER', exact: true }).click();
  await expect(classes.getByRole('group', { name: 'Pick a Class' })).toBeVisible();
  await sheet.getByRole('button', { name: 'STATS', exact: true }).click();
  await expect(sheet.getByLabel('Might', { exact: true })).toHaveValue('3');

  // The draft itself never changed.
  const systems = await asGm(request, token, 'get', '/api/systems');
  const mine = (systems as { id: string; name: string }[]).find((s) => s.name === name)!;
  const stored = await asGm(request, token, 'get', `/api/systems/${mine.id}`);
  expect(stored.draft.samples).toEqual({ might: 3, wits: 1 });
});

test('a draft\'s own dice thrown in TRY IT\'s tray, unpublished, AS THE PLAYER and AS THE GM', async ({ page, request }, info) => {
  const name = `Dicefall Try ${info.retry + 1}`;
  const token = await gmToken(request);
  await asGm(request, token, 'post', '/api/systems', { definition: DICEFALL(name) });
  await page.setViewportSize({ width: 1440, height: 900 });
  await signInAsGm(page);
  await openSystem(page, name);

  const as = page.getByRole('group', { name: 'Try it as' });
  await expect(as.getByRole('button', { name: 'AS THE PLAYER' })).toHaveAttribute('aria-pressed', 'true');
  const sheet = page.getByRole('region', { name: 'Made-up character' });
  await sheet.getByRole('button', { name: 'Roll Push' }).click();
  // The tray's 3D scene, and the line with the draft's own faces: its dice came with the roll, never published.
  await expect(page.getByText('DICE_TRAY.EXE', { exact: true })).toBeVisible();
  await expect(page.locator('canvas').first()).toBeVisible();
  await expect((await trayLines(page)).last()).toContainText(/Sample character: rolled Push \(Grit\) \[.*Good.*Good.*Bad = /);

  // AS THE GM: rolled again, as the GM would.
  await as.getByRole('button', { name: 'AS THE GM' }).click();
  await expect(as.getByRole('button', { name: 'AS THE GM' })).toHaveAttribute('aria-pressed', 'true');
  await sheet.getByRole('button', { name: 'Roll Push' }).click();
  await expect(await trayLines(page)).toHaveCount(2);
});
