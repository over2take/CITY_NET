import { describe, it, expect, afterEach } from 'vitest';
import { keyboardPanOn, typingIn } from '../keyboardPan';

/** WASD and the arrow keys move the city's camera for everyone at the map (the user, 2026-12-17: "only the admin can"), never while a key is someone typing. */
afterEach(() => { document.body.innerHTML = ''; });

const make = (html: string) => { document.body.innerHTML = html; return document.body.firstElementChild!; };

describe('WASD on the city map', () => {
  it('for every player and the GM; never on the streamer\'s view', () => {
    expect([keyboardPanOn({ spectator: false }), keyboardPanOn({ spectator: true })]).toEqual([true, false]);
  });

  it('not while typing: a box, a pick list, a slider, words being written', () => {
    for (const html of ['<input type="text">', '<input type="range">', '<textarea></textarea>', '<select><option>A</option></select>', '<div contenteditable="true"></div>', '<div role="slider"></div>', '<div role="tablist"></div>']) {
      expect(typingIn(make(html)), html).toBe(true);
    }
  });

  it('anywhere else: the page, a button, the map', () => {
    expect([typingIn(null), typingIn(document.body), typingIn(make('<button>GO</button>')), typingIn(make('<canvas></canvas>'))]).toEqual([false, false, false, false]);
  });
});
