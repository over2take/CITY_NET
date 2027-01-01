import fs from 'fs';
import os from 'os';
import path from 'path';
import { BACKEND_PORT, GM } from './playwright.config';

// Before a run: the throwaway databases and uploads folders earlier runs left in the temp folder. A run can't delete its
// own at the end (the backend still holds it open as the run finishes, and Windows won't delete an
// open file), so each run clears the ones before it: at most one is ever left.
//
// Then it waits until the GM can sign in (2026-12-29): the backend answers before a new database has all its tables and its GM, and the
// first journey's sign-in came back "Invalid credentials" on a slow disk.
const gmReady = async () => {
  const until = Date.now() + 60_000;
  while (Date.now() < until) {
    const res = await fetch(`http://127.0.0.1:${BACKEND_PORT}/api/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(GM) }).catch(() => null);
    if (res?.ok) return;
    await new Promise((next) => setTimeout(next, 250));
  }
  throw new Error('The test backend never let its GM sign in');
};

export default async function cleanup() {
  const dir = os.tmpdir();
  // Never this run's own (playwright.config.ts names it), which the backend may have open already.
  const mine = process.env.E2E_DATABASE ? path.basename(process.env.E2E_DATABASE) : null;
  const myUploads = process.env.E2E_UPLOADS ? path.basename(process.env.E2E_UPLOADS) : null;
  for (const name of fs.readdirSync(dir)) {
    // Earlier runs' uploads folders (2026-12-07), never this run's own.
    if (/^citynet-e2e-uploads-\d+$/.test(name) && name !== myUploads) {
      try { fs.rmSync(path.join(dir, name), { recursive: true, force: true }); } catch { /* in use: the next run gets it */ }
      continue;
    }
    if (!/^citynet-e2e-\d+\.db(-wal|-shm|-journal)?$/.test(name)) continue;
    if (mine && name.startsWith(mine)) continue;
    try { fs.unlinkSync(path.join(dir, name)); } catch { /* still open elsewhere: the next run gets it */ }
  }
  await gmReady();
}
