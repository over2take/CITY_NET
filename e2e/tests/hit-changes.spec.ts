import { test, expect } from '@playwright/test';
import { signInAsGm, openBuilder, builderPage, gmToken, asGm, runningSystem, sheetTab, clearMap, openNpc } from './helpers';

// Attacks and conditions (approved mockup docs/mockups/spells-attacks-rerolls.html, parts 9 to 12, 2026-12-29). In the builder, by clicks:
// a roll ROLLED BY HIT, POISONED TURNS ON the change that keeps the lowest, PRONE gives whoever attacks it the highest, and SURPRISED is
// critical ONLY FROM an Ambusher. At the table, on an Ogre whose token is SLOWED and POISONED: its sheet at half the pace, WORSE lit beside
// HIT and why; aimed at a PRONE Scarecrow, the two cancel; BETTER pressed instead, the HIT throws two dice, and nothing of it is kept.

const STATS = [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'might', label: 'Might' }] }];
const CHANGES = [{ id: 'better', label: 'Better', extra: { dice: 1, keep: 'highest' } }, { id: 'worse', label: 'Worse', extra: { dice: 1, keep: 'lowest' } }];
const ROLL = { id: 'swing', label: 'Swing', dice: [{ count: '1', sides: 20 }], changes: CHANGES };
const ITEMS = {
  types: [{ id: 'weapons', label: 'WEAPONS', one: 'Weapon', columns: [{ id: 'hit', label: 'HIT', kind: 'dice' }, { id: 'damage', label: 'DAMAGE', kind: 'damage' }] }],
  list: [{ id: 'maul', label: 'Maul', type: 'weapons', values: { hit: '1d20', damage: '5' } }],
};

test('a roll ROLLED BY HIT, and what a condition TURNS ON, gives ON THEM and is critical ONLY FROM: made by clicks, saved as made', async ({ page, request }, info) => {
  test.setTimeout(180_000);
  const name = `Swayfield${info.retry ? ` ${info.retry + 1}` : ''}`;
  const gm = await gmToken(request);
  const id = await runningSystem(request, gm, { format: 1, name, core: { health: { model: 'pool' } }, stats: STATS, items: ITEMS, rolls: [ROLL], damage: { critical: { is: 'face' } },
    choices: [{ id: 'paths', one: 'Path', many: 'Paths', options: [{ id: 'stalker', label: 'Stalker', features: [{ id: 'ambusher', label: 'Ambusher' }] }] }] });
  await page.setViewportSize({ width: 1280, height: 800 });
  await signInAsGm(page);
  await openBuilder(page);
  const card = page.getByTestId(/^system-/).filter({ hasText: name.toUpperCase() });
  await expect(card).toBeVisible();
  if (!(await card.getByText('OPEN NOW', { exact: true }).first().isVisible())) {
    if (!(await card.getByRole('button', { name: 'OPEN', exact: true }).isVisible())) await card.getByRole('button').first().click();
    await card.getByRole('button', { name: 'OPEN', exact: true }).click();
  }
  await builderPage(page, 'STATS & RULES');
  // FORMS or GRAPH is the GM's own, kept from whatever journey was here before.
  await page.getByRole('button', { name: 'FORMS', exact: true }).click();
  await page.getByRole('tab', { name: 'ROLLS' }).click();
  await page.getByRole('checkbox', { name: /HIT, ON EVERY WEAPON AND SPELL/ }).click();

  await builderPage(page, 'CONDITIONS');
  const conditions = page.getByRole('list', { name: 'Conditions' });
  await conditions.getByRole('button', { name: /^Poisoned/i }).click();
  const turns = page.getByRole('group', { name: 'Turns on', exact: true });
  await turns.getByRole('button', { name: '+ CHANGE' }).click();
  await turns.getByRole('combobox', { name: 'Turns on 1 change' }).selectOption({ label: 'WORSE' });
  await conditions.getByRole('button', { name: /^Prone/i }).click();
  const them = page.getByRole('group', { name: 'On them', exact: true });
  await them.getByRole('button', { name: '+ CHANGE' }).click();
  await them.getByRole('combobox', { name: 'On them 1 attacks' }).selectOption('melee');
  await conditions.getByRole('button', { name: /^Stunned/i }).click();
  await page.getByRole('group', { name: 'A hit on somebody Stunned' }).getByRole('button', { name: 'ANY IS CRITICAL' }).click();
  const from = page.getByRole('group', { name: 'Only from', exact: true });
  await from.getByRole('button', { name: '+ FEATURE' }).click();
  await from.getByRole('searchbox', { name: 'Find a feature' }).fill('ambu');
  await from.getByRole('button', { name: 'AMBUSHER' }).click();

  await expect(page.getByTestId('save-status')).toHaveText(/· SAVED /, { timeout: 15_000 });
  const saved = await asGm(request, gm, 'get', `/api/systems/${id}`);
  expect(saved.problems).toEqual([]);
  expect(saved.draft.rolls[0].hits).toBe(true);
  expect(saved.draft.conditions).toEqual({ poisoned: { turns_on: [{ change: 'worse', rolls: ['swing'] }] }, prone: { on_them: [{ change: 'better', way: 'melee' }] },
    stunned: { critical: 'any', critical_from: ['ambusher'] } });
});

