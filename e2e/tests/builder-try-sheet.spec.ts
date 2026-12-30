import { test, expect, type Page } from '@playwright/test';
import { signInAsGm, openBuilder, builderPage, gmToken, asGm } from './helpers';

// TRY IT's sheet (8t2a; approved mockup docs/mockups/try-it-catch-up.html, 2026-12-02): the players' own sheet on the
// draft, every button tried on the server by the table's rules, nothing saved. A ROLL on what was typed, a class picked
// and levelled with the draft's improvement asked for, THE GM'S HAND's ADD EVERY ITEM with a pistol FIRED and its DAMAGE
// rolled, then RESET TO THE SAMPLE. Its rolls (8t2b) thrown in the players' own DICE_TRAY.EXE, the draft's own dice too,
// everything else in the TRY IT LOG. THE GM'S HAND (8t3a): GIVE XP to LEVEL UP READY and LEVEL_UP.EXE shown in front of the
// builder, and a condition put on at a number, raised, and rolled under. The players' vitals strip on the sheet (8t3c):
// DAMAGE and TEMP there, HEALTH's numbers following, and + CONDITION putting on what THE GM'S HAND then shows. A resistance
// by hand and typed DAMAGE (8t3b): RESIST FIRE given, 6 FIRE taken as 3. TURNS (8t4a): BEGIN, NEXT TURN and END OF ROUND, a burn
// rolled into the tray and taken off the HP, a condition ending at the end of its next turn, and the rounds counted down.
// DYING (8t4b): down at 0 by the draft's dying rule, the sheet's DYING box on the strip, DEATH SAVE into the tray, a save due on
// its turn, back up when healed. THE TABLE (8t4c): the GAME tab's switches, TURN EFFECTS off and BEGIN rolls nothing. ATTACK IT
// (8t5a): the NPC given RESIST SLASHING, the sheet's Check against its DEFENSE, the Sword's DAMAGE halved, waiting under APPLY
// DAMAGE's CONFIRM (8t5b, the draft saying nothing) until APPLY takes it off its HP; OFF then only says the next. IT HITS BACK
// (8t5c): its TO HIT from its Attack, the character hit until down, then BEGIN for the death save, as the mockup's test runs.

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

/** A draft that goes up by XP, with a class to level and EXHAUSTED on every roll at its number (8t3a). */
const CONDITIONFALL = (name: string) => ({
  format: 1, name, core: { advancement: ['levels'] },
  stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'might', label: 'Might' }] }],
  rolls: [{ id: 'check', label: 'Check', dice: [{ count: '1', sides: 20 }], add: '@this', by: ['might'] }],
  choices: [{ id: 'classes', one: 'Class', many: 'Classes', levelled: true, options: [{ id: 'soldier', label: 'Soldier' }] }],
  levels: { top: 5, first: 100, ranges: [{ to: 5, x: 2 }] },
  conditions: { exhausted: { name: 'Exhausted', short: 'EXH', ends: 'number', number: { start: 1, most: 6 }, modifiers: [{ target: 'all_rolls', amount: '-2 * @value' }] } },
  samples: { might: 2 },
});

/** A draft whose conditions do something on a turn (8t4a): a burn at its start, one gone at the end of the next, one for rounds. */
const TURNFALL = (name: string) => ({
  format: 1, name,
  stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'might', label: 'Might' }] }],
  conditions: {
    burning: { name: 'Burning', each_turn: [{ when: 'turn_start', does: 'damage', roll: '2' }] },
    dazed: { name: 'Dazed', ends: 'next_turn' },
    poisoned: { name: 'Poisoned', ends: 'rounds', rounds: 2 },
  },
  samples: { might: 2 },
});

/** A draft with a dying rule (8t4b): death saves counted, as 5e counts them. */
const DOWNFALL = (name: string) => ({
  format: 1, name,
  stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'might', label: 'Might' }] }],
  dying: { way: 'count', save: { dice: '1d20', way: 'at_least', target: '10' }, to_live: 3, to_die: 3 },
  samples: { might: 2 },
});

