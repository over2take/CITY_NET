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