test('beside an NPC\'s HIT at the table: what its token\'s conditions and its target\'s pick, theirs to change, and its sheet slowed', async ({ page, request }, info) => {
  test.setTimeout(180_000);
  const again = info.retry ? `_${info.retry + 1}` : '';
  const gm = await gmToken(request);
  await clearMap(request, gm);
  await runningSystem(request, gm, {
    format: 1, name: `Leanwold${again}`, core: { health: { model: 'pool' } }, stats: STATS, items: ITEMS, rolls: [{ ...ROLL, hits: true }], derived: [{ id: 'pace', label: 'Pace', formula: '30' }],
    conditions: { slowed: { name: 'Slowed', applied: true, modifiers: [{ target: 'pace', way: 'times', amount: 0.5 }] }, poisoned: { turns_on: [{ change: 'worse', rolls: ['swing'] }] }, prone: { on_them: [{ change: 'better', way: 'melee' }] } },
  });
  const [ogre, scarecrow] = [`Ogre Lean${again}`, `Scarecrow Lean${again}`];
  const token = async (name: string, x: number, conditions: string[], sheetData?: object) => {
    const shape = { name, description: 'An NPC', shape: 'friendly_rhombus', x, y: 0, z: 0, width: 1, height: 1, depth: 1 };
    const id = (await asGm(request, gm, 'post', '/api/locations', { ...shape, hp_current: 20, hp_max: 20, hp_temp: 0 })).data[0].id as number;
    await asGm(request, gm, 'put', `/api/locations/${id}`, { ...shape, melee_ac: 0, ranged_ac: 0 });
    if (sheetData) {
      const sheet = await asGm(request, gm, 'post', '/api/sheets/npcs', { npc_label: name, data: { name, ...sheetData } });
      await asGm(request, gm, 'post', `/api/sheets/npcs/${sheet.id}/link`, { location_id: id });
    }
    await asGm(request, gm, 'put', `/api/locations/${id}/conditions`, { conditions: conditions.map((c) => ({ id: c })) });
    return id;
  };
  await token(ogre, -20, ['slowed', 'poisoned'], { inventory: JSON.stringify([{ name: 'Maul', qty: 1, enc: '', bundled: false, carry: 'readied', location: '' }]) });
  await token(scarecrow, 20, ['prone']);
  await page.setViewportSize({ width: 1280, height: 900 });
  await signInAsGm(page);
  const close = async (title: string) => { await page.locator('.win95-window').filter({ hasText: title }).locator('.win95-close-btn', { hasText: '×' }).first().click(); };

  // Its sheet: half the pace, WORSE lit, and why.
  await openNpc(page, ogre);
  await page.getByRole('button', { name: 'OPEN_SHEET', exact: true }).click();
  const acts = page.getByTestId('actions-tab');
  await sheetTab(page, 'ACTIONS');
  const beside = acts.getByRole('group', { name: 'How Maul rolls' });
  const says = acts.getByRole('note', { name: 'Maul\'s HIT' });
  await expect(beside.getByRole('button', { name: 'WORSE' })).toHaveAttribute('aria-pressed', 'true');
  await expect(says).toHaveText('WORSE: POISONED. Press it to turn it off.');
  await sheetTab(page, 'STATS');
  await expect(page.getByLabel('Pace', { exact: true }).first()).toHaveValue('15');
  const sheet = page.locator('.win95-window').filter({ hasText: 'NPC_SHEET.EXE' });
  await sheet.locator('.win95-close-btn', { hasText: '×' }).first().click();
  await close(`ID.EXE · ${ogre}`);

  // Aimed at somebody PRONE, as the Ogre: the two cancel.
  await openNpc(page, scarecrow);
  await page.getByRole('button', { name: '⚔ ATTACK', exact: true }).click();
  await expect(page.getByText(/AWAITING_ROLL/).first()).toBeVisible({ timeout: 15_000 });
  if (!(await page.getByRole('button', { name: 'One more d20', exact: true }).isVisible())) await page.getByRole('button', { name: 'DICE_ROLLER', exact: true }).click();
  await page.getByLabel('Attack as', { exact: true }).selectOption({ label: ogre.toUpperCase() });
  await close(`ID.EXE · ${scarecrow}`);
  await openNpc(page, ogre);
  await page.getByRole('button', { name: 'OPEN_SHEET', exact: true }).click();
  await sheetTab(page, 'ACTIONS');
  await expect(says).toHaveText('WORSE: POISONED · BETTER: PRONE. They cancel to a straight roll.');
  await beside.getByRole('button', { name: 'BETTER' }).click();
  await expect(says).toHaveText('WORSE: POISONED · BETTER: PRONE. You picked BETTER.');
  await acts.getByRole('button', { name: 'Roll Maul HIT' }).click();
  const tray = page.getByText('DICE_TRAY.EXE', { exact: true });
  await expect(tray).toBeVisible({ timeout: 15_000 });
  const toggle = page.getByTitle('TOGGLE_HISTORY');
  if (!(await page.getByTestId('dice-history').isVisible())) await toggle.click();
  await expect(page.getByTestId('dice-history').locator('> div').filter({ hasText: /Maul HIT \(Better\) .*dropped/ }).last()).toBeVisible({ timeout: 15_000 });
  // Used once: back to what the conditions say, now the attack is answered and nobody PRONE is aimed at.
  await expect(says).toHaveText('WORSE: POISONED. Press it to turn it off.');
});
