import { CHARACTER_SWITCHING, SWITCHING_CHOICES, switchingOf } from '../sheets/tableSwitches';
import type { GlobalSettings } from '../types';
import { saveSetting } from '../utils/saveSetting';
import { Choice, MenuRow } from './CityMenuRow';

/**
 * PLAYERS MAKE AND SWITCH CHARACTERS on the GAME tab (Phase 9; approved mockup docs/mockups/dead-characters.html, 2026-12-22): any
 * time, once the one they play is dead, or only the GM. Kept for the table, whatever game it plays.
 */
export function CharacterSwitching({ token, globalSettings, fetchGlobalSettings }: {
  token: string; globalSettings: GlobalSettings; fetchGlobalSettings: () => void;
}) {
  const now = switchingOf(globalSettings);
  return (
    <MenuRow tall name="PLAYERS_SWITCH" note={`${now.means} Never during a fight, but you can.`}
      help="Who makes a new character, plays another of theirs or deletes one, from MY_CHARACTERS. For the whole table, whatever game it plays.">
      <Choice className="full" of={SWITCHING_CHOICES.map((c) => c.value)} value={now.value} says={(value) => SWITCHING_CHOICES.find((c) => c.value === value)!.label}
        onChange={(value) => { void saveSetting(token, CHARACTER_SWITCHING, value).then(() => fetchGlobalSettings()); }} />
    </MenuRow>
  );
}
