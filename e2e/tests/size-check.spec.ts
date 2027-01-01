import { test, expect } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import { signInAsPlayer, gmToken, runningSystem, approvedPlayer, asGm, sheetTab } from './helpers';

// The FONT and TEXT SIZE check (2026-12-18; the user: "pick a window that has all the relevant things ... and validate the changes", not
// every page): SHEET.EXE on ACTIONS holds every kind of thing a window has (a heading, a health strip, THIS TURN's buttons, the SHOW row,
// a table of weapons with TYPE, tags, a "?" and its tip, the tabs). At every size, and in each font at the largest, it stays on the
// screen, nothing in it scrolls sideways or reaches past its edges, no two buttons lie on each other, and the "?" tip opens beside its
// "?", grown with it.

/** What is wrong with the window as drawn: words for each thing out of place; none when all is well. */
const problemsIn = (win: Locator) => win.evaluate((w) => {
  const out: string[] = [];
  const wr = w.getBoundingClientRect();
  if (wr.left < -1 || wr.top < -1 || wr.right > window.innerWidth + 1 || wr.bottom > window.innerHeight + 1) out.push(`window off the screen ${JSON.stringify(wr)}`);
  const content = w.querySelector('.win95-content') as HTMLElement;
  if (content.scrollWidth > content.clientWidth + 1) out.push(`scrolls sideways ${content.scrollWidth} > ${content.clientWidth}`);
  const name = (el: Element) => (el.getAttribute('aria-label') || el.textContent || el.tagName).trim().slice(0, 40);
  for (const el of w.querySelectorAll('button, select, input, textarea, [role=note], [role=group], th, td')) {
    const r = el.getBoundingClientRect();
    if (r.width && (r.right > wr.right + 1 || r.left < wr.left - 1)) out.push(`past the edge: ${name(el)}`);
  }
  // Words wider than the button they are on: cut off or spilling out of it.
  for (const b of w.querySelectorAll('button')) if (b.clientWidth && b.scrollWidth > b.clientWidth + 1) out.push(`words past their button: ${name(b)} ${b.scrollWidth} > ${b.clientWidth}`);
  // As much of each as can be seen: one scrolled out of its list is under the tabs, but nobody sees it there or can press it.
  const seen = (b: Element) => {
    const { left, top, right, bottom } = b.getBoundingClientRect();
    const r = { left, top, right, bottom };
    for (let up = b.parentElement; up && up !== w; up = up.parentElement) {
      if (getComputedStyle(up).overflowY === 'visible') continue;
      const u = up.getBoundingClientRect();
      r.left = Math.max(r.left, u.left); r.top = Math.max(r.top, u.top); r.right = Math.min(r.right, u.right); r.bottom = Math.min(r.bottom, u.bottom);
    }
    return r;
  };
  const buttons = [...w.querySelectorAll('button')].map((b) => ({ b, r: seen(b) })).filter((x) => x.r.right > x.r.left && x.r.bottom > x.r.top);
  for (let i = 0; i < buttons.length; i++) for (let j = i + 1; j < buttons.length; j++) {
    const a = buttons[i], b = buttons[j];
    if (a.b.contains(b.b) || b.b.contains(a.b)) continue;
    const x = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
    const y = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
    if (x > 1 && y > 1) out.push(`buttons on each other: ${name(a.b)} / ${name(b.b)}`);
  }
  return out;
});

const pick = async (page: Page, what: 'Font' | 'Text size', value: string) => {
  const select = page.getByRole('combobox', { name: what });
  if (!(await select.isVisible())) await page.getByRole('button', { name: 'SYSTEM_INFO' }).click();
  await select.selectOption(value);
};

