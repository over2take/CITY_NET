import { writeFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import { summarize } from './cityTimings';
import { gmToken, asGm } from './tests/helpers';

// Instrument only the module served to this browser. Fail loudly if a boundary moves.
const boundaries = {
  waterPlan: 'const generatedWater =',
  streets: 'const sectors =',
  districts: 'const grid =',
  reservations: 'const campuses =',
  plots: 'const selectCivic =',
  architecture: 'if (architectureSites.size)',
  layouts: 'const customModels =',
  parking: 'if (active.parking)',
  details: 'const level = active.courtDetail',
  report: 'const result = {',
  end: 'return result;',
};

test('MIXED METROPOLIS performance baseline', async ({ page, request, browser }) => {
  const token = await gmToken(request);
  const gm = (path: string) => asGm(request, token, 'get', '/api/' + path);
  const bounds = { min: { x: -1500, z: -1500 }, max: { x: 1500, z: 1500 } };
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/src/cityGen/index.ts*', async route => {
    const response = await route.fetch();
    let body = await response.text();
    for (const [key, anchor] of Object.entries(boundaries)) {
      expect(body.split(anchor).length, anchor).toBe(2);
      body = body.replace(anchor, 'performance.mark("city-' + key + '"); ' + anchor);
    }
    await route.fulfill({ response, body });
  });
  // Use the app's Vite preamble, with an isolated panel instead of the full game.
  await page.route('**/src/main.tsx*', route => route.fulfill({
    contentType: 'application/javascript',
    body: `
      import React from '/node_modules/.vite/deps/react.js';
      import ReactDOM from '/node_modules/.vite/deps/react-dom_client.js';
      import { Canvas } from '/node_modules/.vite/deps/@react-three_fiber.js';
      import { AdminPanel } from '/src/components/AdminPanel.tsx';
      import { InstancedBuildings } from '/src/components/Buildings.tsx';
      window.bench = { React, createRoot: ReactDOM.createRoot, Canvas, AdminPanel, InstancedBuildings };
    `,
  }));
  await page.goto('/');
  await page.waitForFunction(() => !!window.bench, null, { timeout: 20000 });
  await page.unrouteAll();
  await page.evaluate(() => {
    const { createRoot, React, Canvas } = window.bench;
    document.body.style.margin = '0';
    const host = document.createElement('div');
    host.style.cssText = 'width:640px;height:480px;position:fixed;inset:0;pointer-events:none';
    document.body.append(host);
    window.panel = createRoot(document.getElementById('root'));
    const map = createRoot(host);
    // Keep the same WebGL context and shader cache across all runs.
    window.showBuildings = child => map.render(React.createElement(Canvas, {
      frameloop: 'never', orthographic: true,
      camera: { position: [0, 1000, 1], far: 3000 },
      onCreated: state => { window.view = state; },
    }, child));
    window.showBuildings(React.createElement("group"));
  });

  await page.waitForFunction(() => !!window.view, null, { timeout: 15000 });
  const samples = [];
  for (const [size, seed, water] of [
    [300, 42, 'NONE'], // warm up imports, shaders and the API
    ...[42, 33, 54].flatMap(seed => [
      [300, seed, 'NONE'], [600, seed, 'NONE'], [900, seed, 'NONE'], [900, seed, 'RIVER'],
    ]),
  ] as const) {
    if (samples.length) await asGm(request, token, 'post', '/api/locations/purge-region', { bounds });
    for (const path of ['locations', 'roads', 'water', 'overpasses']) expect(await gm(path), path).toHaveLength(0);
    const sample = await page.evaluate(async ({ size, seed, water, token }) => {
      const { React, AdminPanel, InstancedBuildings } = window.bench;
      const h = React.createElement;
      const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
      const now = () => performance.now();
      const r = size / 2;
      let saved = 0;
      const key = [size, seed, water, now()].join('-');
      const panel = h(AdminPanel, {
        key, token, view: 'city_gen',
        socketRef: { current: null }, locations: [], roads: [], waterBodies: [], editData: {},
        cityLayout: 'METROPOLIS', citySectionType: 'MIXED', cityGenDrawMode: 'rect',
        cityWater: water, citySeed: String(seed), genBoundaryTrail: [],
        roadSelectionBounds: { min: { x: -r, z: -r }, max: { x: r, z: r } },
        cityDetailState: [{ parkingEnabled: true, garageDensity: 100, openCourts: false }, () => {}],
        refreshLocations: () => { saved = now(); },
      });
      await new Promise(resolve => window.panel.render(h('div', { key, ref: el => { if (el) resolve(el); } }, panel)));
      await frame();
      const button = [...document.querySelectorAll('button')].find(b => b.textContent === 'GENERATE_CITY_GRID');
      if (!button) throw Error('Generation button missing');
      performance.clearMarks();
      performance.clearResourceTimings();
      const start = now();
      let previous = start, gap = 0;
      button.click();
      do {
        await frame();
        const time = now();
        gap = Math.max(gap, time - previous);
        previous = time;
        if (time - start > 90000 || document.body.textContent?.includes('SYSTEM_ERROR'))
          throw Error(document.body.innerText.slice(-600));
      } while (!saved);
      const marks = performance.getEntriesByType('mark').filter(m => m.name.startsWith('city-'));
      if (marks.at(-1)?.name !== 'city-end') throw Error('Missing generator end mark');
      const stages = Object.fromEntries(marks.slice(0, -1).map((m, i) =>
        [m.name.slice(5), marks[i + 1].startTime - m.startTime]));
      const end = marks.at(-1).startTime;
      const posts = performance.getEntriesByType('resource').filter(e => e.name.includes('/api/'));
      const uploads = posts.map(e => ({ path: new URL(e.name).pathname, duration: e.duration }));
      const locationPosts = uploads.filter(u => u.path === '/api/locations').reduce((t, u) => t + u.duration, 0);
      const beforeRead = now();
      const response = await fetch('/api/locations', { headers: { Authorization: 'Bearer ' + token } });
      if (!response.ok) throw Error('Readback failed');
      const rows = await response.json();
      const read = now() - beforeRead;
      const renderStart = now();
      const roots = new Map(rows.filter(row => !row.parent_id).map(row => [row.id, row]));
      const buildings = rows.filter(row => !['alley', 'alley_marked', 'court_walk'].includes(row.shape))
        .map(row => ({ ...row, rootLoc: roots.get(row.parent_id || row.id) }));
      if (buildings.some(b => !b.rootLoc)) throw Error('Missing root after save');
      const { gl, scene, camera } = window.view;
      camera.zoom = 420 / size;
      camera.updateProjectionMatrix();
      camera.lookAt(0, 0, 0);
      window.showBuildings(h(InstancedBuildings, { key, buildings, isDragging: false, onSelect: () => {} }));
      for (;;) {
        await frame();
        let count = 0;
        scene.traverse(m => { if (m.instanceColor) count += m.count; });
        if (count >= buildings.length * 2 && count > 0) break;
        if (now() - renderStart > 10000) throw Error('Instanced meshes did not initialize');
      }
      const context = gl.getContext();
      const pixel = new Uint8Array(4);
      const draw = () => {
        gl.render(scene, camera);
        context.readPixels(0, 0, 1, 1, context.RGBA, context.UNSIGNED_BYTE, pixel);
      };
      draw();
      const mount = now() - renderStart;
      const repeat = now();
      for (let i = 0; i < 3; i++) draw();
      const redraw = (now() - repeat) / 3;
      window.showBuildings(null);
      await frame();
      return { size, seed, water, parts: rows.length, requests: posts.length, uploads, locationPosts, ...stages,
        generation: end - marks[0].startTime, save: saved - end, total: saved - start,
        gap, read, mount, redraw };
    }, { size, seed, water, token });
    expect(errors).toEqual([]);
    expect(sample.locationPosts).toBeGreaterThan(0);
    expect(sample.parts).toBeGreaterThan(0);
    expect(sample.requests).toBeGreaterThan(0);
    expect(sample.uploads.some(u => u.path === '/api/water')).toBe(water === 'RIVER');
    const stageKeys = Object.keys(boundaries).slice(0, -1);
    expect(Object.keys(sample).filter(key => stageKeys.includes(key))).toEqual(stageKeys);
    console.log(size, seed, water, sample.parts, 'rows', Math.round(sample.total), 'ms');
    samples.push(sample);
  }
  const results = { chrome: browser.version(), medians: summarize(samples), samples: samples.slice(1) };
  console.table(results.medians);
  const path = test.info().outputPath('city-timings.json');
  writeFileSync(path, JSON.stringify(results, null, 2));
  console.log(path);
});
