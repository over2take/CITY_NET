import { test, expect, type Page } from '@playwright/test';
import { signInAsPlayer, gmToken, asGm, runningSystem, approvedPlayer, sheetTab } from './helpers';

// Learning spells in the creator (9d4b1; approved mockup docs/mockups/learning-spells.html, all A; the user, 2026-12-09: the
// way in before what uses it): a player makes a Mage, and under the class's features learns a cantrip and two spells, a 2nd
// level spell faint and why, NEXT waiting until all are learned, one taken back and another learned in its place. Finished,
// the spells are lines of the book on GEAR, and CHOICES says what each feature taught.

const definition = (name: string) => ({
  format: 1, name,
  stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'wits', label: 'Wits' }] }],
  choices: [{ id: 'classes', one: 'Class', many: 'Classes', levelled: true, options: [
    { id: 'mage', label: 'Mage', features: [
      { id: 'cantrips', label: 'Cantrips', learns: { count: 1, most: 0 } },
      { id: 'grimoire', label: 'Grimoire', learns: { count: 2, least: 1, most: 'ceil(@mage_level / 2)' } },
    ] },
  ] }],
  items: {
    slots: [{ id: 'prepared', label: 'PREPARED', count: 2 }],
    types: [
      { id: 'spells', label: 'SPELLS', one: 'Spell', cast: 'pools', prepared: 'prepared', columns: [{ id: 'level', label: 'LEVEL', kind: 'number' }, { id: 'classes', label: 'CLASSES', kind: 'classes' }] },
      { id: 'gear', label: 'GEAR', one: 'Gear', columns: [] },
    ],
    list: [['spark', 'Spark', 0], ['glow', 'Glow', 0], ['bolt', 'Arc Bolt', 1], ['ward', 'Glass Ward', 1], ['veil', 'Veil', 1], ['blink', 'Blink Step', 2]]
      .map(([id, label, level]) => ({ id, label, type: 'spells', values: { level, classes: ['mage'] } })),
  },
  creation: { on: true, order: ['who', 'list:classes'] },
});

const picker = (page: Page, label: string) => page.getByRole('group', { name: `${label}: learn spells` });

test('learning spells in the creator: under each feature, NEXT waits, one taken back; cast from ACTIONS after (9d4b1)', async ({ browser, request }, info) => {
  test.setTimeout(120_000);
  const again = info.retry ? `_${info.retry + 1}` : '';
  const player = { username: `e2e_spellpupil${again}`, password: 'e2e-player-password' };
  const gm = await gmToken(request);
  await runningSystem(request, gm, definition(`Spellschool${again}`));
  await approvedPlayer(request, gm, player);
  const stored = async () => (await asGm(request, gm, 'get', `/api/sheets/user/${player.username}`)).data;

  const context = await browser.newContext({ baseURL: info.project.use.baseURL, viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  await signInAsPlayer(page, player);
  await page.getByRole('button', { name: 'CHARACTER_CONTROLS', exact: true }).click();
  await page.getByRole('button', { name: 'CHARACTER_SHEET', exact: true }).click();
  await page.getByRole('button', { name: 'BEGIN' }).click();
  await page.getByRole('textbox', { name: 'Name' }).fill('Wren');
  await page.getByRole('button', { name: 'NEXT' }).click();

  // The class: Mage, and under its features the pickers.
  await page.getByRole('region', { name: 'Classes' }).last().getByRole('button', { name: 'MAGE' }).click();
  // THE STATS comes after: NEXT here waits for the spells.
  const next = page.getByRole('button', { name: 'NEXT' });
  const cantrips = picker(page, 'Cantrips');
  const grimoire = picker(page, 'Grimoire');
  await expect(grimoire.getByRole('status')).toHaveText('LEARNED 0 OF 2', { timeout: 15_000 });
  await expect(next).toBeDisabled();
  // 2nd level, Grimoire teaching up to 1st at Mage 1: faint, and why.
  await expect(grimoire.getByTestId('learn-grimoire-blink')).toContainText('NOT YET: GRIMOIRE TEACHES UP TO 1ST');

  await cantrips.getByRole('button', { name: 'Learn Spark' }).click();
  await expect(cantrips.getByRole('status')).toHaveText('LEARNED 1 OF 1 · SPARK', { timeout: 15_000 });
  await grimoire.getByRole('button', { name: 'Learn Arc Bolt' }).click();
  await expect(grimoire.getByRole('status')).toHaveText('LEARNED 1 OF 2 · ARC BOLT', { timeout: 15_000 });
  await grimoire.getByRole('button', { name: 'Learn Veil' }).click();
  await expect(grimoire.getByRole('status')).toHaveText('LEARNED 2 OF 2 · ARC BOLT, VEIL', { timeout: 15_000 });
  await expect(grimoire.getByRole('button', { name: 'Learn Glass Ward' })).toBeDisabled();
  await expect(next).toBeEnabled();

  // Taken back while being made, and another learned in its place.
  await grimoire.getByRole('button', { name: 'Take back Veil' }).click();
  await expect(grimoire.getByRole('status')).toHaveText('LEARNED 1 OF 2 · ARC BOLT', { timeout: 15_000 });
  await expect(next).toBeDisabled();
  await grimoire.getByRole('button', { name: 'Learn Glass Ward' }).click();
  await expect(grimoire.getByRole('status')).toHaveText('LEARNED 2 OF 2 · ARC BOLT, GLASS WARD', { timeout: 15_000 });
  await expect.poll(async () => (await stored())._learned, { timeout: 15_000 }).toEqual({ cantrips: ['spark'], grimoire: ['bolt', 'ward'] });
  await next.click();
  await page.getByRole('spinbutton', { name: 'Wits' }).fill('12');
  await page.getByRole('button', { name: 'FINISH' }).click();

  // Cast from ACTIONS, none on GEAR, and CHOICES saying what each taught.
  await expect(page.getByText(/^SHEET\.EXE/)).toBeVisible({ timeout: 15_000 });
  await sheetTab(page, 'ACTIONS');
  for (const name of ['Spark', 'Arc Bolt', 'Glass Ward']) await expect(page.getByRole('button', { name: `CAST ${name}` })).toBeVisible();
  await expect(page.getByTestId(/^action-line-/)).toHaveCount(3);
  await sheetTab(page, 'GEAR');
  await expect(page.getByRole('searchbox', { name: 'Find in your gear' })).toBeVisible();
  await expect(page.getByText('Arc Bolt')).toHaveCount(0);
  await sheetTab(page, 'CHARACTER');
  await expect(picker(page, 'Grimoire').getByRole('status')).toHaveText('LEARNED 2 OF 2 · ARC BOLT, GLASS WARD');
  await expect(picker(page, 'Grimoire').getByRole('button')).toHaveCount(0);
  await context.close();
});
