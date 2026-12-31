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
    const { points, height, width, ramp_length, ramp_length_start, ramp_length_end, pillar_spacing } = req.body;
    if (!points || height == null || width == null || ramp_length == null) {
      return res.status(400).json({ error: 'points, height, width, and ramp_length are required' });
    }
    const pointsJson = typeof points === 'string' ? points : JSON.stringify(points);
    db.run(
      `INSERT INTO overpasses (points, height, width, ramp_length, ramp_length_start, ramp_length_end, pillar_spacing) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [pointsJson, height, width, ramp_length, ramp_length_start ?? null, ramp_length_end ?? null, pillar_spacing ?? 12],
      function (err) {
        if (err) return res.status(500).json({ error: err.message });
        recordAction('overpass_create', { id: this.lastID }, changeOf(req));
        emitUpdate();
        res.json({ id: this.lastID, message: 'Overpass created' });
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