/** A draft with something for THE TABLE's switches (8t4c): an APPLIED condition and one with an EACH TURN. */
const TABLEFALL = (name: string) => ({
  format: 1, name,
  stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'might', label: 'Might' }] }],
  conditions: {
    weak: { name: 'Weak', applied: true, modifiers: [{ target: 'might', amount: -1 }] },
    burning: { name: 'Burning', each_turn: [{ when: 'turn_start', does: 'damage', roll: '2' }] },
  },
  samples: { might: 2 },
});

/** A draft with an NPC to fight (8t5a): a tier too easy to miss, a Check to attack with, a Sword that slashes. */
const FIGHTFALL = (name: string) => ({
  format: 1, name,
  stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'might', label: 'Might' }] }],
  rolls: [{ id: 'check', label: 'Check', dice: [{ count: '1', sides: 20 }], add: '@this', by: ['might'] }],
  damage: { types: { slashing: { on: true } }, resist: { works_out: 'half' } },
  npc: { tiers: [{ id: 'brute', label: 'BRUTE', hp: 18, defense: 1 }] },
  items: {
    types: [{ id: 'weapons', label: 'WEAPONS', one: 'Weapon', columns: [{ id: 'damage', label: 'DAMAGE', kind: 'damage' }] }],
    list: [{ id: 'sword', label: 'Sword', type: 'weapons', values: { damage: '1d8+2 slashing' } }],
  },
  samples: { might: 2 },
});

/** A draft where the NPC fights back (8t5c): a tier with an Attack, damage taken at once, death saves counted. */
const BACKFALL = (name: string) => ({
  format: 1, name,
  stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'might', label: 'Might' }, { id: 'attack', label: 'Attack' }] }],
  damage: { apply: 'auto' },
  npc: { tiers: [{ id: 'brute', label: 'BRUTE', hp: 18, defense: 11, values: { attack: 40 } }] },
  dying: { way: 'count' },
  samples: { might: 2 },
});

const openSystem = async (page: Page, name: string) => {
  await openBuilder(page);
  const card = page.getByTestId(/^system-/).filter({ hasText: name.toUpperCase() });
  if (!(await card.getByRole('button', { name: 'OPEN', exact: true }).isVisible())) await card.getByRole('button').first().click();
  await card.getByRole('button', { name: 'OPEN', exact: true }).click();
  await builderPage(page, 'TRY IT');
};

/** The tray's history, opened: its lines that are rolls. */
/** How long a tray line may take to land: its dice stop first, up to 4.8 s by design, then CI's slower request (as other journeys wait). */
const TRAY_WAIT = 15_000;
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
  await expect((await trayLines(page)).last()).toContainText(/Sample character: rolled Check \(Might\) \[\d+ \+ 5 = \d+\]/, { timeout: TRAY_WAIT });

  // A class picked on the CHARACTER tab, as on SHEET.EXE; levelled to 2, where the draft's improvement is asked for.
  await sheet.getByRole('button', { name: 'CHARACTER', exact: true }).click();
  const classes = sheet.getByRole('region', { name: 'Classes' });
  await classes.getByRole('group', { name: 'Pick a Class' }).getByRole('button', { name: 'SOLDIER' }).click();
  const soldier = classes.getByRole('group', { name: 'Soldier' });
  await expect(soldier.getByText('LV 1')).toBeVisible();
  await soldier.getByRole('button', { name: 'Soldier level up' }).click();
  await expect(classes.getByLabel('Level 2: SOLDIER 2')).toBeVisible();
  await expect(soldier.getByText('Knack', { exact: true })).toBeVisible();
  // Nobody goes up a level by LEVEL UP in this draft, so its point is spent right there (2026-12-29).
  const spend = soldier.getByRole('group', { name: 'Knack: points to spend' });
  await expect(spend).toContainText('KNACK · 0 OF 1 POINT SPENT');
  await spend.getByRole('button', { name: 'More Wits' }).click();
  await spend.getByRole('button', { name: 'SPEND', exact: true }).click();
  await expect(soldier.getByText(/^SPENT · .*WITS/i)).toBeVisible();
  await expect(spend).toHaveCount(0);

  // THE GM'S HAND: every item onto the gear, said in the TRY IT LOG; the pistol FIRED and its DAMAGE rolled into the tray.
  await page.getByRole('region', { name: 'The GM\'s hand' }).getByRole('button', { name: 'ADD EVERY ITEM' }).click();
  await expect(page.getByTestId('try-log')).toContainText('GAVE EVERY ITEM');
  await sheet.getByRole('button', { name: 'ACTIONS', exact: true }).click();
  const pistol = sheet.getByTestId('action-line-0');
  await expect(pistol.getByRole('note', { name: 'Pistol AMMO: 6 / 6' })).toBeVisible();
  await pistol.getByRole('button', { name: 'FIRE Pistol AMMO' }).click();
  await expect(pistol.getByRole('note', { name: 'Pistol AMMO: 5 / 6' })).toBeVisible();
  await pistol.getByRole('button', { name: /^Roll .*DAMAGE/ }).click();
  await expect((await trayLines(page)).last()).toContainText(/Sample character: rolled Pistol DAMAGE 1d6 \+ 1 \[\d \+ 1 = \d+\]/, { timeout: TRAY_WAIT });
  await expect(await trayLines(page)).toHaveCount(2, { timeout: TRAY_WAIT });
  await sheet.getByRole('button', { name: 'GEAR', exact: true }).click();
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
  await expect((await trayLines(page)).last()).toContainText(/Sample character: rolled Push \(Grit\) \[.*Good.*Good.*Bad = /, { timeout: TRAY_WAIT });

  // AS THE GM: rolled again, as the GM would.
  await as.getByRole('button', { name: 'AS THE GM' }).click();
  await expect(as.getByRole('button', { name: 'AS THE GM' })).toHaveAttribute('aria-pressed', 'true');
  await sheet.getByRole('button', { name: 'Roll Push' }).click();
  await expect(await trayLines(page)).toHaveCount(2, { timeout: TRAY_WAIT });
});

