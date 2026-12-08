const path = require('path');

/**
 * Where everything uploaded is kept: backend/uploads, the folder a Docker install mounts as /app/uploads, unless UPLOADS_DIR
 * names another. The browser journeys set it to a folder of each run's own, so they never write into a real install's
 * uploads (2026-12-07; they had been leaving battle maps, portraits and tracks in the developer's own). Read once, at start.
 */
const UPLOADS_ROOT = process.env.UPLOADS_DIR ? path.resolve(process.env.UPLOADS_DIR) : path.join(__dirname, 'uploads');

/** A folder or file under the uploads: uploadsPath('music'), uploadsPath('battle_maps', 'x.png'). */
const uploadsPath = (...parts) => path.join(UPLOADS_ROOT, ...parts);

/** The file an address the app serves points at (/uploads/battle_maps/x.png), under the uploads; null for any other address. */
const uploadedFile = (address) => {
  if (typeof address !== 'string' || !address.startsWith('/uploads/')) return null;
  const parts = address.slice('/uploads/'.length).split('/').filter(Boolean);
  if (!parts.length || parts.some((p) => p === '..' || p === '.')) return null;
  return uploadsPath(...parts);
};

module.exports = { UPLOADS_ROOT, uploadsPath, uploadedFile };
