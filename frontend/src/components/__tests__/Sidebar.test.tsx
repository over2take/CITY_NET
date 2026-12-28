import React from 'react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NavControlsMenu, SystemInfoMenu, DiceMenu, QuickAccessMenu, CharacterControlsMenu } from '../Sidebar';
import { mapDecks } from '../../utils/decks';
import { mapBridges } from '../../utils/bridges';

vi.mock('../../assets/Credits.png', () => ({ default: 'credits.png' }));
vi.mock('../CityDatabase', () => ({
  CityDataBaseMenu: () => <div>CITY_DATA_BASE_MOCK</div>,
}));

const makeSocketRef = () => ({ current: { emit: vi.fn(), on: vi.fn(), off: vi.fn() } });

beforeEach(() => vi.clearAllMocks());

// ─── NavControlsMenu ─────────────────────────────────────────────────────────

describe('NavControlsMenu', () => {
  it('renders NAV_CONTROLS header', () => {
    render(<NavControlsMenu onToggleHelp={vi.fn()} view="map" />);
    expect(screen.getByText('NAV_CONTROLS')).toBeInTheDocument();
  });

  it('says how to move on the map being looked at', () => {
    render(<NavControlsMenu onToggleHelp={vi.fn()} view="map" />);
    expect(screen.getByText('ROTATE / TILT VIEW')).toBeInTheDocument();
    expect(screen.getByText('PAN / MOVE VIEW')).toBeInTheDocument();
    expect(screen.getByText('ZOOM IN/OUT')).toBeInTheDocument();
    expect(screen.getByText('SPOT / PING LOCATION')).toBeInTheDocument();
    cleanup();
    render(<NavControlsMenu onToggleHelp={vi.fn()} view="battle_map" />);
    expect(screen.getByText('PAN / MOVE VIEW')).toBeInTheDocument();
    expect(screen.queryByText('ROTATE / TILT VIEW')).toBeNull();
  });

  it('its last line is there only with somewhere to go', async () => {
    const onWalk = vi.fn();
    const { rerender } = render(<NavControlsMenu onToggleHelp={vi.fn()} view="map" />);
    expect(screen.getAllByRole('button')).toHaveLength(1);
    rerender(<NavControlsMenu onToggleHelp={vi.fn()} view="map" onWalk={onWalk} />);
    expect(screen.getAllByRole('button')[1]).toHaveAccessibleName('JACK_IN');
    await userEvent.click(screen.getAllByRole('button')[1]);
    expect(onWalk).toHaveBeenCalledTimes(1);
  });

  it('at eye level says only how to move there, and the map\'s again after', () => {
    const { rerender } = render(<NavControlsMenu onToggleHelp={vi.fn()} view="map" onWalk={vi.fn()} onFoot />);
    expect(screen.getByText('MOUSE ON / OFF')).toBeInTheDocument();
    expect(screen.queryByText('ROTATE / TILT VIEW')).toBeNull();
    expect(screen.getAllByRole('button')).toHaveLength(1);
    rerender(<NavControlsMenu onToggleHelp={vi.fn()} view="map" onWalk={vi.fn()} />);
    expect(screen.getByText('ROTATE / TILT VIEW')).toBeInTheDocument();
    expect(screen.queryByText('MOUSE ON / OFF')).toBeNull();
  });

  it('calls onToggleHelp(false) on back button click', async () => {
    const onToggleHelp = vi.fn();
    render(<NavControlsMenu onToggleHelp={onToggleHelp} view="map" />);
    await userEvent.click(screen.getByText('◀'));
    expect(onToggleHelp).toHaveBeenCalledWith(false);
  });
});

// ─── SystemInfoMenu ───────────────────────────────────────────────────────────

describe('SystemInfoMenu', () => {
  it('says what an update brings once Check for update finds one', async () => {
    const asked = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => ({ ok: true, json: async () => ({ read: true, versions: [{ version: '1.2.0', lines: [{ lead: 'Boats.', text: 'They float.' }] }] }) } as Response));
    render(<SystemInfoMenu userName="GM" token={`a.${btoa(JSON.stringify({ isTemporary: false }))}.b`} />);
    expect(screen.queryByRole('region', { name: "What's new" })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Check for update' }));
    // A development page pretends to find 1.2.0, a second later.
    expect(await screen.findByText('Boats.', {}, { timeout: 5000 })).toBeInTheDocument();
    expect(asked).toHaveBeenCalledWith('/api/update/notes?to=1.2.0', expect.anything());
    asked.mockRestore();
  });

  it('renders operator name', () => {
    render(<SystemInfoMenu userName="GHOST" token="" />);
    expect(screen.getByText('GHOST')).toBeInTheDocument();
  });

  it('shows UNPRIVILEGED_USER when no token', () => {
    render(<SystemInfoMenu userName="GHOST" token="" />);
    expect(screen.getByText('UNPRIVILEGED_USER')).toBeInTheDocument();
  });

  it('shows ADMIN_PRIVILEGES when token present', () => {
    render(<SystemInfoMenu userName="GHOST" token="sometoken" />);
    expect(screen.getByText('ADMIN_PRIVILEGES')).toBeInTheDocument();
  });
});

// ─── DiceMenu ─────────────────────────────────────────────────────────────────

