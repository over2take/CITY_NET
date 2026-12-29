import { test, expect } from '@playwright/test';
import { signInAsGm, gmToken, runningSystem, asGm, clearMap, openNpc } from './helpers';

// FIND on GENERATE_SHEET's tiers, past ten of them (2026-12-29; approved mockup docs/mockups/features-and-dice.html, part 11): a game of twelve,
// one found by part of its name and made: its own health on the token.

const NAMES = ['Brute', 'Cave Bear', 'Cutthroat', 'Ghoul', 'Guard', 'Knight', 'Ogre', 'Scout', 'Shade', 'Troll', 'Wolf', 'Wyvern'];

test('a tier found by name, and the sheet made from it', async ({ page, request }, info) => {
  test.setTimeout(90_000);
  const again = info.retry ? `_${info.retry + 1}` : '';
  const gm = await gmToken(request);
  await clearMap(request, gm);
  await runningSystem(request, gm, { format: 1, name: `Beastlist${again}`, core: { health: { model: 'pool' } },
    npc: { tiers: NAMES.map((label, i) => ({ id: label.toLowerCase().replace(' ', '_'), label, hp: 10 + i, defense: 12 })) } });
  const name = `Den Beast${again}`;
  const id = (await asGm(request, gm, 'post', '/api/locations', { name, description: 'An NPC', shape: 'enemy_rhombus', x: 0, y: 0, z: 125, width: 1, height: 1, depth: 1, hp_current: 1, hp_max: 1, hp_temp: 0 })).data[0].id;
  await page.setViewportSize({ width: 1280, height: 900 });
  await signInAsGm(page);
  await openNpc(page, name);
  const tiers = page.getByRole('combobox', { name: 'NPC tier' });
  await expect(tiers.getByRole('option')).toHaveCount(12);
  await page.getByRole('searchbox', { name: 'Find a tier' }).fill('wy');
  await expect(tiers).toHaveValue('wyvern');
  await expect(tiers.getByRole('option')).toHaveCount(1);
  await page.getByRole('button', { name: 'GENERATE_SHEET', exact: true }).click();
  await expect.poll(async () => (await asGm(request, gm, 'get', '/api/locations') as { id: number; hp_max: number }[]).find((l) => l.id === id)!.hp_max, { timeout: 15_000 }).toBe(21);
});