test('SHEET.EXE on ACTIONS at every TEXT SIZE, and in each FONT at 150%: on the screen, nothing spilling or overlapping, its "?" beside it (2026-12-18)', async ({ page, request }, info) => {
  test.setTimeout(240_000);
  const again = info.retry ? `_${info.retry + 1}` : '';
  const gm = await gmToken(request);
  await runningSystem(request, gm, {
    format: 1, name: `Sizewell${again}`, core: { health: { model: 'pool' } },
    stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'might', label: 'Might' }] }],
    action_kinds: { list: [{ id: 'action', label: 'ACTION' }, { id: 'bonus', label: 'BONUS ACTION' }] },
    items: {
      types: [{ id: 'weapons', label: 'WEAPONS', one: 'Weapon', on_sheet: 'equipped', takes: 'action', columns: [
        { id: 'hit', label: 'HIT', kind: 'dice' }, { id: 'damage', label: 'DAMAGE', kind: 'damage' }, { id: 'range', label: 'RANGE', kind: 'text' }] }],
      list: [
        { id: 'cutlass', label: 'Cutlass', type: 'weapons', values: { hit: '1d20 + 5', damage: '1d8 + 3 SLASHING DMG', range: '5 ft.' } },
        { id: 'tongue', label: 'Flame Tongue', type: 'weapons', values: { hit: '1d20 + 6', damage: '1d8 SLASHING + 2d6 FIRE DMG', range: '5 ft.' } },
      ],
    },
  });
  const player = { username: `e2e_sizecheck_longname${again}`, password: 'e2e-player-password' };
  // A long name, with nowhere to break it: the title bar's buttons stay on the window all the same.
  await approvedPlayer(request, gm, player);
  await asGm(request, gm, 'post', '/api/locations', { name: player.username, description: '', shape: 'rhombus', owner: player.username, x: 0, y: 0, z: 0, width: 1, height: 1, depth: 1, hp_current: 10, hp_max: 10, hp_temp: 0 });

  await page.setViewportSize({ width: 1280, height: 900 });
  await signInAsPlayer(page, player);
  await page.getByRole('button', { name: 'CHARACTER_CONTROLS', exact: true }).click();
  await page.getByRole('button', { name: 'CHARACTER_SHEET', exact: true }).click();
  await expect.poll(async () => (await request.get(`/api/sheets/user/${player.username}`, { headers: { Authorization: `Bearer ${gm}` } })).ok(), { timeout: 15_000 }).toBe(true);
  // In a fight, both weapons in hand.
  const line = (name: string) => ({ name, qty: 1, enc: '', bundled: false, carry: 'readied', location: '', type: 'weapons' });
  await asGm(request, gm, 'put', `/api/sheets/user/${player.username}`, { fields: { name: 'Wren', _turn: { fight: true, spent: {} }, inventory: JSON.stringify([line('Cutlass'), line('Flame Tongue')]) } });
  await sheetTab(page, 'ACTIONS');
  const sheet = page.locator('.win95-window').filter({ hasText: 'SHEET.EXE' });
  await expect(sheet.getByRole('button', { name: 'Roll Flame Tongue DAMAGE' })).toBeVisible({ timeout: 15_000 });

  /** The window checked, and its "?" opened and its tip found beside it. */
  const checked = async (label: string, zoom: string) => {
    await expect.poll(() => problemsIn(sheet), { message: label, timeout: 10_000 }).toEqual([]);
    const q = sheet.getByRole('note', { name: /^1d8 \+ 3 SLASHING DMG/ });
    await q.scrollIntoViewIfNeeded();
    await q.hover();
    const tip = page.getByRole('tooltip');
    await expect(tip, label).toBeVisible();
    const qr = (await q.boundingBox())!, tr = (await tip.boundingBox())!;
    expect(Math.abs(tr.y - qr.y), `${label}: the tip beside its "?"`).toBeLessThan(40);
    expect(tr.x + tr.width <= 1281 && tr.x >= -1, `${label}: the tip on the screen`).toBe(true);
    expect(await tip.evaluate((el) => getComputedStyle(el).zoom), `${label}: the tip grown`).toBe(zoom);
    await page.mouse.move(5, 895);
  };

  for (const size of ['0.9', '1', '1.1', '1.25', '1.5']) {
    await pick(page, 'Text size', size);
    await checked(`${size} THE THEME'S`, size);
  }
  for (const font of ['plain', 'readable', 'dyslexic', 'theme']) {
    await pick(page, 'Font', font);
    await checked(`1.5 ${font}`, '1.5');
  }
});
