import { CyberwareSection } from './CyberwareSection';
import { useSectionFolds } from '../hooks/useSectionFolds';
import { InventorySection, type RowAction } from './InventorySection';
import { WordNumbersContext } from '../hooks/useReadWords';
import { ActionsTab } from './ActionsTab';
import { ACTIONS_TAB, hasActions, withActionsTab } from '../sheets/actionsTab';
import { CarryingBlock } from './CarryingBlock';
import { PharmaSection } from './PharmaSection';
import { consumable, takeDoseFromRow, hasPharma, activeDrugs } from '../sheets/cwnPharma';
import { readInventory } from '../sheets/inventory';
import { flowState } from '../sheets/newCharacterFlow';
import {
  hasSkillplugs, plugLevel as plugFor, loadable, loadFromRow,
  isLocked as plugsLocked, clearCrash, running as plugsRunning, unload as unloadPlug,
} from '../sheets/cwnSkillplugs';
import {
  sheetEffects, effectiveValue, describeSources,
  type SheetEffects, type FieldEffect,
} from '../sheets/cyberwareEffects';
import React, { useState, useEffect, useMemo } from 'react';
import type { SheetTemplate, SheetSection, SheetField, SheetData, SheetFieldValue } from '../sheets';
import type { RollPick } from '../sheets/types';
import { rolledFor, type GivenAsk, type RollGiven } from '../sheets/featureRolls';
import { RollChooser } from './RollChooser';
import { wordFor, asLabel } from '../sheets/words';
import { BracketPortrait } from './BracketPortrait';
import { xpProgress, describeXp } from '../sheets/cwnAdvancement';
import { carriedEnc, encState, describeEnc, encumberedMove } from '../sheets/cwnEncumbrance';
import {
  STASH_FIELD, readStash, writeStash, firstFreeRow, stashedToCarried,
  carriedToStashed, compactCarried, type StashedWeapon,
} from '../sheets/cwnWeaponStash';
import { ChoicesSection } from './ChoicesSection';
import { LevelRecord } from './LevelRecord';
import { XpMeterBar } from './XpMeterBar';
import { LevelUpReady } from './LevelUpReady';
import { RestSection } from './RestSection';
import { SpendSection } from './SpendSection';
import { ImproveMark } from './ImproveMark';
import { rollTotal } from '../sheets/rollTotals';
import { rolledStat } from '../sheets/quickRolls';
import { markStates } from '../sheets/improveShown';
import { withTempHp } from '../sheets/tempHp';
import { VitalsStrip } from './VitalsStrip';
import { LuckPoints } from './LuckPoints';
import { luckNowOf, spendsOn } from '../sheets/luckPoints';
import { GaugeBox } from './GaugeBox';
import { gaugesNowOf, type GaugeNow } from '../sheets/gaugeBox';
import { defenseOf, marksFor, MOST_BAR_SEGMENTS, type SheetVitals } from '../sheets/vitals';
import { sheetDefenseOf } from '../sheets/sheetDefense';
import { armorOn } from '../sheets/armorTakes';
import { parseOnToken } from '../sheets/tokenConditions';
import { joined, turnedOn, type AskHit } from '../sheets/rollChanges';
import { choiceEffects, effectsWorked, restSection, workedOn, WORKED_KEY, type ChoicesAction } from '../sheets/choicesShown';

function DiceIcon({ size = 14 }: { size?: number }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 80 80"
      width={size}
      height={size}
      style={{ display: 'inline-block', verticalAlign: 'middle', color: 'var(--green)', flexShrink: 0 }}
      aria-hidden="true"
    >
      <g fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="4">
        <path d="M12.657 39.284a8 8 0 0 1 0-11.314L23.97 16.657a8 8 0 0 1 11.314 0L46.598 27.97a8 8 0 0 1 0 11.314L35.284 50.598a8 8 0 0 1-11.314 0z" />
        <path d="M16.428 34.57a2.667 2.667 0 1 1 3.771-3.77a2.667 2.667 0 0 1-3.771 3.77M26.8 24.2a2.667 2.667 0 1 1 3.77-3.772a2.667 2.667 0 0 1-3.77 3.771m1.884 22.628a2.667 2.667 0 1 1 3.772-3.771a2.667 2.667 0 0 1-3.772 3.77m10.372-10.37a2.667 2.667 0 1 1 3.77-3.772a2.667 2.667 0 0 1-3.77 3.772m-1.56 11.931l-1.394 5.2a8 8 0 0 0 5.657 9.798l15.455 4.14a8 8 0 0 0 9.798-5.656l4.14-15.455a8 8 0 0 0-5.656-9.798l-15.455-4.141a8 8 0 0 0-1.22-.228" />
        <path d="M60.378 42.836a2.667 2.667 0 1 1 5.152 1.38a2.667 2.667 0 0 1-5.152-1.38M41.725 55.783a2.667 2.667 0 1 1 5.152 1.38a2.667 2.667 0 0 1-5.152-1.38" />
      </g>
    </svg>
  );
}

// Renders any game-system template. One renderer for every system - the
// template data decides what appears.
//
// Layout (matches the agreed style baseline):
//   [ identity header: bracket portrait / name / subtitle / HP bar / chips ]
//   [ scrollable sections for the active tab ]
//   [ bottom tab bar: STATS / SKILLS / GEAR / NOTES ]

export interface SheetRendererProps {
  template: SheetTemplate;
  data: SheetData;
  readOnly?: boolean;
  onFieldChange: (fieldId: string, value: SheetFieldValue) => void;
  portraitUrl?: string | null;
  /** Where CROP.EXE has the face in it. */
  portraitCrop?: string | null;
  /** Called with the selected File when the player wants to change their portrait. */
  onPortraitUpload?: (file: File) => void;
  /** Opens CROP.EXE on the portrait, for whoever may set it. */
  onCropPortrait?: () => void;
  /** In-app only: linked fields (token HP, bank cash) open their own window
   *  when clicked. Absent on the standalone tab - values still display live. */
  onOpenLink?: (source: NonNullable<SheetField['source']>) => void;
  /** Roll a rollable field. The server resolves the formula against the
   *  stored sheet - the client only names the field. luck = declared LUCK
   *  spend for this roll (armed on the sheet, consumed server-side). `pick` is a custom system's
   *  roll and changes, from the chooser (6b2b). */
  onRoll?: (fieldId: string, luck?: number, negateFumble?: boolean, pick?: RollPick) => void;
  /** House-rule gate: show the 1-LUCK fumble shield control. Off = a natural
   *  1 always fumbles and the button is hidden. */
  allowFumbleShield?: boolean;
  /** Which XP column the table advances on - the cwn_slow_advancement house rule. The
   *  whole table uses one, so it arrives as a setting rather than off the sheet. */
  xpRate?: 'fast' | 'slow';
  /** Whether the cwn_encumbrance house rule is on. Off, what you carry is counted and
   *  shown but costs you nothing; on, it comes off your Move. */
  encumbranceEnforced?: boolean;
  /** CARRYING at the top of GEAR (8a6a): false where the table switched SHOW ENCUMBRANCE off (8a6b). */
  carryingShown?: boolean;
  /** Players change their gear's columns (G6b): false where the table switched PLAYERS CHANGE GEAR off; the GM always may. */
  playersChangeGear?: boolean;
  /** A section's header button was pressed. Sections declare the label; what it does is
   *  the surface's business — the renderer has no idea what a window is. */
  onSectionAction?: (sectionId: string) => void;
  /** Write several fields as one save. Needed wherever one control changes many
   *  values — separate saves race on the server and all but the last are lost. */
  onFieldsChange?: (fields: Record<string, string | number>) => void;
  /** Roll a death save (shown at 0 HP when the template defines deathSave).
   *  Server-resolved: 1d10 + tracked penalty vs the save stat. */
  onDeathSave?: () => void;
  /** Roll a stabilization check (shown at 0 HP when the template sets
   *  stabilize). Server-resolved: the clicking user's Heal check vs a DC
   *  that rises each failed round. */
  onStabilize?: () => void;
  /** Tabs hidden by house rules (e.g. CWN DELUXE while cwn_deluxe is off).
   *  Their sections are not rendered. */
  hiddenTabs?: string[];
  /** Cast a spell row (1-based index). Server-resolved: rolls the row's
   *  damage dice and spends its Effort cost off the stored sheet. */
  onCastSpell?: (index: number) => void;
  /** Roll an ability from an ability_list section (formula built client-side
   *  from the item's attr + die; values resolved server-side against the
   *  stored sheet so the server stays authoritative on attribute values). */
  onRollAbility?: (formula: string, label: string) => void;
  /** Roll Drain resistance for a spell and apply net Drain to stun_current.
   *  drainValue = numeric DV from the spell row; attr = resist attribute (WIL
   *  is always included server-side; this is the tradition secondary). */
  onResistDrain?: (drainValue: number, attr: string, label: string) => void;
  /** When false, the TV glitch / scanline / chromatic-fringe shader is
   *  stripped from the portrait so a plain headshot shows cleanly. */
  portraitShadow?: boolean;
  /** Called when the admin clicks the FX toggle button on the portrait. */
  onTogglePortraitShadow?: () => void;
  /** Read-only, but played (2026-12-15): its gear, spells and uses act, for an NPC the GM gave a player. */
  useOnly?: boolean;
  /** The viewer is the GM, who may change the fields a system keeps for the GM
   *  (SheetField.gmOnly). Everyone else sees those read-only. */
  gm?: boolean;
  /** An NPC's sheet: it shows only the stress, sanity and the like NPCs have too (2026-12-23). */
  npc?: boolean;
  /** A custom system's CHOICES block asks the server to pick, set a level or tick a use (7a3b1); − and + on stress and the like go by it too. */
  onChoices?: (action: ChoicesAction) => void;
  /** Why the server last refused one of those, shown under the block. */
  choicesRefused?: string | null;
  /** WHAT EACH LEVEL GAINED (7d7b2), under the CHOICES block: asks the server to put a level right (a levelAction). */
  onLevel?: (action: Record<string, unknown>) => void;
  /** Spends and rolls recovery dice (R2b). */
  onRecoverySpend?: (pool: string, count: number) => void;
  /** Whether the GM has spending recovery dice open. */
  recoveryOpen?: boolean;
  /** Takes one of the game's rests on this character, from its RESTS section (R3b). */
  onRestTake?: (rest: string) => void;
  /**
   * The vitals strip under the header's HP bar (8s3b): the player's own token, to DAMAGE, HEAL and set TEMP on it and open
   * the HEALTH panel here. From usePlayerSheet, so SHEET.EXE and the standalone tab have it alike; none elsewhere.
   */
  vitals?: SheetVitals;
  /** An NPC's conditions, off the token its sheet was opened from (2026-12-22): ACTIONS says what they stop. A player's come with `vitals`. */
  conditionsOn?: string | null;
  /** A tab to turn to, each `at` once (2026-12-17): an attack the player starts turns their sheet to ACTIONS (hooks/useAttackShowsActions.ts). */
  showTab?: { tab: string; at: number };
  /** The tab it opens on, where it has it (2026-12-18): ACTIONS when an attack opened SHEET.EXE. */
  opensOn?: string;
  /** Opens LEVEL_UP.EXE (7d3a): the player's own sheet, in the game, offers it. */
  onLevelUp?: () => void;
  /** WEAR and ATTUNE a custom system's items on the GEAR tab (7e3b): asks the server (an itemAction). */
  onItem?: (action: import('../sheets/gearItems').ItemAction) => void;
  /** CAST a spell on the GEAR tab (9d3c): asks the server (castFromPool), answered once it is in the log. */
  onCast?: (action: import('../sheets/casting').CastAction) => Promise<import('../sheets/casting').CastAnswer | null>;
  /** A line of gear's DAMAGE or DICE rolled into the log (8a3b): the line's place in the inventory, the column's id. */
  /** Who the next HIT is aimed at, for what their conditions pick on it (2026-12-29; hooks/useAttackAims.ts, or TRY IT's target). */
  aimedAt?: import('../sheets/rollChanges').AimedAt | null;
  onGearRoll?: (line: number, column: string, above?: number, aim?: boolean, changes?: string[], luck?: number) => Promise<import('../sheets/casting').GearRollAnswer | null> | void;
  /** A line's DAMAGE or DICE as typed under ✎, read as ROLL would on this character (8a3c2): the box's words and eˣ. */
  onReadGearDice?: (text: string) => Promise<import('../sheets/gearDice').GearDiceRead | null>;
  /** Every line's DAMAGE and DICE read at once, for their worked-out numbers (8e1). */
  onReadGearLines?: (texts: string[]) => Promise<import('../sheets/gearDice').GearDiceRead[] | null>;
  /** A line's COUNT spent by its button (FIRE) or RELOADed, by the server (8a4b): its answer, to ask which to reload from. */
  onGearCount?: import('../sheets/gearTypes').GearCount;
  /** SPEND XP's BUY, and the GM's APPROVE, DECLINE and UNDO (7f2c1): asks the server (a spendAction). */
  onSpend?: (action: import('../sheets/spendShown').SpendAction) => void;
  /** IMPROVE BY USE's mark ticked or cleared (7f3b): asks the server (an improveAction). */
  onImprove?: (action: import('../sheets/improveShown').ImproveAction) => void;
}

/** Whether the viewer is the GM, for FieldInput's GM-only lock, without threading a prop
 *  through every section layout. */
const GmContext = React.createContext(false);

const num = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

/**
 * The HP and EXP bars are two of the same thing, so they are measured the same.
 *
 * Fixed widths either side, and the SAME width: without them the labels ("HP" against
 * "EXP") started the two bars at different x and the values ("35/35" against "0/3") ended
 * them at different x. Equal widths do a second job - they put the same gutter either side
 * of the track, so the bar is centred in the header column. It was not: a 30px gutter left
 * and 52px right sat the bar 11px off centre, and the name and level line centred above
 * and below it then looked crooked against it.
 *
 * The value is left-aligned so it sits against the bar it belongs to, rather than drifting
 * out to the far edge of its box. One too long for the gutter (162/162) takes the room it needs from its
 * bar: the window's edge cut it off.
 */
const BAR_GUTTER = '32px';

const barLabel: React.CSSProperties = {
  fontSize: '0.6rem', opacity: 0.65, width: BAR_GUTTER, flexShrink: 0,
};

const barValue: React.CSSProperties = {
  fontSize: '0.65rem', width: BAR_GUTTER, flexShrink: 0, textAlign: 'left', whiteSpace: 'nowrap',
};
/** The value's style by what it says: "35/35" is all the gutter holds. */
const barValueOf = (said: string): React.CSSProperties => (said.length > 5 ? { ...barValue, width: 'auto' } : barValue);

const inputStyle: React.CSSProperties = {
  background: 'color-mix(in srgb, var(--black) 50%, transparent)',
  border: '1px solid var(--green)',
  color: 'var(--green)',
  fontFamily: 'inherit',
  fontSize: '0.75rem',
  padding: '3px 6px',
  width: '100%',
  boxSizing: 'border-box',
};

