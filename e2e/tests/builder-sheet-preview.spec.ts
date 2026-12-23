import { test, expect } from '@playwright/test';
import { signInAsGm, openBuilder, builderPage, gmToken, asGm } from './helpers';

// The CHARACTER SHEET page's preview has what the game's own sheet has (2026-12-22, the user: "not reflecting the real character
// sheet ... where is the action tab?"): the ACTIONS tab with the game's moves and checks, and the health box, its DAMAGE worked out
// by the real server on a made-up character, the draft untouched.
test('the sheet preview has the ACTIONS tab and a working health box', async ({ page, request }, info) => {
  const name = `Previewer ${info.retry + 1}`;
  const token = await gmToken(request);
  const { id } = await asGm(request, token, 'post', '/api/systems', { definition: {
    format: 1, name, core: { health: { model: 'pool' } }, stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'might', label: 'Might' }] }], samples: { might: 14 },
    rolls: [{ id: 'check', label: 'Check', dice: [{ count: '1', sides: 20 }], add: '@this', by: ['might'] }],
    action_kinds: { list: [{ id: 'action', label: 'ACTION', color: '#ffcc00' }] },
    moves: { list: [{ id: 'dodge', label: 'DODGE', text: 'Anyone attacking you rolls twice.', takes: 'action' }] },
  } });
  const before = (await asGm(request, token, 'get', `/api/systems/${id}`)).draft;
  await signInAsGm(page);
  await openBuilder(page);
  const card = page.getByTestId(/^system-/).filter({ hasText: name.toUpperCase() });
  if (!(await card.getByRole('button', { name: 'OPEN', exact: true }).isVisible())) await card.getByRole('button').first().click();
  await card.getByRole('button', { name: 'OPEN', exact: true }).click();
  await builderPage(page, 'CHARACTER SHEET');
  const preview = page.getByTestId('sheet-preview');

  const box = preview.getByRole('group', { name: 'Vitals' });
  await expect(box.getByLabel('Current HP')).toHaveText('10', { timeout: 15_000 });
  await box.getByLabel('Amount of HP').fill('4');
  await box.getByRole('button', { name: 'DAMAGE' }).click();
  await expect(box.getByLabel('Current HP')).toHaveText('6', { timeout: 15_000 });

  await preview.getByRole('button', { name: 'ACTIONS', exact: true }).click();
  await expect(preview.getByRole('region', { name: 'MOVES band' })).toContainText('DODGE');
  await preview.getByRole('region', { name: 'CHECKS band' }).getByRole('button', { name: 'Roll Might' }).click();
  await expect(preview.getByRole('status', { name: 'Played on TRY IT' })).toBeVisible();
  // As the GM too; and never the draft's.
  await preview.getByRole('button', { name: 'THE GM', exact: true }).click();
  await expect(preview.getByRole('button', { name: 'ACTIONS', exact: true })).toBeVisible();
  expect((await asGm(request, token, 'get', `/api/systems/${id}`)).draft).toEqual(before);
});
