import { test, expect } from '@playwright/test';
import { signInAsGm, openBuilder, builderPage, gmToken, asGm, runningSystem, sheetTab, clearMap, openNpc } from './helpers';

// A weapon's HIT that is a skill's own roll, and HOW MUCH IT HIT BY in its DAMAGE (approved mockup docs/mockups/weapon-rolls.html, all A,
// 2026-12-29). In the builder, by clicks: A SKILL'S ROLL for a Pistol, WITH another stat and PLUS 1, said in words; how much it hit by added to
// its DAMAGE; saved as made. At the table, on an NPC's sheet: HIT asks in the skill's own box, answers the attack on the map, and its DAMAGE is
// what it hit by.

const STATS = [
  { id: 'abilities', label: 'ABILITIES', stats: [{ id: 'reflex', label: 'Reflex' }, { id: 'dexterity', label: 'Dexterity' }] },
  { id: 'skills', label: 'SKILLS', stats: [{ id: 'handgun', label: 'Handgun', tie: 'reflex' }] },
];
const ROLL = { id: 'check', label: 'Check', by: ['handgun'], dice: [{ count: '1', sides: 10 }], add: '@this + @tie', changes: [{ id: 'aimed', label: 'Aimed', add: '5' }] };
const items = (hit: string, damage: string) => ({
  types: [{ id: 'weapons', label: 'WEAPONS', one: 'Weapon', columns: [{ id: 'hit', label: 'HIT', kind: 'dice' }, { id: 'damage', label: 'DAMAGE', kind: 'damage' }] }],
  list: [{ id: 'pistol', label: 'Pistol', type: 'weapons', values: { hit, damage } }],
});

test('a weapon that hits with a skill\'s roll, and does more the more it hits by: made by clicks, saved as made', async ({ page, request }, info) => {
  test.setTimeout(120_000);
  const name = `Marksreach${info.retry ? ` ${info.retry + 1}` : ''}`;
  const gm = await gmToken(request);
  const { id } = await asGm(request, gm, 'post', '/api/systems', { definition: { format: 1, name, stats: STATS, rolls: [ROLL], items: items('1d20 + 2', '1d6'), samples: { reflex: 8, dexterity: 5, handgun: 6 } } });
  await signInAsGm(page);
  await openBuilder(page);
  const card = page.getByTestId(/^system-/).filter({ hasText: name.toUpperCase() });
  if (!(await card.getByRole('button', { name: 'OPEN', exact: true }).isVisible())) await card.getByRole('button').first().click();
  await card.getByRole('button', { name: 'OPEN', exact: true }).click();
  await builderPage(page, 'ITEMS');
  await page.getByRole('tablist', { name: 'Items' }).getByRole('tab', { name: 'ITEMS', exact: true }).click();
  const pistol = page.getByRole('region', { name: 'Pistol item' });
  if (!(await pistol.isVisible())) await page.getByRole('region', { name: 'Items', exact: true }).getByRole('button', { name: /^PISTOL/i }).click();
  await expect(pistol.getByRole('textbox', { name: 'Pistol HIT', exact: true })).toHaveValue('1d20 + 2');
  await pistol.getByRole('button', { name: 'A SKILL\'S ROLL' }).click();
  const says = pistol.getByRole('status', { name: 'Pistol HIT in words' });
  await expect(says).toHaveText('For example, a character with HANDGUN 6 and REFLEX 8 rolls 1d10 + 14 to hit. Everything else is as HANDGUN\'s own ROLL does it: its changes, picked as you roll.');
  await pistol.getByRole('combobox', { name: 'Pistol HIT with which stat' }).selectOption({ label: 'DEXTERITY' });
  await pistol.getByLabel('Pistol HIT plus').fill('1');
  await expect(says).toContainText('HANDGUN 6 and DEXTERITY 5 rolls 1d10 + 12 to hit.');
  await pistol.getByRole('button', { name: 'Add how much it hit by to Pistol DAMAGE' }).click();
  await expect(page.getByTestId('save-status')).toHaveText(/· SAVED /, { timeout: 15_000 });
  const saved = await asGm(request, gm, 'get', `/api/systems/${id}`);
  expect(saved.problems).toEqual([]);
  expect(saved.draft.items.list[0].values).toEqual({ hit: 'roll handgun with dexterity + 1', damage: '1d6 + @hit_by' });
});

