import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act, cleanup } from '@testing-library/react';
import { useMapData } from '../useMapData';
import { MANY_ROWS, SIGN_AFTER, SIGN_STAYS, WORD_WITHIN, TRY_AGAIN_AFTER } from '../../utils/mapLoading';

/** A whole map, behind its sign (2026-12-27). */

type Row = { id: number; shape?: string; name?: string };
let rows: Row[], roads: { id: number }[];
let answer: (url: string) => Promise<unknown>;
let asked: string[];
const json = (list: unknown) => ({ status: 200, json: async () => list });
const list = (url: string) => (url.startsWith('/api/locations') ? rows : url.startsWith('/api/roads') ? roads : []);
const count = (what: string) => asked.filter(url => url.startsWith(`/api/${what}`)).length;

beforeEach(() => {
  vi.useFakeTimers();
  rows = [{ id: 1, name: 'CORPO' }];
  roads = [{ id: 5 }];
  asked = [];
  answer = async url => json(list(url));
  vi.stubGlobal('fetch', vi.fn((url: string) => { asked.push(url); return answer(url); }));
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const start = () => renderHook(() => useMapData()).result;
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
/** A frame at a time, each drawn: one long wait draws only its end. */
const frames = async (n = 15) => { for (let i = 0; i < n; i++) await wait(16); };
/** Answers held until told. */
const hold = () => {
  let go!: () => void;
  const gate = new Promise<void>(done => { go = done; });
  const was = answer;
  answer = async url => { await gate; return was(url); };
  return go;
};

describe('loading the whole map', () => {
  it('receives everything and is done', async () => {
    const map = start();
    act(() => { void map.current.loadMap(); });
    expect(map.current.mapLoad).toMatchObject({ kind: 'open', step: 'receive', shown: false });
    await wait(200);
    expect(map.current.mapLoad).toBeNull();
    expect(map.current.locations).toEqual(rows);
    expect(map.current.roads).toEqual(roads);
    expect(map.current.mapsLeft).toBe(0);
  });

  it('shows the sign only after half a second', async () => {
    const go = hold();
    const map = start();
    act(() => { void map.current.loadMap(); });
    await wait(SIGN_AFTER - 1);
    expect(map.current.mapLoad?.shown).toBe(false);
    await wait(1);
    expect(map.current.mapLoad?.shown).toBe(true);
    go();
    // Up only just now, it stays to be read, the map already drawn.
    await wait(SIGN_STAYS - 1);
    expect(map.current.locations).toEqual(rows);
    expect(map.current.mapLoad?.shown).toBe(true);
    await wait(100);
    expect(map.current.mapLoad).toBeNull();
    // Its timer went with it: a small load after it doesn't flash.
    act(() => { void map.current.loadMap(); });
    expect(map.current.mapLoad?.shown).toBe(false);
  });

  it('shows it at once for a map that takes long to draw, a step at a time, streets before buildings', async () => {
    rows = Array.from({ length: MANY_ROWS }, (_, id) => ({ id, name: 'CORPO' }));
    const seen: string[] = [];
    const { result } = renderHook(() => {
      const map = useMapData();
      const said = `${map.mapLoad?.step ?? 'done'} ${map.mapLoad?.shown ?? ''} ${map.roads.length} ${map.locations.length}`;
      if (seen.at(-1) !== said) seen.push(said);
      return map;
    });
    act(() => { void result.current.loadMap(); });
    await frames(60);
    expect(seen).toEqual(['done  0 0', 'receive false 0 0', 'streets true 0 0', 'streets true 1 0', 'buildings true 1 0', `buildings true 1 ${MANY_ROWS}`, `done  1 ${MANY_ROWS}`]);
  });

  it('says so when there is no answer, and asks again by itself until there is one', async () => {
    const works = answer;
    answer = async () => { throw new Error('gone'); };
    const map = start();
    act(() => { void map.current.loadMap(); });
    await wait(0);
    expect(map.current.mapLoad).toMatchObject({ failed: true, shown: true, step: 'receive' });
    expect(count('locations')).toBe(1);
    await wait(TRY_AGAIN_AFTER);
    expect(count('locations')).toBe(2);
    expect(map.current.mapLoad?.failed).toBe(true);
    answer = works;
    await wait(TRY_AGAIN_AFTER + 200);
    expect(map.current.mapLoad).toBeNull();
    expect(map.current.locations).toEqual(rows);
  });

  it('TRY AGAIN asks at once, and the one that waited does not ask too', async () => {
    const works = answer;
    answer = async () => { throw new Error('gone'); };
    const map = start();
    act(() => { void map.current.loadMap(); });
    await wait(10);
    answer = works;
    act(() => map.current.tryMapAgain());
    await wait(SIGN_STAYS);
    expect(map.current.mapLoad).toBeNull();
    await wait(TRY_AGAIN_AFTER * 2);
    expect(count('locations')).toBe(2);
  });

  it('keeps its red line while it asks again, and drops it with the answer', async () => {
    const works = answer;
    answer = async () => { throw new Error('gone'); };
    const seen: string[] = [];
    const { result } = renderHook(() => {
      const map = useMapData();
      const said = map.mapLoad ? `${map.mapLoad.step} ${map.mapLoad.failed ? 'failed' : 'fine'} ${map.mapLoad.shown ? 'shown' : ''}` : 'done';
      if (seen.at(-1) !== said) seen.push(said);
      return map;
    });
    act(() => { void result.current.loadMap(); });
    await frames(2);
    answer = works;
    const go = hold();
    act(() => result.current.tryMapAgain());
    await frames(2);
    expect(seen).toEqual(['done', 'receive fine ', 'receive failed shown']);
    go();
    await frames(60);
    expect(seen.slice(3)).toEqual(['streets fine shown', 'buildings fine shown', 'done']);
  });

  it('counts each load\'s half second from its own start', async () => {
    const map = start();
    act(() => map.current.expectMap('player'));
    await wait(100);
    // The map came: the same load goes on, and is over before its half second.
    act(() => map.current.mapReplaced());
    await wait(200);
    expect(map.current.mapLoad).toBeNull();
    act(() => map.current.expectMap('player'));
    await wait(SIGN_AFTER - 1);
    expect(map.current.mapLoad?.shown).toBe(false);
    await wait(1);
    expect(map.current.mapLoad?.shown).toBe(true);
  });

  it('an error in place of the buildings is no map; one in place of the signs is', async () => {
    answer = async url => json(url.startsWith('/api/locations') ? { error: 'busy' } : []);
    const map = start();
    act(() => { void map.current.loadMap(); });
    await wait(10);
    expect(map.current.mapLoad?.failed).toBe(true);
    answer = async url => json(url.startsWith('/api/signs') ? { error: 'busy' } : list(url));
    await wait(TRY_AGAIN_AFTER + 200);
    expect(map.current.mapLoad).toBeNull();
    expect(map.current.locations).toEqual(rows);
    expect(map.current.signs).toEqual([]);
  });

  it('a change made while it loads is asked for after it, once', async () => {
    const go = hold();
    const map = start();
    act(() => { void map.current.loadMap(); });
    act(() => { map.current.fetchLocations(); map.current.fetchLocations('city'); });
    expect(count('locations')).toBe(1);
    go();
    await wait(200);
    expect(count('locations')).toBe(2);
    await wait(2000);
    expect(count('locations')).toBe(2);
  });

  it('is asked for again when the GM signed in meanwhile, and a list asked for before it is dropped', async () => {
    const map = start();
    let late!: (list: unknown) => void;
    const works = answer;
    answer = () => new Promise(done => { late = list => done(json(list)); });
    act(() => map.current.fetchLocations());
    answer = works;
    const go = hold();
    act(() => { void map.current.loadMap(); });
    late([{ id: 99 }]);
    await wait(0);
    expect(map.current.locations).toEqual([]);
    act(() => map.current.setMapAuthToken('gm'));
    go();
    await wait(200);
    expect(count('locations')).toBe(3);
  });
});

describe('another map', () => {
  const swap = async (map: { current: ReturnType<typeof useMapData> }) => { act(() => { void map.current.loadMap(); }); await wait(200); };

  it("keeps the GM's name through the server's own word for everybody, and closes what is open", async () => {
    const map = start();
    await swap(map);
    act(() => map.current.expectMap('gm', 'NIGHT CITY'));
    expect(map.current.mapLoad).toMatchObject({ kind: 'gm', name: 'NIGHT CITY', step: 'place' });
    // Not before the server has said yes.
    expect(map.current.mapsLeft).toBe(0);
    act(() => map.current.expectMap('player'));
    expect(map.current.mapLoad).toMatchObject({ kind: 'gm', name: 'NIGHT CITY', step: 'place' });
    expect(map.current.mapsLeft).toBe(1);
    rows = [{ id: 2, name: 'SLUMS' }];
    const go = hold();
    act(() => map.current.mapReplaced());
    expect(map.current.mapLoad).toMatchObject({ kind: 'gm', name: 'NIGHT CITY', step: 'receive' });
    go();
    await wait(200);
    expect(map.current.mapLoad).toBeNull();
    expect(map.current.locations).toEqual(rows);
    // And again as it is drawn: a building of the old list could be opened while it came.
    expect(map.current.mapsLeft).toBe(2);
  });

  it('is a change of map to a player, without a name', async () => {
    const map = start();
    act(() => map.current.expectMap('player'));
    expect(map.current.mapLoad).toMatchObject({ kind: 'player', name: '', step: 'place' });
    const go = hold();
    act(() => map.current.mapReplaced());
    expect(map.current.mapLoad).toMatchObject({ kind: 'player', step: 'receive' });
    go();
    await wait(200);
    expect(map.current.mapLoad).toBeNull();
  });

  it('takes the old buildings off before the new streets, and leaves the tokens', async () => {
    rows = [{ id: 1, name: 'OLD' }, { id: 2, shape: 'rhombus', name: 'V' }];
    const seen: string[] = [];
    const { result } = renderHook(() => {
      const map = useMapData();
      const said = `${map.roads.map(r => r.id)}|${map.locations.map(l => l.name)}`;
      if (seen.at(-1) !== said) seen.push(said);
      return map;
    });
    act(() => { void result.current.loadMap(); });
    await frames();
    rows = [{ id: 1, name: 'NEW' }, { id: 2, shape: 'rhombus', name: 'V' }];
    roads = [{ id: 6 }];
    act(() => result.current.mapReplaced());
    await frames();
    expect(seen).toEqual(['|', '5|', '5|OLD,V', '6|V', '6|NEW,V']);
  });

  it("the server's answer to the GM is enough, when its word to everybody never comes", async () => {
    const map = start();
    act(() => map.current.expectMap('gm', ''));
    act(() => { void map.current.mapPlaced(); });
    // What an older server says instead: an ordinary change.
    act(() => map.current.fetchLocations());
    await wait(WORD_WITHIN - 1);
    expect(count('locations')).toBe(0);
    await wait(SIGN_STAYS + 200);
    expect(map.current.mapLoad).toBeNull();
    expect(map.current.locations).toEqual(rows);
    expect(count('locations')).toBe(1);
  });

  it('with both it is loaded once, and an answer to an earlier one starts nothing', async () => {
    const map = start();
    act(() => map.current.expectMap('gm', 'A'));
    act(() => { void map.current.mapPlaced(); });
    act(() => map.current.mapReplaced());
    await wait(200);
    act(() => map.current.expectMap('gm', 'B'));
    await wait(WORD_WITHIN * 2);
    expect(count('locations')).toBe(1);
    expect(map.current.mapLoad).toMatchObject({ name: 'B', step: 'place' });
  });

  it('refused, it leaves the old map and lets go of the sign', async () => {
    const map = start();
    await swap(map);
    const refused = map.current.mapRefused;
    act(() => map.current.expectMap('gm', 'NIGHT CITY'));
    // The button's own copy, made before the load.
    act(() => refused(false));
    expect(map.current.mapLoad).toBeNull();
    await wait(2000);
    expect(count('locations')).toBe(1);
    expect(map.current.mapsLeft).toBe(0);
  });

  it('with no answer it says so, then loads whatever is there', async () => {
    const map = start();
    act(() => map.current.expectMap('gm', 'NIGHT CITY'));
    act(() => map.current.mapRefused(true));
    expect(map.current.mapLoad).toMatchObject({ failed: true, shown: true, step: 'place' });
    await wait(TRY_AGAIN_AFTER - 1);
    expect(count('locations')).toBe(0);
    await wait(201);
    expect(count('locations')).toBe(1);
    expect(map.current.mapLoad).toBeNull();
  });

  it('a connection that comes back meanwhile has it loaded at once', async () => {
    const map = start();
    act(() => map.current.mapConnection(true));
    act(() => map.current.mapConnection(false));
    expect(map.current.mapLoad).toBeNull();
    act(() => map.current.expectMap('player'));
    act(() => map.current.mapConnection(false));
    expect(map.current.mapLoad).toMatchObject({ kind: 'player', failed: true });
    act(() => map.current.mapConnection(true));
    await wait(SIGN_STAYS + 100);
    expect(map.current.mapLoad).toBeNull();
    await wait(TRY_AGAIN_AFTER * 2);
    expect(count('locations')).toBe(1);
  });

  it('changed again while it loads, it is the last one that is drawn', async () => {
    const map = start();
    const go = hold();
    act(() => map.current.mapReplaced());
    act(() => map.current.expectMap('player'));
    rows = [{ id: 3, name: 'THIRD' }];
    go();
    await wait(200);
    expect(map.current.locations).toEqual([]);
    expect(map.current.mapLoad?.step).toBe('place');
    act(() => map.current.mapReplaced());
    await wait(200);
    expect(map.current.locations).toEqual(rows);
    expect(map.current.mapLoad).toBeNull();
  });
});
