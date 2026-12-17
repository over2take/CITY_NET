import React, { useEffect } from 'react';
import { fireEvent, screen } from '@testing-library/react';
import { SheetRenderer } from '../../SheetRenderer';
import type { SheetTemplate } from '../../../sheets/types';
import type { ItemsShown } from '../../../sheets/gearItems';

/** A sheet of `itemsShown` open at ACTIONS, where its spells are since 2026-12-17: for the tests of casting and the book, once on GEAR. */
export function OnActions({ itemsShown, rests = [], ...props }: { itemsShown: ItemsShown; rests?: { id: string; name: string }[] } & Omit<React.ComponentProps<typeof SheetRenderer>, 'template'>) {
  const template = { id: 'sys_0123456789abcdef', name: 'Acts', tabs: ['STATS', 'GEAR'], opens: 'STATS', header: { nameField: 'name' }, actions: { kinds: [], moves: [] }, items: itemsShown,
    resting: { finish: 'sheet', rests: rests.map((r) => ({ ...r, spends: false })) },
    sections: [{ id: 'abilities', label: 'ABILITIES', layout: 'grid', tab: 'STATS', fields: [] }, { id: 'inventory', label: 'INVENTORY', layout: 'inventory', tab: 'GEAR', fields: [] }] } as unknown as SheetTemplate;
  useEffect(() => { fireEvent.click(screen.getByRole('button', { name: 'ACTIONS' })); }, []);
  return <SheetRenderer template={template} {...props} />;
}
