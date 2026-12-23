import { test, expect } from '@playwright/test';
import { signInAsGm, gmToken, asGm, openGameSystem } from './helpers';

// NPC_LIBRARY.EXE's folders (2026-12-22; approved mockup docs/mockups/npc-library.html): made empty, dragged into order, NPCs dragged
// in with the mouse, renamed, deleted with its NPCs kept, and each taken back by UNDO.

test('folders of the NPC library: made, NPCs dragged in, dragged into order, renamed and deleted, with UNDO (2026-12-22)', async ({ page, request }, info) => {
  test.setTimeout(120_000);
  const again = info.retry ? `_${info.retry + 1}` : '';
  const gm = await gmToken(request);
  // Its own game: whichever ran before may be any.
  await asGm(request, gm, 'put', '/api/sheets/system', { system: 'generic' });
  const [wren, moth] = [`Shelf Wren${again}`, `Shelf Moth${again}`];
  const [inn, keep] = [`Shelf Inn${again}`, `Shelf Keep${again}`];
  for (const name of [wren, moth]) await asGm(request, gm, 'post', '/api/sheets/npcs', { npc_label: name });
  // Enough that the column scrolls, as a GM's will.
  for (let i = 1; i <= 9; i += 1) await asGm(request, gm, 'post', '/api/sheets/npc-folders', { name: `Crate ${i}${again}` });
  const folders = async () => ((await asGm(request, gm, 'get', '/api/sheets/npc-folders')) as { name: string }[]).map((f) => f.name).filter((n) => n.startsWith('Shelf'));
  const whereabouts = async () => Object.fromEntries(((await asGm(request, gm, 'get', '/api/sheets/npcs')) as { npc_label: string; folder: string | null }[])
    .filter((n) => [wren, moth].includes(n.npc_label)).map((n) => [n.npc_label, n.folder]));

  await signInAsGm(page);
  await openGameSystem(page);
  await page.getByRole('button', { name: 'NPC_LIBRARY', exact: true }).click();
  const lib = page.locator('.win95-window').filter({ hasText: 'NPC_LIBRARY.EXE' });
  const said = lib.getByRole('status', { name: 'Library' });
  const button = (name: string) => lib.getByRole('button', { name, exact: true });
  const tab = (name: string, count: number) => lib.getByRole('tab', { name: `${name.toUpperCase()}, ${count}`, exact: true });

  // Two made, empty.
  for (const name of [inn, keep]) {
    await button('+ NEW FOLDER').click();
    await lib.getByRole('textbox', { name: 'New folder\'s name' }).fill(name);
    await button('MAKE FOLDER').click();
    await expect(said).toHaveText(`FOLDER ${name.toUpperCase()} MADE`);
    await expect(tab(name, 0)).toHaveAttribute('aria-selected', 'true');
    await expect(tab(name, 0)).toBeInViewport({ ratio: 0.9 });
  }
  expect(await folders()).toEqual([inn, keep]);

  // Both NPCs picked in ALL, one dragged onto the inn: both go. UNDO, and they're back.
  await lib.getByRole('textbox', { name: 'Find an NPC' }).fill(`shelf ${again}`);
  await lib.getByRole('option', { name: wren }).click();
  await lib.getByRole('option', { name: moth }).click({ modifiers: ['ControlOrMeta'] });
  await lib.getByRole('option', { name: moth }).dragTo(tab(inn, 0));
  await expect(said).toHaveText(`2 NPCS MOVED TO ${inn.toUpperCase()}`);
  expect(await whereabouts()).toEqual({ [wren]: inn, [moth]: inn });
  await button('UNDO').click();
  await expect(said).toHaveText('PUT BACK');
  expect(await whereabouts()).toEqual({ [wren]: null, [moth]: null });
  await lib.getByRole('option', { name: wren }).click();
  await lib.getByRole('option', { name: wren }).dragTo(tab(inn, 0));
  await expect(tab(inn, 1)).toBeVisible();

  // The keep dragged above the inn.
  await tab(keep, 0).dragTo(tab(inn, 1), { targetPosition: { x: 40, y: 4 } });
  await expect(said).toHaveText(`${keep.toUpperCase()} PUT ABOVE ${inn.toUpperCase()}`);
  expect(await folders()).toEqual([keep, inn]);

  // The inn renamed, Wren with it.
  await tab(inn, 1).click();
  await button('Rename this folder').click();
  await lib.getByRole('textbox', { name: 'Folder name' }).fill(`Shelf Tavern${again}`);
  await lib.getByRole('textbox', { name: 'Folder name' }).press('Enter');
  await expect(tab(`Shelf Tavern${again}`, 1)).toHaveAttribute('aria-selected', 'true');
  expect(await whereabouts()).toEqual({ [wren]: `Shelf Tavern${again}`, [moth]: null });

  // Deleted: Wren is in UNFILED; UNDO puts both back.
  await button('DELETE FOLDER').click();
  await expect(lib.getByRole('alertdialog', { name: 'Delete folder' })).toContainText('Its NPC goes to UNFILED: none is deleted.');
  await button('YES, DELETE FOLDER').click();
  await expect(said).toHaveText(`FOLDER SHELF TAVERN${again} DELETED`);
  expect(await whereabouts()).toEqual({ [wren]: null, [moth]: null });
  await button('UNDO').click();
  await expect(tab(`Shelf Tavern${again}`, 1)).toHaveAttribute('aria-selected', 'true');
  expect(await folders()).toEqual([keep, `Shelf Tavern${again}`]);

  // All of it there after a refresh.
  await page.reload();
  await signInAsGm(page);
  await openGameSystem(page);
  await page.getByRole('button', { name: 'NPC_LIBRARY', exact: true }).click();
  await tab(`Shelf Tavern${again}`, 1).click();
  await expect(lib.getByRole('option', { name: wren })).toBeVisible();
});
