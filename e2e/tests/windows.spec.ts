import { test, expect, type Page } from '@playwright/test';
import { signInAsPlayer, gmToken, approvedPlayer } from './helpers';

// What every window does (2026-12-27): it stops at the sidebar, moves over while a panel is open and back again after; it minimizes to its
// title bar, blinks there for something new, and its own button puts it back as it was. And CHARACTER_SHEET on the rail, one click.

const windowOf = (page: Page, title: string) => page.locator('.win95-window').filter({ hasText: title });
const boxOf = async (page: Page, title: string) => (await windowOf(page, title).boundingBox())!;
const rail = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

test('a window keeps beside the sidebar, minimizes, blinks for a message and comes back as it was', async ({ browser, request }, info) => {
  test.setTimeout(120_000);
  const again = info.retry ? `_${info.retry + 1}` : '';
  const gm = await gmToken(request);
  const [reader, writer] = [`e2e_win_read${again}`, `e2e_win_write${again}`].map((username) => ({ username, password: 'e2e-player-password' }));
  const pages: Page[] = [];
  for (const player of [reader, writer]) {
    await approvedPlayer(request, gm, player);
    const page = await (await browser.newContext({ baseURL: info.project.use.baseURL, viewport: { width: 1280, height: 800 } })).newPage();
    await signInAsPlayer(page, player);
    pages.push(page);
  }
  const [mine, theirs] = pages;

  // Dragged at the sidebar, it stops there.
  await rail(mine, 'GLOBAL_CHAT').click();
  const title = windowOf(mine, 'COMMS.EXE').locator('.win95-title-text');
  await title.hover();
  await mine.mouse.down();
  await mine.mouse.move(0, 300, { steps: 4 });
  await mine.mouse.up();
  const edge = async (part: string) => { const b = (await mine.locator(part).boundingBox())!; return Math.round(b.x + b.width); };
  const railEnds = await edge('.icon-rail');
  expect(railEnds).toBeGreaterThan(30);
  const put = await boxOf(mine, 'COMMS.EXE');
  expect(Math.round(put.x)).toBe(railEnds);
  // A panel opening moves it over; shut, it is back.
  await rail(mine, 'NAV_CONTROLS').click();
  await expect.poll(async () => Math.round((await boxOf(mine, 'COMMS.EXE')).x)).toBeGreaterThan(railEnds + 300);
  await expect.poll(async () => Math.round((await boxOf(mine, 'COMMS.EXE')).x) - await edge('.sidebar')).toBeLessThanOrEqual(1);
  await rail(mine, 'NAV_CONTROLS').click();
  await expect.poll(async () => Math.round((await boxOf(mine, 'COMMS.EXE')).x)).toBe(railEnds);

  // Minimized with a message half typed: its title bar and no more.
  const typing = windowOf(mine, 'COMMS.EXE').getByRole('textbox').last();
  await typing.fill('half a mess');
  await windowOf(mine, 'COMMS.EXE').getByRole('button', { name: 'MINIMIZE' }).click();
  const small = await boxOf(mine, 'COMMS.EXE');
  expect(small.height).toBeLessThan(45);
  expect(small.width).toBeLessThan(put.width / 2);
  const bar = windowOf(mine, 'COMMS.EXE').locator('.win95-title-bar');
  await expect(bar).not.toHaveClass(/unread-flash/);

  // Someone writes: its title and its button blink until it is put back, from the rail.
  await rail(theirs, 'GLOBAL_CHAT').click();
  await windowOf(theirs, 'COMMS.EXE').getByRole('textbox').last().fill('are you there');
  await theirs.keyboard.press('Enter');
  await expect(bar).toHaveClass(/unread-flash/, { timeout: 15_000 });
  await expect(rail(mine, 'GLOBAL_CHAT')).toHaveClass(/unread-flash/);
  await rail(mine, 'GLOBAL_CHAT').click();
  await expect(windowOf(mine, 'COMMS.EXE').getByText('are you there')).toBeVisible();
  await expect(typing).toHaveValue('half a mess');
  await expect(bar).not.toHaveClass(/unread-flash/);
  await expect(rail(mine, 'GLOBAL_CHAT')).not.toHaveClass(/unread-flash/);
  const back = await boxOf(mine, 'COMMS.EXE');
  expect([Math.round(back.width), Math.round(back.height)]).toEqual([Math.round(put.width), Math.round(put.height)]);
  await rail(mine, 'GLOBAL_CHAT').click();
  await expect(windowOf(mine, 'COMMS.EXE')).toBeHidden();

  // Their sheet, in one click, and shut with another.
  await rail(mine, 'SHEET.EXE').click();
  await expect(windowOf(mine, `SHEET.EXE · ${reader.username.toUpperCase()}`)).toBeVisible({ timeout: 15_000 });
  await expect(rail(mine, 'SHEET.EXE')).toHaveClass(/active/);
  await rail(mine, 'SHEET.EXE').click();
  await expect(windowOf(mine, 'SHEET.EXE')).toHaveCount(0);

  // In a low window every button is still reached: the first sat behind TERMINATE_SESSION (2026-12-27).
  for (const height of [600, 450]) {
    await mine.setViewportSize({ width: 1000, height });
    for (const name of ['QUICK_ACCESS', 'RADIO_FEED', 'NAV_CONTROLS']) await rail(mine, name).click({ trial: true, timeout: 5_000 });
  }
  for (const page of pages) await page.context().close();
});
