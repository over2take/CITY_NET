import { test, expect, type Page } from '@playwright/test';
import { signInAsGm, signInAsPlayer, openBuilder, openGameSystem, builderPage, clickRail, gmToken, asGm, approvedPlayer, sheetTab } from './helpers';

// The builder journey, the GM's half (4l2a; plan row 4l browser-journey): a system built through
// the builder's own screens from + NEW (its words, a part off, a stat and a formula worked out on
// the sample), published, changed and published again through the version preview, and the game
// switched to it. The player's half (a character, GIVE ITEM, a rest) is 4l2b.
// Phase 6 adds a roll (6b, 6c4h): a save from a preset, with a target, rolled by the stat, whose
// players see only the verdict while the system keeps targets from them; a player rolls it from
// their sheet once the game runs it, and is told less than the GM.
// Phase 7 adds a levelled list and XP levels (7a, 7d): a CLASSES list made on CHOICES, SOLDIER's feature TOUGH giving
// +2 Grit, and XP LEVELS on with level 2 at 100. The player picks SOLDIER, so the save reads Grit 5; the GM awards 100
// XP, LEVEL UP READY blinks, and the player goes up to Soldier 2 in LEVEL_UP.EXE.
// Phase 8 adds a fight (8a-8d, 8t; its end, 2026-12-03): a WEAPONS type and a Hatchet of 1d6 SLASHING on ITEMS, EXHAUSTED
// given a number on CONDITIONS, APPLY DAMAGE AUTO on DAMAGE TYPES, WHEN HEALTH RUNS OUT on in the RULE LIBRARY, a BRUTE tier
// on NPCS; then TRY IT: the character's roll hits the Brute, the Hatchet's DAMAGE comes off its HP, and it hits back until
// the character is down, the DYING box on its sheet.
// Phase 9 adds magic, turns and stress (its end, 2026-12-23): KINDS OF ACTION and STRESS on in the RULE LIBRARY, the Hatchet
// TAKES an ACTION and SMASHes, a Spark on a SPELLS type from its preset, SOLDIER a FULL CASTER who knows the whole list. At the
// end the player, now Soldier 2, casts Spark from ACTIONS, a slot spent, adds a STRESS, and is on their card in MY_CHARACTERS.EXE.

/** What the server tells this page about each roll. */
const rollsSeenBy = (page: Page) => {
  const seen: { historyString: string; board?: { outcome?: string } }[] = [];
  page.on('websocket', (ws) => ws.on('framereceived', (f) => {
    const m = /^42\["diceRollBroadcast",(.*)\]$/s.exec(String(f.payload));
    if (m) seen.push(JSON.parse(m[1]));
  }));
  return seen;
};

