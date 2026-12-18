import { test, expect } from '@playwright/test';
import { signInAsPlayer, gmToken, approvedPlayer } from './helpers';

// WASD and the arrow keys move the city's camera for a player too (the user, 2026-12-17: "users can't move the camera with wsad only the
// admin can"): D slides it right, and a D typed in a box moves nothing.
test('a player moves the map with WASD; typing in a box does not (2026-12-17)', async ({ page, request }, info) => {
  test.setTimeout(90_000);
  const again = info.retry ? `_${info.retry + 1}` : '';
  const gm = await gmToken(request);
  const player = { username: `e2e_keymover${again}`, password: 'e2e-player-password' };
  await approvedPlayer(request, gm, player);
  await page.setViewportSize({ width: 1280, height: 800 });
  await signInAsPlayer(page, player);
  const camera = () => page.evaluate(() => { const c = (window as unknown as { globalCamera?: { position: { x: number; y: number; z: number } } }).globalCamera; return c ? [c.position.x, c.position.y, c.position.z] : null; });
  await expect.poll(camera, { timeout: 15_000 }).not.toBeNull();
  const moved = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

  // A D typed in a box is a letter, not a move: first, while nothing has moved yet (the map draws only when something changes, so a
  // camera still easing to a stop looks still).
  await page.getByRole('button', { name: 'CHARACTER_CONTROLS', exact: true }).click();
  await page.getByRole('spinbutton').first().click();
  const before = (await camera())!;
  await page.keyboard.down('KeyD');
  await page.waitForTimeout(500);
  await page.keyboard.up('KeyD');
  await page.mouse.move(700, 300);
  await page.waitForTimeout(300);
  expect(moved((await camera())!, before)).toBeLessThan(0.01);

  // On the map, D slides the camera right.
  await page.locator('canvas').first().click({ position: { x: 900, y: 120 } });
  await page.keyboard.press('Escape');
  const start = (await camera())!;
  await page.keyboard.down('KeyD');
  await expect.poll(async () => moved((await camera())!, start), { timeout: 10_000 }).toBeGreaterThan(5);
  await page.keyboard.up('KeyD');
});
