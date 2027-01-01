import { useEffect, useState } from 'react';
import type { DirectorState, Location } from '../types';
import type { Bridge } from '../utils/bridges';
import { HeartMonitor, PersonSVG } from './HitPoints';
import { INJURY_ZONES } from './injuryZones';
import { bandOf } from './healthBands';
import { useParts, useTokenHealth } from '../sheets/parts';
import { useConditionList } from '../hooks/useConditionList';
import { parseOnToken, shownConditions } from '../sheets/tokenConditions';
import { ConditionIcon } from './ConditionIcon';

interface DiceEvent {
  id: string;
  userName: string;
  total: number;
  expression: string;
  breakdown: string;
  color: string;
}

// Broadcast HUD for the spectator window: scene title chyron, dice lower-third,
// optional cinematic letterbox. Pure DOM — sits on top of the Canvas.
/** The spectator window's connection: it only hears rolls. Methods, so socket.io's own fits. */
type OverlaySocket = { on(event: string, fn: (...args: unknown[]) => void): unknown; off(event: string, fn: (...args: unknown[]) => void): unknown } | null;

export function StreamerOverlay({ socket, directorState, selectedLocation: picked, bridge, battleMapLabel, gameSystem }: { socket: OverlaySocket; directorState: DirectorState; selectedLocation: Location | null; bridge?: Bridge; battleMapLabel?: string | null; gameSystem?: string }) {
  // No heart monitor or injury map where the game has token health off (3b6d).
  const healthOn = useParts(gameSystem)('token_health');
  // NO HEALTH: no monitor, but the conditions that stand for harm still show.
  const monitorOn = useTokenHealth(gameSystem);
  // The running game's conditions, for the names and icons of a token's (4e2b1).
  const gameConditions = useConditionList(gameSystem);
  const [diceEvents, setDiceEvents] = useState<DiceEvent[]>([]);
  /** What the card is about. A bridge has the same things to say as a building. */
  const selectedLocation = picked ?? (bridge ? { ...bridge.row, name: bridge.label, shape: 'bridge' } as Partial<Location> as Location : null);

  useEffect(() => {
    if (!socket) return;
    const onRoll = (heard: unknown) => {
      // Off the wire unchecked: read as what a roll carries.
      const data = heard as { userName: string; results: Record<string, number[]>; modifiers: number[]; color: string; total: number; quiet?: boolean };
      // A rest that rolled no dice is a line for the log, not a roll for the stream.
      if (data.quiet) return;
      // Delay matches the DiceTray rolling animation (5s) so the result isn't
      // spoiled on stream before the roller sees it themselves.
      setTimeout(() => {
        const parts = Object.entries(data.results || {})
          .filter(([, rolls]) => rolls.length > 0)
          .map(([sides, rolls]) => `${rolls.length}D${sides}`);
        const modTotal = (data.modifiers || []).reduce((a, b) => a + b, 0);
        let expression = parts.join(' + ');
        if (modTotal !== 0) expression += ` ${modTotal > 0 ? '+' : '−'} ${Math.abs(modTotal)}`;
        const breakdown = Object.values(data.results || {}).flat().join(' · ');

        const id = Math.random().toString(36).slice(2, 9);
        setDiceEvents(prev => [...prev.slice(-2), { id, userName: data.userName, total: data.total, expression, breakdown, color: data.color || '#00ff00' }]);
        setTimeout(() => setDiceEvents(prev => prev.filter(e => e.id !== id)), 8000);
      }, 5000);
    };
    socket.on('diceRollBroadcast', onRoll);
    return () => { socket.off('diceRollBroadcast', onRoll); };
  }, [socket]);

  return (
    <div style={{ position: 'fixed', inset: 0, pointerEvents: 'none', zIndex: 5000, fontFamily: 'monospace' }}>
      <style>{`
        @keyframes streamer-slide-in { from { transform: translateX(-110%); opacity: 0; } to { transform: translateX(0); opacity: 1; } }
        @keyframes streamer-chyron-in { from { transform: translateY(-150%); opacity: 0; } to { transform: translateY(0); opacity: 1; } }
      `}</style>

      {/* Cinematic letterbox */}
      {directorState.letterbox && (
        <>
          <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: '10vh', background: '#000' }} />
          <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: '10vh', background: '#000' }} />
        </>
      )}

      {/* Battle map floor designation */}
      {battleMapLabel && (
        <div style={{
          position: 'absolute', top: directorState.letterbox ? 'calc(10vh + 16px)' : '20px', left: '50%', transform: 'translateX(-50%)',
          animation: 'streamer-chyron-in 0.5s ease-out both',
          color: 'var(--green)', fontSize: '2em', fontWeight: 'bold',
          textShadow: 'var(--glow)', letterSpacing: '3px', textTransform: 'uppercase',
        }}>
          {battleMapLabel}
        </div>
      )}

      {/* Scene title chyron */}
      {directorState.sceneTitle && (
        <div style={{
          position: 'absolute', top: directorState.letterbox ? 'calc(10vh + 16px)' : '24px', left: '24px',
          animation: 'streamer-chyron-in 0.5s ease-out both',
          background: 'color-mix(in srgb, var(--black) 82%, transparent)', border: '1px solid var(--green)',
          borderLeft: '4px solid var(--green)', padding: '8px 18px',
          color: 'var(--green)', letterSpacing: '3px', fontSize: '15px',
          textTransform: 'uppercase', textShadow: 'var(--glow)',
        }}>
          {directorState.sceneTitle}
        </div>
      )}

      {/* Selected object info card — mirrors the admin's selection */}
      {selectedLocation && (() => {
        const isRhombus = ['rhombus', 'enemy_rhombus', 'friendly_rhombus'].includes(selectedLocation.shape);
        const title = selectedLocation.name
          || (selectedLocation.shape === 'enemy_rhombus' ? 'HOSTILE_NODE'
          : selectedLocation.shape === 'friendly_rhombus' ? 'FRIENDLY_NPC'
          : selectedLocation.shape === 'rhombus' ? 'TACTICAL_BEACON' : 'DATA_POINT');
        return (
          <div style={{
            position: 'absolute', top: directorState.letterbox ? 'calc(10vh + 16px)' : '24px', right: '24px',
            animation: 'streamer-chyron-in 0.4s ease-out both',
            width: '300px', border: '1px solid var(--green)', background: 'color-mix(in srgb, var(--black) 90%, transparent)',
            boxShadow: '0 0 15px color-mix(in srgb, var(--green) 25%, transparent)',
          }}>
            <div style={{ background: 'var(--green)', color: '#000', fontWeight: 'bold', padding: '6px 12px', fontSize: '13px', letterSpacing: '2px', textTransform: 'uppercase' }}>
              {title}
            </div>
            <div style={{ padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '12px' }}>
              <div>
                <span style={{ color: '#fff', fontWeight: 'bold', letterSpacing: '1px' }}>{isRhombus ? 'DATA_DESCRIPTION: ' : 'DESCRIPTION: '}</span>
                <span style={{ color: 'var(--green)' }}>{selectedLocation.description || 'NO_DATA'}</span>
              </div>
              {!isRhombus && (
                <div>
                  <span style={{ color: '#fff', fontWeight: 'bold', letterSpacing: '1px' }}>{selectedLocation.shape === 'bridge' ? "WHO'S HERE: " : 'RESIDENTS: '}</span>
                  <span style={{ color: 'var(--green)' }}>{selectedLocation.npcs || 'UNKNOWN'}</span>
                </div>
              )}
              {!isRhombus && selectedLocation.district_name && (
                <div>
                  <span style={{ color: '#fff', fontWeight: 'bold', letterSpacing: '1px' }}>DISTRICT: </span>
                  <span style={{ color: 'var(--green)' }}>{selectedLocation.district_name}</span>
                </div>
              )}
              {isRhombus && healthOn && (() => {
                const hpCurrent = selectedLocation.hp_current ?? 0;
                const hpMax = selectedLocation.hp_max ?? 0;
                const injuries: Record<string, boolean> = (() => {
                  try { return JSON.parse((selectedLocation as Location & { injuries?: string }).injuries || '{}'); } catch { return {}; }
                })();
                const hasInjuries = Object.values(injuries).some(Boolean);
                const shown = shownConditions(parseOnToken((selectedLocation as Location & { conditions?: string }).conditions), gameConditions);
                return (
                  <>
                    {monitorOn && (
                      <div style={{ borderTop: '1px solid #0a2a0a', paddingTop: '8px' }}>
                        <HeartMonitor band={bandOf(hpCurrent, hpMax)} />
                      </div>
                    )}
                    {/* Conditions by name, never rounds or modifiers (4e2b1; BLIND and BLEED among them now). */}
                    {shown.length > 0 && (
                      <div data-testid="overlay-conditions" style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', justifyContent: 'center' }}>
                        {shown.map(({ condition: c }) => (
                          <span key={c.id} style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: 'var(--danger)', border: '1px solid var(--danger)', padding: '1px 5px', fontSize: '10px', letterSpacing: '1px' }}>
                            <ConditionIcon icon={c.icon} drawn={c.drawn} size={11} />{c.short}
                          </span>
                        ))}
                      </div>
                    )}
                    {hasInjuries && (
                      <div style={{ borderTop: '1px solid #0a2a0a', paddingTop: '8px' }}>
                        <div style={{ fontSize: '9px', color: '#555', letterSpacing: '1px', textAlign: 'center', marginBottom: '6px' }}>INJURY_MAP</div>
                        <div style={{ display: 'flex', justifyContent: 'center' }}>
                          <div style={{ position: 'relative', width: '90px', height: '105px' }}>
                            <PersonSVG color='var(--green)' style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', opacity: 0.4, pointerEvents: 'none' }} />
                            {Object.keys(INJURY_ZONES).map(zone => (
                              <div key={zone} style={{
                                position: 'absolute',
                                background: injuries[zone] ? 'rgba(255,0,0,0.3)' : 'transparent',
                                border: injuries[zone] ? '1px solid rgba(255,50,50,0.7)' : '1px solid transparent',
                                borderRadius: '3px',
                                pointerEvents: 'none',
                                ...INJURY_ZONES[zone],
                              }} />
                            ))}
                          </div>
                        </div>
                      </div>
                    )}
                  </>
                );
              })()}
            </div>
          </div>
        );
      })()}

      {/* Dice lower-thirds */}
      <div style={{
        position: 'absolute', bottom: directorState.letterbox ? 'calc(10vh + 16px)' : '32px', left: '24px',
        display: 'flex', flexDirection: 'column', gap: '10px',
      }}>
        {diceEvents.map(e => (
          <div key={e.id} style={{
            animation: 'streamer-slide-in 0.4s cubic-bezier(0.22, 1, 0.36, 1) both',
            display: 'flex', alignItems: 'center', gap: '14px',
            background: 'color-mix(in srgb, var(--black) 85%, transparent)', border: `1px solid ${e.color}`,
            borderLeft: `4px solid ${e.color}`, padding: '10px 18px', minWidth: '260px',
          }}>
            <div style={{ fontSize: '30px', fontWeight: 'bold', color: e.color, textShadow: `0 0 10px ${e.color}` }}>
              {e.total}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
              <div style={{ color: '#fff', fontSize: '13px', letterSpacing: '2px', textTransform: 'uppercase' }}>{e.userName}</div>
              <div style={{ color: e.color, fontSize: '11px', letterSpacing: '1px', opacity: 0.9 }}>{e.expression}</div>
              {e.breakdown && <div style={{ color: '#888', fontSize: '10px', letterSpacing: '1px' }}>{e.breakdown}</div>}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
