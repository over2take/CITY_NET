import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { ApplyDamage, Definition, DownKept, systemsApi, TriedHealth, TriedMade, TriedTier } from '../sheets/systemsApi';
import { targetOf, aimedWith, attackAfter, afterStrike, applyWaiting, dismissWaiting, attackBonusOf, withWaitingBack, settleBack, ATTACK_WORDS, type TryTarget, type AttackStage, type WaitingHit } from '../sheets/tryTarget';
import { templateFromRender, type CustomRender, type CustomRenderSheet } from '../sheets/customTemplates';
import { fieldsOn } from '../sheets/sheetDesigner';
import { TierSelect } from './TierSelect';
import { tierList, settableFields, triedText } from '../sheets/npcs';
import {
  withTyped, withCharacterAsData, differsFromSample, withCharacterAsSample,
  startingToken, asLocation, withMax, withTemp, afterRest, type Character, type PretendToken,
} from '../sheets/tryIt';
import {
  shownData, givableItems, withLogged, withTryPutOn, withTryValue, withTryTakenOff, conditionsShown, notOnYet, goesUpBy,
  gameConditionsOf, fromStrip, conditionChanges, pretendToken, handRows, withHandRow, damageTypeChoices, handWords,
  tryConditionsOf, turnsAfter, turnsWords, MOMENT_WORDS, type TryTurns, type TurnMoment,
  tableSwitchesOf, TABLE_START, guardOf, armorFieldOf, type TryTable,
  type Logged, type TryCondition,
} from '../sheets/trySheet';
import { pretendTraySocket, rollFor, type PretendTraySocket } from '../sheets/tryTray';
import { ALLIES, CHARACTER, MOST_HEALTH, FIRST_NPC, withAlly, draftHeals, healPeople, peopleAsked, checkHeal, withHealed, healedLine, type Ally, type TryHealing } from '../sheets/tryHeal';
import { onlyPutsOn, type HealPerson } from '../sheets/healTo';
import { DiceTrayWindow } from './DiceTray';
import { useTrySheet } from '../hooks/useTrySheet';
import { LevelUpFlow } from './LevelUpWindow';
import { restsOf } from '../sheets/rests';
import { criticalConditions, criticalOf } from '../sheets/criticals';
import { onThem } from '../sheets/rollChanges';
import { houseRuleList, withHouseRules, rulesOnAtStart } from '../sheets/houseRules';
import { SheetRenderer } from './SheetRenderer';
import { HeartMonitor } from './HitPoints';
import { ModelHealthEditor, ModelHealthDescription, NoHealthNotice, type SendHealth } from './HealthModelPanels';
import { monitorBandFor } from './healthBands';
import { healthBody, type Armor, type SheetVitals } from '../sheets/vitals';
import { sheetDefenseOf, withArmorTyped } from '../sheets/sheetDefense';
import { typeChoices, KIND_WORDS, type Resistance } from '../sheets/resistances';
import type { HealthView } from '../hooks/useHealthView';
import { HINTS } from '../sheets/builderHelp';
import { problemWhere } from '../sheets/problemNames';
import { FieldName } from './HelpHint';
import { ToggleSwitch } from './ToggleSwitch';
import { ArmorLines } from './ArmorLines';

// The builder's TRY IT page (4c3; approved mockup docs/mockups/builder-try-it.html, 2026-10-08):
// the draft as a player would meet it, unsaved changes included. A made-up character on the
// draft's own sheet, its formulas worked out by the server from what is typed; its health on a
// pretend token through the game's own rules, in the HEALTH folder's own panels; and an NPC made
// from a tier at a level; and CALL A REST (4f6c), one of the draft's rests on the character and its
// token, rolled. Nothing is saved, except SAVE AS THE SAMPLE CHARACTER, which writes the
// typed stats back to STATS & RULES. The logic is sheets/tryIt.ts.
// The sheet (8t2a; approved mockup docs/mockups/try-it-catch-up.html, 2026-12-02) is the players' own, drawn from the draft's
// render copy as SHEET.EXE draws a published system's, and every one of its buttons works: each asked of the server's try
// route (hooks/useTrySheet.ts), LEVEL UP in LEVEL_UP.EXE's own flow. Its rolls (8t2b) go to the players' own DICE_TRAY.EXE on a
// pretend socket (sheets/tryTray.ts), everything else to the TRY IT LOG; AS THE PLAYER or AS THE GM says whose eyes and hands.
// Its spells (approved mockup docs/mockups/try-it-magic.html, 2026-12-16, all A) are CAST as at the table, and a HEALING is sent from
// the tray to the character, ALLIES TO HEAL or, AS THE GM, the NPC to fight (sheets/tryHeal.ts).

interface Props {
  definition: Definition;
  /** None for a built-in example, whose samples can't change: no SAVE AS THE SAMPLE CHARACTER. */
  edit?: (next: Definition) => void;
  api?: ReturnType<typeof systemsApi>;
}

/** A condition's − or +, as TEST ROLL's (8d3c): one box with its number between, dimmed at its end as well as off. */
const stepButton = (off: boolean): React.CSSProperties => ({
  background: 'none', border: 0, color: 'var(--warning)', fontFamily: 'monospace', fontSize: 14, lineHeight: 1, width: 22, padding: '2px 0',
  cursor: off ? 'default' : 'pointer', opacity: off ? 0.35 : 1,
});

/** The docked tray has no place of its own to keep, nor anything to close. */
const NOWHERE = { x: 0, y: 0 };
const ignore = () => {};
/** The docked tray's width at most, as DICE_TRAY.EXE's window opens. */
const TRAY_WIDTH = 480;

/** How long after the last keystroke formulas are worked out again. */
export const TRY_IT_DELAY_MS = 400;

const small: React.CSSProperties = { fontSize: 10, letterSpacing: 2, opacity: 0.75 };
const why: React.CSSProperties = { fontSize: 12, lineHeight: 1.45, opacity: 0.85 };
const btn: React.CSSProperties = { fontFamily: 'monospace', fontSize: 11, letterSpacing: 1, padding: '4px 9px' };
const input: React.CSSProperties = {
  background: 'var(--black)', color: 'var(--green)', border: '1px solid var(--green)', fontFamily: 'monospace', fontSize: 12, padding: '4px 6px', boxSizing: 'border-box', minWidth: 0,
};
const box: React.CSSProperties = { border: '1px solid var(--dark-green)', padding: 10, display: 'flex', flexDirection: 'column', gap: 8 };

/**
 * One pool's health beside the sheet (8t3b): its numbers, and DAMAGE of a type, worked out through the character's
 * resistances; HEAL, TEMP and MAX are the sheet's own strip's. `hit` takes a typed amount (none untyped).
 */
function PoolPanel({ token, send, types, hit }: {
  token: PretendToken; send: SendHealth; types: { id: string; name: string }[];
  hit: (amount: number, type: string) => Promise<void>;
}) {
  const [amount, setAmount] = useState(5);
  const [type, setType] = useState('');
  const picked = types.some((t) => t.id === type) ? type : '';
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div style={{ fontSize: '1.6rem', color: 'var(--green)', fontWeight: 'bold', textAlign: 'center' }}>
        {token.current} / {token.max}{token.temp > 0 && <span style={{ fontSize: 12, opacity: 0.7 }}> +{token.temp} TEMP</span>}
      </div>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
        <input type="number" className="in-place-number" aria-label="Amount" min={1} value={amount} style={{ ...input, width: 56 }} onChange={(e) => setAmount(parseInt(e.target.value, 10) || 0)} />
        {types.length > 1 && (
          <select aria-label="Damage type" value={picked} style={input} onChange={(e) => setType(e.target.value)}>
            {types.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        )}
        <button type="button" className="upload-btn danger-btn" style={{ width: 'auto', margin: 0 }}
          onClick={() => { void (picked ? hit(amount, picked) : send('damage', { amount })); }}>DAMAGE</button>
      </div>
    </div>
  );
}

