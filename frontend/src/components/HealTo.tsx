import React, { useState } from 'react';
import { healReady, healSends, healedWords, healsOf, healthSaid, onlyPutsOn, sendWords, spentUp, withPick, wouldBe, type HealPerson, type HealPicks, type RollHeal } from '../sheets/healTo';
import type { SendTarget } from '../sheets/sendTo';
import { useHealTo } from '../hooks/useHealTo';
import type { SendSocketRef } from '../hooks/useSendTo';

const small: React.CSSProperties = { fontSize: '0.6rem', padding: '1px 6px', letterSpacing: '1px', whiteSpace: 'nowrap' };

/**
 * HEAL ▾ under a HEALING roll's line in its roller's tray and the GM's (approved mockup docs/mockups/healing-spells.html, 2026-12-15, all
 * A): the button, who it healed and, for a split, what is left; opened, everyone it may heal on the map being looked at with their
 * health, one or several picked as the spell says, an amount each for a split, with what each would come to. The dead are said, not
 * picked.
 */
export function HealTo({ heal, targets, socketRef, gm, open, onOpen, onClose }: {
  heal: RollHeal;
  targets: SendTarget[];
  socketRef: SendSocketRef;
  gm: boolean;
  open: boolean;
  onOpen: () => void;
  onClose: () => void;
}) {
  const [picks, setPicks] = useState<HealPicks>({});
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const { people, heal: send } = useHealTo(socketRef, heal.rollId, targets, open, `${heal.healed.length}:${heal.left}`);
  const close = () => { setPicks({}); setSaid(null); onClose(); };
  const to = healSends(heal, picks, people ?? []);
  const ready = healReady(heal, picks);
  const go = async () => {
    setBusy(true);
    const answer = await send(to);
    setBusy(false);
    if (!answer.ok) { setSaid(answer.error); return; }
    close();
  };
  const one = heal.how === 'one' && !gm;
  const split = heal.how === 'split';
  // Temporary health, or a condition to put on (2026-12-28), sent the same way in words of its own.
  const words = sendWords(heal);
  const { heading } = words;
  const row = (p: HealPerson) => {
    const picked = picks[p.locationId] !== undefined;
    return (
      <div key={p.locationId} style={{ display: 'grid', gridTemplateColumns: 'auto minmax(0, 1fr) auto', gap: '2px 6px', alignItems: 'center' }}>
        <input type={one ? 'radio' : 'checkbox'} name={`heal-${heal.rollId}`} aria-label={p.name} checked={picked} disabled={p.healed || p.state === 'dead' || busy}
          style={{ accentColor: 'var(--green)', margin: 0 }} onChange={() => setPicks((was) => withPick(heal, was, p, gm))} />
        <span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>{p.name}</span>
        <span style={{ display: 'inline-flex', gap: '6px', alignItems: 'center' }}>
          {split && picked && (
            <input type="text" inputMode="numeric" aria-label={`How much to ${p.name}`} value={picks[p.locationId]} disabled={busy}
              onChange={(e) => { const typed = e.target.value.replace(/\D/g, '').slice(0, 6); setPicks((was) => ({ ...was, [p.locationId]: typed })); }}
              style={{ width: '40px', background: 'var(--black)', color: 'var(--green)', border: '1px solid var(--green)', fontFamily: 'inherit', fontSize: '0.65rem', padding: '1px 4px' }} />
          )}
          <span data-testid="heal-health" style={{ fontSize: '0.6rem', ...(p.state ? { color: 'var(--danger)' } : { opacity: 0.8 }) }}>{healthSaid(p)}</span>
        </span>
        {(p.healed || picked) && (
          <span data-testid="heal-would" style={{ gridColumn: '2 / 4', fontSize: '0.6rem', ...(p.healed ? { color: 'var(--cyan)' } : { opacity: 0.85 }) }}>
            {p.healed ? words.done : wouldBe(heal, p, picks[p.locationId])}
          </span>
        )}
      </div>
    );
  };
  const went = healedWords(heal);
  const done = spentUp(heal, gm);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '5px', marginTop: '4px' }}>
      <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
        {!done && (
          <button type="button" className="utility-btn" aria-expanded={open} aria-label={onlyPutsOn(heal) ? `Put ${heal.putsOn} on, from ${heal.what}` : `${heal.temp ? 'Give' : 'Heal with'} ${heal.what}`} onClick={open ? close : onOpen} style={small}>
            {words.button} {open ? '▴' : '▾'}
          </button>
        )}
        {split && went && <span data-testid="heal-left" style={{ fontSize: '0.6rem', letterSpacing: '1px', opacity: 0.85 }}>{heal.left} OF {heal.total} LEFT</span>}
        {went && <span data-testid="healed" style={{ fontSize: '0.6rem', letterSpacing: '1px', color: 'var(--cyan)', overflowWrap: 'anywhere' }}>{went}</span>}
      </div>
      {open && !done && (
        <div role="group" aria-label={heading}
          style={{ border: '1px solid var(--cyan)', padding: '6px 8px', display: 'flex', flexDirection: 'column', gap: '5px', color: 'var(--green)',
            background: 'color-mix(in srgb, var(--cyan) 5%, var(--panel-bg))', textShadow: 'none' }}>
          <span style={{ fontSize: '0.65rem', letterSpacing: '1px' }}>{heading}</span>
          <span style={{ fontSize: '0.55rem', letterSpacing: '1px', opacity: 0.8 }}>{onlyPutsOn(heal) ? 'ON EACH PICKED' : heal.temp ? healsOf(heal.how).label : healsOf(heal.how).said}{gm && heal.how === 'one' ? ' · THE GM MAY PICK MORE' : ''}</span>
          {people && people.length === 0 && <span style={{ fontSize: '0.6rem', opacity: 0.8 }}>{words.none}</span>}
          {(people ?? []).map(row)}
          <div style={{ display: 'flex', gap: '6px', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', marginTop: '2px' }}>
            <span role="status" aria-label="Who and how much" style={{ fontSize: '0.6rem', ...(ready.over ? { color: 'var(--warning)' } : { opacity: 0.8 }) }}>{ready.said}</span>
            <span style={{ display: 'flex', gap: '6px' }}>
              <button type="button" className="utility-btn" onClick={close} disabled={busy} style={{ ...small, opacity: 0.75 }}>CANCEL</button>
              <button type="button" className="utility-btn" onClick={go} disabled={busy || !ready.ok || !to.length} style={small}>{words.button}</button>
            </span>
          </div>
          {said && <span role="alert" style={{ color: 'var(--warning)', fontSize: '0.6rem' }}>{said}</span>}
        </div>
      )}
    </div>
  );
}
