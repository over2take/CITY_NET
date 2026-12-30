import { test, expect, type Page } from '@playwright/test';
import fs from 'fs';
import path from 'path';
import { signInAsGm, openBuilder, builderPage } from './helpers';

// Every control in the builder can be reached by the pointer. The builder lives inside the map's
// overlay, which lets clicks through to the 3D map wherever nothing claims them; a control that
// doesn't claim them looks fine and does nothing. INSTALL A FILE's box took neither a click nor a
// dropped file on a real install, and nor did RENAME, CREATE or any "?" hint. Unit tests can't see
// this (they don't lay a page out), and the other journeys only clicked the buttons that happened
// to work and typed with fill(), which never asks what is under the pointer.

const FIXTURE = path.join(__dirname, '..', 'fixtures', 'emberline.citysys');

/**
 * Every visible control in the builder that a click at its centre misses. The rail too: squeezed
 * on a short window, its EXIT TO MAP lay over MY SYSTEMS and PROBLEMS over HELP.
 */
const unreachable = (page: Page) => page.evaluate(() => {
  const root = document.querySelector('[data-testid="builder-screen"]')!;
  const controls = [...root.querySelectorAll('input:not([type=hidden]), textarea, select, button, label, summary, [role=switch], [role=tab], [role=note], [draggable=true]')] as HTMLElement[];
  return controls
    .filter((el) => { const r = el.getBoundingClientRect(); return r.width > 1 && r.height > 1; })
    .filter((el) => {
      // Scrolled to, as a person would, so a control just below the fold isn't counted as covered.
      el.scrollIntoView({ block: 'center', inline: 'center' });
      const r = el.getBoundingClientRect();
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return !(hit && (hit === el || el.contains(hit) || hit.contains(el)));
    })
    .map((el) => {
      const r = el.getBoundingClientRect();
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return `${el.tagName.toLowerCase()} "${(el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 40)}" (under ${hit ? hit.tagName.toLowerCase() : 'nothing'})`;
    });
});

/**
 * Every name and column head out of line with what it names (the alignment pass, R1b): a name beside
 * its field more than 4px above or below the middle of the field's first line, and a column head
 * whose words start more than 4px from its column's. Each page placed its own names by hand, and they
 * drifted up to 50px (FieldName's `beside` now does it); and #root's centred text put a table's
 * cells off their heads. A name is the uppercase words in the first of two columns of a grid.
 */
const misaligned = (page: Page) => page.evaluate(() => {
  const root = document.querySelector('[data-testid="builder-screen"]')!;
  const seen = (el: Element) => { const r = el.getBoundingClientRect(); return r.width > 1 && r.height > 1; };
  const text = (el: Element) => (el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 40);
  const middle = (r: DOMRect) => r.top + r.height / 2;
  const CONTROL = 'input:not([type=hidden]), select, textarea, button:not([role=note]), [role=switch], [role=group]';
  const found: string[] = [];
  for (const grid of root.querySelectorAll('*')) {
    const cs = getComputedStyle(grid);
    if (cs.display !== 'grid' || !seen(grid) || cs.gridTemplateColumns.split(' ').length !== 2) continue;
    const kids = [...grid.children].filter(seen);
    for (let i = 0; i + 1 < kids.length; i += 2) {
      const [name, field] = [kids[i], kids[i + 1]];
      const words = text(name);
      if (!/[A-Z]/.test(words) || words.length > 30 || words !== words.toUpperCase() || name.querySelector('input, select, textarea, button:not([role=note])')) continue;
      // The field's first line: the first button of a group that may wrap, a text box's first line.
      let first = field.matches(CONTROL) ? field : field.querySelector(CONTROL);
      if (first?.matches('[role=group]')) first = first.querySelector('input:not([type=hidden]), select, button:not([role=note]), [role=switch]') ?? first;
      if (!first || !seen(first)) continue;
      const box = first.getBoundingClientRect();
      const line = first.matches('textarea') ? box.top + 12 : middle(box);
      const dy = Math.round(middle((name.querySelector('label, span') || name).getBoundingClientRect()) - line);
      if (Math.abs(dy) > 4) found.push(`name "${words}" ${Math.abs(dy)}px ${dy < 0 ? 'above' : 'below'} its field`);
    }
  }
  for (const th of root.querySelectorAll('thead th')) {
    if (!seen(th) || !text(th)) continue;
    const heads = th.parentElement!.children;
    const row = [...(th.closest('table')!.tBodies[0]?.rows ?? [])].find((r) => r.cells.length === heads.length);
    const cell = row?.cells[[...heads].indexOf(th)];
    const ctl = cell?.querySelector('input:not([type=hidden]), select, textarea, button') || cell?.firstElementChild;
    if (!ctl || !seen(ctl)) continue;
    const range = document.createRange();
    range.selectNodeContents(th);
    const dx = Math.round(range.getBoundingClientRect().left - ctl.getBoundingClientRect().left);
    if (Math.abs(dx) > 4) found.push(`column "${text(th)}" ${Math.abs(dx)}px ${dx < 0 ? 'left' : 'right'} of its column`);
  }
  return [...new Set(found)];
});
/** What a person would find wrong with the page as it stands: a control a click misses, or one out of line. */
const faults = async (page: Page) => [...await unreachable(page), ...await misaligned(page)];

