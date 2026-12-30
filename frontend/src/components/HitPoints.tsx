import React, { useState, useEffect } from 'react';
import type { Location } from '../types';
import { bandOf, BAND_COLOR, BAND_WORDS, RHYTHM, beatPoints, type HealthBand } from './healthBands';
import { useHealthView } from '../hooks/useHealthView';
import { isCustomSystem } from '../sheets';
import { useWords, asLabel } from '../sheets/words';
import { ModelHealthEditor, ModelHealthDescription, NoHealthNotice, type SendHealth } from './HealthModelPanels';
import { monitorBandFor } from './healthBands';
import { INJURY_ZONES } from './injuryZones';
import { amountOf } from '../sheets/vitals';

/** The game's connection, as the HEALTH window's parts hear it; methods, so socket.io's own fits. */
type PanelSocket = { emit(event: string, ...args: unknown[]): unknown; on(event: string, fn: (...args: unknown[]) => void): unknown; off(event: string, fn: (...args: unknown[]) => void): unknown } | null;
import { TokenResistances } from './TokenResistances';
import { TokenArmor } from './TokenArmor';
import { TokenConditions } from './TokenConditions';
import { DyingBox, DownWord, StabilizeOffer } from './DyingBox';
import { customTemplate, useCustomTemplate } from '../sheets/customTemplates';
import { WaitingHits } from './WaitingHits';
import { useWaitingHits } from '../hooks/useWaitingHits';
// Inline SVGs so we can tint them with CSS `color` (currentColor)
export const PersonSVG = ({ color = 'currentColor', style }: { color?: string; style?: React.CSSProperties }) => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" fill={color} style={style}>
    <path d="M128 68a28 28 0 1 0-28-28a28 28 0 0 0 28 28m0-48a20 20 0 1 1-20 20a20 20 0 0 1 20-20m87.42 116.78l-45.25-51.3a28 28 0 0 0-21-9.48h-42.34a28 28 0 0 0-21 9.48l-45.25 51.3a16 16 0 0 0 22.56 22.69L89 138.7l-19.7 74.88a16 16 0 0 0 29.08 13.35L128 176l29.58 51a16 16 0 0 0 29.08-13.35L167 138.7l25.9 20.77a16 16 0 0 0 22.56-22.69Zm-5.76 16.87a8 8 0 0 1-11.31 0a3 3 0 0 0-.33-.29l-35.51-28.48a4 4 0 0 0-6.38 4.13L179 215.94a4 4 0 0 0 .24.67a8 8 0 1 1-14.5 6.76c-.05-.11-.11-.21-.17-.32L131.46 166a4 4 0 0 0-6.92 0l-33.12 57.05c-.06.11-.12.21-.17.32a8 8 0 1 1-14.5-6.76a4 4 0 0 0 .24-.67L99.87 129a4 4 0 0 0-6.38-4.13L58 153.36a3 3 0 0 0-.33.29a8 8 0 0 1-11.31-11.31l.17-.18l45.3-51.39a20 20 0 0 1 15-6.77h42.34a20 20 0 0 1 15 6.77l45.32 51.39l.17.18a8 8 0 0 1 0 11.31" />
  </svg>
);

// Health, two ways: the panel that changes it (your own token, or any token for the GM) and
// the panel that only shows how someone is doing (anyone else's token). Both live in the
// token window's HEALTH folder, which is also where a sheet's linked health goes.

const BODY_PARTS = ['head', 'right_arm', 'torso', 'left_arm', 'right_leg', 'left_leg'] as const;
type BodyPart = typeof BODY_PARTS[number];
// BLIND and BLEED used to be flags here; they are the Blinded and Bleeding conditions now (4e2b1).
type Injuries = Partial<Record<BodyPart, boolean>>;

const parseInjuries = (raw: unknown): Injuries => {
  try { return raw ? JSON.parse(String(raw)) : {}; } catch { return {}; }
};

const tint = (color: string, pct: number) => `color-mix(in srgb, ${color} ${pct}%, var(--black))`;
const fade = (color: string, pct: number) => `color-mix(in srgb, ${color} ${pct}%, transparent)`;