describe('DiceMenu', () => {
  it("lists this game's dice (read-only), then the table's; rolling one sends its id (6c4a)", async () => {
    const socketRef = makeSocketRef();
    const customDice = [
      { id: 'own:good', name: 'Good', sides: 6, faces: [{ value: '✶' }], locked: true },
      { id: 'own:bad', name: 'Bad', sides: 4, faces: [{ value: '✕' }], locked: true, color: 'danger' as const },
      { id: 3, name: 'Bone', sides: 6, faces: [{ value: '1' }] },
    ];
    render(<DiceMenu userName="GHOST" socketRef={socketRef} rhombusState={{ color: '#0f0' }} setIsDiceTrayOpen={vi.fn()} setNotification={vi.fn()} customDice={customDice} token="t" onOpenCustomDieBuilder={vi.fn()} onDeleteCustomDie={vi.fn()} />);
    const game = screen.getByRole('group', { name: "THIS GAME'S DICE" });
    const table = screen.getByRole('group', { name: "THE TABLE'S DICE" });
    expect(game.textContent).toContain('Good');
    expect(game.textContent).toContain('Bad');
    expect(table.textContent).toContain('Bone');
    // Only the table's can be edited or deleted here; the game's are the builder's.
    expect(screen.queryByRole('button', { name: 'Edit Good' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Edit Bone' })).toBeTruthy();
    // A bad die in the danger color, everything else the theme's: no fixed greens left.
    expect((screen.getByText('Bad') as HTMLElement).style.color).toBe('var(--danger)');
    expect((screen.getByText('Good') as HTMLElement).style.color).toBe('var(--cyan)');
    await userEvent.click(screen.getByRole('button', { name: 'One more Good' }));
    await userEvent.click(screen.getByRole('button', { name: 'One more Good' }));
    await userEvent.click(screen.getByRole('button', { name: /ROLL DICE/ }));
    expect(socketRef.current.emit).toHaveBeenCalledWith('requestCustomDiceRoll', expect.objectContaining({ dieId: 'own:good', count: 2 }));
  });

  it("draws its dice rows in the theme's colors only", () => {
    const src = readFileSync(resolve(__dirname, '../Sidebar.tsx'), 'utf8');
    const menu = src.slice(src.indexOf('export function DiceMenu'), src.indexOf('export function', src.indexOf('export function DiceMenu') + 10));
    expect(menu.match(/#1a3a1a|#1a4a2a|'#666'|'#444'/g)).toBeNull();
  });

  it('flashes DICE_TRAY.exe while someone else\'s roll waits unseen, and opens the tray from it (6c4g)', async () => {
    const setIsDiceTrayOpen = vi.fn();
    const { rerender } = render(<DiceMenu userName="GHOST" socketRef={makeSocketRef()} rhombusState={{ color: '#0f0' }} setIsDiceTrayOpen={setIsDiceTrayOpen} setNotification={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'DICE_TRAY.exe' }).classList.contains('unread-flash')).toBe(false);
    rerender(<DiceMenu userName="GHOST" socketRef={makeSocketRef()} rhombusState={{ color: '#0f0' }} setIsDiceTrayOpen={setIsDiceTrayOpen} setNotification={vi.fn()} hasUnseenRoll />);
    const tray = screen.getByRole('button', { name: 'DICE_TRAY.exe' });
    expect(tray.classList.contains('unread-flash')).toBe(true);
    await userEvent.setup().click(tray);
    expect(setIsDiceTrayOpen).toHaveBeenCalledTimes(1);
    expect(setIsDiceTrayOpen.mock.calls[0][0](false)).toBe(true);
  });

  it('renders DICE_ROLLER header', () => {
    render(<DiceMenu userName="GHOST" socketRef={makeSocketRef()} rhombusState={{ color: '#0f0' }} setIsDiceTrayOpen={vi.fn()} setNotification={vi.fn()} />);
    expect(screen.getByText('DICE_ROLLER')).toBeInTheDocument();
  });

  it('renders all 8 dice types', () => {
    render(<DiceMenu userName="GHOST" socketRef={makeSocketRef()} rhombusState={{ color: '#0f0' }} setIsDiceTrayOpen={vi.fn()} setNotification={vi.fn()} />);
    [2, 4, 6, 8, 10, 12, 20, 100].forEach(d => {
      expect(screen.getByText(`d${d}`)).toBeInTheDocument();
    });
  });

  it('increments dice count on + click', async () => {
    render(<DiceMenu userName="GHOST" socketRef={makeSocketRef()} rhombusState={{ color: '#0f0' }} setIsDiceTrayOpen={vi.fn()} setNotification={vi.fn()} />);
    const plusBtns = screen.getAllByText('+');
    await userEvent.click(plusBtns[0]); // d2
    expect(screen.getByText('1')).toBeInTheDocument();
  });

  it('sets notification when rolling with no dice selected', async () => {
    const setNotification = vi.fn();
    render(<DiceMenu userName="GHOST" socketRef={makeSocketRef()} rhombusState={{ color: '#0f0' }} setIsDiceTrayOpen={vi.fn()} setNotification={setNotification} />);
    await userEvent.click(screen.getByText('ROLL DICE'));
    expect(setNotification).toHaveBeenCalledWith('INVALID_ROLL: SELECT_DICE');
  });

  it('emits requestDiceRoll and opens tray after rolling', async () => {
    const socketRef = makeSocketRef();
    const setIsDiceTrayOpen = vi.fn();
    render(<DiceMenu userName="GHOST" socketRef={socketRef} rhombusState={{ color: '#0f0' }} setIsDiceTrayOpen={setIsDiceTrayOpen} setNotification={vi.fn()} />);
    await userEvent.click(screen.getAllByText('+')[0]); // add a d2
    await userEvent.click(screen.getByText('ROLL DICE'));
    expect(socketRef.current.emit).toHaveBeenCalledWith('requestDiceRoll', expect.objectContaining({ userName: 'GHOST' }));
    expect(setIsDiceTrayOpen).toHaveBeenCalledWith(true);
  });

  it('shows NO MODIFIERS by default', () => {
    render(<DiceMenu userName="GHOST" socketRef={makeSocketRef()} rhombusState={{ color: '#0f0' }} setIsDiceTrayOpen={vi.fn()} setNotification={vi.fn()} />);
    expect(screen.getByText('NO MODIFIERS')).toBeInTheDocument();
  });

  it('adds modifier on ADD click', async () => {
    render(<DiceMenu userName="GHOST" socketRef={makeSocketRef()} rhombusState={{ color: '#0f0' }} setIsDiceTrayOpen={vi.fn()} setNotification={vi.fn()} />);
    const modPlusBtns = screen.getAllByText('+');
    await userEvent.click(modPlusBtns[modPlusBtns.length - 1]); // modifier +1 btn in modifier section
    await userEvent.click(screen.getByText('ADD'));
    expect(screen.queryByText('NO MODIFIERS')).not.toBeInTheDocument();
  });

  it('toggles dice tray on DICE_TRAY.exe click', async () => {
    const setIsDiceTrayOpen = vi.fn();
    render(<DiceMenu userName="GHOST" socketRef={makeSocketRef()} rhombusState={{ color: '#0f0' }} setIsDiceTrayOpen={setIsDiceTrayOpen} setNotification={vi.fn()} />);
    await userEvent.click(screen.getByText('DICE_TRAY.exe'));
    expect(setIsDiceTrayOpen).toHaveBeenCalled();
  });

  // ─── Attack banner ────────────────────────────────────────────────────────

  it('shows no attack banner when attackPending is undefined', () => {
    render(<DiceMenu userName="GHOST" socketRef={makeSocketRef()} rhombusState={{ color: '#0f0' }} setIsDiceTrayOpen={vi.fn()} setNotification={vi.fn()} />);
    expect(screen.queryByText(/ATTACK ROLL/)).toBeNull();
    expect(screen.queryByText('CANCEL ATTACK')).toBeNull();
  });

  it('shows attack banner with target name when attackPending is set', () => {
    const pending = { targetId: 1, targetName: 'ENEMY_NODE', attackType: 'melee' as const, ac: 14 };
    render(<DiceMenu userName="GHOST" socketRef={makeSocketRef()} rhombusState={{ color: '#0f0' }} setIsDiceTrayOpen={vi.fn()} setNotification={vi.fn()} attackPending={pending} />);
    expect(screen.getByText(/ATTACK ROLL — vs ENEMY_NODE/)).toBeInTheDocument();
  });

  it('shows attack type, AC and roll threshold to admins', () => {
    const pending = { targetId: 2, targetName: 'BRUTE', attackType: 'ranged' as const, ac: 16 };
    render(<DiceMenu userName="GHOST" token="admin-token" socketRef={makeSocketRef()} rhombusState={{ color: '#0f0' }} setIsDiceTrayOpen={vi.fn()} setNotification={vi.fn()} attackPending={pending} />);
    expect(screen.getByText(/RANGED/)).toBeInTheDocument();
    expect(screen.getByText(/AC 16/)).toBeInTheDocument();
    expect(screen.getByText(/Roll 16\+ to hit/)).toBeInTheDocument();
  });

  it('in a game made in the builder says only ATTACK: its weapon says melee or ranged (2026-12-22)', () => {
    const pending = { targetId: 2, targetName: 'BRUTE', attackType: 'melee' as const, ac: 16 };
    render(<DiceMenu userName="GHOST" token="admin-token" gameSystem="sys_0123456789abcdef" socketRef={makeSocketRef()} rhombusState={{ color: '#0f0' }} setIsDiceTrayOpen={vi.fn()} setNotification={vi.fn()} attackPending={pending} />);
    expect(screen.getByText(/^ATTACK · AC 16 · Roll 16\+ to hit$/)).toBeInTheDocument();
    expect(screen.queryByText(/MELEE/)).toBeNull();
  });

  it('hides AC and roll threshold from non-admin players', () => {
    const pending = { targetId: 2, targetName: 'BRUTE', attackType: 'ranged' as const, ac: 16 };
    render(<DiceMenu userName="GHOST" socketRef={makeSocketRef()} rhombusState={{ color: '#0f0' }} setIsDiceTrayOpen={vi.fn()} setNotification={vi.fn()} attackPending={pending} />);
    expect(screen.getByText(/RANGED/)).toBeInTheDocument();
    expect(screen.queryByText(/AC 16/)).toBeNull();
    expect(screen.queryByText(/Roll 16\+ to hit/)).toBeNull();
  });

  it('renders CANCEL ATTACK button when attackPending is set', () => {
    const pending = { targetId: 3, targetName: 'SHADOW', attackType: 'melee' as const, ac: 12 };
    render(<DiceMenu userName="GHOST" socketRef={makeSocketRef()} rhombusState={{ color: '#0f0' }} setIsDiceTrayOpen={vi.fn()} setNotification={vi.fn()} attackPending={pending} />);
    expect(screen.getByText('CANCEL ATTACK')).toBeInTheDocument();
  });

  it('emits cancelAttack and calls onCancelAttack on cancel click', async () => {
    const socketRef = makeSocketRef();
    const onCancelAttack = vi.fn();
    const pending = { targetId: 4, targetName: 'GHOST_TARGET', attackType: 'melee' as const, ac: 10 };
    render(<DiceMenu userName="GHOST" socketRef={socketRef} rhombusState={{ color: '#0f0' }} setIsDiceTrayOpen={vi.fn()} setNotification={vi.fn()} attackPending={pending} onCancelAttack={onCancelAttack} />);
    await userEvent.click(screen.getByText('CANCEL ATTACK'));
    expect(socketRef.current.emit).toHaveBeenCalledWith('cancelAttack');
    expect(onCancelAttack).toHaveBeenCalled();
  });

  it('rolling dice with a pending attack still emits requestDiceRoll', async () => {
    const socketRef = makeSocketRef();
    const pending = { targetId: 5, targetName: 'TARGET', attackType: 'melee' as const, ac: 13 };
    render(<DiceMenu userName="GHOST" socketRef={socketRef} rhombusState={{ color: '#0f0' }} setIsDiceTrayOpen={vi.fn()} setNotification={vi.fn()} attackPending={pending} />);
    await userEvent.click(screen.getAllByText('+')[0]); // add a d2
    await userEvent.click(screen.getByText('ROLL DICE'));
    expect(socketRef.current.emit).toHaveBeenCalledWith('requestDiceRoll', expect.objectContaining({ userName: 'GHOST' }));
  });

  it('shows MELEE attack type in banner', () => {
    const pending = { targetId: 6, targetName: 'GRUNT', attackType: 'melee' as const, ac: 11 };
    render(<DiceMenu userName="GHOST" socketRef={makeSocketRef()} rhombusState={{ color: '#0f0' }} setIsDiceTrayOpen={vi.fn()} setNotification={vi.fn()} attackPending={pending} />);
    expect(screen.getByText(/MELEE/)).toBeInTheDocument();
  });

  it('banner does not appear when different target is pending (no cross-contamination)', () => {
    const pending = { targetId: 99, targetName: 'OTHER', attackType: 'melee' as const, ac: 10 };
    render(<DiceMenu userName="GHOST" socketRef={makeSocketRef()} rhombusState={{ color: '#0f0' }} setIsDiceTrayOpen={vi.fn()} setNotification={vi.fn()} attackPending={pending} />);
    expect(screen.queryByText(/ENEMY_NODE/)).toBeNull();
    expect(screen.getByText(/OTHER/)).toBeInTheDocument();
  });

  it('onCancelAttack is optional — no crash when undefined and cancel clicked', async () => {
    const socketRef = makeSocketRef();
    const pending = { targetId: 7, targetName: 'MOOK', attackType: 'ranged' as const, ac: 15 };
    render(<DiceMenu userName="GHOST" socketRef={socketRef} rhombusState={{ color: '#0f0' }} setIsDiceTrayOpen={vi.fn()} setNotification={vi.fn()} attackPending={pending} />);
    await expect(userEvent.click(screen.getByText('CANCEL ATTACK'))).resolves.not.toThrow();
    expect(socketRef.current.emit).toHaveBeenCalledWith('cancelAttack');
  });
});

// ─── QuickAccessMenu ──────────────────────────────────────────────────────────

const makeLocation = (overrides = {}): any => ({
  id: 1, name: 'GHOST_HQ', shape: 'box', x: 0, y: 0, z: 0, width: 2, height: 2, depth: 2,
  isDanger: false, isFavorite: false, district_name: null, parent_id: null, battle_map_id: null,
  description: 'Some desc',
  ...overrides,
});

describe('QuickAccessMenu', () => {
  it('◎ aims at the whole building, every part of it: the middle of a tower on a wide base, not its foot (2026-12-24)', () => {
    const onZoom = vi.fn();
    const box = (id: number, more: object) => ({ id, name: '', shape: 'box', x: 10, y: 0, z: 20, width: 8, height: 4, depth: 6, ...more });
    const locations = [box(1, { name: 'Kanda Tower' }), box(2, { parent_id: 1, y: 4, height: 60, x: 13, width: 4, depth: 4 }), box(3, { name: 'Shed', x: 90, height: null })];
    render(<QuickAccessMenu locations={locations} onSelect={vi.fn()} onZoom={onZoom} selectedLocation={null} isOpen={true} setIsOpen={vi.fn()} view="list" activeUsers={[]} />);
    fireEvent.click(screen.getByText(/DEFINED_STRUCTURES/));
    for (const b of screen.getAllByText('◎')) fireEvent.click(b);
    expect(onZoom.mock.calls).toEqual([[{ pos: [10.5, 32, 20], size: 64 }], [{ pos: [90, 1, 20], size: 8 }]]);
  });

  it('◎ aims at a token up on the raised road it stands on, and picking its row still gives the row as it is (2026-12-24)', () => {
    const [onZoom, onSelect] = [vi.fn(), vi.fn()];
    const decks = mapDecks([{ id: 1, points: [{ x: 0, z: 0 }, { x: 60, z: 0 }], height: 8, width: 6, ramp_length: 20, pillar_spacing: 12 }]);
    const token = (id: number, name: string, z: number) => ({ id, name, shape: 'rhombus', owner: name, x: 30, y: 0.1, z, width: 2, height: 2, depth: 2 });
    const locations = [token(1, 'Rook', 0), token(2, 'Vesper', 20), { ...token(3, 'Pier', 0), shape: 'box' }];
    render(<QuickAccessMenu decks={decks} locations={locations} onSelect={onSelect} onZoom={onZoom} selectedLocation={null} isOpen={true} setIsOpen={vi.fn()} view="list" activeUsers={[{ userName: 'Rook' }, { userName: 'Vesper' }]} />);
    fireEvent.click(screen.getByText(/DEFINED_STRUCTURES/));
    for (const b of screen.getAllByText('◎')) fireEvent.click(b);
    expect(onZoom.mock.calls.map(([to]) => to.pos[1])).toEqual([expect.closeTo(9.25, 5), expect.closeTo(1.1, 5), expect.closeTo(1.1, 5)]);
    fireEvent.click(screen.getByText('Rook'));
    expect(onSelect).toHaveBeenCalledWith(locations[0]);
  });

  it('lists no NPC, enemy or friendly, starred and in a district too (2026-12-27)', () => {
    const npc = (id: number, shape: string, more = {}) => makeLocation({ id, name: `NPC ${id}`, description: 'x', shape, ...more });
    render(<QuickAccessMenu locations={[npc(1, 'enemy_rhombus'), npc(2, 'friendly_rhombus'), npc(3, 'friendly_rhombus', { isFavorite: 1 }), npc(4, 'friendly_rhombus', { district_name: 'Docks' }), makeLocation({ id: 5, name: 'Pier' })]}
      onSelect={vi.fn()} onZoom={vi.fn()} selectedLocation={null} isOpen={true} setIsOpen={vi.fn()} view="list" activeUsers={[]} />);
    for (const h of screen.queryAllByText(/DEFINED_STRUCTURES|STARRED|DISTRICTS/)) fireEvent.click(h);
    expect(screen.getByText('Pier')).toBeInTheDocument();
    expect(screen.queryByText(/NPC \d/)).toBeNull();
    expect(screen.queryByText(/Docks/i)).toBeNull();
  });

  it('lists a bridge with a name or a description as a building is, picks it and aims at the middle of it (2026-12-24)', () => {
    const [onSelect, onSelectBridge, onZoom] = [vi.fn(), vi.fn(), vi.fn()];
    const bridge = (id: number, more: object) => ({
      id, points: [{ x: 0, z: id * 10 }, { x: 60, z: id * 10 }], height: 4, width: 6, ramp_length: 9, pillar_spacing: 12, isFavorite: 0, isDanger: 0, npcs: 'Someone', ...more,
    });
    const bridges = mapBridges([bridge(1, { name: 'Rustwater Span' }), bridge(2, { description: 'Leaks.' }), bridge(3, {}), bridge(4, { name: 'Gate Span', isDanger: 1 }), bridge(5, { name: 'Toll Span', isFavorite: 1 })], []);
    const menu = (more: object = {}) => <QuickAccessMenu locations={[makeLocation({ id: 1 })]} onSelect={onSelect} onZoom={onZoom} selectedLocation={null} isOpen={true} setIsOpen={vi.fn()} view="list" activeUsers={[]}
      bridges={bridges} onSelectBridge={onSelectBridge} {...more} />;
    const { container, rerender } = render(menu());
    for (const heading of [/CRITICAL_SITES \(1\)/, /PRIORITY_NODES \(1\)/, /DEFINED_STRUCTURES \(3\)/]) fireEvent.click(screen.getByText(heading));
    const rows = () => [...container.querySelectorAll('.list-item')];
    // After the buildings; one with only someone there is not listed, as a building isn't.
    expect(rows().map((r) => r.textContent)).toEqual(['!Gate Span◎', 'Toll Span◎', 'GHOST_HQ◎', 'Rustwater Span◎', 'BRIDGE 2◎']);
    fireEvent.click(screen.getByText('Rustwater Span'));
    expect(onSelectBridge.mock.calls).toEqual([[bridges[0]]]);
    expect(onSelect).not.toHaveBeenCalled();
    fireEvent.click(within(rows()[3] as HTMLElement).getByText('◎'));
    expect(onZoom.mock.calls).toEqual([[{ pos: [30, 2, 10], size: 66 }]]);
    expect(onSelectBridge).toHaveBeenCalledTimes(1);
    // A building and a bridge with the same number are not both picked.
    const picked = () => rows().filter((r) => r.classList.contains('selected')).map((r) => r.textContent);
    rerender(menu({ selectedBridge: bridges[0] }));
    expect(picked()).toEqual(['Rustwater Span◎']);
    rerender(menu({ selectedLocation: { id: 1 } }));
    expect(picked()).toEqual(['GHOST_HQ◎']);
  });

  it('with only bridges to list is not empty, and with none that say anything is (2026-12-24)', () => {
    const menu = (more: object) => <QuickAccessMenu locations={[]} onSelect={vi.fn()} onZoom={vi.fn()} selectedLocation={null} isOpen={true} setIsOpen={vi.fn()} view="list" activeUsers={[]}
      bridges={mapBridges([{ id: 1, points: [{ x: 0, z: 0 }, { x: 60, z: 0 }], height: 4, width: 6, ramp_length: 9, pillar_spacing: 12, photo_url: '/a.png', ...more }], [])} />;
    const { rerender } = render(menu({ description: 'Leaks.' }));
    expect(screen.queryByText('NO_DEFINED_DATA_POINTS')).toBeNull();
    rerender(menu({}));
    expect(screen.getByText('NO_DEFINED_DATA_POINTS')).toBeInTheDocument();
  });

  it('a row pressed is still there when the app redraws before the release, so the click counts (2026-12-22)', () => {
    const onSelect = vi.fn();
    const loc = (id: number, name: string, more: object = {}) => ({ id, name, description: 'x', shape: 'box', x: 0, y: 0, z: 0, width: 1, height: 1, depth: 1, ...more });
    const menu = () => <QuickAccessMenu locations={[loc(1, 'Ogre'), loc(2, 'Vault', { isDanger: true }), loc(3, 'Bar', { isFavorite: true })]} onSelect={onSelect} onZoom={vi.fn()} selectedLocation={null} isOpen={true} setIsOpen={vi.fn()} view="list" activeUsers={[]} />;
    const { rerender } = render(menu());
    for (const closed of screen.queryAllByText(/DEFINED_STRUCTURES|CRITICAL_SITES|PRIORITY_NODES/)) if (closed.textContent!.includes('▶')) fireEvent.click(closed);
    const rows = ['Ogre', 'Vault', 'Bar'].map((n) => screen.getByText(n));
    rerender(menu());
    expect(rows.map((r) => r.isConnected)).toEqual([true, true, true]);
    fireEvent.click(rows[0]);
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ id: 1 }));
  });

  it('renders QUICK_ACCESS header', () => {
    render(<QuickAccessMenu locations={[]} onSelect={vi.fn()} onZoom={vi.fn()} selectedLocation={null} isOpen={true} setIsOpen={vi.fn()} view="list" activeUsers={[]} />);
    expect(screen.getByText('QUICK_ACCESS')).toBeInTheDocument();
  });

  it('shows NO_DEFINED_DATA_POINTS when empty', () => {
    render(<QuickAccessMenu locations={[]} onSelect={vi.fn()} onZoom={vi.fn()} selectedLocation={null} isOpen={true} setIsOpen={vi.fn()} view="list" activeUsers={[]} />);
    expect(screen.getByText('NO_DEFINED_DATA_POINTS')).toBeInTheDocument();
  });

  it('shows DEFINED_STRUCTURES section for named locations', async () => {
    const locs = [makeLocation()];
    render(<QuickAccessMenu locations={locs} onSelect={vi.fn()} onZoom={vi.fn()} selectedLocation={null} isOpen={true} setIsOpen={vi.fn()} view="list" activeUsers={[]} />);
    expect(screen.getByText(/DEFINED_STRUCTURES/)).toBeInTheDocument();
    await userEvent.click(screen.getByText(/DEFINED_STRUCTURES/));
    expect(screen.getByText('GHOST_HQ')).toBeInTheDocument();
  });

  it('shows CRITICAL_SITES for danger locations', async () => {
    const locs = [makeLocation({ isDanger: true })];
    render(<QuickAccessMenu locations={locs} onSelect={vi.fn()} onZoom={vi.fn()} selectedLocation={null} isOpen={true} setIsOpen={vi.fn()} view="list" activeUsers={[]} />);
    expect(screen.getByText(/CRITICAL_SITES/)).toBeInTheDocument();
  });

  it('shows PRIORITY_NODES for starred locations', async () => {
    const locs = [makeLocation({ isFavorite: true })];
    render(<QuickAccessMenu locations={locs} onSelect={vi.fn()} onZoom={vi.fn()} selectedLocation={null} isOpen={true} setIsOpen={vi.fn()} view="list" activeUsers={[]} />);
    expect(screen.getByText(/PRIORITY_NODES/)).toBeInTheDocument();
  });

  it('calls setIsOpen(false) on back button', async () => {
    const setIsOpen = vi.fn();
    render(<QuickAccessMenu locations={[]} onSelect={vi.fn()} onZoom={vi.fn()} selectedLocation={null} isOpen={true} setIsOpen={setIsOpen} view="list" activeUsers={[]} />);
    await userEvent.click(screen.getByText('◀'));
    expect(setIsOpen).toHaveBeenCalledWith(false);
  });

  it('calls onSelect when a location is clicked', async () => {
    const onSelect = vi.fn();
    const locs = [makeLocation()];
    render(<QuickAccessMenu locations={locs} onSelect={onSelect} onZoom={vi.fn()} selectedLocation={null} isOpen={true} setIsOpen={vi.fn()} view="list" activeUsers={[]} />);
    await userEvent.click(screen.getByText(/DEFINED_STRUCTURES/));
    await userEvent.click(screen.getByText('GHOST_HQ'));
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ id: 1 }));
  });
});

