import React from 'react';
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup, within, fireEvent, waitFor } from '@testing-library/react';
import { createRequire } from 'module';

// The players' tray, stood in for: its lines, each HEALING with the real HEAL ▾ picker on the page's pretend socket. The tray itself is
// the browser journey's (builder-try-magic).
vi.mock('../DiceTray', async () => {
  const R = await import('react');
  const { HealTo } = await import('../HealTo');
  const { healOf, withHealNews } = await import('../../sheets/healTo');
  type Row = { historyString: string };
  return {
    DiceTrayWindow: ({ socketRef, healTargets = [], gm = false }: { socketRef: { current: { on: (e: string, f: (x: never) => void) => void; off: (e: string, f: (x: never) => void) => void } }; healTargets?: never[]; gm?: boolean }) => {
      const [rows, setRows] = R.useState<Row[]>([]);
      const [open, setOpen] = R.useState<number | null>(null);
      R.useEffect(() => {
        const s = socketRef.current;
        const on = { diceRollHistory: (r: Row[]) => setRows(r), diceRollBroadcast: (r: Row) => setRows((l) => [...l, r]), rollHealed: (n: never) => setRows((l) => withHealNews(l, n)) };
        for (const [e, f] of Object.entries(on)) s.on(e, f as never);
        return () => { for (const [e, f] of Object.entries(on)) s.off(e, f as never); };
      }, [socketRef]);
      return R.createElement('div', { 'data-testid': 'try-tray' }, ...rows.map((r, i) => {
        const heal = healOf(r);
        return R.createElement('div', { key: i, role: 'listitem' }, r.historyString, heal && R.createElement(HealTo, {
          heal, targets: healTargets, socketRef: socketRef as never, gm, open: open === heal.rollId, onOpen: () => setOpen(heal.rollId), onClose: () => setOpen(null) }));
      }));
    },
  };
});

import { TryItPage } from '../TryItPage';
import type { Definition, systemsApi } from '../../sheets/systemsApi';
import { tierList } from '../../sheets/npcs';

// Magic on TRY IT (approved mockup docs/mockups/try-it-magic.html, 2026-12-16, all A): CAST on the sheet, a HEALING sent from the tray to
// the character, ALLIES TO HEAL and, AS THE GM, the NPC; REFILL POOLS. Every answer from the server's own code, every die its highest.

const req = createRequire(import.meta.url);
const { effectiveSheet, starterSheet, fieldsOf } = req('../../../../backend/systemBuilder/sheet.js');
const { tryHealth } = req('../../../../backend/systemBuilder/tryHealth.js');
const { npcSheetOf } = req('../../../../backend/systemBuilder/npc.js');
const { rollTier } = req('../../../../backend/systemBuilder/tierRolls.js');
const { trySheet } = req('../../../../backend/systemBuilder/trySheet.js');
const { renderOf } = req('../../../../backend/systemBuilder/runtime.js');
const { withImprovements } = req('../../../../backend/systemBuilder/improvements.js');
const { previewDerived } = req('../../../../backend/systemBuilder/derived.js');
afterEach(cleanup);

