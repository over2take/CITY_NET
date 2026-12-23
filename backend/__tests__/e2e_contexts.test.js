/**
 * A browser journey closes every window it opens. On CI the tests of a part run one after another in one browser,
 * so a player's window left open stays signed in: when the next test switches the running game, that player's sheet
 * is made in the new game too. sheet-new-character-gm left two, and sheet-rest-on-sheet's long rest, called for its
 * one player, counted three (2026-12-09). And one that opens a character sheet says which game it is: with none said it gets the game
 * the test before it left running, and one that guides a new character opens NEW_CHARACTER.EXE instead (sheet-tab-settings, 2026-12-22,
 * when a new journey reshuffled the parts). Checked here, as e2e_names.test.js checks names, rather than found on CI.
 */

import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const TESTS = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'e2e', 'tests');

/**
 * Whether a spec closes what it opens: a `.close()` for each `newContext(`, or the windows kept in a list a test's end
 * closes (`afterEach` closing them).
 */
const leaks = (text) => {
  const opens = (text.match(/\bnewContext\(/g) || []).length;
  if (!opens) return false;
  const closes = (text.match(/\.close\(\)/g) || []).length;
  const closedAfter = /test\.afterEach\([^]*?\.close\(\)/.test(text);
  return !closedAfter && closes < opens;
};

/** The tests in a spec that press CHARACTER_SHEET with no game set (through the API, or the GM's own SWITCH) in the test, or in what its file sets up for them all. */
const gameless = (text) => {
  const [setup, ...tests] = `\n${text}`.split(/^(?=test\()/m);
  const sets = (t) => /\brunningSystem\(|\/api\/sheets\/system|!! SWITCH GAME SYSTEM !!/.test(t);
  if (sets(setup.replace(/^import .*$/gm, ''))) return [];
  return tests.filter((t) => t.includes("'CHARACTER_SHEET'") && !sets(t)).map((t) => t.split('\n')[0]);
};

describe('every journey closes the windows it opens', () => {
  it('finds a spec that opens more than it closes, and passes one that closes each, or all after each test', () => {
    expect(leaks('const c = await browser.newContext(); await c.newPage();')).toBe(true);
    expect(leaks('const c = await browser.newContext(); await c.close();')).toBe(false);
    expect(leaks('a = browser.newContext(); b = browser.newContext(); await a.close();')).toBe(true);
    expect(leaks('test.afterEach(async () => { await Promise.all(opened.splice(0).map((c) => c.close())); });\nconst c = await browser.newContext();')).toBe(false);
    expect(leaks('await page.goto("/")')).toBe(false);
  });

  it('none of the journeys leaves one open', () => {
    const specs = fs.readdirSync(TESTS).filter((f) => f.endsWith('.spec.ts'));
    expect(specs.length).toBeGreaterThan(10);
    const open = specs.filter((f) => leaks(fs.readFileSync(path.join(TESTS, f), 'utf8')));
    expect(open).toEqual([]);
  });
});

describe('every journey that opens a character sheet says which game it is', () => {
  const PRESS = "  await page.getByRole('button', { name: 'CHARACTER_SHEET', exact: true }).click();\n});\n";
  it('finds a test with none said, though another in its file does; passes one that says it, or whose file does', () => {
    expect(gameless(`import { runningSystem } from './helpers';\ntest('a', async () => {\n${PRESS}`)).toEqual(["test('a', async () => {"]);
    expect(gameless(`test('a', async () => {\n  await runningSystem(request, gm, {});\n${PRESS}test('b', async () => {\n${PRESS}`)).toEqual(["test('b', async () => {"]);
    expect(gameless(`test('a', async () => {\n  await asGm(request, gm, 'put', '/api/sheets/system', { system: 'generic' });\n${PRESS}`)).toEqual([]);
    expect(gameless(`const table = () => runningSystem(request, gm, {});\ntest('a', async () => {\n${PRESS}`)).toEqual([]);
    expect(gameless("test('a', async () => {\n  await page.goto('/');\n});\n")).toEqual([]);
  });

  it('none of the journeys leaves it to the one before', () => {
    const specs = fs.readdirSync(TESTS).filter((f) => f.endsWith('.spec.ts'));
    expect(specs.flatMap((f) => gameless(fs.readFileSync(path.join(TESTS, f), 'utf8')).map((t) => `${f}: ${t}`))).toEqual([]);
  });
});
