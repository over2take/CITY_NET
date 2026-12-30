import React, { useState, useEffect } from 'react';
import { OVERDRAFT_RULE } from '../data/shopRules';
import { useWords, type WordLookup } from '../sheets/words';
import { useParts, partOn, type PartLookup } from '../sheets/parts';
import { currenciesFor } from '../sheets/currencies';
import { isCustomSystem, customTemplate } from '../sheets/customTemplates';
import { switchRules, choiceRules, builtInChoiceRules } from '../sheets/tableSwitches';
import { useHouseRules, changedRules } from '../sheets/houseRules';
import { systemsApi } from '../sheets/systemsApi';
import { shortfallRule } from '../sheets/moneyText';
import { saveSetting } from '../utils/saveSetting';
import { GameFolder } from './GameFolder';
import { MenuRow, OnOffChoice } from './CityMenuRow';

interface HouseRuleDef {
  settingKey: string;
  label: string;
  /** What the ? beside it says. */
  title: string;
  /** Rules that are ON when the key is absent (e.g. cwn_trauma). */
  defaultOn?: boolean;
}

/**
 * Where BUY ON CREDIT is hidden because the system has currencies of its own
 * (3c2b5, mockup approved 2026-10-02): what each currency does when a player is short of it, read
 * only, so a GM can see why a cart was refused. Set in the system, not here. Nothing otherwise.
 */
function ShortfallNote({ system }: { system: string }) {
  const currencies = currenciesFor(system);
  const word = useWords(system);
  if (!currencies.length || !partOn(system, 'bank')) return null;
  return (
    <div data-testid="shortfall-note" style={{ border: '1px dashed var(--dark-green)', padding: '5px 6px', fontSize: '0.6rem', display: 'flex', flexDirection: 'column', gap: '2px' }}>
      <span style={{ letterSpacing: '1px' }}>SHORT AT THE {word('shop', 'singular', 'SHOP').toUpperCase()}</span>
      <span style={{ opacity: 0.7 }}>Each currency decides, set in the system:</span>
      {currencies.map((c) => (
        <span key={c.id} style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
          <span>{c.name.toUpperCase()}</span><span style={{ opacity: 0.8 }}>{shortfallRule(c)}</span>
        </span>
      ))}
    </div>
  );
}

/**
 * The house rules every system has. A function of the system's words (the first names initiative)
 * and its parts: each leaves with the part it is about, initiative (3b6a) or the bank (3b2b).
 */
const globalHouseRules = (word: WordLookup, on: PartLookup, ownCurrencies = false): HouseRuleDef[] => [
  {
    settingKey: 'initiative_follows_building',
    label: `${word('initiative', 'singular', 'INITIATIVE').toUpperCase()} FOLLOWS BUILDING`,
    title: `When enabled, all floors of the same building share a single ${word('initiative', 'singular', 'initiative')} tracker. Players moving between floors stay in the same combat order. Each building and the city map still have their own separate ${word('initiative', 'plural', 'initiatives')}.`,
  },
  {
    // Universal rather than per-system: every built-in ruleset has money, and whether
    // you can spend what you have not got is a table decision, not a ruleset one.
    settingKey: OVERDRAFT_RULE,
    label: 'BUY ON CREDIT',
    title: "House rule: a player who cannot afford something in a shop is asked how to cover it - take the shortfall as debt, or let the balance go negative - instead of being refused. Off by default, which refuses the purchase. What happens to someone carrying a negative balance is yours to decide; the app records the hole, it does not collect on it.",
  },
  // A system with currencies of its own decides a shortfall per currency, by each one's own
  // switches (decided with the user, 2026-10-02): the table-wide rule would only contradict them.
].filter((rule) => (rule.settingKey !== OVERDRAFT_RULE || (on('bank') && !ownCurrencies))
  && (rule.settingKey !== 'initiative_follows_building' || on('initiative')));

const CPR_HOUSE_RULES: HouseRuleDef[] = [
  {
    settingKey: 'cpr_exploding_initiative',
    label: 'EXPLODING INITIATIVE DIE',
    title: 'House rule: rolling a 10 on the initiative d10 adds 10 to the score and triggers another d10 roll, which is also added. Keeps exploding on consecutive 10s. Off by default (RAW: single d10, no explosion).',
  },
  {
    settingKey: 'melee_dv_take10',
    label: 'MELEE_DV TAKE-10',
    title: 'Melee DV stamped at sheet generation/attach: default is 6 + DEX + Evasion (average of the opposed Evasion roll); take-10 uses 10 + DEX + Evasion for a harder melee defense. Existing tokens are not changed.',
  },
  {
    settingKey: 'luck_negates_fumble',
    label: 'LUCK BONUS ALSO NEGATES NAT-1',
    title: 'House rule: any LUCK spent as a roll bonus also negates a natural-1 critical fumble. Off = RAW: only the dedicated 1-LUCK fumble shield negates. Players always have the shield option either way.',
  },
];