/** A tag_list stores a JSON array of ids in one field; anything else reads as empty. */
const parseTagList = (raw: unknown): string[] => {
  if (typeof raw !== 'string' || !raw.trim()) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(v => typeof v === 'string') : [];
  } catch { return []; }
};

/**
 * Typing an entry a fixed list could not contain.
 *
 * Its own component so it can hold the half-typed text: the tag list stores a committed
 * array, and keeping a draft in there would write a language into the sheet on every
 * keystroke.
 *
 * Enter commits, because a text box beside a list is a thing people press Enter in.
 */
function CustomTagEntry({ placeholder, label, onAdd }: {
  placeholder: string;
  label: string;
  onAdd: (entry: string) => void;
}) {
  const [draft, setDraft] = useState('');
  const commit = () => {
    const entry = draft.trim();
    if (!entry) return;
    onAdd(entry);
    setDraft('');
  };
  return (
    <div style={{ display: 'flex', gap: '4px', maxWidth: '260px' }}>
      <input
        aria-label={`Add a custom ${label}`}
        className="sheet-input"
        style={{ ...inputStyle, fontSize: '0.7rem' }}
        placeholder={placeholder}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); commit(); } }}
      />
      <button
        type="button"
        aria-label={`Add typed ${label}`}
        onClick={commit}
        disabled={!draft.trim()}
        style={{
          ...inputStyle, width: 'auto', padding: '3px 8px', fontSize: '0.7rem',
          cursor: draft.trim() ? 'pointer' : 'default', opacity: draft.trim() ? 1 : 0.4,
        }}
      >+</button>
    </div>
  );
}

