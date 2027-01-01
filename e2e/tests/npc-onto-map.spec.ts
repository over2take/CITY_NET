import { test, expect, type Page } from '@playwright/test';
import { signInAsGm, gmToken, asGm, openGameSystem } from './helpers';

// HOW MANY, and dragging from NPC_LIBRARY.EXE (Phase 9; approved mockup docs/mockups/dead-characters.html): three tokens of one NPC on its
// one sheet, each with its own health; an NPC let go on the map, placed there; and let go on a token, given it once said yes to.

interface Token { id: number; name: string; x: number; z: number; hp_max: number }
const drag = async (page: Page, from: { x: number; y: number }, to: { x: number; y: number }) => {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + 12, from.y + 6, { steps: 3 });
  await page.mouse.move(to.x - 6, to.y, { steps: 6 });
  // The browser says only that it came in on the first move over the map: one more, as a hand makes.
  await page.mouse.move(to.x, to.y, { steps: 2 });
};

test('NPC_LIBRARY.EXE: three placed at once; one dragged onto the map; one onto a token, asked first (Phase 9)', async ({ page, request }, info) => {
  test.setTimeout(120_000);
  const again = info.retry ? `_${info.retry + 1}` : '';
  const gm = await gmToken(request);
  await asGm(request, gm, 'put', '/api/sheets/system', { system: 'generic' });
  const [grunt, chief] = [`Dropta Grunt${again}`, `Dropta Chief${again}`];
  await asGm(request, gm, 'post', '/api/sheets/npcs', { npc_label: grunt, folder: `Dropta${again}`, data: { hp_max: 9 } });
  await asGm(request, gm, 'post', '/api/sheets/npcs', { npc_label: chief, folder: `Dropta${again}`, data: { hp_max: 30 } });
  const tokens = async (name: string) => {
    const all = await asGm(request, gm, 'get', '/api/locations');
    return ((Array.isArray(all) ? all : all.data) as Token[]).filter((l) => l.name === name);
  };

  await signInAsGm(page);
  await openGameSystem(page);
  await page.getByRole('button', { name: 'NPC_LIBRARY', exact: true }).click();
  const lib = page.locator('.win95-window').filter({ hasText: 'NPC_LIBRARY.EXE' });
  const row = (name: string) => lib.getByRole('option', { name });
  const said = lib.getByRole('status', { name: 'Library' });
  const button = (name: string) => lib.getByRole('button', { name, exact: true });
  const middle = async (name: string) => { const b = (await row(name).boundingBox())!; return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
  await lib.getByRole('tab', { name: `DROPTA${again}, 2` }).click();

  // Three of one NPC: one sheet, each its own health, apart.
  await row(grunt).click();
  await lib.getByRole('spinbutton', { name: 'HOW MANY' }).fill('3');
  await button('PLACE').click();
  await expect(said).toHaveText('3 TOKENS PLACED AS ENEMIES IN THE MIDDLE OF YOUR VIEW');
  await expect(row(grunt)).toContainText('3 TOKENS');
  const three = await tokens(grunt);
  expect(three.map((t) => t.hp_max)).toEqual([9, 9, 9]);
  expect(new Set(three.map((t) => t.x)).size).toBe(3);

  // Let go on the map, left of the window: placed there, not in the middle of the view.
  await lib.getByRole('spinbutton', { name: 'HOW MANY' }).fill('1');
  const box = (await lib.boundingBox())!;
  const spot = { x: Math.round(box.x * 0.6), y: Math.round(box.y + box.height * 0.75) };
  const clear = await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.tagName, [spot.x, spot.y]);
  expect(clear).toBe('CANVAS');
  const words = page.getByTestId('npc-drop-words');
  await drag(page, await middle(chief), spot);
  await expect(words).toHaveText(`PLACE ${chief.toUpperCase()} AS ENEMY`);
  await page.mouse.up();
  await expect(said).toHaveText(`${chief.toUpperCase()} PLACED AS AN ENEMY`);
  await expect(words).toHaveCount(0);
  const [placed] = await tokens(chief);
  expect(Math.hypot(placed.x - three[0].x, placed.z - three[0].z)).toBeGreaterThan(1);

  // Let go on that token, the other NPC: asked first, since it has a sheet.
  await expect(row(chief)).toContainText('1 TOKEN');
  await drag(page, await middle(grunt), spot);
  // Moved about a little, as a hand is: the map answers only when the mouse moves, and the token may still be growing in.
  await expect(async () => {
    await page.mouse.move(spot.x + 1, spot.y);
    await page.mouse.move(spot.x, spot.y);
    await expect(words).toHaveText(`GIVE THIS TOKEN ${grunt.toUpperCase()}'S SHEET`, { timeout: 500 });
  }).toPass({ timeout: 15_000 });
  await page.mouse.up();
  await expect(lib.getByRole('alertdialog', { name: 'Change sheet' })).toContainText(`THIS TOKEN ALREADY USES ${chief.toUpperCase()}. GIVE IT ${grunt.toUpperCase()} INSTEAD?`);
  await button('YES, CHANGE IT').click();
  await expect(said).toHaveText(`THE TOKEN NOW USES ${grunt.toUpperCase()}'S SHEET`);
  await expect(row(grunt)).toContainText('4 TOKENS');
});

