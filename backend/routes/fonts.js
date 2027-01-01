const express = require('express');
const fs = require('fs');
const path = require('path');
const { uploadsPath } = require('../uploadsRoot');
const multer = require('multer');
const { authenticate } = require('../middleware/auth');
const { LIMITS, rejectFormat, uploadErrors } = require('../middleware/uploadConstraints');

const ALLOWED_EXT = new Set(['.ttf', '.otf', '.woff', '.woff2']);

/**
 * The signs' fonts. `dir` is where they are kept: the app's own uploads/fonts unless a test gives a folder of its own.
 * Refusals take the shape every other upload's do (8z4a): a format named with what would do, and a font over
 * LIMITS.font a 413 saying so, where before it fell through to Express's own 500 page.
 */
module.exports = (db, io, { dir = uploadsPath('fonts') } = {}) => {
  const router = express.Router();
  const fontsDir = dir;
  if (!fs.existsSync(fontsDir)) fs.mkdirSync(fontsDir, { recursive: true });

  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: LIMITS.font },
    // Records the name so an oversized font can be named in the refusal.
    fileFilter: (req, file, cb) => { req.uploadFilename = file.originalname; cb(null, true); },
  });
  const fontUploadErrors = uploadErrors({ allowed: [...ALLOWED_EXT], maxBytes: LIMITS.font });

  // GET — list uploaded fonts
  router.get('/', (req, res) => {
    fs.readdir(fontsDir, (err, files) => {
      if (err) return res.status(500).json({ error: err.message });
      const fonts = files
        .filter(f => ALLOWED_EXT.has(path.extname(f).toLowerCase()))
        .map(f => ({ name: path.basename(f, path.extname(f)), file: f, url: `/uploads/fonts/${f}` }));
      res.json(fonts);
    });
  });

  // POST — upload a font file
  router.post('/', authenticate, upload.single('font'), fontUploadErrors, (req, res) => {
    if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
    const ext = path.extname(req.file.originalname).toLowerCase();
    if (!ALLOWED_EXT.has(ext)) return rejectFormat(res, { file: req.file, allowed: [...ALLOWED_EXT], maxBytes: LIMITS.font });
    // Sanitise filename — alphanumeric, dashes, underscores only
    // The extension taken off as it was sent: Orbitron.TTF is Orbitron, not Orbitron_TTF.
    const baseName = path.basename(req.file.originalname, path.extname(req.file.originalname)).replace(/[^a-zA-Z0-9_-]/g, '_');
    const fileName = `${baseName}${ext}`;
    const dest = path.join(fontsDir, fileName);
    fs.writeFile(dest, req.file.buffer, (err) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ name: baseName, file: fileName, url: `/uploads/fonts/${fileName}` });
    });
  });

  // DELETE — remove a font file
  router.delete('/:file', authenticate, (req, res) => {
    const fileName = path.basename(req.params.file); // strip any path traversal
    const ext = path.extname(fileName).toLowerCase();
    if (!ALLOWED_EXT.has(ext)) return res.status(400).json({ error: 'Invalid file' });
    const filePath = path.join(fontsDir, fileName);
    if (!fs.existsSync(filePath)) return res.status(404).json({ error: 'Font not found' });
    fs.unlink(filePath, (err) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ message: 'Font deleted' });
    });
  });

  return router;
};
