// Help for GMs in the system builder (4i; approved mockup docs/mockups/builder-help.html,
// 2026-10-13): one place for every word of it, so the first-time tour, the HELP page and the "?"
// beside each setting can't say different things. A test holds it to the builder's pages, the
// formula engine's functions and the health models, so it can't fall behind them.

import type { BuilderPage } from './builderSession';
import { HEALTH_MODELS } from './setup';

/** Where on the rail a tour step points: a page, SAVE and PUBLISH, or nowhere (the welcome). */
export type TourPlace = BuilderPage | 'publish' | null;
export interface TourStep { at: TourPlace; title: string; text: string }

/** The tour, the first time the builder opens: what a system is, then the rail, top to bottom. */
export const TOUR: TourStep[] = [
  { at: null, title: 'WELCOME TO THE SYSTEM BUILDER', text: 'A system is a game: what it calls things, which parts of CITY_NET it uses, its stats and rules, and its character sheet. You build it page by page down this rail. Nothing reaches your players until you PUBLISH.' },
  { at: 'setup', title: 'SETUP', text: 'Start here: how characters get hurt (one pool of HP, two tracks, harm levels...), how they advance, and how the ruler measures. The rest builds on these answers.' },
  { at: 'words', title: 'WORDS', text: 'What your game calls things. Call HP "Wounds" and credits "Gold", and every window your players see says so. Leave a word blank to keep the app\'s.' },
  { at: 'features', title: 'PARTS', text: 'Which parts of CITY_NET this game uses: the bank, shops, vehicles, GIVE ITEM, SHEET IMPORT... Off only hides; turn one back on and everything it held comes back.' },
  { at: 'rules', title: 'STATS & RULES', text: 'The numbers players fill in, the formulas worked out from them (Defense = 10 + @agility), lookup tables, and the game\'s own dice and rolls. Each formula shows its value on a sample character as you type; GRAPH at the top shows it all as a map of wires instead. Optional rules for the table, like MAGIC, are made on HOUSE RULES, further down.' },
  { at: 'choices', title: 'CHOICES', text: 'What characters pick from, in your game\'s words: classes, backgrounds, feats. Each option gives features, like a bonus, uses that a rest refills, or a roll, unlocked by level. Taking a class more than once is multiclassing.' },
  { at: 'items', title: 'ITEMS', text: 'Things a character carries, wears, attunes to or has installed, each with the features it gives. A slot like ATTUNED limits how many work at once; an INSTALL like CYBERWARE costs against a stat, up to a limit. A shop sells an item by its name.' },
  { at: 'sheet', title: 'CHARACTER SHEET', text: 'How a sheet is laid out. It arranges itself from your stats at first; CUSTOMIZE to move tabs, sections and fields, and to say who sees and changes each one.' },
  { at: 'new_character', title: 'NEW CHARACTER', text: 'Turn it on and a player with a blank sheet is walked through making a character: who they are, the stats (typed, a fixed array, rolled, or bought with points), each list, a kit and starting money. You order the steps and switch any off.' },
  { at: 'levels', title: 'LEVELS', text: 'How characters go up: XP LEVELS from a table you set, MILESTONE when you say, SPEND XP from a price list, IMPROVE BY USE where a stat used rolls to grow, or a mix. Max health per level is set here too.' },
  { at: 'try', title: 'TRY IT', text: 'A test character, to see your rules work: change a stat, take some damage, call a rest, make an NPC. Nothing here is saved to any player.' },
  { at: 'publish', title: 'SAVE AND PUBLISH', text: 'Your work saves itself as a draft while you build. PUBLISH makes it the version the game runs; from the second version on, it shows what will change for anyone playing first.' },
];

export type TopicGroup = 'START' | 'PAGES' | 'REFERENCE';
/** One topic on the HELP page: its words, and the page GO TO opens, or the examples it can open. */
export interface HelpTopic { id: string; group: TopicGroup; title: string; body: string[]; page?: BuilderPage; tour?: true; examples?: true }

