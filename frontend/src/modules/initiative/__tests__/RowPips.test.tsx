import React from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { RowPips } from '../components/RowPips';
import { InitiativeCombatantRow } from '../components/InitiativeCombatantRow';

/** THIS TURN on a tracker row (2026-12-17): a small square for each action left, its kind's color and first letter, hollow once used; read only. */
afterEach(cleanup);

const KINDS = [{ id: 'action', label: 'Action', color: '#ffcc00' }, { id: 'bonus', label: 'Bonus Action', color: '#33bbff' }];

describe('RowPips', () => {
  it('a square for each, in order, used ones hollow; said in words for a screen reader and on hover', () => {
    render(<RowPips name="KES" kinds={KINDS} pips={[{ kind: 'action', max: 1, spent: 1 }, { kind: 'bonus', max: 2, spent: 0 }]} />);
    const pips = screen.getByRole('img', { name: 'KES this turn: ACTION 0 of 1, BONUS ACTION 2 of 2 left' });
    const squares = [...pips.querySelectorAll('span')];
    expect(squares.map((s) => [s.textContent, s.style.background])).toEqual([['A', 'none'], ['B', 'rgb(51, 187, 255)'], ['B', 'rgb(51, 187, 255)']]);
    expect(pips.title).toBe('This turn: ACTION 0 of 1, BONUS ACTION 2 of 2 left');
    // Nothing to press here: the sheet ticks them.
    expect(pips.querySelector('button')).toBeNull();
  });

  it('a stopped kind crossed out, said so (2026-12-17)', () => {
    render(<RowPips name="KES" kinds={KINDS} pips={[{ kind: 'action', max: 1, spent: 0, stopped: true }, { kind: 'bonus', max: 1, spent: 0 }]} />);
    const pips = screen.getByRole('img', { name: 'KES this turn: ACTION stopped, BONUS ACTION 1 of 1 left' });
    expect([...pips.querySelectorAll('span')].map((s) => s.style.background.startsWith('linear-gradient'))).toEqual([true, false]);
  });

  it('nothing for a kind the game no longer has, or none at all', () => {
    const { container } = render(<RowPips name="KES" kinds={KINDS} pips={[{ kind: 'gone', max: 1, spent: 0 }, { kind: 'action', max: 0, spent: 0 }]} />);
    expect(container.innerHTML).toBe('');
  });

  it('on a combatant\'s row beside their name, from the tracker\'s pips by their id; a row with none, none', () => {
    const row = (id: string) => (
      <InitiativeCombatantRow combatant={{ id, name: 'Kes', score: 12 } as never} index={0} isActive={false} isAdmin={false} onRemove={() => {}} onDragStart={() => {}} onDragOver={() => {}} onDrop={() => {}}
        pips={{ sceneKey: 'main', kinds: KINDS, rows: { 'player:kes': [{ kind: 'action', max: 1, spent: 0 }], 'player:mo': [{ kind: 'bonus', max: 2, spent: 2 }] } }} />
    );
    render(<>{row('player:kes')}{row('player:vex')}{row('player:mo')}</>);
    expect(screen.getAllByRole('img', { name: /this turn/ }).map((p) => p.getAttribute('aria-label'))).toEqual(['KES this turn: ACTION 1 of 1 left', 'KES this turn: BONUS ACTION 0 of 2 left']);
  });
});
