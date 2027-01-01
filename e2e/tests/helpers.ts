import { expect, type Page, type APIRequestContext } from '@playwright/test';
import { GM } from '../playwright.config';

// What every journey does first: sign in, find the builder. Found the way a person would, by
// what the buttons and boxes say.

/**
 * The boot sequence a tab plays on its first visit, skipped (App.tsx shows BootScreen until sessionStorage says
 * `citynet_booted`). A person sees it once a tab; every journey's fresh tabs sat through it, about 5 s each on a desktop
 * and several times that on CI, one to three times a test. The app is unchanged: the journeys only start as a tab that
 * has already booted.
 */
export const skipBoot = (page: Page) => page.addInitScript(() => {
  try { sessionStorage.setItem('citynet_booted', '1'); } catch { /* storage refused: the boot plays, as before */ }
});

/** A few frames of the map drawn. It moves, and hears of what is pressed, only as it is drawn, and CI may draw none in a third of a second. */
export const someFrames = (page: Page) => page.evaluate(async () => { for (let i = 0; i < 4; i++) await new Promise((next) => requestAnimationFrame(next)); });

/** Someone signs in on the real sign-in screen (Secure Mode), the GM and players alike. */
const signIn = async (page: Page, who: { username: string; password: string }) => {
  await skipBoot(page);
  await page.goto('/');
  // Until the server says it asks for passwords, the page has a box for a name alone. A name typed in that one is gone.
  await expect(page.getByPlaceholder('PASSWORD')).toBeVisible({ timeout: 30_000 });
  await page.getByPlaceholder('OPERATOR_ID').fill(who.username);
  await page.getByPlaceholder('PASSWORD').fill(who.password);
  await page.getByRole('button', { name: 'LOGIN', exact: true }).click();
};

/** The GM signs in, and has the admin panel. */
export const signInAsGm = async (page: Page) => {
  await signIn(page, GM);
  await expect(page.getByRole('button', { name: 'GAME', exact: true })).toBeVisible({ timeout: 30_000 });
};

/** A player signs in, and has the map's rail. */
export const signInAsPlayer = async (page: Page, player: { username: string; password: string }) => {
  await signIn(page, player);
  await expect(page.getByRole('button', { name: 'CHARACTER_CONTROLS', exact: true })).toBeVisible({ timeout: 30_000 });
};

/** The GM's sign-in token, for setting things up through the API rather than the screen. */
export const gmToken = async (request: APIRequestContext) => {
  const res = await request.post('/api/login', { data: GM });
  expect(res.ok()).toBe(true);
  return (await res.json()).token as string;
};

/** A request made as the GM, its answer checked and read. */
export const asGm = async (request: APIRequestContext, token: string, method: 'get' | 'post' | 'put', url: string, data?: object) => {
  const res = await request[method](url, { data, headers: { Authorization: `Bearer ${token}` } });
  expect(res.ok(), `${method.toUpperCase()} ${url}: ${await res.text()}`).toBe(true);
  return res.json();
};

/** A system made from a whole definition, published, and switched to as the running game. Its id. */
export const runningSystem = async (request: APIRequestContext, token: string, definition: object) => {
  const { id } = await asGm(request, token, 'post', '/api/systems', { definition });
  await asGm(request, token, 'post', `/api/systems/${id}/publish`);
  await asGm(request, token, 'put', '/api/sheets/system', { system: id });
  return id as string;
};

/** A player account, registered as a player would and approved as the GM would. */
export const approvedPlayer = async (request: APIRequestContext, token: string, player: { username: string; password: string }) => {
  const res = await request.post('/api/player/register', {
    data: { ...player, security_question: 'The test that made this?', security_answer: 'e2e' },
  });
  expect(res.ok(), await res.text()).toBe(true);
  await asGm(request, token, 'post', `/api/player/admin/players/${player.username}/approve`);
};

