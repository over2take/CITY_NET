const express = require('express');
const { authenticate } = require('../middleware/auth');
const { changeOf } = require('../history');
const { deleteByIds } = require('../bulk');

// Six values each, and SQLite takes 32,766 in a statement. Each statement is a write to the disk of its own: one a road took 31 seconds for 200
// of them on a slow disk (2026-12-27), the city looking stuck at "Save roads".
const ROADS_AT_ONCE = 5000;

module.exports = (db, io, { emitUpdate, recordAction }) => {
  const router = express.Router();

  router.get('/', (req, res) => {
    db.all('SELECT * FROM roads', [], (err, rows) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json(rows);
    });
  });

  router.post('/', authenticate, (req, res) => {
    const roads = Array.isArray(req.body) ? req.body : [req.body];
    const ids = [];
    const store = (from) => {
      const some = roads.slice(from, from + ROADS_AT_ONCE);
      if (!some.length) {
        if (ids.length > 0) recordAction('road_create', { ids }, changeOf(req));
        emitUpdate();
        return res.json({ message: `Stored ${roads.length} road segments` });
      }
      db.all(
        `INSERT INTO roads (x1, z1, x2, z2, width, joined) VALUES ${some.map(() => '(?, ?, ?, ?, ?, ?)').join(', ')} RETURNING id`,
        some.flatMap((r) => [r?.x1, r?.z1, r?.x2, r?.z2, r?.width || 4, r?.joined ? 1 : 0]),
        (err, rows) => {
          if (!err) {
            ids.push(...rows.map((row) => row.id));
            return store(from + some.length);
          }
          // All of them or none, so a city never keeps half its streets.
          deleteByIds(db, [{ table: 'roads', ids }], () => res.status(500).json({ error: err.message }));
        },
      );
    };
    store(0);
  });

  router.delete('/:id', authenticate, (req, res) => {
    const { id } = req.params;
    db.get('SELECT * FROM roads WHERE id = ?', [id], (err, row) => {
      if (err) return res.status(500).json({ error: err.message });
      if (!row) return res.status(404).json({ error: 'Road segment not found' });
      db.run('DELETE FROM roads WHERE id = ?', [id], (err2) => {
        if (err2) return res.status(500).json({ error: err2.message });
        recordAction('road_delete_segment', { id, data: row }, changeOf(req));
        emitUpdate();
        res.json({ message: 'Road segment deleted' });
      });
    });
  });

  router.delete('/', authenticate, (req, res) => {
    db.all('SELECT * FROM roads', [], (err, rows) => {
      if (err) return res.status(500).json({ error: err.message });
      db.run('DELETE FROM roads', [], (err) => {
        if (err) return res.status(500).json({ error: err.message });
        recordAction('road_delete_all', { data: rows });
        emitUpdate();
        res.json({ message: 'Roads cleared' });
      });
    });
  });

  return router;
};
