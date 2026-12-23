import { test, expect } from '@playwright/test';
import { signInAsGm, gmToken, asGm, openGameSystem } from './helpers';

// Headers inside NPC_LIBRARY.EXE's folders (2026-12-22; approved mockup docs/mockups/npc-library.html), with its right-click menus and
// keys: made, filled by their +, closed, dropped on in the list and under the folder on the left, renamed, copied to and deleted.

test('headers in a folder of the NPC library, right-clicks and the keys (2026-12-22)', async ({ page, request }, info) => {
  test.setTimeout(120_000);
  const again = info.retry ? `_${info.retry + 1}` : '';
  const gm = await gmToken(request);
  // Its own game: whichever ran before may be any.
  await asGm(request, gm, 'put', '/api/sheets/system', { system: 'generic' });
  const [inn, yard] = [`Floors Inn${again}`, `Floors Yard${again}`];
  const [asp, bee, cat] = [`Floors Asp${again}`, `Floors Bee${again}`, `Floors Cat${again}`];
  for (const name of [inn, yard]) await asGm(request, gm, 'post', '/api/sheets/npc-folders', { name });
  await asGm(request, gm, 'post', '/api/sheets/npcs', { npc_label: cat, folder: yard });
  const where = async () => {
    const shelves = (await asGm(request, gm, 'get', '/api/sheets/npc-folders')) as { headers: { id: number; name: string }[] }[];
    const npcs = (await asGm(request, gm, 'get', '/api/sheets/npcs')) as { npc_label: string; folder: string | null; header_id: number | null }[];
    return Object.fromEntries(npcs.filter((n) => [asp, bee, cat].includes(n.npc_label))
      .map((n) => [n.npc_label, [n.folder, shelves.flatMap((f) => f.headers).find((h) => h.id === n.header_id)?.name ?? null]]));
  };

  await signInAsGm(page);
  await openGameSystem(page);
  await page.getByRole('button', { name: 'NPC_LIBRARY', exact: true }).click();
  const lib = page.locator('.win95-window').filter({ hasText: 'NPC_LIBRARY.EXE' });
  const said = lib.getByRole('status', { name: 'Library' });
  const button = (name: string) => lib.getByRole('button', { name, exact: true });
  const tab = (name: string) => lib.getByRole('tab', { name: new RegExp(`^${name}, `, 'i') });
  const group = (name: string) => lib.getByRole('group', { name, exact: true });
  const npc = (name: string) => lib.getByRole('option', { name });
  const menuItem = (name: string) => page.getByRole('menu').getByRole('menuitem', { name });

  // Two headers, the second by right-click on the folder; two NPCs made one after another by the first's +.
  await tab(inn).click();
  const height = (await lib.boundingBox())!.height;
  await button('+ HEADER').click();
  await lib.getByRole('textbox', { name: 'New header\'s name' }).fill('Cellar');
  await lib.getByRole('textbox', { name: 'New header\'s name' }).press('Enter');
  await expect(said).toHaveText('HEADER CELLAR MADE');
  await tab(inn).click({ button: 'right' });
  await menuItem('+ NEW HEADER').click();
  await lib.getByRole('textbox', { name: 'New header\'s name' }).fill('Attic');
  await lib.getByRole('textbox', { name: 'New header\'s name' }).press('Enter');
  await expect(said).toHaveText('HEADER ATTIC MADE');
  await button('New NPC in CELLAR').click();
  for (const name of [asp, bee]) {
    await lib.getByRole('textbox', { name: 'New NPC\'s name' }).fill(name);
    await page.keyboard.press('Enter');
  }
  await expect(said).toHaveText(`${bee.toUpperCase()} CREATED IN CELLAR`);
  await page.keyboard.press('Escape');
  await expect(lib.getByRole('textbox', { name: 'New NPC\'s name' })).toHaveCount(0);
  await expect(group('CELLAR').getByRole('option')).toHaveCount(2);
  expect(await where()).toEqual({ [asp]: [inn, 'Cellar'], [bee]: [inn, 'Cellar'], [cat]: [yard, null] });
  expect((await lib.boundingBox())!.height).toBe(height);

  // One dragged onto the other header; the header closed and opened.
  await npc(bee).dragTo(group('ATTIC'));
  await expect(said).toHaveText(`${bee.toUpperCase()} MOVED TO ${inn.toUpperCase()} · ATTIC`);
  await group('ATTIC').getByRole('button', { expanded: true }).click();
  await expect(npc(bee)).toHaveCount(0);
  await group('ATTIC').getByRole('button', { expanded: false }).click();
  await expect(npc(bee)).toBeVisible();

  // Dragged over the folder on the left, its headers open under it to be dropped on.
  await tab(yard).click();
  await npc(cat).hover();
  await page.mouse.down();
  await tab(inn).hover();
  await tab(inn).hover({ position: { x: 20, y: 8 } });
  const under = lib.getByRole('button', { name: new RegExp(`^ATTIC, 1, in ${inn}`, 'i') });
  await expect(under).toBeVisible();
  await under.hover();
  await under.hover({ position: { x: 20, y: 8 } });
  await page.mouse.up();
  await expect(said).toHaveText(`${cat.toUpperCase()} MOVED TO ${inn.toUpperCase()} · ATTIC`);

  // Renamed on its row with F2, and Ctrl+Z; then copied to the yard with Ctrl+C and Ctrl+V.
  await tab(inn).click();
  await npc(asp).click();
  await page.keyboard.press('F2');
  await lib.getByRole('textbox', { name: 'NPC\'s name' }).fill(`Floors Ant${again}`);
  await page.keyboard.press('Enter');
  await expect(said).toHaveText(`NPC IS NOW FLOORS ANT${again}`);
  await page.keyboard.press('ControlOrMeta+z');
  await expect(said).toHaveText('PUT BACK');
  await npc(asp).click();
  await page.keyboard.press('ControlOrMeta+c');
  await tab(yard).click();
  await page.keyboard.press('ControlOrMeta+v');
  await expect(said).toHaveText(/MADE, WITH ITS OWN SHEET$/);
  await expect(lib.getByRole('option')).toHaveCount(1);

  // The attic moved up and deleted from its menu, its NPCs still in the inn; UNDO.
  await tab(inn).click();
  await button('More for ATTIC').click();
  await menuItem('MOVE UP').click();
  await expect(said).toHaveText('ATTIC PUT ABOVE CELLAR');
  await button('More for ATTIC').click();
  await menuItem('DELETE HEADER').click();
  await expect(said).toHaveText(`HEADER ATTIC DELETED. ITS NPCS ARE STILL IN ${inn.toUpperCase()}`);
  expect((await where())[bee]).toEqual([inn, null]);
  await button('UNDO').click();
  await expect(said).toHaveText('PUT BACK');
  expect(await where()).toMatchObject({ [asp]: [inn, 'Cellar'], [bee]: [inn, 'Attic'], [cat]: [inn, 'Attic'] });

  // Del asks, Esc lets it go and the window stays.
  await npc(cat).click();
  await page.keyboard.press('Delete');
  await expect(lib.getByRole('alertdialog', { name: 'Delete' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(lib.getByRole('alertdialog', { name: 'Delete' })).toHaveCount(0);
  await expect(npc(cat)).toBeVisible();
});
