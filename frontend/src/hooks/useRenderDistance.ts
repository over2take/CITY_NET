import { useAccountSetting } from './useAccountSetting';
import { DISTANCE_IDS, START_DISTANCE, type RenderDistance } from '../utils/renderDistance';

/** Where the browser keeps the RENDER DISTANCE picked. */
export const RENDER_DISTANCE_KEY = 'citynet_render_distance';

/** The RENDER DISTANCE of this browser (utils/renderDistance.ts) and a way to change it. Never on the account, so no sign-in is given. */
export function useRenderDistance() {
  return useAccountSetting<RenderDistance>('renderDistance', DISTANCE_IDS, START_DISTANCE, RENDER_DISTANCE_KEY, null);
}
