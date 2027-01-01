import React, { useMemo, useState } from 'react';
import { SheetRenderer } from './SheetRenderer';
import { templateFromRender, type CustomRender, type CustomRenderSheet } from '../sheets/customTemplates';
import type { Definition, systemsApi } from '../sheets/systemsApi';
import { formulaList } from '../sheets/statsRules';
import { othersSee } from '../sheets/publicLines';
import { asLocation, sampleCharacter } from '../sheets/tryIt';
import { armorFieldOf, gameConditionsOf, pretendToken, shownData } from '../sheets/trySheet';
import type { Armor, SheetVitals } from '../sheets/vitals';
import { ADJUST_KEY, sheetDefenseOf, withArmorTyped, withDefenseShown } from '../sheets/sheetDefense';
import type { HealthView } from '../hooks/useHealthView';
import { WORKED_KEY } from '../sheets/choicesShown';
import { usePreviewVitals } from '../hooks/usePreviewVitals';
import { ModelHealthEditor, type SendHealth } from './HealthModelPanels';

// The CHARACTER SHEET page's preview (4b3d2): the sheet as the game draws it, by the game's own
// SheetRenderer, seen as its owner or as the GM, and what everyone else gets: the lines of the
// character's ID.EXE INFO (decided with the user 2026-10-07: a custom system shows its name and
// every EVERYONE field there, 4b3e). Values are a made-up character: the SAMPLE values from STATS &
// RULES and the formulas worked out from them. Typing in it tries the sheet out; nothing is saved.
// Drawn from the draft's whole render copy (2026-12-22, the user: it was "not reflecting the real character sheet"), so it has what
// the game's sheet has: the ACTIONS tab, lists, items and rests, and on a character's the health box under the portrait's bars
// (hooks/usePreviewVitals.ts). A roll, a pick or a rest is TRY IT's to play: pressed here, it says so.

type View = 'owner' | 'gm' | 'others';

const small: React.CSSProperties = { fontSize: 10, letterSpacing: 2, opacity: 0.75 };
const why: React.CSSProperties = { fontSize: 12, lineHeight: 1.45, opacity: 0.85 };
const segBtn = (on: boolean): React.CSSProperties => ({
  background: on ? 'var(--green)' : 'none', color: on ? 'var(--black)' : 'var(--green)', border: 0, fontFamily: 'monospace', fontSize: 11, padding: '4px 9px', cursor: 'pointer',
});

/** The name a made-up character gets. */
export const SAMPLE_NAME = 'Sample character';

interface Props {
  definition: Definition;
  /** The sheet as the server draws it (its own or the starter, without parts that are off). */
  sheet: CustomRenderSheet;
  /** The rest of what a sheet is drawn from (POST /api/systems/preview-render): items, lists, moves, rests. Null till it comes. */
  render?: Record<string, unknown> | null;
  api?: ReturnType<typeof systemsApi>;
  /** Formulas worked out from the sample character. */
  values: Record<string, number>;
  /** Stress, sanity and the like, where each starts for the sample character. */
  gauges?: Record<string, { current: number; most: number }>;
  /** An NPC's stat block: only the GM ever sees it, so there is no one else to show it as. */
  gmOnly?: boolean;
}

