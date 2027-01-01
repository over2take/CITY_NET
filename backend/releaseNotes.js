// What an update brings, for the notice that offers it (asked for 2026-12-25).
//
// The notice is drawn by the version already running, which can't know what a later one holds, so the notes are read from
// the repository's RELEASE_NOTES.md when an update is offered: `main` for releases, `dev` for dev builds. Notes that can't
// be read never hold an update back; the notice says so and links to the changelog.

const outbound = require('./net/outbound');
const { parseVersion, compareVersions } = require('./updater');

const NOTES_HOST = 'raw.githubusercontent.com';
const notesUrl = (allowDev) => `https://${NOTES_HOST}/over2take/CITY_NET/${allowDev ? 'dev' : 'main'}/RELEASE_NOTES.md`;

/** A version's lines at most, and a line's characters: what fits the notice, and all a file from outside may put in it. */
const LIMITS = { lines: 12, text: 250, versions: 10 };

/** The file as versions, in its order: `## 2.0.0`, then `- **Lead.** Text` lines. Anything else is left out. */
function parseNotes(markdown) {
  const versions = [];
  let open = null;
  for (const line of String(markdown).split(/\r?\n/)) {
    const heading = /^##\s+(.*)$/.exec(line);
    if (heading) {
      const version = heading[1].trim();
      // A heading that is no release (a dev build has none of its own) closes the one before it.
      open = parseVersion(version)?.dev === null ? { version, lines: [] } : null;
      if (open) versions.push(open);
      continue;
    }
    const bullet = /^-\s+(.+)$/.exec(line);
    if (!bullet || !open || open.lines.length >= LIMITS.lines) continue;
    const [, lead = '', text] = /^(?:\*\*(.+?)\*\*\s*)?(.*)$/.exec(bullet[1].trim().slice(0, LIMITS.text));
    open.lines.push({ lead, text });
  }
  return versions.filter((v) => v.lines.length);
}

/**
 * The versions an update from `current` to `latest` brings, newest first, those skipped included. A dev build is told of the
 * release it is a build of, from one build to the next as well: the file grows under that heading as the release does.
 */
function notesBetween(versions, current, latest) {
  const from = parseVersion(current);
  const to = parseVersion(latest);
  if (!from || !to) return [];
  const upTo = { core: to.core, dev: null };
  return versions
    .map((v) => ({ ...v, at: parseVersion(v.version) }))
    .filter((v) => compareVersions(v.at, from) > 0 && compareVersions(v.at, upTo) <= 0)
    .sort((a, b) => compareVersions(b.at, a.at))
    .slice(0, LIMITS.versions)
    .map(({ version, lines }) => ({ version, lines }));
}

/** The notes for one update: `{ versions, read }`, `read` false where the file couldn't be. */
async function notesFor({ current, latest, allowDev = false, fetchImpl }) {
  const { text, error } = await outbound.getText(notesUrl(allowDev), { allowHosts: [NOTES_HOST], fetchImpl });
  if (error) return { versions: [], read: false };
  return { versions: notesBetween(parseNotes(text), current, latest), read: true };
}

module.exports = { parseNotes, notesBetween, notesFor, notesUrl, LIMITS };
