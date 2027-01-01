import React, { useState } from 'react';
import type { SheetData, SheetFieldValue, SheetTemplate } from '../sheets/types';
import type { SheetEffects } from '../sheets/cyberwareEffects';
import type { GearDiceRead } from '../sheets/gearDice';
import { INVENTORY_FIELD, readInventory, writeInventory, type InventoryItem } from '../sheets/inventory';
import { equippedLine, itemLines, itemsWorkedOn, slotCounters, spellSlots, withKinds, withSpellsSaid, type ItemAction } from '../sheets/gearItems';
import { workedOn, type ChoicesAction, spentAfterClick } from '../sheets/choicesShown';
import { isHitColumn, shownCells, diceRead, valueText, type Cell, type GearCount, type LineColumns } from '../sheets/gearTypes';
import { wayOfLine } from '../sheets/attackWays';
import { ArmorTag } from './ArmorTag';
import { isSkillHit } from '../sheets/skillHit';
import type { AskHit } from '../sheets/rollChanges';
import { aimedReasons, joined, pickedWords, pressed, sentOf, turnedOn, type AimedAt } from '../sheets/rollChanges';
import { useHitPicks } from '../hooks/useHitPicks';
import { HitChanges } from './HitChanges';
import { textsToRead } from '../sheets/gearWorked';
import { tablePlan, gridTemplate } from '../sheets/gearTable';
import { castThenRoll, poolLines, poolsWorkedOn, spendThenHeal, waysToPay, type CastAction, type CastAnswer, type GearRollAnswer } from '../sheets/casting';
import { castUseBox, materialsOfLine } from '../sheets/materials';
import { actionChecks, actionFeatures, actionGear, actionSpells, ROW_LINE, spellLevels, takesOfLine, takesTag, type ActionGear, type KindShown, type TakesShown, kindsOn, onlyKind, type OnTab, turnPips, type TurnPips, tickOf, stoppedOn, stoppedWords } from '../sheets/actionsTab';
import { useGearReads } from '../hooks/useGearReads';
import { useGearCounts } from '../hooks/useGearCounts';
import { useElementHeight } from '../hooks/useElementHeight';
import { useElementWidth } from '../hooks/useElementWidth';
import { useSpellbook } from '../hooks/useSpellbook';
import { CastingBand } from './CastingBand';
import { ActionSpellLine } from './ActionSpellLine';
import { GearCard } from './GearCard';
import { GearSlots } from './GearItemLine';
import { GearCell, GearCountSays } from './GearCell';
import { GearStepper } from './GearStepper';
import { UseBoxes } from './UseBoxes';
import { parseOnToken } from '../sheets/tokenConditions';
import { DamageTypeIcons } from './DamageTypeIcons';
import { useConditionList } from '../hooks/useConditionList';
import { WhatItDoes } from './WhatItDoes';
import { ReadWords } from './ReadWords';
import { FeatureHeal } from './FeatureHeal';
import { FeatureUse } from './FeatureUse';
import { FeatureRolls } from './FeatureRolls';
import type { RollGiven } from '../sheets/featureRolls';
import { spendsWords } from '../sheets/featureCost';

// The sheet's ACTIONS tab (approved mockup docs/mockups/actions-tab.html, 2026-12-16): ATTACKS, SPELLS, ITEMS, USES, MOVES and CHECKS, bands
// that close and stay closed, each left out while it has nothing. Its buttons are GEAR's and CHOICES' own (GearCell, CastControls, UseBoxes, FeatureHeal),
// so a thing rolls the same from either. Drawn by SheetRenderer, so SHEET.EXE, the CHARACTER_SHEET tab, TRY IT and an NPC's sheet have
// the one tab. What is on it is sheets/actionsTab.ts.

const small: React.CSSProperties = { fontSize: '0.55rem', letterSpacing: '1px', opacity: 0.7 };
const head: React.CSSProperties = { fontSize: '0.5rem', letterSpacing: '1px', opacity: 0.75, borderBottom: '1px solid var(--dark-green)', paddingBottom: '2px', whiteSpace: 'nowrap', alignSelf: 'end', textAlign: 'left' };
const rule: React.CSSProperties = { borderBottom: '1px solid color-mix(in srgb, var(--dark-green) 70%, transparent)' };
// Every cell starts at the row's top, its first line as tall as any button, so they all stand in line however much is under them.
const cellBox: React.CSSProperties = { padding: '5px 0 3px', minWidth: 0, fontSize: '0.7rem', alignSelf: 'start', textAlign: 'left' };
const first: React.CSSProperties = { display: 'flex', alignItems: 'center', minHeight: ROW_LINE, minWidth: 0 };
const tag: React.CSSProperties = { fontSize: '0.5rem', letterSpacing: '1px', padding: '0 4px', lineHeight: 1.5, border: '1px solid currentColor', whiteSpace: 'nowrap' };
const bandHead: React.CSSProperties = { background: 'none', border: 'none', color: 'var(--green)', cursor: 'pointer', fontFamily: 'inherit', fontSize: '0.62rem', letterSpacing: '2px', opacity: 0.7, padding: '2px 0', textAlign: 'left', width: '100%' };

