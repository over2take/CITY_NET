/**
 * Spells in shops (9d3e; approved mockup docs/mockups/spells-in-shops.html, 2026-12-16, all A): a spell outside a character's classes, or
 * in their book already, isn't sold to them; one too high is, warned of; shops buy back what the GM lets them, spells not unless
 * switched on, and never one learned from a class. The window is told, and the checkout holds to it before anything is charged.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { createRequire } from 'module';
import { makeTestDb, get, run } from './helpers/testDb.js';
import { untilValue, drain } from './helpers/until.js';

process.env.JWT_SECRET = 'test-secret';
process.env.DICE_ANIM_MS = '0';
const require_ = createRequire(import.meta.url);
const { tradeFor, buyRefusal, sellRefusal } = require_('../shops/spellTrade');
const { buysBack } = require_('../systemBuilder/itemTypes');
const { checkDefinition } = require_('../systemBuilder/definition');
const { readItemsFile } = require_('../systemBuilder/itemsImport');
const { PICKS_KEY } = require_('../systemBuilder/choices');
const runtime = require_('../systemBuilder/runtime');
const prices = require_('../shops/catalogueStore');
const socketsFactory = (await import('../sockets/index.js')).default;

const GAME = ({ type = {}, dart = {} } = {}) => ({
  format: 1, name: 'Inkwell', core: { health: { model: 'pool' } },
  stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'wits', label: 'Wits' }] }],
  choices: [
    { id: 'classes', one: 'Class', many: 'Classes', levelled: true, again: true, picks: 2, options: [
      { id: 'mage', label: 'Mage', features: [
        { id: 'arcana', label: 'Arcana', pool: { name: 'SLOTS', shape: 'level', levels: { 1: '2', 2: '1' }, refill: { rests: ['long_rest'], how: 'all' } } },
        { id: 'study', label: 'Study', learns: { count: 2, classes: ['mage'] } },
      ] },
      { id: 'priest', label: 'Priest', features: [{ id: 'prayers', label: 'Prayers', pool: { name: 'PRAYERS', shape: 'level', levels: { 1: '1' }, refill: { rests: ['long_rest'], how: 'all' } } }] },
      { id: 'soldier', label: 'Soldier', features: [] },
    ] },
    { id: 'domains', one: 'Domain', many: 'Domains', spell_lists: true, options: [{ id: 'storm', label: 'Storm', features: [] }] },
  ],
  items: {
    types: [
      { id: 'gear', label: 'GEAR', one: 'Gear', columns: [], sold_at: ['general_store'] },
      { id: 'spells', label: 'SPELLS', one: 'Spell', cast: 'pools', sold_at: ['general_store'], columns: [{ id: 'level', label: 'LEVEL', kind: 'number' }, { id: 'classes', label: 'CLASSES', kind: 'classes' }], ...type },
    ],
    list: [
      { id: 'rope', label: 'Rope', type: 'gear', price: 10 },
      { id: 'glow', label: 'Glow', type: 'spells', price: 10, values: { level: 0, classes: ['mage'] } },
      { id: 'dart', label: 'Frost Dart', type: 'spells', price: 50, values: { level: 1, classes: ['mage'] }, ...dart },
      { id: 'mend', label: 'Mend Flesh', type: 'spells', price: 50, values: { level: 1, classes: ['priest'] } },
      { id: 'gale', label: 'Gale', type: 'spells', price: 60, values: { level: 1, classes: ['storm', 'priest'] } },
      { id: 'star', label: 'Starfall', type: 'spells', price: 900, values: { level: 5, classes: ['mage'] } },
      { id: 'tongue', label: 'Old Tongue', type: 'spells', price: 30, values: { level: 1 } },
    ],
  },
});
const line = (name, type = 'spells') => ({ name, qty: 1, carry: 'stowed', type });
const being = (classes, lines = [], more = {}) => ({ [PICKS_KEY]: { classes: classes.map((option) => ({ option, level: 1 })), ...(more.picks || {}) }, inventory: JSON.stringify(lines), ...(more.learned ? { _learned: more.learned } : {}) });
const owned = (names) => names.map((label) => ({ label, catalogue: 'type:spells' }));

describe('buying', () => {
  const buy = (data) => tradeFor(GAME(), data, []).buy;
  it('a Mage: their own list, one too high warned of, one on no list anyone\'s; another class\'s refused, named', () => {
    const b = buy(being(['mage']));
    expect(b['frost dart']).toEqual({ classes: ['MAGE'] });
    expect(b.glow).toEqual({ classes: ['MAGE'] });
    expect(b['old tongue']).toEqual({ classes: [] });
    expect(b.starfall).toEqual({ classes: ['MAGE'], warn: 'NO SLOT THAT HIGH YET' });
    expect(b['mend flesh']).toEqual({ classes: ['PRIEST'], no: 'PRIEST ONLY' });
    expect(b.gale.no).toMatch(/^(STORM OR PRIEST|PRIEST OR STORM) ONLY$/);
    expect(b).not.toHaveProperty('rope');
  });

  it('two classes, either list; a subclass with a list of its own; no class at all', () => {
    const both = buy(being(['priest', 'mage']));
    expect([both['frost dart'].no, both['mend flesh'].no]).toEqual([undefined, undefined]);
    expect(buy(being(['mage'], [], { picks: { domains: [{ option: 'storm' }] } })).gale.no).toBeUndefined();
    expect(buy(being(['soldier']))['frost dart'].no).toBe('MAGE ONLY');
    expect(buy({})['old tongue'].no).toBeUndefined();
  });

  it('one in their book, carried, stashed or learned: not again', () => {
    expect(buy(being(['mage'], [line(' frost DART ')]))['frost dart'].no).toBe('IN YOUR BOOK');
    expect(buy(being(['mage'], [{ ...line('Frost Dart'), carry: 'stash' }]))['frost dart'].no).toBe('IN YOUR BOOK');
    expect(buy(being(['mage'], [], { learned: { study: ['dart'] } }))['frost dart'].no).toBe('IN YOUR BOOK');
  });

  it('a cart held to it: each reason in words; one of a spell, however asked; gear never', () => {
    const no = (data, ...buys) => buyRefusal(GAME(), data, buys.map(([name, qty = 1]) => ({ name, qty })));
    const mage = being(['mage'], [line('Glow')]);
    expect(no(mage, ['Frost Dart'], ['Rope', 5], ['Old Tongue'])).toBeNull();
    expect(no(mage, ['Starfall'])).toBeNull();
    expect(no(mage, ['Glow'])).toBe('Glow is in your book already.');
    expect(no(mage, ['Mend Flesh'])).toBe('Mend Flesh isn\'t for your classes: priest only. Your GM can still give it to you.');
    expect(no(mage, ['Frost Dart', 2])).toBe('A book keeps one of each spell: one Frost Dart is enough.');
    expect(no(mage, ['Frost Dart'], ['frost dart'])).toBe('A book keeps one of each spell: one Frost Dart is enough.');
    expect(no(mage, ['Something else', 3], [null])).toBeNull();
  });
});

describe('a spell only in an uploaded shop file', () => {
  const { parseCatalogue } = require_('../shops/catalogueParse');
  const { typesOf } = require_('../systemBuilder/itemTypes');
  const marked = () => { const d = GAME(); d.items.types[1].columns.push({ id: 'ritual', label: 'RITUAL', kind: 'mark' }, { id: 'materials', label: 'MATERIALS', kind: 'items' }); return d; };
  const read = (...rows) => parseCatalogue(['[spells]', 'name, price, level, classes, ritual, materials', ...rows].join('\n'), { types: typesOf(marked()) });
  it('its CLASSES by name with ; between, in the game\'s order; a mark yes or no; a wrong one left out, said', () => {
    const out = read('Ray, 70, 1, priest; MAGE, yes, Rope x1', 'Hum, 20, 0, , no, ', 'Storm Call, 60, 1, Storm, , ', 'Bad, 5, 1, Mage; Bard, , ', 'Odd, 5, 1, , maybe, ');
    expect(out.sections['type:spells'].map((e) => [e.name, e.fields])).toEqual([
      ['Ray', { level: 1, classes: ['mage', 'priest'], ritual: true }], ['Hum', { level: 0 }], ['Storm Call', { level: 1, classes: ['storm'] }]]);
    expect(out.problems.map((p) => p.message)).toEqual([expect.stringContaining('CLASSES "Mage; Bard": Some of Mage, Priest, Soldier, Storm'), expect.stringContaining('RITUAL "maybe"')]);
  });

  it('a class by its id or its name, where they differ', () => {
    const d = GAME();
    d.choices[1].options[0].label = 'Storm Domain';
    const out = parseCatalogue('[spells]\nname, price, classes\nA, 5, storm\nB, 5, storm domain', { types: typesOf(d) });
    expect(out.sections['type:spells'].map((e) => e.fields.classes)).toEqual([['storm'], ['storm']]);
  });

  it('held to the same classes, book and slots as one on ITEMS', () => {
    const on = (name, fields) => ({ name, catalogue: 'type:spells', fields });
    const lines = [on('Ray', { level: 1, classes: ['priest'] }), on('Big Ray', { level: 9, classes: ['mage'] }), on('Hum', { level: 0 }), { name: 'Net', catalogue: 'type:gear', fields: {} }];
    const me = being(['mage'], [line('Hum')]);
    const { buy } = tradeFor(GAME(), me, [], lines);
    expect([buy.ray.no, buy['big ray'].warn, buy.hum.no, buy.net]).toEqual(['PRIEST ONLY', 'NO SLOT THAT HIGH YET', 'IN YOUR BOOK', undefined]);
    expect(buyRefusal(GAME(), me, [{ ...lines[0], qty: 1 }])).toContain('Ray isn\'t for your classes');
    expect(buyRefusal(GAME(), me, [{ ...lines[1], qty: 1 }, { ...lines[3], qty: 4 }])).toBeNull();
    expect(buyRefusal(GAME(), me, [{ ...lines[1], qty: 2 }])).toContain('one Big Ray is enough');
    // A line of an item's name is that item, whatever the file says of it.
    expect(buyRefusal(GAME(), me, [{ ...on('Mend Flesh', { classes: ['mage'] }), qty: 1 }])).toContain('priest only');
  });
});

describe('a spell paid for in points', () => {
  const buy = (cost, pool = '4') => {
    const def = GAME();
    def.choices[0].options[0].features[0].pool = { name: 'MANA', shape: 'points', count: pool, refill: { rests: ['long_rest'], how: 'all' } };
    def.items.types[1].columns.push({ id: 'cost', label: 'COST', kind: 'number' });
    const dart = def.items.list.find((i) => i.id === 'dart');
    if (cost !== undefined) dart.values.cost = cost;
    return tradeFor(def, being(['mage']), []).buy['frost dart'];
  };
  it('sold with no warning where the pool could hold its COST; warned of past that, or with no COST to pay', () => {
    expect([buy(3).warn, buy(4).warn, buy(0).warn]).toEqual([undefined, undefined, undefined]);
    expect([buy(5).warn, buy(undefined).warn, buy(3, '0').warn]).toEqual(Array(3).fill('NO SLOT THAT HIGH YET'));
    for (const c of [3, 5, undefined]) expect(buy(c).no).toBeUndefined();
  });
});

describe('selling back', () => {
  const sell = (def, data, name) => sellRefusal(def, data, { label: name, catalogue: 'type:spells' });
  it('starts off for spells, on for the rest; the type or the one item says otherwise', () => {
    const at = (def, id) => { const item = def.items.list.find((i) => i.id === id); return buysBack(def, def.items.types.find((t) => t.id === item.type), item); };
    expect([at(GAME(), 'rope'), at(GAME(), 'dart')]).toEqual([true, false]);
    expect([at(GAME({ type: { buy_back: true } }), 'dart'), at(GAME({ type: { buy_back: true }, dart: { buy_back: false } }), 'dart'), at(GAME({ dart: { buy_back: true } }), 'dart')]).toEqual([true, false, true]);
    const me = being(['mage'], [line('Frost Dart')]);
    expect(sell(GAME(), me, 'Frost Dart')).toBe('SHOPS DON\'T BUY THIS BACK');
    expect(sell(GAME({ dart: { buy_back: true } }), me, 'Frost Dart')).toBeNull();
    expect(sellRefusal(GAME(), me, { label: 'Rope', catalogue: 'type:gear' })).toBeNull();
    expect(sellRefusal(GAME(), me, { label: 'A lucky stone', catalogue: null })).toBeNull();
    // A line from an uploaded file, no item of its name: as its shelf's type.
    expect(sellRefusal(GAME(), me, { label: 'Hex', catalogue: 'type:spells' })).toBe('SHOPS DON\'T BUY THIS BACK');
  });

  it('never one learned from a class, switched on or not', () => {
    const def = GAME({ type: { buy_back: true } });
    const me = being(['mage'], [line('Frost Dart'), line('Glow')], { learned: { study: ['dart'] } });
    expect(sell(def, me, 'Frost Dart')).toBe('LEARNED FROM MAGE, NOT FOR SALE');
    expect(sell(def, me, 'Glow')).toBeNull();
    // Its class gone since: still learned.
    expect(sell(def, being(['priest'], [line('Frost Dart')], { learned: { study: ['dart'] } }), 'Frost Dart')).toBe('LEARNED, NOT FOR SALE');
    expect(tradeFor(def, me, owned(['Frost Dart', 'Glow'])).sell).toEqual({ 'frost dart': 'LEARNED FROM MAGE, NOT FOR SALE' });
  });
});

describe('in the builder and its files', () => {
  it('BUY BACK is on or off; a file says yes, no, or - for its type\'s', () => {
    const bad = (over) => checkDefinition(GAME(over)).problems.filter((p) => /buy_back/.test(p.where)).map((p) => p.message);
    expect(bad({ type: { buy_back: 'yes' } })).toEqual(['On or off']);
    expect(bad({ dart: { buy_back: 1 } })).toEqual(['On, off, or unsaid for its type\'s']);
    expect(bad({ type: { buy_back: true }, dart: { buy_back: false } })).toEqual([]);
    const read = (cell, def = GAME()) => readItemsFile(def, `[spells]\nname, buy back\nFrost Dart, ${cell}`);
    const of = (r) => r.items.list.find((i) => i.id === 'dart').buy_back;
    expect(of(read('yes'))).toBe(true);
    expect(read('yes').changed.items[0].parts).toEqual([{ part: 'buy back', from: '', to: 'yes' }]);
    const said = GAME({ dart: { buy_back: false } });
    expect([of(read('', said)), of(read('-', said)), of(read('no', said))]).toEqual([false, undefined, false]);
    expect(read('no', said).changed.items).toEqual([]);
    expect(read('maybe').skipped[0].message).toBe('Frost Dart: buy back is yes or no, or - for its type\'s, not maybe');
    expect(readItemsFile(GAME(), '[spells]\nname, buy back\nNew One, no').items.list.at(-1).buy_back).toBe(false);
  });

  it('the app is told a game has casting pools, for REFILL POOLS; from an item\'s feature too', () => {
    const told = (def) => runtime.renderOf('sys_x', def).casting;
    expect(told(GAME())).toBe(true);
    const none = GAME();
    none.choices = [];
    expect(told(none)).toBeUndefined();
    none.items.list[0].features = [{ id: 'well', label: 'Well', pool: { name: 'WELL', shape: 'points', count: '3' } }];
    expect(told(none)).toBe(true);
    expect(told({ format: 1, name: 'Bare' })).toBeUndefined();
  });
});

describe('at the checkout', () => {
  const ID = 'sys_5ca1e5ca1e5ca1e5';
  let db;
  let n = 0;
  const boot = async (definition) => {
    prices.clear();
    db = await makeTestDb();
    await run(db, `CREATE TABLE IF NOT EXISTS shop_catalogues (system TEXT NOT NULL, catalogue TEXT NOT NULL, id TEXT NOT NULL,
      name TEXT NOT NULL, price REAL NOT NULL DEFAULT 0, fields TEXT NOT NULL DEFAULT '{}', PRIMARY KEY (system, catalogue, id))`);
    await run(db, 'INSERT INTO custom_systems (id, name, draft, published, version) VALUES (?, ?, ?, ?, 1)', [ID, 'Inkwell', JSON.stringify(definition), JSON.stringify(definition)]);
    await new Promise((ok) => runtime.load(db, ok));
    await run(db, "INSERT INTO global_settings (key, value) VALUES ('game_system', ?)", [ID]);
  };
  const shopping = async (data) => {
    const shop = (await run(db, "INSERT INTO locations (name, x, y, z, shape, building_type) VALUES ('Ink', 0, 0, 0, 'box', 'general_store')")).lastID;
    await run(db, 'INSERT INTO character_sheets (username, system, data, is_npc) VALUES (?, ?, ?, 0)', ['GHOST', ID, JSON.stringify(data)]);
    await run(db, 'INSERT OR REPLACE INTO bank_accounts (username, system, balance, debt) VALUES (?, ?, 1000, 0)', ['GHOST', ID]);
    const emitted = [];
    let connect;
    socketsFactory({ on: (e, cb) => { if (e === 'connection') connect = cb; }, emit: (event, d) => emitted.push({ event, data: d }), to: () => ({ emit: () => {} }) },
      db, { elevatedUsers: new Set(), emitUpdate: vi.fn(), recordAction: vi.fn() });
    const on = {};
    connect({ id: `ink-${(n += 1)}`, on: (e, fn) => { on[e] = fn; }, emit: (event, d) => emitted.push({ event, data: d }), broadcast: { emit: () => {} }, use: () => {}, join: () => {} });
    on.identify('GHOST');
    await drain(db);
    const checkout = async (cart) => {
      emitted.length = 0;
      on.checkoutShop({ locationId: shop, place: true, ...cart });
      return (await untilValue(() => emitted.find((e) => e.event === 'shopCheckout'), Boolean, { label: 'shopCheckout' })).data;
    };
    const balance = async () => (await get(db, "SELECT balance FROM bank_accounts WHERE username = 'GHOST'")).balance;
    const book = async () => JSON.parse(JSON.parse((await get(db, "SELECT data FROM character_sheets WHERE username = 'GHOST'")).data).inventory || '[]').map((l) => l.name);
    return { checkout, balance, book, trade: () => new Promise((ok) => on.shopTrade({}, ok)) };
  };
  const spell = (id, qty = 1) => ({ catalogue: 'type:spells', itemId: `item:${id}`, qty });
  const back = (id) => ({ catalogue: 'type:spells', id: `item:${id}`, qty: 1 });
  beforeEach(() => prices.clear());

  it('a spell of theirs bought and in the book; another class\'s, and one they have, refused with nothing charged', async () => {
    await boot(GAME());
    const t = await shopping(being(['mage']));
    expect(await t.checkout({ buys: [spell('mend')] })).toMatchObject({ ok: false, reason: 'not_for_them', message: expect.stringContaining('Mend Flesh isn\'t for your classes') });
    expect(await t.checkout({ buys: [spell('dart'), spell('mend')] })).toMatchObject({ ok: false });
    expect([await t.balance(), await t.book()]).toEqual([1000, []]);
    expect(await t.checkout({ buys: [spell('dart')] })).toMatchObject({ ok: true, net: 50 });
    expect([await t.balance(), await t.book()]).toEqual([950, ['Frost Dart']]);
    expect(await t.checkout({ buys: [spell('dart')] })).toMatchObject({ ok: false, message: 'Frost Dart is in your book already.' });
    // Not placed by the server, as an older window asks: held to it as well.
    expect(await t.checkout({ buys: [spell('mend')], place: false })).toMatchObject({ ok: false, reason: 'not_for_them' });
    expect(await t.balance()).toBe(950);
    expect(await t.checkout({ buys: [spell('star')], place: false })).toMatchObject({ ok: true, net: 900 });
  });

  it('sold back only where the GM lets it, and never one learned; sold, it leaves the book', async () => {
    await boot(GAME());
    const off = await shopping(being(['mage'], [line('Frost Dart')]));
    expect(await off.checkout({ sells: [back('dart')] })).toMatchObject({ ok: false, reason: 'not_bought', message: 'Frost Dart: shops don\'t buy this back.' });
    expect([await off.balance(), await off.book()]).toEqual([1000, ['Frost Dart']]);
    await boot(GAME({ type: { buy_back: true } }));
    const t = await shopping(being(['mage'], [line('Frost Dart'), line('Glow')], { learned: { study: ['glow'] } }));
    expect(await t.checkout({ sells: [back('glow')] })).toMatchObject({ ok: false, reason: 'not_bought', message: 'Glow: learned from mage, not for sale.' });
    expect(await t.checkout({ sells: [back('dart')] })).toMatchObject({ ok: true });
    expect(await t.book()).toEqual(['Glow']);
    expect(await t.balance()).toBeGreaterThan(1000);
  });

  // Every way a spell can be set, through the real checkout: priced or not, in the shops or kept out, BUY BACK as its type, yes or no, on a
  // type that buys back or doesn't, bought or learned. What each should come to is said here apart from the code that decides it.
  const SETTINGS = [true, false].flatMap((priced) => [undefined, false].flatMap((shops) => [undefined, true, false].map((own) => ({ priced, shops, own,
    id: `s${priced ? 'p' : 'n'}${shops === false ? 'o' : 'i'}${own === undefined ? 't' : own ? 'y' : 'n'}` }))));
  const ALL = (typeBuys) => {
    const def = GAME({ type: { buy_back: typeBuys } });
    def.items.list = SETTINGS.map(({ id, priced, shops, own }) => ({ id, label: `Spell ${id}`, type: 'spells', values: { level: 1, classes: ['mage'] },
      ...(priced ? { price: 40 } : {}), ...(shops === false ? { in_shops: false } : {}), ...(own === undefined ? {} : { buy_back: own }) }));
    return def;
  };
  it.each([true, false])('every setting, its type buying back %s: bought, sold and learned', async (typeBuys) => {
    const def = ALL(typeBuys);
    expect(checkDefinition(def).problems).toEqual([]);
    await boot(def);
    const mage = await shopping(being(['mage']));
    for (const { id, priced, shops } of SETTINGS) {
      // On a shelf only with a price and not kept out.
      const onSale = priced && shops !== false;
      const was = await mage.balance();
      const bought = await mage.checkout({ buys: [spell(id)] });
      expect([id, bought.ok, (await mage.book()).includes(`Spell ${id}`), was - await mage.balance()]).toEqual([id, onSale, onSale, onSale ? 40 : 0]);
    }
    for (const learned of [false, true]) {
      await run(db, 'DELETE FROM character_sheets');
      const t = await shopping(being(['mage'], SETTINGS.map(({ id }) => line(`Spell ${id}`)), learned ? { learned: { study: SETTINGS.map((s) => s.id) } } : {}));
      const told = (await t.trade()).sell;
      for (const { id, priced, own } of SETTINGS) {
        // As the item says, else its type; a learned one never. One with no price is worth nothing, as anything unpriced is.
        const buys = !learned && (own === undefined ? typeBuys : own);
        const was = await t.balance();
        const sold = await t.checkout({ sells: [priced ? back(id) : { label: `Spell ${id}`, qty: 1 }] });
        const paid = await t.balance() - was;
        expect([id, learned, sold.ok, (await t.book()).includes(`Spell ${id}`), paid > 0]).toEqual([id, learned, buys, !buys, buys && priced]);
        // And the window was told the same beforehand.
        expect([id, `spell ${id}` in told]).toEqual([id, !buys]);
      }
    }
  });

  it('one only in an uploaded file refused at the checkout, and the window told', async () => {
    await boot(GAME());
    await run(db, "INSERT INTO shop_catalogues (system, catalogue, id, name, price, fields) VALUES (?, 'type:spells', 'ray', 'Ray', 70, ?)", [ID, JSON.stringify({ level: 1, classes: ['priest'] })]);
    const t = await shopping(being(['mage']));
    expect((await t.trade()).buy.ray).toEqual({ classes: ['PRIEST'], no: 'PRIEST ONLY' });
    expect(await t.checkout({ buys: [{ catalogue: 'type:spells', itemId: 'ray', qty: 1 }] })).toMatchObject({ ok: false, reason: 'not_for_them' });
    expect(await t.balance()).toBe(1000);
  });

  it('the window told the same, of their own sheet', async () => {
    await boot(GAME());
    const t = await shopping(being(['mage'], [line('Glow'), line('Rope', 'gear')]));
    const trade = await t.trade();
    expect(trade.ok).toBe(true);
    expect(trade.buy['mend flesh'].no).toBe('PRIEST ONLY');
    expect(trade.sell).toEqual({ glow: 'SHOPS DON\'T BUY THIS BACK' });
  });
});
