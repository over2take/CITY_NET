import { describe, it, expect, afterEach } from 'vitest';
import { createRequire } from 'module';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { SheetPreview } from '../SheetPreview';
import type { Definition } from '../../sheets/systemsApi';
import type { CustomRenderSheet } from '../../sheets/customTemplates';

/** The builder's sheet preview keeps up with the sheet (AGENTS.md, 2026-12-22): gear on it says what the game's sheet says. */
const { renderOf } = createRequire(import.meta.url)('../../../../backend/systemBuilder/runtime.js');

afterEach(cleanup);

describe('gear on the preview', () => {
  it('its lines on ACTIONS say MELEE or RANGED, from the draft', () => {
    const definition = { format: 1, name: 'Seen', stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'might', label: 'Might' }] }],
      items: { types: [{ id: 'blades', label: 'BLADES', one: 'Blade', on_sheet: 'equipped', columns: [{ id: 'hit', label: 'HIT', kind: 'dice' }] }],
        list: [{ id: 'saber', label: 'Saber', type: 'blades', values: { hit: '1d20' } }, { id: 'knife', label: 'Knife', type: 'blades', attacks: 'ranged', values: { hit: '1d20' } }] } } as unknown as Definition;
    const drawn = renderOf('sys_0000000000000000', definition);
    const inventory = JSON.stringify(['Saber', 'Knife'].map((name) => ({ name, qty: 1, enc: '', bundled: false, carry: 'readied', location: '' })));
    render(<SheetPreview definition={definition} sheet={drawn.sheet as CustomRenderSheet} render={drawn} values={{ inventory } as unknown as Record<string, number>} />);
    fireEvent.click(screen.getByRole('button', { name: 'ACTIONS' }));
    expect(screen.getAllByRole('note', { name: / is (melee|ranged)$/ }).map((n) => n.getAttribute('aria-label'))).toEqual(['Saber is melee', 'Knife is ranged']);
  });
});

describe('the armor class on the preview (2026-12-22)', () => {
  const show = (fields: object[]) => {
    const definition = { format: 1, name: 'Seen', core: { health: { model: 'pool' } }, sheet: { tabs: ['STATS'], header: { nameField: 'name' },
      sections: [{ id: 's', label: 'S', layout: 'list', tab: 'STATS', fields: [{ id: 'name', label: 'Name', type: 'text' }, ...fields] }] } } as unknown as Definition;
    const drawn = renderOf('sys_0000000000000000', definition);
    render(<SheetPreview definition={definition} sheet={drawn.sheet as CustomRenderSheet} render={drawn} values={{}} />);
  };
  const type = (name: string, value: string) => {
    fireEvent.change(screen.getByRole('spinbutton', { name }), { target: { value } });
    fireEvent.keyDown(screen.getByRole('spinbutton', { name }), { key: 'Enter' });
  };

  it('typed in the box and kept on the preview', async () => {
    show([]);
    fireEvent.click(screen.getByRole('button', { name: 'AC 10' }));
    fireEvent.change(screen.getByRole('spinbutton', { name: 'RANGED AC' }), { target: { value: '9' } });
    type('AC', '15');
    expect(await screen.findByRole('button', { name: 'AC 15, RANGED AC 9' })).toBeTruthy();
  });

  it('with a field linked to it, the field follows the box and the box the field, one number again', async () => {
    show([{ id: 'guard', label: 'Guard', type: 'number', source: 'token_ac' }]);
    fireEvent.click(screen.getByRole('button', { name: 'GUARD 10' }));
    fireEvent.change(screen.getByRole('spinbutton', { name: 'RANGED GUARD' }), { target: { value: '9' } });
    fireEvent.change(screen.getByRole('spinbutton', { name: 'GUARD' }), { target: { value: '15' } });
    fireEvent.keyDown(screen.getByRole('spinbutton', { name: 'GUARD' }), { key: 'Enter' });
    expect(await screen.findByRole('button', { name: 'GUARD 15, RANGED GUARD 9' })).toBeTruthy();
    const field = screen.getByLabelText('Guard') as HTMLInputElement;
    expect(field.value).toBe('15');
    fireEvent.change(field, { target: { value: '12' } });
    fireEvent.blur(field);
    expect(await screen.findByRole('button', { name: 'GUARD 12' })).toBeTruthy();
  });
});
