import { test, expect } from '@playwright/test';
import { signInAsPlayer, gmToken, runningSystem, approvedPlayer, sheetTab } from './helpers';

// Picks only when earned (8p; the user, 2026-12-02: "only when earned, some levels may not offer a feat"). In a system with its
// own way up (MILESTONE) and no NEW CHARACTER, a player picks their first class on the sheet; after it, the Classes list offers no
// more, saying a new one comes with LEVEL UP. The Soldier's BONUS FEAT still opens a Feat to pick under it: that one is earned.

test('a player\'s picks only when earned: the first class, then LEVEL UP; a feature\'s feat still offered (8p)', async ({ browser, request }, info) => {
  const again = info.retry ? `_${info.retry + 1}` : '';
  const player = { username: `e2e_earner${again}`, password: 'e2e-player-password' };
  const gm = await gmToken(request);
  await runningSystem(request, gm, {
    format: 1, name: `Earnfall${again}`, core: { health: { model: 'pool' }, advancement: ['milestone'] },
    stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'might', label: 'Might' }] }],
    choices: [
      { id: 'classes', one: 'Class', many: 'Classes', levelled: true, again: true, options: [
        { id: 'soldier', label: 'Soldier', features: [{ id: 'bonus_feat', label: 'Bonus Feat', at: 1, choice: 'feats' }] }, { id: 'warden', label: 'Warden' }] },
      { id: 'feats', one: 'Feat', many: 'Feats', picks: 'any', picked: 'features', options: [{ id: 'fireproof', label: 'Fireproof' }, { id: 'tough', label: 'Tough' }] },
    ],
  });
  await approvedPlayer(request, gm, player);

  const context = await browser.newContext({ baseURL: info.project.use.baseURL });
  const sheet = await context.newPage();
  await signInAsPlayer(sheet, player);
  await sheet.getByRole('button', { name: 'CHARACTER_CONTROLS', exact: true }).click();
  await sheet.getByRole('button', { name: 'CHARACTER_SHEET', exact: true }).click();
  await sheetTab(sheet, 'CHARACTER');

  // The first class sets the character up.
  const classes = sheet.getByRole('region', { name: 'Classes' });
  await classes.getByRole('group', { name: 'Pick a Class' }).getByRole('button', { name: 'SOLDIER' }).click();
  const soldier = classes.getByRole('group', { name: 'Soldier' });
  await expect(soldier).toBeVisible({ timeout: 15_000 });

  // Then no more: a new class comes with LEVEL UP.
  await expect(classes.getByRole('group', { name: 'Pick a Class' })).toHaveCount(0);
  await expect(classes.getByTestId('earned-words')).toHaveText('A NEW CLASS COMES WITH LEVEL UP');

  // BONUS FEAT, earned at level 1: a Feat to pick under it.
  await soldier.getByRole('button', { name: 'FIREPROOF' }).click();
  await expect(soldier.getByText('FIREPROOF', { exact: true })).toBeVisible({ timeout: 15_000 });
  await context.close();
});