test('THE GM\'S HAND: XP to a level, LEVEL_UP.EXE in front of the builder, and a condition at a number rolled under', async ({ page, request }, info) => {
  const name = `Conditionfall Try ${info.retry + 1}`;
  const token = await gmToken(request);
  await asGm(request, token, 'post', '/api/systems', { definition: CONDITIONFALL(name) });
  await page.setViewportSize({ width: 1440, height: 900 });
  await signInAsGm(page);
  await openSystem(page, name);

  const sheet = page.getByRole('region', { name: 'Made-up character' });
  const hand = page.getByRole('region', { name: 'The GM\'s hand' });
  await sheet.getByRole('button', { name: 'CHARACTER', exact: true }).click();
  await sheet.getByRole('group', { name: 'Pick a Class' }).getByRole('button', { name: 'SOLDIER' }).click();
  await expect(sheet.getByRole('group', { name: 'Soldier' }).getByText('LV 1')).toBeVisible();

  // GIVE XP, as the GM even AS THE PLAYER: enough for level 2, and LEVEL UP READY opens the players' LEVEL_UP.EXE, shown.
  await hand.getByLabel('XP to give').fill('150');
  await hand.getByRole('button', { name: 'GIVE XP' }).click();
  await expect(page.getByTestId('try-log')).toContainText('GAVE 150 XP');
  await sheet.getByRole('button', { name: 'LEVEL UP READY' }).click();
  await expect(page.getByText('LEVEL_UP.EXE · SAMPLE CHARACTER · SOLDIER 2')).toBeVisible();
  await page.getByRole('button', { name: 'LEAVE FOR NOW' }).click();
  await expect(page.getByText('LEVEL_UP.EXE · SAMPLE CHARACTER · SOLDIER 2')).toHaveCount(0);

  // EXHAUSTED put on at 2, raised to 3: a d20 + 2 − 6 (EXH) in the tray.
  const conds = hand.getByRole('group', { name: 'Conditions' });
  await conds.getByLabel('Condition to put on').selectOption({ label: 'EXHAUSTED' });
  await conds.getByLabel('Put on at').fill('2');
  await conds.getByRole('button', { name: 'PUT ON' }).click();
  const chip = conds.getByRole('group', { name: 'Exhausted on the character' });
  await expect(chip.getByText('ALL ROLLS ADD −2 × 2')).toBeVisible();
  await chip.getByRole('button', { name: 'Raise Exhausted' }).click();
  await expect(chip.getByLabel('Exhausted at')).toHaveText('3');
  await expect(page.getByTestId('try-log')).toContainText('EXHAUSTED 2 → 3');
  await sheet.getByRole('button', { name: 'STATS', exact: true }).click();
  await sheet.getByRole('button', { name: 'Roll Check' }).click();
  await expect((await trayLines(page)).last()).toContainText(/rolled Check \(Might\) \[\d+ \+ 2 - 6 \(EXH\) = -?\d+\]/, { timeout: TRAY_WAIT });
});