test('at the table: HIT asks in the skill\'s own box, answers the attack on the map, and its DAMAGE is what it hit by', async ({ page, request }, info) => {
  test.setTimeout(90_000);
  const again = info.retry ? `_${info.retry + 1}` : '';
  const gm = await gmToken(request);
  await clearMap(request, gm);
  await runningSystem(request, gm, { format: 1, name: `Overwin${again}`, core: { health: { model: 'pool' } }, stats: STATS, rolls: [ROLL], items: items('roll handgun', '@hit_by + 2') });
  const [duelist, dummy] = [`Duelist Ow${again}`, `Dummy Ow${again}`];
  const token = async (name: string, x: number, sheetData?: object) => {
    const shape = { name, description: 'An NPC', shape: 'friendly_rhombus', x, y: 0, z: 0, width: 1, height: 1, depth: 1 };
    const id = (await asGm(request, gm, 'post', '/api/locations', { ...shape, hp_current: 60, hp_max: 60, hp_temp: 0 })).data[0].id as number;
    await asGm(request, gm, 'put', `/api/locations/${id}`, { ...shape, melee_ac: 12, ranged_ac: 12 });
    if (!sheetData) return;
    const sheet = await asGm(request, gm, 'post', '/api/sheets/npcs', { npc_label: name, data: { name, ...sheetData } });
    await asGm(request, gm, 'post', `/api/sheets/npcs/${sheet.id}/link`, { location_id: id });
  };
  await token(duelist, -20, { reflex: 8, dexterity: 5, handgun: 6, inventory: JSON.stringify([{ name: 'Pistol', qty: 1, enc: '', bundled: false, carry: 'readied', location: '' }]) });
  await token(dummy, 20);
  await page.setViewportSize({ width: 1280, height: 900 });
  await signInAsGm(page);
  await openNpc(page, dummy);
  await page.getByRole('button', { name: '⚔ ATTACK', exact: true }).click();
  await expect(page.getByText(/AWAITING_ROLL/).first()).toBeVisible({ timeout: 15_000 });
  if (!(await page.getByRole('button', { name: 'One more d20', exact: true }).isVisible())) await page.getByRole('button', { name: 'DICE_ROLLER', exact: true }).click();
  await page.getByLabel('Attack as', { exact: true }).selectOption({ label: duelist.toUpperCase() });
  await page.locator('.win95-window').filter({ hasText: `ID.EXE · ${dummy}` }).locator('.win95-close-btn', { hasText: '×' }).first().click();
  await openNpc(page, duelist);
  await page.getByRole('button', { name: 'OPEN_SHEET', exact: true }).click();
  const acts = page.getByTestId('actions-tab');
  await sheetTab(page, 'ACTIONS');
  const hit = acts.getByRole('button', { name: 'Roll Pistol HIT' });
  await expect(hit).toHaveText('1d10+14');
  await expect(acts.getByRole('button', { name: 'Roll Pistol DAMAGE' })).toHaveText('2 + HIT BY');
  await hit.click();
  const box = page.getByRole('dialog', { name: 'Roll Pistol HIT · Handgun' });
  await box.getByRole('switch', { name: 'AIMED' }).click();
  await box.getByRole('button', { name: 'ROLL', exact: true }).click();
  await expect(page.getByText('DICE_TRAY.EXE', { exact: true })).toBeVisible({ timeout: 15_000 });
  if (!(await page.getByTestId('dice-history').isVisible())) await page.getByTitle('TOGGLE_HISTORY').click();
  const lines = page.getByTestId('dice-history').locator('> div');
  // 1d10 + 14 and 5 more, against 12: what it hit by is the total less 12, and the DAMAGE 2 more than that.
  const landed = lines.filter({ hasText: /Pistol HIT \(HANDGUN\).*HIT · BY \d+/ }).last();
  await expect(landed).toBeVisible({ timeout: 15_000 });
  const by = Number(/HIT · BY (\d+)/.exec((await landed.textContent())!)![1]);
  expect(by).toBeGreaterThanOrEqual(8);
  // The sheet back over the tray that opened on it.
  await page.locator('.win95-window').filter({ hasText: 'NPC_SHEET.EXE' }).getByText(/^NPC_SHEET\.EXE/).click();
  await acts.getByRole('button', { name: 'Roll Pistol DAMAGE' }).click();
  await expect(lines.filter({ hasText: new RegExp(`Pistol DAMAGE \\(HIT BY ${by}\\).*= ${by + 2}\\]`) }).last()).toBeVisible({ timeout: 15_000 });
});
