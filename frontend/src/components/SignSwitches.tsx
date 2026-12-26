import type { SignRules } from '../modules/signs/generated/placeSigns';

interface Props { banners?: SignRules['banners']; onBanners?: (banners: SignRules['banners']) => void; moving?: boolean; onMoving?: (moving: boolean) => void; glow?: boolean; onGlow?: (glow: boolean) => void; lines?: boolean; onLines?: (lines: boolean) => void; /** Opens SIGN_ART.EXE. */ onArt?: () => void }

/** The switches under SIGN_DENSITY, the GM's choice for everyone (2026-12-26): how many tall buildings get a banner, whether any sign moves,
 * whether some towers have lines of light, and whether signs throw light on the ground. */
export function SignSwitches({ banners = 'SOME', onBanners, moving = true, onMoving, glow = true, onGlow, lines = true, onLines, onArt }: Props) {
  const onOff = (name: string, on: boolean, pick?: (on: boolean) => void) => ({ name, now: on ? 'ON' : 'OFF', picks: [['ON', 'ON'], ['OFF', 'OFF']], pick: (to: string) => pick?.(to === 'ON') });
  const rows = [
    { name: 'BIG BANNERS', now: banners, picks: [['SOME', 'SOME'], ['ALL', 'EVERY TOWER']], pick: (to: string) => onBanners?.(to === 'ALL' ? 'ALL' : 'SOME') },
    onOff('MOVING SIGNS', moving, onMoving),
    onOff('LIGHT LINES', lines, onLines),
    onOff('GROUND GLOW', glow, onGlow),
  ];
  return <>{rows.map(({ name, now, picks, pick }) => (
    <div key={name} role="group" aria-label={name} style={{ marginTop: '6px' }}>
      <div style={{ fontSize: '0.7rem', opacity: 0.8 }}>{name}</div>
      <div style={{ display: 'flex', gap: '5px', marginTop: '4px' }}>
        {picks.map(([value, label]) => (
          <button key={value} type="button" className={`utility-btn ${now === value ? 'active' : ''}`} aria-pressed={now === value}
            style={{ flex: 1, padding: '5px 2px' }} onClick={() => pick(value)}>{label}</button>
        ))}
      </div>
    </div>
  ))}
  {onArt && <button type="button" className="utility-btn" style={{ width: '100%', marginTop: '8px' }} onClick={onArt}>SIGN_ART</button>}</>;
}
