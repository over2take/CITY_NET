// The NPC library's list, and COPY (2026-12-22; approved mockup docs/mockups/npc-library.html: "a new NPC with its own sheet").

const { q, fail } = require('./npcFolders');

/** The label GENERATE_SHEET gives a sheet made from a token with no name. */
const AUTO_LABEL = /^Token #\d+$/;
const parsed = (data) => { try { return JSON.parse(data || '{}') || {}; } catch { return {}; } };
/**
 * An NPC as the library lists it (2026-11-24): its sheet's Name where its label is still the automatic one, and `hp_max`,
 * what a token placed for it starts with (a token using it already, else the sheet's own), or null.
 */
const npcListed = ({ data, token_hp_max, ...row }) => {
  const sheet = parsed(data);
  const name = typeof sheet.name === 'string' ? sheet.name.trim() : '';
  const own = Number(sheet.hp_max);
  const hp = Number.isFinite(token_hp_max) && token_hp_max > 0 ? token_hp_max : Number.isFinite(own) && own > 0 ? own : null;
  return { ...row, npc_label: name && AUTO_LABEL.test(row.npc_label || '') ? name : row.npc_label, hp_max: hp };
};

const rowsOf = (db, system) => q(db, 'all',
  `SELECT cs.id, cs.npc_label, cs.folder, cs.header_id, cs.portrait_url, cs.portrait_crop, cs.token_ring, cs.token_color, cs.updated_at, cs.data,
     (SELECT l.hp_max FROM npc_sheet_links k JOIN locations l ON l.id = k.location_id
       WHERE k.sheet_id = cs.id AND l.hp_max IS NOT NULL ORDER BY k.location_id LIMIT 1) AS token_hp_max,
     (SELECT COUNT(*) FROM npc_sheet_links k JOIN locations l ON l.id = k.location_id WHERE k.sheet_id = cs.id) AS on_map
   FROM character_sheets cs WHERE cs.is_npc = 1 AND cs.system = ?
   ORDER BY cs.folder, cs.npc_label`, [system]);

/** The game's NPCs as the library lists them, and how many tokens on the map use each (2026-12-22). */
const listNpcs = async (db, system) => (await rowsOf(db, system)).map(npcListed);

/** The next name free of "Goblin": "Goblin 2", and of "Goblin 2", "Goblin 3". Read as the library shows them, in capitals. */
const nextName = (name, taken) => {
  const base = name.replace(/\s+\d+$/, '') || name;
  let n = 2;
  while (taken.has(`${base} ${n}`.toUpperCase())) n += 1;
  return `${base} ${n}`;
};

/**
 * Each of `ids` made again: a new NPC with a sheet of its own, on no token, the next name free. In the folder it is in, or in `to`,
 * { folder, header_id }. Its picture is the same file, its token's ring and color the same; its max health is the library's, which may be a token's.
 */
const copyNpcs = async (db, system, ids, to, by) => {
  if (!Array.isArray(ids) || !ids.length) throw fail(400, 'ids is a list of NPCs');
  const rows = await rowsOf(db, system);
  const taken = new Set(rows.map((r) => String(npcListed(r).npc_label).toUpperCase()));
  const made = [];
  for (const id of [...new Set(ids)]) {
    const row = rows.find((r) => r.id === id);
    if (!row) continue;
    const sheet = parsed(row.data);
    const { npc_label: name, hp_max: hp } = npcListed(row);
    const called = nextName(name, taken);
    taken.add(called.toUpperCase());
    if (sheet.name === name) sheet.name = called;
    if (hp) sheet.hp_max = hp;
    const { lastID } = await q(db, 'run',
      'INSERT INTO character_sheets (username, system, data, is_npc, npc_label, portrait_url, portrait_crop, token_ring, token_color, folder, header_id) VALUES (?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?)',
      [by, system, JSON.stringify(sheet), called, row.portrait_url, row.portrait_crop, row.token_ring, row.token_color, to ? to.folder : row.folder, to ? to.header_id : row.header_id]);
    made.push({ id: lastID, npc_label: called });
  }
  if (!made.length) throw fail(404, 'NPC not found');
  return { made };
};

module.exports = { listNpcs, copyNpcs, nextName };
