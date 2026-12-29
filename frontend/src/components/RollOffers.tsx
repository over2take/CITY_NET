import type { LineOffer } from '../sheets/rollOffers';
import { offerWords } from '../sheets/rollOffers';
import { useRollOffers } from '../hooks/useRollOffers';
import type { SendSocketRef } from '../hooks/useSendTo';

/**
 * ROLL AGAIN, or a die added, under the board of the dice tray (2026-12-29; approved mockup docs/mockups/spells-attacks-rerolls.html, part 14): a
 * button for each feature that offers it on one's own last roll, there with the history closed too.
 */
export function RollOffers({ offer, socketRef }: { offer: LineOffer | null; socketRef: SendSocketRef }) {
  const { busy, refused, take } = useRollOffers(socketRef);
  if (!offer) return null;
  return (
    <div role="group" aria-label="After seeing it" style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', justifyContent: 'center', marginTop: '10px' }}>
      {offer.offers.map((o) => (
        <button key={o.feature} type="button" className="utility-btn" disabled={busy} onClick={() => take(offer.id, o.feature)} style={{ fontSize: '0.7rem', padding: '3px 10px', letterSpacing: '1px' }}>{offerWords(o)}</button>
      ))}
      {refused?.id === offer.id && <span role="alert" style={{ flexBasis: '100%', fontSize: '0.7rem', color: 'var(--warning)' }}>{refused.error}</span>}
    </div>
  );
}
