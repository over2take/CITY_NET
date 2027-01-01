import { test, expect, type Page, type APIRequestContext } from '@playwright/test';
import { signInAsGm, signInAsPlayer, gmToken, asGm, approvedPlayer } from './helpers';

// RADIO_LIBRARY.EXE at the table (8z4b, Phase 8's end: the radio had server tests and no journey). The GM makes a
// folder, picks it, uploads into it: a text file refused in the server's own words (it used to be dropped without one),
// then a track; a double-click plays it, its name in RADIO.EXE for the GM and for a player listening; DELETE asks first
// and takes the folder with its track. What it uploads it deletes, as the journeys' server keeps tracks in its uploads.
// The listening player's radio starts at its own 80% times the master's 50%, not full volume (fix, 2026-12-05).

type Item = { id: number; parent_id: number | null; type: 'folder' | 'file'; name: string };
const library = async (request: APIRequestContext): Promise<Item[]> => (await request.get('/api/music/library')).json();

/** A window by its title. */
const windowOf = (page: Page, title: string) =>
  page.locator('.win95-window').filter({ has: page.locator('.win95-title-text', { hasText: new RegExp(`^${title.replace(/\./g, '\\.')}$`) }) });

test('RADIO_LIBRARY.EXE: a folder, an upload refused then one taken, played for everyone, DELETE asked first', async ({ page, browser, request }, info) => {
  test.setTimeout(120_000);
  const folderName = `Rainfall ${info.retry + 1}`;
  const track = `rain-${info.retry + 1}.mp3`;
  const player = { username: `e2e_listener${info.retry ? `_${info.retry + 1}` : ''}`, password: 'e2e-player-password' };
  const gm = await gmToken(request);
  await approvedPlayer(request, gm, player);

  // A player listening, RADIO.EXE open with nothing playing.
  const context = await browser.newContext({ baseURL: info.project.use.baseURL, viewport: { width: 1280, height: 800 } });
  const mine = await context.newPage();
  await signInAsPlayer(mine, player);
  await mine.getByRole('button', { name: 'RADIO_FEED', exact: true }).click();
  const theirRadio = windowOf(mine, 'RADIO.EXE');
  await expect(theirRadio.getByText('LISTEN_ONLY', { exact: true })).toBeVisible();
  // Its volume from the first moment, no slider touched (fix, 2026-12-05): the radio's 80% times the master's 50%, where it
  // played at the browser's full volume.
  await expect.poll(() => mine.evaluate(() => document.querySelector('audio')?.volume)).toBeCloseTo(0.4);

  try {
    // The GM: RADIO_FEED opens the library and the radio.
    await page.setViewportSize({ width: 1280, height: 800 });
    await signInAsGm(page);
    await page.getByRole('button', { name: 'RADIO_FEED', exact: true }).click();
    const lib = windowOf(page, 'RADIO_LIBRARY.EXE');
    await expect(lib).toBeVisible();

    // + FOLDER, named, OK.
    await lib.getByRole('button', { name: '+ FOLDER', exact: true }).click();
    await lib.getByLabel('Folder name', { exact: true }).fill(folderName);
    await lib.getByRole('button', { name: 'OK', exact: true }).click();
    await expect(lib.getByText(folderName, { exact: true })).toBeVisible();
    const folder = (await library(request)).find((i) => i.name === folderName && i.type === 'folder')!;
    expect(folder).toBeTruthy();

    // Picked, it is where uploads go. A text file is refused, said in the window.
    await lib.getByText(folderName, { exact: true }).click();
    await expect(lib.getByText(`UPLOAD_TARGET: ${folderName}`, { exact: true })).toBeVisible();
    const upload = lib.getByLabel('Track to upload', { exact: true });
    await upload.setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('not a track') });
    await expect(lib.getByRole('alert')).toContainText('"notes.txt" is .txt, which is not supported.');
    // A track goes in, into the folder, and the refusal is cleared.
    await upload.setInputFiles({ name: track, mimeType: 'audio/mpeg', buffer: Buffer.from('ID3 e2e track') });
    await expect(lib.getByRole('alert')).toHaveCount(0);
    await expect.poll(async () => (await library(request)).find((i) => i.name === track)?.parent_id).toBe(folder.id);
    await lib.getByText(folderName, { exact: true }).locator('xpath=preceding-sibling::span[1]').click();
    await expect(lib.getByText(track, { exact: true })).toBeVisible();

    // A double-click plays it: its name on the GM's radio and the player's.
    await lib.getByText(track, { exact: true }).dblclick();
    await expect(windowOf(page, 'RADIO.EXE').getByText(track, { exact: true })).toBeVisible();
    await expect(theirRadio.getByText(track, { exact: true })).toBeVisible();

    // DELETE on the folder asks first: CANCEL keeps it; CONFIRM takes it and its track.
    await lib.getByText(folderName, { exact: true }).click();
    await lib.getByRole('button', { name: 'DELETE', exact: true }).click();
    await expect(lib.getByText('All contents will be removed.')).toBeVisible();
    await lib.getByRole('button', { name: 'CANCEL', exact: true }).click();
    expect((await library(request)).some((i) => i.id === folder.id)).toBe(true);
    await lib.getByRole('button', { name: 'DELETE', exact: true }).click();
    await lib.getByRole('button', { name: 'CONFIRM', exact: true }).click();
    await expect.poll(async () => (await library(request)).filter((i) => i.id === folder.id || i.name === track)).toEqual([]);
    await expect(lib.getByText(folderName, { exact: true })).toHaveCount(0);
  } finally {
    // Nothing of this journey's left in the server's uploads, whatever happened.
    const left = (await library(request)).find((i) => i.name === folderName && i.type === 'folder');
    if (left) await asGm(request, gm, 'delete', `/api/music/folder/${left.id}`);
    await context.close();
  }
});