// ─── CharacterControlsMenu ───────────────────────────────────────────────────

const baseRhombus = { active: false, color: '#00ff00', name: '', description: '', hp_max: 0 };

describe('CharacterControlsMenu', () => {
  it('renders CHARACTER_CONTROLS header', () => {
    render(
      <CharacterControlsMenu rhombusState={baseRhombus} setRhombusState={vi.fn()} selectedLocation={null} setSelectedLocation={vi.fn()} refreshLocations={vi.fn()} token="" userName="GHOST" locations={[]} socketRef={makeSocketRef()} syncRhombusToDB={vi.fn()} view="list" activeBattleMapData={null} measureMode={false} setMeasureMode={vi.fn()} />
    );
    expect(screen.getByText('CHARACTER_CONTROLS')).toBeInTheDocument();
  });

  it('shows PLACE_MY_TOKEN when no active rhombus', () => {
    render(
      <CharacterControlsMenu rhombusState={baseRhombus} setRhombusState={vi.fn()} selectedLocation={null} setSelectedLocation={vi.fn()} refreshLocations={vi.fn()} token="" userName="GHOST" locations={[]} socketRef={makeSocketRef()} syncRhombusToDB={vi.fn()} view="list" activeBattleMapData={null} measureMode={false} setMeasureMode={vi.fn()} />
    );
    expect(screen.getByText('PLACE_MY_TOKEN')).toBeInTheDocument();
  });

  it('shows TOKEN_PLACED when user has deployed rhombus', () => {
    const locations = [{ id: 10, shape: 'rhombus', owner: 'GHOST', battle_map_id: null, x: 0, y: 0, z: 0 }];
    render(
      <CharacterControlsMenu rhombusState={baseRhombus} setRhombusState={vi.fn()} selectedLocation={null} setSelectedLocation={vi.fn()} refreshLocations={vi.fn()} token="" userName="GHOST" locations={locations} socketRef={makeSocketRef()} syncRhombusToDB={vi.fn()} view="list" activeBattleMapData={null} measureMode={false} setMeasureMode={vi.fn()} />
    );
    expect(screen.getByText('TOKEN_PLACED')).toBeInTheDocument();
  });

  it('shows REMOVE_MY_TOKEN button when rhombus is active', () => {
    const locations = [{ id: 10, shape: 'rhombus', owner: 'GHOST', battle_map_id: null, x: 0, y: 0, z: 0 }];
    render(
      <CharacterControlsMenu rhombusState={baseRhombus} setRhombusState={vi.fn()} selectedLocation={null} setSelectedLocation={vi.fn()} refreshLocations={vi.fn()} token="" userName="GHOST" locations={locations} socketRef={makeSocketRef()} syncRhombusToDB={vi.fn()} view="list" activeBattleMapData={null} measureMode={false} setMeasureMode={vi.fn()} />
    );
    expect(screen.getByText('REMOVE_MY_TOKEN')).toBeInTheDocument();
  });

  it('emits requestRhombusPurge on remove click', async () => {
    const socketRef = makeSocketRef();
    const locations = [{ id: 10, shape: 'rhombus', owner: 'GHOST', battle_map_id: null, x: 0, y: 0, z: 0 }];
    render(
      <CharacterControlsMenu rhombusState={baseRhombus} setRhombusState={vi.fn()} selectedLocation={null} setSelectedLocation={vi.fn()} refreshLocations={vi.fn()} token="" userName="GHOST" locations={locations} socketRef={socketRef} syncRhombusToDB={vi.fn()} view="list" activeBattleMapData={null} measureMode={false} setMeasureMode={vi.fn()} />
    );
    await userEvent.click(screen.getByText('REMOVE_MY_TOKEN'));
    expect(socketRef.current.emit).toHaveBeenCalledWith('requestRhombusPurge', expect.objectContaining({ id: 10 }));
  });

  it('MY_CHARACTERS opens and closes their characters, under CHARACTER_SHEET', async () => {
    const set = vi.fn();
    const menu = (open: boolean) => <CharacterControlsMenu rhombusState={baseRhombus} setRhombusState={vi.fn()} selectedLocation={null} setSelectedLocation={vi.fn()} refreshLocations={vi.fn()} token="" userName="GHOST" locations={[]} socketRef={makeSocketRef()} syncRhombusToDB={vi.fn()} view="list" activeBattleMapData={null} measureMode={false} setMeasureMode={vi.fn()} isSheetOpen={false} setIsSheetOpen={vi.fn()} isMyCharactersOpen={open} setIsMyCharactersOpen={set} />;
    const { rerender } = render(menu(false));
    const button = screen.getByRole('button', { name: 'MY_CHARACTERS' });
    expect(button.previousElementSibling?.textContent).toBe('CHARACTER_SHEET');
    await userEvent.click(button);
    rerender(menu(true));
    await userEvent.click(button);
    expect(set.mock.calls).toEqual([[true], [false]]);
    expect(button.className).toContain('active');
  });

  it('sets nothing the sheet does: no name, notes, max health or armor class, in any game (2026-12-22)', () => {
    for (const gameSystem of ['generic', 'cities_without_number', 'cyberpunk_red', 'shadowrun_6e']) {
      const { unmount, container } = render(
        <CharacterControlsMenu rhombusState={baseRhombus} setRhombusState={vi.fn()} selectedLocation={null} setSelectedLocation={vi.fn()} refreshLocations={vi.fn()} token="" userName="GHOST" locations={[]} socketRef={makeSocketRef()} syncRhombusToDB={vi.fn()} view="list" activeBattleMapData={null} measureMode={false} setMeasureMode={vi.fn()} isSheetOpen={false} setIsSheetOpen={vi.fn()} gameSystem={gameSystem} />
      );
      expect(screen.getByText('CHARACTER_SHEET')).toBeInTheDocument();
      expect(screen.queryByText(/TOKEN_NAME|TOKEN_NOTES|MAX HEALTH|ARMOR|MELEE|RANGED|SAVE_STATS/)).not.toBeInTheDocument();
      // The token's color alone.
      expect([...container.querySelectorAll('input')].map((i) => i.type)).toEqual(['color']);
      unmount();
    }
  });

  it('shows CLICK MAP TO PLACE label when rhombus is in active/scanning state', () => {
    render(
      <CharacterControlsMenu rhombusState={{ ...baseRhombus, active: true }} setRhombusState={vi.fn()} selectedLocation={null} setSelectedLocation={vi.fn()} refreshLocations={vi.fn()} token="" userName="GHOST" locations={[]} socketRef={makeSocketRef()} syncRhombusToDB={vi.fn()} view="list" activeBattleMapData={null} measureMode={false} setMeasureMode={vi.fn()} />
    );
    expect(screen.getByText('CLICK MAP TO PLACE')).toBeInTheDocument();
    expect(screen.getByText('place user token')).toBeInTheDocument();
  });

  it('shows PLACE_MY_TOKEN when inactive and no deployed rhombus', () => {
    render(
      <CharacterControlsMenu rhombusState={baseRhombus} setRhombusState={vi.fn()} selectedLocation={null} setSelectedLocation={vi.fn()} refreshLocations={vi.fn()} token="" userName="GHOST" locations={[]} socketRef={makeSocketRef()} syncRhombusToDB={vi.fn()} view="list" activeBattleMapData={null} measureMode={false} setMeasureMode={vi.fn()} />
    );
    expect(screen.getByText('PLACE_MY_TOKEN')).toBeInTheDocument();
  });
});

