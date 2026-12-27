import React, { useCallback, useState } from 'react';
import { DraggableWindow } from './DraggableWindow';
import { SheetRenderer } from './SheetRenderer';
import { SheetImportButton } from './SheetImportButton';
import { SheetExportButton } from './SheetExportButton';
import { usePlayerSheet, uploadSheetPortrait } from '../hooks/usePlayerSheet';
import { VehicleBadgeButton } from './VehicleBadgeButton';
import type { SheetLinkSource } from '../sheets';
import { withCreationLocks } from '../sheets/newCharacterFlow';
import { CropWindow } from './CropWindow';
import { besidePortrait } from '../utils/portraitCrop';
import { SheetCreatingLine } from './SheetCreatingLine';
import { useAttackShowsActions } from '../hooks/useAttackShowsActions';

// The player's own character sheet (in-game floating window). Identity is
// the socket's registered user - the server only ever returns / edits the
// caller's own sheet. All sheet behavior lives in usePlayerSheet, shared
// with the standalone tab (SheetPage).

interface CharacterSheetWindowProps {
  pos: { x: number; y: number };
  setPos: (pos: { x: number; y: number }) => void;
  onClose: () => void;
  socket: any;
  userName: string;
  playerToken?: string | null;
  adminToken?: string;
  /** Open the window that owns a linked field (HEALTH / BANK). */
  onOpenLink?: (source: SheetLinkSource) => void;
  /** Called when the player rolls from the sheet - App opens the dice tray
   *  so the result is visible. */
  onRolled?: () => void;
  /** Open the shared seating window from the VEHICLES section header. */
  onOpenVehicles?: () => void;
  /** Active theme name - handed to the standalone tab so it matches. */
  currentTheme?: string;
  /** Opens NEW_CHARACTER.EXE where they left it (7c2), from the line a sheet being made shows. */
  onContinueCreating?: () => void;
  /** Opens LEVEL_UP.EXE (7d3a), from LEVEL UP READY. */
  onOpenLevelUp?: () => void;
  /** The tab it opens on (2026-12-18): ACTIONS when an attack opened it. */
  opensOn?: string;
  /** LEVEL UP READY: its title blinks while it is minimized. */
  news?: boolean;
}

export function CharacterSheetWindow({ opensOn, news, pos, setPos, onClose, socket, userName, playerToken, adminToken, onOpenLink, onRolled, onOpenVehicles, currentTheme, onContinueCreating, onOpenLevelUp }: CharacterSheetWindowProps) {
  // Every play prop comes from the shared hook, as the standalone tab's do (8s1a): spread whole, never picked.
  const { sheet, template, handleFieldChange, handleFieldsChange, sheetProps } = usePlayerSheet(socket, userName, { onRolled, authToken: adminToken || playerToken });
  // An attack they start turns this to ACTIONS (2026-12-17).
  const showTab = useAttackShowsActions(socket);

  const handlePortraitUpload = useCallback(
    (file: File) => uploadSheetPortrait(adminToken || playerToken, file),
    [adminToken, playerToken],
  );

  const [cropping, setCropping] = useState(false);
  const signedIn = adminToken || playerToken;

  return (
    <>
    <DraggableWindow
      title={`SHEET.EXE · ${userName.toUpperCase()}`}
      pos={pos}
      setPos={setPos}
      onClose={onClose}
      // In front on each attack (2026-12-18): over DICE_TRAY.EXE opening with it, as its HIT is what answers it.
      raiseOn={showTab?.at}
      news={news}
      titleControls={
        <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          {/* Where you are, not what you own — the seating window is the shared record,
              and this is the same fact on your own sheet, with the way out. */}
          <VehicleBadgeButton
            vehicle={sheet?.inVehicle}
            occupant={userName}
            userName={userName}
            onDisembark={(occupant) => socket?.emit('seatOut', { occupant })}
            compact
          />
          {/* A built-in game with an importer, or a custom system with SHEET IMPORT on (4h2c); the tab's too (8s1b). */}
          <SheetImportButton socket={socket} system={sheet?.system} data={sheet?.data} at={{ x: pos.x + 60, y: pos.y + 60 }} />
          <SheetExportButton socket={socket} system={sheet?.system} at={{ x: pos.x + 90, y: pos.y + 90 }} />
          {template && (
            <span style={{ border: '1px solid currentColor', padding: '0 6px', fontSize: '0.6rem', letterSpacing: '1px' }}>
              {template.name.toUpperCase()}
            </span>
          )}
          <button
            title="Open in new tab"
            aria-label="Open in new tab"
            className="win95-close-btn"
            style={{ fontSize: '11px' }}
            onClick={() => {
              // Handshake for the standalone tab: it reads and deletes this key
              try {
                localStorage.setItem('sheet_tab_auth', JSON.stringify({
                  userName,
                  playerToken: playerToken ?? null,
                  adminToken: adminToken || null,
                  theme: currentTheme ?? null,
                }));
              } catch { /* ignore */ }
              window.open('/?sheet=true', '_blank');
            }}
          >
            ⧉
          </button>
        </span>
      }
      windowStyle={{
        width: '520px', height: '74vh',
        minWidth: '360px', maxWidth: '520px', minHeight: '320px', maxHeight: '92vh',
        resize: 'both', overflow: 'hidden', display: 'flex', flexDirection: 'column',
      }}
      contentStyle={{ flex: 1, minHeight: 0, maxHeight: 'none', display: 'flex', flexDirection: 'column', padding: '4px 10px 0' }}
    >
      <SheetCreatingLine template={template} data={sheet?.data} onContinue={onContinueCreating} />
      {sheet && template ? (
        <SheetRenderer
          showTab={showTab}
          opensOn={opensOn}
          template={withCreationLocks(template, sheet.data)}
          data={sheet.data}
          portraitUrl={sheet.portrait_url} portraitCrop={sheet.portrait_crop}
          onFieldChange={handleFieldChange}
          onFieldsChange={handleFieldsChange}
          gm={!!adminToken}
          onSectionAction={(id) => { if (id === 'vehicles') onOpenVehicles?.(); }}
          onPortraitUpload={(adminToken || playerToken) ? handlePortraitUpload : undefined}
          onCropPortrait={signedIn ? () => setCropping(true) : undefined}
          onOpenLink={onOpenLink}
          onLevelUp={onOpenLevelUp}
          {...sheetProps}
        />
      ) : (
        <div style={{ fontSize: '0.7rem', opacity: 0.6, padding: '10px' }}>ACCESSING RECORD...</div>
      )}
    </DraggableWindow>
    {cropping && signedIn && sheet?.portrait_url && (
      <CropWindow key={sheet.portrait_url} authToken={signedIn} name={userName} at={besidePortrait(pos)} onClose={() => setCropping(false)} />
    )}
    </>
  );
}