test('the players\' vitals strip on TRY IT\'s sheet: DAMAGE, TEMP and + CONDITION, HEALTH and THE GM\'S HAND in step', async ({ page, request }, info) => {
  const name = `Stripfall Try ${info.retry + 1}`;
  const token = await gmToken(request);
  await asGm(request, token, 'post', '/api/systems', { definition: CONDITIONFALL(name) });
  await page.setViewportSize({ width: 1440, height: 900 });
  await signInAsGm(page);
  await openSystem(page, name);

  const sheet = page.getByRole('region', { name: 'Made-up character' });
  const strip = sheet.getByRole('group', { name: 'Vitals' });
  await strip.getByRole('spinbutton', { name: 'Amount of HP' }).fill('3');
  await strip.getByRole('button', { name: 'DAMAGE' }).click();
  await expect(strip.getByLabel('Current HP')).toHaveText('7');
  await expect(page.getByRole('region', { name: 'Health' }).getByText(/^7 \/ 10/)).toBeVisible();
  await expect(page.getByTestId('try-log')).toContainText('DAMAGE 3 → 7/10');
  // TEMP typed in place, as on SHEET.EXE.
  await strip.getByRole('button', { name: /^Temp HP/ }).click();
  await strip.getByRole('spinbutton', { name: 'Temp HP' }).fill('2');
  await strip.getByRole('spinbutton', { name: 'Temp HP' }).press('Enter');
  await expect(strip.getByRole('button', { name: /^Temp HP: 2/ })).toBeVisible();

  // + CONDITION: the draft's EXHAUSTED, at its number; THE GM'S HAND shows it, with what it does.
  await sheet.getByRole('button', { name: 'Put on a condition' }).click();
  await sheet.getByRole('option', { name: /EXHAUSTED/ }).click();
  await sheet.getByRole('group', { name: 'Put on Exhausted' }).getByRole('button', { name: /PUT ON/ }).click();
  const chip = page.getByRole('region', { name: 'The GM\'s hand' }).getByRole('group', { name: 'Exhausted on the character' });
  await expect(chip.getByText('ALL ROLLS ADD −2 × 1')).toBeVisible();
  await expect(page.getByTestId('try-log')).toContainText('PUT ON EXHAUSTED 1');

  // THE GM'S HAND: RESIST FIRE by hand; HEALTH's DAMAGE of 6 FIRE takes 3 (the standard HALF), said in the log.
  const resist = page.getByRole('region', { name: 'The GM\'s hand' }).getByRole('group', { name: 'Resistances' });
  await resist.getByLabel('What kind').selectOption('resist');
  await resist.getByLabel('To what').selectOption({ label: 'FIRE' });
  await resist.getByRole('button', { name: 'ADD' }).click();
  await expect(resist.getByText('RESIST FIRE')).toBeVisible();
  const health = page.getByRole('region', { name: 'Health' });
  await health.getByLabel('Amount').fill('6');
  await health.getByLabel('Damage type').selectOption({ label: 'FIRE' });
  await health.getByRole('button', { name: 'DAMAGE' }).click();
  await expect(page.getByTestId('try-log')).toContainText('RESISTS FIRE: 6 → 3 · TAKES 3 OF 6');
  // 3 taken: the 2 TEMP first, then 1 off 7.
  await expect(strip.getByLabel('Current HP')).toHaveText('6');
});

