import { rampPicture } from '../utils/rampPicture';
import { SHAPES, type Shape } from '../utils/rampShapes';
import { RAMP_SAYS } from '../utils/cityMenu';

function Picture({ shape }: { shape: Shape }) {
  const { ends, ramps } = rampPicture(shape);
  return (
    <svg viewBox={`-88 ${ends ? -70 : -88} 176 176`} aria-hidden="true">
      <path d={`M0 ${ends ? 0 : -200}V200`} stroke="var(--dark-green)" strokeWidth="9" />
      <path d="M-200 0H200" stroke="var(--green)" strokeWidth="15" opacity=".75" />
      {ramps.map(points => <polyline key={points} points={points} fill="none" stroke="var(--cyan)" strokeWidth="5" />)}
    </svg>
  );
}

/** Behind the cog of OVERPASSES: the shapes the ramps of the city's highway may have. */
export function CityRampTicks({ shapes, onChange }: { shapes: readonly Shape[]; onChange: (shapes: Shape[]) => void }) {
  return <>
    <p className="city-hint">Ramps the highway may get, each where there is room for it.</p>
    {SHAPES.map(shape => (
      <label key={shape} className="city-tick city-ramp">
        <input type="checkbox" checked={shapes.includes(shape)}
          onChange={e => onChange(SHAPES.filter(s => (s === shape ? e.target.checked : shapes.includes(s))))} />
        <Picture shape={shape} />
        <span><strong>{shape}</strong> {RAMP_SAYS[shape]}</span>
      </label>
    ))}
  </>;
}
