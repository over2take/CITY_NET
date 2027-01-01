import { DEFAULT_DIRECTOR_STATE, type DirectorState } from '../types';

// What the GM set for the stream, kept through a reload of their page (2026-12-24: a reload put the feed back on DIRECTOR in the middle of a
// stream, so it stopped following them, and nothing said so). For this tab only: a new evening starts from the usual.

const KEY = 'citynet_director';
/** Not where the feed was sent, nor the battle map or the pick: after a reload the GM is in the city with nothing picked. */
const KEPT = ['cameraMode', 'visibility', 'sceneTitle', 'letterbox'] as const;

export const keepDirector = (state: DirectorState) => {
  try { sessionStorage.setItem(KEY, JSON.stringify(Object.fromEntries(KEPT.map((k) => [k, state[k]])))); } catch { /* storage refused */ }
};

/** Whether this tab has set the stream up: it tells the server again once it is back. Another tab of the GM's leaves the stream alone. */
export const isDirecting = () => {
  try { return sessionStorage.getItem(KEY) !== null; } catch { return false; }
};

export const keptDirector = (): DirectorState => {
  try {
    const kept = JSON.parse(sessionStorage.getItem(KEY) ?? '{}') ?? {};
    return {
      ...DEFAULT_DIRECTOR_STATE,
      ...(['director', 'mirror', 'locked'].includes(kept.cameraMode) && { cameraMode: kept.cameraMode }),
      ...(typeof kept.sceneTitle === 'string' && { sceneTitle: kept.sceneTitle }),
      ...(typeof kept.letterbox === 'boolean' && { letterbox: kept.letterbox }),
      visibility: { ...DEFAULT_DIRECTOR_STATE.visibility, ...kept.visibility },
    };
  } catch { return DEFAULT_DIRECTOR_STATE; }
};
