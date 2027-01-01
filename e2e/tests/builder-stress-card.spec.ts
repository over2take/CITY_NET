import { test, expect } from '@playwright/test';
import { signInAsGm, gmToken, runningSystem, asGm, openBuilder, builderPage } from './helpers';

// RULE LIBRARY's STRESS, SANITY AND THE LIKE card (approved mockup docs/mockups/stress.html, 2026-12-23). The GM switches it on (STRESS), picks
// SANITY, THE MOST from the system's own WILLPOWER, changes what a point says, gives it all back at a long rest and ticks NPCS HAVE IT
// TOO; adds another; saved as the server checks it, the conditions the presets made with it. The sheet's preview has both boxes.

test('RULE LIBRARY: SANITY from its preset, changed, and STRESS beside it; the sheet\'s preview shows both (2026-12-23)', async ({ page, request }, info) => {
  test.setTimeout(180_000);
  const again = info.retry ? ` ${info.retry + 1}` : '';
  const name = `Dreadcard${again}`;
  const gm = await gmToken(request);
  const id = await runningSystem(request, gm, {
    format: 1, name, core: { health: { model: 'pool' } }, samples: { willpower: 8 },
    stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'willpower', label: 'Willpower' }] }],
  });

  await page.setViewportSize({ width: 1280, height: 800 });
  await signInAsGm(page);
  await openBuilder(page);
  const systemCard = page.getByTestId(/^system-/).filter({ hasText: name.toUpperCase() });
  await expect(systemCard).toBeVisible();
  if (!(await systemCard.getByText('OPEN NOW', { exact: true }).first().isVisible())) {
    if (!(await systemCard.getByRole('button', { name: 'OPEN', exact: true }).isVisible())) await systemCard.getByRole('button').first().click();
    await systemCard.getByRole('button', { name: 'OPEN', exact: true }).click();
  }
  await builderPage(page, 'RULE LIBRARY');
  const card = page.getByRole('region', { name: 'Stress, sanity and the like' });
  await card.getByRole('switch', { name: 'Stress, sanity and the like' }).click();
  await card.getByRole('group', { name: 'STRESS presets' }).getByRole('button', { name: 'SANITY' }).click();
  await expect(card.getByRole('textbox', { name: 'The most SANITY' })).toHaveValue('@willpower * 5');
  await expect(card.getByRole('status').filter({ hasText: /: 40$/ }).first()).toBeVisible({ timeout: 15_000 });
  await card.getByRole('textbox', { name: 'Point 1 says' }).fill('Run.');
  await card.getByRole('button', { name: '+ REST' }).click();
  await card.getByRole('combobox', { name: 'Rest 1' }).selectOption('long_rest');
  await card.getByRole('button', { name: 'NPCS HAVE IT TOO' }).click();
  await card.getByRole('button', { name: '+ ADD ANOTHER' }).click();
  await expect(card.getByRole('region', { name: 'STRESS', exact: true })).toBeVisible();

  await expect(page.getByTestId('save-status')).toHaveText(/· SAVED /, { timeout: 15_000 });
  const saved = await asGm(request, gm, 'get', `/api/systems/${id}`);
  expect(saved.problems).toEqual([]);
  expect(saved.draft.gauges.list[0]).toEqual({
    id: 'sanity', name: 'SANITY', way: 'down', most: '@willpower * 5',
    points: [{ when: 'changes', at: 5, put: 'reeling', say: 'Run.' }, { at: 0, put: 'broken', say: 'Your mind is gone.', off: true }],
    rests: [{ rest: 'long_rest' }], npcs: true,
  });
  expect(saved.draft.gauges.list[1].id).toBe('stress');
  // SHAKEN taken back with STRESS's preset, then made again for the STRESS beside it.
  expect(Object.keys(saved.draft.conditions).sort()).toEqual(['broken', 'reeling', 'shaken']);

  await builderPage(page, 'CHARACTER SHEET');
  const preview = page.getByTestId('sheet-preview');
  await expect(preview.getByRole('group', { name: 'SANITY', exact: true })).toContainText('40 / 40', { timeout: 15_000 });
  await expect(preview.getByRole('group', { name: 'STRESS', exact: true })).toContainText('0 / 9');
});
