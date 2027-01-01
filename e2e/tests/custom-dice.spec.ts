import { test, expect, type Page } from '@playwright/test';
import { signInAsGm, signInAsPlayer, gmToken, asGm, approvedPlayer } from './helpers';

// CUSTOM_DIE.EXE at the table (8z4b, Phase 8's end: custom dice had server tests and no journey). The GM makes a die of
// three faces, two numbers and a word, from DICE_ROLLER's + CUSTOM_DIE.EXE, after a standard die's name is refused; a
// player sees it under THE TABLE'S DICE without reloading and rolls two, each landing on one of its faces; the GM's ⚙
// renames it and gives it a fourth face, which the player sees; the GM's ✕ deletes it, gone for the player too.

type Broadcast = { results: Record<string, unknown[]> };

/** Every roll the server sends this page. */
const listen = (page: Page) => {
  const rolls: Broadcast[] = [];
  page.on('websocket', (ws) => ws.on('framereceived', (f) => {
    const m = /^42\["diceRollBroadcast",(.*)\]$/s.exec(String(f.payload));
    if (m) rolls.push(JSON.parse(m[1]));
  }));
  return rolls;
};

test('CUSTOM_DIE.EXE: the GM makes a die, a player rolls it, the GM changes it and deletes it', async ({ page, browser, request }, info) => {
  test.setTimeout(120_000);
  const name = `Omen ${info.retry + 1}`;
  const renamed = `Hex ${info.retry + 1}`;
  const player = { username: `e2e_dicer${info.retry ? `_${info.retry + 1}` : ''}`, password: 'e2e-player-password' };
  const gm = await gmToken(request);
  await approvedPlayer(request, gm, player);
  const dieOnServer = async (label: string) => ((await asGm(request, gm, 'get', '/api/custom_dice')) as { id: number; name: string; sides: number; faces: { value: string }[] }[]).find((d) => d.name === label);

  // The GM: + CUSTOM_DIE.EXE, three sides.
  await page.setViewportSize({ width: 1280, height: 800 });
  await signInAsGm(page);
  await page.getByRole('button', { name: 'DICE_ROLLER', exact: true }).click();
  await page.getByRole('button', { name: '+ CUSTOM_DIE.EXE', exact: true }).click();
  await expect(page.getByText('CUSTOM_DIE.EXE', { exact: true })).toBeVisible();
  await page.getByLabel('Sides', { exact: true }).fill('3');
  await page.getByRole('button', { name: 'SET', exact: true }).click();
  for (const [i, face] of ['1', '2', 'Skull'].entries()) await page.getByLabel(`Face ${i + 1}`, { exact: true }).fill(face);
  // A standard die's name is refused, the box marked; the faces stay.
  await page.getByLabel('Die name', { exact: true }).fill('d6');
  await page.getByRole('button', { name: 'CREATE', exact: true }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'name taken by a standard die' })).toBeVisible();
  await expect(page.getByLabel('Die name', { exact: true })).toHaveAttribute('aria-invalid', 'true');
  await expect(page.getByLabel('Face 3', { exact: true })).toHaveValue('Skull');
  await page.getByLabel('Die name', { exact: true }).fill(name);
  await page.getByRole('button', { name: 'CREATE', exact: true }).click();
  await expect(page.getByText('CUSTOM_DIE.EXE', { exact: true })).toBeHidden();
  await expect.poll(async () => (await dieOnServer(name))?.faces.map((f) => f.value)).toEqual(['1', '2', 'Skull']);
  const tableDice = page.getByRole('group', { name: 'THE TABLE\'S DICE' });
  await expect(tableDice.getByText(name, { exact: true })).toBeVisible();

  // A player, signed in already: the die comes to them, and two land on its faces.
  const context = await browser.newContext({ baseURL: info.project.use.baseURL, viewport: { width: 1280, height: 800 } });
  const mine = await context.newPage();
  const rolls = listen(mine);
  await signInAsPlayer(mine, player);
  await mine.getByRole('button', { name: 'DICE_ROLLER', exact: true }).click();
  const theirs = mine.getByRole('group', { name: 'THE TABLE\'S DICE' });
  await expect(theirs.getByText(name, { exact: true })).toBeVisible();
  // Players roll it, never change it.
  await expect(theirs.getByRole('button', { name: `Edit ${name}` })).toHaveCount(0);
  for (let i = 0; i < 2; i += 1) await theirs.getByRole('button', { name: `One more ${name}` }).click();
  await mine.getByRole('button', { name: /ROLL DICE/ }).click();
  await expect.poll(() => rolls.length, { timeout: 15_000 }).toBe(1);
  const landed = Object.values(rolls[0].results).flat().map(String);
  expect(landed).toHaveLength(2);
  for (const face of landed) expect(['1', '2', 'Skull']).toContain(face);

  // The GM's ⚙: renamed, a fourth face. The player sees it as it is now.
  await tableDice.getByRole('button', { name: `Edit ${name}` }).click();
  await expect(page.getByText('CUSTOM_DIE.EXE · EDIT', { exact: true })).toBeVisible();
  await expect(page.getByLabel('Face 3', { exact: true })).toHaveValue('Skull');
  await page.getByLabel('Die name', { exact: true }).fill(renamed);
  await page.getByLabel('Sides', { exact: true }).fill('4');
  await page.getByRole('button', { name: 'SET', exact: true }).click();
  await page.getByLabel('Face 4', { exact: true }).fill('Crown');
  await page.getByRole('button', { name: 'SAVE', exact: true }).click();
  await expect(page.getByText('CUSTOM_DIE.EXE · EDIT', { exact: true })).toBeHidden();
  await expect.poll(async () => (await dieOnServer(renamed))?.faces.map((f) => f.value)).toEqual(['1', '2', 'Skull', 'Crown']);
  expect(await dieOnServer(name)).toBeUndefined();
  await expect(theirs.getByText(renamed, { exact: true })).toBeVisible();
  await expect(theirs.getByText(name, { exact: true })).toHaveCount(0);

  // The GM's ✕: gone, for the player too.
  await tableDice.getByRole('button', { name: `Delete ${renamed}` }).click();
  await expect.poll(async () => dieOnServer(renamed)).toBeUndefined();
  await expect(theirs.getByText(renamed, { exact: true })).toHaveCount(0);
  await context.close();
});
