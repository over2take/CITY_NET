import { useMemo, useRef } from 'react';
import { spotAt, type MapDrawn, type MapSpot } from '../utils/mapDrop';
import type { DropWordsRef } from '../components/NpcMapDrop';

/** NPCs being dragged from the library: what letting go does, in words, on the ground or on a token; and doing it. */
export interface NpcMapDrag { words: (onToken: boolean) => string; drop: (spot: MapSpot) => void }

/**
 * The map as somewhere NPCs can be let go (Phase 9, 2026-12-22): `zone` for the canvas, `drawn` and `words` for its two parts
 * (components/NpcMapDrop.tsx), and `setDrag` for the library, told null once nothing is dragged. Nothing else dragged is taken.
 */
export const useNpcMapDrop = () => {
  const drag = useRef<NpcMapDrag | null>(null);
  const drawn = useRef<(() => MapDrawn) | null>(null);
  const words = useRef<DropWordsRef | null>(null);
  const parts = useMemo(() => {
    const spot = (e: React.DragEvent) => (drawn.current ? spotAt(drawn.current(), e.currentTarget.getBoundingClientRect(), e.clientX, e.clientY) : null);
    return {
      setDrag: (what: NpcMapDrag | null) => { drag.current = what; if (!what) words.current?.show(null); },
      zone: {
        onDragOver: (e: React.DragEvent) => {
          const at = drag.current && spot(e);
          if (!drag.current || !at) { words.current?.show(null); return; }
          e.preventDefault();
          words.current?.show({ x: e.clientX, y: e.clientY, words: drag.current.words(at.token !== null), onToken: at.token !== null });
        },
        onDragLeave: () => words.current?.show(null),
        onDrop: (e: React.DragEvent) => {
          const [what, at] = [drag.current, drag.current && spot(e)];
          words.current?.show(null);
          if (!what || !at) return;
          e.preventDefault();
          what.drop(at);
        },
      },
    };
  }, []);
  return { ...parts, drawn, words };
};