test('TURNS on TRY IT\'s character: BEGIN, NEXT TURN and END OF ROUND do what a turn does at the table', async ({ page, request }, info) => {
  const name = `Turnfall Try ${info.retry + 1}`;
  const token = await gmToken(request);
  await asGm(request, token, 'post', '/api/systems', { definition: TURNFALL(name) });
  await page.setViewportSize({ width: 1440, height: 900 });
  await signInAsGm(page);
  await openSystem(page, name);

  const conditions = page.getByRole('region', { name: 'The GM\'s hand' }).getByRole('group', { name: 'Conditions' });
  for (const id of ['burning', 'dazed', 'poisoned']) {
    await conditions.getByLabel('Condition to put on').selectOption(id);
    await conditions.getByRole('button', { name: 'PUT ON' }).click();
  }
  const poisoned = conditions.getByRole('group', { name: 'Poisoned on the character' });
  await expect(poisoned.getByText('2 ROUNDS LEFT')).toBeVisible();

  const turns = page.getByRole('region', { name: 'Turns' });
  const at = page.getByTestId('try-turns-at');
  const strip = page.getByRole('region', { name: 'Made-up character' }).getByRole('group', { name: 'Vitals' });
  await expect(at).toHaveText('NOT IN A FIGHT');
  // BEGIN: the burn at the start of its turn, rolled into the tray and off the HP.
  await turns.getByRole('button', { name: 'BEGIN' }).click();
  await expect(at).toHaveText('ROUND 1 · TURN 1');
  await expect(strip.getByLabel('Current HP')).toHaveText('8');
  await expect((await trayLines(page)).filter({ hasText: 'BURNING, START OF ITS TURN' }).first()).toContainText('HP 10 → 8', { timeout: TRAY_WAIT });
  // NEXT TURN: DAZED ends at the end of the turn it began; burned again.
  await turns.getByRole('button', { name: 'NEXT TURN' }).click();
  await expect(at).toHaveText('ROUND 1 · TURN 2');
  await expect(page.getByTestId('try-log')).toContainText('DAZED: ENDED (the end of its next turn)');
  await expect(conditions.getByRole('group', { name: 'Dazed on the character' })).toHaveCount(0);
  await expect(strip.getByLabel('Current HP')).toHaveText('6');
  // END OF ROUND: the rounds counted down.
  await turns.getByRole('button', { name: 'END OF ROUND' }).click();
  await expect(at).toHaveText('ROUND 2 · TURN 1');
  await expect(poisoned.getByText('1 ROUND LEFT')).toBeVisible();
});

test('DYING on TRY IT\'s character: down at 0, the DYING box on the strip, DEATH SAVE into the tray, a save due on its turn, back up', async ({ page, request }, info) => {
  const name = `Downfall Try ${info.retry + 1}`;
  const token = await gmToken(request);
  await asGm(request, token, 'post', '/api/systems', { definition: DOWNFALL(name) });
  await page.setViewportSize({ width: 1440, height: 900 });
  await signInAsGm(page);
  await openSystem(page, name);

  const sheet = page.getByRole('region', { name: 'Made-up character' });
  const strip = sheet.getByRole('group', { name: 'Vitals' });
  const hit = async (button: 'DAMAGE' | 'HEAL', n: number) => {
    await strip.getByRole('spinbutton', { name: 'Amount of HP' }).fill(String(n));
    await strip.getByRole('button', { name: button }).click();
  };
  await hit('DAMAGE', 10);
  const box = sheet.getByRole('region', { name: 'DYING' });
  await expect(box.getByRole('img', { name: 'SAVES 0 of 3' })).toBeVisible();
  await expect(page.getByTestId('try-log')).toContainText('SAMPLE CHARACTER · DYING');
  // Out of a fight: the save at once, into the tray; a success or a failure counted.
  await box.getByRole('button', { name: 'DEATH SAVE' }).click();
  const history = page.getByTestId('dice-history');
  if (!(await history.isVisible())) await page.getByTitle('TOGGLE_HISTORY').click();
  await expect(history.locator('> div').filter({ hasText: 'DEATH SAVE 1d20' })).toHaveCount(1);
  await expect(box.getByRole('img', { name: /^(SAVES|FAILS) 1 of 3$/ })).toBeVisible();
  // The tray's dice stay under the builder's sidebar when it opens over them (the user, 2026-12-03: they drew over it). Narrow,
  // where the tray (centered under the sheet) reaches under the sidebar.
  await page.setViewportSize({ width: 900, height: 900 });
  const nav = page.getByRole('navigation', { name: 'Builder' });
  const floor = page.getByTestId('dice-tray-floor');
  await floor.scrollIntoViewIfNeeded();
  await nav.hover();
  await expect.poll(async () => {
    const n = await nav.boundingBox();
    const at = await floor.boundingBox();
    if (!n || !at || n.x + n.width <= at.x + 4) return 'the sidebar not over the floor';
    return page.evaluate(([x, y]) => !!document.elementFromPoint(x, y)?.closest('nav'), [at.x + 2, at.y + at.height / 2]);
  }).toBe(true);
  await page.mouse.move(880, 450);
  await page.setViewportSize({ width: 1440, height: 900 });
  // BEGIN: its turn brings the save due.
  await page.getByRole('region', { name: 'Turns' }).getByRole('button', { name: 'BEGIN' }).click();
  await expect(box.getByText('THEIR TURN')).toBeVisible();
  await expect(page.getByTestId('try-log')).toContainText('SAMPLE CHARACTER IS DYING: DEATH SAVE');
  // Healed above 0: back up.
  await hit('HEAL', 5);
  await expect(box).toHaveCount(0);
  await expect(page.getByTestId('try-log')).toContainText('SAMPLE CHARACTER · BACK UP');
});

