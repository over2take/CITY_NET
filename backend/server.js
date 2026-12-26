require('dotenv').config();

// Validate required environment variables
const requiredEnvVars = ['JWT_SECRET', 'ADMIN_USER', 'ADMIN_PASS'];
const missingVars = requiredEnvVars.filter(v => !process.env[v]);
if (missingVars.length > 0) {
  console.warn(`⚠️  Missing required environment variables: ${missingVars.join(', ')}`);
  console.warn('   See backend/.env.example for defaults or run: docker cp citynet-backend:/app/.env.example ./backend/.env.example.new');
}

// A manual install runs on its machine's own Node: say so if that one lacks the October 2026 fixes.
const nodeWarning = require('./utils/nodeVersion').securityWarning(process.version);
if (nodeWarning) console.warn(`⚠️  ${nodeWarning}`);

const express = require('express');
const cors = require('cors');
const path = require('path');
const { uploadsPath } = require('./uploadsRoot');
const http = require('http');
const { Server } = require('socket.io');
const db = require('./db');
// Published custom game systems, into memory for the running game (systemBuilder/runtime.js); then their saved sheets brought up to date
// with this version of the app (startup/reworkSavedSheets.js).
require('./systemBuilder/runtime').load(db, (err) => { if (!err) require('./startup/reworkSavedSheets')(db, io); });
// Buildings set to a game's own shop before those were kept per game (8a7b3c1): moved once, to every game making it.
require('./shops/locationShops').moveOldShops(db, (err, moved) => {
  if (err) console.warn('[own shops] buildings not moved to their games:', err.message);
  else if (moved) console.log(`[own shops] ${moved} building(s) moved to the games that make their shop`);
});

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });
const PORT = process.env.PORT || 5000;

const emitUpdate = (payload = {}) => io.emit('dataUpdated', payload);
const { makeRecordAction, tidyHistory } = require('./history');
const recordAction = makeRecordAction(db);

const { elevatedUsers } = require('./middleware/auth');
const helpers = { emitUpdate, recordAction };

// Every request arrives through the frontend's nginx, so without this `req.ip` is the
// proxy's address for all of them — and anything counting per caller would really be
// counting everyone together. One hop, because the backend port is not published: nginx
// is the only thing that can reach it, so the address it forwards is the client's.
app.set('trust proxy', 1);

// Middleware
app.use(cors());

// Everything under /uploads is served with no auth and all of it came from outside.
// See middleware/uploadHeaders.js for what these headers stop and why the upload
// allowlists can stay as wide as the file pickers because of them.
const uploadHeaders = require('./middleware/uploadHeaders').setUploadHeaders;

app.use('/uploads', express.static(uploadsPath(), { setHeaders: uploadHeaders }));
app.use('/uploads/music', express.static(uploadsPath('music'), { setHeaders: uploadHeaders }));
// JSON bodies only as sent, never compressed: see middleware/jsonBody.js.
app.use(require('./middleware/jsonBody').jsonBody('2mb'));

// Routes
app.use('/api/locations', require('./routes/locations')(db, io, helpers));
app.use('/api/locations/:id/battle_maps', require('./routes/battle_maps')(db, io, helpers));
app.use('/api/locations/:id', require('./routes/buildingDetails')(db, io, helpers));
app.use('/api/battle_maps', require('./routes/battle_maps')(db, io, helpers));
app.use('/api/maps', require('./routes/maps')(db, io, helpers));
app.use('/api/roads', require('./routes/roads')(db, io, helpers));
app.use('/api/overpasses', require('./routes/overpasses')(db, io, helpers));
app.use('/api/overpasses/:id/battle_maps', require('./routes/battle_maps')(db, io, helpers, 'bridge'));
app.use('/api/overpasses/:id', require('./routes/buildingDetails')(db, io, helpers, 'bridge'));
app.use('/api/signs', require('./routes/signs')(db, io, helpers));
app.use('/api/custom_dice', require('./routes/custom_dice')(db, io, helpers));
app.use('/api/system_dice', require('./routes/system_dice')());
app.use('/api/fonts', require('./routes/fonts')(db, io));
app.use('/api/sign-art', require('./routes/sign_art')(db, io));
app.use('/uploads/fonts', express.static(uploadsPath('fonts'), { setHeaders: uploadHeaders }));
app.use('/api/player', require('./routes/player')(db, io));
app.use('/api/me', require('./routes/me')(db));
app.use('/api', require('./routes/admin')(db, io, helpers));
app.use('/api/music', require('./routes/music')(db, io));
app.use('/api/sheets', require('./routes/sheets')(db, io));
app.use('/api/systems', require('./routes/systems')(db, io));

// Frontend static serving
const frontendDist = path.join(__dirname, '../frontend/dist');
app.use(express.static(frontendDist));
app.use((req, res) => res.sendFile(path.join(frontendDist, 'index.html')));

// Sockets
require('./sockets')(io, db, { elevatedUsers, ...helpers });

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Server running on port ${PORT}`);
  if (process.env.ADMIN_PASS === 'cyberpunk_password' || !process.env.ADMIN_PASS) {
    console.warn('\x1b[33m⚠️  WARNING: Default admin password in use. Set ADMIN_PASS in your .env file.\x1b[0m');
  }
  require('./startup/sanity_checks')();
  tidyHistory(db);
});