const SPELLS = [
  { id: 'mend', label: 'Mend', type: 'spells', heals: 'one', values: { level: 1, healing: '1d4 + 1' } },
  { id: 'circle', label: 'Circle', type: 'spells', heals: 'each', values: { level: 1, healing: '1d4' } },
  { id: 'grace', label: 'Grace', type: 'spells', heals: 'split', values: { level: 1, healing: '2d6' } },
  { id: 'dart', label: 'Dart', type: 'spells', values: { level: 1, hit: '1d20', damage: '1d6' } },
  { id: 'gale', label: 'Gale', type: 'spells', values: { level: 1, damage: '1d4' } },
];
const GAME = (defense = 10, more: object = {}) => ({
  format: 1, name: 'Braid', core: { health: { model: 'pool' } }, damage: { apply: 'auto' }, npc: { tiers: [{ id: 'brute', label: 'BRUTE', hp: 18, defense }] },
  stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'wits', label: 'Wits' }] }],
  choices: [{ id: 'classes', one: 'Class', many: 'Classes', levelled: true, options: [{ id: 'mage', label: 'Mage', features: [{ id: 'arcana', label: 'Arcana', pool: { name: 'SLOTS', shape: 'level', levels: { 1: '3' }, refill: { rests: ['long_rest'] } } }] }] }],
  items: { types: [{ id: 'spells', label: 'SPELLS', one: 'Spell', cast: 'pools', columns: [{ id: 'level', label: 'LEVEL', kind: 'number' }, { id: 'hit', label: 'HIT', kind: 'dice' }, { id: 'damage', label: 'DAMAGE', kind: 'damage' }, { id: 'healing', label: 'HEALING', kind: 'heal' }] }], list: SPELLS },
  ...more,
}) as unknown as Definition;
const api = () => ({
  previewSheet: vi.fn(async (def: Definition) => ({ ok: true, value: { sheet: effectiveSheet(def), starter: starterSheet(def) } })),
  previewValues: vi.fn(async (def: Definition) => ({ ok: true, value: previewDerived({ lookups: def.lookups, derived: def.derived }, (def.samples ?? {}) as object) })),
  previewRender: vi.fn(async (def: Definition) => ({ ok: true, value: { render: renderOf('sys_0000000000000000', withImprovements(def)) } })),
  trySheet: vi.fn(async (def: Definition, state: { gm?: boolean; action: { act: string } } & object) => {
    const r = trySheet(def, { ...state, gm: state.gm === true }, { rng: () => 0.999999 });
    return r.ok || r.ask ? { ok: true, value: r } : { ok: false, error: r.error, status: 400 };
  }),
  tryHealth: vi.fn(async (def: Definition, state: object) => ({ ok: true, value: tryHealth(def, state) })),
  tryTier: vi.fn(async (def: Definition, tier: string, level: number) => {
    const fields = new Map(fieldsOf(npcSheetOf(def)).map((f: { id: string }) => [f.id, f]));
    return { ok: true, value: rollTier(tierList(def).find((x) => x.id === tier)!, level, fields, { hp: 9999, defense: 99 }) };
  }),
});
const region = (name: string) => within(screen.getByRole('region', { name }));
const character = () => region('Made-up character');
const log = () => screen.getByTestId('try-log').textContent ?? '';
const lines = () => screen.getAllByRole('listitem');
/** A Mage with every spell, on ACTIONS. */
const mage = async (def: Definition = GAME()) => {
  const server = api();
  render(<TryItPage definition={def} api={server as unknown as ReturnType<typeof systemsApi>} />);
  fireEvent.click(await character().findByRole('button', { name: 'CHARACTER' }));
  fireEvent.click(await within(await character().findByRole('group', { name: 'Pick a Class' })).findByRole('button', { name: /MAGE/ }));
  await waitFor(() => expect(server.trySheet.mock.calls.some((c) => c[1].action.act === 'choices')).toBe(true));
  fireEvent.click(await region('The GM\'s hand').findByRole('button', { name: 'ADD EVERY ITEM' }));
  await waitFor(() => expect(log()).toContain('GAVE EVERY ITEM'));
  fireEvent.click(character().getByRole('button', { name: 'ACTIONS', exact: true } as never));
  await character().findByRole('group', { name: 'SLOTS pool' });
  return server;
};
const cast = async (id: string) => {
  const had = screen.queryAllByRole('listitem').length;
  fireEvent.click(character().getByRole('button', { name: new RegExp(`^CAST ${id}`, 'i') }));
  const pays = character().queryByRole('button', { name: /SLOTS · 1ST/ });
  if (pays) fireEvent.click(pays);
  await waitFor(() => expect(lines().length).toBeGreaterThan(had));
};
const picker = async (what: string) => {
  fireEvent.click(await screen.findByRole('button', { name: `Heal with ${what}` }));
  const group = within(screen.getByRole('group', { name: new RegExp(`^HEAL WITH ${what}`, 'i') }));
  await group.findByText('ALLY 1');
  return group;
};
const ally = (n: number) => (region('Allies to heal').getByRole('spinbutton', { name: `ALLY ${n} health` }) as HTMLInputElement).value;