test('THE TABLE on TRY IT: the GAME tab\'s switches the draft has, all on; TURN EFFECTS off and a turn rolls nothing', async ({ page, request }, info) => {
  const name = `Tablefall Try ${info.retry + 1}`;
  const token = await gmToken(request);
  await asGm(request, token, 'post', '/api/systems', { definition: TABLEFALL(name) });
  await page.setViewportSize({ width: 1440, height: 900 });
  await signInAsGm(page);
  await openSystem(page, name);

  const table = page.getByRole('group', { name: 'The table' });
  await expect(table.getByRole('switch', { name: 'CONDITION MODIFIERS on' })).toHaveAttribute('aria-checked', 'true');
  await expect(table.getByRole('switch', { name: 'TURN EFFECTS on' })).toHaveAttribute('aria-checked', 'true');
  // Nothing in this draft for the other two.
  await expect(table.getByRole('switch')).toHaveCount(2);
  const conditions = page.getByRole('region', { name: 'The GM\'s hand' }).getByRole('group', { name: 'Conditions' });
  await conditions.getByLabel('Condition to put on').selectOption('burning');
  await conditions.getByRole('button', { name: 'PUT ON' }).click();
  await table.getByRole('switch', { name: 'TURN EFFECTS on' }).click();
  await expect(page.getByTestId('try-log')).toContainText('TURN EFFECTS OFF');
  await page.getByRole('region', { name: 'Turns' }).getByRole('button', { name: 'BEGIN' }).click();
  await expect(page.getByTestId('try-turns-at')).toHaveText('ROUND 1 · TURN 1');
  const strip = page.getByRole('region', { name: 'Made-up character' }).getByRole('group', { name: 'Vitals' });
  await expect(strip.getByLabel('Current HP')).toHaveText('10');
  // Back on: the next turn burns.
  await table.getByRole('switch', { name: 'TURN EFFECTS on' }).click();
  await page.getByRole('region', { name: 'Turns' }).getByRole('button', { name: 'NEXT TURN' }).click();
  await expect(strip.getByLabel('Current HP')).toHaveText('8');
});

