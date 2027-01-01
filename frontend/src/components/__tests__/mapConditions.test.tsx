import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, within, waitFor, fireEvent, act } from '@testing-library/react';
import { createRequire } from 'module';
import { readFileSync } from 'fs';
import { resolve } from 'path';

vi.mock('@react-three/fiber', () => ({
  useFrame: vi.fn(),
  useThree: () => ({ controls: { enabled: true }, raycaster: { ray: { intersectPlane: vi.fn() } } }),
}));
vi.mock('@react-three/drei', () => ({ Html: ({ children, wrapperClass }: any) => <div className={wrapperClass}>{children}</div> }));
vi.mock('../../HealthBar', () => ({ HealthBar: () => <div data-testid="health-bar" /> }));

import { EnemyRhombus, FriendlyRhombus, PlayerRhombus } from '../Rhombuses';
import { forgetConditionLists, CONDITIONS_CHANGED_EVENT } from '../../hooks/useConditionList';
import { sayOver, SAID_MS } from '../../utils/tokenSays';
import { registerCustomTemplate, clearCustomTemplates } from '../../sheets/customTemplates';

/**
 * Conditions on the map (4e2b2). Approved mockup builder-conditions (2026-10-09): up to four icons
 * above a token, then +N listing the rest when pointed at; for everyone, enemies included, and in
 * a game with token health off too, since it may track harm in conditions alone. Every token draws
 * from one shared request for the game's list.
 */

const { conditionsOf } = createRequire(import.meta.url)('../../../../backend/systemBuilder/conditions.js');
const HEARTH = 'sys_aaaaaaaaaaaaaaaa';
const GAME = conditionsOf({ conditions: { glitching: { name: 'Glitching', icon: 'signal' }, tired: { name: 'Tired', ends: 'number', number: { most: 6 } } } });

let asked: string[];
beforeEach(() => {
  asked = [];
  forgetConditionLists();
  clearCustomTemplates();
  // Token health off: conditions still show.
  registerCustomTemplate({ id: HEARTH, name: 'Hearth', parts: { token_health: { on: false } }, derived: [], sheet: { sections: [] }, words: {} });
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
    asked.push(String(input));
    return { ok: true, status: 200, json: async () => GAME } as Response;
  }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); clearCustomTemplates(); });

const socket = () => ({ emit: vi.fn(), on: vi.fn(), off: vi.fn() });
const loc = (id: number, shape: string, conditions: unknown[]): any => ({
  id, x: 0, y: 0, z: 0, width: 1, height: 1, depth: 1, name: 'X', color: '#00ff00', shape, hp_current: 10, hp_max: 10, hp_temp: 0, owner: 'GHOST',
  conditions: JSON.stringify(conditions),
});
const common = (gameSystem = HEARTH) => ({ onClick: vi.fn(), isSelected: false, setTargetObject: vi.fn(), refreshLocations: vi.fn(), setIsDragging: vi.fn(),
  socket: socket(), roads: [], isBattleMap: false, measureMode: false, gameSystem });

