import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { themeRoot } from '../utils/themeRoot';
import { gamePages, keepPage, keptPage, type GamePage } from '../utils/gamePages';
import { cataloguesAvailable, giveAvailable, shopsAvailable } from '../data/buildingTypes';
import { asLabel, useWords } from '../sheets/words';
import { useParts } from '../sheets/parts';
import { isCustomSystem } from '../sheets/customTemplates';
import { getTemplate } from '../sheets';
import { SYSTEMS_CHANGED_EVENT } from '../sheets/systemsLibrary';
import type { GlobalSettings } from '../types';
import type { PickerSystem } from './systemPickerRules';
import { SystemPicker } from './SystemPicker';
import { GameFolder } from './GameFolder';
import { GameHouseRules } from './GameHouseRules';
import { BankSoundsPanel, BuybackPanel, CurrencyIconPanel } from './GameMoney';
import { GameRestsPanel } from './GameRestsPanel';
import { RefillLuck, RefillPools } from './RefillLuck';
import { TableConditionsPanel } from './TableConditionsPanel';
import { TokenSwitches } from './TokenSwitches';
import { CharacterSwitching } from './CharacterSwitching';
import { HelpHint } from './HelpHint';
import { xpAvailable } from './XpWindow';

/** The live connection's part the tab uses. */
interface GameSocket {
  emit: (event: string, ...args: unknown[]) => unknown;
  on: (event: string, fn: () => void) => void; off: (event: string, fn: () => void) => void;
}

/**
 * The GAME tab, the city's and a battle map's (approved mockup docs/mockups/game-tab.html, 2026-12-30): the game being run at the top, and
 * under it a page at a time. PLAY has what the GM presses during a session; RULES, MONEY and TABLE set the game up, a setting to a row. It
 * opens on the page this browser was on last.
 */
