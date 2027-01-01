const express = require('express');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const multer = require('multer');
const { uploadsPath } = require('../uploadsRoot');
const { authenticate, optionalAuthenticate } = require('../middleware/auth');
const { LIMITS, rejectFormat, uploadErrors } = require('../middleware/uploadConstraints');
const { isSign, fitOf, pictureKind } = require('../signArt');

const ALLOWED = ['.png', '.webp'];
const ADDRESS = '/uploads/sign_art/';

/**
 * SIGN_ART: the GM's own pictures on the city's generated signs (the rules are ../signArt.js). Files are named by what is in them, so the same
 * picture on two signs is one file, and one that nothing uses anymore is deleted. `dir` is where they are kept, unless a test gives its own.
 */
module.exports = (db, io, { dir = uploadsPath('sign_art') } = {}) => {
  const router = express.Router();
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: LIMITS.sign_art, files: 2 },
    fileFilter: (req, file, cb) => { req.uploadFilename = file.originalname; cb(null, true); },
  });
  const failed = (res, err) => { console.error('[sign art]', err.message); res.status(500).json({ error: 'Could not reach the sign pictures' }); };

  /** Deletes these files, but never one a sign still uses. */
  const tidy = (files, then) => {
    const names = [...new Set(files.filter(Boolean))];
    if (!names.length) return then();
    db.all('SELECT picture, original FROM sign_art', [], (err, rows) => {
      if (!err) {
        const used = new Set(rows.flatMap((r) => [r.picture, r.original]));
        for (const name of names) if (!used.has(name)) fs.rmSync(path.join(dir, name), { force: true });
      }
      then();
    });
  };
  const done = (res) => { io.emit('signArtChanged'); res.json({ ok: true }); };

  // For anyone: the map shows them to everyone. Only the GM is told where the picture as it was picked is.
  router.get('/', optionalAuthenticate, (req, res) => {
    db.all('SELECT * FROM sign_art ORDER BY kind, cell', [], (err, rows) => {
      if (err) return failed(res, err);
      res.json(rows.map(({ kind, cell, picture, original, fit, across, light }) => ({ kind, cell, url: ADDRESS + picture, fit, across, light, ...(req.user ? { original: ADDRESS + original } : {}) })));
    });
  });

  // One sign's picture, already cut to size by the browser. Without `original` it is the one there is, fitted another way.
  router.put('/:kind/:cell', authenticate, upload.fields([{ name: 'picture', maxCount: 1 }, { name: 'original', maxCount: 1 }]), uploadErrors({ allowed: ALLOWED, maxBytes: LIMITS.sign_art }), (req, res) => {
    const { kind } = req.params, cell = Number(req.params.cell);
    if (!isSign(kind, cell)) return res.status(404).json({ error: 'There is no such sign' });
    const sent = { picture: req.files?.picture?.[0], original: req.files?.original?.[0] };
    if (!sent.picture) return res.status(400).json({ error: 'No picture was sent' });
    for (const file of Object.values(sent)) if (file && !pictureKind(file.buffer)) return rejectFormat(res, { file, allowed: ALLOWED, maxBytes: LIMITS.sign_art });
    db.get('SELECT picture, original FROM sign_art WHERE kind = ? AND cell = ?', [kind, cell], (err, had) => {
      if (err) return failed(res, err);
      if (!sent.original && !had) return res.status(409).json({ error: 'That sign has the app\'s own picture again. Pick yours once more.' });
      const store = (file) => {
        const name = crypto.createHash('sha256').update(file.buffer).digest('hex') + pictureKind(file.buffer);
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, name), file.buffer);
        return name;
      };
      let picture, original;
      try {
        picture = store(sent.picture);
        original = sent.original ? store(sent.original) : had.original;
      } catch (e) { return failed(res, e); }
      const { fit, across, light } = fitOf(req.body ?? {});
      db.run(`INSERT INTO sign_art (kind, cell, picture, original, fit, across, light) VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(kind, cell) DO UPDATE SET picture = excluded.picture, original = excluded.original, fit = excluded.fit, across = excluded.across, light = excluded.light`,
      [kind, cell, picture, original, fit, across, light], (e) => {
        if (e) return failed(res, e);
        tidy([had?.picture, had?.original], () => done(res));
      });
    });
  });

  /** The app's own pictures again: on one sign, or on all of them. */
  const putBack = (where, values, res) => db.all(`SELECT picture, original FROM sign_art${where}`, values, (err, rows) => {
    if (err) return failed(res, err);
    db.run(`DELETE FROM sign_art${where}`, values, (e) => {
      if (e) return failed(res, e);
      tidy(rows.flatMap((r) => [r.picture, r.original]), () => done(res));
    });
  });
  router.delete('/', authenticate, (req, res) => putBack('', [], res));
  router.delete('/:kind/:cell', authenticate, (req, res) => putBack(' WHERE kind = ? AND cell = ?', [req.params.kind, Number(req.params.cell)], res));

  return router;
};