describe('a token\'s condition icons', () => {
  it("a blinking ! first in the row while a hit waits the viewer may apply; clicked, it opens the token's HEALTH, not the token (8w2)", async () => {
    const onWaitingHit = vi.fn();
    const shared = common();
    render(<EnemyRhombus location={loc(1, 'enemy_rhombus', [{ id: 'prone' }])} token="" {...shared} waitingHit onWaitingHit={onWaitingHit} />);
    const icons = await screen.findByTestId('map-conditions');
    const bang = within(icons).getByRole('button', { name: 'A hit waits: open its HEALTH' });
    expect(icons.firstElementChild).toBe(bang);
    expect(bang.className).toBe('waiting-bang');
    expect(bang.textContent).toBe('!');
    // Clickable though the row above the token isn't.
    expect(bang.style.pointerEvents).toBe('auto');
    // In a layer kept above the map's canvas, whatever drei has or hasn't set yet (map-waiting, on the dev server).
    expect(bang.closest('.map-clickable-layer')).not.toBeNull();
    fireEvent.click(bang);
    expect(onWaitingHit).toHaveBeenCalledTimes(1);
    expect(shared.onClick).not.toHaveBeenCalled();
  });

  it('the ! with no conditions on: the row is drawn for it alone; no hit waiting, no !', async () => {
    render(<>
      <FriendlyRhombus location={loc(1, 'friendly_rhombus', [])} token="" userName="vex" {...common()} waitingHit onWaitingHit={vi.fn()} />
      <FriendlyRhombus location={loc(2, 'friendly_rhombus', [{ id: 'prone' }])} token="" userName="vex" {...common()} />
    </>);
    await waitFor(() => expect(screen.getAllByTestId('map-conditions')).toHaveLength(2));
    expect(screen.getAllByRole('button', { name: 'A hit waits: open its HEALTH' })).toHaveLength(1);
  });

  it('draws up to four, then +N naming the rest, each named when pointed at', async () => {
    const six = ['blinded', 'bleeding', 'poisoned', 'prone', 'stunned', 'glitching'].map((id) => ({ id }));
    render(<EnemyRhombus location={loc(1, 'enemy_rhombus', six)} token="" {...common()} />);
    const icons = await screen.findByTestId('map-conditions');
    const marks = within(icons).getAllByTitle(/./);
    expect(marks.map((m) => m.getAttribute('title')).filter((t, i, all) => all.indexOf(t) === i)).toEqual(['Blinded', 'Bleeding', 'Poisoned', 'Prone', 'Stunned, Glitching']);
    expect(within(icons).getByText('+2').getAttribute('title')).toBe('Stunned, Glitching');
    expect(icons.querySelectorAll('svg')).toHaveLength(4);
    // No number on any: the row as close as before (8d3a).
    expect(icons.style.gap).toBe('3px');
    // Half again the first size (twice, then 25% less), +N the same square, its words centered and readable (the user, 2026-11-30).
    const box = icons.querySelector('span') as HTMLElement;
    expect([box.style.width, box.style.height]).toEqual(['24px', '24px']);
    const more = screen.getByTestId('map-conditions-more');
    expect(more.style).toMatchObject({ minWidth: '24px', height: '24px', fontSize: '12px', lineHeight: '1', placeItems: 'center' });
    expect(more.style.letterSpacing).toMatch(/^0(px)?$/);
  });

  it('a number on its icon, in the corner, filled to read over it; named with it when pointed at (8d3a)', async () => {
    render(<EnemyRhombus location={loc(1, 'enemy_rhombus', [{ id: 'tired', value: 3 }, { id: 'prone' }])} token="" {...common()} />);
    const icons = await screen.findByTestId('map-conditions');
    const marks = within(icons).getAllByTestId('map-condition-number');
    expect(marks.map((m) => m.textContent)).toEqual(['3']);
    expect(marks[0].style).toMatchObject({ position: 'absolute', background: 'var(--warning)', color: 'var(--black)', fontSize: '10px' });
    expect((marks[0].parentElement as HTMLElement).getAttribute('title')).toBe('Tired 3');
    expect((marks[0].parentElement as HTMLElement).style.position).toBe('relative');
    expect(within(icons).getByTitle('Prone')).toBeTruthy();
    // Spaced wider while a number shows, so it never touches the next icon; as before without one.
    expect(icons.style.gap).toBe('8px');
  });

  it('shows on every kind of token to anyone, enemies included, with token health off', async () => {
    render(<>
      <EnemyRhombus location={loc(1, 'enemy_rhombus', [{ id: 'prone' }])} token="" {...common()} />
      <FriendlyRhombus location={loc(2, 'friendly_rhombus', [{ id: 'glitching' }])} token="" userName="vex" {...common()} />
      <PlayerRhombus location={loc(3, 'rhombus', [{ id: 'bleeding', left: 2 }])} token="" userName="vex" activeUsers={[{ userName: 'GHOST' }]} {...common()} />
    </>);
    await waitFor(() => expect(screen.getAllByTestId('map-conditions')).toHaveLength(3));
    expect(screen.queryAllByTestId('health-bar')).toHaveLength(0);
  });

  it('CRITICAL in a box like a condition\'s, over all else said of that token alone, gone a moment later', async () => {
    render(<>
      <EnemyRhombus location={loc(1, 'enemy_rhombus', [{ id: 'prone' }])} token="" {...common()} isSelected />
      <FriendlyRhombus location={loc(2, 'friendly_rhombus', [])} token="" userName="vex" {...common()} />
    </>);
    await screen.findByTestId('map-conditions');
    vi.useFakeTimers();
    try {
      act(() => sayOver(1, 'CRITICAL'));
      const word = screen.getByTestId('token-says');
      expect(word.textContent).toBe('CRITICAL');
      expect(word.parentElement!.firstElementChild).toBe(word);
      expect(word.parentElement!.lastElementChild).toBe(screen.getByTestId('map-conditions'));
      expect(word.style).toMatchObject({ height: '24px', border: '1px solid var(--warning)', background: 'var(--black)' });
      act(() => { vi.advanceTimersByTime(SAID_MS); });
      expect(screen.queryByTestId('token-says')).toBeNull();
      // A token with nothing else said of it says it too.
      act(() => sayOver(2, 'CRITICAL'));
      expect(screen.getByTestId('token-says').parentElement!.children).toHaveLength(1);
      act(() => { vi.advanceTimersByTime(SAID_MS); });
    } finally { vi.useRealTimers(); }
  });

  it('nearest the token its conditions, then its vehicle, its name over both while it is selected; nothing said, nothing drawn', async () => {
    const car = JSON.stringify({ name: 'Kestrel', ac: 13, armorRating: 3, hp: 20, hpMax: 30, moving: false, occupants: ['X'] });
    const enemy = (more: object, isSelected: boolean) => <EnemyRhombus location={{ ...loc(1, 'enemy_rhombus', []), name: 'Rat', ...more }} token="" {...common()} isSelected={isSelected} />;
    const { rerender } = render(enemy({}, false));
    expect(screen.queryByTestId('token-tags')).toBeNull();
    rerender(enemy({}, true));
    expect(screen.getByTestId('token-tags').textContent).toBe('Rat');
    rerender(enemy({ vehicle_state: car, conditions: JSON.stringify([{ id: 'prone' }]) }, true));
    await screen.findByTestId('map-conditions');
    const [name, vehicle, icons, ...rest] = [...screen.getByTestId('token-tags').children];
    expect([name.textContent, vehicle.textContent?.slice(0, 7), (icons as HTMLElement).dataset.testid, rest.length]).toEqual(['Rat', 'Kestrel', 'map-conditions', 0]);
  });

  it('TOKEN_CONDITIONS off: no icons on any token; a waiting hit\'s ! and its name still there', async () => {
    const props = { token: '', ...common(), conditionsOn: false };
    const prone = [{ id: 'prone' }];
    // The game's list there first: one more token, its icons on.
    const first = render(<EnemyRhombus location={loc(9, 'enemy_rhombus', prone)} {...props} conditionsOn />);
    await screen.findByTestId('map-conditions');
    first.unmount();
    const { rerender } = render(<EnemyRhombus location={loc(1, 'enemy_rhombus', prone)} {...props} isSelected />);
    await act(async () => { await new Promise((r) => { setTimeout(r, 0); }); });
    expect(screen.getByTestId('token-tags').textContent).toBe('X');
    expect(screen.queryByTestId('map-conditions')).toBeNull();
    rerender(<FriendlyRhombus location={loc(2, 'friendly_rhombus', prone)} userName="vex" {...props} />);
    await act(async () => { await new Promise((r) => { setTimeout(r, 0); }); });
    expect(screen.queryByTestId('token-tags')).toBeNull();
    rerender(<PlayerRhombus location={loc(3, 'rhombus', prone)} userName="vex" activeUsers={[{ userName: 'GHOST' }]} {...props} />);
    await act(async () => { await new Promise((r) => { setTimeout(r, 0); }); });
    expect(screen.queryByTestId('token-tags')).toBeNull();
    rerender(<EnemyRhombus location={loc(1, 'enemy_rhombus', prone)} {...props} waitingHit onWaitingHit={vi.fn()} />);
    expect(screen.getByTestId('map-conditions').textContent).toBe('!');
  });

  it('a player\'s token: its conditions and vehicle only while its owner is online, as its health bar (the user, 2026-11-25)', async () => {
    // Offline, the token shrinks to nothing: what hangs above it went on floating over an empty spot.
    const car = JSON.stringify({ name: 'Kestrel', ac: 13, armorRating: 3, hp: 20, hpMax: 30, moving: false, occupants: ['GHOST'] });
    const player = (online: { userName: string }[]) => (
      <PlayerRhombus location={{ ...loc(3, 'rhombus', [{ id: 'bleeding' }]), vehicle_state: car }} token="" userName="vex" activeUsers={online} {...common('generic')} />
    );
    const { rerender } = render(player([{ userName: 'GHOST' }]));
    await waitFor(() => expect(screen.getAllByTestId('map-conditions')).toHaveLength(1));
    expect(screen.getByText(/KESTREL|Kestrel/)).toBeTruthy();
    expect(screen.getAllByTestId('health-bar')).toHaveLength(1);
    rerender(player([{ userName: 'ROOK' }]));
    expect(screen.queryAllByTestId('map-conditions')).toHaveLength(0);
    expect(screen.queryByText(/KESTREL|Kestrel/)).toBeNull();
    expect(screen.queryAllByTestId('health-bar')).toHaveLength(0);
    // Back online: all of it again.
    rerender(player([{ userName: 'GHOST' }]));
    await waitFor(() => expect(screen.getAllByTestId('map-conditions')).toHaveLength(1));
    expect(screen.getByText(/KESTREL|Kestrel/)).toBeTruthy();
  });

  it('draws nothing for a token with none, or only ones the game no longer has', async () => {
    render(<>
      <EnemyRhombus location={loc(1, 'enemy_rhombus', [])} token="" {...common()} />
      <EnemyRhombus location={loc(2, 'enemy_rhombus', [{ id: 'hungry' }])} token="" {...common()} />
    </>);
    await waitFor(() => expect(asked.length).toBeGreaterThan(0));
    await new Promise((r) => setTimeout(r, 10));
    expect(screen.queryAllByTestId('map-conditions')).toHaveLength(0);
  });

  it('asks for the game\'s list once for every token, and again when a published system changes', async () => {
    render(<>
      {[1, 2, 3, 4, 5].map((id) => <EnemyRhombus key={id} location={loc(id, 'enemy_rhombus', [{ id: 'prone' }])} token="" {...common()} />)}
    </>);
    await waitFor(() => expect(screen.getAllByTestId('map-conditions')).toHaveLength(5));
    expect(asked).toEqual([`/api/systems/conditions/${HEARTH}`]);
    window.dispatchEvent(new Event(CONDITIONS_CHANGED_EVENT));
    await waitFor(() => expect(asked).toHaveLength(2));
    await new Promise((r) => setTimeout(r, 10));
    expect(asked).toHaveLength(2);
  });

  it('asks again after a request that failed, rather than keeping nothing', async () => {
    let fail = true;
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
      asked.push(String(input));
      return (fail ? { ok: false, status: 500, json: async () => ({}) } : { ok: true, status: 200, json: async () => GAME }) as Response;
    }));
    const { unmount } = render(<EnemyRhombus location={loc(1, 'enemy_rhombus', [{ id: 'prone' }])} token="" {...common()} />);
    await waitFor(() => expect(asked).toHaveLength(1));
    expect(screen.queryByTestId('map-conditions')).toBeNull();
    unmount();
    fail = false;
    render(<EnemyRhombus location={loc(1, 'enemy_rhombus', [{ id: 'prone' }])} token="" {...common()} />);
    expect(await screen.findByTestId('map-conditions')).toBeTruthy();
    expect(asked).toHaveLength(2);
  });
});

describe('the ! above the map', () => {
  // App.css gives every canvas z-index 5; the ! layer must sit above it before drei sets its own (map-waiting, dev server).
  it('its layer is above the map\'s canvas', () => {
    const css = readFileSync(resolve(__dirname, '../../App.css'), 'utf8');
    const z = (selector: string) => Number(new RegExp(`(?:^|\\n)${selector.replace('.', '\\.')} \\{[^}]*?z-index: (\\d+)`).exec(css)?.[1]);
    expect(z('canvas')).toBe(5);
    expect(z('.map-clickable-layer')).toBeGreaterThan(z('canvas'));
  });
});
