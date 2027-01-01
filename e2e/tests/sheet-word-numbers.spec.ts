import { test, expect } from '@playwright/test';
import { signInAsPlayer, gmToken, runningSystem, approvedPlayer, asGm, sheetTab } from './helpers';

// Numbers in words (2026-12-22; approved mockup docs/mockups/actions-tab.html, section 5): a {formula} in a description read on the
// character. A Mage's cantrip says one beam at level 4 and two once they are level 5, the sheet open all along; a class feature's words
// and a move's read the same way.
test('a cantrip\'s words say 1 beam at level 4 and 2 at level 5; a feature\'s and a move\'s read too (2026-12-22)', async ({ page, request }, info) => {
  test.setTimeout(120_000);
  const again = info.retry ? `_${info.retry + 1}` : '';
  const gm = await gmToken(request);
  await runningSystem(request, gm, {
    format: 1, name: `Beamwell${again}`, core: { health: { model: 'pool' } },
    stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'wits', label: 'Wits' }] }],
    action_kinds: { list: [{ id: 'action', label: 'ACTION' }] },
    moves: { list: [{ id: 'dash', label: 'DASH', text: 'Move {6 + @wits} squares.' }] },
    choices: [{ id: 'classes', one: 'Class', many: 'Classes', levelled: true, options: [{ id: 'mage', label: 'Mage', features: [
      { id: 'casting', label: 'Casting', pool: { name: 'Slots', shape: 'level', levels: { 1: '2' }, refill: { how: 'all' } } },
      { id: 'ward', label: 'Ward', text: 'Holds {@mage_level * 5} hurt.', takes: 'action' }] }] }],
    items: {
      types: [{ id: 'spells', label: 'SPELLS', one: 'Spell', cast: 'pools', columns: [{ id: 'level', label: 'LEVEL', kind: 'number' }, { id: 'damage', label: 'DAMAGE', kind: 'damage' }] }],
      list: [{ id: 'ray', label: 'Force Ray', type: 'spells', values: { level: 0, damage: '1d10' }, description: 'You fire {if(@level >= 5, 2, 1)} beams.' }],
    },
  });
  const player = { username: `e2e_beams${again}`, password: 'e2e-player-password' };
  await approvedPlayer(request, gm, player);
  await page.setViewportSize({ width: 1280, height: 900 });
  await signInAsPlayer(page, player);
  await page.getByRole('button', { name: 'CHARACTER_CONTROLS', exact: true }).click();
  await page.getByRole('button', { name: 'CHARACTER_SHEET', exact: true }).click();
  await expect.poll(async () => (await request.get(`/api/sheets/user/${player.username}`, { headers: { Authorization: `Bearer ${gm}` } })).ok(), { timeout: 15_000 }).toBe(true);
  const at = (level: number) => asGm(request, gm, 'put', `/api/sheets/user/${player.username}`, { fields: { name: 'Wren', wits: 2, _choices: { classes: [{ option: 'mage', level }] },
    inventory: JSON.stringify([{ name: 'Force Ray', qty: 1, enc: '', bundled: false, carry: 'stowed', location: '', type: 'spells' }]) } });
  await at(4);
  await sheetTab(page, 'ACTIONS');
  const words = page.getByRole('button', { name: 'What Force Ray does' });
  await expect(words).toHaveText('You fire 1 beams.', { timeout: 15_000 });
  await expect(page.getByRole('group', { name: 'Ward' })).toContainText('Holds 20 hurt.');
  await expect(page.getByRole('group', { name: 'DASH' })).toContainText('Move 8 squares.');

  // A level up, the sheet open: read again.
  await at(5);
  await expect(words).toHaveText('You fire 2 beams.', { timeout: 15_000 });
  await expect(page.getByRole('group', { name: 'Ward' })).toContainText('Holds 25 hurt.');
});