// ─── Attack result banner (hit/miss message) ──────────────────────────────────
// Tested via DiceMenu since that's where the banner renders in the sidebar.
// The banner must not expose the target's AC — only the roll value.

describe('Attack result banner AC visibility', () => {
  it('admin pending banner shows AC; non-admin does not', () => {
    const pending = { targetId: 1, targetName: 'TARGET', attackType: 'melee' as const, ac: 18 };

    // Admin sees AC
    const { unmount } = render(<DiceMenu userName="GHOST" token="admin-token" socketRef={makeSocketRef()} rhombusState={{ color: '#0f0' }} setIsDiceTrayOpen={vi.fn()} setNotification={vi.fn()} attackPending={pending} />);
    expect(screen.getByText(/AC 18/)).toBeInTheDocument();
    expect(screen.queryByText(/rolled/)).toBeNull();
    unmount();

    // Non-admin does not see AC
    render(<DiceMenu userName="GHOST" socketRef={makeSocketRef()} rhombusState={{ color: '#0f0' }} setIsDiceTrayOpen={vi.fn()} setNotification={vi.fn()} attackPending={pending} />);
    expect(screen.queryByText(/AC 18/)).toBeNull();
    expect(screen.queryByText(/rolled/)).toBeNull();
  });
});

/**
 * Rail button labels.
 *
 * They were `title` attributes, which browsers only show once the pointer has *rested* — so
 * the label arrived a beat late, and never at all if you kept moving. The rail draws its own
 * on hover instead, positioned from the button and portalled clear of `.rail-center`, which
 * sets `overflow: hidden` and would clip anything drawn beside a button.
 *
 * Checked against the source rather than a render, deliberately: several rail buttons only
 * appear for an admin or in a particular view, so a render test would pass while missing the
 * very ones most likely to be forgotten. A button with no label is an icon nobody can
 * identify, and nothing else in the suite would catch it.
 */
