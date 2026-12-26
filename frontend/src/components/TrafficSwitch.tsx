import { TRAFFIC_LEVELS, type TrafficLevel } from '../traffic/levels';

/** How many cars drive on the map, the GM's choice for everyone and saved with the map (2026-12-26). */
export function TrafficSwitch({ level = 'NORMAL', onChange }: { level?: TrafficLevel; onChange?: (level: TrafficLevel) => void }) {
  return (
    <div role="group" aria-label="TRAFFIC" style={{ marginTop: '10px' }}>
      <div style={{ fontSize: '0.7rem', opacity: 0.8 }}>TRAFFIC</div>
      <div style={{ display: 'flex', gap: '5px', marginTop: '4px' }}>
        {TRAFFIC_LEVELS.map(name => (
          <button key={name} type="button" className={`utility-btn ${level === name ? 'active' : ''}`} aria-pressed={level === name}
            style={{ flex: 1, padding: '5px 2px' }} onClick={() => onChange?.(name)}>{name}</button>
        ))}
      </div>
    </div>
  );
}