/** Each builder page, as its HELP topic explains it. */
const PAGE_TOPICS: { page: BuilderPage; title: string; body: string[] }[] = [
  { page: 'setup', title: 'SETUP', body: [
    'The questions a system starts with: its name, how characters get hurt (the health model), how they advance, and how the map\'s ruler reads distances.',
    'Changing the health model once characters play the system changes their sheets when you publish; the numbers on their tokens are kept.',
  ] },
  { page: 'words', title: 'WORDS', body: [
    'What your game calls the app\'s things: HP, credits, skills, the GM, a shop... Each word has a singular, a plural and a short form, used wherever players see it.',
    'A word left blank keeps the app\'s own, so nothing changes until you choose one.',
  ] },
  { page: 'features', title: 'PARTS', body: [
    'The parts of CITY_NET this game uses, as switches: the bank and its currencies, shops and their catalogues, GIVE ITEM, vehicles, cyberware, initiative, combat, token health, NPC tiers, SHEET IMPORT.',
    'Turning a part off only hides it. Nothing it holds is deleted, and turning it back on brings it all back.',
  ] },
  { page: 'rules', title: 'STATS & RULES', body: [
    'STATS are the numbers players fill in, in groups (abilities, skills...), each with a lowest and highest. FORMULAS work values out from them; TABLES turn a number into another, in bands.',
    'DICE are the game\'s own dice: faces with numbers, signs or symbols that cancel and count. ROLLS are its rolls, in five steps: the dice, how they are read, what is added and compared, special results, and the choices asked before rolling. Each roll gets a die button on the sheet beside what it is rolled by, and TEST ROLL tries it on the sample.',
    'Every formula shows its value on the SAMPLE character as you type, and its mistakes under it. See FORMULAS for what a formula can say.',
    'RANKS are named steps a stat can hold instead of a number (UNTRAINED, TRAINED, EXPERT), each worth a number or a formula. Make them on the RANKS tab from four presets or your own, then a stat HOLDS A RANK on its row, with the highest a new character may start at. Formulas read the stat as its rank\'s worth; the sheet shows a picker of the names.',
    'A formula can be worked out another way while a house rule is on: WITH A RULE, then USE INSTEAD. See HOUSE RULES.',
    'FORMS / GRAPH at the top switches between the boxes and a map of the same system: every stat, formula, table and roll a node, every name a formula reads a wire. Anything changed on one is changed on the other. See THE MAP for what you can do on it.',
  ] },
  { page: 'choices', title: 'CHOICES', body: [
    'The lists a character picks from, in your game\'s words: classes, backgrounds, feats, playbooks, clans. Each list says how many a character picks, whether picks have levels, and whether more can be added later, which is how multiclassing works.',
    'Each option in a list has a name, words for the table, and can have a requirement, a formula like @int >= 13: one that isn\'t met is shown greyed with the reason, and the GM can pick it anyway.',
    'In a levelled list, formulas read each option\'s level as @soldier_level (0 when not taken), the list\'s total as @classes_level, and @level as every levelled list together, unless your system has a stat called level of its own.',
    'Features, what each pick gives (a bonus, uses that a rest refills, a roll, another list to pick from), are made on each option.',
    'A feature can also give an INCREASE, points the player spreads on stats as they go up a level, with a pick from a list allowed instead; and a bonus can be AT LEAST an amount rather than added, or STOP AT a most. An option can GIVE items and money when it is taken, and in a levelled list a class has a HIT DIE for health per level.',
    'A list with a table die can be rolled on: each option gets the numbers that land on it, and players ROLL FOR IT, or pick, as you say.',
    'A list can be picked ON ITS OWN, only THROUGH FEATURES that open it (a specialty at level 3: OPENS A LIST on the feature, with HOW MANY), BOTH (feats at the start and from levels), or EVERYONE HAS IT (what every character has, unlocking by their level). A pick under a feature counts while the feature is unlocked; lower the level and it waits, kept, until it unlocks again.',
    'A long list is quicker from a file: IMPORT on a list reads a table of options and features (from a spreadsheet, or typed), shows what it would add and change and any line with a mistake, and puts it into the draft. DOWNLOAD EXAMPLE gives a file in the right shape for your system; DOWNLOAD THIS LIST gives the list as it is, to keep or to edit and import back.',
  ] },
  { page: 'items', title: 'ITEMS', body: [
    'Three tabs, in the order a system is set up: TYPES (what kinds of thing your game has), SLOTS & INSTALLS (for the games that need them), then ITEMS. The page opens where you left it.',
    'A TYPE is a kind of thing with columns of its own: WEAPONS with a HIT, a DAMAGE and AMMO, ARMOR with a DEFENSE. Start one from a preset or blank; ON THE SHEET shows its table as a player will see it. Every system starts with GEAR. The DEFAULT type, first in the list, is where a line that is no item lands and what a new item starts as: MAKE DEFAULT moves another to the top.',
    'Things a character carries, wears or attunes to that do something: each with a name, its type\'s columns, words, and the features it gives, made as a feature on CHOICES is (a bonus, uses a rest refills, a roll, a change to a roll), never at a level, opening a list or giving an increase.',
    'ITS FEATURES NEED says when they count: CARRIED, WORN, or WORN and in a SLOT. A slot is something each character has so many of, like D&D\'s ATTUNED, three each. Make none and the word never shows.',
    'A shop sells an item by its name, as it sells anything: a catalogue line with the item\'s name is that item. Once the system is running, CATALOGUES.EXE\'s DOWNLOAD ITEMS starts a catalogue of them, prices to fill in; the GM can also hand one out from GIVE.EXE\'s ITEMS.',
    'A long list is quicker from a file: IMPORT under the items reads a table, a section per type headed by its own columns, then what each needs, its cost and words, and the features below. It shows what it would add and change and any line with a mistake, and puts it into the draft. DOWNLOAD EXAMPLE gives a file made from this system; DOWNLOAD THIS LIST gives the items as they are, to keep or to edit and import back.',
    'An INSTALL, like CYBERWARE, is something a character has put in: each item needing it costs against a stat (STRAIN), added to it or taken from it, up to a limit that can be a formula. Past the limit only the GM can install it. An installed item can\'t be sold, and REMOVE gives its cost back.',
  ] },
  { page: 'sheet', title: 'CHARACTER SHEET', body: [
    'The layout players see. Until you CUSTOMIZE it, it arranges itself from your stats, formulas and health model.',
    'Customized, you move tabs, sections and fields, and say who sees each field and who changes it: the player, or only the GM. DOWNLOAD FORM gives the blank PDF players can fill in and upload.',
  ] },
  { page: 'new_character', title: 'NEW CHARACTER', body: [
    'Turn on GUIDED NEW CHARACTER and a player opening a blank sheet is walked through steps instead. Off, they get the blank sheet, as always.',
    'The steps are yours to order and switch off: who they are, the stats, one for each list on CHOICES picked on its own, kits and money. A list made later joins by itself.',
    'Each stats step is set its own way: typed in, a fixed array the player places, rolled (in order, or to place), or a point buy with a range and costs. A stat held as a rank is picked by name, up to its AT START.',
    'KITS are items to start with, each for everyone or for those who picked an option; MONEY is a number or a roll for each currency; and what an option GIVES comes as it is picked. The GM can FILL IT IN for a player, or START OVER; an uploaded sheet finishes it at once.',
  ] },
  { page: 'levels', title: 'LEVELS', body: [
    'How characters go up. XP LEVELS: the GM awards XP and the sheet counts toward the next level. MILESTONE: the GM says when. SPEND XP and IMPROVE BY USE, below. Any mix of them, or none, and levels stay what is typed.',
    'The table fills itself from what level 2 costs and a multiplier for each range of levels. Type over any level for a table that isn\'t an even curve. XP past a level carries into the next.',
    'Going up opens LEVEL_UP.EXE on the player\'s sheet: which class goes up, what the new level unlocks, its picks, its health and its INCREASEs. What each level gained is kept on the sheet, where the GM can put one right.',
    'MAX HEALTH is set here: the token\'s own number, a formula, or per level from each class\'s HIT DIE (or one for all), gained as you pick: the average, rolled, the player\'s choice, rerolled keeping the higher, or rolled to beat the maximum.',
    'SPEND XP is a price list: RAISE A STAT at a cost reading @old and @new, up to a most (a rank a step at a time); AN OPTION from a list at a cost. Each purchase is kept on the sheet, the GM can UNDO any, and PURCHASES WAIT FOR THE GM holds a player\'s for approval. Spending never lowers the XP levels count.',
    'IMPROVE BY USE marks a stat when it is rolled (with a success, any roll, or by hand); at the rest you pick, each marked stat rolls to improve and the marks clear. To start it is Call of Cthulhu\'s: d100 over the stat, then +1d10.',
  ] },
  { page: 'npcs', title: 'NPCS', body: [
    'NPC tiers are difficulties GENERATE_SHEET rolls an NPC from, at a level: HP, defense and any number, each a number, a formula or dice.',
    'An NPC can have a stat block of its own, shorter than the character sheet; only the GM ever sees it.',
  ] },
  { page: 'conditions', title: 'CONDITIONS', body: [
    'What can happen to a character besides losing health: the ten standard conditions, renamed or switched off, and your own, up to sixty.',
    'Each has an icon, a description, how it ends (when removed, after rounds, or at a rest) and modifiers on a stat, a formula or every roll.',
    'A modifier on every roll changes each of the system\'s own rolls made by a character with the condition on their token, named in the log: 4 5 = 9 + 3 - 1 (HURT). TEST ROLL on the ROLLS tab has a switch for each, to see a roll under it.',
  ] },
  { page: 'damage', title: 'DAMAGE TYPES', body: [
    'What kind of hurt a hit is: FIRE, COLD, SLASHING and the rest of the starter set, renamed or switched off, and your own, up to forty. PHYSICAL, ENERGY, KINETIC and EMP start off, for tables that use them.',
    'A hit says its type by name, "2d6 FIRE DMG", so two that are on can\'t share one. Each has an icon (drawn, uploaded or drawn on the pad) and words; at the top, what RESIST, IMMUNE and VULNERABLE mean in your game.',
  ] },
  { page: 'rule_library', title: 'RULE LIBRARY', body: [
    'Rules the app already knows, a card each, to switch on and fill in rather than build: start from a preset named after a game, then change anything.',
    'LUCK is the same switch as LUCK on PARTS: points spent on a roll before it is thrown, +1 or a die each, on every roll or some, refilled by the rests ticked.',
    'WHEN HEALTH RUNS OUT (death saves) is the same switch as DEATH SAVES on PARTS. It starts when the game\'s health runs out, in one of four ways: SAVES COUNTED (D&D 5e), ONE FAIL IS DEATH (Cyberpunk RED), TURNS LEFT (Cities Without Number) or NO ROLL. Players\' characters always go down; friendly and enemy NPCs as WHO GOES DOWN says.',
  ] },
  { page: 'rests', title: 'RESTS', body: [
    'The moments a game refills things: a short rest, a long rest, the end of a scene or a session, and your own. Each says what it refills, in order, and a rest can count as another.',
    'The GM calls one from the GAME tab for everyone or chosen characters, with a preview first.',
  ] },
  { page: 'house_rules', title: 'HOUSE RULES', body: [
    'Rules the GM turns on or off for their table, like MAGIC or GRITTY WOUNDS: each with a name, what it means, and whether a game starts with it on.',
    'Things go under a rule on their own pages, with ONLY WITH: a part on PARTS, a sheet section, a condition, or a formula\'s alternative. While the rule is off they are hidden, never deleted. The GM switches the rules in the GAME tab\'s HOUSE RULES.',
  ] },
  { page: 'try', title: 'TRY IT', body: [
    'A test character for the draft as it stands: change its stats and watch the formulas, hurt and heal it, call a rest, make an NPC from a tier.',
    'Nothing here reaches any player. SAVE AS SAMPLE keeps the test character as the one STATS & RULES checks formulas against.',
  ] },
  { page: 'problems', title: 'PROBLEMS', body: [
    'Everything that would stop the system working: a formula that reads nothing, a loop, a field defined twice... PUBLISH waits until the list is empty.',
    'Each problem says where it is, so you can go and fix it.',
  ] },
];

