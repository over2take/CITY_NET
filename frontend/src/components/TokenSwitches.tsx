import { useParts } from '../sheets/parts';
import { SHOW_HEALTH_BARS, SHOW_TOKEN_CONDITIONS, healthBarsShown, tokenConditionsShown } from '../sheets/tableSwitches';
import type { GlobalSettings } from '../types';

/**
 * What tokens have around them on the map, for the whole table, on the GAME tab (the user, 2026-12-22: "a GM setting to show them in the
 * dashboard, like sidewalks and signage"): TOKEN_HEALTH_BARS, none in a game whose tokens have no health, and TOKEN_CONDITIONS.
 */
export function TokenSwitches({ token, globalSettings, fetchGlobalSettings }: {
  token: string; globalSettings: GlobalSettings; fetchGlobalSettings: () => void;
}) {
  const healthOn = useParts(globalSettings?.game_system)('token_health');
  const set = async (key: string, on: boolean) => {
    await fetch('/api/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ key, value: on ? '1' : '0' }),
    });
    fetchGlobalSettings();
  };
  const box = (key: string, label: string, on: boolean, title: string) => (
    <label title={title} style={{ display: 'flex', alignItems: 'center', gap: '4px', cursor: 'pointer', fontSize: '0.7rem' }}>
      <input type="checkbox" checked={on} onChange={(e) => set(key, e.target.checked)} />
      {label}
    </label>
  );
  return (
    <div style={{ marginTop: '10px', paddingTop: '10px', borderTop: '1px solid var(--green)', display: 'flex', flexDirection: 'column', gap: '6px' }}>
      {healthOn && box(SHOW_HEALTH_BARS, 'TOKEN_HEALTH_BARS', healthBarsShown(globalSettings),
        'The health bar beside each token on the map. Off: nobody sees them, on the city map or a battle map; click a token for its HEALTH as before.')}
      {box(SHOW_TOKEN_CONDITIONS, 'TOKEN_CONDITIONS', tokenConditionsShown(globalSettings),
        'The condition icons above each token on the map. Off: nobody sees them, on the city map or a battle map; the conditions stay on, and click a token to see them as before.')}
    </div>
  );
}
