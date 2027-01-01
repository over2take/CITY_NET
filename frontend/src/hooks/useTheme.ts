import { useAccountSetting } from './useAccountSetting';
import { THEMES, type ThemeName } from '../theme/themes';

// The app's theme (2026-12-12: one picked in the game was lost on a refresh or a sign-in): kept on the signed-in person's
// account, the GM's as a player's, and in the browser under the login screen's own key (SecureLogin THEME_STORAGE_KEY), so the
// login screen's pick and the game's are one. The account's comes in once signed in, unless one was picked here first.

const CHOICES = Object.keys(THEMES) as ThemeName[];

/** The theme and a way to change it, saved to the account of whoever `authToken` signs in. Starts on CLASSIC. */
export function useTheme(authToken?: string | null) {
  return useAccountSetting<ThemeName>('theme', CHOICES, 'classic', 'citynet_theme', authToken);
}
