import { test, expect } from '@playwright/test';
import { signInAsGm, gmToken, asGm, openGameSystem } from './helpers';

// NPC_LIBRARY.EXE (2026-12-22; approved mockup docs/mockups/npc-library.html): folders down the left, the open one's NPCs sorted
// or as pictures, several picked and moved, placed or deleted at once, and one made and opened, all in the window.

test('NPC_LIBRARY.EXE: an NPC made, several picked and moved to a new folder, sorted, as icons, placed, opened and deleted (2026-12-22)', async ({ page, request }, info) => {
  test.setTimeout(120_000);
  const again = info.retry ? ` R${info.retry + 1}` : '';
  const gm = await gmToken(request);
  // Its own game: whichever ran before may be one with nothing to open.
  await asGm(request, gm, 'put', '/api/sheets/system', { system: 'generic' });
  const [rat, boss, cook] = [`Libra Rat${again}`, `Libra Boss${again}`, `Libra Cook${again}`];
  await asGm(request, gm, 'post', '/api/sheets/npcs', { npc_label: rat, folder: `Libra Sewer${again}`, data: { hp_max: 7 } });
  await asGm(request, gm, 'post', '/api/sheets/npcs', { npc_label: boss, data: { hp_max: 40 } });

  await signInAsGm(page);
  await openGameSystem(page);
  await page.getByRole('button', { name: 'NPC_LIBRARY', exact: true }).click();
  const lib = page.locator('.win95-window').filter({ hasText: 'NPC_LIBRARY.EXE' });
  const row = (name: string) => lib.getByRole('option', { name });
  const said = lib.getByRole('status', { name: 'Library' });
  const button = (name: string) => lib.getByRole('button', { name, exact: true });

  // Made in the folder open.
  await lib.getByRole('tab', { name: `LIBRA SEWER${again}, 1` }).click();
  await button('+ NEW NPC').click();
  await lib.getByRole('textbox', { name: 'New NPC\'s name' }).fill(cook);
  await button('CREATE NPC').click();
  await expect(said).toHaveText(`${cook.toUpperCase()} CREATED`);
  await expect(lib.getByRole('tab', { name: `LIBRA SEWER${again}, 2` })).toHaveAttribute('aria-selected', 'true');
  await expect(row(cook)).toHaveAttribute('aria-selected', 'true');

  // Found from every folder, sorted by HP, two picked and moved to a folder named there.
  await lib.getByRole('textbox', { name: 'Find an NPC' }).fill(again ? `libra${again.toLowerCase()}` : 'libra');
  await button('HP').click();
  await button('HP').click();
  await expect(lib.getByRole('option').first()).toContainText(boss.toUpperCase());
  // Each head over its column.
  const [hpHead, hpCell] = [await button('HP').boundingBox(), await row(boss).getByText('40', { exact: true }).boundingBox()];
  expect(Math.abs(hpHead!.x - hpCell!.x)).toBeLessThan(2);
  await row(boss).click();
  await row(rat).click({ modifiers: ['ControlOrMeta'] });
  await expect(lib.getByTestId('npc-picked')).toHaveText('2PICKED');
  const tall = (await lib.boundingBox())!.height;
  await button('MOVE TO').click();
  // Asked inside the list's box: the window is no taller.
  await expect(button('MOVE THERE')).toBeVisible();
  expect((await lib.boundingBox())!.height).toBe(tall);
  await lib.getByRole('textbox', { name: 'New folder\'s name' }).fill(`Libra Inn${again}`);
  await button('MOVE THERE').click();
  await expect(said).toHaveText(`2 NPCS MOVED TO LIBRA INN${again}`);

  // Both placed at once, each a token with its own sheet and health.
  await lib.getByRole('tab', { name: `LIBRA INN${again}, 2` }).click();
  await row(boss).click();
  await row(rat).click({ modifiers: ['Shift'] });
  await button('FRIENDLY').click();
  await button('PLACE').click();
  await expect(said).toHaveText('2 NPCS PLACED AS FRIENDLIES IN THE MIDDLE OF YOUR VIEW');
  await expect(row(boss)).toContainText('1 TOKEN');
  await expect(row(rat)).toContainText('1 TOKEN');
  const placed = async () => {
    const all = await asGm(request, gm, 'get', '/api/locations');
    return ((Array.isArray(all) ? all : all.data) as { name: string; hp_max: number; shape: string; x: number }[]).filter((l) => [rat, boss].includes(l.name));
  };
  const tokens = await placed();
  expect(tokens.map((t) => [t.name, t.hp_max, t.shape]).sort()).toEqual([[boss, 40, 'friendly_rhombus'], [rat, 7, 'friendly_rhombus']]);
  expect(Math.abs(tokens[0].x - tokens[1].x)).toBeGreaterThan(1.875);

  // As pictures, and one opened.
  await button('ICONS').click();
  await expect(button('NAME')).toHaveCount(0);
  await row(boss).dblclick();
  const sheet = page.locator('.win95-window').filter({ hasText: boss.toUpperCase() }).filter({ hasNotText: 'NPC_LIBRARY.EXE' });
  await expect(sheet).toBeVisible({ timeout: 15_000 });
  await sheet.locator('.win95-title-bar').getByRole('button').last().click();
  await expect(sheet).toHaveCount(0);

  // Deleted once said yes to: its token stays.
  await row(rat).click();
  await button('DELETE').click();
  await expect(lib.getByRole('alertdialog', { name: 'Delete' })).toContainText(`DELETE ${rat.toUpperCase()}? This can't be undone. 1 token on the map stays, with no sheet.`);
  await button('YES, DELETE').click();
  await expect(said).toHaveText(`${rat.toUpperCase()} DELETED`);
  await expect(row(rat)).toHaveCount(0);
  expect(await placed()).toHaveLength(2);
});
