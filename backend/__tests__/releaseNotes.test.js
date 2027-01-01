/**
 * WHAT'S NEW in the update notice: RELEASE_NOTES.md read into versions, which of them an update brings, and the file itself,
 * so no release goes out with nothing to say. Nothing here touches a network.
 */
import { describe, it, expect, vi } from 'vitest';
import { createRequire } from 'module';
import { readFileSync } from 'fs';
import { resolve } from 'path';

const require = createRequire(import.meta.url);
const { parseNotes, notesBetween, notesFor, notesUrl, LIMITS } = require('../releaseNotes.js');

const FILE = `# Release notes

- One heading for each version.

## 2.1.0

- **Boats.** They float.
- Plain words only

## 2.0.0
- **Make any game.** Yours.

Some words between.

## Coming later
- **Not said.** Not a version.

## 2.0.0-dev
- A dev build has no notes of its own.

## 1.14.11

- **Fixes.**
`;
const said = (list) => list.map((v) => v.version);

describe('parseNotes', () => {
  it('reads each version and its lines, a bold start kept apart, whatever the line endings', () => {
    const want = [
      { version: '2.1.0', lines: [{ lead: 'Boats.', text: 'They float.' }, { lead: '', text: 'Plain words only' }] },
      { version: '2.0.0', lines: [{ lead: 'Make any game.', text: 'Yours.' }] },
      { version: '1.14.11', lines: [{ lead: 'Fixes.', text: '' }] },
    ];
    expect(parseNotes(FILE)).toEqual(want);
    expect(parseNotes(FILE.replace(/\n/g, '\r\n'))).toEqual(want);
  });

  it('keeps to so many lines a version and so many characters a line, and leaves out a version with none', () => {
    const [one, ...rest] = parseNotes(`## 3.0.0\n${'- line\n'.repeat(LIMITS.lines + 3)}## 2.0.0\n\n## 1.0.0\n- ${'x'.repeat(LIMITS.text + 50)}`);
    expect(one.lines).toHaveLength(LIMITS.lines);
    expect(said(rest)).toEqual(['1.0.0']);
    expect(rest[0].lines[0].text).toHaveLength(LIMITS.text);
  });

  it('makes nothing of a page that is not notes', () => {
    expect(parseNotes('<html>404</html>')).toEqual([]);
    expect(parseNotes('')).toEqual([]);
  });
});

describe('notesBetween', () => {
  const all = parseNotes(FILE);

  it('has every version past the one running, those skipped too, newest first, and none later than the one on offer', () => {
    expect(said(notesBetween(all, '1.14.10', '2.1.0'))).toEqual(['2.1.0', '2.0.0', '1.14.11']);
    expect(said(notesBetween([...all].reverse(), '1.14.11', '2.1.0'))).toEqual(['2.1.0', '2.0.0']);
    expect(said(notesBetween(all, '1.14.11', '2.0.0'))).toEqual(['2.0.0']);
    expect(notesBetween(all, '2.1.0', '2.1.0')).toEqual([]);
  });

  it('tells a dev build of the release it is a build of', () => {
    expect(said(notesBetween(all, '1.14.11', '2.0.0-dev.6'))).toEqual(['2.0.0']);
    expect(said(notesBetween(all, '2.0.0-dev.5', '2.0.0-dev.6'))).toEqual(['2.0.0']);
    expect(said(notesBetween(all, '2.0.0-dev.6', '2.0.0'))).toEqual(['2.0.0']);
    expect(said(notesBetween(all, '2.0.0', '2.1.0-dev.1'))).toEqual(['2.1.0']);
  });

  it('gives only what the page needs, and nothing for a version it cannot read', () => {
    expect(Object.keys(notesBetween(all, '1.14.11', '2.0.0')[0])).toEqual(['version', 'lines']);
    expect(notesBetween(all, 'dev', '2.0.0')).toEqual([]);
    expect(notesBetween(all, '1.0.0', 'latest')).toEqual([]);
  });

  it('stops at so many versions', () => {
    const many = Array.from({ length: LIMITS.versions + 5 }, (_, i) => ({ version: `1.${i}.0`, lines: [{ lead: '', text: 'x' }] }));
    const got = notesBetween(many, '0.9.0', '2.0.0');
    expect(got).toHaveLength(LIMITS.versions);
    expect(got[0].version).toBe(`1.${LIMITS.versions + 4}.0`);
  });
});

describe('notesFor', () => {
  const answers = (text, status = 200) => vi.fn(async () => ({ status, ok: status === 200, text: async () => text }));

  it('reads main for releases and dev for dev builds', async () => {
    const stable = answers(FILE), dev = answers(FILE);
    expect(await notesFor({ current: '1.14.11', latest: '2.0.0', fetchImpl: stable })).toEqual({ read: true, versions: [{ version: '2.0.0', lines: [{ lead: 'Make any game.', text: 'Yours.' }] }] });
    await notesFor({ current: '1.14.11', latest: '2.0.0-dev.1', allowDev: true, fetchImpl: dev });
    expect(stable.mock.calls[0][0]).toBe('https://raw.githubusercontent.com/over2take/CITY_NET/main/RELEASE_NOTES.md');
    expect(dev.mock.calls[0][0]).toBe('https://raw.githubusercontent.com/over2take/CITY_NET/dev/RELEASE_NOTES.md');
    expect(notesUrl(false)).toBe(stable.mock.calls[0][0]);
  });

  it('says it could not read them rather than failing', async () => {
    expect(await notesFor({ current: '1.14.11', latest: '2.0.0', fetchImpl: answers('gone', 404) })).toEqual({ versions: [], read: false });
    expect(await notesFor({ current: '1.14.11', latest: '2.0.0', fetchImpl: async () => { throw new Error('offline'); } })).toEqual({ versions: [], read: false });
  });
});

describe('RELEASE_NOTES.md', () => {
  const file = readFileSync(resolve(__dirname, '../../RELEASE_NOTES.md'), 'utf8');
  const { version } = require('../../package.json');

  it("says what this version brings: a new version number needs its lines there", () => {
    expect(said(parseNotes(file)), `RELEASE_NOTES.md has no lines under ## ${version}`).toContain(version);
  });

  it('fits the notice', () => {
    const sections = file.split(/^## /m).slice(1);
    for (const s of sections) {
      const lines = s.split(/\r?\n/).filter((l) => l.startsWith('- '));
      expect(lines.length, s.slice(0, 20)).toBeLessThanOrEqual(LIMITS.lines);
      for (const l of lines) expect(l.slice(2).length, l).toBeLessThanOrEqual(LIMITS.text);
    }
  });
});