/** The dice tray a roll opened over the sheet, put away with Escape once it is there: pressed before, Escape closes the sheet instead. */
export const closeTray = async (page: Page) => {
  const tray = page.getByText('DICE_TRAY.EXE', { exact: true });
  await expect(tray).toBeVisible({ timeout: 15_000 });
  await page.keyboard.press('Escape');
  await expect(tray).toBeHidden();
};

/**
 * A tab of an open character sheet. A built system's starter has STATS (the numbers, and RESTS),
 * CHARACTER (the name and the picks: CLASSES, FEATS), ACTIONS where it has anything to act with, GEAR and NOTES; only the open tab is drawn.
 */
export const sheetTab = (page: Page, tab: 'STATS' | 'CHARACTER' | 'ACTIONS' | 'GEAR' | 'NOTES') =>
  page.getByRole('button', { name: tab, exact: true }).click();

/** Everything off the city map: what an earlier test left there could be over the token this one clicks. */
export const clearMap = async (request: APIRequestContext, token: string) => {
  for (const l of await asGm(request, token, 'get', '/api/locations') as { id: number }[]) await request.delete(`/api/locations/${l.id}`, { headers: { Authorization: `Bearer ${token}` } });
};

/**
 * An NPC's ID.EXE, by a click on its token on the map as at the table: QUICK_ACCESS lists none (2026-12-27). The token has to be the only one on its
 * spot (`clearMap`), and to be in sight: at z 125 it is
 * under an open sheet, as a screen 900 high shows it. Clicked until it answers: a slow machine can still be putting the map up.
 * `called`: its sheet's name, which its window has, where that is another.
 */
export const openNpc = async (page: Page, name: string, called = name) => {
  const its = page.locator('.win95-window').filter({ hasText: `ID.EXE · ${called}` });
  let clicked = false;
  await expect(async () => {
    // Open since the last click, and maybe over the token.
    if (clicked && await its.count()) return;
    const at = await page.evaluate(async (npc) => {
      type Place = { x: number; y: number; z: number };
      type M = { elements: number[] };
      const { activeRhombuses, globalCamera: c } = window as unknown as { activeRhombuses?: Record<number, Place>; globalCamera: { position: Place; matrixWorldInverse: M; projectionMatrix: M } };
      const rows = await (await fetch('/api/locations')).json() as { id: number; name: string; height: number; shape: string }[];
      const row = rows.find((l) => l.name === npc && l.shape !== 'rhombus'), p = row && activeRhombuses?.[row.id];
      if (!row || !p) return 'NOT ON THE MAP YET';
      // Its middle as it is drawn, larger and lifted the further out the camera is (Rhombuses.tsx; utils/tokenGem.ts, liftOff).
      const across = 1.875 * Math.max(1, Math.hypot(c.position.x - p.x, c.position.y - p.y, c.position.z - p.z) / 120);
      const lift = Math.max(0, (row.shape === 'friendly_rhombus' ? 0.8 * across + 0.2 : 0.625 * across) + 0.05 - row.height / 4);
      const by = ({ elements: e }: M, v: number[]) => [0, 1, 2, 3].map((r) => v.reduce((sum, n, i) => sum + n * e[i * 4 + r], 0));
      const box = document.querySelector('canvas')!.getBoundingClientRect();
      const on = (up: number) => {
        const [a, b, , w] = by(c.projectionMatrix, by(c.matrixWorldInverse, [p.x, p.y + lift + up, p.z, 1]));
        return { x: box.left + ((a / w + 1) / 2) * box.width, y: box.top + ((1 - b / w) / 2) * box.height };
      };
      const spot = [0, 0.15, -0.15].map((up) => on(up * across)).find(({ x, y }) => document.elementFromPoint(x, y)?.tagName === 'CANVAS');
      return spot ?? 'UNDER A WINDOW';
    }, name);
    expect(typeof at, String(at)).toBe('object');
    const { x, y } = at as { x: number; y: number };
    await page.mouse.click(x, y);
    clicked = true;
    await expect(its.first()).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 40_000 });
};

