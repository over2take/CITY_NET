import { armorTag } from '../sheets/armorTakes';
import type { LineColumns } from '../sheets/gearTypes';

/** HALVES ARMOR or IGNORES ARMOR by a weapon's name (approved mockup docs/mockups/armor.html, 2026-12-29); nothing where armor counts in full. */
export function ArmorTag({ columns, of }: { columns: LineColumns; of: string }) {
  const tag = armorTag(columns);
  return tag && (
    <span role="note" aria-label={`${of} ${tag.text.toLowerCase()}`} title={tag.says}
      style={{ fontSize: '0.5rem', letterSpacing: '1px', border: '1px solid currentColor', color: 'var(--cyan)', padding: '0 4px', lineHeight: 1.5, whiteSpace: 'nowrap' }}>{tag.text}</span>
  );
}