const CWN_HOUSE_RULES: HouseRuleDef[] = [
  {
    settingKey: 'cwn_individual_initiative',
    label: 'INDIVIDUAL INITIATIVE',
    title: 'House rule: each combatant rolls their own 1d8 + DEX mod and acts in individual order. RAW: the whole party rolls once using the best DEX mod, acting as one side against the NPC side.',
  },
  {
    settingKey: 'cwn_trauma',
    label: 'GRITTY COMBAT',
    title: 'Gritty Combat: on a hit, roll the weapon\'s trauma die — if it meets the target\'s Trauma Target the damage is multiplied. Also enables the Major Injury flow when a traumatic hit drops a PC to 0 HP. On by default. Off = plain hit/damage + shock only.',
    defaultOn: true,
  },
  {
    settingKey: 'cwn_slow_advancement',
    label: 'SLOW ADVANCEMENT',
    title: "House rule: the book prints two XP columns and tells the table to pick one (p44). Off = FAST, which reaches level 2 at 3 XP and level 10 at 93. On = SLOW, 6 and 139 - suited to a long-running game. The whole table advances on one column, so this is set once here rather than on each sheet.",
  },
  {
    settingKey: 'cwn_encumbrance',
    label: 'ENCUMBRANCE',
    title: "House rule: what a character carries comes off their Move - 30% over the limits, 50% a step past that (p48). Off by default, and the book agrees: it says outright that some tables prefer not to use these rules. The count is shown at the top of GEAR either way; this decides whether it costs anything.",
  },
  {
    settingKey: 'cwn_deluxe',
    label: 'DELUXE EDITION',
    title: 'CWN Deluxe Edition: enables Spellcasting and Summoning on character sheets, including Mage Effort, Summoner Effort, and one-click casting. Off by default.',
  },
];

const SR6_HOUSE_RULES: HouseRuleDef[] = [
  {
    settingKey: 'sr6_awakened',
    label: 'AWAKENED (MAGIC)',
    title: 'Unlocks the AWAKENED tab on character sheets: spells, powers, tradition, and the Magic attribute. Off by default.',
  },
  {
    settingKey: 'sr6_emerged',
    label: 'EMERGED (RESONANCE)',
    title: 'Unlocks the EMERGED tab on character sheets: complex forms, sprites, and the Resonance attribute. Off by default.',
  },
];

/**
 * HOUSE RULES on the GAME tab's RULES page (approved mockup docs/mockups/game-tab.html): those every system shares and a built-in game's own,
 * kept in the settings; and a custom system's own (4j5a; approved mockup docs/mockups/optional-rules.html), switched through the systems route
 * so the running game takes them at once. One APPLY for all of them. In a box, as a game can have many, that says how many are on.
 */