/** Resistances by hand (8t3b; the NPC's too, 8t5a): a kind and a type to ADD, each row with TAKE OFF; `onChange` the rows after, in words. */
function ResistPicker({ name, label, definition, rows, disabled, onChange }: {
  name: string; label: string; definition: Definition; rows: Resistance[]; disabled: boolean; onChange: (rows: Resistance[], words: string) => void;
}) {
  const types = typeChoices(definition).filter((t) => !t.off);
  const [kind, setKind] = useState<Resistance['kind']>('resist');
  const [type, setType] = useState('');
  const picked = types.find((t) => t.id === type && !rows.some((r) => r.type === t.id))?.id ?? types.find((t) => !rows.some((r) => r.type === t.id))?.id ?? null;
  if (types.length <= 1) return null;
  return (
    <div role="group" aria-label={name} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
        <span style={small}>{label}</span>
        <select aria-label="What kind" value={kind} style={input} onChange={(e) => setKind(e.target.value as Resistance['kind'])}>
          {(['resist', 'immune', 'vulnerable'] as const).map((k) => <option key={k} value={k}>{KIND_WORDS[k]}</option>)}
        </select>
        {picked !== null && (
          <select aria-label="To what" value={picked} style={input} onChange={(e) => setType(e.target.value)}>
            {types.filter((t) => !rows.some((r) => r.type === t.id)).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        )}
        <button type="button" className="utility-btn" style={btn} disabled={disabled || picked === null}
          onClick={() => { if (picked !== null) { const row = { kind, type: picked }; onChange(withHandRow(rows, row), `ADDED ${handWords(definition, row)}`); } }}>ADD</button>
      </div>
      {rows.map((r) => (
        <div key={r.type} style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 11, color: r.kind === 'vulnerable' ? 'var(--danger)' : 'var(--cyan)' }}>
          <span>{handWords(definition, r)}</span>
          <button type="button" className="utility-btn" aria-label={`Take off ${handWords(definition, r)}`} style={{ ...btn, fontSize: 9, padding: '1px 6px' }}
            onClick={() => onChange(rows.filter((x) => x.type !== r.type), `TOOK OFF ${handWords(definition, r)}`)}>TAKE OFF</button>
        </div>
      ))}
    </div>
  );
}

