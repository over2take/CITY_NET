import React, { useEffect, useState } from 'react';
import ReactDOM from 'react-dom';
import { TerminalWindow, type TerminalAction, type TerminalFolder } from './TerminalWindow';
import { BracketPortrait } from './BracketPortrait';
import { BuyNumbers } from './BuyNumbers';
import { KitsStep } from './KitsStep';
import { MoneyStep } from './MoneyStep';
import { PlaceNumbers } from './PlaceNumbers';
import { ChoicesSection } from './ChoicesSection';
import type { Socket } from 'socket.io-client';
import { ImportSheetDialog } from './ImportSheetDialog';
import { usePlayerSheet, uploadSheetPortrait } from '../hooks/usePlayerSheet';
import type { CharacterSheet, SheetFieldValue, SheetTemplate } from '../sheets';
import type { ChoicesAction } from '../sheets/choicesShown';
import { useChoicesRefused } from '../hooks/useChoicesRefused';
import { canImport } from '../sheets/importable';
import {
  flowDone, flowStepName, flowSteps, gmStatsWords, isStatsStep, rolledPool, savedStep, statProblem, statsToSet, stepAnswered, stepTicked, stepListId, stepWay, whoFields,
  ranksToSet, rankOpen, pickWords, type CreationShown,
} from '../sheets/newCharacterFlow';
import { themeRoot } from '../utils/themeRoot';
import { workedOn } from '../sheets/choicesShown';
import { WordNumbersContext } from '../hooks/useReadWords';

// NEW_CHARACTER.EXE (7c2; approved mockup docs/mockups/new-character.html, 2026-11-03; a terminal
// window, as ID.EXE is, the user's call of 2026-11-04). It starts with the ways in as its folders, each
// saying what it is with a button to go ahead: MAKE ONE HERE, UPLOAD A SHEET (today's IMPORT, taken as
// it is with no steps after it) and THE BLANK FORM. Making one, the folders become the steps their GM
// set, every answer written to the sheet as they go; a step opens once those before it are answered,
// as one may need an earlier one (a class, a stat). Closing it, or LEAVE FOR NOW, loses nothing: the
// place is on the sheet (backend creation.js), and the sheet's CREATING · CONTINUE opens it there
// again. What a step asks and whether it is answered is sheets/newCharacterFlow.ts. A portrait is
// uploaded on WHO THEY ARE, the sheet's own frame; the window has none above its folders, being about
// the making of a character (the user, 2026-11-04). What it says of the open folder is inside the panel,
// so the panel starts level with the folders and each one's lead-in meets it.
//
// The GM's FILL IT IN FOR THEM (7c5, FillInForThemWindow) draws the same flow for a player, on the player's
// sheet, with every limit off: no START, every folder open, NEXT and FINISH never held, stats typed in.

interface Props {
  pos: { x: number; y: number };
  setPos: (pos: { x: number; y: number }) => void;
  socket: Socket | null;
  userName: string;
  /** Who is uploading a portrait. Without it, WHO THEY ARE offers no upload. */
  authToken?: string | null;
  /** Closed with the character unfinished: their place is kept. */
  onLeave: () => void;
  /** Finished, or uploaded: the window closes on their sheet. */
  onDone: () => void;
  /** Changes when a roll has opened the tray: this stays in front, as the next step is here. */
  raiseOn?: number;
}

/** What the flow is drawn for: a player's own sheet, or the GM filling in one (7c5). */
export interface FlowWindowProps {
  pos: { x: number; y: number };
  setPos: (pos: { x: number; y: number }) => void;
  sheet: CharacterSheet | null;
  template: SheetTemplate | null | undefined;
  onField: (id: string, value: SheetFieldValue) => void;
  /** A step of the flow, for the server (backend creation.js). */
  act: (action: Record<string, unknown>) => void;
  /** A pick, for the server. */
  choose: (action: ChoicesAction) => void;
  /** An increase's points spent or taken back, for the server (a levelAction). */
  onLevel: (action: Record<string, unknown>) => void;
  refused: string | null;
  upload?: (file: File) => Promise<unknown> | void;
  onLeave: () => void;
  onDone: () => void;
  raiseOn?: number;
  /** The player being filled in for. Unsaid: a player at their own. */
  forPlayer?: string;
  /** What UPLOAD A SHEET's import does. */
  onImport?: (fields: Record<string, SheetFieldValue>, opts?: { replace?: boolean; cyberware?: unknown; picks?: unknown }) => void;
  /** Whose a character's own file, picked there, comes in over (ImportSheetDialog). */
  character?: React.ComponentProps<typeof ImportSheetDialog>['character'];
}

