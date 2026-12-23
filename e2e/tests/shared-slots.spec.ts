import { test, expect } from '@playwright/test';
import { signInAsGm, signInAsPlayer, gmToken, runningSystem, approvedPlayer, asGm, openBuilder, builderPage, sheetTab } from './helpers';

// SHARED SPELL SLOTS (approved mockup docs/mockups/shared-slots.html, 2026-12-16, all A): the GM switches the rule on in the RULE LIBRARY and
// changes a number of its table, and sets a class to count HALF on its CASTING POOL; then, at the table, a Mage 3 / Priest 2 with a slot
// spent as a Mage has one set of slots, that one still spent, each class's HIT on it, and casts from its 3rd-level slot.

const pool = (id: string, hit: string) => ({ name: `${id.toUpperCase()} SLOTS`, shape: 'level', levels: { 1: '2' }, refill: { rests: ['long_rest'] }, hit });
const SYSTEM = (name: string, more: object = {}) => ({
  format: 1, name, core: { health: { model: 'pool' } },
  stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'wits', label: 'Wits' }] }],
  choices: [{ id: 'classes', one: 'Class', many: 'Classes', levelled: true, again: true, picks: 2, options: [
    { id: 'mage', label: 'Mage', features: [{ id: 'arcana', label: 'Arcana', pool: pool('mage', '1d20 + 5') }] },
    { id: 'priest', label: 'Priest', features: [{ id: 'prayers', label: 'Prayers', pool: pool('priest', '1d20 + 3') }] },
  ] }],
  items: {
    types: [{ id: 'spells', label: 'SPELLS', one: 'Spell', cast: 'pools', columns: [{ id: 'level', label: 'LEVEL', kind: 'number' }, { id: 'classes', label: 'CLASSES', kind: 'classes' }] }],
    list: [{ id: 'dart', label: 'Frost Dart', type: 'spells', values: { level: 1, classes: ['mage'] } }],
  },
  ...more,
});

test('the GM switches on SHARED SPELL SLOTS, changes its table and how much a class counts (2026-12-16)', async ({ page, request }, info) => {
  test.setTimeout(180_000);
  const again = info.retry ? ` ${info.retry + 1}` : '';
  const name = `Braidrule${again}`;
  const gm = await gmToken(request);
  const id = await runningSystem(request, gm, SYSTEM(name));
  await page.setViewportSize({ width: 1280, height: 800 });
  await signInAsGm(page);
  await openBuilder(page);
  const systemCard = page.getByTestId(/^system-/).filter({ hasText: name.toUpperCase() });
  await expect(systemCard).toBeVisible();
  if (!(await systemCard.getByText('OPEN NOW', { exact: true }).first().isVisible())) {
    if (!(await systemCard.getByRole('button', { name: 'OPEN', exact: true }).isVisible())) await systemCard.getByRole('button').first().click();
    await systemCard.getByRole('button', { name: 'OPEN', exact: true }).click();
  }
  await builderPage(page, 'RULE LIBRARY');
  const card = page.getByRole('region', { name: 'Shared spell slots' });
  await card.getByRole('switch', { name: 'Shared spell slots' }).click();
  await expect(card.getByRole('status', { name: 'Who shares' })).toContainText('Sharing: MAGE, PRIEST.');
  await expect(card.getByRole('textbox', { name: 'Casting level 5, 3RD' })).toHaveValue('2');
  await card.getByRole('textbox', { name: 'Casting level 1, 1ST' }).fill('3');

  await builderPage(page, 'CHOICES');
  await page.getByRole('button', { name: /^PRIEST/ }).first().click();
  await page.getByRole('button', { name: /PRAYERS/ }).first().click();
  await page.getByRole('group', { name: 'Shares' }).getByRole('button', { name: 'HALF', exact: true }).click();
  await expect(page.getByTestId('save-status')).toHaveText(/· SAVED /, { timeout: 15_000 });
  const saved = await asGm(request, gm, 'get', `/api/systems/${id}`);
  expect(saved.problems).toEqual([]);
  expect(saved.draft.shared_slots.slots.slice(0, 2)).toEqual([[3], [3]]);
  expect(saved.draft.choices[0].options[1].features[0].pool.shares).toBe('half');
});