/** One function a formula can call, as the reference lists it. */
export interface FormulaFunction { name: string; args: string; gives: string; example: string }

/** Every function the formula engine knows (backend systemBuilder/expression.js BUILTINS; a test holds the two together). */
export const FORMULA_FUNCTIONS: FormulaFunction[] = [
  { name: 'has', args: 'x', gives: '1 if the character has that option or feature of CHOICES, else 0', example: 'has(second_wind)' },
  { name: 'min', args: 'a, b, ...', gives: 'The smallest', example: 'min(@str, @dex)' },
  { name: 'max', args: 'a, b, ...', gives: 'The largest', example: 'max(1, @level - 2)' },
  { name: 'floor', args: 'x', gives: 'Rounded down', example: 'floor(@str / 2)' },
  { name: 'ceil', args: 'x', gives: 'Rounded up', example: 'ceil(@level / 3)' },
  { name: 'round', args: 'x', gives: 'The nearest whole number, halves up', example: 'round(@wis * 1.5)' },
  { name: 'abs', args: 'x', gives: 'Without its sign', example: 'abs(@karma)' },
  { name: 'clamp', args: 'x, lowest, highest', gives: 'Kept between lowest and highest', example: 'clamp(@dex - 10, -3, 3)' },
  { name: 'if', args: 'test, then, else', gives: 'One of two, by a test', example: 'if(@level >= 5, 2, 1)' },
];

const REFERENCE: HelpTopic[] = [
  { id: 'formulas', group: 'REFERENCE', title: 'FORMULAS', body: [
    'A formula works a value out from the sheet. @agility reads a stat or another formula; $cwn_soak reads one of the app\'s built-in rules; a table is used like a function, mod(@str).',
    'Numbers, + - * / and brackets; comparisons < <= > >= == != ; and, or, not. A test is true when it isn\'t 0.',
  ] },
  { id: 'map', group: 'REFERENCE', title: 'THE MAP', body: [
    'GRAPH, at the top of STATS & RULES, draws the system as nodes and wires, read left to right: stats on the left, formulas worked out from them, rolls at the end. Every value is the sample character\'s, as the server works it out. Hover a node to light everything it reads and everything that reads it.',
    'Click a node to change it in a panel beside it, with the same boxes FORMS has. + ADD, or the A key, adds a formula, stat, group, table, condition, roll or note where you are looking; Delete removes the node picked.',
    'Drag from a dot onto a formula to make it read that value; drag onto a roll to have it rolled by it. Click a wire, then CUT, to take the name out. A diamond on a wire (×6, ÷2) is something done to a value on its way in, changed in the formula\'s panel.',
    'NOTES are for you only, pinned to a node. Formulas can go into MAP GROUPS of your own, folded and lined up with LINE UP. UNDO and REDO (Ctrl+Z, Ctrl+Y) take back what was done on the map. FIT, the minimap and AUTO-LAYOUT help find your way.',
    'The corner counts PROBLEMS, and a node with one is outlined red. A house rule\'s TRY ON THE MAP shows the numbers with it on, never saved and never changing the game.',
  ] },
  { id: 'dice', group: 'REFERENCE', title: 'DICE', body: [
    'Where a box takes dice (an NPC tier\'s HP and numbers, a rest\'s amounts), write them as 2d6, with numbers and @stats added or taken away: 1d8 + @con_mod.',
    'The number of dice can come from a stat: @level d8, with a space before the d. Dice are rolled on the server, and the result shows in the dice log; TRY IT rolls them too.',
    'A game can have dice of its own, made on STATS & RULES\' DICE tab: any number of faces, each with a number, symbols, or both. Its rolls can use them, and while the game runs they are in the dice menu under THIS GAME\'S DICE.',
  ] },
  { id: 'health', group: 'REFERENCE', title: 'HEALTH MODELS', body: HEALTH_MODELS.map((m) => `${m.label}: ${m.worksLike}. Like ${m.examples}.`) },
  { id: 'sharing', group: 'REFERENCE', title: 'SHARING AND VERSIONS', body: [
    'While you build, your work saves itself as a draft; SAVE saves it now. PUBLISH makes the draft the next version the game runs. From the second version on, PUBLISH first shows what will change for anyone playing, and nothing is ever deleted.',
    'EXPORT in MY SYSTEMS saves a system as a .citysys file to share, or as a .zip with the images uploaded for it. Installing either shows what it holds first; a system already here can be updated or kept beside the new one.',
  ] },
  { id: 'target', group: 'REFERENCE', title: 'WHO SEES THE TARGET', body: [
    'Some games say the number you roll against out loud; most GMs keep it to themselves. A system picks how much of a roll\'s target its players see, at the top of STATS & RULES\' ROLLS tab, and one roll can pick otherwise in its step 3.',
    'Whatever is picked, you see everything, with HIDDEN FROM PLAYERS on the line when something was kept back. The players, a granted editor and the streamer overlay see their version, live and in the history after a reload. A new system starts on GM ONLY.',
    'Below: KES rolls STEALTH, a d20 + 3 against 12, as a player and as you see it. Pick a setting and roll again.',
  ] },
  { id: 'examples', group: 'REFERENCE', title: 'EXAMPLES', examples: true, body: [
    'The built-in games as systems you can look through, read-only, or copy to change: every page filled in by a real game.',
  ] },
];

/** Every topic on the HELP page, in order. */
export const TOPICS: HelpTopic[] = [
  { id: 'start', group: 'START', title: 'GETTING STARTED', tour: true, body: [
    'Build a system down the rail: SETUP, then WORDS, PARTS, STATS & RULES, CHOICES, ITEMS, LEVELS, and the CHARACTER SHEET once you want your own layout. TRY IT to check it works, fix anything in PROBLEMS, then PUBLISH.',
    'Or start from one of the EXAMPLES and change it.',
  ] },
  ...PAGE_TOPICS.map(({ page, title, body }) => ({ id: page, group: 'PAGES' as const, title, body, page })),
  ...REFERENCE,
];

/** The built-in games HELP's EXAMPLES opens to look at (backend systemBuilder/examples.js). */
export const EXAMPLES: { id: string; name: string }[] = [
  { id: 'cwn', name: 'CITIES WITHOUT NUMBER' },
  { id: 'cpr', name: 'CYBERPUNK RED' },
  { id: 'sr6', name: 'SHADOWRUN 6E' },
];

/**
 * The "?" beside each builder setting (components/HelpHint.tsx), by page and setting. Each page's
 * test checks its own are all on screen, so a setting can't lose its "?" unnoticed.
 */
