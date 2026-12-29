import { test, expect, type APIRequestContext, type Page } from '@playwright/test';
import { signInAsGm, openBuilder, builderPage, gmToken, asGm, runningSystem, sheetTab, clearMap, openNpc } from './helpers';

// Critical hits (approved mockup docs/mockups/hits-and-defense.html, section 1, 2026-12-28). In the builder, by clicks: A FACE, 19,
// DOUBLE THE TOTAL, ALWAYS MISSES, and one weapon's own 18, saved as made. At the table, in a game where every face is critical and its
// damage doubled: the GM's Ogre hits the Scarecrow with a d20, the map and the log say CRITICAL, and its DAMAGE of 5 takes 10, once.

const WEAPONS = (values: object) => ({
  types: [{ id: 'weapons', label: 'WEAPONS', one: 'Weapon', columns: [{ id: 'hit', label: 'HIT', kind: 'dice' }, { id: 'damage', label: 'DAMAGE', kind: 'damage' }] }],
  list: [{ id: 'axe', label: 'Greataxe', type: 'weapons', values }],
});
// Since 2026-12-29 also: two dice more for a melee one, criticals only with a house rule, and a condition whose hits are critical; at the
// table, a hit on somebody HELD critical with a face that never is, its dice and one more, and none once the house rule is off.

const STATS = [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'might', label: 'Might' }] }];

test('CRITICAL HITS on DAMAGE TYPES, and a weapon\'s own on ITEMS: made by clicks, saved as made', async ({ page, request }, info) => {
  test.setTimeout(180_000);
  const name = `Keenfall${info.retry ? ` ${info.retry + 1}` : ''}`;
  const gm = await gmToken(request);
  const id = await runningSystem(request, gm, { format: 1, name, core: { health: { model: 'pool' } }, stats: STATS, items: WEAPONS({ hit: '1d20', damage: '1d12' }), house_rules: [{ id: 'crits', name: 'CRITS', starts: true }] });
  await page.setViewportSize({ width: 1280, height: 800 });
  await signInAsGm(page);
  await openBuilder(page);
  const card = page.getByTestId(/^system-/).filter({ hasText: name.toUpperCase() });
  await expect(card).toBeVisible();
  if (!(await card.getByText('OPEN NOW', { exact: true }).first().isVisible())) {
    if (!(await card.getByRole('button', { name: 'OPEN', exact: true }).isVisible())) await card.getByRole('button').first().click();
    await card.getByRole('button', { name: 'OPEN', exact: true }).click();
  }
  await builderPage(page, 'DAMAGE TYPES');
  const panel = page.getByRole('region', { name: 'Critical hits' });
  const words = panel.getByRole('status', { name: 'Critical hits in words' });
  await expect(words).toHaveText('No criticals.');
  await panel.getByRole('button', { name: 'A FACE' }).click();
  await panel.getByRole('textbox', { name: 'Critical on this face or higher' }).fill('19');
  await panel.getByRole('combobox', { name: 'IT DOES' }).selectOption({ label: 'DOUBLE THE TOTAL' });
  await panel.getByRole('button', { name: 'ALWAYS MISSES' }).click();
  await expect(words).toHaveText('A hit whose die shows 19 or higher is critical: its damage is doubled, the dice and what is added. Its lowest always misses.');

  await panel.getByRole('textbox', { name: 'How many more of its first die' }).fill('2');
  await panel.getByRole('group', { name: 'More dice for' }).getByRole('button', { name: 'MELEE' }).click();
  await panel.getByRole('combobox', { name: 'ONLY WITH', exact: true }).selectOption({ label: 'CRITS' });

  await builderPage(page, 'CONDITIONS');
  await page.getByRole('list', { name: 'Conditions' }).getByRole('button', { name: /^Unconscious/i }).click();
  await page.getByRole('group', { name: 'A hit on somebody Unconscious' }).getByRole('button', { name: 'MELEE IS CRITICAL' }).click();

  await builderPage(page, 'ITEMS');
  await page.getByRole('tab', { name: 'ITEMS' }).click();
  await page.getByRole('region', { name: 'Items' }).getByRole('button', { name: /^Greataxe/i }).click();
  await page.getByRole('textbox', { name: 'Greataxe critical on' }).fill('18');

  await expect(page.getByTestId('save-status')).toHaveText(/· SAVED /, { timeout: 15_000 });
  const saved = await asGm(request, gm, 'get', `/api/systems/${id}`);
  expect(saved.problems).toEqual([]);
  expect(saved.draft.damage).toEqual({ critical: { is: 'face', at: '19', does: 'total', lowest: 'misses', more: '2', more_for: 'melee', only_with: 'crits' } });
  expect(saved.draft.conditions).toEqual({ unconscious: { critical: 'melee' } });
  expect(saved.draft.items.list[0].critical).toBe('18');
});

