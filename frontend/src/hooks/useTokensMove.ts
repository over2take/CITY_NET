import { useAccountSetting } from './useAccountSetting';

const KEY = 'citynet_token_animation';
export type OnOff = 'on' | 'off';

/** On, but for someone whose computer asks for less motion. */
const starts = (): OnOff => (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'off' : 'on');

/** SYSTEM_INFO's TOKEN ANIMATION (2026-12-27): whether tokens and their rings move, each person's own, kept in the browser and on the account as the theme is. */
export function useTokensMove(authToken?: string | null) {
  return useAccountSetting<OnOff>('tokenAnimation', ['on', 'off'], starts(), KEY, authToken);
}
