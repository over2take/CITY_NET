import { useEffect } from 'react';
import { useThree } from '@react-three/fiber';
import { mapControls } from '../utils/cameraMoves';
import { RENDER_DISTANCES, type Reach, type RenderDistance } from '../utils/renderDistance';

/** SYSTEM_INFO's RENDER DISTANCE row, over MAP SLOW?, drawn as TEXT SIZE's is. */
export function RenderDistancePicker({ distance, onChange }: { distance: RenderDistance; onChange: (distance: RenderDistance) => void }) {
  return (
    <div style={{ marginBottom: '20px' }}>
      <span style={{ opacity: 0.6 }}>RENDER DISTANCE:</span><br />
      <select aria-label="Render distance" value={distance} onChange={(e) => onChange(e.target.value as RenderDistance)}
        style={{ background: 'transparent', color: 'var(--green)', border: '1px solid var(--green)', padding: '2px', outline: 'none', cursor: 'pointer', fontFamily: 'inherit' }}>
        {RENDER_DISTANCES.map((d) => <option key={d.id} value={d.id} style={{ background: 'var(--black)' }}>{d.label}</option>)}
      </select>
      <div style={{ opacity: 0.6, fontSize: '0.65rem', lineHeight: 1.5, marginTop: 4 }}>
        How far you see on the city map, and how far you can zoom out. Only for you, on this computer.
      </div>
    </div>
  );
}

/** The rest of what a RENDER DISTANCE does on the city map: the camera's own `far` and the controls' `maxDistance` are given to them. */
export function RenderDistanceLimit({ reach, background }: { reach: Reach; background: string }) {
  const controls = useThree((s) => s.controls);
  const raycaster = useThree((s) => s.raycaster);
  // Farther out than the new limit: brought back within it, or the map would be gone.
  useEffect(() => {
    const c = mapControls(controls);
    if (c && c.distance > reach.zoomOut) c.dollyTo(reach.zoomOut, true);
  }, [controls, reach]);
  // What isn't drawn can't be clicked either.
  useEffect(() => {
    Object.assign(raycaster, { far: reach.see });
    return () => { Object.assign(raycaster, { far: Infinity }); };
  }, [raycaster, reach]);
  return reach.fade ? <fog attach="fog" args={[background, reach.fade, reach.see]} /> : null;
}