export function GameHouseRules({ token, system, systemName }: { token: string; system: string; systemName?: string }) {
  const word = useWords(system);
  const on = useParts(system);
  // A custom system's own (none for a built-in game: only a custom system's render copy carries them), with whether the table has each on.
  const own = useHouseRules(system);
  const defs: HouseRuleDef[] = [
    ...globalHouseRules(word, on, currenciesFor(system).length > 0),
    ...(system === 'cities_without_number' ? CWN_HOUSE_RULES : []),
    ...(system === 'cyberpunk_red' ? CPR_HOUSE_RULES : []),
    ...(system === 'shadowrun_6e' ? SR6_HOUSE_RULES : []),
    // A custom system's encumbrance and condition switches (8a6b), each only where it has what it switches.
    ...switchRules(isCustomSystem(system) ? customTemplate(system)?.switches : null),
  ];
  // Picked from a few, kept as their value (8b5b: APPLY DAMAGE, WORK OUT RESISTANCES); '' the system's own.
  const choices = isCustomSystem(system) ? choiceRules(customTemplate(system)?.switches) : builtInChoiceRules(system);

  const [rules, setRules] = useState<Record<string, boolean>>({});
  const [saved, setSaved] = useState<Record<string, boolean>>({});
  const [picked, setPicked] = useState<Record<string, string>>({});
  const [pickedSaved, setPickedSaved] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<string | null>(null);
  // The custom system's own boxes, from what the game runs; again whenever that changes.
  const ownKey = `${system}|${own.map((r) => `${r.id}:${r.on}`).join(',')}`;
  const [ownWas, setOwnWas] = useState(ownKey);
  const [ownTicked, setOwnTicked] = useState<Record<string, boolean>>(() => Object.fromEntries(own.map((r) => [r.id, r.on])));
  if (ownWas !== ownKey) {
    setOwnWas(ownKey);
    setOwnTicked(Object.fromEntries(own.map((r) => [r.id, r.on])));
  }
  const ownChanged = changedRules(own, ownTicked);

  useEffect(() => {
    fetch('/api/settings').then(r => r.json()).then((rows: { key: string; value: string }[]) => {
      if (!Array.isArray(rows)) return;
      const loaded: Record<string, boolean> = {};
      defs.forEach((d) => {
        const value = rows.find((r) => r.key === d.settingKey)?.value;
        loaded[d.settingKey] = d.defaultOn ? value !== '0' : value === '1';
      });
      setRules(loaded);
      setSaved(loaded);
      const kept = Object.fromEntries(choices.map((c) => {
        const value = rows.find((r) => r.key === c.settingKey)?.value ?? '';
        return [c.settingKey, c.options.some((o) => o.value === value) ? value : ''];
      }));
      setPicked(kept);
      setPickedSaved(kept);
    }).catch(() => {});
  }, [[...defs, ...choices].map(d => d.settingKey).join('|')]); // eslint-disable-line react-hooks/exhaustive-deps

  const dirty = defs.some(d => rules[d.settingKey] !== saved[d.settingKey]) || Object.keys(ownChanged).length > 0
    || choices.some((c) => (picked[c.settingKey] ?? '') !== (pickedSaved[c.settingKey] ?? ''));
  const apply = async () => {
    try {
      for (const d of defs) {
        await saveSetting(token, d.settingKey, rules[d.settingKey] ? '1' : '0');
      }
      setSaved({ ...rules });
      for (const c of choices) {
        await saveSetting(token, c.settingKey, picked[c.settingKey] ?? '');
      }
      setPickedSaved({ ...picked });
      if (Object.keys(ownChanged).length) {
        // The game redraws the system for everyone when the server says it changed.
        const r = await systemsApi(token).setHouseRules(system, ownChanged);
        if (!r.ok) throw new Error(r.error);
      }
      setMsg('HOUSE RULES APPLIED');
    } catch {
      setMsg('APPLY FAILED');
    }
    setTimeout(() => setMsg(null), 3000);
  };
  const revert = () => {
    setRules({ ...saved });
    setPicked({ ...pickedSaved });
    setOwnTicked(Object.fromEntries(own.map((r) => [r.id, r.on])));
  };

  // How many are on at the table now: not said till the settings are in.
  const known = defs.every((d) => d.settingKey in saved);
  const isOn = [...defs.map((d) => saved[d.settingKey]), ...own.map((r) => r.on)];
  const count = known && isOn.length ? `${isOn.filter(Boolean).length} OF ${isOn.length} ON` : undefined;
  return (
    <GameFolder boxed startShut id="houseRules" name="HOUSE RULES" note={dirty && !msg ? 'UNSAVED CHANGES' : count}>
      <div>
        {defs.map((d) => (
          <MenuRow key={d.settingKey} name={d.label} help={d.title}>
            <OnOffChoice on={!!rules[d.settingKey]} onChange={(to) => setRules((r) => ({ ...r, [d.settingKey]: to }))} />
          </MenuRow>
        ))}
        {choices.map((c) => (
          <MenuRow key={c.settingKey} field name={c.label} help={c.title}>
            <select aria-label={c.label} value={picked[c.settingKey] ?? ''} onChange={(e) => setPicked((p) => ({ ...p, [c.settingKey]: e.target.value }))}>
              {c.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </MenuRow>
        ))}
      </div>
      {own.length > 0 && <div>
        <h5>{(systemName ?? 'THIS SYSTEM').toUpperCase()}&apos;S OWN</h5>
        {own.map((r) => (
          <MenuRow key={r.id} name={r.name.toUpperCase()} help={r.description}>
            <OnOffChoice on={!!ownTicked[r.id]} onChange={(to) => setOwnTicked((t) => ({ ...t, [r.id]: to }))} />
          </MenuRow>
        ))}
      </div>}
      <ShortfallNote system={system} />
      <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
        <button type="button" className="utility-btn" disabled={!dirty} onClick={apply}>APPLY</button>
        {dirty && <button type="button" className="utility-btn" onClick={revert}>REVERT</button>}
        {msg && <span role="status">{msg}</span>}
      </div>
    </GameFolder>
  );
}
