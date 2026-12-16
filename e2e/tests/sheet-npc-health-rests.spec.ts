import { test, expect } from '@playwright/test';
import { signInAsGm, gmToken, asGm, runningSystem, sheetTab, openGameSystem } from './helpers';

// One NPC sheet behind two tokens (the user, 2026-12-15): a level up on it raises both goblins' max HP by as much, each keeping the
// damage it has taken. A rest from the one it was opened from heals that one only; from the NPC library, which of them is asked.

test('an NPC\'s level raises every token on its sheet; its rests heal the ones the GM means (2026-12-15)', async ({ page, request }, info) => {
  test.setTimeout(120_000);
  const again = info.retry ? `_${info.retry + 1}` : '';
  const gm = await gmToken(request);
  await runningSystem(request, gm, {
    format: 1, name: `Goblinfold${again}`, core: { health: { model: 'pool' } },
    stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'wits', label: 'Wits' }] }],
    levels: { health: { how: 'formula', formula: '5 + 5 * @raider_level' } },
    choices: [{ id: 'classes', one: 'Class', many: 'Classes', levelled: true, options: [{ id: 'raider', label: 'Raider' }] }],
    rests: { short_rest: { name: 'Short rest', refills: [{ what: 'health', how: 'by', amount: '2' }] } },
    resting: { finish: 'sheet' },
  });
  const goblin = async (name: string, hp: number) => (await asGm(request, gm, 'post', '/api/locations',
    { name, description: 'An NPC', shape: 'friendly_rhombus', x: 0, y: 0, z: 0, width: 1, height: 1, depth: 1, hp_current: hp, hp_max: 10, hp_temp: 0 })).data[0].id as number;
  const [skab, nub] = [`Skab Fold${again}`, `Nub Fold${again}`];
  const ids = [await goblin(skab, 4), await goblin(nub, 8)];
  const label = `Fold Goblin${again}`;
  const npc = await asGm(request, gm, 'post', '/api/sheets/npcs', { npc_label: label, data: { name: skab } });
  for (const id of ids) await asGm(request, gm, 'post', `/api/sheets/npcs/${npc.id}/link`, { location_id: id });
  const health = async () => {
    const all = (await asGm(request, gm, 'get', '/api/locations')) as { id: number; hp_current: number; hp_max: number }[] | { data: { id: number; hp_current: number; hp_max: number }[] };
    const rows = Array.isArray(all) ? all : all.data;
    return ids.map((id) => { const t = rows.find((r) => r.id === id)!; return `${t.hp_current}/${t.hp_max}`; }).join(' ');
  };

  await page.setViewportSize({ width: 1280, height: 900 });
  await signInAsGm(page);
  await page.getByRole('button', { name: 'QUICK_ACCESS', exact: true }).click();
  const list = page.locator('.quick-access-panel');
  if (!(await list.getByText(skab, { exact: true }).isVisible())) await list.getByText(/DEFINED_STRUCTURES/).click();
  await list.getByText(skab, { exact: true }).click();
  await page.getByRole('button', { name: 'OPEN_SHEET', exact: true }).click();

  await sheetTab(page, 'CHARACTER');
  await page.getByRole('group', { name: 'Pick a Class' }).getByRole('button', { name: 'RAIDER' }).click();
  await expect.poll(health, { timeout: 15_000 }).toBe('9/15 13/15');
  await page.getByRole('group', { name: 'Raider', exact: true }).getByRole('button', { name: 'Raider level up' }).click();
  await expect.poll(health, { timeout: 15_000 }).toBe('14/20 18/20');

  // From the token it was opened on: that one.
  await sheetTab(page, 'STATS');
  const rest = async () => {
    await page.getByRole('group', { name: 'Rests' }).getByRole('button', { name: 'SHORT REST' }).click();
    await page.getByRole('group', { name: 'Take a Short rest?' }).getByRole('button', { name: 'REST', exact: true }).click();
  };
  await rest();
  await expect.poll(health, { timeout: 15_000 }).toBe('16/20 18/20');

  // From the library, no token: which of them, each with its health.
  await page.keyboard.press('Escape');
  await expect(page.getByRole('group', { name: 'Rests' })).toHaveCount(0);
  await openGameSystem(page);
  await page.getByRole('button', { name: 'NPC_LIBRARY', exact: true }).click();
  await page.getByRole('textbox', { name: 'Find an NPC' }).fill(label);
  await page.getByTitle('Open this NPC\'s full character sheet').click();
  await sheetTab(page, 'STATS');
  await rest();
  const which = page.getByRole('group', { name: 'SHORT REST: which of them?' });
  await which.getByRole('checkbox', { name: `${nub.toUpperCase()} · 18 OF 20` }).check();
  await which.getByRole('button', { name: 'REST 1' }).click();
  await expect.poll(health, { timeout: 15_000 }).toBe('16/20 20/20');
  await expect(which).toHaveCount(0);
});
