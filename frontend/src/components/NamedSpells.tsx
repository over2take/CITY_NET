import React from 'react';
import { NamedPicks } from './NamedPicks';
import type { Definition } from '../sheets/systemsApi';
import { namedOn, spellsToName, withNamed, LEARN_LIMITS, type LearnsSpells } from '../sheets/learnsSpells';

// The spells a feature names (approved mockup docs/mockups/features-and-dice.html, part 4, 2026-12-28), for THESE SPELLS and MORE TO PICK FROM:
// each with its ×, and + SPELL, which finds one of the game's by its name. What it reads and writes is sheets/learnsSpells.ts.

export const NamedSpells = ({ definition, learns, onChange, input }: { definition: Definition; learns: LearnsSpells; onChange: (learns: LearnsSpells) => void; input: React.CSSProperties }) => (
  <NamedPicks one="spell" label="Spells" named={namedOn(definition, learns)} most={LEARN_LIMITS.named} found={(find) => spellsToName(definition, learns, find)} input={input}
    onName={(id) => onChange(withNamed(learns, id, true))} onDrop={(id) => onChange(withNamed(learns, id, false))} />
);