describe('the icon rail labels every button', () => {
  // From the project root: `import.meta.url` is not a file URL under the test runner.
  const source = readFileSync(resolve(process.cwd(), 'src/components/Sidebar.tsx'), 'utf8');
  const lines = source.split('\n');

  /**
   * Each rail button, however many lines its JSX is spread over.
   *
   * Cut at `</button` rather than at the first `>`: an `onClick` arrow function contains
   * one, so splitting on it truncates the tag before the attributes we are checking for.
   */
  const railButtons = lines
    .map((ln, i) => (ln.includes('rail-btn')
      ? lines.slice(i, i + 14).join('\n').split('</button')[0]
      : null))
    .filter((tag): tag is string => tag !== null);

  it('finds the rail buttons at all, so an empty pass means something', () => {
    expect(railButtons.length).toBeGreaterThan(10);
  });

  it('gives every one a label and an accessible name', () => {
    expect(railButtons.filter(tag => !tag.includes('data-tip='))).toEqual([]);
    expect(railButtons.filter(tag => !tag.includes('aria-label='))).toEqual([]);
  });

  it('leaves none of them on the native tooltip, which is the slow one', () => {
    expect(railButtons.filter(tag => tag.includes('title='))).toEqual([]);
  });
});

describe('the guided new character (7c2)', () => {
  it('CHARACTER_SHEET blinks only while a new character waits', () => {
    const props = {
      rhombusState: { color: '#0f0' }, setRhombusState: vi.fn(), setSelectedLocation: vi.fn(), refreshLocations: vi.fn(), token: '', writeToken: '',
      userName: 'WREN', locations: [], socketRef: { current: null }, syncRhombusToDB: vi.fn(), view: 'city', measureMode: false, setMeasureMode: vi.fn(),
      isSheetOpen: false, setIsSheetOpen: vi.fn(), gameSystem: 'generic',
    } as unknown as React.ComponentProps<typeof CharacterControlsMenu>;
    const { rerender } = render(<CharacterControlsMenu {...props} />);
    const sheet = () => screen.getByRole('button', { name: 'CHARACTER_SHEET' });
    expect(sheet().classList.contains('unread-flash')).toBe(false);
    rerender(<CharacterControlsMenu {...props} newCharacterWaiting />);
    expect(sheet().classList.contains('unread-flash')).toBe(true);
  });
});