const zoneStyle = (injured: boolean | undefined, clickable: boolean): React.CSSProperties => ({
  position: 'absolute', padding: 0, borderRadius: '3px',
  background: injured ? fade('var(--danger)', 22) : 'transparent',
  border: `1px solid ${injured ? fade('var(--danger)', 60) : 'transparent'}`,
  cursor: clickable ? 'pointer' : 'default',
  transition: 'background 0.15s, border 0.15s',
});

/**
 * The body with its hurt parts marked. Clicking marks and unmarks when `onToggle` is given;
 * without it the map is only looked at.
 */
function InjuryMap({ injuries, onToggle, onClear }: {
  injuries: Injuries; onToggle?: (key: BodyPart) => void; onClear?: () => void;
}) {
  const clickable = !!onToggle;
  return (
    <div style={{ borderTop: '1px solid var(--dark-green)', paddingTop: '8px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
      <div style={{ fontSize: '9px', color: 'var(--green)', opacity: 0.6, fontFamily: 'monospace', letterSpacing: '1px', textAlign: 'center' }}>
        INJURY_MAP
      </div>
      <div style={{ display: 'flex', gap: '12px', alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ position: 'relative', width: '110px', height: '128px', flexShrink: 0 }}>
          <PersonSVG color="var(--green)" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', opacity: 0.5, pointerEvents: 'none' }} />
          {BODY_PARTS.map((part) => {
            const label = part.replace('_', ' ').toUpperCase();
            const style = { ...zoneStyle(injuries[part], clickable), ...INJURY_ZONES[part] };
            return clickable
              ? <button key={part} type="button" title={label} aria-label={label} aria-pressed={!!injuries[part]} onClick={() => onToggle(part)} style={style} />
              : <div key={part} title={label} data-injured={injuries[part] ? 'yes' : 'no'} style={{ ...style, pointerEvents: 'none' }} />;
          })}
        </div>
      </div>
      {onClear && Object.values(injuries).some(Boolean) && (
        <button type="button" className="utility-btn danger-btn" style={{ width: '80%', fontSize: '9px', alignSelf: 'center' }} onClick={onClear}>
          CLEAR ALL
        </button>
      )}
    </div>
  );
}

/** The button that opens and closes the injury map. */
function InjuryToggle({ open, onClick, size }: { open: boolean; onClick: () => void; size: number }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title="INJURIES"
      aria-label="Injuries"
      aria-expanded={open}
      style={{
        background: open ? 'var(--green)' : 'transparent',
        border: '1px solid var(--green)', borderRadius: '3px', padding: '4px 6px', cursor: 'pointer',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
      }}
    >
      <PersonSVG color={open ? 'var(--black)' : 'var(--green)'} style={{ width: size, height: size, display: 'block' }} />
    </button>
  );
}

// ─── Changing health: your own token, or any for the GM ─────────────────────

interface HitPointsPanelProps {
  target: Location | null;
  /** The GM's token. Empty for a player, who may still change their own token's health. */
  token: string;
  refreshLocations: () => void;
  /** Active game system - CWN shows the STIM_HEAL (+1 STRAIN) button. */
  gameSystem?: string;
  /** With no token on the map yet, the panel offers to make one - health needs a row. */
  onCreate?: () => Promise<void> | void;
  /** For a custom system's health model: the detail comes over the socket (useHealthView). */
  socket?: PanelSocket;
  /**
   * Opened under the sheet's vitals strip (8s3b), which has the amount, HEAL, DAMAGE (CWN's STIM too) and TEMP: one
   * pool's panel leaves those out rather than showing them twice; and, in any model, the conditions, chips on the strip
   * (8s3c). The map's HEALTH window has it off.
   */
  underStrip?: boolean;
  /** The GM looking (8c3): A TURN GOES BY in the DYING box. */
  gm?: boolean;
  /** Who may help a token down (8c4b2): the GM's HELPED BY, as ATTACK AS picks (tokenActions.ts stabilizeHelpers). */
  helpers?: { id: number; name: string }[];
}

export function HitPointsPanel({ target, token, refreshLocations, gameSystem, onCreate, socket, underStrip = false, gm = false, helpers }: HitPointsPanelProps) {
  // The game's rule for when health runs out (8c3): its DYING box over the conditions, as on the sheet (under the strip, the
  // strip draws both).
  useCustomTemplate(gameSystem);
  const dyingRule = gameSystem ? customTemplate(gameSystem)?.dying : undefined;
  const [actionAmount, setActionAmount] = useState(0);
  const [tempAmount, setTempAmount] = useState(0);
  const [maxAmount, setMaxAmount] = useState(0);
  const [injuriesOpen, setInjuriesOpen] = useState(false);
  const [healMsg, setHealMsg] = useState<string | null>(null);
  const rawInjuries = (target as (Location & { injuries?: string }) | null | undefined)?.injuries;
  // The map as just changed here, until the token says otherwise: kept for the token and injuries it was changed on, so
  // another token or a change from elsewhere shows as it is (worked out while drawing, not set in an effect).
  const injuriesKey = `${target?.id}:${rawInjuries ?? ''}`;
  const [changedHere, setChangedHere] = useState<{ key: string; injuries: Injuries } | null>(null);
  const injuries = changedHere && changedHere.key === injuriesKey ? changedHere.injuries : parseInjuries(rawInjuries);
  // A custom system's health model, as the server lets this viewer see it. Null for the
  // built-in systems, which keep the panel below exactly as it was.
  const view = useHealthView(socket, target?.id, isCustomSystem(gameSystem));
  // Hits waiting under CONFIRM (8b6b2): under the HP here; under the strip the vitals box shows them.
  const waiting = useWaitingHits(socket, target?.id, isCustomSystem(gameSystem) && !underStrip);
  // A custom system's own word for hit points (TEMP_WOUNDS); today's text otherwise.
  const word = useWords(gameSystem);
  const hp = word('hp', 'plural', 'HP');


  if (!target) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px', padding: '20px' }}>
        <div style={{ opacity: 0.7 }}>NO_TARGET_ACQUIRED</div>
        {onCreate && (
          <button type="button" className="upload-btn" onClick={() => { void onCreate(); }}>CREATE HEALTH RECORD</button>
        )}
      </div>
    );
  }

  const saveInjuries = async (next: Injuries) => {
    setChangedHere({ key: injuriesKey, injuries: next });
    await fetch(`/api/locations/${target.id}/injuries`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
      body: JSON.stringify({ injuries: next }),
    });
  };

  const updateHealth = async (action: string, amount: number) => {
    const bodyData: Record<string, unknown> = { action, amount };
    if (action === 'set_temp') bodyData.hp_temp = amount;
    if (action === 'set_max') bodyData.hp_max = amount;
    const res = await fetch(`/api/locations/${target.id}/health`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
      body: JSON.stringify(bodyData),
    });
    if (action === 'stim_heal') {
      if (res.status === 409) {
        const body = await res.json().catch(() => null);
        setHealMsg(body?.error ?? 'STRAIN MAXED — NO STIM BENEFIT');
      } else if (res.ok) {
        setHealMsg('STIM HEAL — +1 STRAIN');
      }
      setTimeout(() => setHealMsg(null), 3000);
    }
    refreshLocations();
  };

  /** A custom model's action, with what the server said back for the panel to report. */
  const sendHealth: SendHealth = async (action, extra = {}) => {
    const res = await fetch(`/api/locations/${target.id}/health`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
      body: JSON.stringify({ action, ...extra }),
    });
    const body = await res.json().catch(() => null);
    refreshLocations();
    return { ok: res.ok, body };
  };

  // Under the strip (8s4b; the user, 2026-11-24: "we don't need the heart beat monitor in the sheet", "center the injury
  // map"): the strip has the numbers, so only the injury map's button, centered and named, opening it in place.
  const injuriesRow = (
    <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '8px' }}>
      <InjuryToggle open={injuriesOpen} onClick={() => setInjuriesOpen((o) => !o)} size={18} />
      <span aria-hidden="true" style={{ fontSize: '0.6rem', letterSpacing: '2px', opacity: 0.75 }}>INJURIES</span>
    </div>
  );
  const injuryMap = injuriesOpen && (
    <InjuryMap
      injuries={injuries}
      onToggle={(key) => saveInjuries({ ...injuries, [key]: !injuries[key] })}
      onClear={() => saveInjuries({})}
    />
  );
  // Right under the HP, above CONDITIONS, so they're seen first (8b6b2; mockup waiting-hits, answer 3 A).
  const waitingBox = !underStrip && <WaitingHits view={waiting.view} act={waiting.act} gm={word('gm', 'short', 'GM')} />;
  // Whoever has this panel may change the token's health, and so its conditions (4e2b1). Above them, the DYING box (8c3).
  const conditions = (
    <>
    {dyingRule && <DyingBox rule={dyingRule} dying={target?.dying} locationId={target.id} gm={gm} socket={socket ?? null} helpers={gm ? helpers ?? [] : undefined} />}
    <TokenConditions location={target} gameSystem={gameSystem} socket={socket} canChange authToken={token || undefined} onChanged={refreshLocations} />
    </>
  );
  // RESISTANCES and VULNERABILITIES (8b3c2b): under CONDITIONS here, under INJURIES under the strip.
  const resistances = (
    <TokenResistances locationId={target.id} authToken={token || undefined} socket={socket} conditionsKey={String((target as unknown as { conditions?: string }).conditions ?? '')} />
  );
  // What its armor stops, right under its health; under the sheet's strip, which draws it, only the GM's REVEAL of an NPC's.
  const armorLines = (
    <TokenArmor locationId={target.id} authToken={token || undefined} socket={socket} conditionsKey={String((target as unknown as { conditions?: string }).conditions ?? '')} revealOnly={underStrip} />
  );
  const tempRow = (
    <div>
      <label style={{ fontSize: '0.7rem', display: 'block', marginBottom: '5px' }}>TEMP_{asLabel(hp)}</label>
      <div style={{ display: 'flex', gap: '10px' }}>
        <input
          type="number" placeholder="0" max="100" aria-label={`Temp ${hp}`}
          value={tempAmount || ''}
          onChange={e => setTempAmount(Math.min(100, amountOf(e.target.value)))} min={0}
          style={{ flex: 1, minWidth: 0 }}
        />
        <button className="upload-btn" style={{ width: 'auto', flexShrink: 0, margin: 0, padding: '0 15px' }} onClick={() => updateHealth('set_temp', tempAmount)}>SET</button>
      </div>
    </div>
  );

  // A custom model other than one pool: its own editor, as in the approved mockup. The heart
  // monitor, the injury map and (where the model has a pool) TEMP_HP stay as everywhere else.
  if (view && view.model !== 'pool') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', textAlign: 'left' }}>
        {underStrip ? injuriesRow : <>
          {view.model === 'none'
            ? <NoHealthNotice editing />
            : <HeartMonitor band={monitorBandFor(view, target)} />}
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <InjuryToggle open={injuriesOpen} onClick={() => setInjuriesOpen((o) => !o)} size={18} />
          </div>
        </>}
        {armorLines}
        {waitingBox}
        {injuryMap}
        {!underStrip && conditions}
        {resistances}
        <ModelHealthEditor key={`${target.id}:${view.model}`} view={view} target={target} send={sendHealth} gm={token !== ''} words={word} underStrip={underStrip} />
        {(view.model === 'locations' || (view.model === 'tracks' && !underStrip)) && (
          <div style={{ borderTop: '1px solid var(--dark-green)', paddingTop: '8px' }}>{tempRow}</div>
        )}
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', textAlign: 'left' }}>
      {underStrip && injuriesRow}
      {!underStrip && <HeartMonitor band={bandOf(target.hp_current ?? 0, target.hp_max ?? 0)} />}
      {!underStrip && <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '10px' }}>
          <div style={{ fontSize: '2rem', color: 'var(--green)', textShadow: 'var(--glow)', fontWeight: 'bold' }}>
            {target.hp_current || 0} / {target.hp_max || 0}
          </div>
          <InjuryToggle open={injuriesOpen} onClick={() => setInjuriesOpen((o) => !o)} size={18} />
        </div>
        {/* A custom one-pool system's own word for health. */}
        {view && view.label && (
          <div style={{ fontSize: '0.6rem', letterSpacing: '2px', opacity: 0.75 }}>{view.label}</div>
        )}
        {(target.hp_temp ?? 0) > 0 && (
          <div style={{ color: 'var(--cyan)', fontSize: '0.85rem', textShadow: '0 0 6px var(--cyan)' }}>+ {target.hp_temp} TEMP</div>
        )}
      </div>}

      {armorLines}
      {waitingBox}
      {injuryMap}
      {!underStrip && conditions}
      {resistances}

      {!underStrip && <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
        <input type="number" placeholder="0" aria-label="Amount" value={actionAmount || ''} onChange={e => setActionAmount(parseInt(e.target.value) || 0)} style={{ width: '100%', boxSizing: 'border-box' }} />
        <div style={{ display: 'flex', gap: '10px' }}>
          <button className="upload-btn" onClick={() => updateHealth('heal', actionAmount)} style={{ flex: 1 }}>HEAL</button>
          <button className="upload-btn danger-btn" onClick={() => updateHealth('damage', actionAmount)} style={{ flex: 1 }}>DAMAGE</button>
        </div>
        {gameSystem === 'cities_without_number' && (
          <button
            className="upload-btn"
            title="Field healing (stims, medkits): heals and adds +1 System Strain to the character's sheet. Refused when strain is maxed - no stim benefit. Use HEAL for natural/rest healing."
            onClick={() => updateHealth('stim_heal', actionAmount)}
            disabled={!!healMsg}
            style={{
              width: '100%',
              color: healMsg?.includes('MAXED') ? 'var(--danger)' : 'var(--warning)',
              borderColor: healMsg?.includes('MAXED') ? 'var(--danger)' : 'var(--warning)',
            }}
          >
            {healMsg ?? 'STIM_HEAL (+1 STRAIN)'}
          </button>
        )}
      </div>}

      {/* MAX is set on the strip under it (8s4a); the map's window keeps MAX_HP. */}
      {!underStrip && <div style={{ borderTop: '1px solid var(--dark-green)', paddingTop: '8px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
        {token !== '' && (
          <div>
            <label style={{ fontSize: '0.7rem', display: 'block', marginBottom: '5px' }}>MAX_{asLabel(hp)}</label>
            <div style={{ display: 'flex', gap: '10px' }}>
              <input type="number" placeholder="0" aria-label={`Max ${hp}`} min={0} value={maxAmount || ''} onChange={e => setMaxAmount(amountOf(e.target.value))} style={{ flex: 1, minWidth: 0 }} />
              <button className="upload-btn" style={{ width: 'auto', flexShrink: 0, margin: 0, padding: '0 15px' }} onClick={() => updateHealth('set_max', maxAmount)}>SET</button>
            </div>
          </div>
        )}
        {!underStrip && tempRow}
      </div>}
    </div>
  );
}