/** Before the steps, while there is a choice of how to start. */
const START = 'start';
const WAYS: TerminalFolder[] = [
  { id: 'make', label: 'MAKE ONE HERE', name: 'MAKE ONE HERE' },
  { id: 'upload', label: 'UPLOAD A SHEET', name: 'UPLOAD A SHEET' },
  { id: 'form', label: 'THE BLANK FORM', name: 'THE BLANK FORM' },
];

const small: React.CSSProperties = { fontSize: '0.6rem', letterSpacing: '1px', opacity: 0.75 };
const why: React.CSSProperties = { fontSize: '0.7rem', lineHeight: 1.45, opacity: 0.85, margin: 0 };
const btn: React.CSSProperties = {
  background: 'none', border: '1px solid var(--dark-green)', color: 'var(--green)', cursor: 'pointer', whiteSpace: 'nowrap',
  fontFamily: 'inherit', fontSize: '0.65rem', letterSpacing: '1px', padding: '3px 9px', textAlign: 'center', boxSizing: 'border-box', lineHeight: 'normal',
};
const box: React.CSSProperties = {
  background: 'color-mix(in srgb, var(--green) 6%, var(--black))', border: '1px solid var(--dark-green)', color: 'var(--green)',
  fontFamily: 'inherit', fontSize: '0.75rem', padding: '3px 6px', boxSizing: 'border-box', width: '100%',
};
const confirm: React.CSSProperties = { ...btn, borderColor: 'var(--green)', alignSelf: 'flex-start', padding: '5px 14px' };
const page: React.CSSProperties = { display: 'flex', flexDirection: 'column', gap: '10px' };
/** Says which folder is open, at the head of the panel. */
const head: React.CSSProperties = { fontSize: 10, letterSpacing: 1, opacity: 0.8 };

export function NewCharacterWindow({ pos, setPos, socket, userName, authToken, onLeave, onDone, raiseOn }: Props) {
  const { sheet, template, handleFieldChange } = usePlayerSheet(socket, userName);
  const refused = useChoicesRefused(socket);
  return (
    <FlowWindow pos={pos} setPos={setPos} sheet={sheet} template={template} onField={handleFieldChange} refused={refused} raiseOn={raiseOn}
      act={(action) => socket?.emit('creationAction', action)}
      choose={(action) => socket?.emit('choicesAction', action)}
      onLevel={(action) => socket?.emit('levelAction', action)}
      upload={authToken ? (file) => uploadSheetPortrait(authToken, file) : undefined}
      onImport={(fields, opts) => { socket?.emit('importSheetFields', { fields, replace: opts?.replace, cyberware: opts?.cyberware, picks: opts?.picks }); }}
      character={{ socket }}
      onLeave={onLeave} onDone={onDone} />
  );
}

/** The stats held as ranks (7f1c2): each picked by name, those above AT START off for a player; the lowest until picked. */
function RankPicks({ groups, data, gm, onPick }: { groups: CreationShown['stats']; data: Record<string, unknown> | null | undefined; gm: boolean; onPick: (id: string, step: string) => void }) {
  return (
    <section aria-label="Ranks" style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
      <span style={small}>RANKS</span>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '6px' }}>
        {groups.flatMap((g) => g.stats).map((s) => {
          const step = String(data?.[`${s.id}_rank`] ?? '0');
          return (
            <label key={s.id} style={{ border: '1px solid var(--green)', padding: '4px', display: 'flex', flexDirection: 'column', gap: '2px', alignItems: 'center', textAlign: 'center' }}>
              <span style={small}>{s.label}</span>
              <select aria-label={`${s.label} rank`} style={{ ...box, textAlign: 'center', colorScheme: 'dark' }} value={step} onChange={(e) => onPick(s.id, e.target.value)}>
                {(s.ranks ?? []).map((name, i) => <option key={i} value={String(i)} disabled={!rankOpen(s, i, gm)}>{name}</option>)}
              </select>
              {!gm && s.atStart !== undefined && s.ranks && <span style={small}>UP TO {s.ranks[s.atStart]} TO START</span>}
            </label>
          );
        })}
      </div>
    </section>
  );
}

