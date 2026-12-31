import { useEffect, useRef } from 'react';
import type { RampShapes, Ring } from '../hooks/useRampShapes';
import { SHAPE_HINT, SHAPES, type Wanted } from '../utils/rampShapes';
import type { Low } from '../utils/freeShapes';
import { inTheWay } from '../utils/saveShapes';

const WHERE: Record<Ring['kind'], string> = {
  street: 'IT PASSES OVER A STREET HERE.', end: 'A STREET ENDS AT IT HERE.', highway: 'TWO HIGHWAYS CROSS HERE.', gone: 'THE HIGHWAY OR THE STREET THESE RAMPS WERE FOR IS GONE.',
};
/** What passes under a CLOVERLEAF that brings its own roads. */
const UNDER: { low: Low; name: string }[] = [{ low: 'street', name: 'A STREET' }, { low: 'highway', name: 'A HIGHWAY' }];
const small = { fontSize: '0.65rem', opacity: 0.8, margin: '5px 0 0' } as const;

/** RAMPS TO THE STREET, in DRAW_ROADS: the ramps between a highway and what passes under it. Pick a ring on the map and then a shape, or a shape and then where it goes. */
export function RampShapesPanel({ shapes }: { shapes: RampShapes }) {
  const { rings, picked, held: carried, shaped, short, climbing, choose, move, remove, turn, cross, letGo } = shapes, held = carried?.shape ?? null, own = picked?.entry?.put ?? picked?.whole ?? null, free = carried && held !== 'AUTO' ? carried : own, at = picked && shaped?.at[picked.key];
  const now: Wanted | null = held ?? picked?.wants ?? null, crossing = rings.some(r => !r.entry && !r.whole), options: readonly Wanted[] = own ? SHAPES : picked ? ['NONE', ...(picked.shapes.length ? ['AUTO' as const] : []), ...[...picked.shapes].reverse()] : crossing ? ['AUTO', ...SHAPES] : SHAPES;
  const way = shaped ? inTheWay(shaped) : '', problem = shaped?.problem ?? (climbing ? 'NO RAMPS YET: IT CROSSES A STREET WHERE IT IS STILL CLIMBING. DRAW IT LONGER ON BOTH SIDES, OR SET A SHORTER RAMP_LENGTH.' : short && !shaped ? `TOO SHORT FOR RAMPS YET. THE HIGHWAY NEEDS ABOUT ${short}, OR A SHORTER RAMP_LENGTH.` : null);
  // The rest of the panel can have it out of sight.
  const section = useRef<HTMLElement>(null), key = picked?.key ?? held;
  useEffect(() => { if (key) section.current?.scrollIntoView?.({ block: 'nearest' }); }, [key]);
  return (
    <section ref={section} aria-label="RAMPS TO THE STREET" style={{ marginTop: '10px' }}>
      <label style={{ fontSize: '0.7rem', display: 'block' }}>RAMPS TO THE STREET</label>
      <p style={small}>{own ? 'THIS SHAPE HAS ROADS OF ITS OWN. MOVE AND REMOVE TAKE THEM TOO.' : picked ? WHERE[picked.kind]
        : held === 'AUTO' ? 'CLICK WHERE THE RAMPS GO. IT SNAPS TO THE NEAREST RING. ESC LETS GO.'
        : held ? `CLICK WHERE THE ${held} GOES: ${crossing ? 'A RING, OR ' : ''}ANYWHERE ON THE MAP. THERE IT BRINGS ITS OWN HIGHWAY AND STREET. R TURNS IT, ESC LETS GO. IT IS LARGE: ZOOM OUT FIRST.`
        : crossing ? 'CLICK A RING ON THE MAP, OR PICK A SHAPE AND CLICK WHERE IT GOES. IT NEEDS NO ROADS TO BE THERE.'
        : 'PICK A SHAPE AND CLICK WHERE IT GOES. IT BRINGS ITS OWN ROADS. WHERE A HIGHWAY YOU DRAW CROSSES A STREET, A RING SHOWS THAT IT CAN GO THERE TOO.'}</p>
      <div className="button-group" role="group" aria-label="RAMPS TO THE STREET" style={{ marginTop: '5px', display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)' }}>
        {options.map(shape => (
          <button key={shape} type="button" className={now === shape ? 'active' : ''} aria-pressed={now === shape} onClick={() => choose(shape)}>{shape}</button>
        ))}
      </div>
      {now && now !== 'NONE' && !at && <p style={small}>{SHAPE_HINT[now]}</p>}
      {free && (
        <>
          {now === 'CLOVERLEAF' && (
            <>
              <label style={{ fontSize: '0.7rem', display: 'block', marginTop: '10px' }}>IT PASSES OVER</label>
              <div className="button-group" role="group" aria-label="IT PASSES OVER" style={{ marginTop: '5px' }}>
                {UNDER.map(({ low, name }) => <button key={low} type="button" className={free.low === low ? 'active' : ''} aria-pressed={free.low === low} onClick={() => cross(low)}>{name}</button>)}
              </div>
            </>
          )}
          <label style={{ fontSize: '0.7rem', display: 'block', marginTop: '10px' }}>TURNED: {free.turn}°
            <input type="range" min="0" max="345" step="15" value={free.turn} onChange={e => turn(Number(e.target.value) - free.turn)} style={{ width: '100%' }} />
          </label>
        </>
      )}
      {picked && (
        <div className="button-group" style={{ marginTop: '5px' }}>
          {(own || (at?.shape ?? picked.stands) !== 'NONE') && <><button type="button" onClick={move}>MOVE</button><button type="button" onClick={remove}>REMOVE</button></>}
          <button type="button" onClick={letGo}>DONE</button>
        </div>
      )}
      <p role="status" aria-label="RAMPS TO THE STREET" style={{ fontSize: '0.7rem', margin: problem || way || at?.says ? '8px 0 0' : 0, color: problem || way ? 'var(--warning)' : 'var(--cyan)' }}>
        {problem ?? (way ? `${way} IN THE WAY. GENERATE ASKS BEFORE IT REMOVES ANYTHING, AND ONE UNDO BRINGS IT ALL BACK.` : at?.says)}
      </p>
    </section>
  );
}