/** The GM's Ogre, with a Greataxe, and a Scarecrow to hit, in the game running: how each is swung at and hurt, as the GM's window does it. */
const duel = async (page: Page, request: APIRequestContext, gm: string, tag: string) => {
  await asGm(request, gm, 'post', '/api/settings', { key: 'apply_damage', value: '' });
  const [ogre, scarecrow] = [`Ogre ${tag}`, `Scarecrow ${tag}`];
  const token = async (name: string, x: number, sheetData?: object) => {
    const shape = { name, description: 'An NPC', shape: 'friendly_rhombus', x, y: 0, z: 0, width: 1, height: 1, depth: 1 };
    const id = (await asGm(request, gm, 'post', '/api/locations', { ...shape, hp_current: 20, hp_max: 20, hp_temp: 0 })).data[0].id as number;
    await asGm(request, gm, 'put', `/api/locations/${id}`, { ...shape, melee_ac: 0, ranged_ac: 0 });
    if (sheetData) {
      const sheet = await asGm(request, gm, 'post', '/api/sheets/npcs', { npc_label: name, data: { name, ...sheetData } });
      await asGm(request, gm, 'post', `/api/sheets/npcs/${sheet.id}/link`, { location_id: id });
    }
    return id;
  };
  await token(ogre, -20, { inventory: JSON.stringify([{ name: 'Greataxe', qty: 1, enc: '', bundled: false, carry: 'readied', location: '' }]) });
  const target = await token(scarecrow, 20);
  const hp = async () => (await asGm(request, gm, 'get', '/api/locations') as { id: number; hp_current: number }[]).find((l) => l.id === target)?.hp_current;
  const close = async (title: string) => { await page.locator('.win95-window').filter({ hasText: title }).locator('.win95-close-btn', { hasText: '×' }).first().click(); };
  const tray = page.getByText('DICE_TRAY.EXE', { exact: true });
  const trayDone = async () => { await expect(tray).toBeVisible({ timeout: 15_000 }); await page.keyboard.press('Escape'); await expect(tray).toBeHidden(); };

  /** The Scarecrow attacked as the Ogre, by a d20 from DICE_ROLLER. */
  const swing = async () => {
    await openNpc(page, scarecrow);
    await page.getByRole('button', { name: '⚔ ATTACK', exact: true }).click();
    await expect(page.getByText(/AWAITING_ROLL/).first()).toBeVisible({ timeout: 15_000 });
    const d20 = page.getByRole('button', { name: 'One more d20', exact: true });
    if (!(await d20.isVisible())) await page.getByRole('button', { name: 'DICE_ROLLER', exact: true }).click();
    await page.getByLabel('Attack as', { exact: true }).selectOption({ label: ogre.toUpperCase() });
    await d20.click();
    await page.getByRole('button', { name: /ROLL DICE/ }).click();
    await trayDone();
  };
  /** The windows a swing leaves, closed. */
  const cleared = async () => {
    await close(`ID.EXE · ${scarecrow}`);
    await page.getByRole('button', { name: 'DICE_ROLLER', exact: true }).click();
    await expect(page.getByRole('button', { name: 'One more d20', exact: true })).toBeHidden();
  };
  /** The DAMAGE button on the Ogre's sheet. */
  const damageButton = async () => {
    await openNpc(page, ogre);
    await page.getByRole('button', { name: 'OPEN_SHEET', exact: true }).click();
    await sheetTab(page, 'ACTIONS');
    return page.getByTestId('actions-tab').getByRole('button', { name: /^Roll .* DAMAGE$/ });
  };
  /** The Ogre's lines in the log. */
  const history = async () => {
    const trayButton = page.getByRole('button', { name: 'DICE_TRAY.exe', exact: true });
    if (!(await trayButton.isVisible())) await page.getByRole('button', { name: 'DICE_ROLLER', exact: true }).click();
    const toggle = page.getByTitle('TOGGLE_HISTORY');
    await expect(async () => {
      if (!(await toggle.isVisible())) await trayButton.click();
      await expect(toggle).toBeVisible({ timeout: 2_000 });
    }).toPass({ timeout: 15_000 });
    if (!(await page.getByTestId('dice-history').isVisible())) await toggle.click();
    return page.getByTestId('dice-history').locator('> div').filter({ hasText: `${ogre}` });
  };
  return { scarecrow, target, hp, trayDone, swing, cleared, damageButton, history };
};

