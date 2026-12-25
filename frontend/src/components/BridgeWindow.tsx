import { useMemo } from 'react';
import { TerminalWindow, TERMINAL_PREVIEW, useFolder, type TerminalAction, type TerminalFolder } from './TerminalWindow';
import { PlacePreview, Turning } from './BuildingPreview';
import { GmNotes } from './GmNotes';
import { Overpasses } from './Overpasses';
import { useCustomTemplate } from '../sheets/customTemplates';
import { distanceUnitFor, rulerReading } from '../sheets/distance';
import { useWords } from '../sheets/words';
import { bridgeKind, type Bridge } from '../utils/bridges';

// A bridge's info window: a building's (BuildingWindow), with what a bridge has. Its own words, who is
// there, its photo or the bridge itself turning, and the GM's notes.

type BridgeTab = 'info' | 'people' | 'gm';

const NO_ROADS: never[] = [];

function Picture({ bridge }: { bridge: Bridge }) {
  const [rows, known] = useMemo(() => [[bridge.row], [bridge]], [bridge]);
  const { x, z, height } = bridge.box;
  return (
    <PlacePreview noun="Bridge" name={bridge.label} photoUrl={bridge.row.photo_url} width={TERMINAL_PREVIEW.width} height={TERMINAL_PREVIEW.height}>
      {() => (
        <Turning fit={3.2 / Math.max(bridge.length, height)} center={[x, height / 2, z]}>
          <Overpasses overpasses={rows} roads={NO_ROADS} bridges={known} />
        </Turning>
      )}
    </PlacePreview>
  );
}

export function BridgeWindow({ bridge, feetPerSquare, gameSystem, pos, setPos, onClose, onEnterBattleMap, onPing, onBroadcast, onRequestEdit, isPrimaryAdmin, token }: {
  bridge: Bridge;
  /** The map's scale, to say how long the bridge is as the ruler would. */
  feetPerSquare: number;
  gameSystem: string;
  pos: { x: number; y: number };
  setPos: (p: { x: number; y: number }) => void;
  onClose: () => void;
  /** Onto its battle maps, when it has any. */
  onEnterBattleMap?: () => void;
  onPing: () => void;
  /** Points the stream camera at it. The GM's alone. */
  onBroadcast?: () => void;
  /** Asks the GM to let this player write about it. The GM already can, in the admin panel. */
  onRequestEdit?: () => void;
  /** The main admin, who alone may read the GM's notes (BuildingWindow). */
  isPrimaryAdmin: boolean;
  token: string;
}) {
  const gm = useWords(gameSystem)('gm', 'short', 'GM');
  const folders: TerminalFolder<BridgeTab>[] = [
    { id: 'info', label: 'INFO' },
    { id: 'people', label: "WHO'S HERE" },
    ...(isPrimaryAdmin ? [{ id: 'gm' as const, label: `${gm.toUpperCase()} NOTES` }] : []),
  ];
  // Opening another bridge starts at its INFO, not wherever the last one was left.
  const [open, setOpen] = useFolder(folders, bridge.id);

  useCustomTemplate(gameSystem);
  const reading = (squares: number) => rulerReading(distanceUnitFor(gameSystem), squares, feetPerSquare)?.toUpperCase();
  const size = [[bridge.length, 'LONG'], [bridge.tall, 'HIGH']] as const;
  const facts = [bridgeKind(bridge.row), ...size.flatMap(([squares, way]) => (squares && reading(squares) ? [`${reading(squares)} ${way}`] : []))];

  const actions: TerminalAction[] = [
    ...(onEnterBattleMap ? [{ key: 'battle', label: 'ENTER BATTLE MAP', tone: 'accent' as const, onClick: onEnterBattleMap }] : []),
    { key: 'ping', label: 'BROADCAST PING', title: 'Show everyone where this is', onClick: onPing },
    ...(onBroadcast ? [{ key: 'broadcast', label: 'BROADCAST_THIS', title: 'Point the stream camera at this bridge', onClick: onBroadcast }] : []),
    ...(onRequestEdit ? [{ key: 'request-edit', label: 'REQUEST_EDITING_RIGHTS', onClick: onRequestEdit }] : []),
  ];

  return (
    <TerminalWindow
      title={`BRIDGE.EXE · ${bridge.label}`}
      pos={pos}
      setPos={setPos}
      onClose={onClose}
      preview={<Picture bridge={bridge} />}
      folders={folders}
      open={open}
      onOpen={setOpen}
      actions={actions}
      header={open === 'info' ? facts.join(' · ') : open === 'people' ? 'WHO IS HERE' : `${gm.toUpperCase()} ONLY · PLAYERS NEVER SEE THIS`}
    >
      {open === 'info' && (bridge.row.description || 'NO_DATA')}
      {open === 'people' && (bridge.row.npcs || 'UNKNOWN')}
      {open === 'gm' && <GmNotes kind="overpasses" locationId={bridge.id} token={token} gm={gm} />}
    </TerminalWindow>
  );
}
