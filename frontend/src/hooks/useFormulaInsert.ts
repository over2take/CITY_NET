import { useLayoutEffect, useRef, useState } from 'react';
import type { Definition } from '../sheets/systemsApi';
import { formulaList, withFormula, withCondition, partOf, insertToken, type ConditionPart } from '../sheets/statsRules';

/** Which box of a formula: its text, or one of a condition's IF, THEN and ELSE (5b6a). */
export type FormulaBox = 'formula' | ConditionPart;

/**
 * INSERT for formulas (4b2d, shared 5a3b2): where the cursor last was in which formula's box, and a
 * name put there with the cursor after it (inside a table's or function's parentheses). FORMULAS
 * and the graph view's node panel both use it, so a name inserted either way is the same edit.
 */
export function useFormulaInsert(definition: Definition, edit: (next: Definition) => void) {
  const [cursor, setCursor] = useState<{ id: string; box: FormulaBox; at: number } | null>(null);
  const inputs = useRef<Record<string, HTMLInputElement | null>>({});
  // Where the cursor goes once a name is in (2026-12-18): placed as soon as the new text is drawn, before anything else can happen. Placed
  // a frame later, a slow machine let the browser's cursor at the end of the new text be taken for where the next name went.
  const placing = useRef<{ key: string; at: number } | null>(null);
  useLayoutEffect(() => {
    const p = placing.current;
    if (!p) return;
    placing.current = null;
    const el = inputs.current[p.key];
    if (el) { el.setSelectionRange(p.at, p.at); el.focus(); }
  });
  const insert = (token: string) => {
    if (!cursor) return;
    const f = formulaList(definition).find((x) => x.id === cursor.id);
    if (!f) return;
    const { box } = cursor;
    const next = insertToken(box === 'formula' ? f.formula ?? '' : partOf(f, box), cursor.at, token);
    edit(box === 'formula' ? withFormula(definition, f.id, { formula: next.text }) : withCondition(definition, f.id, { [box]: next.text }));
    setCursor({ id: f.id, box, at: next.cursor });
    placing.current = { key: `${f.id}:${box}`, at: next.cursor };
  };
  return {
    active: !!cursor,
    insert,
    /** For a formula's text box (or a condition's IF, THEN or ELSE): where its input is, and where its cursor goes. */
    bind: (id: string, box: FormulaBox = 'formula') => ({
      inputRef: (el: HTMLInputElement | null) => { inputs.current[`${id}:${box}`] = el; },
      onCursor: (at: number) => setCursor({ id, box, at }),
    }),
  };
}
