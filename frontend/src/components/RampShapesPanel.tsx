import { useEffect, useRef } from 'react';
import type { RampShapes, Ring } from '../hooks/useRampShapes';
import { SHAPE_HINT, SHAPES, type Wanted } from '../utils/rampShapes';
import { inTheWay } from '../utils/saveShapes';

const WHERE: Record<Ring['kind'], string> = {
  street: 'IT PASSES OVER A STREET HERE.', end: 'A STREET ENDS AT IT HERE.', highway: 'TWO HIGHWAYS CROSS HERE.', gone: 'THE HIGHWAY OR THE STREET THESE RAMPS WERE FOR IS GONE.',
};
const small = { fontSize: '0.65rem', opacity: 0.8, margin: '5px 0 0' } as const;

/** RAMPS TO THE STREET, in DRAW_ROADS: the ramps between a highway and what passes under it. Pick a ring on the map and then a shape, or a shape and then where it goes. */
export function RampShapesPanel({ shapes }: { shapes: RampShapes }) {
  const { rings, picked, held, shaped, short, climbing, choose, move, letGo } = shapes, at = picked && shaped?.at[picked.key];
  const now: Wanted | null = held ?? picked?.wants ?? null, options: readonly Wanted[] = picked ? ['NONE', ...(picked.shapes.length ? ['AUTO' as const] : []), ...[...picked.shapes].reverse()] : ['AUTO', ...SHAPES];
  const way = shaped ? inTheWay(shaped) : '', problem = shaped?.problem ?? (climbing ? 'NO RAMPS YET: IT CROSSES A STREET WHERE IT IS STILL CLIMBING. DRAW IT LONGER ON BOTH SIDES, OR SET A SHORTER RAMP_LENGTH.' : short && !shaped ? `TOO SHORT FOR RAMPS YET. THE HIGHWAY NEEDS ABOUT ${short}, OR A SHORTER RAMP_LENGTH.` : null);
  // The rest of the panel can have it out of sight.
  const section = useRef<HTMLElement>(null), key = picked?.key;
  useEffect(() => { if (key) section.current?.scrollIntoView?.({ block: 'nearest' }); }, [key]);
  return (
    <section ref={section} aria-label="RAMPS TO THE STREET" style={{ marginTop: '10px' }}>
      <label style={{ fontSize: '0.7rem', display: 'block' }}>RAMPS TO THE STREET</label>
      {!rings.length ? <p style={small}>DRAW A HIGHWAY OVER A STREET AND A RING SHOWS WHERE THEY CROSS. THERE IT CAN HAVE RAMPS DOWN TO THE STREET, WITH ENOUGH HIGHWAY ON BOTH SIDES. ZOOM OUT FIRST.</p> : (
        <>
          <p style={small}>{picked ? WHERE[picked.kind] : held ? `CLICK WHERE ${held === 'AUTO' ? 'THE RAMPS GO' : `THE ${held} GOES`}. IT SNAPS TO THE NEAREST RING. ESC LETS GO.` : 'CLICK A RING ON THE MAP, OR PICK A SHAPE AND CLICK WHERE IT GOES.'}</p>
          <div className="button-group" role="group" aria-label="RAMPS TO THE STREET" style={{ marginTop: '5px', display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)' }}>
            {options.map(shape => (
              <button key={shape} type="button" className={now === shape ? 'active' : ''} aria-pressed={now === shape} onClick={() => choose(shape)}>{shape}</button>
            ))}
          </div>
          {now && now !== 'NONE' && !at && <p style={small}>{SHAPE_HINT[now]}</p>}
          {picked && (
            <div className="button-group" style={{ marginTop: '5px' }}>
              {(at?.shape ?? picked.stands) !== 'NONE' && <><button type="button" onClick={move}>MOVE</button><button type="button" onClick={() => choose('NONE')}>REMOVE</button></>}
              <button type="button" onClick={letGo}>DONE</button>
            </div>
          )}
        </>
      )}
      <p role="status" aria-label="RAMPS TO THE STREET" style={{ fontSize: '0.7rem', margin: problem || way || at?.says ? '8px 0 0' : 0, color: problem || way ? 'var(--warning)' : 'var(--cyan)' }}>
        {problem ?? (way ? `${way} IN THE WAY. GENERATE ASKS BEFORE IT REMOVES ANYTHING, AND ONE UNDO BRINGS IT ALL BACK.` : at?.says)}
      </p>
    </section>
  );
}