test('ATTACK IT on TRY IT: the NPC given a resistance, the sheet\'s roll against its DEFENSE, a HIT\'s DAMAGE through it and off its HP', async ({ page, request }, info) => {
  const name = `Fightfall Try ${info.retry + 1}`;
  const token = await gmToken(request);
  await asGm(request, token, 'post', '/api/systems', { definition: FIGHTFALL(name) });
  await page.setViewportSize({ width: 1440, height: 900 });
  await signInAsGm(page);
  await openSystem(page, name);

  const npc = page.getByRole('region', { name: 'An NPC to fight' });
  await npc.getByRole('button', { name: 'MAKE AN NPC' }).click();
  const target = npc.getByRole('group', { name: 'As a target' });
  await expect(target.getByTestId('try-target-hp')).toHaveText('18/18');
  const its = target.getByRole('group', { name: 'Its resistances' });
  await its.getByLabel('To what').selectOption('slashing');
  await its.getByRole('button', { name: 'ADD' }).click();
  await expect(its).toContainText('RESIST SLASHING');

  const log = page.getByTestId('try-log');
  await target.getByRole('button', { name: 'ATTACK IT' }).click();
  await expect(target.getByTestId('try-attack-at')).toHaveText('ROLL THE ATTACK: THE SHEET\'S NEXT ROLL');
  const sheet = page.getByRole('region', { name: 'Made-up character' });
  await sheet.getByRole('button', { name: 'Roll Check' }).click();
  await expect(log).toContainText(/SAMPLE CHARACTER → BRUTE · \d+ VS DEFENSE 1 · HIT/);
  await expect(target.getByTestId('try-attack-at')).toHaveText('HIT: ROLL ITS DAMAGE FROM ACTIONS');
  await page.getByRole('region', { name: 'The GM\'s hand' }).getByRole('button', { name: 'ADD EVERY ITEM' }).click();
  await sheet.getByRole('button', { name: 'ACTIONS', exact: true }).click();
  await sheet.getByRole('button', { name: /^Roll .*DAMAGE/ }).click();
  // APPLY DAMAGE (8t5b): the draft says nothing, so CONFIRM; the hit waits until APPLY.
  await expect(page.getByRole('group', { name: 'Apply damage' }).getByRole('button', { name: 'CONFIRM' })).toHaveAttribute('aria-pressed', 'true');
  await expect(log).toContainText(/BRUTE · RESISTS SLASHING: \d+ → \d+ · WAITING: APPLY OR DISMISS · WOULD TAKE \d+ OF \d+/);
  await expect(target.getByTestId('try-target-hp')).toHaveText('18/18');
  await target.getByRole('group', { name: 'Waiting hit 1' }).getByRole('button', { name: 'APPLY' }).click();
  await expect(log).toContainText(/APPLIED BY GM · BRUTE TAKES \d+ OF \d+ \(from SAMPLE CHARACTER · Sword\)/);
  await expect(target.getByTestId('try-target-hp')).toHaveText(/^1[0-7]\/18$/);
  await expect(target.getByTestId('try-attack-at')).toHaveCount(0);
});

test('IT HITS BACK on TRY IT: its TO HIT from its Attack, the character hit until down, then BEGIN brings the death save', async ({ page, request }, info) => {
  const name = `Backfall Try ${info.retry + 1}`;
  const token = await gmToken(request);
  await asGm(request, token, 'post', '/api/systems', { definition: BACKFALL(name) });
  await page.setViewportSize({ width: 1440, height: 900 });
  await signInAsGm(page);
  await openSystem(page, name);

  const npc = page.getByRole('region', { name: 'An NPC to fight' });
  await npc.getByRole('button', { name: 'MAKE AN NPC' }).click();
  const back = npc.getByRole('group', { name: 'It hits back' });
  await expect(back.getByLabel('Its to hit')).toHaveValue('40');
  await back.getByLabel('Its damage', { exact: true }).fill('6');
  const strip = page.getByRole('region', { name: 'Made-up character' }).getByRole('group', { name: 'Vitals' });
  const log = page.getByTestId('try-log');
  // A TO HIT of 40 never misses its AC; 6 a hit, AUTO: 10, 4, then down.
  await back.getByRole('button', { name: 'IT HITS BACK' }).click();
  await expect(strip.getByLabel('Current HP')).toHaveText('4');
  await expect(log).toContainText('SAMPLE CHARACTER · TAKES 6');
  await back.getByRole('button', { name: 'IT HITS BACK' }).click();
  await expect(strip.getByLabel('Current HP')).toHaveText('0');
  const box = page.getByRole('region', { name: 'Made-up character' }).getByRole('region', { name: 'DYING' });
  await expect(box).toBeVisible();
  await expect(log).toContainText('SAMPLE CHARACTER · DYING');
  // Its turn: the death save due.
  await page.getByRole('region', { name: 'Turns' }).getByRole('button', { name: 'BEGIN' }).click();
  await expect(box.getByText('THEIR TURN')).toBeVisible();
});