test('a Mage takes a level of Priest: one set of slots, what was spent still spent, and a cast from it (2026-12-16)', async ({ browser, request }, info) => {
  test.setTimeout(180_000);
  const again = info.retry ? `_${info.retry + 1}` : '';
  const gm = await gmToken(request);
  await runningSystem(request, gm, SYSTEM(`Braidfall${again}`, { shared_slots: {} }));
  const player = { username: `e2e_braider${again}`, password: 'e2e-player-password' };
  await approvedPlayer(request, gm, player);
  const context = await browser.newContext({ baseURL: info.project.use.baseURL, viewport: { width: 1280, height: 800 } });
  const mine = await context.newPage();
  await signInAsPlayer(mine, player);
  await mine.getByRole('button', { name: 'CHARACTER_CONTROLS', exact: true }).click();
  await mine.getByRole('button', { name: 'CHARACTER_SHEET', exact: true }).click();
  await expect.poll(async () => (await request.get(`/api/sheets/user/${player.username}`, { headers: { Authorization: `Bearer ${gm}` } })).ok(), { timeout: 15_000 }).toBe(true);
  await asGm(request, gm, 'put', `/api/sheets/user/${player.username}`, { fields: {
    _choices: { classes: [{ option: 'mage', level: 3 }] }, inventory: JSON.stringify([{ name: 'Frost Dart', qty: 1, enc: '', bundled: false, carry: 'readied', location: '', type: 'spells' }]),
  } });
  const spent = async () => ((await asGm(request, gm, 'get', `/api/sheets/user/${player.username}`)).data._worked?.pools ?? [])
    .map((p: { name: string; levels: { max: number; spent: number }[] }) => `${p.name} ${p.levels.map((l) => `${l.spent}/${l.max}`).join(' ')}`);

  // One class: its own two slots, one spent.
  await sheetTab(mine, 'ACTIONS');
  await mine.getByRole('group', { name: 'MAGE SLOTS pool' }).getByRole('button', { name: / slot 1$/ }).click({ timeout: 15_000 });
  await expect.poll(spent, { timeout: 15_000 }).toEqual(['MAGE SLOTS 1/2']);

  // A Priest too, to level 2: row 5 of the table, that slot still spent, both classes' HIT on the one line.
  await sheetTab(mine, 'CHARACTER');
  await mine.getByRole('group', { name: 'Pick a Class' }).getByRole('button', { name: 'PRIEST' }).click();
  await expect.poll(spent, { timeout: 15_000 }).toEqual(['SPELL SLOTS 1/4 0/3']);
  await mine.getByRole('group', { name: 'Priest', exact: true }).getByRole('button', { name: 'Priest level up' }).click();
  await expect.poll(spent, { timeout: 15_000 }).toEqual(['SPELL SLOTS 1/4 0/3 0/2']);
  await sheetTab(mine, 'ACTIONS');
  const line = mine.getByRole('group', { name: 'SPELL SLOTS pool' });
  await expect(line).toContainText('MAGE HIT +5 / PRIEST HIT +3');
  await expect(mine.getByRole('group', { name: 'MAGE SLOTS pool' })).toHaveCount(0);

  // CAST, paid from a 3rd-level slot neither class has alone.
  await mine.getByRole('button', { name: /^CAST/ }).first().click();
  await mine.getByRole('button', { name: /SPELL SLOTS · 3RD \(2 LEFT\)/ }).click();
  await expect.poll(spent, { timeout: 15_000 }).toEqual(['SPELL SLOTS 1/4 0/3 1/2']);
  await context.close();
});