test('every control in the builder takes a click, on every page', async ({ page }) => {
  // Every page, and grows with each: ~25 s on a desktop, past the 2 min default on CI by 7f2b's SPEND XP.
  test.setTimeout(300_000);
  await signInAsGm(page);
  await openBuilder(page);
  const missed: Record<string, string[]> = {};
  for (const [label, name] of [['YOUR SYSTEMS', /^YOUR SYSTEMS/], ['+ NEW', /NEW$/], ['INSTALL A FILE', /^INSTALL A FILE$/]] as const) {
    await page.getByRole('tab', { name }).click();
    missed[`MY SYSTEMS · ${label}`] = await faults(page);
  }
  await page.getByRole('tab', { name: /NEW$/ }).click();
  await page.locator('#systems-new-name').fill(`Clicks ${test.info().retry}`);
  await page.getByRole('button', { name: 'CREATE', exact: true }).click();
  // A condition that changes every roll, so TEST ROLL shows its condition switches (6b3c) when
  // ROLLS is swept: + MODIFIER gives the open condition ALL ROLLS -1.
  await builderPage(page, 'CONDITIONS');
  await page.getByRole('button', { name: '+ MODIFIER' }).click();
  for (const p of ['SETUP', 'WORDS', 'PARTS', 'STATS & RULES', 'RULE LIBRARY', 'CHOICES', 'ITEMS', 'CHARACTER SHEET', 'NEW CHARACTER', 'LEVELS', 'NPCS', 'CONDITIONS', 'DAMAGE TYPES', 'RESTS', 'HOUSE RULES', 'TRY IT']) {
    await builderPage(page, p);
    if (p === 'CHOICES') {
      // A list picking several, with an option, so every box on the page is there (7a2b1); a second
      // list first, for its feature to open (HOW MANY, 7a5a2).
      await page.getByRole('button', { name: '+ LIST' }).click();
      await page.getByRole('button', { name: '+ LIST' }).click();
      await page.getByRole('group', { name: 'A character picks' }).getByRole('button', { name: 'SEVERAL' }).click();
      // Levelled, so the option has its HIT DIE, OTHER open for its sides (R1b).
      await page.getByRole('switch', { name: /LEVELLED/ }).click();
      await page.getByRole('button', { name: '+ OPTION' }).click();
      await expect(page.getByRole('region', { name: 'NEW OPTION option' })).toBeVisible();
      // What it gives, with a roll for the money, so every box of that is there (7c4e).
      await page.getByRole('region', { name: 'NEW OPTION option' }).getByRole('button', { name: 'A ROLL' }).first().click();
      await expect(page.getByRole('region', { name: 'NEW OPTION option' }).getByRole('textbox', { name: /roll$/ }).first()).toBeVisible();
      await page.getByRole('group', { name: 'Hit die' }).getByRole('button', { name: 'OTHER' }).click();
      await expect(page.getByRole('spinbutton', { name: 'Sides' })).toBeVisible();
      // A table to roll on, so PLAYERS PICK and each option's roll are there (7a5b).
      await page.getByRole('combobox', { name: 'Table die' }).selectOption('d6');
      await expect(page.getByRole('group', { name: 'Players pick' })).toBeVisible();
      // A feature open, with uses and a modifier, so every box of the features editor is there (7a2b2).
      await page.getByRole('button', { name: '+ FEATURE' }).click();
      const feature = page.getByRole('group', { name: 'Feature NEW FEATURE' });
      await feature.getByRole('switch', { name: /HAS USES/ }).click();
      await feature.getByRole('button', { name: '+ MODIFIER' }).click();
      await feature.getByRole('combobox', { name: 'OPENS A LIST' }).selectOption({ label: 'NEW CHOICE' });
      await expect(feature.getByRole('spinbutton', { name: 'HOW MANY' })).toBeVisible();
      // RAISES STATS on, so an INCREASE's boxes are there (7d6a): STATS & RULES made a stat before.
      await feature.getByRole('switch', { name: 'RAISES STATS' }).click();
      // The INCREASE's own: a modifier's is named by it (Modifier 1: stops at, 7e1b).
      await expect(feature.getByRole('spinbutton', { name: 'STOPS AT', exact: true })).toBeVisible();
      // TURN INTO AN IMPROVEMENT asked (8L4), swept, and kept as it is.
      await feature.getByRole('button', { name: 'TURN INTO AN IMPROVEMENT' }).click();
      await expect(feature.getByRole('group', { name: 'Turn NEW FEATURE into an improvement' })).toBeVisible();
      missed['CHOICES · turn into an improvement'] = await faults(page);
      await feature.getByRole('button', { name: 'KEEP AS THEY ARE' }).click();
      // A CASTING POOL on (9d2a): a FULL CASTER's nine spell levels, BY AN AMOUNT, swept; then ONE LEVEL's boxes, swept below.
      await feature.getByRole('switch', { name: 'HAS A CASTING POOL' }).click();
      const pool = feature.getByRole('group', { name: 'Casting pool' });
      await pool.getByRole('button', { name: 'BY AN AMOUNT' }).click();
      await expect(pool.getByRole('textbox', { name: 'How much comes back' })).toBeVisible();
      await expect(pool.getByRole('textbox', { name: 'Slots at spell level 9' })).toBeVisible();
      // SPELL HIT and SAVE DC (9d6e2a), swept with it.
      await expect(pool.getByRole('textbox', { name: 'Spell hit' })).toBeVisible();
      await expect(pool.getByRole('textbox', { name: 'Save DC' })).toBeVisible();
      missed['CHOICES · casting pool by spell level'] = await faults(page);
      await pool.getByRole('button', { name: 'ONE LEVEL' }).click();
      await expect(pool.getByRole('textbox', { name: 'The level every slot is cast at' })).toBeVisible();
      // The modifier's formula box with its help open, so SHAPE and INSERT are there (formula box 1).
      await feature.getByRole('button', { name: 'Help writing Modifier 1: by' }).click();
      await expect(feature.getByRole('group', { name: 'Help writing Modifier 1: by' })).toBeVisible();
    }
    if (p === 'ITEMS') {
      // Three tabs (8aL1), each swept as it is. TYPES first, open on a first visit: WEAPONS from its preset with a PICK ONE
      // column too, so every kind's parts are there, and ON THE SHEET under it.
      const itemsTab = (name: string) => page.getByRole('tablist', { name: 'Items' }).getByRole('tab', { name, exact: true });
      await expect(itemsTab('TYPES')).toHaveAttribute('aria-selected', 'true');
      await page.getByRole('region', { name: 'Item types' }).getByRole('group', { name: 'Add an item type' }).getByRole('button', { name: 'WEAPON', exact: true }).click();
      const weapons = page.getByRole('region', { name: 'WEAPONS type' });
      await weapons.getByRole('button', { name: '+ COLUMN' }).click();
      await weapons.getByRole('combobox', { name: 'NEW COLUMN kind' }).selectOption('pick');
      await expect(weapons.getByRole('textbox', { name: 'NEW COLUMN words' })).toBeVisible();
      await expect(weapons.getByRole('button', { name: 'MAKE DEFAULT' })).toBeVisible();
      await expect(weapons.getByRole('group', { name: 'WEAPONS on the sheet' })).toBeVisible();
      // SOLD AT (8a7b2), with a shop of the game's own made, so a dashed chip is there too.
      await weapons.getByRole('textbox', { name: 'New shop name' }).fill('Apothecary');
      await weapons.getByRole('button', { name: 'ADD', exact: true }).click();
      await expect(weapons.getByRole('group', { name: 'WEAPONS sold at' }).getByRole('button', { name: 'Apothecary' })).toHaveAttribute('aria-pressed', 'true');
      // A type of spells too (9d3b1), so LEVELS and CHOICES below can turn LEARNS SPELLS on (9d4c).
      await page.getByRole('region', { name: 'Item types' }).getByRole('group', { name: 'Add an item type' }).getByRole('button', { name: 'SPELL', exact: true }).click();
      await expect(page.getByRole('region', { name: 'SPELLS type' })).toBeVisible();
      missed['ITEMS · TYPES'] = await faults(page);
      // A slot and an install (7e2b, 7e4b), side by side.
      await itemsTab('SLOTS & INSTALLS').click();
      await page.getByRole('button', { name: '+ SLOT' }).click();
      await expect(page.getByTestId('slot-new_slot')).toBeVisible();
      await page.getByRole('button', { name: '+ INSTALL' }).click();
      await expect(page.getByTestId('install-new_install')).toBeVisible();
      missed['ITEMS · SLOTS & INSTALLS'] = await faults(page);
      // ENCUMBRANCE (8a5c): counted, its bands there, CAN CARRY's help open; then the install again, with its WEIGHS row.
      await itemsTab('ENCUMBRANCE').click();
      const encumbrance = page.getByRole('region', { name: 'Encumbrance' });
      await encumbrance.getByRole('button', { name: 'COUNT ENCUMBRANCE' }).click();
      await expect(encumbrance.getByRole('group', { name: 'Band 2' })).toBeVisible();
      await encumbrance.getByRole('button', { name: 'Help writing Can carry' }).click();
      await expect(encumbrance.getByRole('group', { name: 'Help writing Can carry' })).toBeVisible();
      missed['ITEMS · ENCUMBRANCE'] = await faults(page);
      await itemsTab('SLOTS & INSTALLS').click();
      await expect(page.getByRole('group', { name: 'NEW INSTALL: while installed' })).toBeVisible();
      missed['ITEMS · SLOTS & INSTALLS, counting'] = await faults(page);
      // An item open needing the install, so its COST box is there, a WEAPON so a field of each kind is, with a feature
      // giving uses and a modifier.
      await itemsTab('ITEMS').click();
      // From + beside GEAR, the default (8aL2), with FIND typed into so its count is there too.
      await page.getByRole('button', { name: 'Add a Gear' }).click();
      const item = page.getByRole('region', { name: 'NEW GEAR item' });
      await item.getByRole('combobox', { name: 'ITS FEATURES NEED' }).selectOption('new_install');
      await expect(item.getByRole('spinbutton', { name: 'COST' })).toBeVisible();
      await item.getByRole('combobox', { name: 'TYPE', exact: true }).selectOption('weapons');
      await expect(item.getByRole('textbox', { name: 'NEW GEAR DAMAGE' })).toBeVisible();
      // DAMAGE as rows (8b2b): a second part, so its box, TYPE and × are there.
      await item.getByRole('button', { name: 'Add a part to NEW GEAR DAMAGE' }).click();
      await expect(item.getByRole('combobox', { name: 'NEW GEAR DAMAGE part 2 type' })).toBeVisible();
      // PRICE and IN SHOPS under TYPE (8a7a3b1), a new item asking for its price, each name in line.
      await expect(item.getByRole('spinbutton', { name: 'PRICE' })).toBeVisible();
      await expect(item.getByRole('switch', { name: 'NEW GEAR in shops' })).toBeVisible();
      // The WORDS button's help open (2026-12-22), a formula in and read under the box.
      await item.getByRole('button', { name: 'Help writing NEW GEAR words' }).click();
      await item.getByRole('textbox', { name: 'WORDS' }).fill('Hums {1 + 1} times.');
      await expect(item.getByTestId('words-read')).toHaveText('reads: Hums 2 times.');
      missed['ITEMS · an item\'s words helped'] = await faults(page);
      await item.getByRole('button', { name: 'Help writing NEW GEAR words' }).click();
      // IMPORT (8aL3b) open beside the list, swept as it is, then closed again.
      await page.getByRole('group', { name: 'Items from a file' }).getByRole('button', { name: 'IMPORT' }).click();
      await expect(page.getByRole('region', { name: 'Import items' })).toBeVisible();
      missed['ITEMS · IMPORT'] = await faults(page);
      await page.getByRole('region', { name: 'Import items' }).getByRole('button', { name: 'CLOSE' }).click();
      await page.getByRole('searchbox', { name: 'Find an item' }).fill('new');
      await expect(page.getByRole('region', { name: 'Items', exact: true }).getByRole('status')).toHaveText('1 OF 1');
      await item.getByRole('button', { name: '+ FEATURE' }).click();
      const feature = item.getByRole('group', { name: 'Feature NEW FEATURE' });
      await feature.getByRole('switch', { name: /HAS USES/ }).click();
      await feature.getByRole('button', { name: '+ MODIFIER' }).click();
      await expect(feature.getByRole('spinbutton', { name: 'Modifier 1: stops at' })).toBeVisible();
      // The item made a spell (9d6b): its MARK switches and AT HIGHER LEVELS box, swept.
      await item.getByRole('combobox', { name: 'TYPE', exact: true }).selectOption('spells');
      await expect(item.getByRole('switch', { name: 'NEW GEAR RITUAL' })).toBeVisible();
      await expect(item.getByRole('textbox', { name: 'NEW GEAR AT HIGHER LEVELS' })).toBeVisible();
      // Its OWN HIT, and a SAVE with its OWN DC (9d6e2b), both boxes open.
      await item.getByRole('switch', { name: 'NEW GEAR OWN HIT' }).click();
      await expect(item.getByRole('textbox', { name: 'NEW GEAR HIT' })).toBeEnabled();
      // And that HIT A SKILL'S ROLL (2026-12-29): which, and PLUS, swept, then its dice again.
      const ways = item.getByRole('group', { name: 'NEW GEAR OWN HIT rolls' });
      await ways.getByRole('button', { name: 'A SKILL\'S ROLL' }).click();
      await expect(item.getByRole('combobox', { name: / rolls which$/ })).toBeVisible();
      missed['ITEMS · a HIT that is a skill\'s roll'] = await faults(page);
      await ways.getByRole('button', { name: 'TYPED DICE' }).click();
      await item.getByLabel('SAVE', { exact: true }).fill('MIGHT');
      await item.getByRole('switch', { name: 'NEW GEAR OWN DC' }).click();
      await expect(item.getByRole('textbox', { name: 'NEW GEAR own DC' })).toBeEnabled();
      missed['ITEMS · a spell\'s details'] = await faults(page);
      // Its MATERIALS (9d6d2a): the box that finds items; (9d6d2b) an item made from it, opened under it, swept, then taken back.
      await item.getByRole('textbox', { name: 'NEW GEAR: add an item it needs' }).fill('Sweep Ash');
      await item.getByRole('button', { name: 'Make Sweep Ash and need it' }).click();
      await expect(item.getByRole('region', { name: 'Sweep Ash, opened here' })).toBeVisible();
      missed['ITEMS · an item made under a spell'] = await faults(page);
      await item.getByRole('region', { name: 'Sweep Ash, opened here' }).getByRole('button', { name: 'TAKE IT BACK' }).click();
      missed['ITEMS · a spell\'s materials'] = await faults(page);
    }
    if (p === 'STATS & RULES') {
      // A group with a stat, so its table and column heads are there.
      await page.getByRole('button', { name: '+ GROUP' }).click();
      await page.getByRole('button', { name: '+ STAT' }).click();
      await expect(page.getByRole('columnheader', { name: 'LOWEST' })).toBeVisible();
    }
    if (p === 'LEVELS') {
      // XP LEVELS on, with a second range and a level typed over, so all of it is there.
      await page.getByRole('button', { name: 'XP LEVELS' }).click();
      await page.getByRole('button', { name: '+ ANOTHER RANGE' }).click();
      await page.getByRole('textbox', { name: 'Level 3 total' }).fill('5000');
      await expect(page.getByRole('button', { name: 'FILL IT AGAIN' })).toBeVisible();
      missed['LEVELS, the table'] = await faults(page);
      // MAX HEALTH PER LEVEL, gained by ROLL TO BEAT, so the pool's rows are there (7d5d).
      const health = page.getByRole('region', { name: 'Max health' });
      await health.getByRole('button', { name: 'PER LEVEL' }).click();
      await health.getByRole('combobox', { name: 'How health is gained' }).selectOption('beat');
      await expect(health.getByRole('textbox', { name: 'Dice in the pool' })).toBeVisible();
      missed['LEVELS, roll to beat'] = await faults(page);
      // SPEND XP on, with a stat to raise and an option to buy, a cost's help open (7f2b).
      await page.getByRole('button', { name: 'SPEND XP' }).click();
      const spend = page.getByRole('region', { name: 'Spend XP' });
      await spend.getByRole('button', { name: '+ RAISE A STAT' }).click();
      await spend.getByRole('button', { name: '+ AN OPTION' }).click();
      await spend.getByRole('button', { name: 'Help writing RAISE A STAT 1: costs' }).click();
      await expect(spend.getByRole('group', { name: 'Help writing RAISE A STAT 1: costs' })).toBeVisible();
      missed['LEVELS, spend XP'] = await faults(page);
      // IMPROVE BY USE on, its roll's help open (7f3a2).
      await page.getByRole('button', { name: 'IMPROVE BY USE' }).click();
      const improve = page.getByRole('region', { name: 'Improve by use' });
      await improve.getByRole('button', { name: 'Help writing Improvement roll' }).click();
      await expect(improve.getByRole('group', { name: 'Help writing Improvement roll' })).toBeVisible();
      missed['LEVELS, improve by use'] = await faults(page);
      // IMPROVEMENTS (8L2a): one made, POINTS OR A PICK, ONE FOR ALL, so its levels, their strip and words are there.
      const imps = page.getByRole('region', { name: 'Improvements' });
      await imps.getByRole('button', { name: '+ IMPROVEMENT' }).click();
      const imp = imps.getByRole('group', { name: 'Improvement IMPROVEMENT' });
      await imp.getByRole('button', { name: 'POINTS OR A PICK' }).click();
      await imp.getByRole('button', { name: 'ONE FOR ALL' }).click();
      await expect(imp.getByLabel('IMPROVEMENT: where it comes')).toBeVisible();
      missed['LEVELS, improvements'] = await faults(page);
      // LEARNS SPELLS on it (9d4c), UP TO for its box.
      await imp.getByRole('switch', { name: 'TEACHES SPELLS' }).click();
      await imp.getByRole('group', { name: 'Learns spells' }).getByRole('button', { name: 'UP TO', exact: true }).click();
      await expect(imp.getByRole('spinbutton', { name: 'How many may change' })).toBeVisible();
      missed['LEVELS, an improvement teaching spells'] = await faults(page);
      // ON EACH CLASS, for the class's row on CHOICES, swept below.
      await imp.getByRole('button', { name: 'ON EACH CLASS' }).click();
    }
    if (p === 'NEW CHARACTER') {
      // THE STATS open, so how they are asked and the groups are there (7c3a), and a fixed array's numbers (7c3b).
      await page.getByRole('button', { name: 'THE STATS', exact: true }).click();
      await expect(page.getByRole('list', { name: 'Groups asked' })).toBeVisible();
      await page.getByRole('group', { name: 'How they are set' }).getByRole('button', { name: 'A FIXED ARRAY' }).click();
      await expect(page.getByRole('textbox', { name: 'The numbers' })).toBeVisible();
      // And a roll's, for the sweep to read: what it is, and how it is placed (7c3c). Checked here, as
      // the way can only show one at a time.
      missed['NEW CHARACTER array'] = await faults(page);
      await page.getByRole('group', { name: 'How they are set' }).getByRole('button', { name: 'ROLL' }).click();
      await expect(page.getByRole('textbox', { name: 'Each is' })).toBeVisible();
      missed['NEW CHARACTER roll'] = await faults(page);
      // A kit going ONLY IF, so every box of one is there (7c4a).
      missed['NEW CHARACTER roll, before the kits'] = await faults(page);
      await page.getByRole('button', { name: 'KITS', exact: true }).click();
      await page.getByRole('button', { name: '+ KIT' }).click();
      await page.getByRole('combobox', { name: 'NEW KIT goes to' }).selectOption('needs');
      await expect(page.getByRole('textbox', { name: 'ONLY IF' })).toBeVisible();
      missed['NEW CHARACTER kits'] = await faults(page);
      // MONEY set to a roll, so every box of it is there (7c4d).
      await page.getByRole('button', { name: 'MONEY', exact: true }).click();
      await page.getByRole('button', { name: 'A ROLL' }).first().click();
      missed['NEW CHARACTER money'] = await faults(page);
      await page.getByRole('button', { name: 'THE STATS', exact: true }).click();
      // And a point buy's points, range and costs (7c3d).
      await page.getByRole('group', { name: 'How they are set' }).getByRole('button', { name: 'POINT BUY' }).click();
      await expect(page.getByRole('textbox', { name: 'Cost of 15' })).toBeVisible();
    }
    if (p === 'CONDITIONS') {
      // ITS MODIFIERS APPLIED, and a second modifier on a stat, its way and formula box with eˣ open (8a5e2).
      const open = page.getByRole('region', { name: / condition$/ });
      await open.getByRole('group', { name: 'Its modifiers' }).getByRole('button', { name: 'APPLIED' }).click();
      await open.getByRole('button', { name: '+ MODIFIER' }).click();
      await open.getByRole('combobox', { name: 'Modifier 2 target' }).selectOption({ index: 1 });
      await open.getByRole('combobox', { name: 'Modifier 2 way' }).selectOption('times');
      await open.getByRole('button', { name: 'Help writing Modifier 2 amount' }).click();
      await expect(open.getByRole('group', { name: 'Help writing Modifier 2 amount' })).toBeVisible();
      // EACH TURN (8a9b): a save rolled by the player, so ENDS ON is there; a second for damage, so CHANGES HP is; ends next turn.
      await open.getByRole('button', { name: '+ EACH TURN' }).click();
      await open.getByRole('combobox', { name: 'Each turn 1 does' }).selectOption('roll_to_end');
      await open.getByRole('group', { name: 'Each turn 1 rolled by' }).getByRole('button', { name: 'THE PLAYER · THE GM FOR AN NPC' }).click();
      await open.getByRole('button', { name: '+ EACH TURN' }).click();
      await expect(open.getByRole('group', { name: 'Each turn 2 changes HP' })).toBeVisible();
      await open.getByRole('combobox', { name: 'ENDS' }).selectOption('next_turn');
      // A NUMBER (8d2a), swept with every part showing: then it ends when its number reaches 0, and ALL ROLLS takes a formula box.
      await open.getByRole('switch', { name: 'A number' }).click();
      // A preset put in (8d2b), so its line is there; the sweep's system has no Speed, so it says what it couldn't place.
      await open.getByRole('group', { name: 'Presets' }).getByRole('button', { name: 'EXHAUSTION (D&D 5E 2024)' }).click();
      await expect(page.getByRole('status', { name: 'Preset put in' })).toBeVisible();
      await open.getByRole('button', { name: 'ANOTHER CONDITION' }).click();
      await open.getByRole('switch', { name: 'Lowered by a rest' }).click();
      await open.getByRole('switch', { name: 'Lowered at the end of their turn' }).click();
      await open.getByRole('button', { name: '+ WORDS AT 1' }).click();
      await expect(open.getByRole('textbox', { name: 'At 1, words' })).toBeVisible();
      await expect(open.getByRole('button', { name: 'Help writing Modifier 1 amount' })).toBeVisible();
    }
    if (p === 'DAMAGE TYPES') {
      // CRITICAL HITS on A FACE, so its box and IT DOES are there (2026-12-28).
      await page.getByRole('region', { name: 'Critical hits' }).getByRole('button', { name: 'A FACE' }).click();
      await expect(page.getByRole('combobox', { name: 'IT DOES' })).toBeVisible();
      // WHAT AN ATTACK MUST BEAT, FROM THE SHEET, so IT IS and AGAINST RANGED are there too.
      await page.getByRole('region', { name: 'What an attack must beat' }).getByRole('button', { name: 'FROM THE SHEET' }).click();
      await expect(page.getByRole('combobox', { name: 'AGAINST RANGED' })).toBeVisible();
      // WHAT ARMOR TAKES OFF, both halves on, so every box of theirs is there (2026-12-29).
      const armor = page.getByRole('region', { name: 'What armor takes off' });
      await armor.getByRole('button', { name: 'SOME OF IT' }).click();
      await armor.getByRole('button', { name: 'UNTIL IT RUNS OUT' }).click();
      await expect(armor.getByRole('combobox', { name: 'HOW MUCH' })).toHaveCount(2);
      // FROM THE DAMAGE DICE on, a number of its own, so all its boxes are there (2026-12-29).
      await page.getByRole('group', { name: 'From the damage dice' }).getByRole('button', { name: 'ON', exact: true }).click();
      await page.getByRole('combobox', { name: 'Which face' }).selectOption('number');
      await expect(page.getByLabel('This number or more')).toBeVisible();
      // One of the system's own, open with the pad drawn on, so DELETE, DRAW · EDIT and the pad with its preview are there (8b1b).
      await page.getByRole('button', { name: '+ TYPE' }).click();
      const own = page.getByRole('region', { name: 'New type damage type' });
      await own.getByRole('button', { name: 'DRAW' }).click();
      await expect(own.getByRole('group', { name: 'Drawing of New type' })).toBeVisible();
    }
    if (p === 'RULE LIBRARY') {
      // WHEN HEALTH RUNS OUT on, D&D 5E: the save, the count and the naturals there (8c2).
      await page.getByRole('switch', { name: 'When health runs out' }).click();
      await expect(page.getByRole('group', { name: 'On a natural' })).toBeVisible();
      // LUCK on, ONLY THESE ROLLS, so its parts are there (8c5b).
      await page.getByRole('switch', { name: 'Luck', exact: true }).click();
      await page.getByRole('group', { name: 'Luck is on' }).getByRole('button', { name: 'ONLY THESE ROLLS' }).click();
      await expect(page.getByRole('group', { name: 'Refilled by', exact: true })).toBeVisible();
      // STRESS, SANITY AND THE LIKE on, SANITY's preset: a point that CHANGES BY, one it REACHES, and a rest (2026-12-23).
      await page.getByRole('switch', { name: 'Stress, sanity and the like' }).click();
      await page.getByRole('group', { name: 'STRESS presets' }).getByRole('button', { name: 'SANITY' }).click();
      await page.getByRole('region', { name: 'SANITY', exact: true }).getByRole('button', { name: '+ REST' }).click();
      await expect(page.getByRole('group', { name: 'Point 2', exact: true })).toBeVisible();
      // SHARED SPELL SLOTS on, its table there (2026-12-16).
      await page.getByRole('switch', { name: 'Shared spell slots' }).click();
      await expect(page.getByRole('table', { name: 'Shared slots by casting level' })).toBeVisible();
      // KINDS OF ACTION on, its table there (2026-12-16), so a TAKES is asked on CHOICES and ITEMS, swept after it.
      await page.getByRole('switch', { name: 'Kinds of action' }).click();
      await expect(page.getByRole('table', { name: 'The kinds of action' })).toBeVisible();
      // A TURN's examples under it (2026-12-17).
      await expect(page.getByRole('group', { name: 'A TURN examples' })).toContainText('1 + @extra_bonus');
      // MOVES on, a preset's in its table.
      await page.getByRole('switch', { name: 'Moves', exact: true }).click();
      await page.getByRole('button', { name: 'A FANTASY GAME' }).click();
      await expect(page.getByRole('table', { name: 'The moves' })).toBeVisible();
    }
    if (p === 'PARTS') {
      // SHOPS opened, with a shop of the game's own made, so BUYS and its row (name, BUYS, ON, DELETE) are there (8a7b3b).
      await page.getByTestId('part-shops').getByRole('button', { name: /SETTINGS/ }).click();
      await page.getByRole('textbox', { name: 'New shop name' }).fill('Fence');
      await page.getByRole('textbox', { name: 'New shop name' }).press('Enter');
      await expect(page.getByTestId('own-shop-fence')).toBeVisible();
    }
    if (p === 'RESTS') {
      // Recovery dice on, counted by a formula and given back by an amount, so every box is there (R1b).
      const resting = page.getByRole('region', { name: 'Resting' });
      await resting.getByRole('switch', { name: 'Recovery dice' }).click();
      await resting.getByRole('group', { name: 'Each has' }).getByRole('button', { name: 'A FORMULA' }).click();
      await resting.getByRole('group', { name: 'LONG REST gives back' }).getByRole('button', { name: 'BY AN AMOUNT' }).click();
      await expect(resting.getByRole('textbox', { name: 'LONG REST gives back by' })).toBeVisible();
    }
    missed[p] = await faults(page);
    if (p === 'CHOICES') {
      // IMPORT open over the list, a file previewed with a mistake, so its warning and links are there (choices import 2).
      await page.getByRole('button', { name: 'IMPORT', exact: true }).click();
      await page.getByRole('textbox', { name: 'Text to import' }).fill('[options]\nname\nRanger\n[features]\noption, feature, uses, refill\nRanger, Ward, 1, Dawn');
      await page.getByRole('button', { name: 'PREVIEW', exact: true }).click();
      await expect(page.getByRole('status', { name: 'Preview' }).getByRole('alert')).toBeVisible();
      missed[`${p} · IMPORT`] = await faults(page);
    }
    if (p === 'STATS & RULES') {
      // Each of its tabs, not only the first.
      for (const tab of ['FORMULAS', 'TABLES', 'RANKS', 'DICE', 'ROLLS']) {
        await page.getByRole('tab', { name: tab, exact: true }).click();
        // RANKS (7f1b): a list from a preset, so its ranks' rows are there.
        if (tab === 'RANKS') {
          await page.getByRole('group', { name: 'New rank list' }).getByRole('button', { name: '+ PROFICIENCY' }).click();
          await expect(page.getByTestId('ranks-proficiency')).toBeVisible();
        }
        missed[`${p} · ${tab}`] = await faults(page);
        if (tab === 'DICE') {
          // Dice made from a preset, and a symbol's drawing pad and icons open (6c2b2).
          await page.getByRole('group', { name: 'New dice from a preset' }).getByRole('button', { name: 'GOOD / GREAT / BAD' }).click();
          const hit = page.getByRole('group', { name: 'Symbol Hit' });
          await hit.getByRole('group', { name: 'Hit: look' }).getByRole('button', { name: 'DRAW' }).click();
          await expect(hit.getByRole('group', { name: 'Drawing of Hit' })).toBeVisible();
          missed[`${p} · DICE · A DIE AND THE PAD`] = await faults(page);
          await hit.getByRole('group', { name: 'Hit: look' }).getByRole('button', { name: 'ICON' }).click();
          missed[`${p} · DICE · ICONS`] = await faults(page);
        }
      }
      // ROLLS shows one roll at a time: three made from presets, so all its steps and TEST ROLL
      // have something in them. Blades' push with its cost (TAKES or ADDS); Vampire's Hunger dice
      // with their effects and glitch; CWN's save, whose target opens PLAYERS SEE in step 3 (6c4h).
      for (const preset of ['BLADES ACTION', 'VAMPIRE POOL', 'CWN SAVE']) {
        if (preset !== 'BLADES ACTION') await page.getByRole('navigation', { name: 'Rolls' }).getByRole('button', { name: '+ ROLL' }).click();
        await page.getByRole('group', { name: 'New roll from a preset' }).getByRole('button', { name: preset }).click();
        await expect(page.getByTestId('test-roll').getByRole('group', { name: 'Conditions on the sample' })).toBeVisible();
        // A number it moves, step 6 (2026-12-29).
        await page.getByRole('button', { name: '+ MOVE A NUMBER' }).click();
        missed[`${p} · ROLLS · ${preset}`] = await faults(page);
      }
      // ROLLED BY a stat, so a HIT on ITEMS has a skill's roll to pick (2026-12-29).
      await page.getByRole('region', { name: 'Rolled by' }).getByRole('button', { pressed: false }).first().click();
      await page.getByRole('tab', { name: 'STATS', exact: true }).click();
      // A stat holding the rank list, so HOLDS, AT START and the sample's ranks are there (7f1b).
      await page.getByRole('combobox', { name: / holds$/ }).first().selectOption('proficiency');
      await expect(page.getByRole('combobox', { name: / at start, up to$/ }).first()).toBeVisible();
      missed[`${p} · STATS · A RANKED STAT`] = await faults(page);
      // And as a map (5a3a): the map's own controls, then back to FORMS, as the next journeys expect.
      const view = page.getByRole('group', { name: 'View' });
      await view.getByRole('button', { name: 'GRAPH' }).click();
      await expect(page.getByTestId('graph-view')).toBeVisible();
      missed[`${p} · GRAPH`] = await faults(page);
      // A roll's panel on the map (6b4a): the ROLLS tab's steps and TEST ROLL, in the side panel.
      await page.getByTestId('graph-node-roll:blades_action').click();
      await expect(page.getByTestId('graph-panel').getByTestId('test-roll')).toBeVisible();
      missed[`${p} · GRAPH · ROLL PANEL`] = await faults(page);
      await page.keyboard.press('Escape');
      await view.getByRole('button', { name: 'FORMS' }).click();
    }
    if (p === 'CHARACTER SHEET') {
      // The preview's ACTIONS tab (2026-12-22), as the game's sheet has it.
      await page.getByTestId('sheet-preview').getByRole('button', { name: 'ACTIONS', exact: true }).click();
      await expect(page.getByTestId('sheet-preview').getByTestId('actions-tab')).toBeVisible();
      missed[`${p} · ACTIONS`] = await faults(page);
    }
    if (p === 'NPCS') {
      // Its second tab, the tiers.
      await page.getByRole('tab', { name: 'TIERS', exact: true }).click();
      missed[`${p} · TIERS`] = await faults(page);
      await page.getByRole('tab', { name: 'STAT BLOCK', exact: true }).click();
    }
  }
  // A list of choices on the map (7a5c), now CHOICES has made one with levels: its node and panel.
  await builderPage(page, 'STATS & RULES');
  const mapView = page.getByRole('group', { name: 'View' });
  await mapView.getByRole('button', { name: 'GRAPH' }).click();
  await page.getByTestId('graph-node-choices:new_list_2').click();
  await expect(page.getByTestId('graph-panel').getByRole('button', { name: 'GO TO CHOICES' })).toBeVisible();
  missed['STATS & RULES · GRAPH · CHOICES PANEL'] = await faults(page);
  await page.keyboard.press('Escape');
  await mapView.getByRole('button', { name: 'FORMS' }).click();
  // A class's row for an improvement ON EACH CLASS (8L2a), made on LEVELS: its levels LISTED, their strip and words.
  await builderPage(page, 'CHOICES');
  await page.getByRole('list', { name: 'Lists' }).getByRole('button', { name: /LEVELLED/ }).click();
  const levelled = page.getByRole('region', { name: 'NEW OPTION option' });
  await levelled.getByRole('group', { name: 'IMPROVEMENT: its levels' }).getByRole('button', { name: 'LISTED' }).click();
  await expect(levelled.getByLabel('IMPROVEMENT: where it comes')).toBeVisible();
  missed['CHOICES · an improvement\'s levels'] = await faults(page);
  // LEARNS SPELLS on the class's feature (9d4c), now ITEMS has a type of spells: its boxes, UP TO's too, swept.
  await levelled.getByRole('button', { name: /NEW FEATURE/ }).click();
  const teaching = levelled.getByRole('group', { name: 'Feature NEW FEATURE' });
  await teaching.getByRole('switch', { name: 'TEACHES SPELLS' }).click();
  await teaching.getByRole('group', { name: 'Learns spells' }).getByRole('button', { name: 'UP TO', exact: true }).click();
  await expect(teaching.getByRole('spinbutton', { name: 'How many may change' })).toBeVisible();
  missed['CHOICES · a feature teaching spells'] = await faults(page);
  // The other list, without levels: ITS OPTIONS HAVE SPELL LISTS (9d4c).
  await page.getByRole('list', { name: 'Lists' }).getByRole('button').filter({ hasNotText: 'LEVELLED' }).click();
  await expect(page.getByRole('switch', { name: 'ITS OPTIONS HAVE SPELL LISTS' })).toBeVisible();
  missed['CHOICES · a list with spell lists'] = await faults(page);
  // HELP's WHO SEES THE TARGET (6c4h), opened as a GM would from the ROLLS tab: its settings,
  // ROLL AGAIN and the two trays.
  await builderPage(page, 'STATS & RULES');
  await page.getByRole('tab', { name: 'ROLLS', exact: true }).click();
  await page.getByRole('button', { name: 'HOW PLAYERS SEE IT' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'HELP', exact: true })).toBeVisible();
  await expect(page.getByRole('article', { name: 'WHO SEES THE TARGET' })).toBeVisible();
  await expect(page.getByTestId('target-seen-example')).toBeVisible();
  missed['HELP · WHO SEES THE TARGET'] = await faults(page);
  expect(Object.fromEntries(Object.entries(missed).filter(([, v]) => v.length))).toEqual({});
});

