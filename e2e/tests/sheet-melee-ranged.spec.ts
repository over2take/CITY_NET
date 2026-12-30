import { test, expect, type Page } from '@playwright/test';
import { signInAsGm, gmToken, runningSystem, asGm, sheetTab, openBuilder, builderPage, clearMap, openNpc } from './helpers';

// MELEE or RANGED at the table (approved mockup docs/mockups/weapon-animations.html, 2026-12-22). In the builder a knife is set RANGED
// among melee BLADES, and saved. On the map the GM's Raider, whose lines on ACTIONS say MELEE and RANGED, attacks the Post with each:
// everyone's map is told melee for the Saber and ranged for the Knife, with the Raider's token to dash or shoot from, though the
// one ⚔ ATTACK button starts both. The Knife's ANIMATION too: picked in the builder with its preview beside it, and what the map plays.
const closeToken = (page: Page, name: string) => page.locator('.win95-window').filter({ hasText: `ID.EXE · ${name}` }).locator('.win95-close-btn', { hasText: '×' }).first().click();

test('a weapon says MELEE or RANGED: set in the builder, on its line, and in what the map plays', async ({ page, request }, info) => {
  test.setTimeout(180_000);
  const again = info.retry ? `_${info.retry + 1}` : '';
  const gm = await gmToken(request);
  await clearMap(request, gm);
  const game = (name: string, knife: object = {}) => ({
    format: 1, name, core: { health: { model: 'pool' } }, stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'might', label: 'Might' }] }],
    items: { types: [{ id: 'blades', label: 'BLADES', one: 'Blade', on_sheet: 'equipped', columns: [{ id: 'hit', label: 'HIT', kind: 'dice' }] }],
      list: [{ id: 'saber', label: 'Saber', type: 'blades', values: { hit: '1d20' } }, { id: 'knife', label: 'Flung Knife', type: 'blades', values: { hit: '1d20' }, ...knife }] },
  });

  // In the builder: the type MELEE as it starts, the knife its own RANGED.
  const drafted = `Flingdraft${again}`;
  const { id } = await asGm(request, gm, 'post', '/api/systems', { definition: game(drafted) });
  // What the map is told, off the wire: this page's own socket.
  const played: { attackType: string; animation: string; hit: boolean; attackerToken: number | null }[] = [];
  page.on('websocket', (ws) => ws.on('framereceived', ({ payload }) => {
    const at = String(payload).match(/^42(\["attackResult",.*)$/);
    if (at) played.push(JSON.parse(at[1])[1]);
  }));
  await page.setViewportSize({ width: 1280, height: 900 });
  await signInAsGm(page);
  await openBuilder(page);
  const card = page.getByTestId(/^system-/).filter({ hasText: drafted.toUpperCase() });
  if (!(await card.getByRole('button', { name: 'OPEN', exact: true }).isVisible())) await card.getByRole('button').first().click();
  await card.getByRole('button', { name: 'OPEN', exact: true }).click();
  await builderPage(page, 'ITEMS');
  const tabs = page.getByRole('tablist', { name: 'Items' });
  await tabs.getByRole('tab', { name: 'ITEMS', exact: true }).click();
  await page.getByRole('region', { name: 'Items', exact: true }).getByRole('button', { name: /^Flung Knife/i }).click();
  const attacks = page.getByRole('region', { name: 'Flung Knife item' }).getByRole('combobox', { name: 'ATTACKS' });
  await expect(attacks.locator('option').first()).toHaveText('AS ITS TYPE: MELEE');
  await attacks.selectOption({ label: 'RANGED' });
  const own = page.getByRole('region', { name: 'Flung Knife item' });
  const animation = own.getByRole('combobox', { name: 'ANIMATION' });
  await expect(animation.locator('option').first()).toHaveText('AS RANGED STARTS: SHOT');
  await animation.selectOption({ label: 'ARROW' });
  // The preview keeps to its own box: App.css stretches every canvas over what holds it.
  const preview = own.getByRole('button', { name: 'Play ARROW for Flung Knife' });
  const [box, drawn] = [(await preview.boundingBox())!, (await preview.locator('canvas').boundingBox())!];
  expect(box.width).toBeGreaterThan(150);
  expect(drawn.width).toBeLessThanOrEqual(box.width);
  expect(drawn.height).toBeLessThanOrEqual(box.height);
  await expect(page.getByTestId('save-status')).toContainText('· SAVED', { timeout: 15_000 });
  const saved = (await asGm(request, gm, 'get', `/api/systems/${id}`)).draft;
  expect(saved.items.list.map((i: { attacks?: string; animation?: string }) => [i.attacks, i.animation])).toEqual([[undefined, undefined], ['ranged', 'arrow']]);

  // At the table, a game as it was saved.
  await runningSystem(request, gm, { ...saved, name: `Flingrun${again}` });
  const named = (n: string) => `${n} Fling${again}`;
  const token = async (name: string, x: number, lines?: string[]) => {
    const shape = { name, description: 'An NPC', shape: 'friendly_rhombus', x, y: 0, z: 0, width: 1, height: 1, depth: 1 };
    const tokenId = (await asGm(request, gm, 'post', '/api/locations', { ...shape, hp_current: 20, hp_max: 20, hp_temp: 0 })).data[0].id as number;
    await asGm(request, gm, 'put', `/api/locations/${tokenId}`, { ...shape, melee_ac: 0, ranged_ac: 0 });
    if (lines) {
      const sheet = await asGm(request, gm, 'post', '/api/sheets/npcs', { npc_label: name, data: { name, inventory: JSON.stringify(lines.map((l) => ({ name: l, qty: 1, enc: '', bundled: false, carry: 'readied', location: '' }))) } });
      await asGm(request, gm, 'post', `/api/sheets/npcs/${sheet.id}/link`, { location_id: tokenId });
    }
    return tokenId;
  };
  const raider = named('Raider');
  const post = named('Post');
  const raiderId = await token(raider, 0, ['Saber', 'Flung Knife']);
  await token(post, 40);
  await page.goto('/');
  await signInAsGm(page);

  for (const [weapon, way, animation] of [['Saber', 'melee', 'slash'], ['Flung Knife', 'ranged', 'arrow']] as const) {
    await openNpc(page, post);
    await page.getByRole('button', { name: '⚔ ATTACK', exact: true }).click();
    await expect(page.getByText(/AWAITING_ROLL — ATTACK/).first()).toBeVisible({ timeout: 15_000 });
    const picker = page.getByLabel('Attack as', { exact: true });
    if (!(await picker.isVisible())) await page.getByRole('button', { name: 'DICE_ROLLER', exact: true }).click();
    await picker.selectOption({ label: raider.toUpperCase() });
    await closeToken(page, post);
    await openNpc(page, raider);
    await page.getByRole('button', { name: 'OPEN_SHEET', exact: true }).click();
    await sheetTab(page, 'ACTIONS');
    const tab = page.getByTestId('actions-tab');
    await expect(tab.getByRole('note', { name: `${weapon} is ${way}` })).toHaveText(way.toUpperCase(), { timeout: 15_000 });
    const before = played.length;
    await tab.getByRole('button', { name: `Roll ${weapon} HIT` }).click();
    await expect.poll(() => played.length, { timeout: 15_000 }).toBe(before + 1);
    expect(played.at(-1)).toMatchObject({ attackType: way, animation, hit: true, attackerToken: raiderId });
    // Drawn over the map while it plays, 5 s after the roll: watched for, as it is there for less time than there is between two looks.
    await page.evaluate(() => {
      const seen = window as unknown as { attackDrawn: boolean };
      seen.attackDrawn = false;
      const watch = new MutationObserver(() => { if (document.querySelector('[data-testid="attack-layer"]')) { seen.attackDrawn = true; watch.disconnect(); } });
      watch.observe(document.body, { childList: true, subtree: true });
    });
    const tray = page.getByText('DICE_TRAY.EXE', { exact: true });
    await expect(tray).toBeVisible({ timeout: 15_000 });
    await page.keyboard.press('Escape');
    await expect(tray).toBeHidden();
    await page.locator('.win95-window').filter({ has: tab }).first().locator('.win95-close-btn', { hasText: '×' }).first().click();
    await closeToken(page, raider);
    await expect.poll(() => page.evaluate(() => (window as unknown as { attackDrawn: boolean }).attackDrawn), { timeout: 20_000 }).toBe(true);
  }
});
