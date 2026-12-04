import { test, expect } from '@playwright/test';
import { signInAsPlayer, gmToken, asGm, runningSystem, approvedPlayer } from './helpers';

// A condition's NUMBER changed at the table (8d3b; approved mockup docs/mockups/condition-number.html, section 2): a player raises
// their EXHAUSTION with + on its opened chip in ID.EXE's HEALTH, puts FRIGHTENED on after HOW MANY at 3, and lowers it to 0, which
// takes it off. Each change is kept on the token and said in the dice tray's history.

test('a condition\'s number: + on the chip, HOW MANY when put on, − to 0 takes it off; each in the log (8d3b)', async ({ browser, request }, info) => {
  test.setTimeout(120_000);
  const again = info.retry ? `_${info.retry + 1}` : '';
  const gm = await gmToken(request);
  await runningSystem(request, gm, {
    format: 1, name: `Numberchange${again}`, core: { health: { model: 'pool' } },
    stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'might', label: 'Might' }] }],
    conditions: {
      exhausted: { name: 'Exhaustion', short: 'EXH', ends: 'number', number: { most: 6 } },
      frightened: { short: 'FRI', ends: 'number', number: { most: 4, again: 'higher' } },
    },
  });
  const player = { username: `e2e_numberchange${again}`, password: 'e2e-player-password' };
  const NAME = player.username.toUpperCase();
  await approvedPlayer(request, gm, player);
  const id = (await asGm(request, gm, 'post', '/api/locations', {
    name: player.username, description: '', shape: 'rhombus', owner: player.username, x: 0, y: 0, z: 0, width: 1, height: 1, depth: 1,
    hp_current: 10, hp_max: 10, hp_temp: 0, battle_map_id: -1, floor_index: -1,
  })).data[0].id;
  await asGm(request, gm, 'put', `/api/locations/${id}/conditions`, { conditions: [{ id: 'exhausted', value: 1 }] });
  const stored = async () => JSON.parse((await asGm(request, gm, 'get', '/api/locations')).find((l: { id: number }) => l.id === id).conditions || '[]');

  const context = await browser.newContext({ baseURL: info.project.use.baseURL, viewport: { width: 1280, height: 800 } });
  const mine = await context.newPage();
  await signInAsPlayer(mine, player);
  await mine.getByRole('button', { name: 'HIT_POINTS', exact: true }).click();
  const conditions = mine.getByRole('tabpanel').getByRole('region', { name: 'Conditions' });

  // + on the opened chip: 1 → 2.
  await conditions.getByRole('button', { name: 'Exhaustion 1', exact: true }).click({ timeout: 15_000 });
  await conditions.getByRole('group', { name: 'Exhaustion\'s number' }).getByRole('button', { name: 'Raise Exhaustion' }).click();
  await expect.poll(stored, { timeout: 15_000 }).toEqual([{ id: 'exhausted', value: 2 }]);
  await expect(conditions.getByRole('button', { name: 'Exhaustion 2', exact: true })).toBeVisible({ timeout: 15_000 });

  // FRIGHTENED put on: HOW MANY first, raised to 3.
  await conditions.getByRole('button', { name: '+ CONDITION' }).click();
  await conditions.getByRole('listbox', { name: 'Put on a condition' }).getByRole('option', { name: 'FRIGHTENED' }).click();
  const ask = conditions.getByRole('group', { name: 'Put on Frightened' });
  const raise = ask.getByRole('button', { name: 'Raise Frightened' });
  await raise.click();
  await raise.click();
  await ask.getByRole('button', { name: 'PUT ON' }).click();
  await expect.poll(stored, { timeout: 15_000 }).toEqual([{ id: 'exhausted', value: 2 }, { id: 'frightened', value: 3 }]);

  // − on EXHAUSTION down to 0: off.
  await conditions.getByRole('button', { name: 'DONE' }).click();
  await conditions.getByRole('button', { name: 'Exhaustion 2', exact: true }).click();
  const lower = conditions.getByRole('group', { name: 'Exhaustion\'s number' }).getByRole('button', { name: 'Lower Exhaustion' });
  await lower.click();
  await expect.poll(stored, { timeout: 15_000 }).toEqual([{ id: 'exhausted', value: 1 }, { id: 'frightened', value: 3 }]);
  await lower.click();
  await expect.poll(stored, { timeout: 15_000 }).toEqual([{ id: 'frightened', value: 3 }]);

  // Each in the dice tray's history, for everyone.
  await mine.getByRole('button', { name: 'DICE_ROLLER', exact: true }).click();
  const toggle = mine.getByTitle('TOGGLE_HISTORY');
  await expect(async () => {
    if (!(await toggle.isVisible())) await mine.getByRole('button', { name: 'DICE_TRAY.exe', exact: true }).click();
    await expect(toggle).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 15_000 });
  if (!(await mine.getByTestId('dice-history').isVisible())) await toggle.click();
  const history = mine.getByTestId('dice-history');
  for (const line of [`${NAME} · EXHAUSTION 1 → 2`, `${NAME} · FRIGHTENED ON AT 3`, `${NAME} · EXHAUSTION 2 → 1`, `${NAME} · EXHAUSTION 1 → 0 · OFF`]) {
    await expect(history.getByText(line, { exact: false }).first(), line).toBeVisible({ timeout: 15_000 });
  }
  await context.close();
});
