import { createContext, useContext } from 'react';
import { useAccountSetting, useFollowed } from './useAccountSetting';
import { SIZE_IDS, NORMAL_SIZE } from '../sheets/textSize';

/** Where the browser keeps the size picked, which an open standalone sheet tab hears (SheetPage). */
export const TEXT_SIZE_KEY = 'citynet_text_size';

/** The person's TEXT SIZE (sheets/textSize.ts) and a way to change it, kept in the browser and on the account, as the theme is. */
export function useTextSize(authToken?: string | null) {
  return useAccountSetting<string>('textSize', SIZE_IDS, NORMAL_SIZE, TEXT_SIZE_KEY, authToken);
}

/** The size the main app has picked, followed as it changes: for the standalone sheet tab, which has no TEXT SIZE row of its own yet. */
export function useTextSizeFollowed(): string {
  return useFollowed(TEXT_SIZE_KEY, NORMAL_SIZE);
}

/** How much the windows grow (sheets/textSize.ts zoomOf), given by the app to every window and tip: 1 where none is given. */
export const TextSizeContext = createContext(1);

/** How much this window grows. */
export function useWindowZoom(): number {
  return useContext(TextSizeContext);
}
