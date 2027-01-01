import { test, expect } from '@playwright/test';
import { signInAsPlayer, gmToken, asGm, runningSystem, approvedPlayer, sheetTab } from './helpers';

// Changing spells at LEVEL UP (9d4b2b; approved mockup docs/mockups/learning-spells.html, section 4, and the user's calls of
// 2026-12-09): a Mage 2 going to 3, its Grimoire now teaching up to 2nd, opens SPELLS: the whole list ticked with the next
// level faint, FINISH waiting for the confirm. Glass Ward unticked, Blink Step ticked, CONFIRM THESE CHANGES, FINISH: the book
// has Arc Bolt and Blink Step, Glass Ward gone. Set up through the API.

const definition = (name: string) => ({
  format: 1, name, core: { health: { model: 'pool' }, advancement: ['levels'] },
  levels: { top: 5, first: 100, ranges: [{ to: 5, x: 2 }] },
  stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'wits', label: 'Wits' }] }],
  choices: [{ id: 'classes', one: 'Class', many: 'Classes', levelled: true, options: [
    { id: 'mage', label: 'Mage', features: [{ id: 'grimoire', label: 'Grimoire', learns: { count: 2, least: 1, most: 'ceil(@mage_level / 2)' } }] },
  ] }],
  items: {
    slots: [{ id: 'prepared', label: 'PREPARED', count: 2 }],
    types: [
      { id: 'spells', label: 'SPELLS', one: 'Spell', cast: 'pools', prepared: 'prepared', columns: [{ id: 'level', label: 'LEVEL', kind: 'number' }, { id: 'classes', label: 'CLASSES', kind: 'classes' }] },
      { id: 'gear', label: 'GEAR', one: 'Gear', columns: [] },
    ],
    list: [['bolt', 'Arc Bolt', 1], ['ward', 'Glass Ward', 1], ['blink', 'Blink Step', 2], ['fireball', 'Fireball', 3]]
      .map(([id, label, level]) => ({ id, label, type: 'spells', values: { level, classes: ['mage'] } })),
  },
});
const line = (name: string) => ({ name, qty: 1, enc: '', bundled: false, carry: 'stowed', location: '', type: 'spells' });

