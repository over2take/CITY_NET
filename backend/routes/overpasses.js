const express = require('express');
const { authenticate } = require('../middleware/auth');
const bridgeDetails = require('../bridges/details');
const { changeOf } = require('../history');

module.exports = (db, io, { emitUpdate, recordAction }) => {
  const router = express.Router();

  router.get('/', (req, res) => {
    // How many battle maps each has: one with any is still a bridge once its water is gone (utils/bridges.ts).
    db.all(`SELECT o.*, (SELECT COUNT(*) FROM battle_maps WHERE location_id = -1 - o.id) AS battle_maps FROM overpasses o ORDER BY o.id ASC`, [], (err, rows) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json(rows);
    });
  });

  router.post('/', authenticate, (req, res) => {
    // One, or all of a city's at once: everyone's map is fetched and drawn again after each request, seconds each time on a large one.
    const many = Array.isArray(req.body), overpasses = many ? req.body : [req.body];
    if (!overpasses.length || overpasses.some((o) => !o?.points || o.height == null || o.width == null || o.ramp_length == null)) {
      return res.status(400).json({ error: 'points, height, width, and ramp_length are required' });
    }
    // One statement, so all of them are stored or none.
    db.all(
      `INSERT INTO overpasses (points, height, width, ramp_length, ramp_length_start, ramp_length_end, pillar_spacing) VALUES ${overpasses.map(() => '(?, ?, ?, ?, ?, ?, ?)').join(', ')} RETURNING id`,
      overpasses.flatMap((o) => [typeof o.points === 'string' ? o.points : JSON.stringify(o.points), o.height, o.width, o.ramp_length, o.ramp_length_start ?? null, o.ramp_length_end ?? null, o.pillar_spacing ?? 12]),
      (err, rows) => {
        if (err) return res.status(500).json({ error: err.message });
        const ids = rows.map((row) => row.id);
        recordAction('overpass_create', many ? { ids } : { id: ids[0] }, changeOf(req));
        emitUpdate();
        res.json(many ? { ids, message: `Stored ${ids.length} overpasses` } : { id: ids[0], message: 'Overpass created' });
      }
    );
  });

  /**
   * Change what a bridge is called, what's said about it, or how it looks. Only the fields sent are changed, and an
   * empty one goes back to automatic. For the GM and players they gave editing rights, as with a building.
   */
  router.put('/:id', authenticate, (req, res) => {
    const { changes, error } = bridgeDetails.readChanges(req.body);
    if (error) return res.status(400).json({ error });
    db.get('SELECT * FROM overpasses WHERE id = ?', [req.params.id], (err, row) => {
      if (err) return res.status(500).json({ error: err.message });
      if (!row) return res.status(404).json({ error: 'Overpass not found' });
      bridgeDetails.update(db, row.id, changes, (err2) => {
        if (err2) return res.status(500).json({ error: err2.message });
        recordAction('overpass_update', {
          id: row.id, old_data: Object.fromEntries(Object.keys(changes).map((field) => [field, row[field]])),
        });
        emitUpdate();
        res.json({ id: row.id, ...changes });
      });
    });
  });

  /** A highway that goes on from one of its ends: it is the same one, only longer, so all that is said about it stays. */
  router.put('/:id/path', authenticate, (req, res) => {
    const { changes, error } = bridgeDetails.readPath(req.body);
    if (error) return res.status(400).json({ error });
    db.get('SELECT * FROM overpasses WHERE id = ?', [req.params.id], (err, row) => {
      if (err) return res.status(500).json({ error: err.message });
      if (!row) return res.status(404).json({ error: 'Overpass not found' });
      bridgeDetails.setPath(db, row.id, changes, (err2) => {
        if (err2) return res.status(500).json({ error: err2.message });
        recordAction('overpass_path', { id: row.id, old_data: Object.fromEntries(bridgeDetails.PATH.map((field) => [field, row[field]])) }, changeOf(req));
        emitUpdate();
        res.json({ id: row.id, message: 'Overpass made longer' });
      });
    });
  });

  router.delete('/:id', authenticate, (req, res) => {
    const { id } = req.params;
    db.get('SELECT * FROM overpasses WHERE id = ?', [id], (err, row) => {
      if (err) return res.status(500).json({ error: err.message });
      if (!row) return res.status(404).json({ error: 'Overpass not found' });
      db.run('DELETE FROM overpasses WHERE id = ?', [id], (err2) => {
        if (err2) return res.status(500).json({ error: err2.message });
        recordAction('overpass_delete', { id, data: row }, changeOf(req));
        emitUpdate();
        res.json({ message: 'Overpass deleted' });
      });
    });
  });

  return router;
};
