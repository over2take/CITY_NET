import type { SignRules } from '../modules/signs/generated/placeSigns';

interface RowProps { name: string; now: string; picks: [value: string, label: string][]; onPick: (value: string) => void }
/** A setting with a button for each of its choices, the one it is on pressed. */
function Row({ name, now, picks, onPick }: RowProps) {
  return (
    <div role="group" aria-label={name} style={{ marginTop: '6px' }}>
      <div style={{ fontSize: '0.7rem', opacity: 0.8 }}>{name}</div>
      <div style={{ display: 'flex', gap: '5px', marginTop: '4px' }}>
        {picks.map(([value, label]) => (
          <button key={value} type="button" className={`utility-btn ${now === value ? 'active' : ''}`} aria-pressed={now === value}
            style={{ flex: 1, padding: '5px 2px' }} onClick={() => onPick(value)}>{label}</button>
        ))}
      </div>
    </div>
  );
}
/** One that is ON or OFF, and ON until a GM says otherwise. */
export function OnOff({ name, on = true, onPick }: { name: string; on?: boolean; onPick?: (on: boolean) => void }) {
  return <Row name={name} now={on ? 'ON' : 'OFF'} picks={[['ON', 'ON'], ['OFF', 'OFF']]} onPick={to => onPick?.(to === 'ON')} />;
}

interface Props { banners?: SignRules['banners']; onBanners?: (banners: SignRules['banners']) => void; moving?: boolean; onMoving?: (moving: boolean) => void; lines?: boolean; onLines?: (lines: boolean) => void; /** Opens SIGN_ART.EXE. */ onArt?: () => void }
/** The switches under SIGN_DENSITY, the GM's choice for everyone (2026-12-26): how many tall buildings get a banner, whether any sign moves, and
 * whether some towers have lines of light. */
export function SignSwitches({ banners = 'SOME', onBanners, moving, onMoving, lines, onLines, onArt }: Props) {
  return (
    <>
      <Row name="BIG BANNERS" now={banners} picks={[['SOME', 'SOME'], ['ALL', 'EVERY TOWER']]} onPick={to => onBanners?.(to === 'ALL' ? 'ALL' : 'SOME')} />
      <OnOff name="MOVING SIGNS" on={moving} onPick={onMoving} />
      <OnOff name="LIGHT LINES" on={lines} onPick={onLines} />
      {onArt && <button type="button" className="utility-btn" style={{ width: '100%', marginTop: '8px' }} onClick={onArt}>SIGN_ART</button>}
    </>
  );
}
