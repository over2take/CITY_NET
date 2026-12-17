import { test, expect, type Page } from '@playwright/test';
import { signInAsPlayer, signInAsGm, gmToken, runningSystem, approvedPlayer, asGm, sheetTab } from './helpers';

// Healing at the table (the user, 2026-12-15; approved mockup docs/mockups/healing-spells.html, all A). Mira casts Shared Grace from her
// sheet: 20 rolled, and HEAL in her own tray shares it between Bran, hurt, and Old Rook, down, with what is left kept on the line; both
// healed at once, the GM pressing nothing. Then her potion's USE, to one; and Lay on Hands, a feature giving as many points as she asks.

const openTray = async (page: Page) => {
  const toggle = page.getByTitle('TOGGLE_HISTORY');
  await expect(async () => {
    if (!(await toggle.isVisible())) await page.getByRole('button', { name: 'DICE_TRAY.exe', exact: true }).click();
    await expect(toggle).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 15_000 });
  if (!(await page.getByTestId('dice-history').isVisible())) await toggle.click();
};

test('a player heals others with a spell split between them, a potion and a feature (2026-12-15)', async ({ page, browser, request }, info) => {
  test.setTimeout(180_000);
  const again = info.retry ? `_${info.retry + 1}` : '';
  const gm = await gmToken(request);
  await runningSystem(request, gm, {
    format: 1, name: `Mendfall${again}`, core: { health: { model: 'pool' } },
    stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'heart', label: 'Heart' }] }],
    choices: [{ id: 'classes', one: 'Class', many: 'Classes', levelled: true, options: [{ id: 'priest', label: 'Priest', features: [
      { id: 'prayers', label: 'Prayers', pool: { name: 'SLOTS', shape: 'level', levels: { 1: '2' }, refill: { rests: ['long_rest'], how: 'all' } } },
      { id: 'hands', label: 'Lay on Hands', uses: { count: '5', refill: 'long_rest' }, healing: { points: true } },
    ] }] }],
    items: {
      types: [
        { id: 'potions', label: 'POTIONS', one: 'Potion', on_sheet: 'usable', columns: [{ id: 'uses', label: 'USES', kind: 'count', button: 'USE' }, { id: 'healing', label: 'HEALING', kind: 'heal' }] },
        { id: 'spells', label: 'SPELLS', one: 'Spell', cast: 'pools', columns: [{ id: 'level', label: 'LEVEL', kind: 'number' }, { id: 'healing', label: 'HEALING', kind: 'heal' }] },
      ],
      list: [
        { id: 'grace', label: 'Shared Grace', type: 'spells', values: { level: 1, healing: '20' }, heals: 'split' },
        { id: 'draught', label: 'Draught', type: 'potions', values: { uses: 2, healing: '3' } },
      ],
    },
    dying: { word: 'DOWN', npcs: { friendly: true, enemy: false }, way: 'count', to_live: 3, to_die: 3, save: { dice: '1d20', way: 'at_least', target: '10' }, hurt: 'failure' },
  });
  const player = { username: `e2e_mender${again}`, password: 'e2e-player-password' };
  await approvedPlayer(request, gm, player);
  const line = (name: string, type: string) => ({ name, qty: 1, enc: '', bundled: false, carry: 'readied', location: '', type });
  const token = async (name: string, hp: number, max: number) => (await asGm(request, gm, 'post', '/api/locations',
    { name, description: 'An NPC', shape: 'friendly_rhombus', x: 0, y: 0, z: 0, width: 1, height: 1, depth: 1, hp_current: hp, hp_max: max, hp_temp: 0 })).data[0].id as number;
  const [branName, rookName] = [`Bran Mend${again}`, `Rook Mend${again}`];
  const [bran, rook] = [await token(branName, 4, 30), await token(rookName, 0, 18)];
  const hp = async () => {
    const all = (await asGm(request, gm, 'get', '/api/locations')) as { id: number; hp_current: number }[];
    return [bran, rook].map((id) => all.find((l) => l.id === id)?.hp_current).join(' ');
  };

  const context = await browser.newContext({ baseURL: info.project.use.baseURL, viewport: { width: 1280, height: 900 } });
  const mine = await context.newPage();
  await signInAsPlayer(mine, player);
  const sheetOf = async () => (await asGm(request, gm, 'get', `/api/sheets/user/${player.username}`)).data;
  // Made as she opens it; her gear given before she picks.
  await mine.getByRole('button', { name: 'CHARACTER_CONTROLS', exact: true }).click();
  await mine.getByRole('button', { name: 'CHARACTER_SHEET', exact: true }).click();
  await expect.poll(async () => (await request.get(`/api/sheets/user/${player.username}`, { headers: { Authorization: `Bearer ${gm}` } })).ok(), { timeout: 15_000 }).toBe(true);
  await asGm(request, gm, 'put', `/api/sheets/user/${player.username}`, { fields: { inventory: JSON.stringify([line('Shared Grace', 'spells'), line('Draught', 'potions')]) } });
  await sheetTab(mine, 'CHARACTER');
  await mine.getByRole('group', { name: 'Pick a Class' }).getByRole('button', { name: 'PRIEST' }).click();
  await expect.poll(async () => (await sheetOf())._choices?.classes?.[0]?.option, { timeout: 15_000 }).toBe('priest');
  await sheetTab(mine, 'ACTIONS');

  // CAST: the spell says it is split; paid from a slot, rolled, and HEAL is in her own tray.
  await expect(mine.getByText('SPLIT BETWEEN THEM').first()).toBeVisible({ timeout: 15_000 });
  await mine.getByRole('button', { name: /^CAST/ }).first().click();
  const pay = mine.getByRole('button', { name: /SLOTS · / });
  if (await pay.count()) await pay.first().click();
  await openTray(mine);
  const tray = mine.getByTestId('dice-history');
  await tray.getByRole('button', { name: 'Heal with Shared Grace' }).click({ timeout: 15_000 });
  const box = tray.getByRole('group', { name: 'HEAL WITH SHARED GRACE (20)' });
  await box.getByRole('checkbox', { name: branName.toUpperCase(), exact: true }).check();
  await box.getByRole('textbox', { name: `How much to ${branName.toUpperCase()}` }).fill('9');
  await box.getByRole('checkbox', { name: rookName.toUpperCase(), exact: true }).check();
  await box.getByRole('textbox', { name: `How much to ${rookName.toUpperCase()}` }).fill('8');
  await expect(box.getByRole('status', { name: 'Who and how much' })).toHaveText('3 OF 20 LEFT');
  await box.getByRole('button', { name: 'HEAL', exact: true }).click();
  await expect.poll(hp, { timeout: 15_000 }).toBe('13 8');
  await expect(tray.getByTestId('heal-left')).toHaveText('3 OF 20 LEFT', { timeout: 15_000 });
  await expect(tray.getByText(`→ ${rookName.toUpperCase()} · HEALS 8 · BACK UP · 8 / 18`)).toBeVisible({ timeout: 15_000 });

  // The potion: USE spends one and rolls it, to one person.
  // The sheet to the front, from under the tray.
  await sheetTab(mine, 'ACTIONS');
  await mine.getByRole('button', { name: 'USE Draught USES' }).click();
  await tray.getByRole('button', { name: 'Heal with Draught' }).click({ timeout: 15_000 });
  const one = tray.getByRole('group', { name: 'HEAL WITH DRAUGHT (3)' });
  await one.getByRole('radio', { name: branName.toUpperCase(), exact: true }).check();
  await one.getByRole('button', { name: 'HEAL', exact: true }).click();
  await expect.poll(hp, { timeout: 15_000 }).toBe('16 8');

  // Lay on Hands: 4 of its 5, given one for one. The GM, who pressed nothing, sees who it healed.
  await sheetTab(mine, 'CHARACTER');
  await mine.getByRole('button', { name: 'Heal with Lay on Hands' }).click();
  await mine.getByRole('textbox', { name: 'How much of Lay on Hands' }).fill('4');
  await mine.getByRole('group', { name: 'Lay on Hands healing' }).getByRole('button', { name: 'HEAL', exact: true }).click();
  await expect.poll(async () => (await sheetOf())._uses?.hands, { timeout: 15_000 }).toBe(4);
  await tray.getByRole('button', { name: 'Heal with Lay on Hands' }).click({ timeout: 15_000 });
  const hands = tray.getByRole('group', { name: 'HEAL WITH LAY ON HANDS (4)' });
  await hands.getByRole('radio', { name: rookName.toUpperCase(), exact: true }).check();
  await hands.getByRole('button', { name: 'HEAL', exact: true }).click();
  await expect.poll(hp, { timeout: 15_000 }).toBe('16 12');
  await page.setViewportSize({ width: 1280, height: 900 });
  await signInAsGm(page);
  await page.getByRole('button', { name: 'DICE_ROLLER', exact: true }).click();
  await openTray(page);
  await expect(page.getByTestId('dice-history').getByText(`Lay on Hands → ${rookName.toUpperCase()} · HEALS 4 · 12 / 18`)).toBeVisible({ timeout: 15_000 });
  await context.close();
});