// ─── Looking at someone else's health ───────────────────────────────────────

/**
 * The heart monitor: how badly hurt, as a picture. Its color and its rhythm both come from
 * the band (healthBands.ts), so the beat quickens and falters as the color turns. With reduced
 * motion the trace holds still, keeping the shape of its rhythm.
 */
export function HeartMonitor({ band }: { band: HealthBand }) {
  const color = BAND_COLOR[band];
  return (
    <div role="img" aria-label={`Heart monitor: ${BAND_WORDS[band]}`} data-band={band}
      style={{ width: '100%', height: '50px', overflow: 'hidden', background: 'var(--black)', borderRadius: '3px', border: '1px solid var(--dark-green)' }}>
      <style>{`
        @keyframes ekg-scroll { from { transform: translateX(0); } to { transform: translateX(-50%); } }
        .ekg-live { animation: ekg-scroll 2.4s linear infinite; width: 200%; display: block; }
        .ekg-dead { width: 100%; display: block; }
        @media (prefers-reduced-motion: reduce) { .ekg-live { animation: none; } }
      `}</style>
      {band === 'down' ? (
        <svg className="ekg-dead" height="50" viewBox="0 0 280 50"
          style={{ filter: `drop-shadow(0 0 2px ${color})` }}>
          <line x1="0" y1="25" x2="280" y2="25" stroke={color} strokeWidth="1.5" />
        </svg>
      ) : (
        <svg className="ekg-live" height="50" viewBox="0 0 560 50" preserveAspectRatio="none"
          style={{ animationDuration: `${RHYTHM[band].seconds}s`, filter: `drop-shadow(0 0 3px ${color})` }}>
          <polyline points={beatPoints(0, RHYTHM[band].beats)}
            fill="none" stroke={color} strokeWidth="1.5" strokeLinejoin="round" />
          <polyline points={beatPoints(280, RHYTHM[band].beats)}
            fill="none" stroke={color} strokeWidth="1.5" strokeLinejoin="round" />
        </svg>
      )}
    </div>
  );
}

