import { useParts } from '../sheets/parts';
import { SHOW_HEALTH_BARS, SHOW_TOKEN_CONDITIONS, TOKEN_STYLE, healthBarsShown, photoTokens, tokenConditionsShown } from '../sheets/tableSwitches';
import type { GlobalSettings } from '../types';

/**
 * How tokens look, TOKEN_STYLE (approved mockup docs/mockups/photo-tokens.html), then what tokens have around them on the map, for the whole table, on the GAME tab (the user, 2026-12-22: "a GM setting to show them in the
 * dashboard, like sidewalks and signage"): TOKEN_HEALTH_BARS, none in a game whose tokens have no health, and TOKEN_CONDITIONS.
 */
export function TokenSwitches({ token, globalSettings, fetchGlobalSettings }: {
  token: string; globalSettings: GlobalSettings; fetchGlobalSettings: () => void;
}) {
  const healthOn = useParts(globalSettings?.game_system)('token_health');
  const set = async (key: string, value: string) => {
    await fetch('/api/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ key, value }),
    });
    fetchGlobalSettings();
  };
  const box = (key: string, label: string, on: boolean, title: string) => (
    <label title={title} style={{ display: 'flex', alignItems: 'center', gap: '4px', cursor: 'pointer', fontSize: '0.7rem' }}>
      <input type="checkbox" checked={on} onChange={(e) => set(key, e.target.checked ? '1' : '0')} />
      {label}
    </label>
  );
  return (
    <div style={{ marginTop: '10px', paddingTop: '10px', borderTop: '1px solid var(--green)', display: 'flex', flexDirection: 'column', gap: '6px' }}>
      <label title="How the whole table's tokens look, on the city map and battle maps. RHOMBUS: the spinning shapes. PHOTO: everyone's portrait on a ring in their token's color. Players crop theirs with CROP on their sheet and pick the ring under CHARACTER_CONTROLS; an NPC's are yours, under TOKEN on its sheet."
        style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.7rem' }}>
        TOKEN_STYLE
        <select aria-label="TOKEN_STYLE" value={photoTokens(globalSettings) ? 'photo' : 'rhombus'} onChange={(e) => set(TOKEN_STYLE, e.target.value)}
          style={{ background: 'var(--black)', color: 'var(--green)', border: '1px solid var(--green)', padding: '2px', fontFamily: 'inherit', cursor: 'pointer' }}>
          <option value="rhombus">RHOMBUS</option>
          <option value="photo">PHOTO</option>
        </select>
      </label>
      {healthOn && box(SHOW_HEALTH_BARS, 'TOKEN_HEALTH_BARS', healthBarsShown(globalSettings),
        'The health bar beside each token on the map. Off: nobody sees them, on the city map or a battle map; click a token for its HEALTH as before.')}
      {box(SHOW_TOKEN_CONDITIONS, 'TOKEN_CONDITIONS', tokenConditionsShown(globalSettings),
        'The condition icons above each token on the map. Off: nobody sees them, on the city map or a battle map; the conditions stay on, and click a token to see them as before.')}
    </div>
  );
}