describe('healing on TRY IT', () => {
  it('SPLIT between two allies, one back up; what is left kept; the log says each', async () => {
    await mage();
    await cast('Grace');
    const p = await picker('Grace');
    expect(p.getAllByRole('checkbox').map((c) => c.getAttribute('aria-label'))).toEqual(['SAMPLE CHARACTER', 'ALLY 1', 'ALLY 2']);
    fireEvent.click(p.getByRole('checkbox', { name: 'ALLY 1' }));
    fireEvent.change(p.getByLabelText('How much to ALLY 1'), { target: { value: '4' } });
    fireEvent.click(p.getByRole('checkbox', { name: 'ALLY 2' }));
    fireEvent.change(p.getByLabelText('How much to ALLY 2'), { target: { value: '5' } });
    fireEvent.click(p.getByRole('button', { name: 'HEAL', exact: true } as never));
    await waitFor(() => expect([ally(1), ally(2)]).toEqual(['10', '5']));
    expect(log()).toContain('SAMPLE CHARACTER · Grace → ALLY 1 · HEALS 4 · 10 / 20');
    expect(log()).toContain('SAMPLE CHARACTER · Grace → ALLY 2 · HEALS 5 · BACK UP · 5 / 18');
    expect(screen.getByTestId('heal-left').textContent).toBe('3 OF 12 LEFT');
    // RESET TO THE SAMPLE: the allies as they began.
    fireEvent.click(screen.getByRole('button', { name: 'RESET TO THE SAMPLE' }));
    expect([ally(1), ally(2)]).toEqual(['6', '0']);
  });

  it('ONE on the character moves its HEALTH, said once; then it is spent', async () => {
    const server = await mage();
    fireEvent.change(region('Health').getByLabelText('Amount'), { target: { value: '8' } });
    fireEvent.click(region('Health').getByRole('button', { name: 'DAMAGE' }));
    await waitFor(() => expect(region('Health').getByText(/^2 \/ 10/)).toBeTruthy());
    await cast('Mend');
    const p = await picker('Mend');
    fireEvent.click(p.getByRole('radio', { name: 'SAMPLE CHARACTER' }));
    fireEvent.click(p.getByRole('button', { name: 'HEAL', exact: true } as never));
    await waitFor(() => expect(region('Health').getByText(/^7 \/ 10/)).toBeTruthy());
    expect(log()).toContain('SAMPLE CHARACTER · Mend → SAMPLE CHARACTER · HEALS 5 · 7 / 10');
    expect(log()).not.toContain('HEAL 5 →');
    expect(screen.queryByRole('button', { name: 'Heal with Mend' })).toBeNull();
    expect(server.tryHealth.mock.calls.at(-1)![1]).toMatchObject({ action: { kind: 'heal', amount: 5 } });
  });

  it('AS THE GM the NPC to fight can be healed, and a new one is a new one; an ally\'s health typed', async () => {
    await mage();
    fireEvent.click(region('An NPC to fight').getByRole('button', { name: 'MAKE AN NPC' }));
    await region('An NPC to fight').findByRole('group', { name: 'As a target' });
    await cast('Circle');
    let p = await picker('Circle');
    expect(p.queryByRole('checkbox', { name: 'BRUTE' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'AS THE GM' }));
    fireEvent.change(region('Allies to heal').getByRole('spinbutton', { name: 'ALLY 1 health' }), { target: { value: '19' } });
    fireEvent.click(await p.findByRole('checkbox', { name: 'BRUTE' }));
    fireEvent.click(p.getByRole('checkbox', { name: 'ALLY 1' }));
    fireEvent.click(p.getByRole('button', { name: 'HEAL', exact: true } as never));
    await waitFor(() => expect(log()).toContain('→ BRUTE · HEALS 0 · 18 / 18'));
    expect(log()).toContain('→ ALLY 1 · HEALS 1 · 20 / 20');
    p = await picker('Circle');
    expect((p.getByRole('checkbox', { name: 'BRUTE' }) as HTMLInputElement).disabled).toBe(true);
    fireEvent.click(region('An NPC to fight').getByRole('button', { name: 'ROLL AGAIN' }));
    await waitFor(() => expect((p.getByRole('checkbox', { name: 'BRUTE' }) as HTMLInputElement).disabled).toBe(false));
  });

  it('no ALLIES TO HEAL and no REFILL POOLS in a draft with nothing for them', async () => {
    render(<TryItPage definition={{ ...GAME(), choices: [], items: { types: [], list: [] } } as unknown as Definition} api={api() as unknown as ReturnType<typeof systemsApi>} />);
    await region('Health').findByRole('button', { name: 'DAMAGE' });
    expect(screen.queryByRole('region', { name: 'Allies to heal' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'REFILL POOLS' })).toBeNull();
  });
});

