import React from 'react';
import type { Definition } from '../sheets/systemsApi';
import { increaseGroups, increaseWords, LIMITS, type Increase } from '../sheets/choices';
import { HINTS } from '../sheets/builderHelp';
import { FieldName } from './HelpHint';
import { IncreaseMore } from './IncreaseMore';

// An INCREASE's rows (7d6a), shared by a feature's form on CHOICES (FeaturesEditor) and an improvement's on LEVELS (8L2a,
// ImprovementsSection): POINTS with AT MOST ON ONE, FROM a group of stats, STOPS AT with the increase in words. Each a name
// beside its box, for the grid they sit in.

const small: React.CSSProperties = { fontSize: 10, letterSpacing: 2, opacity: 0.75 };
const why: React.CSSProperties = { fontSize: 12, lineHeight: 1.45, opacity: 0.85, margin: 0 };
const row: React.CSSProperties = { display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' };

/** Whole numbers only: a box left empty, or typed past a limit, keeps what it had or its limit. */
const whole = (v: string) => { const n = Math.trunc(Number(v)); return v.trim() && Number.isFinite(n) ? n : null; };

export function IncreaseRows({ definition, inc, onChange, idOf, input }: {
  definition: Definition; inc: Increase; onChange: (next: Increase) => void; idOf: (part: string) => string; input: React.CSSProperties;
}) {
  const groups = increaseGroups(definition);
  return (
    <>
      <FieldName beside htmlFor={idOf('points')} hint={HINTS['choices.increasePoints']} style={small}>POINTS</FieldName>
      <span style={row}>
        <input id={idOf('points')} type="number" min={1} max={LIMITS.increase} step={1} value={inc.points} style={{ ...input, width: 64 }}
          onChange={(e) => { const n = whole(e.target.value); if (n !== null) onChange({ ...inc, points: n }); }} />
        <label htmlFor={idOf('most')} style={small}>AT MOST ON ONE</label>
        <input id={idOf('most')} type="number" min={1} max={inc.points} step={1} value={inc.most ?? inc.points} style={{ ...input, width: 64 }}
          onChange={(e) => { const n = whole(e.target.value); if (n !== null) onChange({ ...inc, most: n }); }} />
      </span>
      <FieldName beside htmlFor={idOf('stats')} hint={HINTS['choices.increaseStats']} style={small}>FROM</FieldName>
      <select id={idOf('stats')} value={inc.stats ?? ''} style={{ ...input, justifySelf: 'start' }}
        onChange={(e) => onChange({ ...inc, stats: e.target.value, not: undefined })}>
        <option value="">ANY STAT</option>
        {inc.stats && !groups.some((g) => g.id === inc.stats) && <option value={inc.stats}>{inc.stats}</option>}
        {groups.map((g) => <option key={g.id} value={g.id}>{g.label}</option>)}
      </select>
      <IncreaseMore definition={definition} inc={inc} onChange={onChange} input={input} />
      <FieldName beside htmlFor={idOf('cap')} hint={HINTS['choices.increaseCap']} style={small}>STOPS AT</FieldName>
      <span style={row}>
        <input id={idOf('cap')} type="number" min={-LIMITS.cap} max={LIMITS.cap} step={1} value={inc.cap ?? ''} placeholder="NO LIMIT" style={{ ...input, width: 90 }}
          onChange={(e) => { const n = whole(e.target.value); onChange({ ...inc, cap: n ?? undefined }); }} />
        <span style={{ ...why, fontSize: 11 }} aria-label="The increase in words">{increaseWords(definition, inc)}</span>
      </span>
    </>
  );
}
