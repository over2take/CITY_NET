import { useCallback, useEffect, useRef, useState } from 'react';
import type { BattleMap } from '../types';
import { battleMapsUrl } from '../utils/battlePlaces';

const NONE: BattleMap[] = [];

/** The battle maps of the building or bridge that is picked, and how to read them again. None until they are here, so another's are never shown for it. */
export function useBattleMaps(place: number | null): [BattleMap[], () => void] {
  const [found, setFound] = useState<{ place: number; maps: BattleMap[] } | null>(null);
  const asked = useRef(0);
  const read = useCallback(() => {
    const turn = ++asked.current;
    if (place === null) return;
    fetch(battleMapsUrl(place))
      .then((res) => res.json())
      .then((maps) => (Array.isArray(maps) ? maps : NONE), () => NONE)
      .then((maps) => { if (asked.current === turn) setFound({ place, maps }); });
  }, [place]);
  useEffect(read, [read]);
  return [found?.place === place ? found.maps : NONE, read];
}
