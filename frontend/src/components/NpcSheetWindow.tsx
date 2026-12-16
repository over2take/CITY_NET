import React, { useState, useEffect, useRef, useCallback } from 'react';
import { ALL_HEADSHOTS } from '../headshots';
import ReactDOM from 'react-dom';
import { DraggableWindow } from './DraggableWindow';
import { SheetRenderer } from './SheetRenderer';
import { GmCreatingLine } from './GmCreatingLine';
import { GmLevelingLine } from './GmLevelingLine';
import { FillInForThemWindow } from './FillInForThemWindow';
import { FillLevelUpWindow } from './FillLevelUpWindow';
import { ImportSheetDialog } from './ImportSheetDialog';
import { getTemplate, getMaxPairs, hiddenTabsFor, npcTemplateOf, type CharacterSheet, type SheetTemplate } from '../sheets';
import type { SheetFieldValue, RollPick } from '../sheets/types';
import type { ChoicesAction } from '../sheets/choicesShown';
import type { ItemAction } from '../sheets/gearItems';
import type { CastAction, CastAnswer, GearRollAnswer } from '../sheets/casting';
import type { SpendAction } from '../sheets/spendShown';
import type { ImproveAction } from '../sheets/improveShown';
import { useChoicesRefused } from '../hooks/useChoicesRefused';
import { useRecoveryOpen } from '../hooks/useRecoveryOpen';
import { npcInitiativePortrait } from '../modules/initiative/npcPortrait';
import { canImport, canImportNpc } from '../sheets/importable';
import { themeRoot } from '../utils/themeRoot';
import type { CountAnswer, CountKind } from '../sheets/gearTypes';

// Admin view/edit of an NPC or player sheet. Unlike the player window
// (socket-based, self-only), this goes through the admin REST routes:
// NPC mode:    GET/PUT /api/sheets/npcs/:id
// player mode: GET/PUT /api/sheets/user/:username (set playerUsername)

interface NpcSheetWindowProps {
  /** A linked field (HP, cash) opens the window that owns it: the character's health, a player's bank. */
  onOpenLink?: (source: import('../sheets/types').SheetLinkSource) => void;
  token: string;
  /** NPC mode: sheet id in the NPC library. Ignored when playerUsername is set. */
  npcId: number;
  npcLabel: string;
  /** Player mode: view/edit this player's active-system sheet instead. */
  playerUsername?: string;
  /** Stock headshot pool for the HEADSHOTS picker (defaults to all pools). */
  headshots?: string[];
  pos: { x: number; y: number };
  setPos: (pos: { x: number; y: number }) => void;
  onClose: () => void;
  /** When provided, the window re-fetches on dataUpdated so linked token HP
   *  stays live (attacks, HIT_POINTS edits). */
  socket?: any;
  /** When provided, a ROLL INIT button appears in the title bar. */
  onRollInitiative?: (portraitUrl: string | undefined) => void;
  /**
   * The NPC's token, when the sheet was opened from one: its roll buttons then roll as the NPC,
   * from its own sheet, named in the log (4b5b4). Before, the GM could not roll from an NPC sheet.
   */
  locationId?: number;
}

