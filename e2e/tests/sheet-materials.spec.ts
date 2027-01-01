import { test, expect } from '@playwright/test';
import { signInAsPlayer, gmToken, runningSystem, approvedPlayer, asGm, sheetTab, spellLine } from './helpers';

// A spell's materials at the table (9d6d3b; approved mockup docs/mockups/material-components.html, 2026-12-12, all A). Ember Fan
// needs a Sulfur Pinch a cast uses. On ACTIONS its line says MATERIALS Sulfur Pinch ×1 ✓ (HAS 2) · USED; the player ticks USE beside
// CAST, and each cast takes one off their gear. With none left the cast still goes, and USE stays ticked but can't be changed.
// Signed in on another device, USE is still ticked: it is kept on the character's sheet. (9d6d3c) − and + change how many.

test('a spell\'s MATERIALS on ACTIONS, USE ticked: each cast takes one, none left still casts, the tick kept on another device (9d6d3b)', async ({ page, browser, request }, info) => {
  test.setTimeout(120_000);
  const again = info.retry ? `_${info.retry + 1}` : '';
  const gm = await gmToken(request);
  await runningSystem(request, gm, {
    format: 1, name: `Sulfurfall${again}`, core: { health: { model: 'pool' } },
    items: {
      types: [
        { id: 'spells', label: 'SPELLS', one: 'Spell', cast: 'pools', columns: [{ id: 'level', label: 'LEVEL', kind: 'number' }, { id: 'materials', label: 'MATERIALS', kind: 'items' }] },
        { id: 'gear', label: 'GEAR', one: 'Gear', columns: [] },
      ],
      list: [
        { id: 'fan', label: 'Ember Fan', type: 'spells', values: { level: 0, materials: [{ item: 'sulfur', count: 1, used: true }] } },
        { id: 'sulfur', label: 'Sulfur Pinch', type: 'gear' },
      ],
    },
  });
  const player = { username: `e2e_sulfurcaster${again}`, password: 'e2e-player-password' };
  await approvedPlayer(request, gm, player);
  const sheetOf = async () => (await asGm(request, gm, 'get', `/api/sheets/user/${player.username}`)).data;
  const sulfur = async () => (JSON.parse((await sheetOf()).inventory) as { name: string; qty: number }[]).find((l) => l.name === 'Sulfur Pinch')?.qty ?? 0;

  await page.setViewportSize({ width: 1280, height: 900 });
  await signInAsPlayer(page, player);
  await page.getByRole('button', { name: 'CHARACTER_CONTROLS', exact: true }).click();
  await page.getByRole('button', { name: 'CHARACTER_SHEET', exact: true }).click();
  await expect.poll(async () => (await request.get(`/api/sheets/user/${player.username}`, { headers: { Authorization: `Bearer ${gm}` } })).ok(), { timeout: 15_000 }).toBe(true);
  await asGm(request, gm, 'put', `/api/sheets/user/${player.username}`, { fields: { inventory: JSON.stringify([
    { name: 'Ember Fan', qty: 1, enc: '', bundled: false, carry: 'stowed', location: '', type: 'spells' },
    { name: 'Sulfur Pinch', qty: 2, enc: '', bundled: false, carry: 'stowed', location: '', type: 'gear' },
  ]) } });
  await sheetTab(page, 'ACTIONS');
  const fan = spellLine(page, 'Ember Fan');
  await expect(page.getByRole('note', { name: /MATERIALS: Sulfur Pinch ×1 ✓ \(HAS 2\) · USED$/ })).toBeVisible({ timeout: 15_000 });

  // − and + on the sulfur's line, on GEAR (9d6d3c): one more, one fewer, its card never opened by them.
  await sheetTab(page, 'GEAR');
  const many = page.getByRole('group', { name: 'How many Sulfur Pinch' });
  await many.getByRole('button', { name: 'One more Sulfur Pinch' }).click();
  await expect.poll(sulfur, { timeout: 15_000 }).toBe(3);
  await many.getByRole('button', { name: 'One fewer Sulfur Pinch' }).click();
  await expect.poll(sulfur, { timeout: 15_000 }).toBe(2);

  // USE ticked, kept on the sheet.
  await sheetTab(page, 'ACTIONS');
  const use = fan.getByRole('checkbox', { name: /^USE SULFUR PINCH ×1/ });
  // Ticked once the server has kept it: the box shows the sheet as saved.
  await use.click();
  await expect(use).toBeChecked({ timeout: 15_000 });
  await expect.poll(async () => (await sheetOf())._use_materials, { timeout: 15_000 }).toEqual({ fan: true });

  // Each cast takes one.
  await fan.getByRole('button', { name: 'CAST Ember Fan' }).click();
  await expect.poll(sulfur, { timeout: 15_000 }).toBe(1);
  await expect(page.getByRole('note', { name: /MATERIALS: Sulfur Pinch ×1 ✓ \(HAS 1\) · USED$/ })).toBeVisible({ timeout: 15_000 });
  await fan.getByRole('button', { name: 'CAST Ember Fan' }).click();
  await expect.poll(sulfur, { timeout: 15_000 }).toBe(0);

  // None left: the line says so, USE ticked but held, CAST still there and still casts.
  await expect(page.getByRole('note', { name: /MATERIALS: Sulfur Pinch ×1 ✗ \(HAS 0\) · USED$/ })).toBeVisible({ timeout: 15_000 });
  const held = fan.getByRole('checkbox', { name: 'USE SULFUR PINCH ×1 (HAS 0) when casting Ember Fan' });
  await expect(held).toBeChecked();
  await expect(held).toBeDisabled();
  await expect(fan.getByRole('button', { name: 'CAST Ember Fan' })).toBeEnabled();

  // Another device: the tick is the sheet's, so it is there.
  const other = await browser.newContext({ baseURL: info.project.use.baseURL, viewport: { width: 1280, height: 900 } });
  const second = await other.newPage();
  await signInAsPlayer(second, player);
  await second.getByRole('button', { name: 'CHARACTER_CONTROLS', exact: true }).click();
  await second.getByRole('button', { name: 'CHARACTER_SHEET', exact: true }).click();
  await sheetTab(second, 'ACTIONS');
  await expect(spellLine(second, 'Ember Fan').getByRole('checkbox', { name: /^USE SULFUR PINCH ×1/ })).toBeChecked({ timeout: 15_000 });
  await other.close();
});
