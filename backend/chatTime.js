// When a chat message was sent, as a time any browser can read and write in its own clock (frontend/src/utils/chatTime.ts).
// SQLite's CURRENT_TIMESTAMP, which private messages are stored with, is UTC and doesn't say so: read as it stands it is taken
// for the server's own time, hours off on a server that isn't on UTC (2026-12-28).
const sentAt = (stored) => (/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/.test(stored) ? `${stored.replace(' ', 'T')}Z` : stored);

/** A message as the browsers are sent it. */
const withSentAt = (row) => ({ ...row, timestamp: sentAt(row.timestamp) });

module.exports = { sentAt, withSentAt };
