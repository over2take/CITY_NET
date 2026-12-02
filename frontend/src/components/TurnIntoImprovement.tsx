import React, { useState } from 'react';
import type { Definition } from '../sheets/systemsApi';
import { copiesOf, copiesWords, withTurnedIntoImprovement } from '../sheets/improvements';

// TURN INTO AN IMPROVEMENT (8L4; approved mockup docs/mockups/feature-at-levels.html, section 2B): at the foot of a class's
// feature with an INCREASE. It finds every copy of the same name and increase in every class and says what it will do first:
// one improvement on LEVELS, ON EACH CLASS at those levels, the copies gone; characters keep what they spent and picked, as
// each copy's id is kept for its class and level. Copies that differ are left as they are, and named with why.

const why: React.CSSProperties = { fontSize: 12, lineHeight: 1.45, opacity: 0.85, margin: 0 };
const btn: React.CSSProperties = { fontFamily: 'monospace', fontSize: 11, letterSpacing: 1, padding: '4px 9px' };
const row: React.CSSProperties = { display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' };

export function TurnIntoImprovement({ definition, edit, featureId, name }: { definition: Definition; edit: (next: Definition) => void; featureId: string; name: string }) {
  const [asking, setAsking] = useState(false);
  const found = copiesOf(definition, featureId);
  if (!found) return null;
  if (!asking) return <button type="button" className="utility-btn" style={btn} onClick={() => setAsking(true)}>TURN INTO AN IMPROVEMENT</button>;
  const { turned, left } = found;
  const made = withTurnedIntoImprovement(definition, featureId);
  return (
    <div role="group" aria-label={`Turn ${name} into an improvement`} style={{ display: 'flex', flexDirection: 'column', gap: 6, border: '1px solid var(--warning)', padding: '6px 8px', flexBasis: '100%' }}>
      <span style={{ ...why, color: 'var(--cyan)', opacity: 1 }}>
        {turned.length} {turned.length === 1 ? 'copy' : 'copies'} of {name}, the same increase: {copiesWords(turned)}.
      </span>
      <span style={why}>
        They become one improvement on LEVELS, ON EACH CLASS at those levels, and the copies go. Characters who have them keep every point
        spent and every feat picked: nothing on their sheets changes.
      </span>
      {left.length > 0 && (
        <span style={{ ...why, color: 'var(--warning)', opacity: 1 }}>
          Left as they are: {left.map((l) => `${l.name} ${l.at} (${l.why})`).join(' · ')}.
        </span>
      )}
      {!made && <span style={{ ...why, color: 'var(--warning)', opacity: 1 }}>LEVELS has as many improvements as it holds: delete one there first.</span>}
      <span style={row}>
        <button type="button" className="utility-btn" style={btn} disabled={!made} onClick={() => { if (made) edit(made.definition); }}>TURN THEM</button>
        <button type="button" className="utility-btn" style={btn} onClick={() => setAsking(false)}>KEEP AS THEY ARE</button>
      </span>
    </div>
  );
}