test('changing spells at LEVEL UP: the ticked list, the confirm FINISH waits for, the book after (9d4b2b)', async ({ browser, request }, info) => {
  test.setTimeout(120_000);
  const again = info.retry ? `_${info.retry + 1}` : '';
  const player = { username: `e2e_spellrise${again}`, password: 'e2e-player-password' };
  const gm = await gmToken(request);
  await runningSystem(request, gm, definition(`Spellrise${again}`));
  await approvedPlayer(request, gm, player);
  const stored = async () => (await asGm(request, gm, 'get', `/api/sheets/user/${player.username}`)).data;

  const context = await browser.newContext({ baseURL: info.project.use.baseURL, viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  await signInAsPlayer(page, player);
  await page.getByRole('button', { name: 'CHARACTER_CONTROLS', exact: true }).click();
  await page.getByRole('button', { name: 'CHARACTER_SHEET', exact: true }).click();
  await page.getByLabel('Wits', { exact: true }).fill('12');
  await expect.poll(async () => (await stored())?.wits, { timeout: 15_000 }).toBe(12);
  // A Mage 2 who learned Arc Bolt and Glass Ward, with the XP for level 3.
  await asGm(request, gm, 'put', `/api/sheets/user/${player.username}`, { fields: {
    _choices: { classes: [{ option: 'mage', level: 2 }] }, _learned: { grimoire: ['bolt', 'ward'] },
    inventory: JSON.stringify([line('Arc Bolt'), line('Glass Ward')]), _xp: 300,
  } });

  await page.getByRole('button', { name: 'LEVEL UP READY' }).click({ timeout: 15_000 });
  await expect(page.getByText(/^LEVEL_UP\.EXE · .* · MAGE 3$/)).toBeVisible();
  await page.getByRole('tab', { name: 'SPELLS' }).click();
  const card = page.getByRole('group', { name: 'Grimoire: spells' });
  await expect(card.getByRole('status', { name: 'Grimoire: known' })).toHaveText('KNOWN 2 OF 2', { timeout: 15_000 });
  await expect(card.getByTestId('level-spell-grimoire-fireball')).toContainText('NOT YET: GRIMOIRE TEACHES UP TO 2ND');
  const finish = page.getByRole('button', { name: 'FINISH' });
  await expect(finish).toBeDisabled();

  // Glass Ward out, Blink Step in, kept with the place; confirmed, FINISH goes.
  await card.getByRole('checkbox', { name: 'Glass Ward: known' }).click();
  await card.getByRole('checkbox', { name: 'Blink Step: known' }).click();
  await expect(card.getByRole('status', { name: 'Grimoire: known' })).toHaveText('KNOWN 2 OF 2 · OUT: GLASS WARD · IN: BLINK STEP');
  await expect.poll(async () => (await stored())._leveling?.spells, { timeout: 15_000 }).toEqual({ grimoire: ['bolt', 'blink'] });
  await card.getByRole('button', { name: '✓ CONFIRM THESE CHANGES' }).click();
  await expect(card.getByRole('note')).toHaveText('✓ CONFIRMED · CHANGED AT FINISH');
  await finish.click();

  await expect.poll(async () => (await stored())._learned, { timeout: 15_000 }).toEqual({ grimoire: ['bolt', 'blink'] });
  expect(JSON.parse((await stored()).inventory).map((l: { name: string }) => l.name)).toEqual(['Arc Bolt', 'Blink Step']);
  await sheetTab(page, 'ACTIONS');
  await expect(page.getByRole('button', { name: 'CAST Blink Step' })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole('button', { name: 'CAST Glass Ward' })).toHaveCount(0);
  await context.close();
});

test('a class that MAY SWAP one at a level up, over all it taught: one given up holds the rest', async ({ page, request }, info) => {
  test.setTimeout(60_000);
  const again = info.retry ? `_${info.retry + 1}` : '';
  const player = { username: `e2e_spellswap${again}`, password: 'e2e-player-password' };
  const gm = await gmToken(request);
  const game = definition(`Spellswap${again}`);
  Object.assign(game.choices[0].options[0], { swaps: 1, features: [{ id: 'grimoire', label: 'Grimoire', learns: { count: 1 } }, { id: 'rites', label: 'Rites', learns: { count: 1 } }] });
  await runningSystem(request, gm, game);
  await approvedPlayer(request, gm, player);
  await page.setViewportSize({ width: 1280, height: 800 });
  await signInAsPlayer(page, player);
  await page.getByRole('button', { name: 'CHARACTER_CONTROLS', exact: true }).click();
  await page.getByRole('button', { name: 'CHARACTER_SHEET', exact: true }).click();
  await page.getByLabel('Wits', { exact: true }).fill('12');
  await expect.poll(async () => (await asGm(request, gm, 'get', `/api/sheets/user/${player.username}`)).data?.wits, { timeout: 15_000 }).toBe(12);
  await asGm(request, gm, 'put', `/api/sheets/user/${player.username}`, { fields: {
    _choices: { classes: [{ option: 'mage', level: 2 }] }, _learned: { grimoire: ['bolt'], rites: ['ward'] },
    inventory: JSON.stringify([line('Arc Bolt'), line('Glass Ward')]), _xp: 300,
  } });
  await page.getByRole('button', { name: 'LEVEL UP READY' }).click({ timeout: 15_000 });
  await page.getByRole('tab', { name: 'SPELLS' }).click();
  const card = (name: string) => page.getByRole('group', { name: `${name}: spells` });
  await expect(card('Rites').getByText('0 OF 1 SWAPPED')).toBeVisible({ timeout: 15_000 });
  await card('Grimoire').getByRole('checkbox', { name: 'Arc Bolt: known' }).click();
  await card('Grimoire').getByRole('checkbox', { name: 'Blink Step: known' }).click();
  await expect(card('Rites').getByText('1 OF 1 SWAPPED')).toBeVisible({ timeout: 15_000 });
  await expect(card('Rites').getByRole('checkbox', { name: 'Glass Ward: known' })).toBeDisabled();
});