/** A filter's button, in its kind's own color (the GM's pick), filled while it is the one on. */
const filter = (color: string, on: boolean): React.CSSProperties => ({ ...tag, background: on ? `color-mix(in srgb, ${color} 25%, transparent)` : 'none', color, borderColor: color, fontFamily: 'inherit', fontSize: '0.55rem', padding: '2px 8px', cursor: 'pointer', fontWeight: on ? 'bold' : 'normal' });

/**
 * One kind's pips on THIS TURN (approved mockup actions-tab, Q10 A): a box for each it has, its color and first letter, hollow once used. A
 * click uses up to it, or takes one back, as a feature's USE boxes; never a limit on anything.
 */
function TurnPipBoxes({ pips: { kind, max, spent, stopped }, can, onSpent }: { pips: TurnPips; can: boolean; onSpent: (spent: number) => void }) {
  const name = kind.label.toUpperCase();
  return (
    <span role="group" aria-label={stopped ? `${name} this turn: stopped` : `${name} this turn: ${max - spent} of ${max} left`} style={{ display: 'inline-flex', gap: '2px' }}>
      {Array.from({ length: max }, (_, i) => {
        const left = i >= spent;
        return (
          <button key={i} type="button" aria-label={`${name} ${i + 1}${stopped ? ', stopped' : ''}`} aria-pressed={!left} disabled={!can || stopped} title={stopped ? `${name}: stopped by a condition` : left ? `${name}: left, click to use` : `${name}: used, click to take back`}
            onClick={() => onSpent(spentAfterClick(i, spent))}
            style={{ width: 15, height: 15, padding: 0, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontFamily: 'inherit', fontSize: '0.55rem', fontWeight: 'bold', lineHeight: 1,
              border: `1px solid ${kind.color}`, background: stopped ? CROSSED : left ? kind.color : 'none', color: left && !stopped ? 'var(--black)' : kind.color, opacity: left && !stopped ? 1 : 0.75, cursor: can && !stopped ? 'pointer' : 'default' }}>
            {(kind.label.trim()[0] ?? '?').toUpperCase()}
          </button>
        );
      })}
    </span>
  );
}

/** A stopped kind's pip (2026-12-17): crossed out, in the danger color. */
const CROSSED = 'linear-gradient(to top right, transparent 44%, var(--danger) 44%, var(--danger) 56%, transparent 56%)';
/** A line whose kind is stopped: dimmed, still pressed. */
const dimmed: React.CSSProperties = { opacity: 0.5 };

/** What something TAKES, as a tag in its kind's color; nothing for nothing. */
function Takes({ kinds, takes, of, stopped = false }: { kinds: KindShown[]; takes: TakesShown | undefined; of: string; stopped?: boolean }) {
  const says = takesTag(kinds, takes);
  return says && <>
    <span role="note" aria-label={`${of} takes ${says.text}`} style={{ ...tag, color: says.color }}>{says.text}</span>
    {/* Its kind stopped by a condition (2026-12-17): said, never held back. */}
    {stopped && <span role="note" aria-label={`${of} is stopped`} style={{ ...tag, color: 'var(--warning)' }}>STOPPED</span>}
  </>;
}

/** MELEE or RANGED, on a line that attacks (2026-12-22; the user: "we should still be showing if it is melee or ranged"). */
function WayTag({ columns, of }: { columns: LineColumns; of: string }) {
  const way = wayOfLine(columns);
  return way && <span role="note" aria-label={`${of} is ${way}`} style={{ ...tag, opacity: 0.75 }}>{way.toUpperCase()}</span>;
}

interface Props {
  template: SheetTemplate;
  data: SheetData;
  /** Nothing of its own changed: no − and +, and its uses ticked only where it is played (`useOnly`). */
  readOnly: boolean;
  useOnly: boolean;
  effects: SheetEffects;
  onFieldChange: (fieldId: string, value: SheetFieldValue) => void;
  onChoices?: (action: ChoicesAction) => void;
  /** The conditions on this character's token, raw as the map keeps them (2026-12-17): what they stop is dimmed and crossed out. */
  conditionsOn?: string | null;
  /** Who the next HIT is aimed at, for what their conditions pick on it (2026-12-29). */
  aimedAt?: AimedAt | null;
  onGearRoll?: (line: number, column: string, above?: number, aim?: boolean, changes?: string[], luck?: number) => Promise<GearRollAnswer | null> | void;
  /** A HIT that is a skill's roll (2026-12-29): asked in the box that skill's ROLL opens, where there is anything to ask. */
  onAskHit?: (ask: AskHit) => void;
  onReadGearLines?: (texts: string[]) => Promise<GearDiceRead[] | null>;
  onGearCount?: GearCount;
  /** A field's roll, asked as its own die button does; without it, no CHECKS. */
  onRoll?: (fieldId: string) => void;
  /** A roll a feature gives, from its button. */
  onRollGiven?: RollGiven;
  /** The viewer is the GM, for SPELLBOOK.EXE's PREPARE ANYWAY. */
  gm?: boolean;
  /** PLAYERS CHANGE GEAR off at this table, for a player: a spell's card shows its columns, not to change. */
  columnsLocked?: boolean;
  /** A spell's dice as typed in its card, read as a roll would (8a3c2). */
  onReadGearDice?: (text: string) => Promise<GearDiceRead | null>;
  /** PREPARE in the book, and USE beside CAST. */
  onItem?: (action: ItemAction) => void;
  /** CAST, and a spell's DC said in the log. */
  onCast?: (action: CastAction) => Promise<CastAnswer | null>;
  /** The game's rests by name, for when each casting pool comes back. */
  rests?: { id: string; name: string }[];
  /** Why the server last refused something asked here. */
  refused?: string | null;
  /** The bands closed, and one's head clicked: kept with the sheet's sections, by game. */
  shut: Set<string>;
  toggle: (id: string) => void;
}