interface HealthReviewPanelProps {
  location: Location & { injuries?: string };
  /** CWN: any player viewing a downed character can attempt to stabilize
   *  them (an ally's Main Action - the server rolls the CLICKING user's
   *  Heal skill). Needs the socket and the active system to show. */
  socket?: PanelSocket;
  gameSystem?: string;
  /** Called after emitting a roll so the app can pop the dice tray. */
  onRolled?: () => void;
  /** The one looking's sign-in, for what the server lets them see of its resistances (8b4b). */
  authToken?: string;
}

/**
 * Another player's health, as a picture and never as numbers: the heart monitor's color and
 * beat, a stun bar's fill, a temp-HP marker, the injury map. How close someone is to going
 * down is for the table to read, not to count.
 */
export function HealthReviewPanel({ location, socket, gameSystem, onRolled, authToken }: HealthReviewPanelProps) {
  useCustomTemplate(gameSystem);
  const dyingRule = gameSystem ? customTemplate(gameSystem)?.dying : undefined;
  const [injuriesOpen, setInjuriesOpen] = useState(false);
  const [stun, setStun] = useState<{ stun_current: number; stun_monitor: number } | null>(null);
  // A custom system's health model, described: never a number or a note.
  const view = useHealthView(socket, location.id, isCustomSystem(gameSystem));
  // Hits waiting under CONFIRM (8b6b2): to the one who made some, how many and who applies them (they can't, here).
  const waiting = useWaitingHits(socket, location.id, isCustomSystem(gameSystem));
  const word = useWords(gameSystem);

  // SR6: second damage track - Stun lives on the sheet backing this token.
  // Refetches on sheet/token updates so damage shows live.
  useEffect(() => {
    // Not SR6: none shown (shownStun), nothing fetched.
    if (gameSystem !== 'shadowrun_6e') return undefined;
    let cancelled = false;
    const load = () => {
      fetch(`/api/sheets/stun/${location.id}`)
        .then(r => (r.ok ? r.json() : null))
        .then(d => {
          if (cancelled) return;
          setStun(d && d.stun_monitor > 0 ? d : null);
        })
        .catch(() => { if (!cancelled) setStun(null); });
    };
    load();
    if (socket) {
      socket.on('sheetUpdated', load);
      socket.on('dataUpdated', load);
      return () => {
        cancelled = true;
        socket.off('sheetUpdated', load);
        socket.off('dataUpdated', load);
      };
    }
    return () => { cancelled = true; };
  }, [gameSystem, location.id, socket]);

  const injuries = parseInjuries(location.injuries);
  // SR6's stun track, only while the game is SR6: one left from before is never shown in another.
  const shownStun = gameSystem === 'shadowrun_6e' ? stun : null;
  const hpCurrent = location.hp_current ?? 0;
  const isDead = hpCurrent <= 0;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', textAlign: 'left' }}>
      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
        <InjuryToggle open={injuriesOpen} onClick={() => setInjuriesOpen((o) => !o)} size={16} />
      </div>

      {/* Heart monitor — flatlines at 0 HP */}
      {view?.model === 'none'
        ? <NoHealthNotice editing={false} />
        : <HeartMonitor band={view ? monitorBandFor(view, location) : bandOf(hpCurrent, location.hp_max ?? 0)} />}

      {/* A custom model's own description: a second track, light and heavy, the worst harm... */}
      {view && <ModelHealthDescription view={view} target={location} />}
      <WaitingHits view={waiting.view} act={waiting.act} gm={word('gm', 'short', 'GM')} />

      {/* SR6 Stun track (Physical is the token HP above) */}
      {shownStun && (() => {
        const stunPct = Math.max(0, Math.min(1, shownStun.stun_current / shownStun.stun_monitor));
        const full = shownStun.stun_current >= shownStun.stun_monitor;
        const stunColor = full ? 'var(--danger)' : 'var(--cyan)';
        return (
          <div data-testid="stun-track">
            <div style={{ fontSize: '9px', fontFamily: 'monospace', letterSpacing: '1px', color: stunColor, marginBottom: '2px' }}>
              STUN{full ? ' — FULL · OVERFLOW → PHYSICAL' : ''}
            </div>
            <div style={{ height: '8px', background: tint('var(--cyan)', 10), border: `1px solid ${stunColor}`, borderRadius: '2px', overflow: 'hidden' }}>
              <div style={{ width: `${stunPct * 100}%`, height: '100%', background: stunColor, transition: 'width 0.3s ease' }} />
            </div>
          </div>
        );
      })()}

      {/* CWN: downed player - any viewer can attempt the stabilize check
          (rolls the viewer's own Heal skill server-side) */}
      {gameSystem === 'cities_without_number' && isDead && socket && location.shape === 'rhombus' && location.owner && (
        <button
          onClick={() => {
            socket.emit('requestStabilize', { targetUsername: location.owner });
            onRolled?.();
          }}
          title="An ally's Main Action: 2d6 + YOUR Heal + INT mod vs 8 + rounds down. Success: they recover to 1 HP with the Frail condition."
          style={{
            alignSelf: 'center', background: 'none', border: '1px solid var(--danger)', color: 'var(--danger)',
            fontFamily: 'monospace', fontSize: '0.7rem', letterSpacing: '1px', padding: '4px 14px',
            cursor: 'pointer', animation: 'death-pulse 1.2s ease-in-out infinite',
          }}
        >
          STABILIZE (YOUR HEAL CHECK)
        </button>
      )}

      {(location.hp_temp ?? 0) > 0 && (
        <div style={{ textAlign: 'center', color: 'var(--cyan)', fontSize: '0.8rem', textShadow: '0 0 6px var(--cyan)' }}>
          + TEMP SHIELDING
        </div>
      )}

      {injuriesOpen && <InjuryMap injuries={injuries} />}
      {/* Down (8c3): the word, as everyone sees it. Which conditions, and what they mean: never the rounds left or the modifiers (4e2b1). */}
      <DownWord rule={dyingRule} dying={location.dying} />
      {/* Stabilize them (8c4b2): as your own character, where the game says how. */}
      <StabilizeOffer rule={dyingRule} dying={location.dying} locationId={location.id} socket={socket ?? null} />
      <TokenArmor locationId={location.id} authToken={authToken} socket={socket} conditionsKey={String((location as unknown as { conditions?: string }).conditions ?? '')} />
      <TokenConditions location={location} gameSystem={gameSystem} socket={socket} canChange={false} />
      {/* Its resistances, to read (8b4b): another player's character's all of them, an NPC's only as the GM revealed them. */}
      <TokenResistances locationId={location.id} authToken={authToken} socket={socket} conditionsKey={String((location as unknown as { conditions?: string }).conditions ?? '')} />
    </div>
  );
}
