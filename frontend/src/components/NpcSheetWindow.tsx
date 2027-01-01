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
import { SheetExportButton } from './SheetExportButton';
import { getTemplate, getMaxPairs, hiddenTabsFor, npcTemplateOf, type CharacterSheet, type SheetTemplate } from '../sheets';
import type { SheetFieldValue } from '../sheets/types';
import { INVENTORY_FIELD } from '../sheets/inventory';
import type { GearCount } from '../sheets/gearTypes';
import { actsOn, gmActsOn, restsOn, rollsOn, type Which } from '../sheets/playSheet';
import { WhichTokens, type TokenAsked } from './WhichTokens';
import { useChoicesRefused } from '../hooks/useChoicesRefused';
import { useAttackAims } from '../hooks/useAttackAims';
import { aimOf } from '../sheets/rollChanges';
import { useRecoveryOpen } from '../hooks/useRecoveryOpen';
import { CropWindow } from './CropWindow';
import { NpcToken } from './NpcToken';
import { besidePortrait } from '../utils/portraitCrop';
import { npcInitiativePortrait, type TrackerFace } from '../modules/initiative/npcPortrait';
import { canImport, canImportNpc } from '../sheets/importable';
import { themeRoot } from '../utils/themeRoot';
import { RHOMBUS_LOOK, type TokenLook } from '../utils/tokenLook';

// Admin view/edit of an NPC or player sheet. Unlike the player window
// (socket-based, self-only), this goes through the admin REST routes:
// NPC mode:    GET/PUT /api/sheets/npcs/:id
// player mode: GET/PUT /api/sheets/user/:username (set playerUsername)

/** A title bar's button whose strip is open: read on the bar's green as on its black. */
const PRESSED: React.CSSProperties = { background: 'var(--green)', color: 'var(--black)', outline: '1px solid var(--black)', outlineOffset: '-3px' };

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
  /** How this map draws tokens, for TOKEN, and the side of the one it was opened from. */
  look?: TokenLook;
  side?: 'enemy' | 'friendly';
  /** When provided, a ROLL INIT button appears in the title bar. */
  onRollInitiative?: (face: TrackerFace) => void;
  /**
   * The NPC's token, when the sheet was opened from one: its roll buttons then roll as the NPC,
   * from its own sheet, named in the log (4b5b4). Before, the GM could not roll from an NPC sheet.
   */
  locationId?: number;
}

