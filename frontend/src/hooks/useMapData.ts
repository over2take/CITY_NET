import { useState, useCallback, useRef, useEffect } from 'react';
import type { Location, District, Road, WaterBody } from '../types';
import type { SignData } from '../modules/signs';
import { isTokenShape } from '../utils/mapExportBounds';
import { MANY_ROWS, SIGN_AFTER, SIGN_STAYS, WORD_WITHIN, TRY_AGAIN_AFTER, buildingsIn, type LoadKind, type MapLoad } from '../utils/mapLoading';

/** Every change on the map asks for the streets again. The same ones back are not drawn again. */
const keepSame = <T,>(next: T[]) => (old: T[]) => (JSON.stringify(next) === JSON.stringify(old) ? old : next);

const LISTS = ['roads', 'districts', 'water', 'overpasses', 'signs'] as const;

/** After what was just set is on the screen. A tab nobody sees draws nothing, so it isn't waited for. */
const painted = () => new Promise<void>(done => {
  if (document.hidden) setTimeout(done, 0);
  else requestAnimationFrame(() => requestAnimationFrame(() => done()));
});

const wait = (ms: number) => new Promise<void>(done => { window.setTimeout(done, ms); });

export function useMapData() {
  const [locations, setLocations] = useState<Location[]>([]);
  const [districts, setDistricts] = useState<District[]>([]);
  const [roads, setRoads] = useState<Road[]>([]);
  const [waterBodies, setWaterBodies] = useState<WaterBody[]>([]);
  const [overpasses, setOverpasses] = useState<any[]>([]);
  const [signs, setSigns] = useState<SignData[]>([]);

  const [mapLoad, setMapLoad] = useState<MapLoad | null>(null);
  /** The same, at once: a window's button and the socket's handlers may be older than the last render. */
  const now = useRef<MapLoad | null>(null);
  const signSince = useRef(0);
  const put = useCallback((change: Partial<MapLoad> | null) => {
    if (change?.shown && !now.current?.shown) signSince.current = Date.now();
    now.current = change && now.current && { ...now.current, ...change };
    setMapLoad(now.current);
  }, []);
  /** The load under way, so an answer to an earlier one is dropped. */
  const run = useRef(0);
  /** Something changed while it loaded: what came may be older than that. */
  const stale = useRef(false);
  const signTimer = useRef<number | undefined>(undefined);
  /** Goes up when the map stops being the one it was: what is open for the old one has to go. */
  const [mapsLeft, setMapsLeft] = useState(0);
  const leaveMap = useCallback(() => setMapsLeft(n => n + 1), []);

  // The GM's sign-in, sent with the location list: NPC sheets (for initiative rolls) and
  // silhouetted faces only come back to someone who may open those sheets. A ref, so signing
  // in does not give fetchLocations a new identity for everything that depends on it.
  const authToken = useRef('');
  const revision = useRef(0);
  const timer = useRef<number | undefined>(undefined);
  const setMapAuthToken = useCallback((token: string) => {
    if (authToken.current !== token) revision.current++;
    authToken.current = token;
  }, []);

  useEffect(() => () => {
    window.clearTimeout(timer.current);
    window.clearTimeout(signTimer.current);
    revision.current++;
    run.current++;
  }, []);

  const readLocations = useCallback(() => {
    const request = ++revision.current;
    const headers: Record<string, string> = authToken.current ? { Authorization: `Bearer ${authToken.current}` } : {};
    fetch(`/api/locations?_t=${Date.now()}`, { headers })
      .then(res => res.json())
      .then(data => {
        if (request === revision.current && Array.isArray(data)) setLocations(data);
      })
      .catch(err => console.error('Error fetching locations:', err));
  }, []);

  // Every saved batch schedules a trailing read, even if generation stops halfway.
  // An explicit refresh (including the GM's final one) already covers pending batches.
  const fetchLocations = useCallback((source?: 'city') => {
    window.clearTimeout(timer.current);
    if (now.current) { stale.current = true; return; }
    if (source === 'city') timer.current = window.setTimeout(readLocations, 500);
    else readLocations();
  }, [readLocations]);

  const fetchDistricts = useCallback(() => {
    fetch(`/api/districts?_t=${Date.now()}`)
      .then(res => res.json())
      .then(data => setDistricts(data))
      .catch(err => console.error('Error fetching districts:', err));
  }, []);

  const fetchRoads = useCallback(() => {
    fetch(`/api/roads?_t=${Date.now()}`)
      .then(res => res.json())
      .then(data => setRoads(keepSame(data)))
      .catch(err => console.error('Error fetching roads:', err));
  }, []);

  const fetchWaterBodies = useCallback(() => {
    fetch(`/api/water?_t=${Date.now()}`)
      .then(res => res.json())
      .then(data => setWaterBodies(data))
      .catch(err => console.error('Error fetching water:', err));
  }, []);

  const fetchOverpasses = useCallback(() => {
    return fetch(`/api/overpasses?_t=${Date.now()}`)
      .then(res => res.json())
      .then(data => setOverpasses(keepSame(data)))
      .catch(err => console.error('Error fetching overpasses:', err));
  }, []);

  const fetchSigns = useCallback(() => {
    fetch(`/api/signs?_t=${Date.now()}`)
      .then(res => res.json())
      .then(data => setSigns(data))
      .catch(err => console.error('Error fetching signs:', err));
  }, []);

  const fetchAll = useCallback(() => {
    fetchLocations();
    fetchDistricts();
    fetchRoads();
    fetchWaterBodies();
    fetchOverpasses();
    fetchSigns();
  }, [fetchLocations, fetchDistricts, fetchRoads, fetchWaterBodies, fetchOverpasses, fetchSigns]);

  const finish = useCallback(() => {
    window.clearTimeout(signTimer.current);
    put(null);
    if (stale.current) { stale.current = false; fetchAll(); }
  }, [fetchAll, put]);

  /** Starts a load, or takes the one under way on. Its number. */
  const begin = useCallback((kind: LoadKind, name: string, step: MapLoad['step']) => {
    if (!now.current) signTimer.current = window.setTimeout(() => put({ shown: true }), SIGN_AFTER);
    // A second try keeps its red line until the server answers.
    now.current = { kind, name, step, buildings: 0, failed: !!now.current?.failed, shown: !!now.current?.shown };
    setMapLoad(now.current);
    return ++run.current;
  }, [put]);

  /** The whole map, asked for and then drawn a part at a time behind its sign. */
  const loadMap = useCallback(async (kind: LoadKind = 'open', name = '') => {
    const mine = begin(kind, name, 'receive');
    const isOver = () => mine !== run.current;
    // Asked for from here on: only a change after this is newer than what comes, and nothing asked for before it is.
    stale.current = false;
    window.clearTimeout(timer.current);
    revision.current++;
    const token = authToken.current;
    const headers: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};
    const ask = async () => {
      const [first, ...rest] = await Promise.all([
        fetch(`/api/locations?_t=${Date.now()}`, { headers }),
        ...LISTS.map(list => fetch(`/api/${list}?_t=${Date.now()}`)),
      ]);
      const rows: Location[] = await first.json();
      if (!Array.isArray(rows)) throw new Error('The map did not come');
      // Without its signs or districts there is still a map to play on.
      const lists = await Promise.all(rest.map(async (res, i) => {
        const list = await res.json().catch(() => null);
        if (!Array.isArray(list)) console.error('Error fetching', LISTS[i]);
        return Array.isArray(list) ? list : [];
      }));
      return { rows, lists };
    };
    let came: Awaited<ReturnType<typeof ask>> | null = null;
    while (!came) {
      came = await ask().catch(err => { console.error('Error loading the map:', err); return null; });
      if (isOver()) return;
      if (came) break;
      put({ failed: true, shown: true });
      await wait(TRY_AGAIN_AFTER);
      if (isOver()) return;
    }
    const { rows, lists } = came;
    // A list asked for before the GM signed in has no NPC sheets in it.
    if (token !== authToken.current) stale.current = true;
    put({ step: 'streets', buildings: buildingsIn(rows), failed: false, shown: now.current?.shown || rows.length >= MANY_ROWS });
    await painted();
    if (isOver()) return;
    if (kind !== 'open') {
      leaveMap();
      // The old city goes first: new streets under old buildings would be planned and lit for nothing.
      setLocations(old => old.filter(row => isTokenShape(row.shape)));
    }
    const [newRoads, newDistricts, newWater, newOverpasses, newSigns] = lists;
    setRoads(keepSame(newRoads));
    setDistricts(newDistricts);
    setWaterBodies(newWater);
    setOverpasses(keepSame(newOverpasses));
    setSigns(newSigns);
    await painted();
    if (isOver()) return;
    put({ step: 'buildings' });
    await painted();
    if (isOver()) return;
    setLocations(rows);
    await painted();
    if (now.current?.shown) await wait(signSince.current + SIGN_STAYS - Date.now());
    if (!isOver()) finish();
  }, [begin, finish, leaveMap, put]);
  /** No answer while the map was put in place: said so at once, and what is there is asked for in a while. */
  const loadLater = useCallback(async (kind: LoadKind, name: string) => {
    const mine = ++run.current;
    put({ failed: true, shown: true });
    await wait(TRY_AGAIN_AFTER);
    if (mine === run.current) void loadMap(kind, name);
  }, [loadMap, put]);

  /** The server is putting another map in place. The GM who asked for it was told first, with its name. */
  const expectMap = useCallback((kind: 'gm' | 'player', name = '') => {
    if (kind === 'player') leaveMap();
    if (now.current?.step !== 'place') begin(kind, name, 'place');
  }, [begin, leaveMap]);
  /** It is there: `dataUpdated` said so. */
  const mapReplaced = useCallback(() => {
    const { kind, name } = now.current ?? { kind: 'player' as const, name: '' };
    void loadMap(kind === 'gm' ? 'gm' : 'player', name);
  }, [loadMap]);
  /** The server answered the GM that it is in place. `dataUpdated` says so too, but a sign that hangs on that alone can stay for good (2026-12-27). */
  const mapPlaced = useCallback(async () => {
    const mine = run.current;
    await wait(WORD_WITHIN);
    if (mine === run.current && now.current?.step === 'place') mapReplaced();
  }, [mapReplaced]);
  /** The server refused, and the old map is still the map. Or it never answered (`lost`): whatever is there now is loaded. */
  const mapRefused = useCallback((lost: boolean) => {
    if (now.current?.step !== 'place') return;
    if (lost) void loadLater('gm', '');
    else finish();
  }, [loadLater, finish]);
  /** The connection went, or came back, while the server was at it: its word that it is done may have been missed. */
  const mapConnection = useCallback((up: boolean) => {
    if (now.current?.step !== 'place') return;
    const { kind, name } = now.current;
    if (up) void loadMap(kind, name);
    else void loadLater(kind, name);
  }, [loadLater, loadMap]);
  const tryMapAgain = useCallback(() => { if (now.current) void loadMap(now.current.kind, now.current.name); }, [loadMap]);

  return {
    mapLoad, mapsLeft, leaveMap, loadMap, expectMap, mapReplaced, mapPlaced, mapRefused, mapConnection, tryMapAgain,
    locations, setLocations,
    districts, setDistricts,
    roads, setRoads,
    waterBodies, setWaterBodies,
    overpasses, setOverpasses,
    signs, setSigns,
    fetchLocations, fetchDistricts, fetchRoads, fetchWaterBodies, fetchOverpasses, fetchSigns, fetchAll,
    setMapAuthToken,
  };
}
