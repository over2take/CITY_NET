import { test, expect } from '@playwright/test';
import { signInAsPlayer, gmToken, asGm, runningSystem, approvedPlayer } from './helpers';

// A condition's NUMBER at the table, shown (8d3a; approved mockup docs/mockups/condition-number.html, section 2): EXHAUSTION 2 on a
// player's token and 3 on a friendly NPC's, set through the API. The player sees their chip "EXH 2" in ID.EXE's HEALTH, opened with its
// name and number and the words AT 2, and both numbers on the map's icons, the NPC's too: everyone sees a number. Changing it is
// 8d3b's.

test('a condition\'s number: on the chip, opened with its words at that number, and on the map\'s icons for everyone (8d3a)', async ({ browser, request }, info) => {
  test.setTimeout(120_000);
  const again = info.retry ? `_${info.retry + 1}` : '';
  const gm = await gmToken(request);
  await runningSystem(request, gm, {
    format: 1, name: `Numberfall${again}`, core: { health: { model: 'pool' } },
    stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'might', label: 'Might' }] }],
    conditions: { exhausted: { name: 'Exhaustion', short: 'EXH', ends: 'number', number: { most: 6, steps: ['Slow.', 'Speed halved.', 'Weak.'] } } },
  });
  const player = { username: `e2e_numbered${again}`, password: 'e2e-player-password' };
  await approvedPlayer(request, gm, player);
  const place = async (body: Record<string, unknown>) => (await asGm(request, gm, 'post', '/api/locations', {
    description: '', x: 0, y: 0, z: 0, width: 1, height: 1, depth: 1, hp_current: 10, hp_max: 10, hp_temp: 0, ...body,
  })).data[0].id;
  const mineId = await place({ name: player.username, shape: 'rhombus', owner: player.username, battle_map_id: -1, floor_index: -1 });
  // On the city map, as the GM places an NPC there.
  const ogreId = await place({ name: `Ogre${again}`, shape: 'friendly_rhombus', x: 6 });
  await asGm(request, gm, 'put', `/api/locations/${mineId}/conditions`, { conditions: [{ id: 'exhausted', value: 2 }] });
  await asGm(request, gm, 'put', `/api/locations/${ogreId}/conditions`, { conditions: [{ id: 'exhausted', value: 3 }, { id: 'prone' }] });

  const context = await browser.newContext({ baseURL: info.project.use.baseURL, viewport: { width: 1280, height: 800 } });
  const mine = await context.newPage();
  await signInAsPlayer(mine, player);

  // The map: each token's icon with its number in the corner, the NPC's as well as their own.
  await expect.poll(async () => (await mine.getByTestId('map-condition-number').allTextContents()).sort(), { timeout: 20_000 }).toEqual(['2', '3']);

  // HEALTH: the chip with its number, opened with its name, the number and the words at 2.
  await mine.getByRole('button', { name: 'HIT_POINTS', exact: true }).click();
  const conditions = mine.getByRole('tabpanel').getByRole('region', { name: 'Conditions' });
  const chip = conditions.getByRole('button', { name: 'Exhaustion 2', exact: true });
  await expect(chip).toHaveText('EXH2', { timeout: 15_000 });
  await chip.click();
  const open = conditions.getByRole('group', { name: 'Exhaustion', exact: true });
  await expect(open).toContainText('EXHAUSTION 2');
  await expect(open.getByTestId('condition-step')).toHaveText('At 2: Speed halved.');
  await context.close();
});