function FieldInput({ field, data, readOnly: sheetReadOnly, onFieldChange, onFieldsChange, style, onOpenLink }: {
  field: SheetField; data: SheetData; readOnly: boolean;
  onFieldChange: (fieldId: string, value: SheetFieldValue) => void;
  onFieldsChange?: (fields: Record<string, string | number>) => void;
  style?: React.CSSProperties;
  onOpenLink?: (source: NonNullable<SheetField['source']>) => void;
}) {
  // A value the system keeps for the GM (XP, awarded items) shows, but only the GM edits it.
  const gm = React.useContext(GmContext);
  // The token's armor too where it is the sheet's (2026-12-28): typed over by the GM alone.
  const readOnly = sheetReadOnly || (!gm && (!!field.gmOnly || (field.source === 'token_ac' && !!sheetDefenseOf(data))));
  const value = data[field.id] ?? '';
  if (field.source && field.sourceWritable && !readOnly) {
    // Writable linked field (token AC): edits go through the normal save
    // path; the server routes them to the owning system instead of storing
    // them on the sheet. Dashed border keeps the "linked" signal.
    return (
      <input
        aria-label={field.label}
        className="sheet-input"
        type="number"
        style={{ ...inputStyle, border: '1px dashed var(--green)', ...style }}
        value={String(value ?? '')}
        placeholder={field.placeholder}
        onChange={(e) => onFieldChange(field.id, e.target.value === '' ? '' : Number(e.target.value))}
      />
    );
  }
  if (field.source) {
    // Linked field: value lives in another system (bank, token HP). Display
    // only - clicking jumps to the window that owns it, when available. The
    // dashed border says it is kept elsewhere; a small ⇗ marks a click opening
    // it, where a LINKED beside every number crowded a health row (2026-10-31).
    const clickable = !!onOpenLink;
    return (
      <div
        role={clickable ? 'button' : undefined}
        title={clickable ? 'Kept on the token or in the bank: click to open it' : 'Kept on the token or in the bank: changed there, not here'}
        onClick={clickable ? () => onOpenLink!(field.source!) : undefined}
        style={{
          ...inputStyle, border: '1px dashed var(--green)', cursor: clickable ? 'pointer' : 'default',
          display: 'flex', justifyContent: 'space-between', alignItems: 'center', ...style,
        }}
      >
        <span>{value === '' || value === null || value === undefined ? '—' : String(value)}</span>
        {clickable && <span aria-hidden style={{ opacity: 0.6, fontSize: '0.7rem' }}>⇗</span>}
      </div>
    );
  }
  if (field.type === 'tag_list') {
    // Installed things, as removable chips. A list rather than a set of fields because
    // fittings come off again: a control that wrote "+25% HP" somewhere would have no way
    // to take it back. What is stored is the list; the stat block stays hand-edited.
    const chosen = parseTagList(value);
    const options = field.tagOptions ? field.tagOptions(data) : (field.options ?? []);
    const summary = field.tagSummary?.(chosen, data);
    const write = (next: string[]) => onFieldChange(field.id, JSON.stringify(next));
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '3px' }}>
          {chosen.map((id, i) => (
            <span
              key={`${id}_${i}`}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: '5px',
                border: '1px solid var(--green)', padding: '1px 4px', fontSize: '0.6rem',
              }}
            >
              {field.tagLabel?.(id) ?? options.find(o => o.value === id)?.label ?? id}
              {field.tagHint?.(id) ? <em style={{ opacity: 0.6, fontStyle: 'normal' }}>{field.tagHint(id)}</em> : null}
              {!readOnly && (
                <button
                  aria-label={`Remove ${id}`}
                  onClick={() => write(chosen.filter((_, j) => j !== i))}
                  style={{ background: 'none', border: 'none', color: 'var(--green)', cursor: 'pointer', padding: 0, fontSize: '0.7rem', lineHeight: 1 }}
                >×</button>
              )}
            </span>
          ))}
          {chosen.length === 0 && <span style={{ fontSize: '0.6rem', opacity: 0.4 }}>NONE INSTALLED</span>}
        </div>
        {!readOnly && (
          <select
            aria-label={`Add ${field.label}`}
            className="sheet-input"
            style={{ ...inputStyle, ...style, maxWidth: '260px' }}
            value=""
            onChange={(e) => { if (e.target.value) write([...chosen, e.target.value]); }}
          >
            <option value="">{field.addLabel ?? "+ ADD…"}</option>
            {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        )}
        {!readOnly && field.allowCustom && (
          <CustomTagEntry
            placeholder={field.allowCustom}
            label={field.label}
            onAdd={(entry) => { if (!chosen.includes(entry)) write([...chosen, entry]); }}
          />
        )}
        {summary && (
          <div style={{ fontSize: '0.6rem', opacity: summary.warn ? 1 : 0.65, color: summary.warn ? 'var(--danger)' : undefined }}>
            {summary.text}
          </div>
        )}
      </div>
    );
  }
  if (field.type === 'radio') {
    /**
     * A small set of mutually exclusive choices, shown all at once.
     *
     * A select hides the alternatives behind a click, which is the wrong trade when there
     * are two of them and the answer is glanced at rather than edited - whether a weapon
     * is in your hands or in your pack is read every round and changed rarely.
     *
     * `name` is scoped to the field id so two weapons' pairs do not become one group and
     * start deselecting each other.
     */
    const options = field.options ?? [];
    return (
      <div role="radiogroup" aria-label={field.label} style={{ display: 'flex', gap: 6, ...style }}>
        {options.map((o) => (
          <label
            key={o.value}
            title={o.label}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 2, cursor: readOnly ? 'default' : 'pointer', fontSize: '0.6rem' }}
          >
            <input
              type="radio"
              name={`${field.id}_choice`}
              value={o.value}
              checked={String(value ?? '') === o.value}
              disabled={readOnly}
              onChange={() => onFieldChange(field.id, o.value)}
              style={{ accentColor: 'var(--green)', margin: 0, width: 11, height: 11 }}
            />
            {o.label}
          </label>
        ))}
      </div>
    );
  }
  if (field.type === 'select') {
    const options = field.options ?? [];
    // A template that names its own blank state keeps it; anything else gets the
    // placeholder, so a select is never silently pre-set to its first real choice.
    const hasBlank = options.some(o => o.value === '');
    // A ranked stat's rank (7f1c1): no step yet is its lowest, and its worth stands beside it.
    const worth = field.worthField ? data[field.worthField] : undefined;
    const select = (
      <select
        aria-label={field.label}
        className="sheet-input"
        // Beside its worth, the picker takes what room is left (7f1c1).
        style={field.worthField ? { ...inputStyle, ...style, flex: 1, minWidth: 0, width: 'auto' } : { ...inputStyle, ...style }}
        value={String(value)}
        disabled={readOnly}
        onChange={(e) => {
          const chosen = e.target.value;
          // A select can carry a whole stat block behind it, and it has to land as one
          // save: the server rewrites the entire sheet per field change, so a dozen sent
          // together overwrite each other and only the last survives.
          const extra = field.presetFill ? field.presetFill(chosen, data) : {};
          const batch: Record<string, string | number> = { ...extra, [field.id]: chosen };
          if (Object.keys(batch).length > 1 && onFieldsChange) onFieldsChange(batch);
          else for (const [id, val] of Object.entries(batch)) onFieldChange(id, val);
        }}
      >
        {!hasBlank && !field.worthField && <option value="">—</option>}
        {options.map(o => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
    );
    if (!field.worthField) return select;
    return (
      <span style={{ ...style, display: 'flex', gap: 6, alignItems: 'center', minWidth: 0 }}>
        {select}
        <span data-testid={`worth-${field.worthField}`} title="What a formula reading it gets" style={{ fontSize: '0.65rem', opacity: 0.75, whiteSpace: 'nowrap', flexShrink: 0, paddingRight: 4 }}>= {String(worth ?? 0)}</span>
      </span>
    );
  }
  if (field.type === 'textarea') {
    return (
      <textarea
        aria-label={field.label}
        className="sheet-input"
        style={{ ...inputStyle, minHeight: '60px', resize: 'vertical', ...style }}
        value={String(value)}
        placeholder={field.placeholder}
        readOnly={readOnly}
        onChange={(e) => onFieldChange(field.id, e.target.value)}
      />
    );
  }
  const isNumber = field.type === 'number';
  // Number fields default to 0 - an untouched sheet reads as all zeroes,
  // not blanks. Fields with a placeholder stay blank so the example shows.
  const display = value === null || value === undefined || value === ''
    ? (isNumber && !field.placeholder ? '0' : '')
    : String(value);
  return (
    <input
      aria-label={field.label}
      type={isNumber ? 'number' : 'text'}
      className="sheet-input"
      style={{ ...inputStyle, ...style }}
      value={display}
      placeholder={field.placeholder}
      readOnly={readOnly}
      onFocus={isNumber ? (e) => e.target.select() : undefined}
      onChange={(e) => {
        const raw = e.target.value;
        if (!isNumber) return onFieldChange(field.id, raw);
        // A number input reports '' for anything it cannot parse yet, and a lone minus
        // sign is one of those. Number('') is 0, so pressing minus used to overwrite the
        // field with a zero before the digits arrived - which meant no number field on
        // any sheet could be given a negative value by typing at all. Passed through
        // instead, and resolved the moment it parses.
        if (raw === '' || raw === '-') return onFieldChange(field.id, raw);
        onFieldChange(field.id, Number(raw));
      }}
    />
  );
}

function SheetHeaderBlock({ onLevelUp, template, data, portraitUrl, portraitCrop, onPortraitUpload, onCropPortrait, portraitShadow, onTogglePortraitShadow, onOpenLink, onFieldChange, onFieldsChange, onPharmaChange, pharmaUndo, onUndoPharma, readOnly, onDeathSave, onStabilize, armedLuck, setArmedLuck, armedNegate, setArmedNegate, allowFumbleShield, xpRate, canRoll, vitals, rests, restCalled, maxNote, gauges, onGauge }: {
  /** Stress, sanity and the like on this character (2026-12-23), and − or + on one; none where the sheet can't be played. */
  gauges?: GaugeNow[];
  onGauge?: (gauge: string, way: 'more' | 'less', amount: string) => void;
  /** The sheet's RESTS, for the strip's REST ▾ (8s3c), and whether the GM has called one. */
  rests?: React.ReactNode;
  restCalled?: boolean;
  /** What made the maximum, for the box's MAX on hover (8s3c). */
  maxNote?: string;
  /** The vitals strip under the HP bar (8s3b): only the player's own sheet, where it can be changed. */
  vitals?: SheetVitals;
  onLevelUp?: () => void;
  template: SheetTemplate; data: SheetData; portraitUrl?: string | null; portraitCrop?: string | null;
  onPortraitUpload?: (file: File) => void;
  onCropPortrait?: () => void;
  portraitShadow?: boolean;
  onTogglePortraitShadow?: () => void;
  onOpenLink?: (source: NonNullable<SheetField['source']>) => void;
  onFieldChange: (fieldId: string, value: SheetFieldValue) => void;
  onFieldsChange?: (fields: Record<string, string | number>) => void;
  /** Apply a change to what is running, naming it for the UNDO button. */
  onPharmaChange?: (fields: Record<string, string | number>, label: string) => void;
  /** The last such change, or null while nothing has been changed to put back. */
  pharmaUndo?: { label: string; before: Record<string, string | number> } | null;
  onUndoPharma?: () => void;
  readOnly?: boolean;
  onDeathSave?: () => void;
  onStabilize?: () => void;
  /** LUCK armed for the next roll (declared before rolling, per CP:R). */
  armedLuck?: number;
  setArmedLuck?: (n: number) => void;
  /** 1-LUCK fumble shield armed for the next roll (no bonus, negates nat-1). */
  armedNegate?: boolean;
  setArmedNegate?: (v: boolean) => void;
  allowFumbleShield?: boolean;
  xpRate?: 'fast' | 'slow';
  canRoll?: boolean;
}) {
  // The strip's HEALTH drawer, opened by HEALTH ▾ or a click on the HP bar (8s3b). Before the early return: a hook.
  const [healthOpen, setHealthOpen] = useState(false);
  // The GM looking (8c3): A TURN GOES BY in the DYING box.
  const gm = React.useContext(GmContext);
  const h = template.header;
  if (!h) return null;
  const name = String(data[h.nameField] ?? '').trim();
  const subtitle = (h.subtitleFields ?? [])
    .map(f => String(data[f] ?? '').trim())
    .filter(Boolean)
    .join(' · ');
  const hp = h.hpField ? num(data[h.hpField]) : null;
  const hpMax = h.hpMaxField ? num(data[h.hpMaxField]) : null;
  const hpPct = hp !== null && hpMax ? Math.max(0, Math.min(100, (hp / hpMax) * 100)) : 0;

  return (
    <div style={{ display: 'flex', gap: '12px', padding: '10px 2px 8px' }}>
      <BracketPortrait initial={(name || '?').charAt(0).toUpperCase()} portraitUrl={portraitUrl} portraitCrop={portraitCrop} size={192} onUpload={onPortraitUpload} onCrop={onCropPortrait} shadowFilter={portraitShadow ?? false} onToggleShadow={onTogglePortraitShadow} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: '1rem', color: 'var(--green)', letterSpacing: '1px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
          {name ? name.toUpperCase() : 'UNNAMED'}
        </div>
        {subtitle && (
          <div style={{ fontSize: '0.65rem', opacity: 0.65, marginTop: '1px', letterSpacing: '1px' }}>{subtitle.toUpperCase()}</div>
        )}
        {h.hpField && (() => {
          // One segment per max HP point up to MOST_BAR_SEGMENTS, one bar filled to its share past that (8t3c); color shifts
          // as health drops.
          const max = hpMax ?? 0;
          const cur = Math.max(0, Math.min(hp ?? 0, max));
          const segments = marksFor(max, MOST_BAR_SEGMENTS);
          const ratio = max > 0 ? cur / max : 0;
          const hpColor = ratio > 0.5 ? 'var(--green)' : ratio > 0.25 ? 'var(--warning)' : 'var(--danger)';
          // The system's own words for hit points, if it renamed them; today's text otherwise.
          // The tooltip names the sidebar's button, so the two always read the same.
          const hpButton = asLabel(wordFor(template.id, 'hp', 'plural', 'HIT POINTS'));
          // With the vitals strip, a click opens its HEALTH drawer here (8s3b, the user's call); else the linked window.
          const onBar = vitals?.token ? () => setHealthOpen((o) => !o) : onOpenLink ? () => onOpenLink('token_hp') : undefined;
          return (
            <div
              role={onBar ? 'button' : undefined}
              title={vitals?.token ? 'Synced with your token: click to open HEALTH here' : onOpenLink ? `Synced with your token — click to open ${hpButton}` : 'Synced with your token'}
              aria-expanded={vitals?.token ? healthOpen : undefined}
              onClick={onBar}
              style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '6px', cursor: onBar ? 'pointer' : 'default' }}
            >
              <span style={{ ...barLabel }}>{wordFor(template.id, 'hp', 'short', 'HP').toUpperCase()}</span>
              <div data-testid="hp-bar" style={{ flex: 1, minWidth: 0, display: 'flex', gap: '2px', height: '12px', border: `1px solid ${hpColor}`, background: 'color-mix(in srgb, var(--black) 60%, transparent)', padding: '1px', transition: 'border-color 0.3s' }}>
                {segments !== null ? Array.from({ length: segments }, (_, i) => (
                  <div
                    key={i}
                    style={{
                      flex: 1, height: '100%',
                      background: i < cur ? hpColor : 'transparent',
                      transition: 'background 0.2s',
                    }}
                  />
                )) : (
                  <div data-testid="hp-bar-fill" style={{ width: `${hpPct}%`, height: '100%', background: max > 0 ? hpColor : 'var(--green)', transition: 'width 0.2s, background 0.2s' }} />
                )}
              </div>
              <span style={{ ...barValueOf(`${hp ?? 0}/${hpMax ?? 0}`), color: hpColor, transition: 'color 0.3s', flexShrink: 0 }}>{hp ?? 0}/{hpMax ?? 0}</span>
            </div>
          );
        })()}
        {vitals && <VitalsStrip vitals={vitals} open={healthOpen} onToggle={() => setHealthOpen((o) => !o)} rests={rests} restCalled={restCalled} maxNote={maxNote}
          // The token's armor class as this game has it: one, two or none (sheets/vitals.ts defenseOf).
          defense={defenseOf(template) ?? undefined} own={sheetDefenseOf(data)} armor={armorOn(data)}
          // Down under the game's dying rule (8c3): the DYING box; the GM's A TURN GOES BY.
          dying={template.dying} gm={!!gm} />}
        {template.deathSave && h.hpField && (hpMax ?? 0) > 0 && (hp ?? 1) <= 0 && (() => {
          const ds = template.deathSave!;
          const body = num(data[ds.statField]);
          const penalty = num(data[ds.penaltyField]);
          return (
            <div style={{
              marginTop: '6px', border: '1px solid var(--danger)', background: 'rgba(60, 0, 0, 0.45)',
              padding: '5px 8px', display: 'flex', flexDirection: 'column', gap: '4px',
            }}>
              <span style={{ color: 'var(--danger)', fontSize: '0.7rem', letterSpacing: '2px', fontWeight: 600, animation: 'death-pulse 1.2s ease-in-out infinite' }}>
                ⚠ MORTALLY WOUNDED
              </span>
              <span style={{ color: 'var(--danger)', fontSize: '0.6rem', opacity: 0.85, letterSpacing: '1px' }}>
                1d10{penalty > 0 ? ` +${penalty}` : ''} under BODY {body} — roll every turn until stabilized
              </span>
              <button
                onClick={onDeathSave}
                disabled={!onDeathSave}
                title="First Aid or Paramedic check (DV15) stabilizes; healing above 0 HP clears this."
                style={{
                  alignSelf: 'center', background: 'none', border: '1px solid var(--danger)', color: 'var(--danger)',
                  fontFamily: 'inherit', fontSize: '0.65rem', letterSpacing: '1px', padding: '3px 10px',
                  cursor: onDeathSave ? 'pointer' : 'default', opacity: onDeathSave ? 1 : 0.5,
                  display: 'flex', alignItems: 'center', gap: '4px',
                }}
              >
                DEATH SAVE
              </button>
            </div>
          );
        })()}
        {template.stabilize && h.hpField && (hpMax ?? 0) > 0 && (hp ?? 1) <= 0 && (() => {
          const rounds = num(data.rounds_since_downed);
          const frail = num(data.frail) === 1;
          return (
            <div style={{
              marginTop: '6px', border: '1px solid var(--danger)', background: 'rgba(60, 0, 0, 0.45)',
              padding: '5px 8px', display: 'flex', flexDirection: 'column', gap: '4px',
            }}>
              <span style={{ color: 'var(--danger)', fontSize: '0.7rem', letterSpacing: '2px', fontWeight: 600, animation: 'death-pulse 1.2s ease-in-out infinite' }}>
                ⚠ {frail ? 'FRAIL — DEAD AT 0 HP' : 'MORTALLY WOUNDED'}
              </span>
              {!frail && (
                <>
                  <span style={{ color: 'var(--danger)', fontSize: '0.6rem', opacity: 0.85, letterSpacing: '1px' }}>
                    Dead in {Math.max(0, 6 - rounds)} rounds — 2d6 + Heal + INT vs DC {8 + rounds}, rising each round
                  </span>
                  <button
                    onClick={onStabilize}
                    disabled={!onStabilize}
                    title="An ally's Main Action: Heal check vs 8 + rounds down (+2 without tools). Success: 1 HP and the Frail condition."
                    style={{
                      alignSelf: 'center', background: 'none', border: '1px solid var(--danger)', color: 'var(--danger)',
                      fontFamily: 'inherit', fontSize: '0.65rem', letterSpacing: '1px', padding: '3px 10px',
                      cursor: onStabilize ? 'pointer' : 'default', opacity: onStabilize ? 1 : 0.5,
                      display: 'flex', alignItems: 'center', gap: '4px',
                    }}
                  >
                    STABILIZE
                  </button>
                </>
              )}
            </div>
          );
        })()}
        {template.stabilize && h.hpField && (hp ?? 0) > 0 && num(data.frail) === 1 && (
          <div style={{
            marginTop: '6px', border: '1px solid var(--warning)', background: 'rgba(60, 45, 0, 0.4)',
            padding: '4px 8px', display: 'flex', flexDirection: 'column', gap: '4px',
          }}>
            <span style={{ color: 'var(--warning)', fontSize: '0.7rem', letterSpacing: '2px', fontWeight: 600, animation: 'wound-pulse 1.6s ease-in-out infinite' }}>
              ⚠ FRAIL
            </span>
            <span style={{ color: 'var(--warning)', fontSize: '0.6rem', opacity: 0.85, letterSpacing: '1px' }}>
              Hitting 0 HP again is instant death — cleared by a week of care or medical treatment
            </span>
            <button
              onClick={() => onFieldChange('frail', 0)}
              disabled={false}
              title="Click when the GM confirms the recovery conditions are met (a week of bedrest and care, or successful medical treatment)."
              style={{
                alignSelf: 'center', background: 'none', border: '1px solid var(--warning)', color: 'var(--warning)',
                fontFamily: 'inherit', fontSize: '0.65rem', letterSpacing: '1px', padding: '3px 10px',
                cursor: 'pointer',
              }}
            >
              CLEAR FRAIL (GM APPROVED)
            </button>
          </div>
        )}
        {template.deathSave && h.hpField && (hp ?? 0) > 0 && num(data.seriously_wounded) > 0 && (hp ?? 0) <= num(data.seriously_wounded) && (
          <div style={{
            marginTop: '6px', border: '1px solid var(--warning)', background: 'rgba(60, 45, 0, 0.4)',
            padding: '4px 8px', display: 'flex', flexDirection: 'column', gap: '2px',
          }}>
            <span style={{ color: 'var(--warning)', fontSize: '0.7rem', letterSpacing: '2px', fontWeight: 600, animation: 'wound-pulse 1.6s ease-in-out infinite' }}>
              ⚠ SERIOUSLY WOUNDED
            </span>
            <span style={{ color: 'var(--warning)', fontSize: '0.6rem', opacity: 0.85, letterSpacing: '1px' }}>
              −2 to all checks (applied automatically)
            </span>
          </div>
        )}
        {h.chips && h.chips.length > 0 && (
          <div style={{ display: 'flex', gap: '10px', marginTop: '5px', fontSize: '0.65rem' }}>
            {h.chips.map(c => (
              <span key={c.field} style={{ opacity: 0.8 }}>
                <span style={{ opacity: 0.65 }}>{c.label} </span>
                <span style={{ color: 'var(--green)' }}>{num(data[c.field])}</span>
              </span>
            ))}
          </div>
        )}
        <XpMeterBar template={template} data={data as Record<string, unknown>} />
        <LevelUpReady template={template} data={data as Record<string, unknown>} onOpen={onLevelUp} />
        {h.xpBar && (() => {
          // Under the HP bar and its chips, because it answers the same kind of question:
          // how far through something am I. Display only - the number is typed on the
          // STATS tab, and the level field stays the player's, since advancing grants
          // skill points and sometimes a Focus and both are choices.
          const p = xpProgress(data, xpRate);
          const ready = p.ready || p.capped;
          const barColor = ready ? 'var(--cyan)' : 'var(--green)';
          return (
            <div style={{ marginTop: '6px' }} title={`Experience toward the next level. ${describeXp(p)}`}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span style={{ ...barLabel }}>EXP</span>
                <div style={{
                  flex: 1, height: '12px', border: `1px solid ${barColor}`, padding: '1px',
                  background: 'color-mix(in srgb, var(--black) 60%, transparent)',
                }}>
                  <div style={{
                    width: `${Math.round(p.fraction * 100)}%`, height: '100%',
                    background: barColor, transition: 'width 0.2s',
                  }} />
                </div>
                <span style={{ ...barValueOf(p.nextAt === null ? `${p.xp}` : `${p.xp}/${p.nextAt}`), color: barColor }}>
                  {p.nextAt === null ? p.xp : `${p.xp}/${p.nextAt}`}
                </span>
              </div>
              <div style={{ fontSize: '0.6rem', marginTop: '3px', letterSpacing: '1px', color: ready ? 'var(--cyan)' : undefined, opacity: ready ? 1 : 0.65 }}>
                {describeXp(p)}
              </div>
            </div>
          );
        })()}
        {/* What is running, in the header rather than in a section, so it follows the
            player onto every tab. A drug wears off at the end of a scene and bills System
            Strain for it; a reminder that only exists on GEAR is one somebody is going to
            walk past. Draws nothing at all while a character is on nothing. */}
        {/* What is loaded, and the way back out. A plug is not spent, so unloading returns
            nothing to the inventory - the cylinder was never used up. */}
        {hasSkillplugs(template.id) && plugsRunning(data).length > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', marginTop: '6px' }}>
            {plugsRunning(data).map((plug) => (
              <span
                key={plug.skill}
                title={`Skillplug: grants ${plug.skill.replace(/_/g, ' ')} at level-${plug.level} while loaded. Each plug past the first widens the automatic failure band by one.`}
                style={{
                  border: '1px solid var(--cyan)', color: 'var(--cyan)',
                  fontSize: '0.6rem', letterSpacing: '1px',
                  padding: '1px 4px 1px 6px', display: 'inline-flex', alignItems: 'center', gap: '5px',
                  background: 'color-mix(in srgb, var(--cyan) 12%, transparent)',
                }}
              >
                {plug.skill.replace(/_/g, ' ').toUpperCase()}-{plug.level}
                {!readOnly && onFieldsChange && (
                  <button
                    type="button"
                    aria-label={`Unload ${plug.skill}`}
                    onClick={() => onFieldsChange(unloadPlug(data, plug.skill))}
                    style={{
                      background: 'none', border: 'none', color: 'var(--danger)',
                      cursor: 'pointer', padding: 0, fontSize: '0.75rem', lineHeight: 1,
                    }}
                  >×</button>
                )}
              </span>
            ))}
            {plugsRunning(data).length > 1 && (
              <span style={{ fontSize: '0.6rem', opacity: 0.7, alignSelf: 'center' }}>
                {plugsRunning(data).length} plugs — checks crash on {1 + plugsRunning(data).length} or less, attacks on {plugsRunning(data).length}
              </span>
            )}
          </div>
        )}
        {/* A crashed jack is a state the player has to see: their skills are quietly lower
            until it comes back, and nothing else on the sheet says so. In the header for
            the same reason the drug strip is - it follows them onto every tab. */}
        {hasSkillplugs(template.id) && plugsLocked(data) && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '6px' }}>
            <span
              title="A natural 2 on a plug-augmented check, or a natural 1 on an attack, locks the jack for the scene (p64). Whatever is loaded grants nothing until it comes back."
              style={{
                border: '1px solid var(--danger)', color: 'var(--danger)',
                fontSize: '0.6rem', letterSpacing: '1px', padding: '1px 6px',
                background: 'color-mix(in srgb, var(--danger) 12%, transparent)',
              }}
            >PLUG JACK DOWN</span>
            {!readOnly && onFieldsChange && (
              <button
                type="button"
                className="utility-btn"
                style={{ fontSize: '0.6rem', padding: '2px 10px', whiteSpace: 'nowrap' }}
                onClick={() => onFieldsChange(clearCrash())}
                title="The scene has ended - the jack comes back up and whatever is loaded works again."
              >REBOOT JACK</button>
            )}
          </div>
        )}
        {hasPharma(template.id) && (activeDrugs(data).length > 0 || pharmaUndo) && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {activeDrugs(data).length > 0 && (
              <PharmaSection
                data={data}
                readOnly={!!readOnly}
                onFieldChange={onFieldChange}
                onPharmaChange={onPharmaChange}
              />
            )}
            {/* Only after something has actually changed, and only one step back. The x
                bills System Strain, so a misclick is expensive enough to deserve a way
                out - but a button that is always there is clutter on a header that has
                to stay readable. */}
            {!readOnly && pharmaUndo && (
              <div>
                <button
                  type="button"
                  className="utility-btn"
                  style={{ fontSize: '0.6rem', padding: '2px 10px', whiteSpace: 'nowrap' }}
                  onClick={onUndoPharma}
                  title="Put back what that change overwrote, Strain and doses included."
                >UNDO {pharmaUndo.label}</button>
              </div>
            )}
          </div>
        )}
        {h.luckField && (() => {
          const luckCur = num(data[h.luckField!]) ?? 0;
          const luckMax = h.luckMaxField ? (num(data[h.luckMaxField]) ?? 0) : luckCur;
          const pips = Math.max(luckCur, luckMax);
          if (pips === 0) return null;
          const hexSize = 20;
          const hexPoints = Array.from({ length: 6 }, (_, i) => {
            const angle = (Math.PI / 3) * i - Math.PI / 6;
            const r = hexSize / 2 - 1.5;
            return `${hexSize / 2 + r * Math.cos(angle)},${hexSize / 2 + r * Math.sin(angle)}`;
          }).join(' ');
          const negate = !!(allowFumbleShield && armedNegate && luckCur >= 1);
          const armed = Math.min(armedLuck ?? 0, Math.max(0, luckCur - (negate ? 1 : 0)));
          const committed = armed + (negate ? 1 : 0);
          const arming = !!(canRoll && setArmedLuck);
          return (
            <div style={{ marginTop: '6px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '5px', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '0.7rem', opacity: 0.65, letterSpacing: '0.5px' }}>{h.luckLabel ?? 'LUCK'}</span>
                <div style={{ display: 'flex', gap: '3px', flexWrap: 'wrap' }}>
                  {Array.from({ length: pips }, (_, i) => {
                    const filled = i < luckCur;
                    // The last `armed` filled pips light up amber: committed to the next roll
                    const isArmed = filled && i >= luckCur - committed;
                    const color = isArmed ? 'var(--warning)' : 'var(--green)';
                    return (
                      <button
                        key={i}
                        aria-label={filled ? `LUCK ${i + 1} of ${pips}${isArmed ? ' (armed)' : ''}` : `LUCK spent (${i + 1} of ${pips})`}
                        title={!arming ? undefined : filled ? (isArmed ? 'Click to disarm' : 'Arm 1 LUCK for the next roll') : 'LUCK spent'}
                        onClick={() => {
                          if (!arming || !filled) return;
                          setArmedLuck!(isArmed ? Math.max(0, armed - 1) : Math.min(luckCur - (negate ? 1 : 0), armed + 1));
                        }}
                        style={{ padding: 0, background: 'none', border: 'none', cursor: arming && filled ? 'pointer' : 'default', display: 'flex', appearance: 'none' }}
                      >
                        <svg width={hexSize} height={hexSize} viewBox={`0 0 ${hexSize} ${hexSize}`} style={{ transition: 'opacity 0.1s', opacity: filled ? 1 : 0.35 }}>
                          <polygon
                            points={hexPoints}
                            fill={filled ? color : 'transparent'}
                            stroke={color}
                            strokeWidth="1.5"
                          />
                        </svg>
                      </button>
                    );
                  })}
                </div>
                <span style={{ fontSize: '0.7rem', color: 'var(--green)', opacity: 0.85 }}>{luckCur}/{pips}</span>
              </div>
              {arming && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '3px', flexWrap: 'wrap' }}>
                  {allowFumbleShield && setArmedNegate && luckCur > 0 && (
                    <button
                      onClick={() => setArmedNegate!(!negate)}
                      title={`Burn 1 ${h.luckLabel ?? 'LUCK'} so a natural 1 on the next roll is not a critical fumble. No bonus to the roll.`}
                      style={{
                        background: negate ? 'var(--warning)' : 'none', border: '1px solid var(--warning)',
                        color: negate ? '#000' : 'var(--warning)', fontFamily: 'inherit',
                        fontSize: '0.55rem', letterSpacing: '1px', padding: '1px 6px', cursor: 'pointer',
                      }}
                    >
                      {negate ? '✓ ' : ''}FUMBLE SHIELD (1 {h.luckLabel ?? 'LUCK'})
                    </button>
                  )}
                  {luckCur > 0 && (
                    <button
                      onClick={() => onFieldChange(h.luckField!, Math.max(0, luckCur - 1))}
                      title={`Spend 1 ${h.luckLabel ?? 'LUCK'} for a non-roll effect (reroll, push the limit, etc.)`}
                      style={{
                        background: 'none', border: '1px solid var(--warning)', color: 'var(--warning)',
                        fontFamily: 'inherit', fontSize: '0.55rem', letterSpacing: '1px',
                        padding: '1px 6px', cursor: 'pointer',
                      }}
                    >
                      SPEND 1 {h.luckLabel ?? 'LUCK'}
                    </button>
                  )}
                  {committed > 0 && (
                    <>
                      <span style={{ fontSize: '0.62rem', color: 'var(--warning)', letterSpacing: '1px' }}>
                        NEXT ROLL{armed > 0 ? ` +${armed}` : ''}{negate ? ' · NAT-1 NEGATED' : ''} · COST {committed} {h.luckLabel ?? 'LUCK'}
                      </span>
                      <button
                        onClick={() => { setArmedLuck!(0); setArmedNegate?.(false); }}
                        style={{ background: 'none', border: '1px solid var(--warning)', color: 'var(--warning)', fontFamily: 'inherit', fontSize: '0.55rem', padding: '1px 6px', cursor: 'pointer' }}
                      >
                        CLEAR
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          );
        })()}
        {/* A game made in the builder with LUCK on (8c6): its points, set aside for the next roll. */}
        {!h.luckField && template.luck && (() => {
          const now = luckNowOf((data as Record<string, unknown>)[WORKED_KEY]);
          return now && <LuckPoints rule={template.luck} now={now} armed={armedLuck ?? 0} onArm={canRoll && setArmedLuck ? setArmedLuck : undefined} />;
        })()}
        {/* Stress, sanity and the like (2026-12-23): where each is, changed by − and +. */}
        {gauges && gauges.length > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0 8px' }}>
            {gauges.map((g) => <GaugeBox key={g.id} now={g} onChange={onGauge ? (way, amount) => onGauge(g.id, way, amount) : undefined} />)}
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Weapons owned but not carried.
 *
 * The book limits what you carry by Encumbrance, not by a slot count, and Encumbrance is
 * about what is ON you - so a rifle in a safehouse belongs on neither list of the ones the
 * resolver fires. It lives here instead: unlimited, free, and saying where it actually is.
 *
 * Shown short on purpose. A stashed weapon is a thing you own, not a thing you are about
 * to roll, so the name, what it hits for, what it would cost to pick up, and where it is
 * are the whole story. Its full stat block travels with it and comes back intact.
 */
function WeaponStashSection({ data, readOnly, onFieldChange, onFieldsChange, rows }: {
  section: SheetSection; data: SheetData; readOnly: boolean;
  onFieldChange: (fieldId: string, value: SheetFieldValue) => void;
  onFieldsChange?: (fields: Record<string, string | number>) => void;
  rows: number;
}) {
  const stash = readStash(data);
  const free = firstFreeRow(data, rows);

  const write = (next: StashedWeapon[]) => onFieldChange(STASH_FIELD, writeStash(next));

  /**
   * Take one out of the stash and into a carried row.
   *
   * One save rather than eleven: the row's fields and the shortened stash have to land
   * together, or a crash between them leaves the weapon in both places or neither.
   */
  const takeOut = (index: number) => {
    if (free === null) return;
    const next = stash.filter((_, n) => n !== index);
    onFieldsChange?.({
      ...stashedToCarried(stash[index], free),
      [STASH_FIELD]: writeStash(next),
    });
  };

  const setLocation = (index: number, location: string) =>
    write(stash.map((w, n) => (n === index ? { ...w, location } : w)));

  /** The carried rows there is anything to put away from. */
  const carried = Array.from({ length: rows }, (_, n) => n + 1)
    .map((i) => ({ i, name: String(data[`weapon${i}_name`] ?? '').trim() }))
    .filter((r) => r.name);

  /**
   * Put a carried weapon away.
   *
   * Both moves live here rather than one on each list: they are the same gesture in two
   * directions, and a button on the weapons grid would have meant an eighth thing in a row
   * that ran out of space at seven.
   */
  const putAway = (i: number) => {
    onFieldsChange?.({
      // Closed up rather than blanked: the sheet draws rows up to the last one holding
      // anything, so an emptied row above a filled one stays on screen as a weapon nobody
      // can get rid of.
      ...compactCarried(data, rows, i),
      [STASH_FIELD]: writeStash([...stash, carriedToStashed(data, i)]),
    });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
      {stash.length === 0 ? (
        <div style={{ fontSize: '0.65rem', opacity: 0.5 }}>
          Nothing stashed. Weapons you own but are not carrying live here — they cost no
          Encumbrance and can be picked up on the GEAR tab.
        </div>
      ) : stash.map((w, i) => (
        <div
          key={`${w.name}-${i}`}
          style={{
            display: 'grid', gridTemplateColumns: '1fr 60px 40px 1fr auto',
            gap: '6px', alignItems: 'center', fontSize: '0.7rem',
            // The last row needs no line under it: a rule with nothing below it reads as
            // a missing entry rather than as the end of the list.
            borderBottom: i === stash.length - 1 ? 'none' : '1px solid var(--green)',
            opacity: 1, padding: '5px 0',
          }}
        >
          <span style={{ color: 'var(--cyan)' }}>{w.name || '(unnamed)'}</span>
          <span style={{ opacity: 0.7 }}>{w.dmg}</span>
          <span style={{ opacity: 0.7 }} title="Encumbrance if you pick it up">{w.enc || '-'}</span>
          <input
            aria-label={`Location of ${w.name || 'weapon'}`}
            value={w.location}
            placeholder="where is it?"
            readOnly={readOnly}
            onChange={(e) => setLocation(i, e.target.value)}
            style={{ ...inputStyle, fontSize: '0.65rem', padding: '1px 4px' }}
          />
          {!readOnly && (
            <button
              type="button"
              className="utility-btn"
              style={{ fontSize: '0.6rem', padding: '1px 6px' }}
              disabled={free === null}
              title={free === null
                ? 'No free weapon row — put one away first'
                : 'Move to your carried weapons, stowed'}
              onClick={() => takeOut(i)}
            >CARRY</button>
          )}
        </div>
      ))}
      {free === null && stash.length > 0 && (
        <div style={{ fontSize: '0.6rem', color: 'var(--warning)' }}>
          All {rows} weapon rows are full. Stash one to make room.
        </div>
      )}
      {!readOnly && carried.length > 0 && (
        <div style={{ display: 'flex', gap: '6px', alignItems: 'center', marginTop: '4px' }}>
          <select
            aria-label="Stash a carried weapon"
            className="sheet-input"
            style={{ ...inputStyle, fontSize: '0.7rem', maxWidth: '200px' }}
            value=""
            onChange={(e) => { if (e.target.value) putAway(Number(e.target.value)); }}
          >
            <option value="">+ PUT ONE AWAY…</option>
            {carried.map((r) => <option key={r.i} value={r.i}>{r.name}</option>)}
          </select>
        </div>
      )}
    </div>
  );
}

/**
 * What a character is carrying, at the top of GEAR.
 *
 * Shown whether or not the table enforces it - knowing what you have on you is useful at
 * a table that never charges you for it, and the book is explicit that charging is
 * optional. When the ENCUMBRANCE house rule is off this is a count and nothing more; when
 * it is on, the Move field below has already had the penalty taken off.
 *
 * Readied and Stowed are counted apart because the book limits them apart: a character can
 * be over on one and fine on the other.
 */
function EncumbranceSection({ section, data, readOnly, onFieldChange, enforced }: {
  section: SheetSection; data: SheetData; readOnly: boolean;
  onFieldChange: (fieldId: string, value: SheetFieldValue) => void;
  enforced?: boolean;
}) {
  const state = encState(data, carriedEnc(data));
  const tone = state.impossible ? 'var(--danger)'
    : state.overload > 0 ? 'var(--warning)'
    : 'var(--green)';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
      <div style={{ fontSize: '0.7rem', letterSpacing: '1px', color: tone }}>
        {describeEnc(state)}
      </div>
      {state.overload > 0 && (enforced ? (
        // The effective rate is stated here rather than written into MOVE, which stays the
        // character's own number and matches what the server computed. Move is measured
        // with the ruler and enforced by nobody, so saying it is enough - and one number
        // that disagrees with the server is worse than two that agree and are explained.
        <div style={{ fontSize: '0.6rem', color: 'var(--warning)' }}>
          Carrying this, Move is {encumberedMove(num(data.move), state)}m
          {' '}rather than {num(data.move)}m.
        </div>
      ) : (
        // Said out loud rather than silently ignored: the number is over the limit and the
        // Move rate is deliberately not paying for it.
        <div style={{ fontSize: '0.6rem', opacity: 0.6 }}>
          Not enforced — the ENCUMBRANCE house rule is off, so Move is unchanged.
        </div>
      ))}
      <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
        {section.fields.map((f) => (
          <label key={f.id} style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
            <span style={{ fontSize: '0.55rem', opacity: 0.65, letterSpacing: '1px' }}>{f.label}</span>
            <FieldInput
              field={f} data={data} readOnly={readOnly} onFieldChange={onFieldChange}
              style={{ width: '90px', padding: '2px 4px', fontSize: '0.7rem', textAlign: 'center' }}
            />
          </label>
        ))}
      </div>
    </div>
  );
}

/**
 * A field that takes the whole width of its section: a heading, then the control.
 *
 * Shared by every layout that has one, so a MODS list looks the same wherever it appears.
 * The armor grid used to draw its own instead - each field there is a bordered stat box
 * with a centred 0.95rem control, which is right for a number and wrong for a list of
 * chips: it boxed the list, centred the picker, and made the same field look like a
 * different feature depending on which section you found it in.
 */
function FullWidthField({ field, data, readOnly, onFieldChange, onFieldsChange, allFields }: {
  field: SheetField; data: SheetData; readOnly: boolean;
  onFieldChange: (fieldId: string, value: SheetFieldValue) => void;
  onFieldsChange?: (fields: Record<string, string | number>) => void;
  /** For resolving `inlineField`, which names another field by id. */
  allFields?: SheetField[];
}) {
  const inline = field.inlineField
    ? (allFields ?? []).find((f) => f.id === field.inlineField)
    : undefined;

  const labelStyle: React.CSSProperties = {
    fontSize: '0.55rem', opacity: 0.65, letterSpacing: '1px', padding: '0 4px', textAlign: 'left',
  };

  const control = (f: SheetField) => (
    <FieldInput
      field={f}
      data={data}
      readOnly={readOnly}
      onFieldChange={onFieldChange}
      onFieldsChange={onFieldsChange}
      style={{ padding: '2px 4px', fontSize: '0.7rem' }}
    />
  );

  const one = (f: SheetField) => (
    <div key={f.id} style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
      <div style={labelStyle}>{f.label}</div>
      {control(f)}
    </div>
  );

  return (
    <div style={{ gridColumn: '1 / -1', margin: '2px 0' }}>
      {inline ? (
        // Two short controls that would each waste a line alone. A grid rather than a
        // flex row: the controls are different heights - a pair of radios against a select
        // - and aligning the columns by either edge put the two labels on different lines.
        // Two explicit rows keeps the labels level with each other and the controls level
        // with each other, whatever is in them.
        <div style={{ display: 'grid', gridTemplateColumns: 'auto 120px', gap: '2px 12px', justifyContent: 'start' }}>
          <div style={labelStyle}>{field.label}</div>
          <div style={labelStyle}>{inline.label}</div>
          <div style={{ alignSelf: 'center' }}>{control(field)}</div>
          <div style={{ alignSelf: 'center' }}>{control(inline)}</div>
        </div>
      ) : one(field)}
    </div>
  );
}

function GridSection({ section, allFields, data, readOnly, onFieldChange, onRoll, effects, marks }: {
  section: SheetSection; allFields: SheetField[]; data: SheetData; readOnly: boolean;
  onFieldChange: (fieldId: string, value: SheetFieldValue) => void;
  onRoll?: (fieldId: string) => void;
  effects: SheetEffects;
  /** IMPROVE BY USE (7f3b): each stat that improves, whether it is marked, and who may tick it. */
  marks?: { improve: import('../sheets/improveShown').ImproveShown; states: Map<string, boolean>; onImprove?: (action: import('../sheets/improveShown').ImproveAction) => void };
}) {
  // maxField pairs render inside their base field's cell as CUR / MAX. The maximum is
  // looked up across the whole sheet, not just this block: CWN's Damage Soak is spent in
  // COMBAT but set in ARMOR, and a pool showing its current value with no maximum beside
  // it is the one number a player cannot read at a glance.
  const maxIds = new Set(section.fields.filter(f => f.maxField).map(f => f.maxField as string));
  const visible = section.fields.filter(f => !maxIds.has(f.id));
  const numInput: React.CSSProperties = { textAlign: 'center', fontSize: '0.95rem', padding: '2px', background: 'transparent', border: 'none' };
  // A rank is a name, not a number: smaller, with its worth under it.
  const rankInput: React.CSSProperties = { ...numInput, fontSize: '0.65rem', flexDirection: 'column', gap: 0, maxWidth: '100%' };
  return (
    // Boxes with a rank to pick are wider, for its name.
    <div style={{ display: 'grid', gridTemplateColumns: `repeat(auto-fit, minmax(${visible.some((f) => f.worthField) ? 112 : 82}px, 1fr))`, gap: '6px' }}>
      {visible.map((field) => {
        const maxField = field.maxField ? allFields.find(f => f.id === field.maxField) : undefined;
        const adds = rollTotal(data, rolledStat(field));
        // A list of chips is a row of prose, not a stat box. Rendered by the shared
        // full-width field so it matches the same list in the weapons table rather than
        // being boxed and centred like the numbers around it.
        if (field.fullWidth) {
          return (
            <FullWidthField
              key={field.id} field={field} data={data}
              readOnly={readOnly} onFieldChange={onFieldChange}
            />
          );
        }
        return (
          <div key={field.id} title={field.hint} style={{ border: '1px solid var(--green)', background: 'color-mix(in srgb, var(--black) 35%, transparent)', textAlign: 'center', display: 'flex', flexDirection: 'column' }}>
            <div style={{ fontSize: '0.55rem', opacity: 0.65, letterSpacing: '1px', padding: '4px 2px 0', display: 'flex', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center', gap: 3 }}>
              {/* As narrow as its longest word, so what follows it goes under a long name rather than over it. */}
              <span style={{ flex: '1 1 min-content', maxWidth: 'max-content' }}>{field.label}</span>
              {marks?.states.has(field.id) && <ImproveMark improve={marks.improve} stat={field.id} label={field.label} marked={marks.states.get(field.id) === true} onImprove={marks.onImprove} />}
              {/* A pair's bonus is named on its maximum below, not as a second number by the name. */}
              {/* A number a condition changes shows its changed value as the big number instead (8a5e3). */}
              {!maxField && effects.fields[field.id]?.delta && !effects.fields[field.id]?.conditions ? <ChromeBadge effect={effects.fields[field.id]} field={field} /> : null}
            </div>
            {maxField ? (
              <PairCells field={field} maxField={maxField} data={data} readOnly={readOnly} onFieldChange={onFieldChange} effects={effects} numInput={numInput} />
            ) : effects.fields[field.id]?.conditions && !field.derived ? (
              <ConditionedNumber field={field} data={data} readOnly={readOnly} onFieldChange={onFieldChange} style={numInput} value={effects.fields[field.id].value} />
            ) : (
              <FieldInput field={field} data={data} readOnly={readOnly} onFieldChange={onFieldChange} style={field.worthField ? rankInput : numInput} />
            )}
            <ConditionNote effect={effects.fields[field.id]} label={field.label} typed={field.derived ? undefined : effects.fields[field.id]?.base} />
            {maxField && <ConditionNote effect={effects.fields[maxField.id]} label={maxField.label} />}
            {/* The strip ROLL and REFILL sit in, without being a control: a number input
                fills its cell, so a suffix cannot go beside the value, and MOVE reading a
                bare "10" says nothing about what it is ten of. Same geometry as those
                buttons so the box keeps one shape whichever it has. */}
            {field.unit && (
              <div style={{
                marginTop: 'auto', width: '100%', borderTop: '1px solid var(--green)',
                fontSize: '0.6rem', letterSpacing: '1px', padding: '3px 0',
                opacity: 0.65, textAlign: 'center',
              }}>{field.unit}</div>
            )}
            {field.roll && (
              <button
                onClick={onRoll ? () => onRoll(field.id) : undefined}
                disabled={!onRoll}
                aria-label={`Roll ${field.roll.label}`}
                title={onRoll ? `Roll ${field.roll.label}${adds ? `, ${adds}` : ''}` : 'Roll'}
                style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '3px',
                  width: '100%', marginTop: 'auto',
                  borderTop: '1px solid var(--green)', borderLeft: 'none', borderRight: 'none', borderBottom: 'none',
                  background: 'none', fontSize: '0.6rem', padding: '3px 0', color: 'var(--green)',
                  opacity: onRoll ? 0.9 : 0.5, cursor: onRoll ? 'pointer' : 'default', fontFamily: 'inherit',
                }}
              >
                <DiceIcon size={12} /> ROLL{adds && <span style={{ color: 'var(--cyan)' }}>{adds}</span>}
              </button>
            )}
            {field.refillFrom && (
              <button
                onClick={readOnly ? undefined : () => onFieldChange(field.id, num(data[field.refillFrom as string]))}
                disabled={readOnly}
                title={`Refill ${field.label} to its maximum. The game decides when that happens.`}
                style={{
                  width: '100%', marginTop: 'auto',
                  borderTop: '1px solid var(--green)', borderLeft: 'none', borderRight: 'none', borderBottom: 'none',
                  background: 'none', fontSize: '0.55rem', letterSpacing: '1px', padding: '3px 0',
                  color: 'var(--green)', opacity: readOnly ? 0.5 : 0.9,
                  cursor: readOnly ? 'default' : 'pointer', fontFamily: 'inherit',
                }}
              >
                REFILL
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}

/**
 * What a field reads as once the chrome is counted.
 *
 * The input beside it keeps showing what the player typed, because that is what it edits
 * and what gets stored — an input reading 5 that saves 3 is a bug waiting to be reported.
 * So the augmented number is shown next to it instead, with what produced it in the
 * tooltip, and the BASE the row rolls at already includes it.
 */
/**
 * A pool's CURRENT / MAX, each centered over its name (2026-10-31): the token's temporary HP is
 * added to the current, in the warning color, and a feature adding to the maximum (7a5a3) colors
 * it, naming itself on hover.
 */
function PairCells({ field, maxField, data, readOnly, onFieldChange, effects, numInput }: {
  field: SheetField; maxField: SheetField; data: SheetData; readOnly: boolean;
  onFieldChange: (fieldId: string, value: SheetFieldValue) => void;
  effects: SheetEffects; numInput: React.CSSProperties;
}) {
  const { data: shown, temp } = withTempHp(field, data);
  const bonus = effects.fields[maxField.id]?.delta ? effects.fields[maxField.id] : undefined;
  const row: React.CSSProperties = { display: 'grid', gridTemplateColumns: '1fr 12px 1fr', alignItems: 'center', padding: '0 6px', textAlign: 'center' };
  const centered = { ...numInput, justifyContent: 'center', gap: '3px' };
  return (
    <>
      <div style={row}>
        <div title={temp ? `${data[field.id]} + ${temp} temporary` : undefined}>
          <FieldInput field={field} data={shown} readOnly={readOnly} onFieldChange={onFieldChange}
            style={{ ...centered, ...(temp ? { color: 'var(--warning)' } : {}) }} />
        </div>
        <span style={{ opacity: 0.5 }}>/</span>
        <div title={bonus ? `${bonus.base} → ${bonus.value} (${describeSources(bonus)})` : undefined}>
          <FieldInput field={maxField} data={data} readOnly={readOnly} onFieldChange={onFieldChange}
            style={{ ...centered, ...(bonus ? { color: 'var(--cyan)' } : {}) }} />
        </div>
      </div>
      <div style={{ ...row, fontSize: '0.45rem', opacity: 0.5, letterSpacing: '1px', paddingBottom: '3px' }}>
        <span style={temp ? { color: 'var(--warning)' } : undefined}>{temp ? `CURRENT +${temp} TEMP` : 'CURRENT'}</span>
        <span />
        <span>MAX</span>
      </div>
    </>
  );
}

/**
 * What the conditions on the token do to a number (8a5e3; approved mockup docs/mockups/condition-modifiers.html, 2026-11-18): "SLOWED:
 * Speed ×0.5" under it, in the warning color, the number itself already changed. A visual change the GM explains.
 */
function ConditionNote({ effect, label, inline = false, typed }: { effect?: FieldEffect; label: string; inline?: boolean; typed?: number }) {
  if (!effect?.conditions?.length) return null;
  // What was typed, said where the big number shows the changed value instead (8a5e3, the user's pick, 2026-11-19).
  const said = [...effect.conditions, ...(typed === undefined ? [] : [`typed ${typed}`])];
  return (
    <span role="note" aria-label={`Conditions on ${label}`} title={said.join('\n')}
      style={{ fontSize: '0.55rem', letterSpacing: '0.5px', lineHeight: 1.3, color: 'var(--warning)', overflowWrap: 'anywhere',
        ...(inline ? { whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '45%' } : { padding: '0 3px 3px' }) }}>
      {said.join(' · ')}
    </span>
  );
}

/**
 * A typed stat a condition changes (8a5e3; the user, 2026-11-19: the changed value as the big number): 15 in the warning color
 * where 30 is typed; clicked, what is typed opens to edit, and back once it loses focus.
 */
function ConditionedNumber({ field, data, readOnly, onFieldChange, style, value }: {
  field: SheetField; data: SheetData; readOnly: boolean; onFieldChange: (fieldId: string, value: SheetFieldValue) => void;
  style?: React.CSSProperties; value: number;
}) {
  const [editing, setEditing] = useState(false);
  const box = React.useRef<HTMLDivElement | null>(null);
  React.useEffect(() => { if (editing) box.current?.querySelector('input')?.focus(); }, [editing]);
  if (editing) {
    return (
      <div ref={box} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setEditing(false); }}>
        <FieldInput field={field} data={data} readOnly={readOnly} onFieldChange={onFieldChange} style={style} />
      </div>
    );
  }
  return (
    <button type="button" aria-label={`${field.label} ${value}, changed by a condition${readOnly ? '' : ': edit what is typed'}`} disabled={readOnly}
      onClick={() => setEditing(true)}
      style={{ ...inputStyle, ...style, color: 'var(--warning)', background: 'none', border: 'none', cursor: readOnly ? 'default' : 'text', fontFamily: 'inherit' }}>
      {value}
    </button>
  );
}

function ChromeBadge({ effect, field }: { effect: FieldEffect; field: SheetField }) {
  // A rank by its name, not its step's number.
  const said = (step: number) => (field.worthField && field.options?.find((o) => o.value === String(step))?.label) || step;
  return (
    <span
      title={`${said(effect.base)} → ${said(effect.value)} (${describeSources(effect)})`}
      style={{
        fontSize: '0.6rem', padding: '0 3px', whiteSpace: 'nowrap',
        color: 'var(--cyan)', border: '1px solid var(--dark-green)',
      }}
    >
      {said(effect.value)}
    </span>
  );
}

function SkillsSection({ section, data, readOnly, onFieldChange, onRoll, effects }: {
  section: SheetSection; data: SheetData; readOnly: boolean;
  onFieldChange: (fieldId: string, value: SheetFieldValue) => void;
  onRoll?: (fieldId: string) => void;
  effects: SheetEffects;
}) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '2px 12px' }}>
      {section.fields.map((field) => {
        // The chrome's level and stat, not the typed ones: this is the number you roll
        // with, and the server resolves the roll the same way. A skill that reads 3 here
        // and rolls at 9 is worse than showing nothing.
        const chromed = effectiveValue(effects, field.id, data[field.id]);
        // A loaded skillplug grants the skill while it is in (p64), and the server resolves
        // the roll the same way - so the BASE has to say so, or the sheet reads 0 for a
        // skill that rolls at 1 and the plug looks broken.
        const plugged = plugFor(data, field.id);
        const lvl = plugged === null ? chromed : Math.max(chromed, plugged);
        const base = lvl + (field.stat ? effectiveValue(effects, field.stat, data[field.stat]) : 0);
        const boost = effects.fields[field.id];
        const adds = rollTotal(data, field.id);
        return (
          <div key={field.id} style={{ display: 'flex', alignItems: 'center', gap: '5px', padding: '1px 4px', background: lvl > 0 ? 'color-mix(in srgb, var(--black) 45%, transparent)' : 'transparent' }}>
            <span style={{ flex: 1, fontSize: '0.68rem', opacity: lvl > 0 ? 1 : 0.6, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {field.label}{lvl > 0 ? ' ●' : ''}
              {plugged !== null && (
                <span style={{ color: 'var(--cyan)' }} title={`Skillplug: granted at level-${plugged} while it is loaded`}> ⏺</span>
              )}
            </span>
            {boost && boost.delta !== 0 && <ChromeBadge effect={boost} field={field} />}
            <ConditionNote effect={boost} label={field.label} inline />
            <input
              aria-label={field.label}
              type="number"
              className="sheet-input"
              style={{ ...inputStyle, width: '30px', textAlign: 'center', padding: '1px 2px', background: 'transparent' }}
              value={data[field.id] === null || data[field.id] === undefined || data[field.id] === '' ? '0' : String(data[field.id])}
              readOnly={readOnly}
              onFocus={(e) => e.target.select()}
              onChange={(e) => onFieldChange(field.id, Number(e.target.value))}
            />
            <button
              onClick={onRoll && field.roll ? () => onRoll(field.id) : undefined}
              disabled={!onRoll || !field.roll}
              aria-label={`Roll ${field.label}`}
              title={onRoll && field.roll ? `Roll ${field.label} (1d10 ${base >= 0 ? '+' : ''}${base})` : 'BASE = level + stat'}
              style={{
                fontSize: '0.68rem', minWidth: '46px', textAlign: 'right', color: 'var(--green)',
                background: 'none', border: 'none', padding: 0, fontFamily: 'inherit',
                cursor: onRoll && field.roll ? 'pointer' : 'default',
                display: 'flex', alignItems: 'center', gap: '2px',
              }}
            >
              {adds ?? (base >= 0 ? `+${base}` : base)} <DiceIcon size={13} />
            </button>
          </div>
        );
      })}
    </div>
  );
}

// Structured weapon rows: every N consecutive fields form one weapon, where
// N is section.columns (default 4, CP:R's name/dmg/skill/rof). Headers come
// from the first row's field labels.
function WeaponsSection({ section, data, readOnly, onFieldChange, onFieldsChange }: {
  section: SheetSection; data: SheetData; readOnly: boolean;
  onFieldChange: (fieldId: string, value: SheetFieldValue) => void;
  onFieldsChange?: (fields: Record<string, string | number>) => void;
}) {
  // Two clicks to clear an entry: the first arms it, the second does it. A stray click
  // on a control that wipes thirty fields is not something to leave one click away.
  const [confirmClear, setConfirmClear] = useState<number | null>(null);
  const perRow = section.columns ?? 4;
  /**
   * Fields into rows of `perRow`, except a fullWidth field, which takes a row to itself.
   * That is what lets an entry carry a notes box without the grid arithmetic collapsing.
   */
  // A field claimed by another's `inlineField` is drawn beside it, not again on its own.
  const inlined = new Set(section.fields.map((f) => f.inlineField).filter(Boolean) as string[]);
  const toRows = (fields: SheetField[]) => {
    const out: SheetField[][] = [];
    let cur: SheetField[] = [];
    for (const f of fields) {
      if (inlined.has(f.id)) continue;
      if (f.fullWidth) {
        if (cur.length) { out.push(cur); cur = []; }
        out.push([f]);
        continue;
      }
      if (f.startsRow && cur.length) { out.push(cur); cur = []; }
      cur.push(f);
      if (cur.length === perRow) { out.push(cur); cur = []; }
    }
    if (cur.length) out.push(cur);
    return out;
  };

  // Sections that repeat an entry (a vehicle and its mounts) collapse the empty ones.
  // Grouped by field count rather than by row count: rows vary in width once one of them
  // spans the grid, so counting rows would slice the groups in the wrong places.
  const groups: SheetField[][][] = [];
  if (section.groupSize) {
    for (let i = 0; i < section.fields.length; i += section.groupSize) {
      groups.push(toRows(section.fields.slice(i, i + section.groupSize)));
    }
  }
  const rowsPerGroup = groups.length ? groups[0].length : 0;
  const rows = section.groupSize ? (groups[0] ?? []) : toRows(section.fields);
  const cell: React.CSSProperties = { padding: '2px 4px', fontSize: '0.7rem' };
  // CP:R keeps its hand-tuned column widths; other row shapes get a generic
  // grid: name column flexes, selects get room, the rest stay compact.
  const widthRow = (rows.find(r => r.length === perRow) ?? rows[0] ?? []);
  /**
   * The name column takes the slack, but only so much of it.
   *
   * `1fr` gave it every spare pixel, which is invisible in a docked panel and absurd in a
   * full tab: at 1600px the weapon NAME box measured 1112px for the word "gun". minmax
   * keeps it flexible downwards - it still shrinks on a narrow pane rather than forcing
   * the row to overflow - and stops it growing past a width a weapon name could ever use.
   */
  const NAME_COL = 'minmax(0, 320px)';
  const gridTemplateColumns = perRow === 4
    ? `${NAME_COL} 70px 130px 44px`
    : widthRow.map((f, i) => (
      i === 0 ? NAME_COL : f.type === 'select' ? '90px' : '56px'
    )).join(' ');

  const hasData = (group: SheetField[][]) =>
    group.some(row => row.some(f => {
      const v = data[f.id];
      return v !== undefined && v !== null && String(v).trim() !== '';
    }));

  // Exactly the entries that hold something, and no more: + ADD is how you get another.
  // A section that can create its own entries shows nothing at all until you add one —
  // an empty row of placeholder text reads like real data at a glance.
  //
  // Derived from the data rather than remembered, which is why the entries you filled in
  // are the ones that come back after a reload.
  const filled = rowsPerGroup ? groups.reduce((n, g, i) => (hasData(g) ? i + 1 : n), 0) : 0;
  const [revealed, setRevealed] = React.useState(0);
  const floor = section.onAdd ? 0 : 1;
  const visibleGroups = rowsPerGroup
    ? Math.min(groups.length, Math.max(filled, revealed, floor))
    : 0;

  // A row shorter than the grid is wide leaves columns free, and CSS grid flows the next
  // row's cells up into them — which is how POW and MASS ended up sharing a line with
  // MOUNT 1. Starting every row at column 1 forces the break.
  const startsLine = (i: number) => (i === 0 ? { gridColumnStart: 1 } : null);

  const labelRow = (row: SheetField[]) => row.map((f, i) => (
    <div
      key={`lbl_${f.id}`}
      style={{ fontSize: '0.55rem', opacity: 0.65, letterSpacing: '1px', padding: '0 4px', ...startsLine(i) }}
    >{f.label}</div>
  ));

  const fullWidthRow = (field: SheetField) => (
    <FullWidthField
      key={field.id} field={field} data={data} readOnly={readOnly}
      onFieldChange={onFieldChange} onFieldsChange={onFieldsChange}
      allFields={section.fields}
    />
  );

  const fieldRow = (row: SheetField[]) => row.map((field, i) => (
    <FieldInput
      key={field.id}
      field={field}
      data={data}
      readOnly={readOnly}
      onFieldChange={onFieldChange}
      onFieldsChange={onFieldsChange}
      style={{ ...cell, ...(field.type === 'number' ? { textAlign: 'center' } : null), ...startsLine(i) }}
    />
  ));

  const hiddenRow = (row: SheetField[]) => !!section.rowHidden && section.rowHidden(row, data);

  // Which entry should carry each row's headings: the first one that shows that row.
  const labelGroupFor = new Map<number, number>();
  groups.forEach((group, gi) => group.forEach((row, ri) => {
    if (!hiddenRow(row) && !labelGroupFor.has(ri)) labelGroupFor.set(ri, gi);
  }));

  if (!rowsPerGroup) {
    return (
      <div style={{ display: 'grid', gridTemplateColumns, gap: '3px 4px', alignItems: 'center' }}>
        {labelRow(rows[0] ?? [])}
        {/* fullWidth means the same thing here as in a grouped section. It used to be
            honoured only there, so a section that did not repeat an entry - the weapons
            table - squeezed its MODS list into the first column and lost the heading with
            it: a chip carrying a sentence of effect text wrapped to one word per line. */}
        {rows.map((row) => (
          <React.Fragment key={row[0].id}>
            {row[0].fullWidth ? fullWidthRow(row[0]) : fieldRow(row)}
          </React.Fragment>
        ))}
      </div>
    );
  }

  return (
    <>
      <div style={{ display: 'grid', gridTemplateColumns, gap: '3px 4px', alignItems: 'center' }}>
        {groups.slice(0, visibleGroups).map((group, gi) => (
          <React.Fragment key={group[0][0].id}>
            {group.map((row, ri) => hiddenRow(row) ? null : (
              <React.Fragment key={row[0].id}>
                {/* Each row of an entry has its own headings — a mount line does not
                    belong under the vehicle line's labels. Shown once, on the first entry
                    that actually shows the row: entries can hide different rows, so
                    "first entry" alone would strand a heading. */}
                {gi > 0 && ri === 0 && (
                  <div style={{ gridColumn: '1 / -1', borderTop: '1px solid var(--green)', opacity: 0.45, margin: '10px 0 6px' }} />
                )}
                {row[0].fullWidth
                  ? fullWidthRow(row[0])
                  : <>{labelGroupFor.get(ri) === gi && labelRow(row)}{fieldRow(row)}</>}
              </React.Fragment>
            ))}
            {!readOnly && hasData(group) && (
              <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end', marginBottom: '2px' }}>
                <button
                  onClick={() => {
                    if (confirmClear !== gi) return setConfirmClear(gi);
                    // Blanked in place rather than shifted up: entries are referenced by
                    // position elsewhere, and closing the gap would silently repoint
                    // anything looking at a later one.
                    const blanks: Record<string, string> = {};
                    group.forEach(r => r.forEach(f => { blanks[f.id] = ''; }));
                    if (onFieldsChange) onFieldsChange(blanks);
                    else Object.keys(blanks).forEach(id => onFieldChange(id, ''));
                    setConfirmClear(null);
                    setRevealed(0);
                  }}
                  onBlur={() => setConfirmClear(c => (c === gi ? null : c))}
                  style={{
                    background: 'none', cursor: 'pointer', fontFamily: 'inherit',
                    fontSize: '0.55rem', letterSpacing: '1px', padding: '1px 6px',
                    border: `1px solid ${confirmClear === gi ? '#ff4444' : 'var(--green)'}`,
                    color: confirmClear === gi ? '#ff4444' : 'var(--green)',
                    opacity: confirmClear === gi ? 1 : 0.5,
                  }}
                >
                  {confirmClear === gi ? 'REMOVE — CONFIRM' : 'REMOVE'}
                </button>
              </div>
            )}
          </React.Fragment>
        ))}
      </div>
      {!readOnly && visibleGroups < groups.length && (
        <button
          onClick={() => {
            // A section that seeds its entries writes one; otherwise ADD just reveals the
            // next blank row, which is what weapons and spells still do.
            const seed = section.onAdd?.(visibleGroups + 1);
            if (seed && onFieldsChange) onFieldsChange(seed);
            else setRevealed(visibleGroups + 1);
          }}
          style={{
            marginTop: '6px', background: 'none', border: '1px solid var(--green)',
            color: 'var(--green)', cursor: 'pointer', fontFamily: 'inherit',
            fontSize: '0.6rem', letterSpacing: '2px', padding: '2px 10px', opacity: 0.8,
          }}
        >
          + ADD
        </button>
      )}
    </>
  );
}

// Spell rows: weapons-style chunked rows plus a CAST button per row. The
// server rolls the row's damage dice (if any) and spends its Effort cost.
function SpellsSection({ section, data, readOnly, onFieldChange, onCastSpell }: {
  section: SheetSection; data: SheetData; readOnly: boolean;
  onFieldChange: (fieldId: string, value: SheetFieldValue) => void;
  onCastSpell?: (index: number) => void;
}) {
  const perRow = section.columns ?? 4;
  const rows: SheetField[][] = [];
  for (let i = 0; i < section.fields.length; i += perRow) rows.push(section.fields.slice(i, i + perRow));
  const cell: React.CSSProperties = { padding: '2px 4px', fontSize: '0.7rem' };
  const gridTemplateColumns = `${(rows[0] ?? []).map((_f, i) => (i <= 1 ? '1fr' : '52px')).join(' ')} 52px`;
  return (
    <div style={{ display: 'grid', gridTemplateColumns, gap: '3px 4px', alignItems: 'center' }}>
      {(rows[0] ?? []).map(f => (
        <div key={f.id} style={{ fontSize: '0.55rem', opacity: 0.65, letterSpacing: '1px', padding: '0 4px' }}>{f.label}</div>
      ))}
      <div style={{ fontSize: '0.55rem', opacity: 0.65, letterSpacing: '1px', padding: '0 4px' }}>CAST</div>
      {rows.map((row, rowIdx) => {
        const named = String(data[row[0].id] ?? '').trim() !== '';
        const castable = named && !!onCastSpell;
        return (
          <React.Fragment key={row[0].id}>
            {row.map((field) => (
              <FieldInput
                key={field.id}
                field={field}
                data={data}
                readOnly={readOnly}
                onFieldChange={onFieldChange}
                style={{ ...cell, ...(field.type === 'number' ? { textAlign: 'center' } : null) }}
              />
            ))}
            <button
              onClick={castable ? () => onCastSpell!(rowIdx + 1) : undefined}
              disabled={!castable}
              title={castable ? 'Cast: rolls the damage dice and spends the Effort cost' : 'Name the spell first'}
              style={{
                background: 'none', border: '1px solid var(--green)', color: 'var(--green)',
                fontFamily: 'inherit', fontSize: '0.6rem', letterSpacing: '1px', padding: '3px 2px',
                cursor: castable ? 'pointer' : 'default', opacity: castable ? 1 : 0.35,
              }}
            >
              CAST
            </button>
          </React.Fragment>
        );
      })}
    </div>
  );
}

interface AbilityItem {
  name?: string;
  cost?: string | number;
  attr?: string;
  die?: string;
  effect?: string;
}

function AbilityListSection({ section, data, readOnly, onFieldChange, onRollAbility, onResistDrain }: {
  section: SheetSection; data: SheetData; readOnly: boolean;
  onFieldChange: (fieldId: string, value: SheetFieldValue) => void;
  onRollAbility?: (formula: string, label: string) => void;
  onResistDrain?: (drainValue: number, attr: string, label: string) => void;
}) {
  const fieldId = section.fields[0]?.id ?? '';
  const config = section.listConfig ?? {};
  const costLabel = config.costLabel ?? 'COST';
  const rollLabel = config.rollLabel ?? 'ROLL';
  const attrs = config.attrs ?? [];
  const hasAttrs = attrs.length > 0;
  const isDrain = costLabel === 'DRAIN';

  const parseItems = (raw: unknown): AbilityItem[] => {
    try {
      const parsed = JSON.parse(String(raw ?? '[]'));
      if (Array.isArray(parsed)) return parsed;
    } catch { /* ignore corrupt JSON */ }
    return [];
  };

  // Local state so rapid edits across columns don't lose each other to the
  // parent's debounce cycle. Syncs from parent only when external changes
  // arrive (server push, admin edit) — detected by reference inequality.
  const [items, setItems] = useState<AbilityItem[]>(() => parseItems(data[fieldId]));
  const prevRaw = React.useRef(data[fieldId]);
  useEffect(() => {
    if (data[fieldId] !== prevRaw.current) {
      prevRaw.current = data[fieldId];
      setItems(parseItems(data[fieldId]));
    }
  }, [data[fieldId]]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = (next: AbilityItem[]) => {
    setItems(next);
    onFieldChange(fieldId, JSON.stringify(next));
  };
  const update = (idx: number, key: keyof AbilityItem, val: string | number) =>
    save(items.map((item, i) => i === idx ? { ...item, [key]: val } : item));
  const add = () => save([...items, {}]);
  const remove = (idx: number) => save(items.filter((_, i) => i !== idx));

  const buildFormula = (item: AbilityItem): string | null => {
    const { attr, die } = item;
    if (attr && die) return `pool:@${attr}+${die}`;
    if (attr) return `pool:@${attr}`;
    if (die) return String(die);
    return null;
  };

  const cols = hasAttrs
    ? (isDrain ? '2fr 46px 80px 54px 1fr 36px 36px 22px' : '2fr 46px 80px 54px 1fr 36px 22px')
    : '2fr 46px 54px 1fr 36px 22px';

  const inp: React.CSSProperties = { ...inputStyle, padding: '2px 4px', fontSize: '0.7rem' };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
      {items.length > 0 && (
        <div style={{ display: 'grid', gridTemplateColumns: cols, gap: '3px 4px' }}>
          {['NAME', costLabel, ...(hasAttrs ? ['ATTR'] : []), 'DICE', 'EFFECT', rollLabel, ...(isDrain ? ['RES'] : []), ''].map((h, i) => (
            <div key={i} style={{ fontSize: '0.55rem', opacity: 0.65, letterSpacing: '1px', padding: '0 4px' }}>{h}</div>
          ))}
        </div>
      )}
      {items.map((item, idx) => {
        const formula = buildFormula(item);
        const canRoll = !!formula && !!onRollAbility && !!item.name;
        const drainValue = parseFloat(String(item.cost ?? ''));
        const canResist = isDrain && !!onResistDrain && !!item.attr && !isNaN(drainValue) && drainValue > 0;
        return (
          <div key={idx} style={{ display: 'grid', gridTemplateColumns: cols, gap: '3px 4px', alignItems: 'center' }}>
            <input type="text" aria-label="Name" className="sheet-input" style={inp}
              value={item.name ?? ''} placeholder="Power name" readOnly={readOnly}
              onChange={e => update(idx, 'name', e.target.value)} />
            <input type="number" aria-label={costLabel} className="sheet-input"
              style={{ ...inp, textAlign: 'center' }} step="0.25"
              value={item.cost ?? ''} placeholder="0.5" readOnly={readOnly}
              onChange={e => update(idx, 'cost', e.target.value)} />
            {hasAttrs && (
              <select aria-label="Attribute" className="sheet-input" style={inp}
                value={item.attr ?? ''} disabled={readOnly}
                onChange={e => update(idx, 'attr', e.target.value)}>
                <option value="">—</option>
                {attrs.map(a => <option key={a.value} value={a.value}>{a.label}</option>)}
              </select>
            )}
            <input type="text" aria-label="Dice" className="sheet-input"
              style={{ ...inp, textAlign: 'center' }}
              value={item.die ?? ''} placeholder="0" readOnly={readOnly}
              onChange={e => update(idx, 'die', e.target.value)} />
            <input type="text" aria-label="Effect" className="sheet-input" style={inp}
              value={item.effect ?? ''} placeholder="Description" readOnly={readOnly}
              onChange={e => update(idx, 'effect', e.target.value)} />
            <button
              onClick={canRoll ? () => onRollAbility!(formula!, item.name ?? 'Ability') : undefined}
              disabled={!canRoll}
              title={canRoll ? `Roll ${item.name}: ${formula}` : 'Set name + attr/dice to enable roll'}
              style={{
                background: 'none', border: '1px solid var(--green)', color: 'var(--green)',
                fontFamily: 'inherit', fontSize: '0.6rem', letterSpacing: '1px', padding: '2px',
                cursor: canRoll ? 'pointer' : 'default', opacity: canRoll ? 1 : 0.35,
                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '2px',
              }}
            >
              <DiceIcon size={11} />
            </button>
            {isDrain && (
              <button
                onClick={canResist ? () => onResistDrain!(drainValue, item.attr!, `${item.name ?? 'Spell'} Drain`) : undefined}
                disabled={!canResist}
                title={canResist ? `Resist ${item.name} Drain (DV ${drainValue}): WIL + attr pool` : 'Set attr and numeric drain to enable'}
                style={{
                  background: 'none', border: '1px solid var(--warning)', color: 'var(--warning)',
                  fontFamily: 'inherit', fontSize: '0.5rem', letterSpacing: '0.5px', padding: '2px 1px',
                  cursor: canResist ? 'pointer' : 'default', opacity: canResist ? 1 : 0.3,
                }}
              >RES</button>
            )}
            <button
              onClick={!readOnly ? () => remove(idx) : undefined}
              disabled={readOnly}
              aria-label="Remove"
              style={{
                background: 'none', border: '1px solid var(--green)', color: 'var(--green)',
                fontFamily: 'inherit', fontSize: '0.75rem', padding: '1px 4px',
                cursor: readOnly ? 'default' : 'pointer', opacity: readOnly ? 0.35 : 0.7,
              }}
            >×</button>
          </div>
        );
      })}
      {!readOnly && (
        <button onClick={add} style={{
          alignSelf: 'flex-start', marginTop: '4px',
          background: 'none', border: '1px solid var(--green)', color: 'var(--green)',
          fontFamily: 'inherit', fontSize: '0.6rem', letterSpacing: '1px', padding: '3px 10px',
          cursor: 'pointer',
        }}>+ ADD</button>
      )}
    </div>
  );
}

function ListSection({ section, data, readOnly, onFieldChange, onOpenLink }: {
  section: SheetSection; data: SheetData; readOnly: boolean;
  onFieldChange: (fieldId: string, value: SheetFieldValue) => void;
  onOpenLink?: (source: NonNullable<SheetField['source']>) => void;
}) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
      {section.fields.map((field) => (
        <div key={field.id} title={field.hint}>
          <div style={{ fontSize: '0.6rem', opacity: 0.65, letterSpacing: '1px', marginBottom: '2px' }}>{field.label}</div>
          <FieldInput field={field} data={data} readOnly={readOnly} onFieldChange={onFieldChange} onOpenLink={onOpenLink} />
        </div>
      ))}
    </div>
  );
}

/**
 * A section with its retired fields dropped, or null if that empties it.
 *
 * A retired field is one something else has replaced (see SheetField.retired). It stays on
 * screen while it still holds text - the old Gear box has real notes typed into it on
 * sheets that predate the INVENTORY rows - and disappears once emptied, so nobody loses
 * anything and nobody new is handed a box that has been superseded.
 *
 * Untouched sections are returned as they are rather than rebuilt: the cheap path is the
 * one every section but one takes, and a new object each render would defeat the memos
 * downstream of it.
 *
 * Not for a section with `groupSize`, which counts fields to find its rows.
 */
function dropEmptyRetired(section: SheetSection, data: SheetData): SheetSection | null {
  if (!section.fields.some((f) => f.retired)) return section;
  const fields = section.fields.filter(
    (f) => !f.retired || String(data[f.id] ?? '').trim() !== '',
  );
  if (fields.length === section.fields.length) return section;
  // A section that was only the retired field goes with it, rather than leaving a heading
  // over nothing.
  return fields.length === 0 ? null : { ...section, fields };
}

export function SheetRenderer({ conditionsOn, aimedAt, opensOn, showTab, onLevelUp, template, data, readOnly = false, useOnly = false, onFieldChange, portraitUrl, portraitCrop, onPortraitUpload, onCropPortrait, portraitShadow, onTogglePortraitShadow, onOpenLink, onRoll, onDeathSave, onStabilize, allowFumbleShield = false, xpRate, encumbranceEnforced = false, hiddenTabs, onCastSpell, onRollAbility, onResistDrain, onFieldsChange, onSectionAction, gm = false, npc = false, onChoices, choicesRefused, onLevel, onRecoverySpend, recoveryOpen, onRestTake, onItem, onCast, onGearRoll, onReadGearDice, onReadGearLines, onGearCount, onSpend, onImprove, vitals, carryingShown = true, playersChangeGear = true }: SheetRendererProps) {
  // The vitals strip's REST ▾ (8s3c): the sheet's own RESTS, where this character has a rest to take from here or the GM
  // has called one; on the player's own sheet, beside the strip.
  const restView = vitals && !readOnly && onRestTake && template.resting ? restSection(template.resting, data as Record<string, unknown>, gm) : null;
  const restCalled = !!restView?.call;
  const stripRests = restView && (restView.buttons.length > 0 || restCalled)
    ? <RestSection resting={template.resting} data={data as Record<string, unknown>} readOnly={readOnly} gm={gm} onChoices={onChoices}
        onRecoverySpend={onRecoverySpend} recoveryOpen={recoveryOpen} onRestTake={onRestTake}
        refused={template.sections.some((s) => s.layout === 'choices' || s.layout === 'rests') ? null : choicesRefused} />
    : undefined;
  const ownTabs = (template.tabs ?? ['SHEET']).filter(t => !hiddenTabs?.includes(t));
  // ACTIONS (2026-12-16), in a game made in the builder: a tab of its own, beside the layout's.
  const tabs = withActionsTab(ownTabs, template);
  // The tab it opens on: the one the template names (a built system's starter opens on STATS,
  // with CHARACTER first in the row), else the first.
  const firstTab = opensOn && tabs.includes(opensOn) ? opensOn : template.opens && tabs.includes(template.opens) ? template.opens : tabs[0];
  const [activeTab, setActiveTab] = useState(firstTab);
  // A tab asked for from outside, each ask once (2026-12-17: an attack turns the sheet to ACTIONS): set while drawing, as React has a
  // prop change met, never in an effect; one the sheet hasn't is let be.
  const [asked, setAsked] = useState(showTab?.at);
  if (showTab && showTab.at !== asked) {
    setAsked(showTab.at);
    if (tabs.includes(showTab.tab)) setActiveTab(showTab.tab);
  }
  // What the character's chrome is doing to their numbers. Computed once for the whole
  // sheet rather than per field: it reads the cyberware list, which every stat and skill
  // would otherwise re-read and re-scan for itself.
  // A custom system's picks show on its fields as CWN's chrome does (7a3b2), and its items' (7e3b); the built-in games as before.
  const effects = useMemo(() => (effectsWorked(template, data as Record<string, unknown>) ? choiceEffects(data as Record<string, unknown>, template) : sheetEffects(data, template)), [data, template]);
  // What made the maximum, for the vitals box's MAX on hover, as the HEALTH section it stands in for said it (8s3c).
  const maxBonus = template.header?.hpMaxField ? effects.fields[template.header.hpMaxField] : undefined;
  // MAX set by hand over a formula (8s4a): the ADJUST the server keeps, said beside the bonus.
  const adjust = Number.isInteger((data as Record<string, unknown>)._max_adjust) ? (data as Record<string, unknown>)._max_adjust as number : 0;
  const shownMax = vitals?.token?.hp_max;
  const maxNote = adjust && typeof shownMax === 'number'
    ? `${shownMax - adjust - (maxBonus?.delta ?? 0)} → ${shownMax} (${[maxBonus?.delta ? describeSources(maxBonus) : null, `adjusted ${adjust > 0 ? '+' : ''}${adjust}`].filter(Boolean).join(', ')})`
    : maxBonus?.delta ? `${maxBonus.base} → ${maxBonus.value} (${describeSources(maxBonus)})` : undefined;
  // How many carried weapon rows this template declares. Counted rather than imported, so
  // the stash cannot disagree with the sheet it is moving weapons into.
  const weaponRows = useMemo(
    () => template.sections
      .flatMap((s) => s.fields ?? [])
      .filter((f) => /^weapon\d+_name$/.test(f.id)).length,
    [template],
  );
  // If the active tab gets hidden (house rule toggled off), the first visible one is shown: worked out while drawing, never set
  // in an effect (react-hooks/set-state-in-effect), and back on the one picked if it shows again.
  const shownTab = tabs.includes(activeTab) || tabs.length === 0 ? activeTab : firstTab;
  // LUCK declared for the next roll (CP:R: declare before rolling; any spend
  // also negates a natural-1 fumble). Consumed and reset by the next roll.
  const effectiveAllowFumbleShield = allowFumbleShield && template.allowFumbleShield !== false;
  const [armedLuck, setArmedLuck] = useState(0);
  const [armedNegate, setArmedNegate] = useState(false);
  // A custom system's field with more than one roll, or a roll with changes, asks first (6b2b).
  // `given`: a roll a feature gives (2026-12-28), what it may be rolled `of`, and what is done once it is.
  const [choosing, setChoosing] = useState<{ field: SheetField; given?: GivenAsk; of?: { id: string; label: string }[]; then?: () => void; hit?: AskHit } | null>(null);
  const luckLeft = template.luck ? luckNowOf((data as Record<string, unknown>)[WORKED_KEY]) : null;
  // A weapon's HIT that is a skill's roll (2026-12-29; mockup weapon-rolls, answer 2A): asks where there is a change to pick or a point to spend.
  const askHit = (hit: AskHit) => {
    const spends = !!luckLeft && luckLeft.current > 0 && spendsOn(template.luck, hit.roll.id);
    if (!hit.roll.changes.length && !spends) { hit.onRoll([]); return; }
    choosing?.hit?.onCancel();
    setChoosing({ field: { id: hit.roll.id, label: hit.label, type: 'number', customRolls: [hit.roll] }, hit });
  };
  const rollHit = (hit: AskHit, changes: string[]) => {
    const luck = armedLuck > 0 && spendsOn(template.luck, hit.roll.id) ? armedLuck : undefined;
    hit.onRoll(changes, luck);
    if (luck) setArmedLuck(0);
  };
  const rollNow = (asked: string, pick?: RollPick) => {
    if (!onRoll) return;
    const field = template.sections.flatMap((s) => s.fields).find((f) => f.id === asked);
    const fieldId = field ? rolledStat(field) : asked;
    // A pick only when the chooser made one, so every other roll calls onRoll as it always has.
    // A game made in the builder's luck (8c6) is spent only on a roll it is on; any other roll keeps it set aside.
    const spends = !template.luck || spendsOn(template.luck, pick?.rollId ?? field?.customRolls?.[0]?.id);
    const luck = armedLuck > 0 && spends ? armedLuck : undefined;
    if (pick) onRoll(fieldId, luck, armedNegate || undefined, pick);
    else onRoll(fieldId, luck, armedNegate || undefined);
    if (spends) setArmedLuck(0);
    setArmedNegate(false);
  };
  const handleRoll = onRoll
    ? (fieldId: string) => {
        const field = template.sections.flatMap((s) => s.fields).find((f) => f.id === fieldId);
        const rolls = field?.customRolls ?? [];
        if (field && (rolls.length > 1 || rolls.some((r) => r.changes.length))) setChoosing({ field });
        else rollNow(fieldId);
      }
    : undefined;
  /** A feature's own roll (sheets/featureRolls.ts): asked first where it has changes, or could be for one of several. */
  const rollGiven: RollGiven | undefined = onRoll && ((f, rollId, paid, then) => {
    const roll = template.rolls?.find((r) => r.id === rollId);
    if (!roll) return;
    const given = { feature: f.id, ...paid };
    const labels = new Map(template.sections.flatMap((s) => s.fields).map((x) => [rolledStat(x), x.label]));
    const of = rolledFor(roll, (id) => labels.get(id));
    if (of.length || roll.changes.length) return setChoosing({ field: { id: roll.fields[0] ?? '', label: roll.label, type: 'number', customRolls: [roll] }, given, of, then });
    rollNow(roll.fields[0] ?? '', { rollId, changes: [], given });
    then?.();
  });
  // Remembered in this browser by game (the user, 2026-12-09: they reopened when the tab was opened again).
  const { shut: closedSections, toggle } = useSectionFolds(template.id);

  /**
   * The last change to what is running, so it can be put back.
   *
   * Only pharmaceuticals have this, and only because the x is a one-way door: it bills
   * System Strain, which is the correct reading of the rules and a harsh answer to a
   * misclick. So the change is snapshotted rather than the button softened.
   *
   * It lives here rather than in PharmaSection because ending your only drug unmounts that
   * component, and that is exactly when somebody wants the change back.
   */
  const [pharmaUndo, setPharmaUndo] = useState<
    { label: string; before: Record<string, string | number> } | null
  >(null);

  /**
   * Apply a pharmaceutical change, remembering what it overwrote.
   *
   * Only the fields being written are captured, so undoing puts back exactly what this
   * change touched and nothing else. It is one step deep on purpose: two would need a
   * stack, and the button exists for the press you did not mean rather than as history.
   */
  const applyPharma = React.useCallback((
    fields: Record<string, string | number>, label: string,
  ) => {
    if (!onFieldsChange) return;
    const before: Record<string, string | number> = {};
    for (const key of Object.keys(fields)) {
      const value = data[key];
      // Arrays are stored as JSON on the sheet, which is the form these fields write, so
      // a restored value round-trips rather than arriving as "[object Object]".
      before[key] = typeof value === 'number' ? value
        : Array.isArray(value) ? JSON.stringify(value)
          : String(value ?? '');
    }
    setPharmaUndo({ label, before });
    onFieldsChange(fields);
  }, [data, onFieldsChange]);

  const undoPharma = () => {
    if (!pharmaUndo || !onFieldsChange) return;
    onFieldsChange(pharmaUndo.before);
    setPharmaUndo(null);
  };

  /**
   * CONSUME on an inventory row that holds a drug.
   *
   * Here rather than inside InventorySection because that table is on all four systems and
   * this rule is Cities Without Number's. Readied only: injecting is a Main Action (p60)
   * and reaching a Stowed item is another (p48), so a dose you have not readied is not one
   * you can take this turn. The disabled button says exactly that.
   */
  const loadAction: RowAction | undefined = useMemo(() => {
    if (!hasSkillplugs(template.id) || !onFieldsChange) return undefined;
    return {
      label: 'LOAD',
      applies: (item) => loadable(data, item).plug !== null,
      enabled: (item) => loadable(data, item).ok,
      title: (item) => loadable(data, item).why,
      onAct: (index) => {
        const fields = loadFromRow(data, index);
        if (fields) onFieldsChange(fields);
      },
    };
  }, [template.id, data, onFieldsChange]);

  const consumeAction: RowAction | undefined = useMemo(() => {
    if (!hasPharma(template.id) || !onFieldsChange) return undefined;
    return {
      label: 'CONSUME',
      applies: (item) => consumable(item).drug !== null,
      enabled: (item) => consumable(item).ok,
      title: (item) => consumable(item).why,
      onAct: (index) => {
        const fields = takeDoseFromRow(data, index);
        if (!fields) return;
        const name = readInventory(data)[index]?.name ?? 'DOSE';
        applyPharma(fields, `CONSUME ${name.toUpperCase()}`);
      },
    };
  }, [template.id, data, onFieldsChange, applyPharma]);

  const sectionsForTab = template.sections
    .filter(s => (s.tab ?? tabs[0]) === shownTab)
    // With the strip's REST ▾, the RESTS section isn't drawn as well: one place to rest (the user, 2026-11-17).
    .filter(s => !(stripRests && s.layout === 'rests'))
    // Nor a section that is only the token's HP and max, which the box shows (the user, 2026-11-17); one with more stays.
    .filter(s => !(vitals && !readOnly && s.fields.length > 0 && s.fields.every((f) => f.source === 'token_hp' || f.source === 'token_hp_max')))
    .map(s => dropEmptyRetired(s, data))
    .filter(s => s !== null) as SheetSection[];
  const tabHasRolls = sectionsForTab.some(s => s.fields.some(f => f.roll));
  // Every field on the sheet, for looking up a `maxField` that lives in another block.
  const allFields = React.useMemo(
    () => template.sections.flatMap(s => s.fields ?? []), [template]);

  return (
    // Every {formula} in words read on this character (2026-12-22).
    <WordNumbersContext.Provider value={workedOn(data as Record<string, unknown>).words}>
    <GmContext.Provider value={gm}>
    <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
      <style>{`
        .sheet-input::-webkit-outer-spin-button, .sheet-input::-webkit-inner-spin-button { -webkit-appearance: none; margin: 0; }
        .sheet-input[type=number] { -moz-appearance: textfield; appearance: textfield; }
        .sheet-input:focus { outline: 1px solid var(--green); }
        /* The sheet body scrolls itself rather than through the window's content box, so
           it never picked up the themed scrollbar the windows use and was drawing the
           browser's default 15px one. Same bar as everywhere else, and narrower. */
        .sheet-scroll { scrollbar-width: thin; scrollbar-color: var(--dark-green) var(--black); }
        .sheet-scroll::-webkit-scrollbar { width: 8px; }
        .sheet-scroll::-webkit-scrollbar-track { background: var(--black); }
        .sheet-scroll::-webkit-scrollbar-thumb { background: var(--dark-green); border: 1px solid var(--green); }
        .sheet-input::placeholder { color: var(--green); opacity: 0.3; font-style: italic; }
      `}</style>

      <SheetHeaderBlock onLevelUp={readOnly ? undefined : onLevelUp} template={template} data={data} portraitUrl={portraitUrl} portraitCrop={portraitCrop} onPortraitUpload={onPortraitUpload} onCropPortrait={onCropPortrait} portraitShadow={portraitShadow} onTogglePortraitShadow={onTogglePortraitShadow} onOpenLink={onOpenLink} onFieldChange={onFieldChange} onFieldsChange={onFieldsChange} onPharmaChange={applyPharma} pharmaUndo={pharmaUndo} onUndoPharma={undoPharma} readOnly={readOnly} onDeathSave={onDeathSave} onStabilize={onStabilize} armedLuck={armedLuck} setArmedLuck={setArmedLuck} armedNegate={armedNegate} setArmedNegate={setArmedNegate} allowFumbleShield={effectiveAllowFumbleShield} xpRate={xpRate} canRoll={!!onRoll} vitals={readOnly ? undefined : vitals} rests={stripRests} restCalled={restCalled} maxNote={maxNote}
        gauges={gaugesNowOf(template.gauges, (data as Record<string, unknown>)[WORKED_KEY], npc)}
        onGauge={onChoices && (!readOnly || useOnly) ? (gauge, way, amount) => onChoices({ kind: 'gauge', gauge, way, amount }) : undefined} />

      {/* The sheet body, and the thing that actually scrolls — not the window's own
          content box, which sits outside it. The right padding is what keeps the
          scrollbar off whatever is beside it: at 4px the resize grip of a full-width
          textarea ended up close enough to the bar that reaching for it caught the
          bar instead. The gutter is reserved whether or not it is scrolling, so the
          layout does not jump the moment a tab grows past the window. */}
      <div className="sheet-scroll" style={{
        flex: 1, overflowY: 'auto', minHeight: 0, display: 'flex', flexDirection: 'column',
        gap: '6px', paddingRight: '18px', scrollbarGutter: 'stable',
      }}>
        {choosing && onRoll && (
          <RollChooser key={`${choosing.given?.feature ?? ''}:${choosing.field.id}:${choosing.field.label}`} field={choosing.field} data={data} of={choosing.of} reasonsFor={(rollId) => joined(turnedOn(template.conditionPicks ?? [], parseOnToken(vitals?.token?.conditions ?? conditionsOn), rollId), choosing.hit?.reasons ?? [])} onCancel={() => { choosing.hit?.onCancel(); setChoosing(null); }}
            luck={choosing.hit && template.luck && luckLeft && luckLeft.current > 0 && spendsOn(template.luck, choosing.hit.roll.id) ? { rule: template.luck, now: luckLeft, armed: armedLuck, onArm: setArmedLuck } : undefined}
            onRoll={(pick, of) => { if (choosing.hit) rollHit(choosing.hit, pick.changes); else rollNow(of ?? choosing.field.id, choosing.given ? { ...pick, given: choosing.given } : pick); choosing.then?.(); setChoosing(null); }} />
        )}
        {tabHasRolls && (
          <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: '4px', fontSize: '0.6rem', opacity: 0.55, letterSpacing: '1px' }}>
            {onRoll ? <>click <DiceIcon size={11} /> to roll</> : <>rolls land in the dice tray</>}
          </div>
        )}
        {shownTab === ACTIONS_TAB && hasActions(template) && (
          <ActionsTab conditionsOn={vitals?.token?.conditions ?? conditionsOn} aimedAt={aimedAt} template={template} data={data} readOnly={readOnly} useOnly={useOnly} effects={effects} onFieldChange={onFieldChange} onChoices={onChoices}
            onGearRoll={onGearRoll} onAskHit={askHit} onReadGearLines={onReadGearLines} onGearCount={onGearCount} onRoll={handleRoll} onRollGiven={rollGiven} refused={choicesRefused} shut={closedSections} toggle={toggle}
            gm={gm} columnsLocked={playersChangeGear === false && !gm} onReadGearDice={onReadGearDice} onItem={onItem} onCast={onCast} rests={template.resting?.rests} />
        )}
        {/* A custom system's CARRYING (8a6a), at the top of the tab its INVENTORY is on, as CWN's count is. */}
        {carryingShown && sectionsForTab.some((s) => s.layout === 'inventory') && <CarryingBlock data={data} noToken={!!vitals && !readOnly && !vitals.token} />}
        {sectionsForTab.map((section) => {
          const open = !closedSections.has(section.id);
          return (
            <div key={section.id}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <button
                  onClick={() => toggle(section.id)}
                  style={{
                    background: 'none', border: 'none', color: 'var(--green)', cursor: 'pointer',
                    fontFamily: 'inherit', fontSize: '0.62rem', letterSpacing: '2px', opacity: 0.7,
                    padding: '2px 0', textAlign: 'left', flex: 1,
                  }}
                >
                  {open ? '▾' : '▸'} ─── {section.label} ───
                </button>
                {/* In the header bar rather than inside the section, so collapsing the
                    section does not take it with them. */}
                {section.headerAction && onSectionAction && (
                  <button
                    onClick={() => onSectionAction(section.id)}
                    style={{
                      background: 'none', border: '1px solid var(--green)', color: 'var(--green)',
                      cursor: 'pointer', fontFamily: 'inherit', fontSize: '0.55rem',
                      letterSpacing: '1px', padding: '1px 8px', whiteSpace: 'nowrap',
                    }}
                  >
                    {section.headerAction}
                  </button>
                )}
              </div>
              {open && (
                <div style={{ padding: '4px 0 6px' }}>
                  {section.layout === 'grid' && <GridSection section={section} allFields={allFields} data={data} readOnly={readOnly} onFieldChange={onFieldChange} onRoll={handleRoll} effects={effects}
                    marks={template.improve ? { improve: template.improve, states: markStates(template.improve, data as Record<string, unknown>), onImprove: readOnly ? undefined : onImprove } : undefined} />}
                  {section.layout === 'skills' && <SkillsSection section={section} data={data} readOnly={readOnly} onFieldChange={onFieldChange} onRoll={handleRoll} effects={effects} />}
                  {section.layout === 'weapons' && <WeaponsSection section={section} data={data} readOnly={readOnly} onFieldChange={onFieldChange} onFieldsChange={onFieldsChange} />}
                  {section.layout === 'spells' && <SpellsSection section={section} data={data} readOnly={readOnly} onFieldChange={onFieldChange} onCastSpell={onCastSpell} />}
                  {section.layout === 'ability_list' && <AbilityListSection section={section} data={data} readOnly={readOnly} onFieldChange={onFieldChange} onRollAbility={onRollAbility} onResistDrain={onResistDrain} />}
                  {section.layout === 'inventory' && <InventorySection section={section} data={data} readOnly={readOnly} useOnly={useOnly} onFieldChange={onFieldChange} rowActions={[consumeAction, loadAction].filter(Boolean) as RowAction[]}
                    itemsShown={template.items} kinds={template.actions?.kinds} gm={gm} columnsLocked={playersChangeGear === false && !gm} onItem={onItem} onReadGearDice={onReadGearDice} refused={choicesRefused} />}
                  {section.layout === 'weapon_stash' && <WeaponStashSection section={section} data={data} readOnly={readOnly} onFieldChange={onFieldChange} onFieldsChange={onFieldsChange} rows={weaponRows} />}
                  {section.layout === 'encumbrance' && <EncumbranceSection section={section} data={data} readOnly={readOnly} onFieldChange={onFieldChange} enforced={encumbranceEnforced} />}
                  {section.layout === 'cyberware' && <CyberwareSection section={section} template={template} data={data} readOnly={readOnly} onFieldChange={onFieldChange} />}
                  {section.layout === 'choices' && <ChoicesSection game={template.id} pointsHere={!template.levels} onLevel={template.levels || readOnly ? undefined : onLevel} spells={template.items?.list} levelsFixed={!!template.levels} creation={!template.creation ? 'off' : flowState(template, data as Record<string, unknown>) === 'going' ? 'going' : 'done'} lists={template.choices ?? []} data={data as Record<string, unknown>} readOnly={readOnly} useOnly={useOnly} gm={gm} onChoices={onChoices} onRollGiven={rollGiven} refused={choicesRefused} onRecoverySpend={onRecoverySpend} recoveryOpen={recoveryOpen}
                    recoveryElsewhere={template.sections.some((s) => s.layout === 'rests')} />}
                  {section.layout === 'choices' && <LevelRecord template={template} data={data as Record<string, unknown>} gm={gm} onLevel={readOnly ? undefined : onLevel} />}
                  {section.layout === 'spend' && <SpendSection spend={template.spend} lists={template.choices ?? []} data={data as Record<string, unknown>} word={wordFor(template.id, 'xp', 'short', 'XP').toUpperCase()}
                    gm={gm} onSpend={readOnly ? undefined : onSpend} refused={template.sections.some((s) => s.layout === 'choices' || s.layout === 'rests') ? null : choicesRefused} />}
                  {section.layout === 'rests' && <RestSection resting={template.resting} data={data as Record<string, unknown>} readOnly={readOnly} gm={gm} onChoices={onChoices}
                    onRecoverySpend={onRecoverySpend} recoveryOpen={recoveryOpen} onRestTake={onRestTake}
                    refused={template.sections.some((s) => s.layout === 'choices') ? null : choicesRefused} />}
                  {(section.layout === 'list' || section.layout === 'notes') && <ListSection section={section} data={data} readOnly={readOnly} onFieldChange={onFieldChange} onOpenLink={onOpenLink} />}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {tabs.length > 1 && (
        <div style={{ display: 'flex', border: '1px solid var(--green)', borderBottom: 'none', marginTop: '8px', flex: '0 0 auto' }}>
          {tabs.map((tab, i) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              style={{
                flex: 1, padding: '7px 4px', background: shownTab === tab ? 'color-mix(in srgb, var(--black) 50%, transparent)' : 'none',
                border: 'none',
                borderRight: i < tabs.length - 1 ? '1px solid var(--green)' : 'none',
                color: 'var(--green)',
                fontFamily: 'inherit', fontSize: '0.62rem', letterSpacing: '1px', cursor: 'pointer',
                opacity: shownTab === tab ? 1 : 0.55,
              }}
            >
              {tab}
            </button>
          ))}
        </div>
      )}
    </div>
    </GmContext.Provider>
    </WordNumbersContext.Provider>
  );
}
