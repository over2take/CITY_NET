import { useParts } from '../sheets/parts';
import { SHOW_HEALTH_BARS, healthBarsShown } from '../sheets/tableSwitches';
import type { GlobalSettings } from '../types';

/**
 * TOKEN_HEALTH_BARS on the GAME tab (the user, 2026-12-22: "a GM setting to show them in the dashboard, like sidewalks and signage"):
 * whether tokens have their health bars on the map, for the whole table. None in a game whose tokens have no health.
 */
export function HealthBarsSwitch({ token, globalSettings, fetchGlobalSettings }: {
  token: string; globalSettings: GlobalSettings; fetchGlobalSettings: () => void;
}) {
  const healthOn = useParts(globalSettings?.game_system)('token_health');
  if (!healthOn) return null;
  const set = async (on: boolean) => {
    await fetch('/api/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ key: SHOW_HEALTH_BARS, value: on ? '1' : '0' }),
    });
    fetchGlobalSettings();
  };
  return (
    <div style={{ marginTop: '10px', paddingTop: '10px', borderTop: '1px solid var(--green)' }}>
      <label
        title="The health bar beside each token on the map. Off: nobody sees them, on the city map or a battle map; click a token for its HEALTH as before."
        style={{ display: 'flex', alignItems: 'center', gap: '4px', cursor: 'pointer', fontSize: '0.7rem' }}
      >
        <input type="checkbox" checked={healthBarsShown(globalSettings)} onChange={(e) => set(e.target.checked)} />
        TOKEN_HEALTH_BARS
      </label>
    </div>
  );
}