export const HINTS = {
  // SETUP
  'setup.name': 'What players see in the system picker and on every sheet. Two systems can\'t share a name. RENAME changes it at once, in the draft and the published version.',
  'setup.description': 'Shown under the name in MY SYSTEMS, and to anyone installing the system from a file.',
  'setup.author': 'Who made it. It travels with the .citysys file when you share the system.',
  'setup.license': 'The terms others may use it under if you share it, like CC BY 4.0. Leave it blank for a game only your table plays.',
  'setup.health': 'The chosen model\'s own settings: what its pool, tracks, types, levels or locations are called, and how many. The preview beside them is the HEALTH section every sheet starts with.',
  'setup.die': 'A die your game uses that isn\'t listed: d7, or a handful rolled together like 3d8. The dice you pick are offered first whenever a roll is added.',
  // WORDS
  'words.one': 'The word for one of it: 1 Wound, 1 Gold.',
  'words.many': 'The word for more than one: 3 Wounds. Often the same word with an s.',
  'words.short': 'A short form for tight spaces: bars, chips and buttons. HP, GP.',
  'words.readsAs': 'How the term reads in the game with your words, or the app\'s where you left a box empty.',
  // PARTS: the bank's currencies
  'bank.main': 'The main currency is what every bank account\'s balance is in. Prices are in it unless a catalogue names another. MAKE MAIN swaps which one it is.',
  'bank.countedIn': 'Whole numbers (40 Gold), decimals (4.34 credits) or coins (2 gp 5 sp). Amounts are kept in the smallest unit, so nothing is lost to rounding.',
  'bank.symbol': 'A sign written with amounts, like $ or €, before or after the number. Left empty, amounts show the short name, or the name.',
  'bank.decimals': 'How many places after the decimal mark: 2 for dollars and cents.',
  'bank.short': 'A short name written after amounts, like gp. Left empty, the currency\'s name is used.',
  'bank.worth': 'How many of the smallest coin this coin is worth. With copper the smallest, a silver worth 10 copper is 10, and a gold worth 10 silver is 100.',
  'bank.icon': 'Shown beside amounts in BANK.EXE and the shops: one of the five built in, or a PNG, WebP or SVG you upload.',
  'bank.readsAs': 'How an amount looks in the game with these settings.',
  'bank.whale': 'The balance in the main currency at which a player earns the whale celebration. Empty: never.',
  // STATS & RULES
  'rules.id': 'What formulas call this stat, like @str. It is set when the stat is added and never changes, so renaming the stat never breaks a formula.',
  'rules.lowest': 'The lowest it should be. The sheet shows the range under the box, like 3 to 18. Empty: no lowest.',
  'rules.highest': 'The highest it should be, shown with the lowest under the box on the sheet. Empty: no highest.',
  'rules.tiedTo': 'The stat this one goes with, like a skill with its ability (Shoot with Dexterity). A formula still names every stat it reads.',
  'rules.holds': 'A NUMBER, or one of the system\'s rank lists (RANKS): a stat holding a rank shows its name on the sheet and is worth what its rank is worth to a formula.',
  'rules.atStart': 'The highest rank a player may pick making a character (Pathfinder 2e: TRAINED). ANY: no limit. Later, the GM, a level-up INCREASE or XP raises it.',
  'rules.rankPresets': 'A list to start from, to change as you like: PROFICIENCY (Pathfinder 2e), DOTS (World of Darkness), THE LADDER (Fate), SKILL RANKS (Genesys); or an empty one.',
  'rules.rankName': 'What the rank is called, as the sheet shows it: TRAINED, •••, GREAT.',
  'rules.rankWorth': 'What a formula reading the stat gets at this rank: a number, or a formula like 2 + @level.',
  'rules.sample': 'A made-up character\'s value, for checking formulas: FORMULAS works every value out from these. Saved with the draft; players never see it.',
  'rules.formula': 'Written the way the rulebook says it: @ and an id for a stat or another formula, a table by its id like mod(@str), and the functions under INSERT. The line under it says it in words; a name the system hasn\'t got shows there in red with the nearest one to use, since it would count as 0.',
  'rules.value': 'What the formula comes to for the sample character, worked out by the game\'s own engine a moment after you stop typing.',
  'rules.upTo': 'The highest number this row covers. Rows are read top to bottom, and the last one catches anything higher.',
  'rules.gives': 'What a number in this row turns into: the table\'s answer.',
  'rules.tryTable': 'Type a number to see what the table gives for it. Only for checking: nothing is saved.',
  // STATS & RULES: DICE
  'dice.preset': 'Ready-made dice with their symbols: Fate dice, GOOD / GREAT / BAD with symbols that cancel, a d6 with a word. They are added to the dice here, to change as you like.',
  'dice.copy': 'One of the table\'s dice from CUSTOM_DIE.EXE, copied into the system: its numbers kept, its words made symbols. The table\'s own die stays as it was.',
  'dice.name': 'What the dice menu, the rolls and the log call the die, like Good or Omen. Rolls find it by its id, so renaming never breaks one.',
  'dice.faces': 'How many faces the die has, 2 to 100. Faces added to a die of plain numbers carry on the count; on any other die they start blank.',
  'dice.color': 'How the die is drawn in the dice menu: the theme\'s color, or the danger color for a die that works against the roller, like a Bad die.',
  'dice.number': 'What the face adds when a roll sums the dice. On a die with any face below 0, the others show their sign, like +1. Blank: the face adds nothing.',
  'dice.symbols': 'What the face shows, up to 6, the same symbol twice if it shows two. A roll that COUNTS THE SYMBOLS adds them up across its dice.',
  'dice.look': 'How the symbol is drawn on the dice: its MARK, one of the drawn ICONs, your own drawing on a 16 by 16 pad, or a picture you UPLOAD. The log always writes its mark.',
  'dice.mark': 'One or two characters for the symbol, like ✶, written in the log wherever a face shows it. Empty: the first letter of its name.',
  'dice.cancels': 'The symbol this one cancels one for one, like a Hit against a Miss; the other cancels it back. A roll counting the symbols takes the pairs away first.',
  'dice.countsAs': 'Another symbol this one counts as too, like a Crit that is also a Hit. It goes one step only, so a symbol another counts as can\'t count as anything itself.',
  'dice.test': 'A handful of the die thrown on the server, as the table throws it, and its symbols counted. Nothing is saved or written in the log.',
  // STATS & RULES: ROLLS
  // CHOICES (7a2b1)
  'choices.lists': 'The lists a character picks from: classes, backgrounds, feats, playbooks. Each is named in your game\'s words.',
  'choices.names': 'What the list is called, one and many: CLASS and CLASSES. Players see these on their sheet.',
  'choices.picked': 'How characters get this list\'s options. ON ITS OWN: picked from it as a list of its own. THROUGH FEATURES: only under the features that open it, like a specialty at level 3. BOTH: some at the start and more from features, like feats. EVERYONE HAS IT: nothing to pick, every character has them.',
  'choices.picks': 'How many options a character picks from this list: ONE (a class), a number (two backgrounds), or ANY (feats).',
  'choices.again': 'More can be added later, past what was picked first. With levels, this is multiclassing: a second class, each with its own level.',
  'creation.on': 'Off, a new character is a blank sheet. On, a player opening a blank sheet is walked through the steps below. Anyone with a sheet already is never asked.',
  'creation.steps': 'What a player is asked, in this order. Move them with the arrows, and switch off any you don\'t want. A list asked before the stats can\'t offer an option that needs a stat.',
  'creation.statsBy': 'ONE WAY FOR ALL is one step for every stat. GROUP BY GROUP gives each stats group its own step, which you can move and switch off on its own.',
  'creation.way': 'How a player sets these stats in the flow. Until they finish, the sheet won\'t let them type over numbers set any other way than typing. After that, the sheet is theirs as usual.',
  'creation.each': 'The dice for each stat: 3d6, 4d6 drop lowest, 5d6 drop lowest 2, or 2d6 + 6. Rolled once for every stat in the step. It has to fit every stat\'s lowest and highest.',
  'creation.placed': 'IN ORDER, each number lands on the next stat as it comes up. ARRANGE, the player rolls them all, then places them as they like.',
  'creation.points': 'How many points each character has to spend on these stats. Any left over are simply unspent.',
  'creation.buyRange': 'The lowest number a stat can have and the highest it can be bought to. Every stat starts at the lowest, and both have to fit every stat\'s own lowest and highest.',
  'creation.costs': 'What having each number costs in all, so the lowest usually costs 0. 1 FOR 1 adds a point a number. CLIMBING adds a point a number for five, then two. Change any box to make your own.',
  'creation.kits': 'What a character can start with. Give each a name and its items, with commas between them, like Rope, Lantern, 3x Rations. Each is a line in the character\'s inventory when they finish. An item named as one in your catalogues takes that one\'s name and encumbrance.',
  'creation.money': 'What a new character starts with in this money. A number is the same for everyone. A roll is written like 3d6 * 10, in whole pieces of it. Typed in, they say what they have. It is paid into the bank once, as they finish.',
  'creation.numbers': 'The numbers everyone gets, with commas between them, each placed on any stat. There must be at least one for each stat, and each must fit every stat\'s lowest and highest.',
  'creation.statsGroups': 'Switch a group off for numbers nobody sets at creation, like stress. Its stats stay on the sheet, and players aren\'t asked for them here.',
  'choices.levelled': 'Each pick has a level, and its features unlock by it, like a class. Formulas read it as @<option>_level.',
  'choices.table': 'Optional: dice to roll on for this list, like a book\'s "roll your background" table. Picking the dice shares the rolls out evenly over the options; change any of them below. Every roll needs exactly one option.',
  'choices.players': 'How players pick from a list with a table. BY HAND: as any list, the table only here. BY HAND OR ROLL: ROLL FOR IT beside picking, and a roll locks in what it lands on. BY ROLL ONLY: players roll and keep what comes up. Either way, the GM can clear a roll, roll again or pick for them.',
  'choices.die': 'Optional, on a levelled list\'s options, like a class\'s hit die: the die its recovery dice roll at a rest (set up on RESTS). D4 to D20, or OTHER for any size from 2 to 100 sides.',
  'choices.options': 'What a character can pick from this list. A big list, like forty feats, is fine: up to a hundred.',
  'choices.optionName': 'What players see for this option: SOLDIER, DOCKHAND, TOUGH.',
  'choices.description': 'Words for the table about this option, shown when a player picks.',
  'choices.gives': 'What a new character holding this starts with, typed like Crowbar, 3x Rations. Each is a line in their inventory when they finish. Works with the KITS step off. A choice of things is a feature opening a list, each of its options giving one.',
  'choices.giveMoney': 'What a new character holding this starts with in this money, on top of the MONEY step: a number, or a roll like 3d6 * 10 they make when they pick it. Paid into the bank when they finish. Works with the MONEY step off.',
  'choices.requires': 'Optional. A formula that must not be 0 for this to be picked, like @int >= 13. One not met shows greyed with the reason; the GM can pick it anyway. The line under it says it in words and whether the sample character meets it; the formula button beside it writes common ones for you and lists the names it can read.',
  'items.slots': 'What an item may need besides being worn, each character having so many: D&D\'s ATTUNED, three each. An item needing a slot counts only while it is worn and in one. None: every item counts carried or worn.',
  'items.count': 'How many of this slot each character has. The GM can change one character\'s at the table.',
  'items.items': 'The items that do something. A rope or a lantern needs nothing here: it is just a line on a sheet\'s gear.',
  'items.name': 'Its name, as it reads on a sheet\'s gear and in a shop: a catalogue line with this name sells this item.',
  'items.words': 'What the table reads about it: how it looks, where it came from, what it does in words.',
  'items.needs': 'When its features count: CARRIED (in the gear at all), WORN, WORN and in one of the system\'s slots, like ATTUNED, or INSTALLED as one of its installs, like CYBERWARE.',
  'items.installs': 'What an item may be put in as rather than worn: cyberware, implants, bionics. Each costs against a stat or formula with only so much room, like Strain up to Might or Essence down to 0. The player or the GM installs one at the table; past the limit, only the GM.',
  'items.against': 'The stat or formula each one\'s cost counts on, as a bonus does: never written into it, so removing one gives the cost back.',
  'items.way': 'ADDS TO: each cost goes on top, up to the limit (System Strain filling up to Constitution). TAKES FROM: each cost comes off, down to the limit (Essence falling from 6 toward 0).',
  'items.limit': 'How far it may go: a number, or a formula like @might. A player can\'t install past it; the GM can, anyway.',
  'items.weighs': 'Whether an item installed this way still counts toward what is carried, wherever its line is kept. Off, it weighs nothing while installed: a cyberarm is part of you, not in your pack.',
  'items.encumbrance': 'What each character carries against what they can, shown on GEAR as CARRYING 42 / 150 LB · LIGHT. Shown, never enforced: the GM applies a condition by hand if they want one, and formulas can read @carried and @capacity to build your own.',
  'items.countedBy': 'The column it adds up: every type with a NUMBER column of that name counts, one of each times how many. A type without it, like SPELLS, weighs nothing. WEIGHT for pounds or kilos, SLOTS for games that count things.',
  'items.canCarry': 'How much a character can carry: a number, or a formula like @might * 10, worked out as any formula is. Formulas read it as @capacity. Blank: the number carried alone, with no bands.',
  'items.bandMeans': 'Words for the table: what being in this band means in your game, like Speed -10 ft. Shown on the sheet beside CARRYING. Optional.',
  'items.bandCondition': 'NONE, or one of your conditions from CONDITIONS, put on the character\'s token while they are in this band and taken off when they are lighter. The band only takes off what it put on, so one the GM put on by hand stays. A table can switch these off on the GAME tab.',
  'items.bands': 'Words for how loaded a character is, each up to a share of CAN CARRY: LIGHT up to 50%, ENCUMBERED up to 100%, and the word past the last. Name and place them as your game has them, or take them all away.',
  'items.cost': 'What installing it costs against its install\'s stat or formula. Fractions are fine: 0.25.',
  'items.types': 'What kinds of thing your game has, each with columns of its own: WEAPONS with a HIT, a DAMAGE and AMMO, ARMOR with a DEFENSE. Every system starts with GEAR, a WEIGHT and a PRICE; a sheet shows each type as its own table.',
  'items.typeName': 'The type\'s name, as its table on a sheet is headed: WEAPONS.',
  'items.one': 'What one of it is called, where the table says one thing: a Weapon.',
  'items.soldAt': 'The kinds of shop that sell its lines, each tick a kind: every building of that kind sells them, at their prices. None ticked, it is sold nowhere and only given. + NEW SHOP makes a kind of shop of this game\'s own, like an Apothecary, shown dashed; a building can then be one.',
  'items.onSheet': 'Where its lines sit on the sheet\'s GEAR tab: EQUIPPED (worn or wielded) at the top, USABLE (used up or used often: potions, ammo, kits), or PACK for the rest. Only where it is drawn; what a line does is the same in any.',
  'items.column': 'A column of the type\'s table, named as its head reads. Its name can change; what it is underneath stays, so the values filled in keep.',
  'items.kind': 'What the column holds: a NUMBER, TEXT, DAMAGE (dice that are damage), DICE (any other roll: a weapon\'s HIT, shown on a sheet as +5 when it is one d20 and what is added, or healing), a COUNT spent and refilled, or PICK ONE of the words you list. A new kind clears what items had filled in for it.',
  'items.and': 'What the kind needs besides: a NUMBER\'s unit (LB), a COUNT\'s button (FIRE), the rest that refills it and the items it reloads from (Pistol Rounds), PICK ONE\'s words with commas between.',
  'items.import': 'Fill the items from a file: a section per type, headed by its own columns, then needs, cost and words, and their features below. DOWNLOAD EXAMPLE gives one made from this system; DOWNLOAD THIS LIST gives the items as they are, to keep or edit and import back.',
  'items.type': 'Which type this item is: it fills that type\'s columns. Made another type, it keeps only the values of columns both types have. A column left empty is one this item doesn\'t have (no AMMO on a sword): its line on the sheet shows none.',
  'items.price': 'What it costs in the shops: priced and IN SHOPS, it is on sale by itself at the shops its type is sold at, no catalogue needed. A type with a PRICE column of its own keeps it there. A catalogue line of the same name sells it at the line\'s price instead.',
  'items.inShops': 'Whether the shops sell it. On, it needs a price. Off, it is never sold, not even from a catalogue that names it, and is only given, from GIVE.EXE: for a one-of-a-kind ring or a quest item.',
  'choices.features': 'What this pick gives a character, each unlocking at a level in a levelled list. One feature can do several things at once, or be words for the table.',
  'choices.featureName': 'What players see for this feature on their sheet: GUARD STANCE, RALLY.',
  'choices.at': 'The pick\'s level this feature unlocks at: a SOLDIER 3 has every feature at 1, 2 and 3. In a list a feature opens, like a subclass, it is the level of the pick that opened it: CHAMPION\'s features by the FIGHTER\'s level.',
  'choices.text': 'Words for the table: what the feature means in play, shown on the sheet.',
  'choices.resistances': 'RESIST, IMMUNE or VULNERABLE to one of your damage types, or ALL, while the feature is unlocked (an item\'s while it counts: worn, attuned or installed). What each means is on DAMAGE TYPES. Two for one type don\'t stack: IMMUNE beats either, and RESIST with VULNERABLE comes to nothing.',
  'choices.modifiers': 'Adds to a stat, a formula or a health field, by a number or a formula like @mage_level, or with AT LEAST sets it that high unless it is already higher (an Amulet of Health\'s CON 19), counted after every bonus that adds. An ADD may say where it STOPS AT (+2 CON, never past 20): those count first, so two of them never pass it, and the sheet names one that was cut. The token\'s maximum is only ever added to. A stat stays as the player typed it; formulas and rolls read it with this added. An amount reads stats and levels, never a formula. The line under it says it in words with what it comes to for the sample character; the formula button beside it writes common ones for you (PER LEVEL...) and lists the names it can read.',
  'choices.uses': 'Uses the player ticks off on the sheet, as many as a number or a formula, refilled by one of the system\'s rests. With none picked, the GM refills them. The line under the number says how many the sample character gets; the formula button beside it writes common ones for you.',
  'choices.rolls': 'Rolls from STATS & RULES this feature gives, like a spell or a special attack.',
  'choices.changes': 'One of a roll\'s changes this feature lets the character take, like ADVANTAGE on a save.',
  'choices.choice': 'Another list to pick from once this unlocks: a specialty at level 3, a spell, a feat.',
  'choices.opensCount': 'How many picks this feature gives from the list it opens: SKILLED might give three skills. Each is picked under the feature on the sheet.',
  'choices.increase': 'Points the player spreads on stats once this unlocks, as D&D\'s Ability Score Improvement. Chosen when they go up a level.',
  'choices.increasePoints': 'How many points it gives, and the most on any one stat. D&D: 2, at most 2. Pathfinder 2e: 4, at most 1. 13th Age: 3, at most 1.',
  'choices.increaseStats': 'Which stats it may raise: every stat, or one group of them, as ABILITIES.',
  'choices.increaseCap': 'No stat is raised past this, as D&D\'s 20. Leave it blank for no limit.',
  'choices.increaseInstead': 'A list the player may pick one from instead of the points, as D&D\'s feat in place of an Ability Score Improvement. It must be picked THROUGH FEATURES or BOTH.',
  'choices.import': 'Fill this list from a file: paste or upload a table of options and features, PREVIEW what it changes, then APPLY. Names are matched, nothing is deleted, and a line with a mistake is skipped and named. DOWNLOAD EXAMPLE shows the shape; DOWNLOAD THIS LIST keeps a copy first.',
  'rolls.preset': 'A ready-made roll from a game, like a PbtA move or a Blades action, put into the five steps. The roll\'s name and ROLLED BY stay; change anything after.',
  'rolls.dice': 'What is rolled: how many, as a number or a formula like @this, and of which size, or the system\'s own dice. Name a kind, like Hunger, to show it apart and give it effects.',
  'rolls.read': 'How the dice become a number: SUM them, KEEP the HIGHEST or LOWEST few, COUNT SUCCESSES at or over a face, or COUNT THE SYMBOLS on the system\'s own dice.',
  'rolls.compare': 'What is added to the dice, the target the total is held against, and words for where it lands. Each is optional: with none, the roll is its total.',
  'rolls.add': 'A formula added to what the dice come to, like @this + @tie_mod. At the table, conditions that change every roll are added on top. The line under it says it in words with what it comes to for the sample, rolling the first stat in ROLLED BY; the formula button beside it writes common ones (THE STAT ROLLED, ITS MODIFIER) and lists the names it can read.',
  'rolls.against': 'The target the total must meet or beat to succeed, like 13 or @this. ROLL UNDER turns it round: at or under succeeds. Empty: no success or failure. The line under it says the target the sample would roll against; the formula button writes A NUMBER or THE STAT ROLLED for you.',
  'rolls.seen': 'How much of a roll\'s target your players see, for every roll in the system. SHOWN: "vs 12: SUCCESS". VERDICT ONLY: "SUCCESS", never the number. GM ONLY: their total alone; you see it all. HELP\'s WHO SEES THE TARGET shows each.',
  'rolls.rollSeen': 'This roll\'s own, when it shouldn\'t follow the system\'s: a save whose number is on the player\'s sheet anyway can be SHOWN in a GM ONLY game. Needs a target to keep.',
  'rolls.bands': 'Words for the total, read top to bottom like a table: the first band the total isn\'t above is the one shown, like 6− MISS, 7–9 A COST, 10+ A HIT.',
  'rolls.special': 'What the faces themselves can mean: dice that explode, naturals, matches, cancelling, a glitch, a named kind\'s effects, and what happens with no dice.',
  'rolls.explode': 'A die on its highest face, or the face you give, rolls another that is added. ONLY ONCE stops a new die exploding again; FIRST DIE ONLY lets one die explode.',
  'rolls.natural': 'A face that counts before anything is added, like a natural 20: its words show with the result, and it can be a critical success or failure.',
  'rolls.matches': 'Dice showing the same face, like doubles: how many, which face (any, left blank), what it adds and its words. It can be a critical too.',
  'rolls.cancel': 'While counting successes, each die showing this face takes a success away, as a 1 does in some dice pools.',
  'rolls.glitch': 'Too many dice on one face, like 1s on half the dice in SR6: its words show with the result, and other words when there is no success either.',
  'rolls.named': 'Effects for a kind of dice named in step 1, like Hunger: one of them showing a face, on a critical, a success, a failure or any roll, adds its words.',
  'rolls.zero': 'When the dice come to none, like a Blades action with no dots: roll a few anyway and keep the lowest or the highest. It is never a critical.',
  'rolls.changes': 'Choices the player is asked before rolling, like PUSH YOURSELF: each can add dice, add to the total, and cost something. With none, the die button rolls at once.',
  'rolls.cost': 'What the change costs when it is rolled: TAKES from a stat, never below 0, like a Fate point, or ADDS to one, never past its highest, like Blades\' Stress.',
  'rolls.rolledBy': 'The stats, stat groups and formulas this roll goes with. Each gets a die button beside it on the sheet, and @this reads the one rolled.',
  'rolls.test': 'The roll made by the game\'s own engine for the sample character, as the table makes it. Try its changes and conditions here; nothing is saved or logged.',
  'rolls.testFor': 'Which of the stats or formulas it is rolled by to roll for: what @this reads on the sample character.',
  // CHARACTER SHEET
  'sheet.looksLike': 'How the section sets out its fields. LIST: one under another. GRID: side by side in columns. NOTES: a list meant for long text. ITEMS: the character\'s items, where shops and GIVE put what they hand over.',
  'sheet.columns': 'How many fields sit side by side in the grid, 1 to 8.',
  'sheet.kind': 'What the field holds. NUMBER and TEXT take one line, LONG TEXT a box for paragraphs, and PICK ONE a list of choices you write.',
  'sheet.whoSees': 'OWNER AND GM: only the character\'s player and the GM. EVERYONE: other players too, on the card they open from the token.',
  'levels.how': 'The same answer as SETUP\'s. XP LEVELS: the GM awards XP, and the sheet counts toward the next level. MILESTONE: no XP is kept, and the GM levels up whoever they tick. SPEND XP: the GM awards XP, and characters spend it on what it buys. IMPROVE BY USE: a stat used is marked, and rolls to improve at a rest. Pick any of them, or none.',
  'levels.top': 'The most a character can reach, from 2 to 30.',
  'levels.health': 'Where a character\'s max health comes from. AS IT IS: the number on their token, set by hand. A FORMULA: worked out from the sheet, so it follows the stats and levels on its own. PER LEVEL: a die each level, kept as they go up.',
  'levels.healthDie': 'ON EACH CLASS: a level rolls the HIT DIE of the class going up, set on CHOICES. ONE FOR ALL: every level rolls the same die.',
  'levels.healthGain': 'How a level gains health from its die. AVERAGE (FIXED): half the die, rounded up, with nothing to roll. ROLL: rolled in LEVEL_UP.EXE and kept. THE PLAYER CHOOSES: the average, or a roll. REROLL ALL, KEEP HIGHER: every level rolled again, kept if it beats the maximum. ROLL TO BEAT: beat the maximum to gain more.',
  'levels.healthAdds': 'Added to every level, as the sheet is now, so changing a stat recounts them all: @con_mod. Never less than 1 in a level. Level 1 has the full die.',
  'levels.beatWay': 'What is rolled against the current maximum. A POOL: the same dice every level, like 6d10. A DIE PER LEVEL: every level\'s die, with what each level adds.',
  'levels.beatPool': 'How many dice, and which, are rolled to beat the maximum: from 1 to 20.',
  'levels.beatGain': 'The die rolled for what the level gains once the maximum is beaten.',
  'levels.healthFormula': 'Reads stats, formulas and levels, as a formula on STATS & RULES does: 10 + @con * @level. Features that add to max health still add on top.',
  'levels.word': 'What this game calls experience, like KARMA or MARKS. It is one of the words on the WORDS page.',
  'levels.first': 'The XP to go from level 1 to level 2. The rest of the table grows from this.',
  'levels.ranges': 'Each level costs its range\'s multiple of the level before it, so a curve can double early and slow down later. Add a range to change it partway. Level 2 costs what you said, so a multiplier first counts at level 3.',
  'levels.table': 'The running total to reach each level, so what a level doesn\'t need carries into the next, and XP spent on what it buys still counts here. Type over any of them, in blue once you have.',
  'levels.buys': 'What a character can buy with their XP, each at a cost. RAISE A STAT: one step up a stat, a rank to the next rank. AN OPTION: a pick from a list without levels, like a feat. Each purchase is kept on the sheet, and the GM can undo it.',
  'levels.buyIn': 'Which group of stats it raises, or every stat. Each stat in it gets its own BUY on the sheet.',
  'levels.buyCost': 'What one step costs, a number or a formula. @old is the stat as it is, @new as it will be: @new * 5 makes going to 3 cost 15. A ranked stat reads its steps, 0 for the lowest rank.',
  'levels.buyMost': 'The highest it can be bought to. Blank: no end. A ranked stat stops at its top rank either way.',
  'levels.buyFrom': 'The list it buys from. A list with levels goes up by LEVEL UP, so it isn\'t offered. An option already held, or whose requirement isn\'t met, can\'t be bought.',
  'levels.optionCost': 'What an option costs, a number or a formula reading the sheet: 10, or 20 - @int.',
  'levels.improveStats': 'Which group of stats improves by use, or every stat. A stat held as a rank never does: it goes up a step by other ways.',
  'levels.improveMarked': 'What marks a stat to roll at the rest. A SUCCESSFUL ROLL OF IT: rolled against a target, and made. ANY ROLL OF IT: rolled at all. BY HAND ONLY: the player or the GM ticks it. Either can tick or clear one by hand any time.',
  'levels.improveAt': 'The rest each marked stat rolls at. A rest that counts as it does too, so a LONG REST counting as END OF SESSION rolls them.',
  'levels.improveRoll': 'Dice or a formula, rolled for each marked stat: d100, or 1d20 + @int. @this is the stat.',
  'levels.improveOver': 'The roll must come to more than this for the stat to improve: @this, the stat itself, as Call of Cthulhu does; or a number, like 10.',
  'levels.improveGain': 'What an improved stat goes up by: dice or a formula, like 1d10 or 1.',
  'levels.improveMost': 'The highest it can reach this way. Blank: no end. A stat\'s own highest on STATS & RULES holds too.',
  'levels.wait': 'On: a player\'s purchase waits, its XP held, until the GM approves or declines it. Off: it is made at once. The GM\'s own purchases never wait.',
  'sheet.whoChanges': 'THE PLAYER fills it in. ONLY THE GM: the player sees it, but only the GM changes it, like XP or awards.',
  'sheet.hint': 'A short line under the field on the sheet, like where a number comes from.',
  // NPCS
  'npcs.hp': 'The NPC token\'s HP: a number, a formula reading @level, or dice, rolled fresh for each NPC made from the tier. Blank: the token keeps its own.',
  'npcs.defense': 'The NPC token\'s armor, worked out the same way as HP. Blank: the token keeps its own.',
  'npcs.level': 'The level to try the tier at, what @level reads. In play the GM picks the level in ID.EXE, beside GENERATE_SHEET.',
  // CONDITIONS
  'damage.means': 'What the word means in your game, in a line: shown beside a character\'s resistances on the HEALTH page. Left blank, the app\'s words.',
  'damage.worksOut': 'What the word does to a hit\'s number: HALF (rounded down), NONE, DOUBLE, or WORDS ONLY (taken as rolled, the word said beside it). Each part of a hit is worked out on its own.',
  'damage.workOut': 'On: resistances change a hit\'s number as WORKS OUT AS says. Off: every hit is taken as rolled, with its resistances said. A table can change it in the GAME tab\'s HOUSE RULES.',
  'damage.apply': 'How a hit reaches its target after the map\'s attack hits. AUTO takes it off at once; CONFIRM waits on the target\'s HEALTH for the GM or its player to apply; OFF only logs it. A table can change it in the GAME tab\'s HOUSE RULES.',
  'damage.name': 'What a hit says: "2d6 FIRE DMG". Letters, digits, spaces, a hyphen or an apostrophe; no two types that are on may share a name.',
  'damage.icon': 'Shown on the HEALTH page beside a resistance: one of the drawn icons, one you upload, or one you DRAW on the 16 x 16 pad.',
  'damage.description': 'What it is, in a line, shown with the type wherever it is named.',
  // RULE LIBRARY (8c2)
  'library.presets': 'A game\'s numbers written in for you: D&D 5E (three successes or three failures), CYBERPUNK RED (a save each turn, under BODY, harder each time), CITIES WITHOUT NUMBER (six turns, then dead) or NO ROLL. Change anything after; WHO GOES DOWN stays as you set it.',
  'library.word': 'What the sheet and the token say while a character is down: DYING, MORTALLY WOUNDED, TAKEN OUT. Everyone at the table sees the word; only the character\'s player and the GM see the count.',
  'library.way': 'SAVES COUNTED: successes to be stable, failures to be dead. ONE FAIL IS DEATH: a save each turn until stabilized, one miss is death. TURNS LEFT: no roll, dead after so many turns. NO ROLL: only the word.',
  'library.save': 'The dice rolled, which may add the character\'s numbers (1d20 + @wis_mod), and what they must be AT LEAST or UNDER: a number or a formula of their own (@body). Rolled on the server with the character\'s sheet.',
  'library.count': 'How many successes make them stable (still at 0, no more saves), and how many failures kill them. Each from 1 to 10.',
  'library.harder': 'Added to the roll for each save made, so the next is harder: +1 for a game that rolls UNDER, -1 for one that rolls AT LEAST.',
  'library.naturals': 'What the dice showing a number does, before the target is looked at: BACK WITH 1 HP, STABLE, TWO FAILURES (death where one fail is), or DEAD. The number is the dice alone, before anything added.',
  'library.turns': 'How many of their turns they have before they die, counted by the initiative tracker in a fight and by the GM\'s A TURN GOES BY out of one.',
  'library.hurt': 'What a hit does to someone already down: NOTHING MORE, A FAILURE counted (a turn gone, where turns are counted), or DEAD at once.',
  'library.helper': 'STABILIZE: what someone else rolls to bring a dying character back, from their own sheet: one of this game\'s fields with a roll (MEDICINE, FIRST AID, HEAL). None: the GM says STABLE or DEAD by hand.',
  'library.vs': 'What the helper\'s roll must reach: a number, or a formula of the dying character\'s numbers, where @turns is how long they have been down (8 + @turns).',
  'library.then': 'Made: STABLE, AT 0 (no more saves, still at 0), or BACK WITH 1 HP (healed, and up).',
  'library.gets': 'A condition put on them once stabilized, as CITIES WITHOUT NUMBER\'s FRAIL. — nothing for none.',
  'library.again': 'On: going down again while that condition is on is death at once, as FRAIL is. Off: they go down as usual.',
  'library.luckPresets': 'A game\'s luck written in: CYBERPUNK RED (LUCK, +1 a point, any roll, back at the end of a session) or A DICE POOL GAME (EDGE, a die a point, back at the end of a scene). THE MOST reads your own LUCK or EDGE stat where you have one.',
  'library.luckName': 'What the sheet and the log call it: LUCK, EDGE, FATE.',
  'library.luckMost': 'The most a character has: a number, or a formula of their own numbers (@luck). A character starts full.',
  'library.luckEach': 'What each point spent does to the roll: ADDS +1 to the total, or ADDS A DIE of the roll\'s first kind.',
  'library.luckOn': 'Which rolls luck can be spent on: EVERY ROLL from the sheet, or ONLY THESE ROLLS, ticked.',
  'library.luckRefills': 'The rests that bring every character back to their most when the GM calls them. The GM\'s REFILL LUCK on the GAME tab does it any time.',
  'library.who': 'Players\' characters always go down when their health runs out. Tick FRIENDLY NPCS or ENEMY NPCS for theirs to go down too; an NPC left out is out at 0, as today.',
  'damage.readAs': 'How a line of gear or a file names it: the dice, the type, and DMG if you like, in any case.',
  'conditions.chip': 'The short word on the condition\'s chip in a token\'s HEALTH folder, up to 8 letters.',
  'conditions.icon': 'Drawn on the chip beside its word: one of the drawn icons, or one you upload.',
  'conditions.description': 'What it means at the table, shown to everyone who opens its chip, on the sheet or in the token\'s HEALTH folder.',
  'conditions.applied': 'A REMINDER: its modifiers are shown with the condition and change no number. APPLIED: a character whose token has it sees the numbers change on their sheet, Speed halved while Slowed, and back when it comes off. A visual change for you to explain; nothing is enforced at the table, and a table can keep them all reminders on the GAME tab.',
  'conditions.resistances': 'RESIST, IMMUNE or VULNERABLE to one of your damage types, or ALL, while the condition is on a token, APPLIED or a reminder. What each means is on DAMAGE TYPES. Two for one type don\'t stack: IMMUNE beats either, and RESIST with VULNERABLE comes to nothing.',
  'conditions.modifiers': 'What it changes, and how: ADD (-10), TIMES (0.5 halves it, rounded down), SET TO (0) or AT MOST (10), by a number or a formula like @might_mod. They count after every other bonus. Conditions don\'t stack: of two changing one number one way, the stronger counts. ALL ROLLS adds a whole number to every roll. On a condition with A NUMBER, each reads its number as @value: ALL ROLLS ADD -2 * @value takes 2 off every roll for each level.',
  'conditions.number': 'A level the condition has on a token, like Exhaustion 1 to 6. PUT ON AT: the number it goes on at, unless changed when it\'s put on. THE MOST: its highest, and AT THE MOST what happens on reaching it: nothing more, another condition put on (DEAD at Exhaustion 6), or words said in the log. GETTING IT AGAIN adds its number (Exhaustion) or keeps the higher (Frightened). LOWERED BY a rest you pick, or the end of their turn in initiative, each by an amount; neither, and only someone who may change the token lowers it. It comes off when its number reaches 0.',
  'conditions.presets': 'A game\'s own, put in at a click: its name, chip, number, words and modifiers, fitted to your system (a SPEED, a DEXTERITY, a MAX HP, a LONG REST). What your system hasn\'t got is said under them, for you to add. One that changes a stat turns ITS MODIFIERS APPLIED, so the sheet\'s number follows it. Change anything after.',
  'conditions.steps': 'Words for each number, shown when its chip is opened at the table: D&D 2014\'s Exhaustion list, say. None needed when its modifiers say what each number does.',
  'conditions.ends':'WHEN REMOVED: it stays until someone who may change the token\'s health takes it off. AFTER ROUNDS: it counts down with the initiative rounds. AT A REST: it comes off at the rests you pick. AT THE END OF ITS NEXT TURN: it comes off when NEXT ends that character\'s next turn in initiative. WHEN ITS NUMBER REACHES 0: a condition with A NUMBER, lowered to 0. All but WHEN REMOVED come off on their own.',
  'conditions.eachTurn': 'What it does on initiative turns, up to three things, none to start. WHEN: the start or end of its turn, or of the round. DAMAGE and HEAL roll and change HP on their own, or roll only for you to apply. ROLL TO END is a save that takes it off on its number or more. JUST ROLL goes to the log. ROLLED BY THE TABLE rolls at once; THE PLAYER asks the player to roll their character\'s, and you an NPC\'s. Every roll is said in the dice log, and a table can switch these off on the GAME tab.',
  // RESTS
  'rests.refills': 'What the rest puts back, line by line in order: health, a number on the sheet, or a whole section, to its maximum, by an amount or to a number. Rolled for each character. Under an amount, a line says it in words with the least and most it comes to for the sample; the formula button writes DICE or DICE AND A STAT for you.',
  'rests.sample': 'This rest on the sample character, its token hurt to half, worked out the way the game would. Nothing is saved.',
  'rests.recovery': 'A pool each character spends to heal at a rest, like D&D\'s hit dice or 13th Age\'s recoveries. Name it, then choose how many each has, what one heals, where they are spent and what gives them back. The die rolled is the one each class (an option of a levelled list) has as its HIT DIE on CHOICES.',
  'rests.recoveryCount': 'ONE PER LEVEL: a die for each level of each option with a die, so a Fighter 3 / Wizard 2 has three d10s and two d6s. A FORMULA: that many for each character, like 8, or one reading the sheet.',
  'rests.recoveryHeals': 'What spending one heals: its die rolled, once, or once for each level (as 13th Age does), plus a formula like @con_mod. The line under it says the formula in words for the sample.',
  'rests.recoverySpent': 'The rests at which a player may spend them, or ANY TIME, a fight included.',
  'rests.recoverySpend': 'ANY TIME: players spend them from their sheet whenever they like, and SPENT AT is for the table to keep. WHEN THE GM OPENS IT: players spend or tick them off only while the GM has spending open in the GAME tab, for a GM who wants control. The GM can always.',
  'rests.recoveryBack': 'What each rest puts back into the pool: nothing, all of them, half (at least 1), or by an amount, a formula like @level.',
  'rests.diceHere': 'What this rest does with the recovery dice: whether they are spent at it, and what it gives back. The dice are set up once for every rest, under FOR EVERY REST; SETTINGS takes you there.',
  'rests.whatPlayersGet': 'What the settings above give a player on their sheet, and you, in this system\'s own words. It changes as you change them.',
  'rests.finish': 'AT THE GM\'S CALL: a rest the GM calls applies to everyone at once. ON EACH SHEET: it opens a REST panel on each player\'s sheet, where they spend recovery dice, and applies when they press FINISH; NPCs finish at once.',
  // ONLY WITH, on PARTS, CHARACTER SHEET (and the NPC stat block) and CONDITIONS
  'only.alternative': 'A house rule under which this formula is worked out another way, like fewer hit points with GRITTY WOUNDS. Off, it is worked out as written.',
  'only.instead': 'The formula used while the rule is on, written like any other. The sample character\'s value with the rule on shows under it.',
  'only.with': 'The house rule this waits on. While the GM has the rule off it is hidden in the game, never deleted; always means it is always there.',
  // HOUSE RULES
  'house.name': 'What the GM sees beside its checkbox in the GAME tab\'s HOUSE RULES, like MAGIC. Renaming keeps everything under it.',
  'house.description': 'A line on what the rule changes, shown with its checkbox so the GM knows what they are turning on.',
  'house.starts': 'Whether a game begins with the rule on, and how a copy installed from a file arrives. After that it is the GM\'s choice at the table.',
  // TRY IT
  'try.health': 'The health model from SETUP on a pretend token, through the game\'s own rules: what the HEALTH folder shows the GM and the token\'s owner.',
  'try.othersSee': 'What everyone else sees of the token\'s health: the heart monitor and words like WOUNDED, never the numbers or the notes.',
  'try.rules': 'Try the draft with each house rule on or off. Only here: the game keeps the GM\'s choice. Each starts as its STARTS says.',
  'try.level': 'The level the NPC is made at, what @level reads in its tier\'s boxes. In play the GM picks it in ID.EXE.',
} as const;

export type HintKey = keyof typeof HINTS;

/** A topic by its id, or the first. */
export const topicById = (id: string | null | undefined): HelpTopic => TOPICS.find((t) => t.id === id) ?? TOPICS[0];