export function FlowWindow({ pos, setPos, sheet, template, onField, act, choose, onLevel, refused, upload, onLeave, onDone, raiseOn, forPlayer, onImport, character }: FlowWindowProps) {
  const gm = !!forPlayer;
  // The folder shown, ahead of the server's answer so NEXT doesn't wait on it. Null: as the sheet says.
  const [moved, setMoved] = useState<string | null>(null);
  // The way in shown, on START.
  const [way, setWay] = useState(WAYS[0].id);
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [importPos, setImportPos] = useState({ x: pos.x + 60, y: pos.y + 60 });
  const [formTaken, setFormTaken] = useState(false);
  const data = sheet?.data;
  const done = flowDone(data);
  useEffect(() => { if (done) onDone(); }, [done]); // eslint-disable-line react-hooks/exhaustive-deps

  const title = gm ? `NEW_CHARACTER.EXE · ${forPlayer.toUpperCase()} [GM]` : `NEW_CHARACTER.EXE · ${(template?.name ?? '').toUpperCase()}`;

  if (!sheet || !template?.creation) {
    return (
      <TerminalWindow title={title} pos={pos} setPos={setPos} onClose={onLeave} panelMode="controls"
        folders={[{ id: START, label: 'START' }]} open={START} onOpen={() => {}}>
        <span style={why}>ACCESSING RECORD...</span>
      </TerminalWindow>
    );
  }

  const steps = flowSteps(template);
  // Without SHEET IMPORT there is only one way to start, so nothing to ask.
  const hasStart = !gm && canImport(sheet.system);
  const open = moved ?? savedStep(template, data) ?? (hasStart ? START : steps[0]);
  const starting = open === START;
  const index = steps.indexOf(open);
  const answered = (id: string) => stepAnswered(template, id, data);
  /** A step opens once every step before it is answered. */
  const reachable = (i: number) => gm || steps.slice(0, i).every(answered);

  const goTo = (id: string) => {
    setMoved(id);
    if (id !== START) act({ kind: 'at', step: id });
  };

  const folders: TerminalFolder[] = starting ? WAYS : steps.map((id, i) => {
    const name = flowStepName(template, id);
    const ticked = id !== open && reachable(i) && stepTicked(template, id, data, i < index);
    return { id, label: `${ticked ? '✓ ' : ''}${name}`, name: ticked ? `${name}, answered` : name, disabled: !reachable(i) };
  });

  const last = index === steps.length - 1;
  const everyAnswered = steps.every(answered);
  const canGoOn = index >= 0 && (gm || (last ? everyAnswered : answered(open)));
  const actions: TerminalAction[] = [
    ...(index >= 0 ? [{
      key: 'back', label: 'BACK', disabled: index === 0 && !hasStart,
      onClick: () => goTo(index === 0 ? START : steps[index - 1]),
    }] : []),
    { key: 'leave', label: 'LEAVE FOR NOW', onClick: onLeave },
    ...(index >= 0 ? [{
      key: 'next', label: last ? 'FINISH' : 'NEXT', tone: 'primary' as const, disabled: !canGoOn,
      title: canGoOn ? undefined : 'Finish this step first',
      onClick: () => {
        if (!last) return goTo(steps[index + 1]);
        act({ kind: 'finish' });
        return onDone();
      },
    }] : []),
  ];

  const listId = stepListId(open);
  const body = () => {
    if (starting && way === 'make') {
      return (
        <div style={page}>
          <p style={why}>Step by step, as your GM set it up. Your answers are saved as you go, so you can leave and come back.</p>
          <p style={small}>{steps.map((id) => flowStepName(template, id)).join(' · ')}</p>
          <button type="button" style={confirm} onClick={() => goTo(steps[0])}>BEGIN</button>
        </div>
      );
    }
    if (starting && way === 'upload') {
      return (
        <div style={page}>
          <p style={why}>A filled-in form, or a sheet you already have. It is taken as it is, with no steps after it.</p>
          <button type="button" style={confirm} onClick={() => setIsImportOpen(true)}>CHOOSE A SHEET</button>
        </div>
      );
    }
    if (starting) {
      return (
        <div style={page}>
          <p style={why}>To fill in outside the game, made from this system&apos;s own sheet.</p>
          <a href="/api/sheets/import/template.pdf" download style={{ ...confirm, textDecoration: 'none' }} onClick={() => setFormTaken(true)}>DOWNLOAD THE FORM</a>
          {formTaken && <p role="status" style={{ ...why, color: 'var(--cyan)', opacity: 1 }}>Fill it in, then come back and UPLOAD A SHEET.</p>}
        </div>
      );
    }
    if (open === 'who') {
      const name = String(data?.[template.header?.nameField ?? 'name'] ?? '');
      return (
        <div style={page}>
          <p style={why}>Who they are. The rest can wait; a name can&apos;t.</p>
          <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-start', flexWrap: 'wrap' }}>
            <BracketPortrait initial={(name.trim() || '?').charAt(0).toUpperCase()} portraitUrl={sheet.portrait_url} portraitCrop={sheet.portrait_crop} size={120}
              onUpload={upload} />
            <div style={{ ...page, flex: '1 1 160px', minWidth: 0 }}>
              {whoFields(template).map((f) => (
                <label key={f.id} style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                  <span style={small}>{f.label.toUpperCase()}</span>
                  {f.type === 'textarea'
                    ? <textarea aria-label={f.label} rows={3} style={{ ...box, resize: 'vertical' }} value={String(data?.[f.id] ?? '')} onChange={(e) => onField(f.id, e.target.value)} />
                    : <input aria-label={f.label} style={box} value={String(data?.[f.id] ?? '')} onChange={(e) => onField(f.id, e.target.value)} />}
                </label>
              ))}
            </div>
          </div>
        </div>
      );
    }
    if (open === 'money') {
      return (
        <div style={page}>
          <MoneyStep money={template.creation?.money ?? []} data={data} system={sheet.system}
            onRoll={(id) => act({ kind: 'moneyRoll', id })}
            onType={(id, amount) => act({ kind: 'moneyTyped', id, amount })}
            onClear={gm ? (id) => act({ kind: 'clearRoll', money: id }) : undefined} />
          {refused && <p role="alert" style={{ ...why, color: 'var(--warning)', opacity: 1 }}>{refused}</p>}
        </div>
      );
    }
    if (open === 'kits') {
      return (
        <div style={page}>
          <KitsStep template={template} data={data} gm={gm} onPick={(kit) => act({ kind: 'kit', kit })} />
          {refused && <p role="alert" style={{ ...why, color: 'var(--warning)', opacity: 1 }}>{refused}</p>}
        </div>
      );
    }
    const statWay = isStatsStep(open) ? stepWay(template, open) : null;
    // The stats held as ranks (7f1c2), picked by name in any stats step, up to AT START for a player.
    const rankGroups = isStatsStep(open) ? ranksToSet(template, open) : [];
    const rankPicks = rankGroups.length ? <RankPicks groups={rankGroups} data={data} gm={gm} onPick={(id, step) => onField(`${id}_rank`, step)} /> : null;
    // Filling it in, the GM types stats whatever the way: what the way would give is said above the boxes.
    const setBy = gm ? null : statWay;
    if (setBy?.way === 'buy') {
      return (
        <div style={page}>
          <BuyNumbers way={setBy} groups={statsToSet(template, open)} data={data} named={open === 'stats'}
            onBuy={(stat, value) => act({ kind: 'buy', step: open, stat, value })} />
          {rankPicks}
          {refused && <p role="alert" style={{ ...why, color: 'var(--warning)', opacity: 1 }}>{refused}</p>}
        </div>
      );
    }
    if (setBy?.way === 'roll') {
      const pool = rolledPool(data, open);
      return (
        <div style={page}>
          <p style={why}>{pool
            ? 'Rolled, and kept. Your GM can clear it for another go.'
            : setBy.placed === 'arrange' ? `${setBy.each}, once for each stat, then placed as you like.` : `${setBy.each} for each stat, in order. What comes up is yours.`}</p>
          {!pool && <button type="button" style={confirm} onClick={() => act({ kind: 'roll', step: open })}>ROLL THEM</button>}
          <PlaceNumbers groups={statsToSet(template, open)} numbers={pool ?? []} data={data} named={open === 'stats'} fixed={!pool || setBy.placed !== 'arrange'}
            onPlace={(stat, value) => act({ kind: 'place', step: open, stat, value })} />
          {rankPicks}
          {refused && <p role="alert" style={{ ...why, color: 'var(--warning)', opacity: 1 }}>{refused}</p>}
        </div>
      );
    }
    if (setBy?.way === 'array') {
      return (
        <div style={page}>
          <PlaceNumbers groups={statsToSet(template, open)} numbers={setBy.numbers} data={data} named={open === 'stats'}
            onPlace={(stat, value) => act({ kind: 'place', step: open, stat, value })} />
          {rankPicks}
          {refused && <p role="alert" style={{ ...why, color: 'var(--warning)', opacity: 1 }}>{refused}</p>}
        </div>
      );
    }
    if (isStatsStep(open)) {
      const pool = rolledPool(data, open);
      return (
        <div style={page}>
          <p style={why}>{gm && statWay ? gmStatsWords(statWay, pool) : 'Type in what you have.'}</p>
          {statWay?.way === 'roll' && !pool && <button type="button" style={confirm} onClick={() => act({ kind: 'roll', step: open })}>ROLL THEM</button>}
          {statWay?.way === 'roll' && pool && <button type="button" style={confirm} onClick={() => act({ kind: 'clearRoll', step: open })}>CLEAR THE ROLL</button>}
          {statsToSet(template, open).map((g) => (
            <section key={g.id} aria-label={g.label} style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              {open === 'stats' && <span style={small}>{g.label.toUpperCase()}</span>}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(96px, 1fr))', gap: '6px' }}>
                {g.stats.map((s) => {
                  const problem = statProblem(s, data?.[s.id]);
                  return (
                    <label key={s.id} style={{ border: '1px solid var(--green)', padding: '4px', display: 'flex', flexDirection: 'column', gap: '2px', alignItems: 'center', textAlign: 'center' }}>
                      <span style={small}>{s.label}</span>
                      <input type="number" aria-label={s.label} min={s.min} max={s.max} style={{ ...box, textAlign: 'center', colorScheme: 'dark' }} value={String(data?.[s.id] ?? '')}
                        onChange={(e) => onField(s.id, e.target.value === '' ? '' : Number(e.target.value))} />
                      {problem && <span style={{ ...small, color: 'var(--warning)', opacity: 1 }}>{problem}</span>}
                    </label>
                  );
                })}
              </div>
            </section>
          ))}
          {rankPicks}
        </div>
      );
    }
    if (listId) {
      return (
        <div style={page}>
          <p style={why}>{pickWords((template.choices ?? []).find((l) => l.id === listId), gm)}</p>
          <ChoicesSection lists={template.choices ?? []} data={data ?? {}} readOnly={false} only={listId} takeBack gm={gm} levelsFixed={!!template.levels} creation="going" spells={template.items?.list}
            onChoices={choose} onLevel={template.levels ? onLevel : undefined} refused={refused}
            gifts={{
              system: sheet.system,
              onRoll: (option, id) => act({ kind: 'giftRoll', option, id }),
              onClear: gm ? (option, id) => act({ kind: 'clearRoll', option, id }) : undefined,
            }} />
        </div>
      );
    }
    return null;
  };

  return (
    <WordNumbersContext.Provider value={workedOn(data).words}>
      <TerminalWindow raiseOn={raiseOn}
        title={title}
        pos={pos}
        setPos={setPos}
        onClose={onLeave}
        panelMode="controls"
        folders={folders}
        open={starting ? way : open}
        onOpen={starting ? setWay : goTo}
        actions={actions}
        label="A new character"
      >
        <div style={page}>
          <div style={head}>{starting ? 'A NEW CHARACTER. HOW DO YOU WANT TO START?' : `${flowStepName(template, open)} · STEP ${index + 1} OF ${steps.length}`}</div>
          {gm && <div style={{ ...head, color: 'var(--warning)', opacity: 1 }}>FILLING IT IN FOR THEM. EVERY LIMIT IS OFF.</div>}
          {body()}
        </div>
      </TerminalWindow>
      {isImportOpen && ReactDOM.createPortal(
        <ImportSheetDialog
          gameSystem={sheet.system}
          currentData={data}
          pos={importPos}
          setPos={setImportPos}
          onClose={() => setIsImportOpen(false)}
          onApply={(fields, opts) => onImport?.(fields, opts)}
          character={character}
        />,
        themeRoot(),
      )}
    </WordNumbersContext.Provider>
  );
}