export function NpcSheetWindow({ token, npcId, npcLabel, playerUsername, headshots = ALL_HEADSHOTS, pos, setPos, onClose, socket, onRollInitiative, locationId, onOpenLink, look = RHOMBUS_LOOK, side }: NpcSheetWindowProps) {
  const apiPath = playerUsername
    ? `/api/sheets/user/${encodeURIComponent(playerUsername)}`
    // The token it was opened from (2026-12-22): one sheet can be on several, and its health, armor and conditions are that one's.
    : `/api/sheets/npcs/${npcId}${locationId !== undefined ? `?location_id=${locationId}` : ''}`;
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
  // A rest or recovery dice on a sheet behind several tokens: which of them (2026-12-15).
  const [which, setWhich] = useState<Which<TokenAsked> | null>(null);
  const aims = useAttackAims(socket);
  const rollsAs = !playerUsername && locationId !== undefined ? { location_id: locationId } : whose;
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
  const [tokenOpen, setTokenOpen] = useState(false);
  const [pickerIndex, setPickerIndex] = useState(0);
  const pendingSaves = useRef<Map<string, { timer: ReturnType<typeof setTimeout>; save: () => Promise<void> }>>(new Map());
  // Which character's sheet this is, sent with a change to a player's: they may be playing another by the time it lands.
  const sheetId = useRef<number | undefined>(undefined);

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
      // Another of the player's characters: what was still being typed was the last one's.
      if (sheetId.current !== fresh.id) {
        pendingSaves.current.forEach((p) => clearTimeout(p.timer));
        pendingSaves.current.clear();
        sheetId.current = fresh.id;
      }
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
  }, [npcId, playerUsername, token, socket, reloadKey, locationId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Cancel outstanding debounce timers on unmount
  useEffect(() => () => {
    pendingSaves.current.forEach((p) => clearTimeout(p.timer));
    pendingSaves.current.clear();
  }, []);

  const saveFields = useCallback(async (fields: Record<string, SheetFieldValue>, upload?: { picks?: unknown }) => {
    await fetch(apiPath, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ fields, ...(playerUsername ? { sheet: sheetId.current } : {}), ...(upload ? { upload: true, picks: upload.picks } : {}) }),
    });
  }, [apiPath, token, playerUsername]);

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
    if (existing) clearTimeout(existing.timer);
    const save = () => {
      timers.delete(fieldId);
      const fields: Record<string, SheetFieldValue> = { [fieldId]: value };
      if (clampedCur) fields[clampedCur.fieldId] = clampedCur.value;
      return saveFields(fields);
    };
    timers.set(fieldId, { timer: setTimeout(() => { void save(); }, 400), save });
  }, [saveFields, layoutFor]);

  /**
   * FIRE and RELOAD after a change to the gear still waiting to be saved (EQUIP, or − and +): that saved first, as the player's own
   * sheet does, or it would land after the shot and put the spent one back (found 2026-12-16).
   */
  const countSaved: GearCount = async (...asked) => {
    const waiting = pendingSaves.current.get(INVENTORY_FIELD);
    if (waiting) { clearTimeout(waiting.timer); await waiting.save(); }
    return socket ? actsOn(socket, whose).onGearCount(...asked) : null;
  };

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
      setSheet(prev => (prev ? { ...prev, portrait_url, portrait_crop: null } : prev));
    }
  }, [npcId, playerUsername, token]);

  const [cropping, setCropping] = useState(false);
  const handleSetStockPortrait = useCallback(async (url: string) => {
    const res = await fetch(`/api/sheets/portrait-url`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(playerUsername ? { username: playerUsername, url } : { npc_id: npcId, url }),
    });
    if (res.ok) {
      setSheet(prev => (prev ? { ...prev, portrait_url: url, portrait_crop: null } : prev));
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
          {/* The player's character saved to a file, as from their own sheet; an NPC isn't one. */}
          {playerUsername && <SheetExportButton key={playerUsername} socket={socket} system={sheet?.system} username={playerUsername} at={{ x: pos.x + 90, y: pos.y + 90 }} />}
          {onRollInitiative && !playerUsername && (
            <button
              title="Roll 1d20 and add to initiative (appended to bottom)"
              className="win95-close-btn"
              style={{ fontSize: '9px', width: 'auto', padding: '0 5px' }}
              onClick={() => onRollInitiative(npcInitiativePortrait(sheet?.portrait_url, sheet?.data?.portrait_shadow_filter as number | undefined, sheet?.portrait_crop))}
            >
              ROLL INIT
            </button>
          )}
          {!playerUsername && (
            <button
              title="Choose a stock NPC headshot"
              className="win95-close-btn"
              style={{ fontSize: '9px', width: 'auto', padding: '0 5px', ...(pickerOpen ? PRESSED : {}) }}
              onClick={() => {
                if (!pickerOpen && sheet?.portrait_url) {
                  const idx = headshots.indexOf(sheet.portrait_url);
                  if (idx !== -1) setPickerIndex(idx);
                }
                setPickerOpen(o => !o);
                setTokenOpen(false);
              }}
            >
              HEADSHOTS
            </button>
          )}
          {!playerUsername && (
            <button
              title="Its token's color and ring"
              aria-expanded={tokenOpen}
              className="win95-close-btn"
              style={{ fontSize: '9px', width: 'auto', padding: '0 5px', ...(tokenOpen ? PRESSED : {}) }}
              onClick={() => { setTokenOpen(o => !o); setPickerOpen(false); }}
            >
              TOKEN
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
      {tokenOpen && !playerUsername && sheet && (
        <NpcToken key={npcId} authToken={token} npcId={npcId} side={side} look={look} color={sheet.token_color ?? null}
          onColor={(token_color) => setSheet(prev => (prev ? { ...prev, token_color } : prev))}
          who={{ name: String(sheet.data.name || npcLabel), portrait_url: sheet.portrait_url, portrait_crop: sheet.portrait_crop, shadow: shadowFilter }} />
      )}
      {which && (
        <WhichTokens what={(which.rest ? template?.resting?.rests.find((r) => r.id === which.rest)?.name ?? 'REST' : 'RECOVERY DICE').toUpperCase()} tokens={which.tokens} several={!!which.rest}
          onPick={(ids) => { which.again(ids); setWhich(null); }} onCancel={() => setWhich(null)} />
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
          portraitUrl={sheet.portrait_url} portraitCrop={sheet.portrait_crop}
          onFieldChange={handleFieldChange}
          onOpenLink={onOpenLink}
          // GM-only in both modes: the GM sets the values a system keeps for the GM.
          gm
          npc={!playerUsername}
          // Rolls and worked-out numbers (2026-12-12, 2026-12-15): as the player named, or as the NPC, by its token or its sheet.
          {...(socket ? rollsOn(socket, rollsAs) : {})}
          {...(!playerUsername && socket && locationId !== undefined ? {
            onRollAbility: (formula: string, label: string) => socket.emit('rollAbility', { formula, label, location_id: locationId }),
          } : {})}
          onPortraitUpload={handlePortraitUpload}
          onCropPortrait={() => setCropping(true)}
          portraitShadow={shadowFilter}
          // The vitals box on a player's sheet in the GM's view (8s3d2), the GM's sign-in sent; none on an NPC's.
          vitals={playerUsername && sheet.token !== undefined
            ? { token: sheet.token, owner: playerUsername, system: sheet.system, authToken: token, socket, reload: () => setReloadKey((k) => k + 1) }
            : undefined}
          onTogglePortraitShadow={handleTogglePortraitShadow}
          conditionsOn={sheet.conditions}
          // Who this NPC's next HIT is aimed at (2026-12-29); a player's is their own to roll for.
          aimedAt={playerUsername ? null : aimOf(aims, { token: locationId, sheet: sheet.id })}
          hiddenTabs={hiddenTabsFor(sheet.system, ruleSettings)}
          // What a player's sheet and an NPC's do alike (2026-12-15, the user: an NPC's "shouldn't be much different from a player's"):
          // picks and their levels, dropped and changed, WEAR and ATTUNE with the GM's ANYWAY and own count, FIRE, RELOAD and CAST.
          {...(socket ? { ...actsOn(socket, whose, playerUsername ? undefined : locationId), onGearCount: countSaved, choicesRefused } : {})}
          // The level record, purchases and marks; rests and recovery dice, an NPC's asking which token where its sheet is on several.
          {...(socket ? { ...gmActsOn(socket, whose), recoveryOpen: playerUsername ? recoveryOpen : true,
            ...restsOn<TokenAsked>(socket, whose, playerUsername ? undefined : locationId, setWhich) } : {})}
        />
      ) : (
        <div style={{ fontSize: '0.7rem', opacity: 0.6, padding: '10px' }}>
          {error ?? 'ACCESSING RECORD...'}
        </div>
      )}
    </DraggableWindow>
    {cropping && sheet?.portrait_url && (
      <CropWindow key={sheet.portrait_url} authToken={token} name={playerUsername ?? npcLabel} at={besidePortrait(pos)} onClose={() => setCropping(false)}
        whose={playerUsername ? `?username=${encodeURIComponent(playerUsername)}` : `?npc_id=${npcId}`}
        onSaved={(portrait_crop) => setSheet((prev) => (prev ? { ...prev, portrait_crop } : prev))} />
    )}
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
        character={playerUsername ? { socket, username: playerUsername, onDone: () => setReloadKey((k) => k + 1) } : undefined}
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
