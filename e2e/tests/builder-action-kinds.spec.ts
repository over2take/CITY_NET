import { test, expect } from '@playwright/test';
import { signInAsGm, gmToken, runningSystem, asGm, openBuilder, builderPage } from './helpers';

// KINDS OF ACTION (approved mockup docs/mockups/actions-tab.html, section 2, 2026-12-16): the GM switches them on in the RULE LIBRARY,
// names one and adds another; WEAPONS take an ACTION, one sword two of them and a toy none, a class's feature a BONUS ACTION; and a kind
// taken off the list, asked first, is gone from what took it.
const SYSTEM = (name: string) => ({
  format: 1, name, core: { health: { model: 'pool' } },
  stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'wits', label: 'Wits' }] }],
  choices: [{ id: 'classes', one: 'Class', many: 'Classes', levelled: true, picks: 1, options: [{ id: 'fighter', label: 'Fighter', features: [{ id: 'wind', label: 'Second Wind', uses: { count: '1' } }] }] }],
  items: {
    types: [{ id: 'weapons', label: 'WEAPONS', one: 'Weapon', columns: [{ id: 'damage', label: 'DAMAGE', kind: 'damage' }] }],
    list: [{ id: 'greatsword', label: 'Greatsword', type: 'weapons' }, { id: 'toy', label: 'Toy Sword', type: 'weapons' }],
  },
});

test('the GM names the KINDS OF ACTION and says what each thing TAKES (2026-12-16)', async ({ page, request }, info) => {
  test.setTimeout(180_000);
  const name = `Turnwright${info.retry ? ` ${info.retry + 1}` : ''}`;
  const gm = await gmToken(request);
  const id = await runningSystem(request, gm, SYSTEM(name));
  const saved = async () => { await expect(page.getByTestId('save-status')).toHaveText(/· SAVED /, { timeout: 15_000 }); return asGm(request, gm, 'get', `/api/systems/${id}`); };
  await page.setViewportSize({ width: 1280, height: 800 });
  await signInAsGm(page);
  await openBuilder(page);
  const systemCard = page.getByTestId(/^system-/).filter({ hasText: name.toUpperCase() });
  await expect(systemCard).toBeVisible();
  if (!(await systemCard.getByText('OPEN NOW', { exact: true }).first().isVisible())) {
    if (!(await systemCard.getByRole('button', { name: 'OPEN', exact: true }).isVisible())) await systemCard.getByRole('button').first().click();
    await systemCard.getByRole('button', { name: 'OPEN', exact: true }).click();
  }

  // Off: a type isn't asked what it takes.
  await builderPage(page, 'ITEMS');
  const itemsTab = (tab: string) => page.getByRole('tablist', { name: 'Items' }).getByRole('tab', { name: tab, exact: true }).click();
  await itemsTab('TYPES');
  await expect(page.getByRole('switch', { name: 'Shops buy WEAPONS back' })).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'TAKES', exact: true })).toHaveCount(0);

  await builderPage(page, 'RULE LIBRARY');
  const card = page.getByRole('region', { name: 'Kinds of action' });
  await card.getByRole('switch', { name: 'Kinds of action' }).click();
  await card.getByRole('textbox', { name: 'REACTION name' }).fill('Response');
  await card.getByRole('button', { name: '+ KIND' }).click();
  await card.getByRole('textbox', { name: 'KIND 4 a turn' }).fill('0');

  await builderPage(page, 'ITEMS');
  await itemsTab('TYPES');
  await page.getByRole('combobox', { name: 'TAKES', exact: true }).selectOption('ACTION');
  await itemsTab('ITEMS');
  const open = async (item: string) => {
    const one = page.getByRole('region', { name: `${item} item` });
    if (!(await one.isVisible())) await page.getByRole('region', { name: 'Items', exact: true }).getByRole('button', { name: new RegExp(`^${item}`, 'i') }).click();
    return one;
  };
  const great = await open('Greatsword');
  await expect(great.getByRole('combobox', { name: 'TAKES', exact: true }).locator('option:checked')).toHaveText('AS ITS TYPE: ACTION');
  await great.getByRole('combobox', { name: 'TAKES', exact: true }).selectOption({ label: 'ACTION' });
  await great.getByRole('combobox', { name: 'Greatsword: how many it takes' }).selectOption('2');
  await (await open('Toy Sword')).getByRole('combobox', { name: 'TAKES', exact: true }).selectOption({ label: 'NONE' });

  await builderPage(page, 'CHOICES');
  await page.getByRole('button', { name: /^FIGHTER/ }).first().click();
  await page.getByRole('button', { name: /SECOND WIND/ }).first().click();
  await page.getByRole('combobox', { name: 'TAKES', exact: true }).selectOption('BONUS ACTION');

  const all = await saved();
  expect(all.problems).toEqual([]);
  expect(all.draft.action_kinds.list).toEqual([{ id: 'action', label: 'ACTION' }, { id: 'bonus_action', label: 'BONUS ACTION' }, { id: 'reaction', label: 'Response' }, { id: 'kind_4', label: 'KIND 4', count: '0' }]);
  expect(all.draft.items.types[0].takes).toBe('action');
  expect(all.draft.items.list.map((i: { takes?: unknown }) => i.takes)).toEqual([{ kind: 'action', count: 2 }, 'none']);
  expect(all.draft.choices[0].options[0].features[0].takes).toBe('bonus_action');

  // BONUS ACTION off the list: asked first, then gone from SECOND WIND too.
  await builderPage(page, 'RULE LIBRARY');
  await card.getByRole('button', { name: 'Delete BONUS ACTION' }).click();
  await expect(card.getByText(/Delete BONUS ACTION\? 1 thing takes it/)).toBeVisible();
  await card.getByRole('button', { name: 'DELETE', exact: true }).click();
  await expect.poll(async () => (await asGm(request, gm, 'get', `/api/systems/${id}`)).draft.action_kinds.list.length, { timeout: 20_000 }).toBe(3);
  const after = await asGm(request, gm, 'get', `/api/systems/${id}`);
  expect(after.problems).toEqual([]);
  expect(after.draft.choices[0].options[0].features[0]).not.toHaveProperty('takes');
});
