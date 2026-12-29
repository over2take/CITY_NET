import type { CustomFieldRoll } from '../sheets/types';
import { costOf, isPicked, type Picked } from '../sheets/rollChanges';

// The changes offered beside a HIT (approved mockup docs/mockups/spells-attacks-rerolls.html, part 9): small buttons, one lit or none of
// those keeping dice; HIT still rolls at once, with whichever is lit. In a game whose roll is ROLLED BY HIT.

export function HitChanges({ name, changes, data, picked, onPress }: {
  /** The line, for a screen reader. */
  name: string;
  changes: CustomFieldRoll['changes'];
  data: Record<string, unknown>;
  picked: Picked;
  onPress: (id: string) => void;
}) {
  return (
    <span role="group" aria-label={`How ${name} rolls`} style={{ display: 'inline-flex', flexDirection: 'column', gap: '2px', alignItems: 'stretch' }}>
      {changes.map((c) => {
        const on = isPicked(picked, c.id);
        const cost = c.cost ? costOf(c.cost, data) : null;
        const off = !!cost && !cost.can && !on;
        return (
          <button key={c.id} type="button" aria-pressed={on} disabled={off} onClick={() => onPress(c.id)}
            title={cost ? cost.words : on ? 'On for the next roll' : 'Roll the next one with it'}
            style={{ background: on ? 'var(--green)' : 'none', color: on ? 'var(--black)' : off ? 'var(--danger)' : 'var(--green)', border: `1px solid ${off ? 'var(--danger)' : on ? 'var(--green)' : 'var(--dark-green)'}`,
              fontFamily: 'inherit', fontSize: '0.5rem', letterSpacing: '1px', lineHeight: 1.4, padding: '0 5px', whiteSpace: 'nowrap', cursor: off ? 'not-allowed' : 'pointer', opacity: off ? 0.6 : 1 }}>
            {c.label.toUpperCase()}{cost ? ` · ${c.cost!.adds ? '+' : '−'}${c.cost!.amount}` : ''}
          </button>
        );
      })}
    </span>
  );
}
