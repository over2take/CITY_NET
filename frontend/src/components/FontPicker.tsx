import { fontsOffered } from '../sheets/userFonts';
import { SIZES } from '../sheets/textSize';
import { useComputerFonts } from '../hooks/useFont';

/**
 * SYSTEM_INFO's FONT row (approved mockup docs/mockups/user-fonts.html, 2026-12-18), under THEME: the app's own fonts, then ON THIS
 * COMPUTER the common ones this computer has (sheets/userFonts.ts). Drawn as THEME's row is.
 */
export function FontPicker({ font, onChange }: { font: string; onChange: (font: string) => void }) {
  const have = useComputerFonts();
  const offered = fontsOffered((f) => have.has(f.id), font);
  const own = offered.filter((o) => !o.font.computer);
  const computer = offered.filter((o) => o.font.computer);
  const option = ({ font: f, here }: { font: { id: string; label: string }; here: boolean }) => (
    <option key={f.id} value={f.id} style={{ background: 'var(--black)' }}>{here ? f.label : `${f.label} (NOT ON THIS COMPUTER)`}</option>
  );
  return (
    <div style={{ marginBottom: '20px' }}>
      <span style={{ opacity: 0.6 }}>FONT:</span><br />
      <select aria-label="Font" value={font} onChange={(e) => onChange(e.target.value)}
        style={{ background: 'transparent', color: 'var(--green)', border: '1px solid var(--green)', padding: '2px', outline: 'none', cursor: 'pointer', fontFamily: 'inherit', maxWidth: '100%' }}>
        {own.map(option)}
        {computer.length > 0 && <optgroup label="ON THIS COMPUTER">{computer.map(option)}</optgroup>}
      </select>
    </div>
  );
}

/** SYSTEM_INFO's TOKEN ANIMATION row (2026-12-27), under TEXT SIZE: off, tokens and their rings hold still, for this person alone. */
export function TokenAnimationPicker({ value, onChange }: { value: 'on' | 'off'; onChange: (value: 'on' | 'off') => void }) {
  return (
    <div style={{ marginBottom: '20px' }}>
      <span style={{ opacity: 0.6 }}>TOKEN ANIMATION:</span><br />
      <select aria-label="Token animation" value={value} onChange={(e) => onChange(e.target.value as 'on' | 'off')}
        style={{ background: 'transparent', color: 'var(--green)', border: '1px solid var(--green)', padding: '2px', outline: 'none', cursor: 'pointer', fontFamily: 'inherit' }}>
        <option value="on" style={{ background: 'var(--black)' }}>ON</option>
        <option value="off" style={{ background: 'var(--black)' }}>OFF</option>
      </select>
    </div>
  );
}

/** SYSTEM_INFO's TEXT SIZE row (2026-12-18), under FONT: five sizes, every window and the sidebar's panels grown by it. */
export function TextSizePicker({ size, onChange }: { size: string; onChange: (size: string) => void }) {
  return (
    <div style={{ marginBottom: '20px' }}>
      <span style={{ opacity: 0.6 }}>TEXT SIZE:</span><br />
      <select aria-label="Text size" value={size} onChange={(e) => onChange(e.target.value)}
        style={{ background: 'transparent', color: 'var(--green)', border: '1px solid var(--green)', padding: '2px', outline: 'none', cursor: 'pointer', fontFamily: 'inherit' }}>
        {SIZES.map((s) => <option key={s.id} value={s.id} style={{ background: 'var(--black)' }}>{s.label}</option>)}
      </select>
    </div>
  );
}
