import { useEffect, useRef, useState } from 'react';
import type { Definition, systemsApi, TriedHealth } from '../sheets/systemsApi';
import { startingToken, withMax, withTemp, type PretendToken } from '../sheets/tryIt';
import { fromStrip, type TryCondition } from '../sheets/trySheet';
import { healthBody, type VitalsAction } from '../sheets/vitals';
import type { OnToken } from '../sheets/tokenConditions';

type Api = Pick<ReturnType<typeof systemsApi>, 'tryHealth'>;

/**
 * The health box of the CHARACTER SHEET page's preview (2026-12-22, the user: the preview is "not reflecting the real character
 * sheet"): a made-up character's pretend token, changed by the game's own rules (POST /api/systems/try-health) as TRY IT's is, and
 * the conditions put on it. Kept here alone: nothing is saved.
 */
export function usePreviewVitals(definition: Definition, api: Api | undefined, on: boolean) {
  const [token, setToken] = useState<PretendToken>(() => startingToken(definition));
  const [sheet, setSheet] = useState<Record<string, unknown>>({});
  const [health, setHealth] = useState<TriedHealth | null>(null);
  const [conditions, setConditions] = useState<TryCondition[]>([]);
  const canAsk = on && !!api && typeof api.tryHealth === 'function';

  // How the model reads before anything is done to it: asked again only when the game's health changes, not at every key typed.
  const latest = useRef({ definition, token, sheet });
  useEffect(() => { latest.current = { definition, token, sheet }; });
  const model = JSON.stringify((definition.core as { health?: unknown } | undefined)?.health ?? null);
  useEffect(() => {
    if (!canAsk) return undefined;
    let live = true;
    const now = latest.current;
    void api!.tryHealth(now.definition, { token: now.token, sheet: now.sheet }).then((r) => { if (live && r.ok) setHealth(r.value); });
    return () => { live = false; };
  }, [api, canAsk, model]);

  /** One change to its health; the token's own MAX and TEMP are set outside the model, as the health route sets them. */
  const change = async (action: string, extra: Record<string, unknown> = {}) => {
    const refused = (error: string) => ({ ok: false, body: { error } as { error?: string; overflow?: number }, token });
    if (!canAsk) return refused('No server to try it on');
    const set = action === 'set_max' && typeof extra.hp_max === 'number' ? withMax(token, extra.hp_max)
      : action === 'set_temp' && typeof extra.hp_temp === 'number' ? withTemp(token, extra.hp_temp) : null;
    const r = await api!.tryHealth(definition, set ? { token: set, sheet } : { token, sheet, action: { kind: action, ...extra } });
    if (!r.ok) return refused(r.error);
    if (r.value.result && !r.value.result.ok) return refused(r.value.result.error);
    setToken({ ...r.value.token });
    setSheet(r.value.sheet);
    setHealth(r.value);
    return { ok: true, body: (r.value.result ?? {}) as { error?: string; overflow?: number }, token: r.value.token };
  };

  /** The same, as the health box asks it. */
  const send = async (action: VitalsAction, amount: number, track?: string) => {
    const { ok, body } = await change(action, { ...healthBody(action, amount), ...(track ? { track } : {}) });
    return ok ? { overflow: body.overflow } : { error: body.error ?? 'NOT CHANGED' };
  };

  return { token, sheet, health, conditions, change, send, putOn: (list: OnToken[]) => setConditions((was) => fromStrip(definition, was, list)) };
}
