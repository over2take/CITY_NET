import { test, expect } from '@playwright/test';
import { signInAsGm, openBuilder, builderPage, gmToken, asGm } from './helpers';

// IMPROVEMENTS on LEVELS and each class's row on CHOICES (8L2a; approved mockup docs/mockups/feature-at-levels.html,
// 2026-12-02). By clicks: ABILITY SCORE IMPROVEMENT made, 2 points from ABILITIES or a FEAT instead, ON EACH CLASS; the Fighter
// gives it at 4, 6, 8, 12, 14, 16 and 19, the Rogue every 4 levels from 4. TALENT, a pick from Feats, ONE FOR ALL every 2 levels
// from 2. The Rogue's then changed by a file on CHOICES' IMPORT (8L2b). Saved as made, the server with nothing to fix. At the table
// it is 8L3's.

test('LEVELS: ABILITY SCORE IMPROVEMENT on each class, TALENT for all; the Fighter\'s and Rogue\'s levels on CHOICES, the Rogue\'s by a file (8L2a, 8L2b)', async ({ page, request }, info) => {
  const name = `Betterment ${info.retry + 1}`;
  const token = await gmToken(request);
  const { id } = await asGm(request, token, 'post', '/api/systems', { definition: { format: 1, name, core: { advancement: ['milestone'] }, levels: { top: 20 },
    stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'might', label: 'Might' }, { id: 'wits', label: 'Wits' }] }],
    choices: [
      { id: 'classes', one: 'Class', many: 'Classes', levelled: true, options: [{ id: 'fighter', label: 'Fighter' }, { id: 'rogue', label: 'Rogue' }] },
      { id: 'feats', one: 'Feat', many: 'Feats', picks: 'any', picked: 'features', options: [{ id: 'tough', label: 'Tough' }] },
    ] } });
  await signInAsGm(page);
  await openBuilder(page);
  const card = page.getByTestId(/^system-/).filter({ hasText: name.toUpperCase() });
  if (!(await card.getByRole('button', { name: 'OPEN', exact: true }).isVisible())) await card.getByRole('button').first().click();
  await card.getByRole('button', { name: 'OPEN', exact: true }).click();
  await builderPage(page, 'LEVELS');

  // ABILITY SCORE IMPROVEMENT: 2 points from ABILITIES, at most 2 on one, up to 20, or a FEAT instead.
  const section = page.getByRole('region', { name: 'Improvements' });
  await section.getByRole('button', { name: '+ IMPROVEMENT' }).click();
  await section.getByRole('group', { name: 'Improvement IMPROVEMENT' }).getByLabel('NAME').fill('Ability Score Improvement');
  const asi = section.getByRole('group', { name: 'Improvement Ability Score Improvement' });
  await asi.getByRole('combobox', { name: 'FROM' }).selectOption('abilities');
  await asi.getByRole('spinbutton', { name: 'STOPS AT' }).fill('20');
  await asi.getByRole('button', { name: 'POINTS OR A PICK' }).click();
  await expect(asi.getByRole('combobox', { name: 'OR INSTEAD' })).toHaveValue('feats');
  await expect(asi.getByLabel('Ability Score Improvement in words')).toHaveText(/^2 points across Abilities, up to 20, or a Feat instead\. No class places it yet/);

  // TALENT: a pick from Feats, ONE FOR ALL, every 2 levels from 2.
  await section.getByRole('button', { name: '+ IMPROVEMENT' }).click();
  await section.getByRole('group', { name: 'Improvement IMPROVEMENT' }).getByLabel('NAME').fill('Talent');
  const talent = section.getByRole('group', { name: 'Improvement Talent' });
  await talent.getByRole('button', { name: 'A PICK', exact: true }).click();
  await talent.getByRole('button', { name: 'ONE FOR ALL' }).click();
  await talent.getByRole('textbox', { name: 'Talent: every so many levels' }).fill('2');
  await talent.getByRole('textbox', { name: 'Talent: from level' }).fill('2');
  await expect(talent.getByRole('status')).toHaveText('Every 2 levels from level 2: 10 times by level 20 (2, 4, 6, 8, 10, 12, 14, 16, 18 and 20).');

  // On CHOICES: the Fighter's levels LISTED, the Rogue's EVERY 4 from 4.
  await builderPage(page, 'CHOICES');
  const fighter = page.getByRole('region', { name: 'Fighter option' });
  await fighter.getByRole('group', { name: 'Ability Score Improvement: its levels' }).getByRole('button', { name: 'LISTED' }).click();
  const levels = fighter.getByRole('textbox', { name: 'Ability Score Improvement: levels' });
  await levels.fill('4, 6, 8, 12, 14, 16, 19');
  await levels.press('Enter');
  await expect(fighter.getByRole('status')).toHaveText('At Fighter levels 4, 6, 8, 12, 14, 16 and 19: 7 times by level 20.');
  await page.getByRole('group', { name: 'Options' }).getByRole('button', { name: 'ROGUE', exact: true }).click();
  const rogue = page.getByRole('region', { name: 'Rogue option' });
  await rogue.getByRole('group', { name: 'Ability Score Improvement: its levels' }).getByRole('button', { name: 'EVERY' }).click();
  await expect(rogue.getByRole('status')).toHaveText('Every 4 levels from Rogue level 4: 5 times by level 20 (4, 8, 12, 16 and 20).');

  // IMPORT (8L2b): the Rogue's levels changed by a file's improvements column, said in the preview, applied.
  await page.getByRole('region', { name: 'Classes list' }).getByRole('button', { name: 'IMPORT' }).click();
  const panel = page.getByRole('region', { name: 'Import Classes' });
  await panel.getByRole('textbox', { name: 'Text to import' }).fill('[options]\nname, improvements\nRogue, Ability Score Improvement: 4 8 10 12 16 19\n');
  await panel.getByRole('button', { name: 'PREVIEW' }).click();
  await expect(panel.getByRole('group', { name: 'CHANGED', exact: true })).toContainText('ROGUE · IMPROVEMENTS Ability Score Improvement: every 4 from 4 → Ability Score Improvement: 4 8 10 12 16 19');
  await panel.getByRole('button', { name: 'APPLY 1 CHANGE' }).click();
  await expect(rogue.getByRole('status')).toHaveText('At Rogue levels 4, 8, 10, 12, 16 and 19: 6 times by level 20.');

  // LEVELS says where each class gives it.
  await builderPage(page, 'LEVELS');
  await section.getByRole('button', { name: 'Edit Ability Score Improvement' }).click();
  await expect(asi.getByLabel('Ability Score Improvement in words')).toHaveText('2 points across Abilities, up to 20, or a Feat instead. FIGHTER 4 6 8 12 14 16 19 · ROGUE 4 8 10 12 16 19');

  await expect(page.getByTestId('save-status')).toHaveText(/· SAVED /, { timeout: 15_000 });
  const saved = await asGm(request, token, 'get', `/api/systems/${id}`);
  expect(saved.problems).toEqual([]);
  expect(saved.draft.levels.improvements).toEqual([
    { id: 'improvement', label: 'Ability Score Improvement', increase: { points: 2, stats: 'abilities', cap: 20, instead: 'feats' } },
    { id: 'improvement_2', label: 'Talent', choice: 'feats', on: 'all', at: { every: 2, from: 2 } },
  ]);
  expect(saved.draft.choices[0].options.map((o: { improvements?: object }) => o.improvements)).toEqual([
    { improvement: [4, 6, 8, 12, 14, 16, 19] }, { improvement: [4, 8, 10, 12, 16, 19] },
  ]);
});
