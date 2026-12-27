import { GameFolder } from './GameFolder';

/** LIGHT_DENSITY, the GM's choice for everyone (2026-12-26): the share of the street lights there could be. */
export function LightSettings({ density = .5, onDensity }: { density?: number; onDensity?: (density: number) => void }) {
  const percent = Math.round(density * 100);
  return (
    <GameFolder id="lights" name="LIGHT SETTINGS">
      <label style={{ fontSize: '0.7rem' }}><span style={{ opacity: 0.8 }}>LIGHT_DENSITY: {percent}%</span>
        <input type="range" min="10" max="100" step="10" value={percent} onChange={e => onDensity?.(Number(e.target.value) / 100)} style={{ display: 'block', width: '100%', boxSizing: 'border-box', margin: '6px 0 0' }} />
      </label>
    </GameFolder>
  );
}