/** HEALTH of a player's token on the city map, theirs or another's: picked in QUICK_ACCESS, as the 3D map needs no clicking then. Leaves its panel shut. */
export const openHealth = async (page: Page, name: string) => {
  const rail = page.getByRole('button', { name: 'QUICK_ACCESS', exact: true });
  await rail.click();
  const list = page.locator('.quick-access-panel');
  await list.getByText(/DEFINED_STRUCTURES/).click();
  await list.getByText(name, { exact: true }).click();
  await page.getByRole('tab', { name: /HEALTH/ }).click();
  await rail.click();
};

/** EQUIP a thing on GEAR, then ACTIONS, where its HIT, DAMAGE, FIRE and USE are (2026-12-17). */
export const equipAndAct = async (page: Page, name: string) => {
  await page.getByRole('button', { name: `EQUIP ${name}`, exact: true }).click();
  await sheetTab(page, 'ACTIONS');
};

/** A spell's line on ACTIONS, where spells are (2026-12-17): its buttons, PAY WITH and card. It has no box of its own, so look at what is in it. */
export const spellLine = (page: Page, name: string) => page.getByTestId(/^action-line-/).filter({ has: page.getByText(name, { exact: true }) });

/** The dashboard's GAME tab, open at one of its pages. The game picker is at the top of each. */
export const openGameSystem = async (page: Page, at: 'PLAY' | 'RULES' | 'MONEY' | 'TABLE' = 'PLAY') => {
  await page.getByRole('button', { name: 'GAME', exact: true }).click();
  await page.getByRole('tablist', { name: 'GAME', exact: true }).getByRole('tab', { name: at, exact: true }).click();
};

/** A choice of buttons on the GAME tab, by its setting's name, and which is picked. */
export const gameChoice = (page: Page, setting: string) => page.getByRole('group', { name: setting, exact: true });
export const gamePicked = (page: Page, setting: string) => gameChoice(page, setting).locator('button[aria-pressed="true"]');

/** From the GAME tab into the System Builder, past the first-time tour if it shows. */
export const openBuilder = async (page: Page) => {
  await openGameSystem(page, 'RULES');
  await page.getByRole('button', { name: 'SYSTEM BUILDER', exact: true }).click();
  await expect(page.getByRole('main', { name: 'System builder' })).toBeVisible();
  const tour = page.getByRole('dialog', { name: 'The builder tour' });
  if (await tour.waitFor({ state: 'visible', timeout: 3_000 }).then(() => true, () => false)) {
    await tour.getByRole('button', { name: 'SKIP THE TOUR' }).click();
    await expect(tour).toBeHidden();
  }
};

/** A button on the builder's rail, clicked. The rail widens over the page while the pointer is on
 *  it, so the pointer then moves off it to the page, as a person's would, and the rail narrows
 *  again; otherwise it covers whatever sits at the page's left edge. It narrows over 0.2 s, and
 *  data-expanded turns false as it starts, so the wait is for the narrowing to finish too: on
 *  CI's slower runner the clicks sweep measured FEATURES' (now PARTS') switches under the rail still closing. */
export const clickRail = async (page: Page, name: string) => {
  const rail = page.getByRole('navigation', { name: 'Builder' });
  await rail.getByRole('button', { name, exact: true }).click();
  const { width, height } = page.viewportSize()!;
  await page.mouse.move(width - 20, height / 2);
  await expect(rail).toHaveAttribute('data-expanded', 'false');
  await expect.poll(() => rail.evaluate((el) => el.getAnimations().length)).toBe(0);
};

/** A page of the builder, from the rail. */
export const builderPage = async (page: Page, name: string) => {
  await clickRail(page, name);
  await expect(page.getByRole('heading', { level: 1, name, exact: true })).toBeVisible();
};