test('the GM builds a system, fights with it on TRY IT, publishes it twice, switches the game to it, and a player rolls its save', async ({ page, browser, request }, info) => {
  // A long journey: 16 s on a desktop, past the usual minute on CI once the player's half came in
  // (2026-10-27, both tries). Five minutes since Phase 7's half, so a slow runner isn't a failure.
  test.setTimeout(300_000);
  // A retry runs on the same database as the try before it, so it makes a system of its own name.
  const NAME = info.retry ? `Hearthfall ${info.retry + 1}` : 'Hearthfall';
  const again = info.retry ? `_${info.retry + 1}` : '';
  const gmSees = rollsSeenBy(page);
  await signInAsGm(page);
  await openBuilder(page);

  // + NEW: a blank system, opened on SETUP.
  await page.getByRole('tab', { name: '+ NEW' }).click();
  await page.locator('#systems-new-name').fill(NAME);
  await page.getByRole('button', { name: 'CREATE', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'SETUP', exact: true })).toBeVisible();
  await expect(page.getByTestId('builder-system')).toContainText(NAME.toUpperCase());

  // WORDS: HP is a Wound here.
  await builderPage(page, 'WORDS');
  await page.getByLabel('HP one').fill('Wound');
  await page.getByLabel('HP many').fill('Wounds');
  await expect(page.getByTestId('term-hp')).toContainText('1 WOUND · 3 WOUNDS');

  // PARTS: no vehicles in this game.
  await builderPage(page, 'PARTS');
  const vehicles = page.getByRole('switch', { name: 'VEHICLES' });
  await vehicles.click();
  await expect(vehicles).toHaveAttribute('aria-checked', 'false');

  // STATS & RULES: a stat, and a formula worked out from it on the sample character.
  await builderPage(page, 'STATS & RULES');
  // In FORMS (the map is builder-graph.spec's): picked on screen, whatever was picked last.
  await page.getByRole('group', { name: 'View' }).getByRole('button', { name: 'FORMS' }).click();
  await page.getByRole('button', { name: '+ GROUP' }).click();
  await page.getByRole('button', { name: '+ STAT' }).click();
  await page.getByLabel('New stat name').fill('Grit');
  await page.getByLabel('Grit sample').fill('3');
  await page.getByRole('tab', { name: 'FORMULAS' }).click();
  await page.getByRole('button', { name: '+ FORMULA' }).click();
  await page.getByLabel('New formula name').fill('Toughness');
  await page.getByLabel('Toughness formula').fill('10 + @new_stat');
  await expect(page.getByTestId('value-new_formula')).toHaveText('13');

  // ROLLS: a new system keeps every roll's target from players.
  await page.getByRole('tab', { name: 'ROLLS', exact: true }).click();
  await expect(page.getByRole('group', { name: 'Every roll: players see' }).getByRole('button', { name: 'GM ONLY' })).toHaveAttribute('aria-pressed', 'true');
  // A save from the CWN preset: a d20 against a target, here 16 less Grit, rolled by Grit.
  await page.getByRole('group', { name: 'New roll from a preset' }).getByRole('button', { name: 'CWN SAVE' }).click();
  await page.getByLabel('Roll name').fill('Grit save');
  await page.getByLabel('Against', { exact: true }).fill('16 - @this');
  await page.getByRole('region', { name: 'Rolled by' }).getByRole('button', { name: 'GRIT', exact: true }).click();
  // Players of this one are told whether it worked, not what it was against.
  const thisRoll = page.getByRole('group', { name: 'This roll: players see' });
  await expect(thisRoll.getByRole('button', { name: 'AS THE SYSTEM (GM ONLY)' })).toHaveAttribute('aria-pressed', 'true');
  await thisRoll.getByRole('button', { name: 'VERDICT ONLY', exact: true }).click();
  await expect(thisRoll.getByRole('button', { name: 'VERDICT ONLY', exact: true })).toHaveAttribute('aria-pressed', 'true');
  // TEST ROLL: on the sample's Grit 3, against 13.
  const test_ = page.getByTestId('test-roll');
  await test_.getByRole('button', { name: 'TEST ROLL ▸' }).click();
  await expect(test_.getByTestId('test-outcome')).toHaveText(/^(SUCCESS|FAILURE)$/);

  // CHOICES: a levelled CLASSES list, SOLDIER's feature TOUGH giving +2 Grit from level 1.
  await builderPage(page, 'CHOICES');
  await page.getByRole('button', { name: '+ LIST' }).click();
  await page.getByRole('region', { name: 'NEW CHOICES list' }).getByRole('textbox', { name: 'One' }).fill('Class');
  await page.getByRole('textbox', { name: 'Many' }).fill('Classes');
  const classes = page.getByRole('region', { name: 'Classes list' });
  await classes.getByRole('switch', { name: /LEVELLED/ }).click();
  await classes.getByRole('button', { name: '+ OPTION' }).click();
  await page.getByRole('region', { name: 'NEW OPTION option' }).getByRole('textbox', { name: 'NAME' }).fill('Soldier');
  const soldier = page.getByRole('region', { name: 'Soldier option' });
  await soldier.getByRole('button', { name: '+ FEATURE' }).click();
  await soldier.getByRole('group', { name: 'Feature NEW FEATURE' }).getByRole('textbox', { name: 'NAME' }).fill('Tough');
  const tough = soldier.getByRole('group', { name: 'Feature Tough' });
  await tough.getByRole('button', { name: '+ MODIFIER' }).click();
  await tough.getByRole('textbox', { name: 'Modifier 1: by' }).fill('2');
  await expect(soldier.getByRole('button', { name: /TOUGH/ })).toContainText('MODIFIER');

  // LEVELS: XP LEVELS, level 2 at 100.
  await builderPage(page, 'LEVELS');
  await page.getByRole('button', { name: 'XP LEVELS' }).click();
  await page.getByRole('region', { name: 'The XP table' }).getByRole('textbox', { name: 'Level 2 costs' }).fill('100');
  await expect(page.getByRole('region', { name: 'The XP table' }).getByRole('textbox', { name: 'Level 2 total' })).toHaveValue('100');

  // ITEMS (8a, 8b2): WEAPONS from its preset, and a Hatchet whose DAMAGE is 1d6 SLASHING.
  await builderPage(page, 'ITEMS');
  await page.getByRole('region', { name: 'Item types' }).getByRole('group', { name: 'Add an item type' }).getByRole('button', { name: 'WEAPON', exact: true }).click();
  await expect(page.getByRole('region', { name: 'WEAPONS type' })).toBeVisible();
  await page.getByRole('tablist', { name: 'Items' }).getByRole('tab', { name: 'ITEMS', exact: true }).click();
  await page.getByRole('region', { name: 'Items', exact: true }).getByRole('group', { name: 'WEAPONS items' }).getByRole('button', { name: 'Add a Weapon' }).click();
  await page.keyboard.type('Hatchet');
  const hatchet = page.getByRole('region', { name: 'Hatchet item' });
  await hatchet.getByRole('spinbutton', { name: 'PRICE' }).fill('20');
  const hatchetDamage = hatchet.getByRole('group', { name: 'Hatchet DAMAGE parts' });
  await hatchetDamage.getByRole('textbox', { name: 'Hatchet DAMAGE', exact: true }).fill('1d6');
  await hatchetDamage.getByRole('combobox', { name: 'Hatchet DAMAGE type' }).selectOption({ label: 'SLASHING' });

  // CONDITIONS (8d): EXHAUSTED gets a number, every roll down 2 for each.
  await builderPage(page, 'CONDITIONS');
  await page.getByRole('list', { name: 'Conditions' }).getByRole('button', { name: 'EXHAUSTED' }).click();
  const tired = page.getByRole('region', { name: 'Exhausted condition' });
  await tired.getByRole('switch', { name: 'A number' }).click();
  await tired.getByRole('button', { name: '+ MODIFIER' }).click();
  await tired.getByRole('textbox', { name: 'Modifier 1 amount' }).fill('-2 * @value');
  await expect(tired.getByRole('group', { name: 'Modifier 1' }).getByTestId('formula-words')).toContainText('worked out from its number');

  // DAMAGE TYPES (8b): a hit comes off its target at once.
  await builderPage(page, 'DAMAGE TYPES');
  const inThisGame = page.getByRole('region', { name: 'In this game' });
  await inThisGame.getByRole('group', { name: 'Apply damage' }).getByRole('button', { name: 'AUTO' }).click();
  await expect(inThisGame).toContainText('AUTO: a hit is taken off');

  // RULE LIBRARY (8c): WHEN HEALTH RUNS OUT on, D&D 5E's death saves to start.
  await builderPage(page, 'RULE LIBRARY');
  const dying = page.getByRole('region', { name: 'When health runs out' });
  await dying.getByRole('switch', { name: 'When health runs out' }).click();
  await expect(dying.getByRole('group', { name: 'Presets' }).getByRole('button', { name: 'D&D 5E' })).toHaveAttribute('aria-pressed', 'true');

  // NPCS: a BRUTE tier, 12 HP, a DEFENSE any roll meets.
  await builderPage(page, 'NPCS');
  await page.getByRole('tab', { name: 'TIERS', exact: true }).click();
  await page.getByRole('button', { name: '+ TIER' }).click();
  await page.getByLabel('Tier name').fill('Brute');
  const brute = page.getByRole('region', { name: 'Brute settings' });
  await brute.getByLabel('HP', { exact: true }).fill('12');
  await brute.getByLabel('Defense', { exact: true }).fill('1');

  // TRY IT (8t): the Hatchet given, the Brute made; the sheet's roll hits it and the Hatchet's DAMAGE comes off its HP.
  await builderPage(page, 'TRY IT');
  await page.getByRole('region', { name: 'The GM\'s hand' }).getByRole('button', { name: 'ADD EVERY ITEM' }).click();
  const fight = page.getByRole('region', { name: 'An NPC to fight' });
  await fight.getByRole('button', { name: 'MAKE AN NPC' }).click();
  const target = fight.getByRole('group', { name: 'As a target' });
  await expect(target.getByTestId('try-target-hp')).toHaveText('12/12');
  const trySheet = page.getByRole('region', { name: 'Made-up character' });
  const tryLog = page.getByTestId('try-log');
  await target.getByRole('button', { name: 'ATTACK IT' }).click();
  await trySheet.getByRole('button', { name: 'Roll Grit save' }).click();
  await expect(target.getByTestId('try-attack-at')).toHaveText('HIT: ROLL ITS DAMAGE FROM ACTIONS');
  await trySheet.getByRole('button', { name: 'ACTIONS', exact: true }).click();
  await trySheet.getByRole('button', { name: /^Roll .*DAMAGE/ }).click();
  // Nothing it resists: the whole hit, "BRUTE · TAKES 4".
  await expect(tryLog).toContainText(/BRUTE · TAKES [1-6]$/);
  await expect(target.getByTestId('try-target-hp')).toHaveText(/^([6-9]|1[01])\/12$/);
  // It hits back, a TO HIT no AC stands against and more DAMAGE than the character has: down, and DYING.
  const hitsBack = fight.getByRole('group', { name: 'It hits back' });
  await hitsBack.getByLabel('Its to hit').fill('40');
  await hitsBack.getByLabel('Its damage', { exact: true }).fill('99');
  await hitsBack.getByRole('button', { name: 'IT HITS BACK' }).click();
  await expect(trySheet.getByRole('group', { name: 'Vitals' }).getByLabel('Current HP')).toHaveText('0');
  await expect(trySheet.getByRole('region', { name: 'DYING' })).toBeVisible();
  await expect(tryLog).toContainText('SAMPLE CHARACTER · DYING');

  // RULE LIBRARY (Phase 9): KINDS OF ACTION, and STRESS up to 9.
  await builderPage(page, 'RULE LIBRARY');
  const kinds = page.getByRole('region', { name: 'Kinds of action' });
  await kinds.getByRole('switch', { name: 'Kinds of action' }).click();
  await expect(kinds.getByRole('textbox', { name: 'BONUS ACTION name' })).toBeVisible();
  const gauges = page.getByRole('region', { name: 'Stress, sanity and the like' });
  await gauges.getByRole('switch', { name: 'Stress, sanity and the like' }).click();
  await expect(gauges.getByRole('group', { name: 'STRESS presets' }).getByRole('button', { name: 'STRESS' })).toHaveAttribute('aria-pressed', 'true');

  // ITEMS: the Hatchet takes an ACTION and SMASHes; SPELLS from the preset, and a Spark for Soldiers.
  await builderPage(page, 'ITEMS');
  const itemsTab = (tab: string) => page.getByRole('tablist', { name: 'Items' }).getByRole('tab', { name: tab, exact: true }).click();
  await itemsTab('TYPES');
  await page.getByRole('region', { name: 'Item types' }).getByRole('group', { name: 'Add an item type' }).getByRole('button', { name: 'SPELL', exact: true }).click();
  await expect(page.getByRole('region', { name: 'SPELLS type' })).toBeVisible();
  await itemsTab('ITEMS');
  const allItems = page.getByRole('region', { name: 'Items', exact: true });
  if (!(await hatchet.isVisible())) await allItems.getByRole('button', { name: /^HATCHET/i }).click();
  await hatchet.getByRole('combobox', { name: 'TAKES', exact: true }).selectOption({ label: 'ACTION' });
  await hatchet.getByRole('combobox', { name: 'ANIMATION' }).selectOption({ label: 'SMASH' });
  await allItems.getByRole('group', { name: 'SPELLS items' }).getByRole('button', { name: 'Add a Spell' }).click();
  await page.keyboard.type('Spark');
  const spark = page.getByRole('region', { name: 'Spark item' });
  await spark.getByRole('spinbutton', { name: 'LEVEL', exact: true }).fill('1');
  await spark.getByRole('spinbutton', { name: 'PRICE' }).fill('5');
  await spark.getByRole('checkbox', { name: 'SOLDIER' }).check();
  await spark.getByRole('group', { name: 'Spark DAMAGE parts' }).getByRole('textbox', { name: 'Spark DAMAGE', exact: true }).fill('1d4');

  // CHOICES: Tough makes the Soldier a FULL CASTER, who knows the whole list.
  await builderPage(page, 'CHOICES');
  if (!(await soldier.isVisible())) await page.getByRole('button', { name: /^SOLDIER/ }).first().click();
  if (!(await tough.isVisible())) await soldier.getByRole('button', { name: /TOUGH/ }).click();
  await tough.getByRole('switch', { name: 'HAS A CASTING POOL' }).click();
  await tough.getByRole('group', { name: 'Casting pool' }).getByRole('button', { name: 'FULL CASTER' }).click();
  await tough.getByRole('switch', { name: 'TEACHES SPELLS' }).click();
  await tough.getByRole('group', { name: 'Learns spells' }).getByRole('button', { name: 'THE WHOLE LIST' }).click();

  // PUBLISH: the first version goes straight through.
  await clickRail(page, 'PUBLISH');
  await expect(page.getByRole('status').filter({ hasText: 'Published v1.' })).toBeVisible();
  await expect(page.getByTestId('builder-system')).toContainText('PUBLISHED v1');

  // A change, then PUBLISH again: the version preview first, then v2.
  await builderPage(page, 'WORDS');
  await page.getByLabel('HP one').fill('Scar');
  await page.getByLabel('HP many').fill('Scars');
  await clickRail(page, 'PUBLISH');
  await expect(page.getByText('PUBLISH v2 · WHAT CHANGES FROM v1')).toBeVisible();
  await page.getByRole('button', { name: 'PUBLISH v2', exact: true }).click();
  await expect(page.getByTestId('builder-system')).toContainText('PUBLISHED v2');

  // Back on the map, the game switched to it in TTRPG_SYSTEM's picker.
  await page.getByRole('button', { name: 'Exit the builder and go back to the map' }).click();
  await expect(page.getByRole('main', { name: 'System builder' })).toBeHidden();
  await openGameSystem(page);
  await page.locator('button[aria-haspopup="listbox"]').click();
  await page.getByRole('option', { name: new RegExp(`^${NAME.toUpperCase()} ?v\\d`) }).click();
  const confirm = page.getByRole('dialog', { name: '!! SWITCH GAME SYSTEM !!' });
  await confirm.getByRole('button', { name: 'SWITCH', exact: true }).click();
  await expect(confirm).toBeHidden();
  // The picker names the game now running, and the version it runs.
  const picker = page.locator('button[aria-haspopup="listbox"]');
  await expect(picker).toContainText(NAME.toUpperCase());
  await expect(picker).toContainText('v2');

  // A PLAYER, in a browser of their own: the save has a die button by Grit on their sheet.
  const player = { username: `e2e_saver${again}`, password: 'e2e-player-password' };
  const gm = await gmToken(request);
  await approvedPlayer(request, gm, player);
  const context = await browser.newContext({ baseURL: info.project.use.baseURL });
  const playerPage = await context.newPage();
  const playerSees = rollsSeenBy(playerPage);
  await signInAsPlayer(playerPage, player);
  await playerPage.getByRole('button', { name: 'CHARACTER_CONTROLS', exact: true }).click();
  await playerPage.getByRole('button', { name: 'CHARACTER_SHEET', exact: true }).click();
  await sheetTab(playerPage, 'CHARACTER');
  await playerPage.getByLabel('Name', { exact: true }).fill('Wren');
  await sheetTab(playerPage, 'STATS');
  await playerPage.getByLabel('Grit', { exact: true }).fill('3');
  // Saved first, so the server reads Grit from the stored sheet: waited for there, not for a time.
  await expect.poll(async () => (await asGm(request, gm, 'get', `/api/sheets/user/${player.username}`)).data.new_stat).toBe(3);
  // SOLDIER picked on CHARACTER: Tough's +2 makes Grit 5 for the save.
  await sheetTab(playerPage, 'CHARACTER');
  await playerPage.getByRole('group', { name: 'Pick a Class' }).getByRole('button', { name: 'SOLDIER' }).click();
  await expect.poll(async () => (await asGm(request, gm, 'get', `/api/sheets/user/${player.username}`)).data._choices?.new_list?.[0]?.option).toBe('new_option');
  await sheetTab(playerPage, 'STATS');
  await playerPage.getByRole('button', { name: 'Roll Grit save' }).click();

  // The player is told whether it worked; the GM what it was against too, and that players weren't.
  await expect.poll(() => playerSees.length, { timeout: 15_000 }).toBe(1);
  await expect.poll(() => gmSees.length, { timeout: 15_000 }).toBe(1);
  expect(playerSees[0].historyString).toMatch(/^Wren rolled Grit save \(Grit\) \[\d+\] — (SUCCESS|FAILURE)$/);
  expect(playerSees[0].board?.outcome ?? '').not.toMatch(/vs/i);
  expect(gmSees[0].historyString).toMatch(/^Wren rolled Grit save \(Grit\) \[\d+\] — vs 11: (SUCCESS|FAILURE) · HIDDEN FROM PLAYERS$/);
  // The same verdict for both.
  expect(gmSees[0].historyString).toContain(/(SUCCESS|FAILURE)$/.exec(playerSees[0].historyString)![1]);

  // The save's dice tray, open over the sheet: closed once it is there, so Escape never closes the sheet instead.
  const tray = playerPage.getByText('DICE_TRAY.EXE', { exact: true });
  await expect(tray).toBeVisible();
  await playerPage.keyboard.press('Escape');
  await expect(tray).toBeHidden();

  // The GM awards 100 XP: LEVEL UP READY on the player's sheet, and they go up to Soldier 2.
  await page.getByRole('button', { name: 'AWARD_EXPERIENCE' }).click();
  await page.getByLabel('POINTS_EACH').fill('100');
  await page.getByRole('checkbox', { name: player.username }).check();
  await page.getByRole('button', { name: 'AWARD_SELECTED' }).click();
  const ready = playerPage.getByRole('button', { name: 'LEVEL UP READY' });
  await expect(ready).toBeVisible({ timeout: 15_000 });
  await ready.click();
  await expect(playerPage.getByText(/^LEVEL_UP\.EXE .* SOLDIER 2$/)).toBeVisible();
  while (await playerPage.getByRole('button', { name: 'NEXT', exact: true }).isVisible()) await playerPage.getByRole('button', { name: 'NEXT', exact: true }).click();
  await playerPage.getByRole('button', { name: 'FINISH', exact: true }).click();
  await expect.poll(async () => (await asGm(request, gm, 'get', `/api/sheets/user/${player.username}`)).data._choices.new_list[0].level, { timeout: 15_000 }).toBe(2);

  // Spark cast from ACTIONS (Phase 9): in the book by itself, one of Soldier 2's three slots spent, the Hatchet's kind of action known.
  await sheetTab(playerPage, 'ACTIONS');
  await expect(playerPage.getByRole('group', { name: /1ST: 3 of 3 left$/ })).toBeVisible({ timeout: 15_000 });
  await playerPage.getByRole('button', { name: 'CAST Spark' }).click();
  await playerPage.getByRole('group', { name: 'Pay for Spark' }).getByRole('button', { name: /1ST \(3 LEFT\)$/ }).click();
  await expect(playerPage.getByRole('group', { name: /1ST: 2 of 3 left$/ })).toBeVisible({ timeout: 15_000 });
  await expect(tray).toBeVisible({ timeout: 15_000 });
  await playerPage.keyboard.press('Escape');
  await expect(tray).toBeHidden();
  // A STRESS, told to the player and the GM.
  const stress = playerPage.getByRole('group', { name: 'STRESS', exact: true });
  await stress.getByRole('button', { name: 'STRESS up' }).click();
  await expect(stress).toContainText('1 / 9', { timeout: 15_000 });
  await expect.poll(() => gmSees.map((r) => r.historyString), { timeout: 15_000 }).toContain('Wren: STRESS 0 → 1');
  // Their card says who they are now.
  // The throw brought DICE_ROLLER up in the sidebar.
  await playerPage.getByRole('button', { name: 'CHARACTER_CONTROLS', exact: true }).click();
  await playerPage.getByRole('button', { name: 'MY_CHARACTERS', exact: true }).click();
  const wren = playerPage.locator('.win95-window').filter({ hasText: 'MY_CHARACTERS.EXE' }).getByRole('article', { name: 'Wren', exact: true });
  await expect(wren).toContainText('LEVEL 2 | SOLDIER', { timeout: 15_000 });
  await expect(wren).toContainText('PLAYING NOW');
  await context.close();
});
