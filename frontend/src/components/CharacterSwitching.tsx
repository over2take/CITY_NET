import { CHARACTER_SWITCHING, SWITCHING_CHOICES, switchingOf } from '../sheets/tableSwitches';
import type { GlobalSettings } from '../types';

/**
 * PLAYERS MAKE AND SWITCH CHARACTERS on the GAME tab (Phase 9; approved mockup docs/mockups/dead-characters.html, 2026-12-22): any
 * time, once the one they play is dead, or only the GM. Kept for the table, whatever game it plays.
 */
export function CharacterSwitching({ token, globalSettings, fetchGlobalSettings }: {
  token: string; globalSettings: GlobalSettings; fetchGlobalSettings: () => void;
}) {
  const now = switchingOf(globalSettings);
  const set = async (value: string) => {
    await fetch('/api/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ key: CHARACTER_SWITCHING, value }),
    });
    fetchGlobalSettings();
  };
  return (
    <div style={{ marginTop: '10px', paddingTop: '10px', borderTop: '1px solid var(--green)', fontSize: '0.7rem' }}>
      <label style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
        PLAYERS_SWITCH_CHARACTERS
        <select value={now.value} onChange={(e) => set(e.target.value)} style={{ background: 'var(--black)', color: 'var(--green)', border: '1px solid var(--green)', padding: '4px', fontFamily: 'inherit' }}>
          {SWITCHING_CHOICES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
        </select>
      </label>
      <div style={{ fontSize: '0.6rem', opacity: 0.7, marginTop: '4px', lineHeight: 1.5 }}>{now.means} Never during a fight, but you can.</div>
    </div>
  );
}
