// The browser journeys shared out between CI's parts by how long each takes (2026-12-07; the owner: "I would like them all
// to be 10 minutes or less"). Playwright's own --shard shares them by count in file order, so the slow builder-* journeys
// all fell in the first parts (13, 10 and 9 minutes against 5 to 7 for the rest). Each journey is given its CI time from
// durations.json, a new one with no time yet the typical one, and they are handed out longest first, each to the part
// with the least so far. Every part works out the same plan, so between them they run each journey once.
// Plain Node, no packages: the backend's tests read it too (backend/__tests__/e2e_parts.test.js).
//
//   node parts.js <part> <parts> [more playwright args]   runs this part's journeys
//   node parts.js --plan <parts>                           prints each part's journeys and minutes
//   node parts.js --learn <folder>                         writes durations.json from CI's e2e-timings-N files in <folder>

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const DURATIONS = path.join(__dirname, 'durations.json');
/** Playwright's own program, run with this Node: no shell between, so nothing in an argument is read as shell. */
const playwright = (args, options) => spawnSync(process.execPath, [require.resolve('@playwright/test/cli'), ...args], { cwd: __dirname, ...options });

/** A journey's name in durations.json: its file and title, which outlast its line. */
const keyOf = (t) => `${t.file} › ${t.title}`;

/** The typical time: the middle of those known, or 20 s with none. */
const typicalOf = (durations) => {
  const known = Object.values(durations).filter((s) => Number.isFinite(s) && s > 0).sort((a, b) => a - b);
  return known.length ? known[Math.floor(known.length / 2)] : 20;
};

/**
 * The journeys ([{ file, line, title }]) shared between `parts` parts: [{ seconds, journeys, where }] per part, each
 * part's minutes kept as close as can be. Journeys on one line (made in a loop) go together, as file:line runs them all.
 * Longest first, ties by file and line, so every machine works out the same plan. `where`: the part's file:line list.
 */
const planOf = (journeys, parts, durations = {}) => {
  const typical = typicalOf(durations);
  const units = new Map();
  for (const t of journeys) {
    const at = `${t.file}:${t.line}`;
    const unit = units.get(at) || { at, file: t.file, line: t.line, seconds: 0, journeys: [] };
    unit.seconds += Number.isFinite(durations[keyOf(t)]) ? durations[keyOf(t)] : typical;
    unit.journeys.push(t);
    units.set(at, unit);
  }
  const sorted = [...units.values()].sort((a, b) => b.seconds - a.seconds || a.file.localeCompare(b.file) || a.line - b.line);
  const plan = Array.from({ length: parts }, () => ({ seconds: 0, journeys: [], where: [] }));
  for (const u of sorted) {
    const least = plan.reduce((best, p, i) => (p.seconds < plan[best].seconds ? i : best), 0);
    plan[least].seconds += u.seconds;
    plan[least].journeys.push(...u.journeys);
    plan[least].where.push(u.at);
  }
  return plan;
};

/** The journeys in Playwright's list (its JSON report of --list): [{ file, line, title }]. */
const journeysOf = (report) => {
  const out = [];
  const walk = (suite) => {
    for (const spec of suite.specs || []) out.push({ file: spec.file || '', line: spec.line || 0, title: spec.title || '' });
    for (const child of suite.suites || []) walk(child);
  };
  for (const suite of (report && report.suites) || []) walk(suite);
  return out;
};

/** durations.json from CI's timing files ({ part, tests: [{ file, title, seconds }] }), each journey's time as it ran. */
const learnedFrom = (timingFiles) => {
  const durations = {};
  for (const data of timingFiles) for (const t of data.tests || []) if (Number.isFinite(t.seconds) && t.seconds > 0) durations[keyOf(t)] = t.seconds;
  return Object.fromEntries(Object.entries(durations).sort(([a], [b]) => a.localeCompare(b)));
};

const listed = () => {
  const out = playwright(['test', '--list', '--reporter=json'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (out.status !== 0) throw new Error(`playwright --list failed: ${out.stderr || out.stdout}`);
  return journeysOf(JSON.parse(out.stdout));
};
const durationsNow = () => (fs.existsSync(DURATIONS) ? JSON.parse(fs.readFileSync(DURATIONS, 'utf8')) : {});

if (require.main === module) {
  const [first, second, ...rest] = process.argv.slice(2);
  if (first === '--learn') {
    const files = [];
    const walk = (d) => { for (const n of fs.readdirSync(d)) { const p = path.join(d, n); if (fs.statSync(p).isDirectory()) walk(p); else if (/^timings-part-\d+\.json$/.test(n)) files.push(JSON.parse(fs.readFileSync(p, 'utf8'))); } };
    walk(second);
    const durations = learnedFrom(files);
    fs.writeFileSync(DURATIONS, `${JSON.stringify(durations, null, 2)}\n`);
    console.log(`durations.json: ${Object.keys(durations).length} journeys from ${files.length} parts`);
  } else if (first === '--plan') {
    planOf(listed(), Number(second), durationsNow()).forEach((p, i) => console.log(`part ${i + 1}: ${p.journeys.length} journeys, ${(p.seconds / 60).toFixed(1)} min`));
  } else {
    const part = Number(first);
    const parts = Number(second);
    if (!Number.isInteger(part) || !Number.isInteger(parts) || part < 1 || part > parts) throw new Error('node parts.js <part> <parts>');
    const mine = planOf(listed(), parts, durationsNow())[part - 1];
    console.log(`Part ${part} of ${parts}: ${mine.journeys.length} journeys, about ${(mine.seconds / 60).toFixed(1)} minutes on CI`);
    if (!mine.journeys.length) process.exit(0);
    const where = mine.where.map((at) => `tests/${at}`);
    const run = playwright(['test', ...where, ...rest], { stdio: 'inherit' });
    process.exit(run.status === null ? 1 : run.status);
  }
}

module.exports = { planOf, journeysOf, learnedFrom, keyOf, typicalOf };
