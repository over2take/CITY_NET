// A small game and a character of it for the character file's tests: levels, a feature with uses and one moving HP MAX, gear
// with a count, rests that refill and one that only counts days, luck, money and conditions that change numbers.

const WRENKEEP = {
  format: 1,
  name: 'Wrenkeep',
  core: { health: { model: 'pool' }, advancement: ['levels'] },
  stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'might', label: 'Might' }] }],
  sheet: {
    sections: [
      { id: 'who', label: 'WHO', layout: 'list', fields: [{ id: 'name', label: 'Name', type: 'text' }, { id: 'days', label: 'Days', type: 'number' }] },
      { id: 'abilities', label: 'ABILITIES', layout: 'grid', fields: [{ id: 'might', label: 'Might', type: 'number' }] },
      { id: 'body', label: 'BODY', layout: 'grid', fields: [
        { id: 'hp', label: 'HP', type: 'number', source: 'token_hp', maxField: 'hp_max' },
        { id: 'hp_max', label: 'HP MAX', type: 'number', source: 'token_hp_max' },
        { id: 'fatigue', label: 'Fatigue', type: 'number' },
        { id: 'resolve', label: 'Resolve', type: 'number', maxField: 'resolve_max' },
        { id: 'resolve_max', label: 'Resolve max', type: 'number' },
      ] },
    ],
  },
  choices: [
    { id: 'classes', one: 'Class', many: 'Classes', levelled: true, options: [
      { id: 'soldier', label: 'Soldier', die: 10, features: [{ id: 'second_wind', label: 'Second Wind', uses: { count: '2', refill: 'short_rest' } }] },
    ] },
    { id: 'feats', one: 'Feat', many: 'Feats', options: [
      { id: 'tough', label: 'Tough', features: [{ id: 'toughness', label: 'Toughness', modifiers: [{ target: 'hp_max', amount: '3' }] }] },
    ] },
  ],
  levels: { top: 8, first: 100, ranges: [{ to: 8, x: 2 }] },
  luck: { name: 'Luck', most: '3', each: 'plus', on: 'all', refills: ['end_of_session'] },
  currencies: [{ id: 'gold', name: 'Gold', short: 'gp', debt: true }, { id: 'honor', name: 'Honor' }],
  rests: {
    short_rest: { refills: [{ what: 'resolve', how: 'by', amount: '1d4' }] },
    long_rest: { counts_as: ['short_rest'], refills: [{ what: 'health', how: 'by', amount: '1' }, { what: 'fatigue', how: 'by', amount: '-1' }, { what: 'days', how: 'by', amount: '1' }] },
  },
  conditions: { sapped: { name: 'Sapped', applied: true, modifiers: [{ target: 'might', amount: '-2' }] } },
};

/** Wren as they stand after a hard day: a seat, a turn and conditions on them which are the table's and not theirs. */
const WREN = {
  name: 'Wren', might: 14, days: 12, fatigue: 3, resolve: 1, resolve_max: 6, notes: 'Owes Sam a drink',
  _choices: { classes: [{ option: 'soldier', level: 4 }], feats: [{ option: 'tough' }] },
  _uses: { second_wind: 2 }, _luck: 1, _xp: 700, _marks: { might: true },
  inventory: JSON.stringify([{ name: 'Rope', qty: 2, carry: 'carried', color: 'Blue' }, { name: 'Lantern', qty: 1, note: 'Cracked' }]),
  _conditions_applied: ['sapped'], _turn: { fight: true, spent: {} }, _rest_call: { rest: 'long_rest' },
  in_vehicle: 'Van', vehicle_seat: 'driver', portrait_shadow_filter: 1,
};

module.exports = { WRENKEEP, WREN };