export function SheetPreview({ definition, sheet, render = null, api, values, gauges, gmOnly = false }: Props) {
  const [chosen, setView] = useState<View>('owner');
  const view: View = gmOnly ? 'gm' : chosen;
  const [tried, setTried] = useState<Record<string, unknown>>({});

  /** Its armor class typed in the box; a sheet field linked to it holds the melee one. */
  const [armor, setArmor] = useState<Armor | null>(null);

  const [elsewhere, setElsewhere] = useState(false);
  const health = usePreviewVitals(definition, api, !gmOnly);

  const template = useMemo(() => templateFromRender({
    ...render,
    id: 'sys_0000000000000000',
    name: definition.name,
    derived: formulaList(definition).map((f) => f.id),
    sheet,
  } as unknown as CustomRender), [definition, sheet, render]);

  const typed: Record<string, unknown> = withDefenseShown(definition, { ...sampleCharacter(definition), ...values, ...tried, ...(gauges ? { [WORKED_KEY]: { gauges } } : {}) });
  // An NPC's window has no health box, and its HP stays as it was here.
  const data = gmOnly ? typed : shownData(typed, health.token, health.sheet);
  const armorField = armorFieldOf(template);
  const healthView = health.health ? ({ location_id: -1, ...health.health.full } as unknown as HealthView) : null;
  const vitals: SheetVitals | undefined = gmOnly || !render ? undefined : {
    token: pretendToken(health.token, health.conditions, template, data, null, armor), owner: '', system: template.id, authToken: '', socket: null, reload: () => {},
    pretend: {
      view: healthView, send: health.send, conditions: gameConditionsOf(definition), setConditions: health.putOn,
      setArmor: (next) => {
        // The sheet's own (2026-12-28): the difference kept.
        if (sheetDefenseOf(typed)) { setTried((t) => ({ ...t, [ADJUST_KEY]: withArmorTyped(typed, next)[ADJUST_KEY] })); return; }
        if (!next) return;
        setArmor(next);
        if (armorField) setTried((t) => ({ ...t, [armorField]: next.melee }));
      },
      details: healthView && healthView.model !== 'pool' && healthView.model !== 'none'
        ? <ModelHealthEditor view={healthView} target={asLocation(health.token) as never} send={health.change as SendHealth} gm />
        : <span style={{ ...why, fontSize: 11 }}>At the table, the HEALTH window&apos;s details open here.</span>,
    },
  };
  const playIt = () => setElsewhere(true);
  // Typed on its own field, one armor class again, as at the table.
  const typeField = (id: string, value: unknown) => { if (id === armorField) setArmor(null); setTried((t) => ({ ...t, [id]: value })); };

  return (
    <div data-testid="sheet-preview" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {gmOnly ? <span style={small}>AS THE GM SEES IT</span> : (
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <span style={small}>SEEN BY</span>
          <span role="group" aria-label="Seen by" style={{ display: 'inline-flex', border: '1px solid var(--green)' }}>
            {([['owner', 'ITS OWNER'], ['gm', 'THE GM'], ['others', 'EVERYONE ELSE']] as const).map(([id, label]) => (
              <button key={id} type="button" style={segBtn(view === id)} aria-pressed={view === id} data-browse onClick={() => setView(id)}>{label}</button>
            ))}
          </span>
        </div>
      )}
      {view === 'others' ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <p style={{ ...why, margin: 0 }}>Other players and spectators, in ID.EXE&apos;s INFO when they open this character&apos;s token. Everything else stays with the owner and the GM.</p>
          <div data-testid="others-see" style={{ border: '1px solid var(--green)', padding: '8px 10px', fontSize: 12, display: 'flex', flexDirection: 'column', gap: 3 }}>
            {othersSee(sheet, data).map((line) => (
              <div key={line.label} style={{ display: 'flex', gap: 10 }}>
                <span style={{ ...small, minWidth: 90 }}>{line.label.toUpperCase()}</span>
                <span style={{ color: 'var(--green)' }}>{line.value}</span>
              </div>
            ))}
          </div>
          {othersSee(sheet, data).length <= 1 && <p style={{ ...why, fontSize: 11, margin: 0 }}>Only the name. Set a field&apos;s WHO SEES IT to EVERYONE to show it here.</p>}
        </div>
      ) : (
        <>
          <p style={{ ...why, margin: 0, fontSize: 11 }}>
            {view === 'gm' ? 'The GM changes everything but worked-out values.' : 'Fields only the GM changes are locked for the owner.'} A made-up character: type to try it out, nothing is saved.
          </p>
          {elsewhere && <p role="status" aria-label="Played on TRY IT" style={{ ...why, margin: 0, fontSize: 11, color: 'var(--cyan)' }}>This page shows the layout. Rolls, picks and rests are played on TRY IT.</p>}
          <div style={{ border: '1px solid var(--dark-green)', maxWidth: 620 }}>
            <SheetRenderer key={view} template={template} data={data as never} gm={view === 'gm'} npc={gmOnly} vitals={vitals} onRoll={playIt} onChoices={playIt} onRestTake={playIt}
              onFieldChange={typeField} />
          </div>
        </>
      )}
    </div>
  );
}