export function NpcSheetWindow({ token, npcId, npcLabel, playerUsername, headshots = ALL_HEADSHOTS, pos, setPos, onClose, socket, onRollInitiative, locationId, onOpenLink }: NpcSheetWindowProps) {
  const apiPath = playerUsername
    ? `/api/sheets/user/${encodeURIComponent(playerUsername)}`
    : `/api/sheets/npcs/${npcId}`;
  // A player's sheet in their system's character layout; an NPC in the system's NPC layout,
  // when it has one of its own (a custom system's stat block).
  const layoutFor = useCallback((system: string): SheetTemplate => {
    const template = getTemplate(system);
    return playerUsername ? template : npcTemplateOf(template);
  }, [playerUsername]);
  const [sheet, setSheet] = useState<CharacterSheet | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Why the server said no to a pick the GM asked for on a player's sheet (7a3b2), or an NPC's (2026-12-15).
  const choicesRefused = useChoicesRefused(socket);
  // Whose sheet the GM's actions are on: the player named, or the NPC by its sheet, on the map or only in the library.
  const whose = playerUsername ? { username: playerUsername } : { npc_id: npcId };
  const recoveryOpen = useRecoveryOpen(playerUsername ? socket : null);
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [fillingIn, setFillingIn] = useState(false);
  const [fillInPos, setFillInPos] = useState({ x: pos.x + 40, y: pos.y + 40 });
  // FILL IT IN FOR THEM for a level up (7d7a).
  const [levelingIn, setLevelingIn] = useState(false);
  const [levelInPos, setLevelInPos] = useState({ x: pos.x + 40, y: pos.y + 40 });
  const [importPos, setImportPos] = useState({ x: pos.x + 60, y: pos.y + 60 });
  const [reloadKey, setReloadKey] = useState(0);
  const [ruleSettings, setRuleSettings] = useState<{ key: string; value: string }[]>([]);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerIndex, setPickerIndex] = useState(0);
  const pendingSaves = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  // House rules gate sheet tabs (CWN DELUXE); refresh when the admin applies
  useEffect(() => {
    const fetchRules = () => {
      fetch('/api/settings').then(r => r.json()).then((rows) => {
        if (Array.isArray(rows)) setRuleSettings(rows);
      }).catch(() => {});
    };
    fetchRules();
    if (socket) {
      socket.on('settingsUpdated', fetchRules);
      return () => socket.off('settingsUpdated', fetchRules);
    }
  }, [socket]);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      const res = await fetch(apiPath, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (cancelled) return;
      if (!res.ok) return setError(playerUsername ? 'NO_SHEET_FOR_THIS_PLAYER_ON_THE_ACTIVE_SYSTEM' : 'NPC_RECORD_NOT_FOUND');
      const fresh: CharacterSheet = await res.json();
      // Don't stomp fields with a pending debounced edit
      setSheet(prev => {
        if (!prev || pendingSaves.current.size === 0) return fresh;
        const merged = { ...fresh.data };
        pendingSaves.current.forEach((_t, fieldId) => {
          if (prev.data[fieldId] !== undefined) merged[fieldId] = prev.data[fieldId];
        });
        return { ...fresh, data: merged };
      });
    };
    load();
    if (socket) {
      // Token HP is linked - re-fetch when locations change (attacks, HIT_POINTS)
      socket.on('dataUpdated', load);
      // Player sheets also change through the player's own socket edits
      const onSheetUpdated = (info: { username?: string; npc_id?: number }) => {
        if (playerUsername ? info.username === playerUsername : info.npc_id !== undefined && info.npc_id === npcId) load();
      };
      socket.on('sheetUpdated', onSheetUpdated);
      return () => {
        cancelled = true;
        socket.off('dataUpdated', load);
        socket.off('sheetUpdated', onSheetUpdated);
      };
    }
    return () => { cancelled = true; };
  }, [npcId, playerUsername, token, socket, reloadKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // Cancel outstanding debounce timers on unmount
  useEffect(() => () => {
    pendingSaves.current.forEach(t => clearTimeout(t));
    pendingSaves.current.clear();
  }, []);

  const saveFields = useCallback(async (fields: Record<string, SheetFieldValue>, upload?: { picks?: unknown }) => {
    await fetch(apiPath, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ fields, ...(upload ? { upload: true, picks: upload.picks } : {}) }),
    });
  }, [apiPath, token]);

  const handleFieldChange = useCallback((fieldId: string, value: SheetFieldValue) => {
    let clampedCur: { fieldId: string; value: number } | null = null;
    setSheet(prev => {
      if (!prev) return prev;
      const template = layoutFor(prev.system);
      const pairs = getMaxPairs(template);
      const curField = pairs[fieldId]; // non-null when fieldId is a max field
      const data = { ...prev.data, [fieldId]: value };
      if (curField !== undefined && data[curField] !== undefined) {
        const newMax = Number(value);
        if (Number(data[curField]) > newMax) {
          data[curField] = newMax;
          clampedCur = { fieldId: curField, value: newMax };
        }
      }
      return { ...prev, data };
    });
    const timers = pendingSaves.current;
    const existing = timers.get(fieldId);
    if (existing) clearTimeout(existing);
    timers.set(fieldId, setTimeout(() => {
      timers.delete(fieldId);
      const fields: Record<string, SheetFieldValue> = { [fieldId]: value };
      if (clampedCur) fields[clampedCur.fieldId] = clampedCur.value;
      saveFields(fields);
    }, 400));
  }, [saveFields, layoutFor]);

  const handlePortraitUpload = useCallback(async (file: File) => {
    const form = new FormData();
    form.append('portrait', file);
    const res = await fetch(playerUsername ? `/api/sheets/portrait?username=${encodeURIComponent(playerUsername)}` : `/api/sheets/portrait?npc_id=${npcId}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: form,
    });
    if (res.ok) {
      const { portrait_url } = await res.json();
      setSheet(prev => (prev ? { ...prev, portrait_url } : prev));
    }
  }, [npcId, playerUsername, token]);

  const handleSetStockPortrait = useCallback(async (url: string) => {
    const res = await fetch(`/api/sheets/portrait-url`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(playerUsername ? { username: playerUsername, url } : { npc_id: npcId, url }),
    });
    if (res.ok) {
      setSheet(prev => (prev ? { ...prev, portrait_url: url } : prev));
    }
  }, [npcId, playerUsername, token]);

  // portrait_shadow_filter: 1 = shadow-silhouette the portrait (hides reused
  // stock art); the TV effect itself is always on. Default off.
  const shadowFilter = Number(sheet?.data?.portrait_shadow_filter ?? 0) !== 0;
  const handleTogglePortraitShadow = useCallback(() => {
    handleFieldChange('portrait_shadow_filter', shadowFilter ? 0 : 1);
  }, [handleFieldChange, shadowFilter]);

  const template = sheet ? layoutFor(sheet.system) : null;

  return (
    <>
    <DraggableWindow
      title={playerUsername ? `SHEET.EXE · ${playerUsername.toUpperCase()} [ADMIN]` : `NPC_SHEET.EXE · ${npcLabel.toUpperCase()}`}
      pos={pos}
      setPos={setPos}
      onClose={onClose}
      titleControls={
        <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          {/* A player's sheet: as their own window offers it (custom systems too, 4h2c). An NPC's:
              the built-in games only, a custom system's importer reading its characters' sheet. */}
          {(playerUsername ? canImport(sheet?.system) : canImportNpc(sheet?.system)) && <button
            title="Import from PDF / JSON / text"
            className="win95-close-btn"
            style={{ fontSize: '9px', width: 'auto', padding: '0 5px' }}
            onClick={() => setIsImportOpen(true)}
          >
            IMPORT
          </button>}
          {onRollInitiative && !playerUsername && (
            <button
              title="Roll 1d20 and add to initiative (appended to bottom)"
              className="win95-close-btn"
              style={{ fontSize: '9px', width: 'auto', padding: '0 5px' }}
              onClick={() => onRollInitiative(npcInitiativePortrait(sheet?.portrait_url, sheet?.data?.portrait_shadow_filter as number | undefined))}
            >
              ROLL INIT
            </button>
          )}
          {!playerUsername && (
            <button
              title="Choose a stock NPC headshot"
              className="win95-close-btn"
              style={{ fontSize: '9px', width: 'auto', padding: '0 5px', background: pickerOpen ? 'color-mix(in srgb, var(--green) 12%, transparent)' : undefined }}
              onClick={() => {
                if (!pickerOpen && sheet?.portrait_url) {
                  const idx = headshots.indexOf(sheet.portrait_url);
                  if (idx !== -1) setPickerIndex(idx);
                }
                setPickerOpen(o => !o);
              }}
            >
              HEADSHOTS
            </button>
          )}
          {template && (
            <span style={{ border: '1px solid var(--green)', padding: '0 6px', fontSize: '0.6rem', letterSpacing: '1px' }}>
              {template.name.toUpperCase()}
            </span>
          )}
        </span>
      }
      windowStyle={{
        width: '520px', height: '74vh',
        minWidth: '360px', maxWidth: '520px', minHeight: '320px', maxHeight: '92vh',
        resize: 'both', overflow: 'hidden', display: 'flex', flexDirection: 'column',
      }}
      contentStyle={{ flex: 1, minHeight: 0, maxHeight: 'none', display: 'flex', flexDirection: 'column', padding: '4px 10px 0' }}
    >
      {pickerOpen && !playerUsername && (
        <div style={{
          borderBottom: '1px solid var(--green)', marginBottom: '6px', paddingBottom: '8px',
          display: 'flex', alignItems: 'center', gap: '8px',
        }}>
          <button
            onClick={() => setPickerIndex(i => (i - 1 + headshots.length) % headshots.length)}
            style={{ background: 'none', border: '1px solid var(--green)', color: 'var(--green)', cursor: 'pointer', padding: '2px 8px', fontSize: '1rem', lineHeight: 1 }}
          >{'<'}</button>
          <img
            src={headshots[pickerIndex]}
            alt=""
            style={{ width: 72, height: 72, objectFit: 'cover', border: '1px solid var(--green)', display: 'block' }}
          />
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <span style={{ fontSize: '0.6rem', color: 'var(--green)', letterSpacing: '1px', opacity: 0.7 }}>
              {pickerIndex + 1} / {headshots.length}
            </span>
            <button
              onClick={() => { handleSetStockPortrait(headshots[pickerIndex]); setPickerOpen(false); }}
              style={{ background: 'color-mix(in srgb, var(--green) 8%, transparent)', border: '1px solid var(--green)', color: 'var(--green)', cursor: 'pointer', padding: '4px 10px', fontSize: '0.65rem', letterSpacing: '1px', fontWeight: 600 }}
            >
              USE THIS
            </button>
          </div>
          <button
            onClick={() => setPickerIndex(i => (i + 1) % headshots.length)}
            style={{ background: 'none', border: '1px solid var(--green)', color: 'var(--green)', cursor: 'pointer', padding: '2px 8px', fontSize: '1rem', lineHeight: 1 }}
          >{'>'}</button>
        </div>
      )}
      {playerUsername && socket && sheet && (
        <GmCreatingLine template={template} data={sheet.data} system={sheet.system} refused={choicesRefused}
          onAct={(kind) => socket.emit('creationAction', { kind, username: playerUsername })}
          onFillIn={() => { socket.emit('creationAction', { kind: 'open', username: playerUsername }); setFillingIn(true); }} />
      )}
      {playerUsername && socket && sheet && (
        <GmLevelingLine template={template} data={sheet.data} onClear={() => socket.emit('levelAction', { kind: 'clearHealth', username: playerUsername })}
          onFillIn={() => setLevelingIn(true)} />
      )}
      {sheet && template ? (
        <SheetRenderer
          template={template}
          data={sheet.data}
          portraitUrl={sheet.portrait_url}
          onFieldChange={handleFieldChange}
          onOpenLink={onOpenLink}
          // GM-only in both modes: the GM sets the values a system keeps for the GM.
          gm
          {...(!playerUsername && socket && locationId !== undefined ? {
            onRoll: (fieldId: string, luck?: number, luckNegate?: boolean, pick?: RollPick) => socket.emit('requestSheetRoll', { fieldId, location_id: locationId, ...(luck ? { luck } : {}), ...(luckNegate ? { luckNegate } : {}), ...(pick ? { rollId: pick.rollId, changes: pick.changes } : {}) }),
            onRollAbility: (formula: string, label: string) => socket.emit('rollAbility', { formula, label, location_id: locationId }),
            onGearRoll: (line: number, column: string, above?: number, aim?: boolean) => new Promise<GearRollAnswer | null>((resolve) => {
              const timer = setTimeout(() => resolve(null), 5000);
              socket.emit('requestSheetRoll', { gear: { line, column, ...(above ? { above } : {}), ...(aim ? { aim } : {}) }, location_id: locationId }, (answer: GearRollAnswer) => { clearTimeout(timer); resolve(answer ?? null); });
            }),
            // Read on the NPC's own sheet, by its token (8e1): a line's box under ✎, and every line's worked-out numbers.
            onReadGearDice: (text: string) => new Promise<import('../sheets/gearDice').GearDiceRead | null>((resolve) => {
              const timer = setTimeout(() => resolve(null), 5000);
              socket.emit('readGearDice', { text, location_id: locationId }, (answer: import('../sheets/gearDice').GearDiceRead) => { clearTimeout(timer); resolve(answer ?? null); });
            }),
            onReadGearLines: (texts: string[]) => new Promise<import('../sheets/gearDice').GearDiceRead[] | null>((resolve) => {
              const timer = setTimeout(() => resolve(null), 5000);
              socket.emit('readGearLines', { texts, location_id: locationId }, (answer: { ok: boolean; reads?: import('../sheets/gearDice').GearDiceRead[] }) => { clearTimeout(timer); resolve(answer && answer.ok && answer.reads ? answer.reads : null); });
            }),
          } : {})}
          onPortraitUpload={handlePortraitUpload}
          portraitShadow={shadowFilter}
          // The vitals box on a player's sheet in the GM's view (8s3d2), the GM's sign-in sent; none on an NPC's.
          vitals={playerUsername && sheet.token !== undefined
            ? { token: sheet.token, owner: playerUsername, system: sheet.system, authToken: token, socket, reload: () => setReloadKey((k) => k + 1) }
            : undefined}
          onTogglePortraitShadow={handleTogglePortraitShadow}
          hiddenTabs={hiddenTabsFor(sheet.system, ruleSettings)}
          // What a player's sheet and an NPC's do alike (2026-12-15, the user: an NPC's "shouldn't be much different from a player's"):
          // picks and their levels, dropped and changed, WEAR and ATTUNE with the GM's ANYWAY and own count, FIRE and RELOAD.
          {...(socket ? {
            onChoices: (action: ChoicesAction) => socket.emit('choicesAction', { ...action, ...whose }), choicesRefused,
            onItem: (action: ItemAction) => socket.emit('itemAction', { ...action, ...whose }),
            // FIRE and RELOAD (8a4b) on a line of theirs; no answer in 5 s is none.
            onGearCount: (line: number, column: string, kind: CountKind, from?: number) => new Promise<CountAnswer | null>((resolve) => {
              const timer = setTimeout(() => resolve(null), 5000);
              socket.emit('countAction', { kind, line, column, ...whose, ...(from !== undefined ? { from } : {}) }, (answer: CountAnswer) => { clearTimeout(timer); resolve(answer ?? null); });
            }),
          } : {})}
          // A player's alone, so far: rolls by name, the level record, CAST, SPEND XP, marks, recovery dice and rests.
          {...(playerUsername && socket ? {
            // Rolled as the player (2026-12-12, the user: "the same as the user view in case the GM needs to play as them"): a
            // stat's roll, a line's DAMAGE or HIT (and CAST's after it), and the worked-out numbers, all on the player named.
            onRoll: (fieldId: string, luck?: number, luckNegate?: boolean, pick?: RollPick) => socket.emit('requestSheetRoll', { fieldId, username: playerUsername, ...(luck ? { luck } : {}), ...(luckNegate ? { luckNegate } : {}), ...(pick ? { rollId: pick.rollId, changes: pick.changes } : {}) }),
            onGearRoll: (line: number, column: string, above?: number, aim?: boolean) => new Promise<GearRollAnswer | null>((resolve) => {
              const timer = setTimeout(() => resolve(null), 5000);
              socket.emit('requestSheetRoll', { gear: { line, column, ...(above ? { above } : {}), ...(aim ? { aim } : {}) }, username: playerUsername }, (answer: GearRollAnswer) => { clearTimeout(timer); resolve(answer ?? null); });
            }),
            onReadGearDice: (text: string) => new Promise<import('../sheets/gearDice').GearDiceRead | null>((resolve) => {
              const timer = setTimeout(() => resolve(null), 5000);
              socket.emit('readGearDice', { text, username: playerUsername }, (answer: import('../sheets/gearDice').GearDiceRead) => { clearTimeout(timer); resolve(answer ?? null); });
            }),
            onReadGearLines: (texts: string[]) => new Promise<import('../sheets/gearDice').GearDiceRead[] | null>((resolve) => {
              const timer = setTimeout(() => resolve(null), 5000);
              socket.emit('readGearLines', { texts, username: playerUsername }, (answer: { ok: boolean; reads?: import('../sheets/gearDice').GearDiceRead[] }) => { clearTimeout(timer); resolve(answer && answer.ok && answer.reads ? answer.reads : null); });
            }),
            // What each level gained (7d7b2), put right for the player named.
            onLevel: (action: Record<string, unknown>) => socket.emit('levelAction', { ...action, username: playerUsername }),
            // CAST (9d3c) for the player named: any spell of their book, as the server lets the GM.
            onCast: (action: CastAction) => new Promise<CastAnswer | null>((resolve) => {
              const timer = setTimeout(() => resolve(null), 5000);
              socket.emit('castFromPool', { ...action, username: playerUsername }, (answer: CastAnswer) => { clearTimeout(timer); resolve(answer ?? null); });
            }),
            // SPEND XP (7f2c1): a purchase made, approved, declined or undone, for the player named.
            onSpend: (action: SpendAction) => socket.emit('spendAction', { ...action, username: playerUsername }),
            // IMPROVE BY USE (7f3b): a mark ticked or cleared for the player named.
            onImprove: (action: ImproveAction) => socket.emit('improveAction', { ...action, username: playerUsername }),
            onRecoverySpend: (pool: string, count: number) => socket.emit('recoverySpend', { pool, count, username: playerUsername }), recoveryOpen,
            onRestTake: (rest: string) => socket.emit('restTake', { rest, username: playerUsername }),
          } : {})}
        />
      ) : (
        <div style={{ fontSize: '0.7rem', opacity: 0.6, padding: '10px' }}>
          {error ?? 'ACCESSING RECORD...'}
        </div>
      )}
    </DraggableWindow>
    {fillingIn && playerUsername && socket && (
      <FillInForThemWindow key={playerUsername} token={token} socket={socket} username={playerUsername} pos={fillInPos} setPos={setFillInPos} onClose={() => setFillingIn(false)} />
    )}
    {levelingIn && playerUsername && socket && (
      <FillLevelUpWindow key={playerUsername} token={token} socket={socket} username={playerUsername} pos={levelInPos} setPos={setLevelInPos} onClose={() => setLevelingIn(false)} />
    )}
    {isImportOpen && ReactDOM.createPortal(
      <ImportSheetDialog
        gameSystem={sheet?.system}
        currentData={sheet?.data}
        pos={importPos}
        setPos={setImportPos}
        onClose={() => setIsImportOpen(false)}
        onApply={async (fields, opts) => {
          await saveFields(fields, playerUsername ? { picks: opts?.picks } : undefined);
          setReloadKey(k => k + 1);
        }}
      />,
      // Inside the theme, so IMPORT.EXE takes the theme's colors rather than Classic's.
      themeRoot(),
    )}
    </>
  );
}