test('a critical at the table: the d20 says CRITICAL, and the DAMAGE after it is doubled, once', async ({ page, request }, info) => {
  test.setTimeout(180_000);
  const again = info.retry ? `_${info.retry + 1}` : '';
  const gm = await gmToken(request);
  await clearMap(request, gm);
  await runningSystem(request, gm, {
    format: 1, name: `Keenstrike${again}`, core: { health: { model: 'pool' } }, stats: STATS, items: WEAPONS({ damage: '5' }),
    damage: { apply: 'auto', critical: { is: 'face', at: '1', does: 'total' } },
  });
  const d = await duel(page, request, gm, `Keen${again}`);
  await page.setViewportSize({ width: 1280, height: 900 });
  await signInAsGm(page);
  await d.swing();
  // On the map, once the blow lands: CRITICAL in its box over the Scarecrow.
  await page.getByTestId('token-says').filter({ hasText: 'CRITICAL' }).waitFor({ timeout: 20_000 });
  await d.cleared();

  // The Ogre's Greataxe, 5: doubled to 10; rolled again, with no hit waiting, only 5 and off nobody.
  const damage = await d.damageButton();
  await damage.click();
  await d.trayDone();
  await expect.poll(d.hp, { timeout: 15_000 }).toBe(10);
  await damage.click();
  await d.trayDone();
  const history = await d.history();
  await expect(history.filter({ hasText: `→ ${d.scarecrow.toUpperCase()} · VS AC 0 · CRITICAL` })).toHaveCount(1);
  await expect(history.filter({ hasText: /rolled Greataxe CRITICAL DAMAGE \(DOUBLED\).*TAKES 10/ })).toHaveCount(1);
  await expect(history.filter({ hasText: /rolled Greataxe DAMAGE/ })).toHaveCount(1);
  expect(await d.hp()).toBe(10);
});

test('a hit critical for what its target has on: its dice twice and one more; and a plain hit once the house rule is off', async ({ page, request }, info) => {
  test.setTimeout(180_000);
  const again = info.retry ? `_${info.retry + 1}` : '';
  const gm = await gmToken(request);
  await clearMap(request, gm);
  // No face is critical by itself: 21 on a d20.
  const id = await runningSystem(request, gm, {
    format: 1, name: `Heldfast${again}`, core: { health: { model: 'pool' } }, stats: STATS, items: WEAPONS({ damage: '1d2 + 1' }),
    house_rules: [{ id: 'helpless', name: 'HELPLESS', starts: true }], conditions: { held: { name: 'Held', critical: 'melee' } },
    damage: { apply: 'auto', critical: { is: 'face', at: '21', more: '1', more_for: 'melee', conditions_with: 'helpless' } },
  });
  const d = await duel(page, request, gm, `Heldfast${again}`);
  await asGm(request, gm, 'put', `/api/locations/${d.target}/conditions`, { conditions: [{ id: 'held' }] });
  await page.setViewportSize({ width: 1280, height: 900 });
  await signInAsGm(page);
  await d.swing();
  await page.getByTestId('token-says').filter({ hasText: 'CRITICAL' }).waitFor({ timeout: 20_000 });
  await d.cleared();
  await (await d.damageButton()).click();
  await d.trayDone();
  await expect.poll(d.hp, { timeout: 15_000 }).toBeLessThanOrEqual(16);
  await asGm(request, gm, 'put', `/api/systems/${id}/house-rules`, { rules: { helpless: false } });
  // The Ogre's windows, over the Scarecrow's.
  const x = page.locator('.win95-close-btn:visible', { hasText: '×' });
  await expect(async () => { if (await x.count()) await x.last().click({ timeout: 2_000 }); expect(await x.count()).toBe(0); }).toPass({ timeout: 15_000 });
  await d.swing();
  const history = await d.history();
  await expect(history.filter({ hasText: `→ ${d.scarecrow.toUpperCase()} · VS AC 0 · CRITICAL · HELD` })).toHaveCount(1);
  await expect(history.filter({ hasText: /rolled Greataxe CRITICAL DAMAGE \(DICE TWICE, 1 MORE\).*\[\([12], [12]\) \+ [12] \+ 1 = [4-7]\]/ })).toHaveCount(1);
  await expect(history.filter({ hasText: `→ ${d.scarecrow.toUpperCase()} · VS AC 0 · HIT` })).toHaveCount(1);
});
