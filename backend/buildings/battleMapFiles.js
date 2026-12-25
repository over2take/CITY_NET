const fs = require('fs');
const { uploadedFile } = require('../uploadsRoot');

// The images of battle maps. One is stored once however many buildings and bridges use it (routes/battle_maps.js), so it is
// deleted only when the last of them lets go of it. A saved map can still need one of a bridge's (bridges/battleMaps.js).

const USED = `SELECT EXISTS (SELECT 1 FROM battle_maps WHERE image_url = $url)
  OR EXISTS (SELECT 1 FROM saved_maps WHERE instr(overpass_battle_maps_data, $url) > 0) AS used`;

/** Delete those of these images nothing uses any more. Called once their rows are gone. */
const deleteUnused = (db, urls, cb = () => {}) => {
  const [url, ...rest] = new Set(urls);
  if (url === undefined) return cb();
  db.get(USED, { $url: url }, (err, row) => {
    const file = uploadedFile(url);
    if (!err && !row.used && file && fs.existsSync(file)) fs.unlinkSync(file);
    deleteUnused(db, rest, cb);
  });
};

module.exports = { deleteUnused };