export function ActionsTab({ conditionsOn, aimedAt, template, data, readOnly, useOnly, effects, onFieldChange, onChoices, onGearRoll, onAskHit, onReadGearLines, onGearCount, onRoll, onRollGiven, gm = false, columnsLocked = false, onReadGearDice, onItem, onCast, rests, refused, shut, toggle }: Props) {
  const kinds = template.actions?.kinds ?? [];
  // What a condition on them stops (2026-12-17; approved mockup actions-tab, section 6): the game's list asked only once something is on.
  const onThis = parseOnToken(conditionsOn);
  const onIds = onThis.map((c) => c.id);
  const gameConditions = useConditionList(onIds.length && kinds.length ? template.id : undefined);
  const stopped = stoppedOn(kinds, gameConditions, onIds);
  const isStopped = (takes: TakesShown | undefined) => !!takes && stopped.has(takes.kind);
  // THIS TURN's pips, while in a fight (2026-12-17).
  const pips = turnPips(kinds, workedOn(data as Record<string, unknown>).turn, data, stopped);
  const moves = template.actions?.moves ?? [];
  const lines = readInventory(data);
  const onSheet = itemsWorkedOn(data as Record<string, unknown>);
  // A spell's HIT from this character's class, and its DC, as GEAR has them.
  const shown = withSpellsSaid(withKinds(template.items, template.actions?.kinds), onSheet);
  // A TYPE column wherever there is damage, in a game with damage types (the user, 2026-12-18).
  const typed = (shown?.damage_types?.length ?? 0) > 0;
  const worked = workedOn(data as Record<string, unknown>);
  // Each line's item as the last save worked it out, for what is equipped and what is installed.
  const states = onSheet.items;
  const ofLine = itemLines(shown, lines);
  const stateOf = (i: number) => states.find((w) => w.id === ofLine.get(i)?.id);
  // An NPC a player was given is used as it is: they can't EQUIP a thing for it, so whatever it carries is here.
  const gear = actionGear(shown, lines, (i) => (useOnly ? lines[i].carry !== 'stash' : equippedLine(lines[i], stateOf(i))));
  const features = actionFeatures(template, worked);
  const checks = onRoll ? actionChecks(template) : [];
  const played = !readOnly || useOnly;
  const canUse = !!onChoices && played;
  const pools = poolsWorkedOn(data as Record<string, unknown>);
  const { spells, waiting } = actionSpells(shown, lines, stateOf);
  const { book, toggle: toggleBook, view: bookView } = useSpellbook({ shown, items: lines, worked: onSheet, gm, readOnly: !played || !onItem, onItem,
    edit: readOnly ? undefined : { write: (next) => onFieldChange(INVENTORY_FIELD, writeInventory(next)), columnsLocked, onReadDice: onReadGearDice }, pools: pools.length, name: data.name });
  // The slots spells are prepared in, once they have one or the GM could give some.
  const prepared = slotCounters(shown, onSheet).filter((c) => spellSlots(shown).has(c.id) && (book.length > 0 || c.used > 0));
  // The kind of action shown alone, until this tab is left; one the game no longer has is none.
  const [picked, setPicked] = useState<string | null>(null);
  const only = kinds.some((k) => k.id === picked) ? picked : null;
  // While one is shown its bands start open and close on their own, so a band closed before hides nothing and is as it was after.
  const [folded, setFolded] = useState<ReadonlySet<string>>(new Set());
  const pick = (kind: string | null) => { setPicked(kind); setFolded(new Set()); };
  const fold = (id: string) => setFolded((was) => { const now = new Set(was); if (!now.delete(id)) now.add(id); return now; });
  // Kept in view as the tab scrolls (the user: "when scrolling down I lose the filters"), CASTING under it.
  const [row, rowHeight] = useElementHeight();
  // The one spell open under its ✎.
  const [card, setCard] = useState<number | null>(null);

  const [measure, width] = useElementWidth();
  // A press ticks THIS TURN (2026-12-17): a line's HIT, DAMAGE, CAST, FIRE or USE what the line takes, its RELOAD what that takes, once a
  // thing a turn (the server's). Only in a fight, for whoever plays the sheet; never holding anything back.
  const tick = (key: string, takes: TakesShown | undefined) => { const t = canUse ? tickOf(pips, takes) : null; if (t) onChoices!({ kind: 'turnUse', key, ...t }); };
  const rowAt = (i: number) => [...gear.attacks, ...gear.items].flatMap((g) => g.rows.map((r) => ({ row: r, type: g.type }))).find((x) => x.row.index === i)
    ?? spells.map((s) => ({ row: s.row, type: s.type })).find((x) => x.row.index === i);
  const lineTakes = (i: number) => { const at = rowAt(i); return at && takesOfLine(at.row, at.type); };
  const reloadTakes = (i: number, column: string) => rowAt(i)?.row.columns.cells.find((c) => c.column.id === column)?.column.reload_takes;
  // The changes of the roll ROLLED BY HIT, beside every HIT (2026-12-29; approved mockup spells-attacks-rerolls, part 9): what is lit goes
  // with it, CAST's too, then what the conditions say is lit again.
  const hitRoll = onGearRoll ? template.rolls?.find((r) => r.hits && r.changes.length) : undefined;
  const picks = useHitPicks(hitRoll?.changes ?? [], data as Record<string, unknown>);
  const hitOf = (i: number) => {
    const columns = rowAt(i)?.row.columns;
    const reasons = hitRoll && columns ? joined(turnedOn(template.conditionPicks ?? [], onThis, hitRoll.id), aimedReasons(aimedAt, wayOfLine(columns))) : [];
    const key = `${i}:${lines[i]?.name ?? ''}`;
    return { key, reasons, picked: picks.pickedFor(key, reasons) };
  };
  /** A line's HIT that is a skill's own roll (2026-12-29; approved mockup weapon-rolls): that roll, and whose it is. */
  const saysSkill = (c: Cell | undefined): boolean => !!c && isHitColumn(c.column) && isSkillHit(diceRead(c));
  const skillHitOn = (i: number, c: Cell | undefined) => {
    const read = saysSkill(c) ? reads.get(diceRead(c!)) : null;
    const skill = read && read.ok && !read.blank ? read.skill : undefined;
    const roll = skill && template.rolls?.find((r) => r.id === skill.roll);
    return roll ? { roll, label: `${lines[i]?.name.trim() || 'UNNAMED'} ${c!.column.label} · ${skill!.label}` } : null;
  };
  const cellOf = (i: number, column: string) => rowAt(i)?.row.columns.cells.find((c) => c.column.id === column);
  const rolling: typeof onGearRoll = onGearRoll && ((...args) => {
    const [i, column, above, aim] = args;
    // Asked first, as the skill's own ROLL is, where there is something to pick or luck to spend; CANCEL rolls nothing, a CAST's DAMAGE included.
    const cell = cellOf(i, column);
    const skilled = skillHitOn(i, cell);
    if (skilled && onAskHit) {
      const way = wayOfLine(rowAt(i)!.row.columns);
      return new Promise((resolve) => onAskHit({
        ...skilled, reasons: aimedReasons(aimedAt, way), onCancel: () => resolve({ ok: true, hit: false }),
        onRoll: (changes, luck) => { tick(`line:${i}`, lineTakes(i)); void Promise.resolve(onGearRoll(i, column, above, aim, changes, luck)).then((answer) => resolve(answer ?? null)); },
      }));
    }
    tick(`line:${i}`, lineTakes(i));
    if (saysSkill(cell)) return onGearRoll(...args);
    if (!hitRoll || !rowAt(i)?.row.columns.cells.some((c) => c.column.id === column && isHitColumn(c.column))) return onGearRoll(...args);
    const { key, picked } = hitOf(i);
    picks.rolled();
    const made = onGearRoll(i, column, above, aim, sentOf(picked));
    void made?.then((answer) => { if (answer && !answer.ok && answer.error) picks.refuse(key, answer.error); });
    return made;
  });
  /** A HIT with what it can be rolled with beside it; any other cell as it is. */
  const withPicks = (i: number, name: string, c: Cell, drawn: React.ReactNode) => {
    if (!hitRoll || saysSkill(c) || !isHitColumn(c.column) || c.value === undefined || !String(c.value).trim()) return drawn;
    const { key, reasons, picked } = hitOf(i);
    return (
      <span key={c.column.id} style={{ display: 'inline-flex', gap: '6px', alignItems: 'center' }}>
        {drawn}
        <HitChanges name={name} changes={hitRoll.changes} data={data as Record<string, unknown>} picked={picked} onPress={(id) => picks.pick(key, reasons, pressed(hitRoll.changes, picked, id))} />
      </span>
    );
  };
  /** Under the line: what is lit and why, or what the server said no with. */
  const pickSays = (i: number, name: string) => {
    if (!hitRoll || !rowAt(i)?.row.columns.cells.some((c) => isHitColumn(c.column) && !saysSkill(c) && c.value !== undefined && String(c.value).trim())) return null;
    const { key, reasons, picked } = hitOf(i);
    const refusal = picks.refusedFor(key);
    const words = refusal ?? pickedWords(hitRoll.changes, reasons, picked);
    return words && <span role={refusal ? 'alert' : 'note'} aria-label={`${name}'s HIT`} style={{ gridColumn: '1 / -1', fontSize: '0.6rem', paddingBottom: '3px', textAlign: 'left', color: refusal || reasons.length ? 'var(--warning)' : 'var(--green)', opacity: refusal || reasons.length ? 1 : 0.75 }}>{words}</span>;
  };
  const counting: GearCount | undefined = onGearCount && ((i, column, kind, from) => {
    tick(kind === 'reload' ? `reload:${i}:${column}` : `line:${i}`, kind === 'reload' ? reloadTakes(i, column) : lineTakes(i));
    return onGearCount(i, column, kind, from);
  });
  const counts = useGearCounts(spendThenHeal(counting, rolling, shown, lines));
  const [lastAsked, setLastAsked] = useState<number | null>(null);
  const reads = useGearReads(
    textsToRead([...[...gear.attacks, ...gear.items].flatMap((g) => g.rows), ...spells.map((s) => s.row)].flatMap((r) => shownCells(r.columns).map((c) => ({ kind: c.column.kind, text: diceRead(c) })))),
    onGearRoll ? onReadGearLines : undefined, data);

  const write = (next: InventoryItem[]) => onFieldChange(INVENTORY_FIELD, writeInventory(next));
  const remove = (i: number) => { write(lines.filter((_, n) => n !== i)); counts.clear(); setLastAsked(null); };

  const table = ({ type, rows }: ActionGear, steps: boolean) => {
    const plan = tablePlan(type, width, { types: typed });
    const typeShown = plan.heads.some((h) => h.types);
    const full: React.CSSProperties = { gridColumn: '1 / -1' };
    return (
      <section key={type.id} aria-label={`${type.label} to act with`} style={{ display: 'flex', flexDirection: 'column', gap: '3px', minWidth: 0 }}>
        <span style={small}>{type.label.toUpperCase()} · {rows.length}</span>
        <div style={{ display: 'grid', gridTemplateColumns: gridTemplate(plan), columnGap: '10px', alignItems: 'center', minWidth: 0 }}>
          <span style={head}>{type.one.toUpperCase()}</span>
          {plan.heads.map((h) => <span key={h.key} style={h.types ? { ...head, textAlign: 'center' } : head}>{h.label}</span>)}
          {rows.map((row) => {
            const { index: i, line, columns } = row;
            const name = line.name.trim() || 'UNNAMED';
            const byId = new Map(shownCells(columns).map((c) => [c.column.id, c]));
            const cell = (c: Cell, withWord: boolean) => withPicks(i, name, c,
              <GearCell key={c.column.id} cell={c} line={line} index={i} items={lines} label={`${name} ${c.column.label}`} withWord={withWord} reads={reads} known={shown?.list} damageTypes={shown?.damage_types} typeIcons={!typeShown}
                heals={columns.more?.heals?.value} temp={columns.item?.temp} onRoll={rolling} counts={onGearCount ? counts : undefined} reloadTag={<Takes kinds={kinds} takes={c.column.reload_takes} of={`Reloading ${name}`} />} />
            );
            const folded = plan.folded.map((c) => byId.get(c.id)).filter((c): c is Cell => !!c);
            return (
              <div key={i} data-testid={`action-line-${i}`} className={isStopped(takesOfLine(row, type)) ? 'action-stopped' : undefined} style={{ display: 'contents' }}>
                <div style={{ ...cellBox, display: 'flex', gap: '0 6px', alignItems: 'center', flexWrap: 'wrap' }}>
                  <span style={{ ...first, overflowWrap: 'anywhere' }}>{name}</span>
                  {columns.marks.map((m) => <span key={m} style={{ ...tag, color: 'var(--warning)' }}>{m}</span>)}
                  <WayTag columns={columns} of={name} />
                  <ArmorTag columns={columns} of={name} />
                  <Takes kinds={kinds} takes={takesOfLine(row, type)} of={name} stopped={isStopped(takesOfLine(row, type))} />
                  {/* How many, to change where they are used up; a weapon's only said. One installed stays as it is until REMOVE. */}
                  {steps && !readOnly && !stateOf(i)?.installed
                    ? <GearStepper name={name} qty={line.qty} asking={lastAsked === i} onAsk={(on) => setLastAsked(on ? i : null)} onRemove={() => remove(i)}
                        onQty={(qty) => write(lines.map((l, n) => (n === i ? { ...l, qty } : l)))} />
                    : line.qty > 1 && <span title="How many">×{line.qty}</span>}
                </div>
                {plan.heads.map((h) => {
                  const mine = h.columns.map((c) => byId.get(c.id)).filter((c): c is Cell => !!c);
                  return (
                    <div key={h.key} style={cellBox}>
                      {!mine.length ? <div style={first}><span style={{ ...small, opacity: 0.4 }}>—</span></div> : h.types
                        ? <div style={{ ...first, justifyContent: 'center' }}><DamageTypeIcons values={mine.map((c) => valueText(c.value))} types={shown?.damage_types ?? []} of={name} /></div>
                        : h.damage
                        ? <span style={{ display: 'flex', flexDirection: 'column', gap: '3px', alignItems: 'flex-start' }}>
                            {mine.map((c) => (
                              <span key={c.column.id} style={{ ...first, gap: '5px' }}>
                                {cell(c, false)}{h.columns.length > 1 && <span style={{ ...small, fontSize: '0.5rem' }}>{c.column.label.toUpperCase()}</span>}
                              </span>
                            ))}
                          </span>
                        : <div style={first}>{cell(mine[0], false)}</div>}
                    </div>
                  );
                })}
                {folded.length > 0 && <div style={{ ...full, display: 'flex', flexDirection: 'column', gap: '2px', alignItems: 'flex-start', fontSize: '0.7rem', paddingBottom: '3px' }}>{folded.map((c) => cell(c, true))}</div>}
                {pickSays(i, name)}
                <WhatItDoes name={name} words={columns.more?.words.value} style={{ ...full, paddingBottom: '3px' }} />
                <GearCountSays index={i} label={name} counts={counts} style={full} />
                <div aria-hidden style={{ ...full, ...rule }} />
              </div>
            );
          })}
        </div>
      </section>
    );
  };

  // Only what takes the kind of action picked (2026-12-17); a CHECK takes none, so is in ALL alone.
  const all: OnTab = { ...gear, spells, features, moves };
  const taken = kindsOn(all);
  const on = onlyKind(all, only);

  const bands: { id: string; label: string; body: React.ReactNode }[] = [
    ...(on.attacks.length ? [{ id: 'attacks', label: 'ATTACKS', body: on.attacks.map((g) => table(g, false)) }] : []),
    ...(on.spells.length || (only === null && (pools.length || book.length)) ? [{ id: 'spells', label: 'SPELLS', body: (
      <>
        <CastingBand lines={poolLines(pools, rests)} onPool={played ? onChoices : undefined} onOpenBook={toggleBook} top={rowHeight} />
        {/* PREPARED 1 OF 2, and the GM's own count for this character (9d2b), over the gear until 2026-12-17. */}
        <GearSlots counters={prepared} gm={gm && !readOnly} onItem={onItem} />
        {/* How many wait in the book; with no pool, its button here. */}
        {(waiting > 0 || (!pools.length && book.length > 0)) && (
          <span style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
            {waiting > 0 && <span role="note" aria-label="In the book" style={small}>{waiting} MORE IN THE BOOK</span>}
            {!pools.length && <button type="button" className="utility-btn" onClick={toggleBook} title="Every spell in the book, to prepare" style={{ fontSize: '0.6rem', padding: '1px 8px' }}>SPELLBOOK ▸</button>}
          </span>
        )}
        {on.spells.length > 0 && (
          <div style={{ display: 'grid', gridTemplateColumns: `minmax(90px, 1fr) auto auto${typed ? ' auto' : ''} auto`, columnGap: '10px', alignItems: 'center', minWidth: 0 }}>
            {['SPELL', 'HIT / DC', 'ROLLS', ...(typed ? ['TYPE'] : []), ''].map((h, n) => <span key={n} style={h === 'TYPE' ? { ...head, textAlign: 'center' } : head}>{h}</span>)}
            {spellLevels(on.spells, pools).map((lv) => (
              <div key={lv.level} role="group" aria-label={lv.label} style={{ display: 'contents' }}>
                <span style={{ gridColumn: '1 / -1', display: 'flex', gap: '8px', alignItems: 'baseline', flexWrap: 'wrap', padding: '8px 0 2px', borderBottom: '1px solid var(--dark-green)', textAlign: 'left' }}>
                  <b style={{ color: 'var(--cyan)', fontSize: '0.65rem', letterSpacing: '1px' }}>{lv.label}</b>
                  {lv.slots && <span role="note" aria-label={`${lv.label} left`} style={small}>{lv.slots}</span>}
                </span>
            {lv.spells.map((s) => {
              const { index: i, line, columns } = s.row;
              const name = line.name.trim() || 'UNNAMED';
              return (
                <ActionSpellLine key={i} spell={s} name={name} types={typed ? <DamageTypeIcons values={shownCells(columns).filter((c) => c.column.kind === 'damage').map((c) => valueText(c.value))} types={shown?.damage_types ?? []} of={name} /> : undefined} stopped={isStopped(takesOfLine(s.row, s.type))} takes={<><WayTag columns={columns} of={name} /><Takes kinds={kinds} takes={takesOfLine(s.row, s.type)} of={name} stopped={isStopped(takesOfLine(s.row, s.type))} /></>}
                  cell={(c, withWord) => withPicks(i, name, c,
                    <GearCell key={c.column.id} cell={c} line={line} index={i} items={lines} label={`${name} ${c.column.label}`} withWord={withWord} reads={reads} known={shown?.list} damageTypes={shown?.damage_types} typeIcons={!typed}
                      heals={columns.more?.heals?.value} temp={columns.item?.temp} onRoll={rolling} counts={onGearCount ? counts : undefined} />
                  )}
                  pay={s.item && played ? waysToPay(s.item, pools) : null} onCast={onCast && castThenRoll((a) => { tick(`line:${i}`, lineTakes(i)); return onCast(a); }, rolling, shown, line, i)}
                  onSave={onCast && played && s.item ? () => { tick(`line:${i}`, lineTakes(i)); void onCast({ item: s.item!.id, say: 'save' }); } : undefined}
                  materials={materialsOfLine(shown, lines, line)} use={s.item ? castUseBox(materialsOfLine(shown, lines, line), data, s.item.id) : null} onItem={played ? onItem : undefined}
                  says={<>{pickSays(i, name)}<GearCountSays index={i} label={name} counts={counts} style={{ gridColumn: '1 / -1' }} /></>}
                  pencil={!readOnly && (
                    <button type="button" aria-label={`Edit ${name}`} aria-expanded={card === i} title={card === i ? 'Close its card' : 'Every column, to change'} onClick={() => setCard(card === i ? null : i)}
                      style={{ background: card === i ? 'var(--green)' : 'none', color: card === i ? 'var(--black)' : 'var(--green)', border: '1px solid var(--green)', cursor: 'pointer', padding: '0 4px', fontSize: '0.7rem', lineHeight: 1.2, fontFamily: 'inherit' }}>✎</button>
                  )}
                  card={!readOnly && card === i && (
                    <GearCard line={line} index={i} columns={columns} itemsShown={shown!} lines={lines} columnsLocked={columnsLocked} where style={{ gridColumn: '1 / -1' }}
                      onLine={(next) => write(lines.map((l, n) => (n === i ? next : l)))} onRemove={() => { setCard(null); remove(i); }} onClose={() => setCard(null)} onReadDice={onReadGearDice} />
                  )} />
              );
            })}
              </div>
            ))}
          </div>
        )}
      </>
    ) }] : []),
    ...(on.items.length ? [{ id: 'items', label: 'ITEMS', body: on.items.map((g) => table(g, true)) }] : []),
    ...(on.features.length ? [{ id: 'uses', label: 'USES', body: on.features.map(({ feature: f, item }) => {
      const use = worked.uses[f.id];
      const name = item ? `${item.label} · ${f.label}` : f.label;
      return (
        <div key={f.id} role="group" aria-label={name} style={{ ...rule, ...(isStopped(f.takes) ? dimmed : {}), padding: '4px 0', display: 'flex', flexDirection: 'column', gap: '2px', fontSize: '0.7rem' }}>
          <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
            <span>{name.toUpperCase()}</span>
            <Takes kinds={kinds} takes={f.takes} of={f.label} stopped={isStopped(f.takes)} />
            {f.putsOn && <span style={{ ...small, color: 'var(--cyan)' }}>PUTS ON {f.putsOn.name.toUpperCase()}</span>}
            {f.spends && <span style={{ ...small, color: 'var(--cyan)' }}>SPENDS {spendsWords(f.spends)}</span>}
            {use && use.max > 0 && <UseBoxes label={f.label} use={use} refill={f.uses?.refill ?? null} back={f.uses?.back} also={f.uses?.also} can={canUse} onSpent={(spent) => onChoices!({ kind: 'use', feature: f.id, spent })} />}
            <span style={{ marginLeft: 'auto', display: 'inline-flex', gap: '6px' }}>
              {/* HEAL spends its own; anything else with uses, that spends another's or puts a condition on, has USE. */}
              <FeatureUse f={f} worked={worked} pools={pools} can={canUse} ask={(action) => { tick(`feature:${f.id}`, f.takes); onChoices?.(action); }} />
              {worked.heals[f.id] ? <FeatureHeal f={f} worked={worked} pools={pools} can={canUse} ask={(action) => { tick(`feature:${f.id}`, f.takes); onChoices?.(action); }} />
                : use && use.max > 0 && !f.putsOn && (
                  <button type="button" className="utility-btn" aria-label={`Use ${f.label}`} disabled={!canUse || use.spent >= use.max} title={use.spent >= use.max ? 'None left' : 'Spend one use'}
                    onClick={() => { tick(`feature:${f.id}`, f.takes); onChoices!({ kind: 'use', feature: f.id, spent: use.spent + 1 }); }} style={{ fontSize: '0.6rem', padding: '1px 8px' }}>USE</button>
                )}
              <FeatureRolls f={f} worked={worked} pools={pools} can={canUse} onRoll={onRollGiven} then={() => tick(`feature:${f.id}`, f.takes)} />
            </span>
          </div>
          {f.text && <span style={{ ...small, letterSpacing: 0, fontSize: '0.62rem', whiteSpace: 'pre-wrap' }}><ReadWords text={f.text} /></span>}
        </div>
      );
    }) }] : []),
    ...(on.moves.length ? [{ id: 'moves', label: 'MOVES', body: on.moves.map((m) => (
      <div key={m.id} role="group" aria-label={m.label} style={{ ...rule, ...(isStopped(m.takes) ? dimmed : {}), padding: '4px 0', fontSize: '0.7rem' }}>
        <span style={{ display: 'inline-flex', gap: '6px', alignItems: 'center' }}>{m.label.toUpperCase()}<Takes kinds={kinds} takes={m.takes} of={m.label} stopped={isStopped(m.takes)} /></span>
        {m.text && <div style={{ ...small, letterSpacing: 0, fontSize: '0.62rem', whiteSpace: 'pre-wrap' }}><ReadWords text={m.text} /></div>}
      </div>
    )) }] : []),
    ...(checks.length && only === null ? [{ id: 'checks', label: 'CHECKS', body: checks.map((s) => (
      <div key={s.id} role="group" aria-label={`${s.label} checks`} style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
        {checks.length > 1 && <span style={small}>{s.label}</span>}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(118px, 1fr))', gap: '4px' }}>
          {s.fields.map((f) => {
            const value = effects.fields[f.id]?.value ?? data[f.id];
            return (
              <button key={f.id} type="button" className="utility-btn" aria-label={`Roll ${f.label}`} title={f.roll!.label} onClick={() => onRoll!(f.id)}
                style={{ display: 'flex', justifyContent: 'space-between', gap: '6px', fontSize: '0.62rem', padding: '3px 6px', textAlign: 'left' }}>
                <span style={{ overflowWrap: 'anywhere' }}>{f.label.toUpperCase()}</span>
                {typeof value === 'number' && <span style={{ opacity: 0.7 }}>{value}</span>}
              </button>
            );
          })}
        </div>
      </div>
    )) }] : []),
  ];

  return (
    <div ref={measure} data-testid="actions-tab" style={{ display: 'flex', flexDirection: 'column', gap: '8px', textAlign: 'left' }}>
      {refused && <div role="alert" style={{ fontSize: '0.6rem', color: 'var(--warning)' }}>{refused}</div>}
      {bookView}
      {kinds.length > 0 && (
        <div ref={row} role="group" aria-label="Show by kind of action" style={{ display: 'flex', gap: '5px', flexWrap: 'wrap', alignItems: 'flex-start', padding: '3px 0',
          // Solid, as CASTING is: what scrolls under it never shows through.
          position: 'sticky', top: 0, zIndex: 3, background: 'linear-gradient(var(--panel-bg), var(--panel-bg)), var(--black)' }}>
          {/* In a fight THIS TURN, its pips beside each kind (2026-12-17); else only SHOW. */}
          <span style={pips ? { ...small, color: 'var(--warning)', opacity: 1 } : small}>{pips ? 'THIS TURN' : 'SHOW'}</span>
          <button type="button" aria-label="Show all" aria-pressed={only === null} onClick={() => pick(null)} style={filter('var(--green)', only === null)}>ALL</button>
          {kinds.map((k) => {
            const has = taken.has(k.id) || only === k.id;
            const left = pips?.find((p) => p.kind.id === k.id);
            return (
              // Its pips under its button (the user, 2026-12-17), so the row stays one line of buttons.
              <span key={k.id} style={{ display: 'inline-flex', flexDirection: 'column', gap: '3px', alignItems: 'center' }}>
              <button type="button" aria-label={`Show only ${k.label.toUpperCase()}`} aria-pressed={only === k.id} aria-disabled={has ? undefined : true} title={has ? undefined : 'Nothing here takes it'}
                onClick={() => { if (has) pick(only === k.id ? null : k.id); }} style={{ ...filter(k.color, only === k.id), ...(has ? {} : { opacity: 0.5, borderStyle: 'dotted', cursor: 'default' }) }}>{k.label.toUpperCase()}</button>
              {left && <TurnPipBoxes pips={left} can={canUse} onSpent={(spent) => onChoices!({ kind: 'turn', of: k.id, spent })} />}
              </span>
            );
          })}
        </div>
      )}
      {/* What a condition stops, a line each (2026-12-17). */}
      {stoppedWords(kinds, stopped).map((w) => <div key={w} role="note" aria-label="Stopped" style={{ fontSize: '0.62rem', letterSpacing: '1px', color: 'var(--warning)', border: '1px solid var(--warning)', padding: '2px 6px' }}>{w}</div>)}
      {only !== null && !bands.length && <p role="status" style={{ ...small, margin: 0 }}>Nothing here takes {kinds.find((k) => k.id === only)!.label.toUpperCase()} now.</p>}
      {only === null && !bands.length && <p style={{ ...small, margin: 0 }}>Nothing to act with yet. What this character has equipped on GEAR, learns and can roll shows here.</p>}
      {bands.map((b) => {
        const id = `actions_${b.id}`;
        const closed = (only === null ? shut : folded).has(id);
        return (
          <section key={b.id} aria-label={`${b.label} band`} style={{ display: 'flex', flexDirection: 'column', gap: '5px', minWidth: 0 }}>
            <button type="button" aria-expanded={!closed} onClick={() => (only === null ? toggle(id) : fold(id))} style={bandHead}>{closed ? '▸' : '▾'} ─── {b.label} ───</button>
            {!closed && b.body}
          </section>
        );
      })}
    </div>
  );
}