export function TryItPage({ definition: draft, edit, api }: Props) {
  // RULES (4j5b; approved mockup docs/mockups/optional-rules.html, 2026-10-14): the draft is tried
  // with its house rules switched here, each starting as its STARTS says. Everything below works on
  // the draft as the game would run it with them; only SAVE AS THE SAMPLE CHARACTER writes the draft.
  const rules = houseRuleList(draft);
  const [switched, setSwitched] = useState<Record<string, boolean>>({});
  const onKey = rulesOnAtStart(draft, switched).join(',');
  const definition = useMemo(() => withHouseRules(draft, new Set(onKey ? onKey.split(',') : [])), [draft, onKey]);
  const [log, setLog] = useState<Logged[]>([]);
  const logged = (what: string, text: string) => setLog((l) => withLogged(l, what, text));
  // AS THE PLAYER (the start, Q2 A) or AS THE GM: what the sheet lets them do, and what the tray tells them.
  const [asGm, setAsGm] = useState(false);
  // The tray: its own pretend socket, kept for the page's life; fixed under the sheet (the user, 2026-12-02), always there.
  const [traySocket] = useState<PretendTraySocket>(pretendTraySocket);
  const trayRef = useRef(traySocket);
  // The conditions on the character (8t3a): THE GM'S HAND puts them on at a number, − and + change it; its rolls, rests and
  // sheet go by them.
  const [conditions, setConditions] = useState<TryCondition[]>([]);
  // THE TABLE's switches (8t4c): the GAME tab's, all on as at a new table.
  const [table, setTable] = useState<TryTable>(TABLE_START);
  // APPLY DAMAGE (8t5b): THE TABLE's pick, none to start, the draft's then.
  const [applyPicked, setApplyPicked] = useState<ApplyDamage | null>(null);
  // IT HITS BACK (8t5c): the NPC's typed attack, and the hits kept on the character under CONFIRM.
  // Typed, or (null) from its Attack as the sheet reads it, worked out each draw so a sheet loaded late still finds it.
  const [backToHitTyped, setBackToHit] = useState<string | null>(null);
  const [backDamage, setBackDamage] = useState('1d6');
  const [backType, setBackType] = useState('');
  const [backWay, setBackWay] = useState<'melee' | 'ranged'>('melee');
  // What of the game makes a hit critical by how it is made or by its target's condition (sheets/criticals.ts): asked only where some does.
  const criticals = criticalOf(definition);
  const criticalsBy = criticals.is ? criticalConditions(definition) : [];
  const byWay = criticalsBy.some((c) => c.critical === 'melee') || criticals.moreMelee;
  const [backError, setBackError] = useState<string | null>(null);
  // ALLIES TO HEAL (2026-12-16), made up, and which NPC made this is, each a new one to heal.
  const [allies, setAllies] = useState<Ally[]>(ALLIES);
  const [npcAt, setNpcAt] = useState(FIRST_NPC);
  const [backWaiting, setBackWaiting] = useState<WaitingHit[]>([]);
  // The NPC to fight as a target, and where ATTACK IT stands (8t5a); read by a roll's answer at once, before React draws them.
  const [target, setTargetShown] = useState<TryTarget | null>(null);
  const targetNow = useRef<TryTarget | null>(null);
  const setTarget = (t: TryTarget | null) => { targetNow.current = t; setTargetShown(t); };
  const [attack, setAttackShown] = useState<AttackStage | null>(null);
  const attackNow = useRef<AttackStage | null>(null);
  const setAttack = (s: AttackStage | null) => { attackNow.current = s; setAttackShown(s); };
  /** One on themselves (2026-12-28) given as it is heard, by the page as it is then. */
  const giveThemselves = useRef<(heal: TryHealing) => void>(() => {});
  const [token, setToken] = useState<PretendToken>(() => startingToken(definition));
  const played = useTrySheet(api, definition, {
    gm: asGm,
    conditions,
    health: token,
    conditionModifiers: table.modifiers,
    onMade: (made) => attackTook(made),
    rolledWith: () => aimedWith(attackNow.current, targetNow.current),
    // Stress, sanity and the like (2026-12-23): what a point did said in the log, its condition on or off the character.
    onPoints: (points) => { for (const line of points.lines) logged('SHEET', line); if (points.conditions) setConditions(tryConditionsOf(points.conditions)); },
    // Heard by the tray and thrown, in the words the one trying it would be sent.
    onRolled: (rolled) => { for (const r of rolled) { const heal = traySocket.hear(rollFor(r, asGm)); if (heal?.self) giveThemselves.current(heal); } },
  });
  const character = played.sheet as Character;
  const [problems, setProblems] = useState<{ where: string; message: string }[]>([]);
  const [render, setRender] = useState<Record<string, unknown> | null>(null);
  const [levelUpAt, setLevelUpAt] = useState<{ x: number; y: number } | null>(null);
  const [healthSheet, setHealthSheet] = useState<Record<string, unknown>>({});
  /** Its armor class typed in the box (2026-12-22); a sheet field linked to it holds the melee one. */
  const [armor, setArmor] = useState<Armor | null>(null);
  const [health, setHealth] = useState<TriedHealth | null>(null);
  const [healthError, setHealthError] = useState<string | null>(null);
  const [tier, setTier] = useState('');
  const [level, setLevel] = useState(3);
  const [npc, setNpc] = useState<TriedTier | null>(null);
  const [npcError, setNpcError] = useState<string | null>(null);
  const [restPick, setRestPick] = useState('');
  const [restError, setRestError] = useState<string | null>(null);
  // TURNS (8t4a): where TRY IT's fight stands, none till BEGIN.
  const [turns, setTurns] = useState<TryTurns | null>(null);
  const [turnError, setTurnError] = useState<string | null>(null);
  // Down under the draft's dying rule (8t4b), as a token keeps it; read by the next ask at once, before React draws it.
  const [down, setDownShown] = useState<DownKept | null>(null);
  const downNow = useRef<DownKept | null>(null);
  const setDown = (d: DownKept | null) => { downNow.current = d; setDownShown(d); };
  const first = useRef(true);
  const firstSheet = useRef(true);

  // The sheet as the server draws the players' (8t2a): at once the first time, then a moment after the last change. A late answer
  // never replaces a newer one. Apart from the problems below, as nothing on the character changes it: asked again for each of their
  // numbers, its answer was thrown away as they came in, and on a slow connection it stayed LOADING (2026-12-17).
  useEffect(() => {
    if (!api) return undefined;
    let live = true;
    const timer = setTimeout(() => {
      api.previewRender(definition).then((r) => { if (live && r.ok) setRender(r.value.render); });
    }, firstSheet.current ? 0 : TRY_IT_DELAY_MS);
    firstSheet.current = false;
    return () => { live = false; clearTimeout(timer); };
  }, [api, definition]);

  // The formulas' problems from what is typed, the same way.
  useEffect(() => {
    if (!api) return undefined;
    let live = true;
    const timer = setTimeout(() => {
      api.previewValues(withCharacterAsData(definition, character)).then((r) => {
        if (live && r.ok) setProblems(r.value.problems);
      });
    }, first.current ? 0 : TRY_IT_DELAY_MS);
    first.current = false;
    return () => { live = false; clearTimeout(timer); };
  }, [api, definition, character]);

  // The HEALTH folder's views of the pretend token, before anything is done to it.
  useEffect(() => {
    if (!api) return undefined;
    let live = true;
    api.tryHealth(definition, { token, sheet: healthSheet }).then((r) => { if (live && r.ok) setHealth(r.value); });
    return () => { live = false; };
  }, [api, definition]); // eslint-disable-line react-hooks/exhaustive-deps

  const send: SendHealth = (action, extra) => change(action, extra);
  /** Its health changed, as `send`, with the token after; `said` by the one asking where it has a line of its own (HEAL ▾). */
  const change = async (action: string, extra: Record<string, unknown> = {}, said = false) => {
    const refuse = (error: string) => { setHealthError(error); return { ok: false, body: { error }, token }; };
    if (!api) return refuse('No server to try it on');
    // The token's own maximum is set outside the model's rules, as the health route sets it for
    // every system; only a second track's maximum goes through them.
    const ownMax = action === 'set_max' && typeof extra.hp_max === 'number';
    // TEMP too (8t3c, the strip's): set on the token by the route itself, never through the model.
    const ownTemp = action === 'set_temp' && typeof extra.hp_temp === 'number';
    const r = ownMax || ownTemp
      ? await api.tryHealth(definition, { token: ownMax ? withMax(token, extra.hp_max as number) : withTemp(token, extra.hp_temp as number), sheet: healthSheet })
      : await api.tryHealth(definition, { token, sheet: healthSheet, action: { kind: action, ...extra } });
    if (!r.ok) return refuse(r.error);
    const tried = r.value;
    if (tried.result && !tried.result.ok) return refuse(tried.result.error);
    setHealthError(null);
    setToken(tried.token);
    setHealthSheet(tried.sheet);
    setHealth(tried);
    const amount = typeof extra.amount === 'number' ? ` ${extra.amount}` : '';
    if (!said) logged('HEALTH', ownMax ? `MAX → ${tried.token.max}` : ownTemp ? `TEMP → ${tried.token.temp}`
      : `${action.toUpperCase()}${amount} → ${tried.token.current}/${tried.token.max}${tried.token.current <= 0 ? ' — DOWN' : ''}`);
    // Down, hurt while down or back up (8t4b), as the health route notices it: hurt by a DAMAGE of something.
    await noticeHealth(tried.token, tried.sheet, action === 'damage' && !(typeof extra.amount === 'number' && extra.amount <= 0));
    return { ok: true, body: tried.result ?? {}, token: tried.token };
  };

  /** A change to the character's health seen by the draft's dying rule (8t4b): its state kept, its words in the log. */
  const noticeHealth = async (after: PretendToken, sheetAfter: Record<string, unknown>, hurt: boolean) => {
    const { made } = await played.down({ kind: 'health', dying: downNow.current, token: after, sheet: sheetAfter, hurt });
    if (!made) return;
    setDown(made.dying);
    if (made.line) logged('HEALTH', made.line);
  };

  /**
   * What the DYING box on TRY IT's strip asks (8t4b), answered as the table's socket answers it: DEATH SAVE rolled into the tray (in
   * TRY IT's fight, waiting for the character's turn unless AS THE GM), a natural's HP healed as HEAL heals; A TURN GOES BY, the GM's.
   */
  const dyingAsked = async (event: string, answer: (a: { ok: boolean; error?: string }) => void) => {
    // The strip's box asks only these two: STABILIZE and BY HAND are the table's HEALTH window's, with someone else to help.
    const { made, error } = await played.down({ kind: event === 'deathSave' ? 'save' : 'turn', dying: downNow.current, inFight: turns !== null });
    if (!made) { answer({ ok: false, error: error ?? 'Not done' }); return; }
    setDown(made.dying);
    if (made.line) logged('THE GM', made.line);
    if (made.heal > 0) await send('heal', { amount: made.heal });
    answer({ ok: true });
  };

  const reset = () => {
    played.reset();
    const fresh = startingToken(definition);
    setToken(fresh);
    setHealthSheet({});
    setArmor(null);
    setLog([]);
    setConditions([]);
    setTurns(null);
    setTurnError(null);
    setDown(null);
    setAttack(null);
    setBackWaiting([]);
    setBackError(null);
    setAllies(ALLIES);
    traySocket.clear();
    setHealthError(null);
    if (api) api.tryHealth(definition, { token: fresh, sheet: {} }).then((r) => { if (r.ok) setHealth(r.value); });
  };

  const sheet = (render?.sheet ?? null) as CustomRenderSheet | null;
  const template = useMemo(() => (render ? templateFromRender({ ...render, id: 'sys_0000000000000000' } as unknown as CustomRender) : null), [render]);
  // What the NPC may be given: a condition that makes a hit on it critical, or picks a change on an attack against it (2026-12-29).
  const picking = template?.conditionPicks ?? [];
  const targetOffers = [...criticalsBy, ...picking.filter((p) => p.on_them && !criticalsBy.some((c) => c.id === p.id))];
  const data = shownData(played.sheet, token, healthSheet);
  const fields = sheet ? fieldsOn(sheet) : [];
  const armorField = template ? armorFieldOf(template) : undefined;
  const typeField = (id: string, value: unknown) => {
    const field = fields.find((f) => f.id === id);
    if (!field) return;
    // Typed on its own field, one armor class again, as at the table.
    if (id === armorField) {
      setArmor(null);
      // The sheet's own (2026-12-28): the difference kept, as the table keeps it.
      if (sheetDefenseOf(data)) {
        const melee = Math.min(99, Math.max(0, Math.floor(Number(value))));
        if (String(value ?? '').trim() && Number.isFinite(melee)) played.type(withArmorTyped(character, { melee, ranged: null }));
        return;
      }
    }
    played.type(withTyped(character, field, value));
  };
  const tableSwitches = tableSwitchesOf(template?.switches);
  // APPLY DAMAGE (8t5b): where the draft has NPCs to fight; THE TABLE's pick, or the draft's own.
  const applyOffered = !!template?.switches?.damage && tierList(definition).length > 0;
  const applyDamage: ApplyDamage | null = applyOffered ? applyPicked ?? template?.switches?.damage?.apply ?? 'confirm' : null;
  const tiers = tierList(definition);
  const pickedTier = tiers.some((t) => t.id === tier) ? tier : tiers[0]?.id ?? '';
  const model = health?.model ?? null;
  const fullView = health ? ({ location_id: -1, ...health.full } as unknown as HealthView) : null;
  const othersView = health ? ({ location_id: -1, ...health.others } as unknown as HealthView) : null;
  const location = asLocation(token) as never;

  // The players' vitals strip on the sheet (8t3c; the user, 2026-12-02), every change to TRY IT's pretend token and conditions:
  // HEAL, DAMAGE, TEMP and MAX through the HEALTH folder's own rules, + CONDITION from the draft's, REST ▾ as A REST does.
  const othersSee = health && othersView && model !== 'none' && (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <FieldName hint={HINTS['try.othersSee']} style={small}>WHAT OTHERS SEE</FieldName>
      <HeartMonitor band={monitorBandFor(othersView, location)} />
      <ModelHealthDescription view={othersView} target={location} />
    </div>
  );
  const vitals: SheetVitals | undefined = template ? {
    token: pretendToken(token, conditions, template, data, down, armor), owner: '', system: 'sys_0000000000000000', authToken: '', socket: null, reload: () => {},
    pretend: {
      view: fullView,
      send: async (action, amount, track) => {
        // What HEALTH's route is sent, its action said apart (try-health takes it as the action's kind).
        const extra: Record<string, unknown> = { ...healthBody(action, amount) };
        delete extra.action;
        const r = await send(action, { ...extra, ...(track ? { track } : {}) });
        const body = r.body as { error?: string; overflow?: number };
        return r.ok ? { overflow: body.overflow } : { error: body.error ?? 'NOT CHANGED' };
      },
      conditions: gameConditionsOf(definition),
      setConditions: (list) => changeConditions(fromStrip(definition, conditions, list), 'THE SHEET'),
      setArmor: (next) => {
        if (sheetDefenseOf(data)) { played.type(withArmorTyped(character, next)); return; }
        if (!next) return;
        if (armorField) typeField(armorField, next.melee);
        setArmor(next);
      },
      // The DYING box (8t4b): asked as the table's socket is, answered by TRY IT.
      dying: { emit: (event: string, ...args: unknown[]) => { void dyingAsked(event, args[1] as (a: { ok: boolean; error?: string }) => void); } },
      // HP DETAILS ▾: what the table's HEALTH panel there holds for this model, and what others see of it.
      details: (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {fullView && model !== 'pool' && model !== 'none' && <ModelHealthEditor view={fullView} target={location} send={send} gm />}
          {othersSee}
        </div>
      ),
    },
  } : undefined;

  const makeNpc = async () => {
    if (!api || !pickedTier) return;
    const r = await api.tryTier(definition, pickedTier, level);
    if (r.ok) {
      setNpc(r.value);
      setNpcError(null);
      // A new one to fight (8t5a): full HP, the resistances given the last kept; nothing waiting on the old.
      setNpcAt((n) => n + 1);
      setTarget({ ...targetOf(tiers.find((t) => t.id === pickedTier)?.label ?? pickedTier, r.value), hand: targetNow.current?.hand ?? [], on: targetNow.current?.on ?? [] });
      // Its TO HIT from a value it calls Attack (8t5c), as the mockup says, until typed.
      setBackToHit(null);
      // Its hits kept on the old one go with it.
      setAttack(null);
    } else setNpcError(r.error);
  };

  /**
   * IT HITS BACK (8t5c): the NPC's typed attack at the character's AC as its strip shows it, its rolls to the tray; a hit, under
   * APPLY DAMAGE, into HEALTH as its DAMAGE would (and so, at 0, down), kept on the character for APPLY or DISMISS, or only said.
   */
  const itHitsBack = async (aimer: TryTarget) => {
    const who = String(played.sheet.name ?? '').trim() || 'SAMPLE';
    const { back, error } = await played.hitBack({
      name: aimer.name, toHit: backToHit.trim(), damage: backDamage, ...(backType ? { type: backType } : {}), ...(byWay ? { way: backWay } : {}),
      ...(template ? guardOf(template, data, armor) : { guard: 10, guardWord: 'AC' }), ...(applyDamage ? { apply: applyDamage } : {}),
    });
    if (!back) { setBackError(error); return; }
    setBackError(null);
    if (!back.hit) { logged('IT HITS BACK', `${aimer.name.toUpperCase()} → ${who.toUpperCase()} · MISS`); return; }
    logged('IT HITS BACK', back.words);
    if (back.apply === 'confirm') setBackWaiting((l) => withWaitingBack(l, back, who, aimer.name));
    else if (back.apply === 'auto' && back.taken > 0) await send('damage', { amount: back.taken });
  };
  /** APPLY or DISMISS on a hit kept on the character (8t5c): APPLY takes it into HEALTH. */
  const settleWaitingBack = async (index: number, apply: boolean) => {
    // Where armor stood in its way, worked out again as it is now, and what it uses up taken.
    const again = apply ? backWaiting[index]?.again : undefined;
    const now = again ? await played.workOut(again.parts, { rolls: again.rolls, ...(again.critical ? { critical: true } : {}) }) ?? undefined : undefined;
    const done = settleBack(backWaiting, index, String(played.sheet.name ?? '').trim() || 'SAMPLE', apply, now);
    if (!done) return;
    setBackWaiting(done.list);
    logged('IT HITS BACK', done.line);
    if (done.taken > 0) await send('damage', { amount: done.taken });
  };

  /** The NPC as a hit is worked out on it: its name, resistances by hand, and the sheet its armor is on. */
  const struckAt = (t: TryTarget) => ({ name: t.name, hand: t.hand, ...(t.sheet ? { sheet: t.sheet } : {}) });
  /** APPLY on a hit waiting on the NPC (8t5b): where armor stood in its way, worked out again as it is now. */
  const applyHit = async (index: number) => {
    const aimed = targetNow.current;
    const again = aimed?.waiting[index]?.again;
    const { struck } = aimed && again
      ? await played.strike(struckAt(aimed), again.parts, 'auto', { rolls: again.rolls, ...(again.counts ? { armor: again.counts } : {}), ...(again.critical ? { critical: true } : {}) }) : { struck: null };
    const now = targetNow.current;
    const done = now && applyWaiting(now, index, struck ?? undefined);
    if (done) { setTarget(done.target); logged('ATTACK', done.line); }
  };

  /**
   * A roll made on the sheet, taken by ATTACK IT where it waits (8t5a): the to-hit said HIT or MISS in the log; a HIT's DAMAGE worked
   * out through the NPC's resistances on the server, said, and taken off its HP (APPLY DAMAGE's AUTO). Answers whether a to-hit hit, so
   * a spell's that missed stops there (2026-12-16).
   */
  const attackTook = async (made: TriedMade) => {
    const aimed = targetNow.current;
    // Nothing waiting, nothing taken (attackAfter).
    if (!aimed) return undefined;
    // Rolled again or added to, the attack it answered is judged anew (2026-12-29).
    const stage = made.again ? 'aim' : attackNow.current;
    const aiming = stage === 'aim';
    const out = attackAfter(stage, made, aimed, String(played.sheet.name ?? '').trim() || 'SAMPLE');
    setAttack(out.stage);
    if (out.line) logged('ATTACK', out.line);
    if (!out.strike) return aiming ? { hit: out.stage !== null } : undefined;
    const { struck, error } = await played.strike(struckAt(aimed), out.strike, applyDamage ?? undefined, { ...(made.armor ? { armor: made.armor } : {}), ...(stage === 'critical' ? { critical: true } : {}) });
    if (!struck) { logged('ATTACK', `NOT TAKEN: ${error}`); return undefined; }
    logged('ATTACK', struck.words);
    // As APPLY DAMAGE says (8t5b): taken off, kept waiting for APPLY or DISMISS, or only said.
    const now = targetNow.current;
    if (now) setTarget(afterStrike(now, struck, { who: String(played.sheet.name ?? '').trim() || 'SAMPLE', what: out.what ?? 'DAMAGE' }));
    return undefined;
  };
  const npcNumbers = settableFields(definition, sheet).filter((f) => f.type === 'number' && npc?.values[f.id]);
  const backToHit = backToHitTyped ?? (npc ? String(attackBonusOf(npc, settableFields(definition, sheet))) : '0');

  // HEAL ▾ in the tray (2026-12-16): who may be healed, and a send, checked as the table checks it, then each one's health.
  const people = healPeople({ name: String(played.sheet.name ?? '').trim() || 'SAMPLE', token, down, allies, npc: target ? { id: npcAt, target } : null }, asGm);
  /** One of them healed, given temporary health (the higher kept), or only a condition: their health after, or null where it couldn't be. */
  const healOne = async (person: HealPerson, amount: number, heal: TryHealing): Promise<{ current: number; max: number } | null> => {
    if (heal.puts && person.locationId === CHARACTER) setConditions((on) => (on.some((x) => x.id === heal.puts) ? on : withTryPutOn(definition, on, heal.puts!)));
    if (onlyPutsOn(heal)) return person;
    if (heal.temp) {
      const temp = Math.max(person.temp ?? 0, amount);
      if (person.locationId === CHARACTER) await change('set_temp', { hp_temp: temp }, true);
      else setAllies((l) => l.map((a) => (a.id === person.locationId ? { ...a, temp } : a)));
      return person;
    }
    const after = { current: Math.min(person.max, person.current + amount), max: person.max };
    if (allies.some((a) => a.id === person.locationId)) { setAllies((l) => withAlly(l, person.locationId, after)); return after; }
    const aimed = targetNow.current;
    if (person.locationId === npcAt && aimed) { setTarget({ ...aimed, current: after.current }); return after; }
    const r = await change('heal', { amount }, true);
    return r.ok ? { current: r.token.current, max: r.token.max } : null;
  };
  const healAsked = async ({ rollId, targets }: { rollId: unknown; targets: unknown }) => {
    const heal = traySocket.healing(rollId);
    const checked = checkHeal(heal, targets, people, asGm);
    if ('error' in checked || !heal) return { ok: false, error: 'error' in checked ? checked.error : '' };
    const went: typeof checked.picks = [];
    for (const pick of checked.picks) {
      const after = await healOne(pick.person, pick.amount, heal);
      if (after) { went.push(pick); logged('HEAL', healedLine(heal, pick.person, after, pick.amount, pick.person.locationId === CHARACTER && conditions.some((x) => x.id === heal.puts))); }
    }
    if (!went.length) return { ok: false, error: 'Nobody could be healed' };
    traySocket.healed(withHealed(heal, went));
    return { ok: true, healed: went.map((w) => w.person.name) };
  };
  // Answered with the page as it is now.
  useEffect(() => {
    traySocket.answers('healPreview', ({ rollId, ids }: { rollId: unknown; ids: unknown }) => {
      const heal = traySocket.healing(rollId);
      return heal ? { ok: true, targets: peopleAsked(heal, people, ids) } : { ok: false };
    });
    traySocket.answers('healRoll', healAsked);
    traySocket.answers('takeRollOffer', ({ id, feature }: { id: unknown; feature: unknown }) => played.takeOffer(id, feature));
    giveThemselves.current = (heal) => { void healAsked({ rollId: heal.rollId, targets: [{ locationId: CHARACTER }] }); };
  });

  const givable = givableItems(definition);
  const [giveId, setGiveId] = useState('');
  const pickedItem = givable.some((i) => i.id === giveId) ? giveId : givable[0]?.id ?? '';
  /** GIVE AN ITEM, or every one: said in the log once it went. */
  const give = async (item: string | null) => {
    if (await played.give(item)) logged('THE GM', item === null ? 'GAVE EVERY ITEM' : `GAVE ${givable.find((i) => i.id === item)?.label ?? item}`);
  };

  // GIVE XP or GIVE A LEVEL (8t3a), always as the GM.
  const upBy = goesUpBy(definition);
  const [xpText, setXpText] = useState('100');
  const giveXp = async () => {
    const amount = Number(xpText);
    if (await played.gmDoes({ act: 'xp', amount })) logged('THE GM', `GAVE ${amount} XP`);
  };
  const giveLevel = async () => {
    if (await played.gmDoes({ act: 'level', kind: 'give' })) logged('THE GM', 'GAVE A LEVEL');
  };

  const refillPools = async () => {
    if (await played.gmDoes({ act: 'refill' })) logged('THE GM', 'REFILLED THE CASTING POOLS');
  };

  // PUT ON a condition at a number, − and + on it, TAKE OFF: each said in the log.
  const shownOn = conditionsShown(definition, conditions);
  const toPutOn = notOnYet(definition, conditions);
  const [putId, setPutId] = useState('');
  const picked = toPutOn.find((c) => c.id === putId) ?? toPutOn[0] ?? null;
  const [putAt, setPutAt] = useState('');
  /** The conditions changed, by THE GM'S HAND or the sheet's strip (8t3c): each change said in the log, by who made it. */
  const changeConditions = (next: TryCondition[], who: string) => {
    for (const words of conditionChanges(definition, conditions, next)) logged(who, words);
    setConditions(next);
  };
  const putOn = () => {
    if (!picked) return;
    changeConditions(withTryPutOn(definition, conditions, picked.id, putAt.trim() === '' ? undefined : Number(putAt)), 'THE GM');
    setPutAt('');
  };
  const step = (s: { id: string; value?: number }, by: number) => changeConditions(withTryValue(definition, conditions, s.id, (s.value ?? 0) + by), 'THE GM');
  const takeOff = (s: { id: string }) => changeConditions(withTryTakenOff(conditions, s.id), 'THE GM');

  // Typed DAMAGE (8t3b): worked out through every resistance the character has, the line said, then the health taken.
  const damageTypes = damageTypeChoices(definition);
  const typedHit = async (amount: number, type: string) => {
    const hit = await played.workOut([{ value: amount, type }]);
    if (!hit) return;
    logged('HEALTH', hit.words);
    if (hit.taken > 0) await send('damage', { amount: hit.taken });
  };

  // THE GM'S HAND's resistances by hand (8t3b), kept on the character's sheet as the HEALTH window keeps the GM's.
  const hand = handRows(played.sheet);
  const setHand = async (rows: Resistance[], words: string) => {
    if (await played.gmDoes({ act: 'resistances', rows })) logged('THE GM', words);
  };

  const rests = restsOf(definition);
  const pickedRest = rests.some((r) => r.id === restPick) ? restPick : rests[0]?.id ?? '';
  /** One of the draft's rests on the character and its token, rolled; the game's line into the log. A REST's pick, or the strip's (8t3c). */
  const callRest = async (restId: string = pickedRest) => {
    if (!api || !restId) return;
    const r = await api.tryRest(definition, { rest: restId, sheet: { ...character, ...healthSheet }, token, conditions, roll: true });
    if (!r.ok) { setRestError(r.error); return; }
    setRestError(null);
    const after = afterRest(definition, character, healthSheet, r.value);
    const nextToken = after.token ?? token;
    played.type(after.character);
    // What wore off or went down at it (8t3a): the conditions as the rest left them.
    setConditions(tryConditionsOf(r.value.conditions));
    setHealthSheet(after.healthSheet);
    setToken(nextToken);
    logged('REST', r.value.line);
    // What the player and the GM alone would be told: stress eased, and what a point did.
    for (const line of r.value.own ?? []) logged('REST', line);
    const h = await api.tryHealth(definition, { token: nextToken, sheet: after.healthSheet });
    if (h.ok) setHealth(h.value);
    // Back up at a rest that heals them (8t4b), as the table's rests notice it.
    await noticeHealth(nextToken, after.healthSheet, false);
  };

  /**
   * TURNS' BEGIN, NEXT TURN or END OF ROUND (8t4a): what the tracker's turn does to a token, done to the character's. Its rolls go to
   * the tray; the button and what ended or went down to the log, under where the fight stands; the HP it changed onto the token.
   */
  const takeTurn = async (moment: TurnMoment) => {
    const { made, error } = await played.turn(moment, token, table.turnEffects, downNow.current);
    if (!made) { setTurnError(error); return; }
    setTurnError(null);
    // Down by a burn, hurt while down, a death save come due (8t4b).
    setDown(made.dying ?? null);
    const at = turnsAfter(turns, moment);
    setTurns(at);
    setConditions(tryConditionsOf(made.conditions));
    logged(turnsWords(at), MOMENT_WORDS[moment]);
    for (const line of made.lines) logged(turnsWords(at), line);
    if (made.token.current !== token.current || made.token.temp !== token.temp) {
      setToken(made.token);
      if (api) {
        const h = await api.tryHealth(definition, { token: made.token, sheet: healthSheet });
        if (h.ok) setHealth(h.value);
      }
    }
  };

  return (
    <div data-testid="try-it-page" style={{ display: 'flex', flexDirection: 'column', gap: 12, maxWidth: 1440 }}>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', padding: '8px 12px', border: '1px solid var(--dark-green)' }}>
        <span style={{ ...small, opacity: 1 }}>THE DRAFT AS IT STANDS</span>
        <span style={why}>Unsaved changes included. What you type here isn&apos;t saved.</span>
        <span style={{ flex: 1 }} />
        <span role="group" aria-label="Try it as" style={{ display: 'inline-flex', border: '1px solid var(--green)' }}>
          {([[false, 'AS THE PLAYER'], [true, 'AS THE GM']] as const).map(([gm, label]) => (
            <button key={label} type="button" aria-pressed={asGm === gm} onClick={() => setAsGm(gm)}
              style={{ ...btn, border: 0, background: asGm === gm ? 'var(--green)' : 'none', color: asGm === gm ? 'var(--black)' : 'var(--green)', cursor: 'pointer' }}>{label}</button>
          ))}
        </span>
        {edit && differsFromSample(draft, character) && (
          <button type="button" className="utility-btn" style={btn} onClick={() => edit(withCharacterAsSample(draft, character))}>SAVE AS THE SAMPLE CHARACTER</button>
        )}
        <button type="button" className="utility-btn" style={btn} onClick={reset}>RESET TO THE SAMPLE</button>
      </div>

      {(rules.length > 0 || tableSwitches.length > 0 || applyOffered) && (
        <div style={{ display: 'flex', gap: 24, alignItems: 'center', flexWrap: 'wrap', padding: '6px 12px', border: '1px solid var(--dark-green)' }}>
          {rules.length > 0 && (
            <div role="group" aria-label="House rules to try" style={{ display: 'flex', gap: 14, alignItems: 'center', flexWrap: 'wrap' }}>
              <FieldName hint={HINTS['try.rules']} style={{ ...small, opacity: 1 }}>RULES</FieldName>
              {rules.map((r) => (
                <span key={r.id} style={{ display: 'inline-flex', gap: 6, alignItems: 'center', fontSize: 11, letterSpacing: 1 }}>
                  <ToggleSwitch on={onKey.split(',').includes(r.id)} name={`${(r.name.trim() || r.id).toUpperCase()} on`} onChange={(v) => setSwitched((s) => ({ ...s, [r.id]: v }))} />
                  {(r.name.trim() || r.id).toUpperCase()}
                </span>
              ))}
            </div>
          )}
          {/* THE TABLE (8t4c): the GAME tab's switches, beside the house rules, each said in the log when switched. */}
          {(tableSwitches.length > 0 || applyOffered) && (
            <div role="group" aria-label="The table" style={{ display: 'flex', gap: 14, alignItems: 'center', flexWrap: 'wrap' }}>
              <FieldName hint={HINTS['try.table']} style={{ ...small, opacity: 1 }}>THE TABLE</FieldName>
              {tableSwitches.map((s) => (
                <span key={s.key} title={s.title} style={{ display: 'inline-flex', gap: 6, alignItems: 'center', fontSize: 11, letterSpacing: 1 }}>
                  <ToggleSwitch on={table[s.key]} name={`${s.label} on`} onChange={(v) => { setTable((t) => ({ ...t, [s.key]: v })); logged('THE TABLE', `${s.label} ${v ? 'ON' : 'OFF'}`); }} />
                  {s.label}
                </span>
              ))}
              {applyDamage && (
                <span role="group" aria-label="Apply damage" style={{ display: 'inline-flex', gap: 6, alignItems: 'center', fontSize: 11, letterSpacing: 1 }}>
                  APPLY DAMAGE
                  <span style={{ display: 'inline-flex', border: '1px solid var(--green)' }}>
                    {(['auto', 'confirm', 'off'] as const).map((a) => (
                      <button key={a} type="button" aria-pressed={applyDamage === a}
                        onClick={() => { setApplyPicked(a); logged('THE TABLE', `APPLY DAMAGE ${a.toUpperCase()}`); }}
                        style={{ ...btn, fontSize: 10, padding: '2px 7px', border: 0, background: applyDamage === a ? 'var(--green)' : 'none', color: applyDamage === a ? 'var(--black)' : 'var(--green)', cursor: 'pointer' }}>{a.toUpperCase()}</button>
                    ))}
                  </span>
                </span>
              )}
            </div>
          )}
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 360px', gap: 14, alignItems: 'start' }}>
        <section aria-label="Made-up character" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {template ? (
            <div style={{ border: '1px solid var(--dark-green)' }}>
              <SheetRenderer template={template} data={data as never}
                onFieldChange={typeField}
                onFieldsChange={(changed) => played.type({ ...played.sheet, ...changed })}
                gm={asGm}
                vitals={vitals}
                carryingShown={table.encumbrance}
                playersChangeGear={table.gear}
                onRestTake={(restId) => { void callRest(restId); }}
                choicesRefused={played.refused}
                onLevelUp={() => setLevelUpAt({ x: 120, y: 80 })}
                aimedAt={attack === 'aim' && target ? { target: target.name, changes: onThem(picking, (target.on ?? []).map((id) => ({ id }))) } : null}
                {...played.actions} />
            </div>
          ) : <p style={why}>{api ? 'LOADING…' : 'No sheet without the server.'}</p>}
          {problems.length > 0 && (
            <ul role="alert" style={{ margin: 0, paddingLeft: '1.2em', color: 'var(--warning)', fontSize: 12 }}>
              {problems.slice(0, 5).map((p, i) => <li key={i}><b>{problemWhere(definition, p.where)}</b>: {p.message}</li>)}
            </ul>
          )}
          <p style={{ ...why, margin: 0, fontSize: 11 }}>Type to try it: formulas from STATS &amp; RULES work themselves out a moment later, by the game&apos;s own engine. Every button on the sheet works as at the table, and nothing is saved.</p>
          {/* Under the sheet (the user, 2026-12-02), as wide as the table's tray window: its floor keeps one shape, so wider is taller. */}
          <div data-testid="try-tray-dock" style={{ width: '100%', maxWidth: TRAY_WIDTH, alignSelf: 'center' }}>
            <DiceTrayWindow docked socketRef={trayRef} pos={NOWHERE} setPos={ignore} onClose={ignore} gm={asGm}
              healTargets={people.map((p) => ({ id: p.locationId, name: p.name, inFight: false }))} />
          </div>
          {levelUpAt && template && (
            <LevelUpFlow sheet={{ data: played.sheet }} template={template} refused={played.refused} name={String(played.sheet.name ?? '')}
              emit={(action) => played.actions.onLevel(action)} gm={asGm} pos={levelUpAt} setPos={setLevelUpAt}
              onLeave={() => setLevelUpAt(null)} onDone={() => setLevelUpAt(null)} />
          )}
        </section>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <section aria-label="Health" style={box}>
            <FieldName hint={HINTS['try.health']} style={small}>HEALTH{model ? ` · ${model.toUpperCase()}` : ''}</FieldName>
            {!health || !fullView ? <p style={why}>{api ? 'LOADING…' : 'No health without the server.'}</p>
              : model === 'none' ? <NoHealthNotice editing />
                : model === 'pool'
                  ? <PoolPanel token={token} send={send} types={damageTypes} hit={typedHit} />
                  : <ModelHealthEditor view={fullView} target={location} send={send} gm />}
            {healthError && model === 'pool' && <p role="alert" style={{ color: 'var(--danger)', fontSize: 11, margin: 0 }}>{healthError}</p>}
            {health && othersView && model !== 'none' && (
              <div style={{ borderTop: '1px solid var(--dark-green)', paddingTop: 8, display: 'flex', flexDirection: 'column', gap: 4 }}>
                <FieldName hint={HINTS['try.othersSee']} style={small}>WHAT OTHERS SEE</FieldName>
                <HeartMonitor band={monitorBandFor(othersView, location)} />
                <ModelHealthDescription view={othersView} target={location} />
              </div>
            )}
          </section>

          <section aria-label="A rest" style={box}>
            <span style={small}>A REST</span>
            {rests.length === 0 ? <p style={{ ...why, margin: 0 }}>No rest is on: turn one on in RESTS.</p> : (
              <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                <select aria-label="Rest" value={pickedRest} style={input} onChange={(e) => setRestPick(e.target.value)}>
                  {rests.map((r) => <option key={r.id} value={r.id}>{r.name.toUpperCase()}</option>)}
                </select>
                <button type="button" className="utility-btn" style={{ ...btn, background: 'var(--green)', color: 'var(--black)' }} disabled={!api} onClick={() => { void callRest(); }}>CALL A REST</button>
              </div>
            )}
            {restError && <p role="alert" style={{ color: 'var(--danger)', fontSize: 11, margin: 0 }}>{restError}</p>}
            <p style={{ ...why, margin: 0, fontSize: 11 }}>On this character and its token, through the game&apos;s own rules, dice rolled. The line the game would log goes in the TRY IT LOG.</p>
          </section>

          <section aria-label="Turns" style={box}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <FieldName hint={HINTS['try.turns']} style={small}>TURNS</FieldName>
              <span style={{ flex: 1 }} />
              <span data-testid="try-turns-at" style={{ ...small, opacity: 1 }}>{turns ? turnsWords(turns) : 'NOT IN A FIGHT'}</span>
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {(turns ? (['next', 'round'] as const) : (['begin'] as const)).map((m, i) => (
                <button key={m} type="button" className="utility-btn" disabled={!api} onClick={() => { void takeTurn(m); }}
                  style={i === 0 ? { ...btn, background: 'var(--green)', color: 'var(--black)' } : btn}>{MOMENT_WORDS[m]}</button>
              ))}
            </div>
            {turnError && <p role="alert" style={{ color: 'var(--danger)', fontSize: 11, margin: 0 }}>{turnError}</p>}
            <p style={{ ...why, margin: 0, fontSize: 11 }}>What a turn does at the table: each condition&apos;s EACH TURN rolled into the tray, one ending at the end of its next turn taken off, numbers lowered, and at END OF ROUND the rounds left counted down. Down under the game&apos;s dying rule, its turn brings a death save due on the sheet.</p>
          </section>

          <section aria-label="The GM's hand" style={box}>
            <span style={small}>THE GM&apos;S HAND</span>
            {upBy === 'xp' && (
              <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                <span style={small}>GIVE XP</span>
                <input type="number" className="in-place-number" aria-label="XP to give" value={xpText} style={{ ...input, width: 72 }} onChange={(e) => setXpText(e.target.value)} />
                <button type="button" className="utility-btn" style={btn} disabled={!api} onClick={() => { void giveXp(); }}>GIVE XP</button>
              </div>
            )}
            {upBy === 'level' && (
              <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                <button type="button" className="utility-btn" style={btn} disabled={!api} onClick={() => { void giveLevel(); }}>GIVE A LEVEL</button>
                <span style={{ ...why, fontSize: 11 }}>Then LEVEL UP on the sheet, as a player would.</span>
              </div>
            )}
            {(toPutOn.length > 0 || shownOn.length > 0) && (
              <div role="group" aria-label="Conditions" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {toPutOn.length > 0 && picked && (
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                    <span style={small}>PUT ON</span>
                    <select aria-label="Condition to put on" value={picked.id} style={input} onChange={(e) => { setPutId(e.target.value); setPutAt(''); }}>
                      {toPutOn.map((c) => <option key={c.id} value={c.id}>{c.name.toUpperCase()}</option>)}
                    </select>
                    {picked.number && (
                      <>
                        <span style={small}>AT</span>
                        <input type="number" className="in-place-number" aria-label="Put on at" min={1} max={picked.number.most} placeholder={String(picked.number.start ?? 1)} value={putAt}
                          style={{ ...input, width: 52 }} onChange={(e) => setPutAt(e.target.value)} />
                      </>
                    )}
                    <button type="button" className="utility-btn" style={btn} onClick={putOn}>PUT ON</button>
                  </div>
                )}
                {shownOn.map((s) => (
                  <div key={s.id} role="group" aria-label={`${s.name} on the character`} style={{ border: '1px solid var(--warning)', padding: '4px 6px', display: 'flex', flexDirection: 'column', gap: 2 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'var(--warning)', fontSize: 11, letterSpacing: 1 }}>
                      <b style={{ fontWeight: 'normal' }}>{s.name.toUpperCase()}</b>
                      {s.left !== undefined && <span style={{ fontSize: 10 }}>{s.left} {s.left === 1 ? 'ROUND' : 'ROUNDS'} LEFT</span>}
                      {s.value !== undefined && (
                        <span style={{ display: 'inline-flex', alignItems: 'center', border: '1px solid var(--warning)' }}>
                          <button type="button" aria-label={`Lower ${s.name}`} disabled={s.value <= 1} onClick={() => step(s, -1)} style={stepButton(s.value <= 1)}>−</button>
                          <b aria-label={`${s.name} at`} style={{ minWidth: '1.6em', textAlign: 'center' }}>{s.value}</b>
                          <button type="button" aria-label={`Raise ${s.name}`} disabled={s.value >= (s.most ?? s.value)} onClick={() => step(s, 1)} style={stepButton(s.value >= (s.most ?? s.value))}>+</button>
                        </span>
                      )}
                      <span style={{ flex: 1 }} />
                      <button type="button" className="utility-btn" aria-label={`Take off ${s.name}`} style={{ ...btn, fontSize: 9, padding: '1px 6px' }} onClick={() => takeOff(s)}>TAKE OFF</button>
                    </div>
                    {s.words.length > 0 && <span style={{ fontSize: 10, opacity: 0.85 }}>{s.words.join(' · ')}{s.reminder ? ' (a reminder: not on the sheet\'s numbers)' : ''}</span>}
                  </div>
                ))}
              </div>
            )}
            {(
              <ResistPicker name="Resistances" label="RESISTANCE" definition={definition} rows={hand} disabled={!api} onChange={(rows, words) => { void setHand(rows, words); }} />
            )}
            {template?.casting && (
              <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                <button type="button" className="utility-btn" style={btn} disabled={!api} onClick={() => { void refillPools(); }}>REFILL POOLS</button>
                <span style={{ ...why, fontSize: 11 }}>Every slot and point back, as on the GAME tab.</span>
              </div>
            )}
            {givable.length === 0 ? <p style={{ ...why, margin: 0 }}>No items yet: make some in ITEMS.</p> : (
              <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                <span style={small}>GIVE AN ITEM</span>
                <select aria-label="Item to give" value={pickedItem} style={input} onChange={(e) => setGiveId(e.target.value)}>
                  {givable.map((i) => <option key={i.id} value={i.id}>{i.label}</option>)}
                </select>
                <button type="button" className="utility-btn" style={{ ...btn, background: 'var(--green)', color: 'var(--black)' }} disabled={!api} onClick={() => { void give(pickedItem); }}>GIVE</button>
                <button type="button" className="utility-btn" style={btn} disabled={!api} onClick={() => { void give(null); }}>ADD EVERY ITEM</button>
              </div>
            )}
            {givable.length > 0 && <p style={{ ...why, margin: 0, fontSize: 11 }}>Onto the character&apos;s gear, as a shop or GIVE.EXE lands it at the table: a line of its type with its own values.</p>}
          </section>

          <section aria-label="An NPC to fight" style={box}>
            <span style={small}>AN NPC TO FIGHT</span>
            {tiers.length === 0 ? <p style={{ ...why, margin: 0 }}>No tiers yet: make one in NPCS.</p> : (
              <>
                <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                  <TierSelect label="Tier" tiers={tiers} value={pickedTier} onChange={setTier} style={input} />
                  <FieldName hint={HINTS['try.level']} style={small}>LEVEL</FieldName>
                  <input type="number" className="in-place-number" aria-label="NPC level" min={0} max={99} value={level} style={{ ...input, width: 56 }}
                    onChange={(e) => { if (e.target.value.trim() !== '') setLevel(Math.max(0, Math.min(99, Math.round(Number(e.target.value) || 0)))); }} />
                  <button type="button" className="utility-btn" style={{ ...btn, background: 'var(--green)', color: 'var(--black)' }} disabled={!api} onClick={makeNpc}>
                    {npc ? 'ROLL AGAIN' : 'MAKE AN NPC'}
                  </button>
                </div>
                {npcError && <p role="alert" style={{ color: 'var(--danger)', fontSize: 11, margin: 0 }}>{npcError}</p>}
                {npc ? (
                  <div data-testid="npc" style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '6px 12px' }}>
                    {[['HP', npc.hp], ['DEFENSE', npc.defense], ...npcNumbers.map((f) => [f.label.toUpperCase(), npc.values[f.id]] as const)].map(([name, b]) => {
                      const t = triedText(b as TriedTier['hp']);
                      return (
                        <div key={name as string} style={{ display: 'flex', flexDirection: 'column' }}>
                          <span style={small}>{name as string}</span>
                          <span style={{ color: 'var(--green)' }}>{t.value}{t.dice && <span style={{ opacity: 0.6, fontSize: 10 }}> {t.dice}</span>}</span>
                        </div>
                      );
                    })}
                  </div>
                ) : <p style={{ ...why, margin: 0 }}>As GENERATE_SHEET would make it, rolled for the level.</p>}
                {target && (
                  <div role="group" aria-label="As a target" style={{ display: 'flex', flexDirection: 'column', gap: 6, borderTop: '1px solid var(--dark-green)', paddingTop: 6 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <FieldName hint={HINTS['try.attack']} style={small}>AS A TARGET</FieldName>
                      <span style={{ flex: 1 }} />
                      <span data-testid="try-target-hp" style={{ color: target.current > 0 ? 'var(--green)' : 'var(--danger)' }}>{target.current}/{target.max}{target.current > 0 ? '' : ' · DOWN'}</span>
                    </div>
                    <ArmorLines armor={target.armor} />
                    {target.waiting.map((h, i) => (
                      <div key={i} role="group" aria-label={`Waiting hit ${i + 1}`} style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', fontSize: 11, color: 'var(--warning)' }}>
                        <span style={{ flex: 1, minWidth: 0 }}>{h.what}: {h.row}</span>
                        <button type="button" className="utility-btn" style={{ ...btn, fontSize: 9, padding: '1px 6px' }}
                          onClick={() => { void applyHit(i); }}>APPLY</button>
                        <button type="button" className="utility-btn" style={{ ...btn, fontSize: 9, padding: '1px 6px' }}
                          onClick={() => { const done = dismissWaiting(target, i); if (done) { setTarget(done.target); logged('ATTACK', done.line); } }}>DISMISS</button>
                      </div>
                    ))}
                    <ResistPicker name="Its resistances" label="RESISTS" definition={definition} rows={target.hand} disabled={!api}
                      onChange={(rows, words) => { setTarget({ ...target, hand: rows }); logged('THE GM', `${target.name.toUpperCase()} ${words}`); }} />
                    {targetOffers.length > 0 && (
                      <div role="group" aria-label="Its conditions" style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <FieldName hint={HINTS['try.targetOn']} style={small}>IT IS</FieldName>
                        {targetOffers.map((c) => {
                          const has = (target.on ?? []).includes(c.id);
                          return (
                            <button key={c.id} type="button" className="utility-btn" aria-pressed={has} style={has ? { ...btn, background: 'var(--green)', color: 'var(--black)' } : btn}
                              onClick={() => { setTarget({ ...target, on: has ? (target.on ?? []).filter((x) => x !== c.id) : [...(target.on ?? []), c.id] }); logged('THE GM', `${target.name.toUpperCase()} ${has ? 'NO LONGER' : 'IS'} ${c.name.toUpperCase()}`); }}>{c.name.toUpperCase()}</button>
                          );
                        })}
                      </div>
                    )}
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <button type="button" className="utility-btn" aria-pressed={attack !== null} disabled={!api}
                        style={attack ? { ...btn, background: 'var(--green)', color: 'var(--black)' } : btn}
                        onClick={() => { if (attack) { setAttack(null); logged('ATTACK', 'CALLED OFF'); } else setAttack('aim'); }}>{attack ? 'CALL IT OFF' : 'ATTACK IT'}</button>
                      {attack && <span role="status" data-testid="try-attack-at" style={{ ...small, opacity: 1, color: 'var(--warning)' }}>{ATTACK_WORDS[attack]}</span>}
                    </div>
                    <div role="group" aria-label="It hits back" style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <label style={{ ...small, display: 'inline-flex', gap: 4, alignItems: 'center' }}>TO HIT
                        <input aria-label="Its to hit" value={backToHit} maxLength={4} style={{ ...input, width: 44 }} onChange={(e) => setBackToHit(e.target.value)} /></label>
                      <label style={{ ...small, display: 'inline-flex', gap: 4, alignItems: 'center' }}>DAMAGE
                        <input aria-label="Its damage" value={backDamage} maxLength={60} style={{ ...input, width: 90 }} onChange={(e) => setBackDamage(e.target.value)} /></label>
                      {damageTypes.length > 1 && (
                        <select aria-label="Its damage type" value={backType} style={input} onChange={(e) => setBackType(e.target.value)}>
                          {damageTypes.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                        </select>
                      )}
                      {byWay && (
                        <select aria-label="How it attacks" value={backWay} style={input} onChange={(e) => setBackWay(e.target.value as 'melee' | 'ranged')}>
                          <option value="melee">MELEE</option><option value="ranged">RANGED</option>
                        </select>
                      )}
                      <button type="button" className="utility-btn" disabled={!api} style={{ ...btn, borderColor: 'var(--danger)', color: 'var(--danger)' }}
                        onClick={() => { void itHitsBack(target); }}>IT HITS BACK</button>
                    </div>
                    {backError && <p role="alert" style={{ color: 'var(--danger)', fontSize: 11, margin: 0 }}>{backError}</p>}
                    {backWaiting.map((h, i) => (
                      <div key={i} role="group" aria-label={`Waiting on the character ${i + 1}`} style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', fontSize: 11, color: 'var(--warning)' }}>
                        <span style={{ flex: 1, minWidth: 0 }}>ON THE CHARACTER: {h.row}</span>
                        <button type="button" className="utility-btn" style={{ ...btn, fontSize: 9, padding: '1px 6px' }} onClick={() => { void settleWaitingBack(i, true); }}>APPLY</button>
                        <button type="button" className="utility-btn" style={{ ...btn, fontSize: 9, padding: '1px 6px' }} onClick={() => { void settleWaitingBack(i, false); }}>DISMISS</button>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </section>

          {draftHeals(definition, model) && (
            <section aria-label="Allies to heal" style={box}>
              <FieldName hint={HINTS['try.allies']} style={small}>ALLIES TO HEAL</FieldName>
              {allies.map((a) => (
                <div key={a.id} role="group" aria-label={a.name} style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto 44px', gap: 8, alignItems: 'center', fontSize: 12 }}>
                  <span>{a.name}</span>
                  <span style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
                    <input type="number" className="in-place-number" aria-label={`${a.name} health`} min={0} max={a.max} value={a.current} style={{ ...input, width: 56 }}
                      onChange={(e) => setAllies((l) => withAlly(l, a.id, { current: Number(e.target.value) }))} />
                    /
                    <input type="number" className="in-place-number" aria-label={`${a.name} most health`} min={1} max={MOST_HEALTH} value={a.max} style={{ ...input, width: 56 }}
                      onChange={(e) => setAllies((l) => withAlly(l, a.id, { max: Number(e.target.value) }))} />
                  </span>
                  <span style={{ ...small, opacity: 1, color: a.current > 0 ? 'var(--green)' : 'var(--danger)' }}>{a.current > 0 ? 'UP' : 'DOWN'}</span>
                </div>
              ))}
              <p style={{ ...why, margin: 0, fontSize: 11 }}>Made up, for HEAL in the dice tray. Type their health; at 0 they are down.</p>
            </section>
          )}

          {/* At the bottom of the column (the user, 2026-12-02): it grows as things happen, and nothing above it moves while used. */}
          <section aria-label="TRY IT log" style={box}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span style={small}>TRY IT LOG</span>
              <span style={{ flex: 1 }} />
              {log.length > 0 && <button type="button" className="utility-btn" style={{ ...btn, fontSize: 9, padding: '1px 6px' }} onClick={() => setLog([])}>CLEAR</button>}
            </div>
            {log.length === 0 ? <p style={{ ...why, margin: 0, fontSize: 11 }}>Health, rests and what the GM gives land here. Rolls go to the dice tray, as at the table. Never the table&apos;s log.</p> : (
              <div data-testid="try-log" style={{ fontSize: 11, display: 'flex', flexDirection: 'column', gap: 3, maxHeight: 220, overflowY: 'auto' }}>
                {log.map((l, i) => (
                  <div key={i} style={{ borderLeft: '2px solid var(--dark-green)', paddingLeft: 6 }}>
                    <span style={{ ...small, display: 'block' }}>{l.what}</span>{l.text}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
