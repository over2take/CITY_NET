import type { ReactNode } from 'react';
import { HelpHint } from './HelpHint';
import { CITY_SETTING_HELP, type CitySetting } from '../utils/cityMenu';

/** One setting of CITY_GENERATOR, with its words behind the ?. */
export const SettingRow = (props: Omit<MenuRowProps, 'help'> & { name: CitySetting }) => <MenuRow {...props} help={CITY_SETTING_HELP[props.name]} />;

interface MenuRowProps {
  name: string;
  /** What the ? says; none, no ?. */
  help?: string;
  /** The choice under the name, as wide as the panel. */
  tall?: boolean;
  /** One field, which has the setting's name itself. */
  field?: boolean;
  /** What is picked behind the cog, in a few words. */
  note?: string;
  more?: ReactNode; open?: boolean; onOpen?: () => void;
  children?: ReactNode;
}

/** One setting: its name and ? on the left, a cog where there is more to set, and the choice on the right. What the cog holds opens under it. */
export function MenuRow({ name, help, tall, field, note, more, open = false, onOpen, children }: MenuRowProps) {
  return <>
    <div className={`city-row${tall ? ' tall' : ''}`} {...(field ? {} : { role: 'group', 'aria-label': name })}>
      <span className="city-row-name">{name}{help && <HelpHint text={help} />}
        {more && (
          <button type="button" className="city-cog" aria-label={`Details of ${name}`} title="DETAILS" aria-expanded={open} onClick={onOpen}>
            <svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" fillRule="evenodd" aria-hidden="true"><path d={COG} /></svg>
          </button>
        )}
      </span>
      {children}
      {note && <small>{note}</small>}
    </div>
    {more && open && <div className="city-more">{more}</div>}
  </>;
}

/** Buttons side by side, one of them pressed. */
export function Choice<T extends string>({ of, value, onChange, disabled, className = '', says }: {
  of: readonly T[]; value: T; onChange: (to: T) => void; disabled?: boolean; className?: string;
  /** What to call each, when it isn't its own name. */
  says?: (to: T) => string;
}) {
  return (
    <span className={`city-choice ${className}`}>
      {of.map(to => <button key={to} type="button" aria-pressed={value === to} disabled={disabled} onClick={() => onChange(to)}>{says?.(to) ?? to}</button>)}
    </span>
  );
}

export function OnOffChoice({ on, onChange, disabled }: { on: boolean; onChange: (on: boolean) => void; disabled?: boolean }) {
  return <Choice of={['OFF', 'ON']} value={on ? 'ON' : 'OFF'} disabled={disabled} onChange={to => onChange(to === 'ON')} />;
}

const COG = 'M19.36 10.12L22.84 10.14L22.84 13.86L19.36 13.88L18.54 15.88L20.98 18.35L18.35 20.98L15.88 18.54L13.88 19.36L13.86 22.84L10.14 22.84L10.12 19.36L8.12 18.54L5.65 20.98L3.02 18.35L5.46 15.88L4.64 13.88L1.16 13.86L1.16 10.14L4.64 10.12L5.46 8.12L3.02 5.65L5.65 3.02L8.12 5.46L10.12 4.64L10.14 1.16L13.86 1.16L13.88 4.64L15.88 5.46L18.35 3.02L20.98 5.65L18.54 8.12ZM15.6 12a3.6 3.6 0 1 0-7.2 0a3.6 3.6 0 1 0 7.2 0Z';
