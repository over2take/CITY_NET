// Who moves the city's camera with WASD and the arrow keys (Camera.tsx KeyboardPan), and when a key is someone typing instead. Pure.

/**
 * Everyone signed in at the map, the GM and players alike (the user, 2026-12-17: "users can't move the camera with wsad only the admin
 * can"; it was the GM's alone since 2026-07-09, for no reason kept). Never the streamer's view, which the GM's camera drives.
 */
export const keyboardPanOn = ({ spectator }: { spectator: boolean }): boolean => !spectator;

/**
 * Whether a key belongs to what has focus, not to the camera: a box being typed in, a slider, or a pick list, whose arrow keys
 * change it (a select's were taken by the camera, so its value never moved).
 */
export const typingIn = (el: Element | null): boolean => {
  if (!el) return false;
  const tag = el.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (el as HTMLElement).isContentEditable === true || ['', 'true', 'plaintext-only'].includes(el.getAttribute('contenteditable') ?? 'no')
    || ['slider', 'spinbutton', 'listbox', 'combobox', 'textbox', 'menu', 'radiogroup', 'tablist'].includes(el.getAttribute('role') ?? '');
};
