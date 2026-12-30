import { useTokenHealth } from '../sheets/parts';
import { SHOW_HEALTH_BARS, SHOW_TOKEN_CONDITIONS, TOKEN_STYLE, healthBarsShown, photoTokens, tokenConditionsShown } from '../sheets/tableSwitches';
import type { GlobalSettings } from '../types';
import { saveSetting } from '../utils/saveSetting';
import { Choice, MenuRow, OnOffChoice } from './CityMenuRow';

/**
 * How tokens look, TOKEN_STYLE (approved mockup docs/mockups/photo-tokens.html), then what tokens have around them on the map, for the whole table, on the GAME tab (the user, 2026-12-22: "a GM setting to show them in the
 * dashboard, like sidewalks and signage"): TOKEN_HEALTH_BARS, none in a game whose tokens have no health, and TOKEN_CONDITIONS.
 */
export function TokenSwitches({ token, globalSettings, fetchGlobalSettings }: {
  token: string; globalSettings: GlobalSettings; fetchGlobalSettings: () => void;
}) {
  const healthOn = useTokenHealth(globalSettings?.game_system);
  const set = (key: string, value: string) => { void saveSetting(token, key, value).then(() => fetchGlobalSettings()); };
  const onOff = (key: string, name: string, on: boolean, help: string) => (
    <MenuRow name={name} help={help}><OnOffChoice on={on} onChange={(to) => set(key, to ? '1' : '0')} /></MenuRow>
  );
  return (
    <div>
      <MenuRow name="TOKEN_STYLE" help="How the whole table's tokens look, on the city map and battle maps. RHOMBUS: the spinning shapes. PHOTO: everyone's portrait on a ring in their token's color. Players crop theirs with CROP on their sheet and pick the ring under CHARACTER_CONTROLS; an NPC's are yours, under TOKEN on its sheet.">
        <Choice of={['rhombus', 'photo']} value={photoTokens(globalSettings) ? 'photo' : 'rhombus'} says={(style) => style.toUpperCase()} onChange={(to) => set(TOKEN_STYLE, to)} />
      </MenuRow>
      {healthOn && onOff(SHOW_HEALTH_BARS, 'TOKEN_HEALTH_BARS', healthBarsShown(globalSettings),
        'The health bar beside each token on the map. OFF: nobody sees them, on the city map or a battle map; click a token for its HEALTH as before.')}
      {onOff(SHOW_TOKEN_CONDITIONS, 'TOKEN_CONDITIONS', tokenConditionsShown(globalSettings),
        'The condition icons above each token on the map. OFF: nobody sees them, on the city map or a battle map; the conditions stay on, and click a token to see them as before.')}
    </div>
  );
}