// Dropped on a battle map nothing had happened: only the city's drawing was asked where the pointer was (2026-12-28).
test('one dragged onto a battle map is placed on its floor, where it was let go', async ({ page, request }, info) => {
  test.setTimeout(45_000);
  const again = info.retry ? `_${info.retry + 1}` : '';
  const gm = await gmToken(request);
  await asGm(request, gm, 'put', '/api/sheets/system', { system: 'generic' });
  const [guard, place] = [`Cellardrop Guard${again}`, `Cellardrop Vault${again}`];
  await asGm(request, gm, 'post', '/api/sheets/npcs', { npc_label: guard, folder: `Cellardrop${again}`, data: { hp_max: 12 } });
  const made = await asGm(request, gm, 'post', '/api/locations', { name: place, description: 'A cellar.', shape: 'box', x: 40, y: 0, z: 40, width: 2, height: 2, depth: 2 });
  const id = made.data[0].id as number;
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
  const map = await request.post(`/api/locations/${id}/battle_maps`, {
    headers: { Authorization: `Bearer ${gm}` }, multipart: { designation: 'GROUND', image: { name: 'map.png', mimeType: 'image/png', buffer: png } },
  });
  expect(map.ok(), await map.text()).toBe(true);

  await signInAsGm(page);
  await openGameSystem(page);
  await page.getByRole('button', { name: 'NPC_LIBRARY', exact: true }).click();
  const lib = page.locator('.win95-window').filter({ hasText: 'NPC_LIBRARY.EXE' });
  // Out of the way while the building is found.
  await lib.getByRole('button', { name: 'MINIMIZE' }).click();
  await page.getByRole('button', { name: 'CITY', exact: true }).click();
  await page.getByRole('button', { name: 'QUICK_ACCESS', exact: true }).click();
  const list = page.locator('.quick-access-panel');
  await list.getByText(/DEFINED_STRUCTURES/).click();
  await list.getByText(place, { exact: true }).click();
  await page.getByRole('button', { name: 'ENTER_BATTLE_MAP (1)' }).click();
  await expect(page.getByRole('button', { name: 'EXIT', exact: true })).toBeVisible({ timeout: 15_000 });
  if (await list.isVisible()) await page.getByRole('button', { name: 'QUICK_ACCESS', exact: true }).click();

  await lib.getByRole('button', { name: 'PUT_BACK' }).click();
  await lib.getByRole('tab', { name: `CELLARDROP${again}, 1` }).click();
  const row = lib.getByRole('option', { name: guard });
  const words = page.getByTestId('npc-drop-words');
  // On the map, left of the window.
  const box = (await lib.boundingBox())!;
  const spot = { x: Math.round(box.x * 0.6), y: Math.round(box.y + box.height * 0.75) };
  await expect.poll(() => page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.tagName, [spot.x, spot.y])).toBe('CANVAS');
  const from = (await row.boundingBox())!;
  await drag(page, { x: from.x + from.width / 2, y: from.y + from.height / 2 }, spot);
  await expect(words).toHaveText(`PLACE ${guard.toUpperCase()} AS ENEMY`);
  await page.mouse.up();
  await expect(lib.getByRole('status', { name: 'Library' })).toHaveText(`${guard.toUpperCase()} PLACED AS AN ENEMY`);
  const all = await asGm(request, gm, 'get', '/api/locations') as (Token & { battle_map_id: number | null; floor_index: number | null })[];
  expect(all.filter((l) => l.name === guard).map((l) => [l.battle_map_id, l.floor_index])).toEqual([[id, 0]]);
});