export function GameTab({ token, mainAdmin, game, globalSettings, fetchGlobalSettings, npcs, socketOf, activeUsers, onPay, onXp, onGive, onCatalogues, onOpenNpcLibrary, onOpenSystems }: {
  token: string;
  /** The main admin: changes a built-in game's own conditions (the server's route is theirs alone). */
  mainAdmin?: boolean;
  /** The running game. */
  game: string;
  globalSettings: GlobalSettings; fetchGlobalSettings: () => void;
  /** The NPC tokens on the map being viewed (restCalls.npcsOnMap). */
  npcs: { id: number; name: string }[];
  socketOf: () => GameSocket | null | undefined;
  activeUsers?: { userName: string; isAdmin?: boolean; isNPC?: boolean }[];
  /** Each opens its window. */
  onPay?: () => void; onXp?: () => void; onGive?: () => void; onCatalogues?: () => void; onOpenNpcLibrary?: () => void;
  /** Opens the system builder on MY SYSTEMS; the main admin's alone, so absent for a granted editor. */
  onOpenSystems?: () => void;
}) {
  const word = useWords(game);
  const bankOn = useParts(game)('bank');
  const shops = shopsAvailable(game), catalogues = cataloguesAvailable(game);
  const shop = asLabel(word('shop', 'singular', 'SHOP')), bank = asLabel(word('bank', 'singular', 'BANK'));
  const pages = gamePages(bankOn || shops || catalogues);
  const [kept, setKept] = useState(keptPage);
  const page = pages.includes(kept) ? kept : 'PLAY';
  const [said, say] = useSaid();
  const go = (to: GamePage) => { setKept(to); keepPage(to); say(null); };
  const custom = isCustomSystem(game);

  const { systems, system, selectSystem } = useSystems(token, game);
  const button = (name: string, onClick: (() => void) | undefined, danger = false) => (
    <button type="button" className={`utility-btn${danger ? ' danger-btn' : ''}`} onClick={onClick}>{name}</button>
  );
  /** Asks the server for something for everyone at once, and says what came of it. */
  const forEveryone = async (path: string, done: (answer: Record<string, unknown>) => string, failed: string, body?: object) => {
    try {
      const r = await fetch(path, {
        method: 'POST',
        headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), Authorization: `Bearer ${token}` },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      const answer = await r.json();
      say(typeof answer.reason === 'string' ? answer.reason : done(answer));
    } catch { say(failed); }
  };
  const sheets = (n: unknown) => `${n} SHEET${n !== 1 ? 'S' : ''}`;

  const xp = xpAvailable(game);
  const template = custom ? getTemplate(game) : null;
  const play = <>
    {(bankOn || xp || giveAvailable(game)) && <h5>HAND OUT</h5>}
    <div className="game-two">
      {bankOn && button('PAY_PLAYERS', onPay)}
      {giveAvailable(game) && onGive && button('GIVE_ITEM', onGive)}
      {/* One number for each character, where PAY_PLAYERS splits a pot. Hidden where the system has no experience at all (Cyberpunk RED spends
          Improvement Points, Shadowrun Karma), rather than a window saying no. */}
      {xp && button(template && !template.levels?.table && !template.spend ? 'LEVEL_UP_PLAYERS' : 'AWARD_EXPERIENCE', onXp)}
    </div>
    {/* A custom game's rests (4f5): in a folder, as who rests and what each gets take room. */}
    {custom && (
      <GameFolder boxed id="rests" name="RESTS">
        <GameRestsPanel token={token} system={game} npcs={npcs} socket={socketOf()} />
        <RefillLuck system={game} socketOf={socketOf} />
        <RefillPools system={game} socketOf={socketOf} />
      </GameFolder>
    )}
    {game === 'cities_without_number' && <>
      <h5>RESTS</h5>
      <div className="game-two" title="Long rest: every CWN sheet (players and NPCs) recovers 1 System Strain">
        {button('LONG_REST (STRAIN −1)', () => forEveryone('/api/sheets/cwn-rest', (d) => `LONG REST — ${sheets(d.rested)} RECOVERED 1 STRAIN`, 'REST FAILED'))}
      </div>
    </>}
    {game === 'cyberpunk_red' && <>
      <h5>LUCK</h5>
      <div className="game-two" title="Reset all player LUCK to their maximum value">
        {button('RESET_ALL_LUCK', () => forEveryone('/api/sheets/reset-luck', (d) => `LUCK RESET — ${sheets(d.reset)}`, 'RESET FAILED'))}
      </div>
    </>}
    {game === 'shadowrun_6e' && <Edge forEveryone={forEveryone} sheets={sheets}
      players={(activeUsers ?? []).filter((u) => !u.isAdmin && !u.isNPC).map((u) => u.userName)} />}
    {onOpenNpcLibrary && <><h5>CHARACTERS</h5><div className="game-two">{button('NPC_LIBRARY', onOpenNpcLibrary)}</div></>}
  </>;

  const rules = <>
    <GameHouseRules token={token} system={system} systemName={systems.find((s) => s.id === system)?.name} />
    {/* A built-in game's own conditions (4e2c2); a custom system's are edited in the builder. */}
    {mainAdmin && !isCustomSystem(system) && (
      <GameFolder boxed startShut id="conditions" name="CONDITIONS"><TableConditionsPanel token={token} system={system} /></GameFolder>
    )}
  </>;

  const money = () => <>
    {(shops || catalogues) && <h5>{asLabel(word('shop', 'plural', 'SHOPS'))}</h5>}
    {shops && <BuybackPanel token={token} globalSettings={globalSettings} fetchGlobalSettings={fetchGlobalSettings} />}
    {/* Also where GIVE ITEM's loot comes from, so a game with no shops keeps it while GIVE ITEM is on (the user's call, 2026-10-13). */}
    {catalogues && <div className="game-two">{button(`${shop}_CATALOGUES`, onCatalogues)}</div>}
    {bankOn && <>
      <h5>{bank}</h5>
      <CurrencyIconPanel token={token} globalSettings={globalSettings} fetchGlobalSettings={fetchGlobalSettings} system={game} />
      <BankSoundsPanel token={token} globalSettings={globalSettings} fetchGlobalSettings={fetchGlobalSettings} />
    </>}
  </>;

  const table = () => <>
    <h5>TOKENS</h5>
    <TokenSwitches token={token} globalSettings={globalSettings} fetchGlobalSettings={fetchGlobalSettings} />
    <h5>CHARACTERS</h5>
    <CharacterSwitching token={token} globalSettings={globalSettings} fetchGlobalSettings={fetchGlobalSettings} />
    <h5>HISTORY</h5>
    <Purges token={token} socketOf={socketOf} say={say} button={button} />
  </>;

  return (
    <div className="game-tab">
      <div className="game-running" role="group" aria-label="GAME SYSTEM">
        <SystemPicker systems={systems} current={system} onSwitch={selectSystem} />
        <HelpHint text="The game your table plays. Each system keeps its own characters, banks and token health; switching back restores them." />
      </div>
      {/* Above the pages, so it is on every one of them (the user, 2026-12-31). */}
      {onOpenSystems && <div className="game-two">{button('SYSTEM BUILDER', onOpenSystems)}</div>}
      <div className="city-tabs" role="tablist" aria-label="GAME">
        {pages.map((p) => <button key={p} type="button" role="tab" aria-selected={page === p} aria-controls="game-page" onClick={() => go(p)}>{p}</button>)}
      </div>
      <div className="game-page" id="game-page" role="tabpanel" aria-label={page}>
        {page === 'PLAY' && play}
        {/* There but hidden on the other pages, so house rules ticked and not applied yet aren't lost by a look at another page. */}
        <div hidden={page !== 'RULES'}>{rules}</div>
        {page === 'MONEY' && money()}
        {page === 'TABLE' && table()}
        {said && <p className="game-said" role="status">{said}</p>}
      </div>
    </div>
  );
}