test('INSTALL A FILE opens the file picker when clicked, and takes a dropped file', async ({ page }) => {
  await signInAsGm(page);
  await openBuilder(page);
  await page.getByRole('tab', { name: /^INSTALL A FILE$/ }).click();
  const box = page.locator('label').filter({ has: page.getByLabel('System file') });

  // Clicked, as a person would: the system's own file picker opens.
  const [chooser] = await Promise.all([page.waitForEvent('filechooser', { timeout: 5_000 }), box.click()]);
  await chooser.setFiles(FIXTURE);
  await expect(page.getByTestId('install-cover')).toContainText('EMBERLINE (TEST SYSTEM)');

  // Dropped on the box, as dragged from a file explorer: the same preview.
  await page.getByRole('tab', { name: /^YOUR SYSTEMS/ }).click();
  await page.getByRole('tab', { name: /^INSTALL A FILE$/ }).click();
  const text = fs.readFileSync(FIXTURE, 'utf8');
  const files = await page.evaluateHandle((t) => { const d = new DataTransfer(); d.items.add(new File([t], 'emberline.citysys')); return d; }, text);
  // Dropped where a person's pointer would be, so whatever is on top there gets it, as in a browser.
  const at = await box.boundingBox();
  const target = await page.evaluateHandle(({ x, y }) => document.elementFromPoint(x, y), { x: at!.x + at!.width / 2, y: at!.y + at!.height / 2 });
  for (const type of ['dragenter', 'dragover', 'drop']) {
    await target.evaluate((el, [t, d]) => el!.dispatchEvent(new DragEvent(t as string, { bubbles: true, cancelable: true, dataTransfer: d as DataTransfer })), [type, files] as const);
  }
  await expect(page.getByTestId('install-cover')).toContainText('EMBERLINE (TEST SYSTEM)');
});
