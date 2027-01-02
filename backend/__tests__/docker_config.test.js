/**
 * Regression tests for Docker deployment configuration.
 *
 * These guard against silent regressions that caused data loss:
 *  - DB_PATH not baked into Dockerfile → container fell back to ephemeral
 *    /app/city.db on every restart, wiping all map data.
 *  - backend/data/ not excluded from .dockerignore → local dev database
 *    could be baked into a published image.
 */

import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

const root = path.resolve(import.meta.dirname, '..', '..');

const readRoot = (file) => fs.readFileSync(path.join(root, file), 'utf8');

describe('The guided setup, when a step fails (2027-01-01: it said CITY_NET IS RUNNING after a failed build)', () => {
  const STEPS = ['docker compose up -d --build', 'backend', 'frontend', 'npm run build'];
  it('setup.ps1 looks at how each step ended before it goes on', () => {
    const lines = readRoot('setup.ps1').split(/\r?\n/);
    const steps = lines.flatMap((l, i) => (/^\s*(docker compose up|Push-Location \w+;\s*npm)/.test(l) ? [i] : []));
    expect(steps).toHaveLength(STEPS.length);
    for (const i of steps) expect(lines[i + 1], lines[i].trim()).toMatch(/if \(\$LASTEXITCODE -ne 0\) \{ Stop-Setup /);
    expect(readRoot('setup.ps1')).toMatch(/function Stop-Setup[\s\S]*?\n {4}exit 1\r?\n\}/);
  });
  it('setup.sh says what happened, and stops', () => {
    const steps = readRoot('setup.sh').split(/\r?\n/).filter((l) => /^\s*(docker compose up|\(cd \w+ && npm)/.test(l));
    expect(steps).toHaveLength(STEPS.length);
    for (const l of steps) expect(l).toMatch(/ \|\| stop_setup "/);
    expect(readRoot('setup.sh')).toMatch(/stop_setup\(\) \{[\s\S]*?\n {2}exit 1\n\}/);
  });
});

describe('Dockerfile.backend', () => {
  it('tries the packages again when a download is cut off', () => {
    expect(readRoot('Dockerfile.backend')).toMatch(/^RUN npm ci --omit=dev \|\| \(sleep \d+ && npm ci --omit=dev\)$/m);
  });

  it('sets ENV DB_PATH to the mounted data directory', () => {
    const dockerfile = readRoot('Dockerfile.backend');
    expect(dockerfile).toMatch(/^ENV DB_PATH=\/app\/data\/city\.db$/m);
  });

  it('creates /app/data and /app/uploads directories at build time', () => {
    const dockerfile = readRoot('Dockerfile.backend');
    expect(dockerfile).toMatch(/mkdir -p.*\/app\/data/);
    expect(dockerfile).toMatch(/mkdir -p.*\/app\/uploads/);
  });
});

describe('.dockerignore', () => {
  it('excludes backend/data/ so local databases are never baked into the image', () => {
    const ignore = readRoot('.dockerignore');
    const lines = ignore.split('\n').map(l => l.trim());
    expect(lines).toContain('backend/data/');
  });

  it('excludes backend/uploads/ to keep user uploads out of the image', () => {
    const ignore = readRoot('.dockerignore');
    const lines = ignore.split('\n').map(l => l.trim());
    // Accept either "backend/uploads" or "backend/uploads/"
    expect(lines.some(l => l === 'backend/uploads' || l === 'backend/uploads/')).toBe(true);
  });
});

describe('db.js DB_PATH resolution', () => {
  it('uses DB_PATH env var when set', async () => {
    const original = process.env.DB_PATH;
    process.env.DB_PATH = '/tmp/test-override.db';
    // Re-importing db.js is not practical in vitest without a full module
    // reset; instead validate the source directly.
    const src = fs.readFileSync(path.join(root, 'backend', 'db.js'), 'utf8');
    expect(src).toMatch(/process\.env\.DB_PATH/);
    if (original === undefined) delete process.env.DB_PATH;
    else process.env.DB_PATH = original;
  });

  it('falls back to a local city.db when DB_PATH is not set', () => {
    const src = fs.readFileSync(path.join(root, 'backend', 'db.js'), 'utf8');
    expect(src).toMatch(/DB_PATH.*city\.db/);
  });
});

describe('docker-compose.yml release channel', () => {
  const compose = () => readRoot('docker-compose.yml');

  it('reads the image tag from IMAGE_TAG and defaults to latest', () => {
    // Hardcoding :latest is what made the DEV flag cosmetic — the check would offer a
    // dev version and compose would then pull the stable one, because the compose file
    // is what decides the image.
    const yml = compose();
    expect(yml).toMatch(/citynet-backend:\$\{IMAGE_TAG:-latest\}/);
    expect(yml).toMatch(/citynet-frontend:\$\{IMAGE_TAG:-latest\}/);
  });

  it('pins no image to a bare :latest', () => {
    // Leaving one service pinned would half-switch a channel: a dev backend against a
    // stable frontend, or the reverse.
    expect(compose()).not.toMatch(/citynet-(backend|frontend):latest/);
  });

  it('still mounts the compose file into the backend, which the updater reads', () => {
    // Its absence is the single likeliest reason an in-app update does nothing, since a
    // container started before this line was added does not have it.
    expect(compose()).toMatch(/\.\/docker-compose\.yml:\/tmp\/docker-compose\.yml:ro/);
  });
});

describe('.env.example release channel', () => {
  const env = () => readRoot('backend/.env.example');

  it('ships pointed at stable', () => {
    // Dev builds are unreleased code; nobody should arrive on one by default.
    expect(env()).toMatch(/^IMAGE_TAG=latest$/m);
  });

  it('documents the dev value on the same setting', () => {
    // One setting, because it is one decision. A second one alongside it produced three
    // contradictory states — offering a dev version and installing stable, offering a
    // release and installing dev under its name, and a nag loop that never settled.
    expect(env()).toMatch(/IMAGE_TAG=dev/);
  });

  it('does not reintroduce a second channel switch', () => {
    expect(env()).not.toMatch(/^DEV=/m);
  });
});

describe('what an outside contribution can set off (2026-12-29)', () => {
  const workflow = (name) => readRoot(`.github/workflows/${name}.yml`).replace(/\r\n/g, '\n');

  it('releases only after a push to our own main, or by hand', () => {
    // workflow_run goes by the branch's name: a pull request from a fork's main, its tests passed, started a release.
    const [condition] = workflow('release').match(/^ {4}if: .*$/m);
    expect(condition).toContain("github.event.workflow_run.event == 'push'");
    expect(condition).toMatch(/workflow_dispatch' \|\| \(.*conclusion == 'success' && .*event == 'push'\)/);
  });

  it('runs every workflow with a token that only reads', () => {
    for (const name of ['ci', 'dev-release', 'release']) {
      const yml = workflow(name);
      expect(yml, name).toMatch(/^permissions:\n {2}contents: read\n\n/m);
      expect(yml, name).not.toMatch(/: write$/m);
    }
  });

  it('gives a pull request\'s run no secrets', () => {
    expect(workflow('ci')).not.toMatch(/secrets\.|pull_request_target/);
  });

  it('says one license everywhere', () => {
    for (const p of ['', 'backend/', 'frontend/', 'e2e/']) expect(JSON.parse(readRoot(`${p}package.json`)).license, p).toBe('AGPL-3.0-only');
  });
});

describe('dev release workflow', () => {
  const workflow = () => readRoot('.github/workflows/dev-release.yml');

  it('never publishes to latest', () => {
    // The one thing that must not happen. `latest` is what every stable deployment
    // pulls, so a dev build landing there would push unreleased code to everybody.
    expect(workflow()).not.toMatch(/:latest/);
  });

  it('publishes both the moving tag and an immutable version', () => {
    // Both are needed: `dev` is what IMAGE_TAG=dev pulls, and X.Y.Z-dev.N is the only
    // form the update check can see, since `dev` is not a version and is filtered out
    // of the tag listing.
    const yml = workflow();
    expect(yml).toMatch(/citynet-backend:dev$/m);
    expect(yml).toMatch(/citynet-frontend:dev$/m);
    expect(yml).toMatch(/citynet-backend:\$\{\{ steps\.version\.outputs\.VERSION \}\}/);
    expect(yml).toMatch(/citynet-frontend:\$\{\{ steps\.version\.outputs\.VERSION \}\}/);
  });

  it('bakes the dev version into the image as APP_VERSION', () => {
    // Without it the container reports 'dev', which parses as nothing, and the update
    // check can neither offer it an update nor confirm one landed.
    expect(workflow()).toMatch(/APP_VERSION=\$\{\{ steps\.version\.outputs\.VERSION \}\}/);
  });

  it('gives each build a distinct version', () => {
    // A single moving X.Y.Z-dev would be the same version every time, so a dev
    // deployment would never see a newer one.
    expect(workflow()).toMatch(/-dev\.\$\{\{ github\.run_number \}\}/);
  });

  it('runs the tests before publishing', () => {
    expect(workflow()).toMatch(/needs: test/);
  });
});