describe('casting on TRY IT', () => {
  it('CAST pays its slot and says it; none left is refused; REFILL POOLS fills it', async () => {
    const server = await mage();
    for (let i = 0; i < 3; i += 1) await cast('Mend');
    const pools = () => (server.trySheet.mock.calls.at(-1)![1] as unknown as { sheet: Record<string, unknown> }).sheet._pools;
    expect(lines()[0].textContent).toContain('Sample character cast MEND · SLOTS at 1st level');
    fireEvent.click(region('The GM\'s hand').getByRole('button', { name: 'REFILL POOLS' }));
    await waitFor(() => expect(log()).toContain('REFILLED THE CASTING POOLS'));
    expect(server.trySheet.mock.calls.at(-1)![1]).toMatchObject({ action: { act: 'refill' }, gm: true });
    expect(pools()).toEqual({ arcana: { 1: 3 } });
    await cast('Mend');
    expect(lines().filter((l) => l.textContent?.includes('cast MEND'))).toHaveLength(4);
  });

  const acts = (server: Awaited<ReturnType<typeof mage>>) => server.trySheet.mock.calls.map((c) => c[1].action as { act: string; column?: string }).filter((a) => ['cast', 'gear', 'strike'].includes(a.act)).map((a) => a.column ?? a.act);
  const aim = async () => {
    fireEvent.click(region('An NPC to fight').getByRole('button', { name: 'MAKE AN NPC' }));
    fireEvent.click(await region('An NPC to fight').findByRole('button', { name: 'ATTACK IT' }));
  };

  it('at ATTACK IT: a HIT takes its DAMAGE to the NPC', async () => {
    const server = await mage();
    await aim();
    await cast('Dart');
    await waitFor(() => expect(screen.getByTestId('try-target-hp').textContent).toBe('12/18'));
    expect(acts(server)).toEqual(['cast', 'hit', 'damage', 'strike']);
  });

  it('a HIT that misses stops there', async () => {
    const server = await mage(GAME(30));
    await aim();
    await cast('Dart');
    await waitFor(() => expect(log()).toContain('MISS'));
    await new Promise((r) => { setTimeout(r, 50); });
    expect(acts(server)).toEqual(['cast', 'hit']);
  });

  it('a spell with no HIT goes straight to it; not aimed, both roll and nobody takes it', async () => {
    const server = await mage(GAME(30));
    await aim();
    await cast('Gale');
    await waitFor(() => expect(screen.getByTestId('try-target-hp').textContent).toBe('14/18'));
    await cast('Dart');
    await waitFor(() => expect(acts(server)).toEqual(['cast', 'damage', 'strike', 'cast', 'hit', 'damage']));
    expect(screen.getByTestId('try-target-hp').textContent).toBe('14/18');
  });
});