/** A line said for three seconds, or till another page is looked at. */
function useSaid() {
  const [said, setSaid] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const say = useCallback((text: string | null) => {
    clearTimeout(timer.current);
    setSaid(text);
    timer.current = setTimeout(() => setSaid(null), 3000);
  }, []);
  return [said, say] as const;
}

/** The systems there are and the one running, asked of the server, again when the game or the list changes. */
function useSystems(token: string, game: string) {
  const [system, setSystem] = useState(game);
  const [systems, setSystems] = useState<PickerSystem[]>([]);
  useEffect(() => {
    const ask = () => {
      fetch('/api/sheets/system').then((r) => r.json()).then((d) => {
        if (d.system) setSystem(d.system);
        if (d.systems) setSystems(d.systems);
      }).catch(() => {});
    };
    ask();
    // The builder renamed, copied, installed or deleted one: the picker shows it at once.
    window.addEventListener(SYSTEMS_CHANGED_EVENT, ask);
    return () => window.removeEventListener(SYSTEMS_CHANGED_EVENT, ask);
  }, [game]);
  /** Switch the game. The picker has already asked; this says whether the server agreed. */
  const selectSystem = async (id: string): Promise<boolean> => {
    const r = await fetch('/api/sheets/system', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ system: id }),
    });
    if (r.ok) setSystem(id);
    return r.ok;
  };
  return { systems, system, selectSystem };
}

/** Shadowrun's Edge: everyone's back to their most, or one for a player. */
function Edge({ players, forEveryone, sheets }: {
  players: string[]; sheets: (n: unknown) => string;
  forEveryone: (path: string, done: (answer: Record<string, unknown>) => string, failed: string, body?: object) => Promise<void>;
}) {
  const [to, setTo] = useState('');
  return <>
    <h5>EDGE MANAGEMENT</h5>
    <div className="game-two">
      <button type="button" className="utility-btn" title="Restore all SR6 players' Edge to their Edge Max"
        onClick={() => forEveryone('/api/sheets/reset-edge', (d) => `EDGE REPLENISHED — ${sheets(d.reset)}`, 'REPLENISH FAILED')}>REPLENISH ALL EDGE</button>
    </div>
    {players.length > 0 && (
      <div className="game-two">
        <select aria-label="Player to give Edge" value={to} onChange={(e) => setTo(e.target.value)}>
          <option value="">— PLAYER —</option>
          {players.map((name) => <option key={name} value={name}>{name.toUpperCase()}</option>)}
        </select>
        <button type="button" className="utility-btn" disabled={!to} title="Give 1 Edge to the selected player (capped at their Edge Max)"
          onClick={() => forEveryone('/api/sheets/grant-edge', (d) => (d.granted ? `${to.toUpperCase()} → EDGE ${d.edge}/${d.edge_max}` : 'GRANT FAILED'), 'GRANT FAILED', { username: to })}>GIVE 1 EDGE</button>
      </div>
    )}
  </>;
}

/** Chat and dice rolls wiped for everyone, each asked first. */
function Purges({ token, socketOf, say, button }: {
  token: string; socketOf: () => GameSocket | null | undefined; say: (text: string) => void;
  button: (name: string, onClick: () => void, danger: boolean) => React.ReactNode;
}) {
  const [asking, setAsking] = useState<'chat' | 'rolls' | null>(null);
  const purge = async () => {
    setAsking(null);
    if (asking === 'rolls') {
      const socket = socketOf();
      socket?.emit('purgeDiceHistory', { token });
      say(socket ? 'DICE ROLL HISTORY CLEARED' : 'NOT CONNECTED');
      return;
    }
    const r = await fetch('/api/chat/purge', { method: 'POST', headers: { Authorization: `Bearer ${token}` } }).catch(() => null);
    say(r?.ok ? 'CHAT HISTORY CLEARED' : 'CHAT NOT CLEARED');
  };
  return <>
    <div className="game-two">
      {button('PURGE_CHAT_HISTORY', () => setAsking('chat'), true)}
    </div>
    <div className="game-two">
      {button('PURGE_ROLL_HISTORY', () => setAsking('rolls'), true)}
    </div>
    {asking && createPortal(
      <div className="modal-overlay">
        <div className="panel critical-alert">
          <h2 className="alert-text">!! CONFIRM !!</h2>
          <p>{asking === 'chat' ? 'CLEAR ALL CHAT HISTORY?' : 'CLEAR ALL DICE ROLL HISTORY?'}</p>
          <div className="button-group" style={{ marginTop: '20px' }}>
            <button type="button" className="upload-btn danger-btn" onClick={purge}>CONFIRM</button>
            <button type="button" className="upload-btn" onClick={() => setAsking(null)}>CANCEL</button>
          </div>
        </div>
      </div>, themeRoot())}
  </>;
}
