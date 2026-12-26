import { test, expect } from '@playwright/test';
import { signInAsGm, gmToken, asGm } from './helpers';

// Which of the PREMADE STRUCTURES a building is stays with it (2026-12-26): traffic goes by it, and a name of its own no longer says it.

test('a MARKETS placed by hand is still one once it is renamed (2026-12-26)', async ({ page, request }) => {
  const stamp = `${Date.now()}`.slice(-6), placed = `Night Stalls ${stamp}`, renamed = `Noodle Row ${stamp}`;
  await page.setViewportSize({ width: 1280, height: 900 });
  await signInAsGm(page);
  await page.getByRole('button', { name: '+ ADD_NEW_STRUCTURE' }).click();
  const panel = page.locator('.admin-panel');
  await panel.getByRole('button', { name: 'MARKETS', exact: true }).click();
  await panel.getByPlaceholder('Name', { exact: true }).fill(placed);
  await panel.locator('button[type="submit"]').click();

  const token = await gmToken(request);
  const all = async () => (await asGm(request, token, 'get', '/api/locations')) as { id: number; name: string; structure_type: string | null; parent_id: number | null }[];
  const called = async (name: string) => (await all()).find((l) => l.name === name);
  await expect.poll(async () => (await called(placed))?.structure_type, { timeout: 15_000 }).toBe('MARKETS');
  const { id } = (await called(placed))!;
  // Its stalls are parts of it, and have no type of their own.
  await expect.poll(async () => (await all()).filter((l) => l.parent_id === id).length, { timeout: 15_000 }).toBeGreaterThan(0);
  expect((await all()).filter((l) => l.parent_id === id).every((l) => l.structure_type === null)).toBe(true);
  const { id: _id, ...row } = (await all()).find((l) => l.id === id)!;
  await asGm(request, token, 'put', `/api/locations/${id}`, { ...row, name: renamed });
  expect((await called(renamed))?.structure_type).toBe('MARKETS');
});
