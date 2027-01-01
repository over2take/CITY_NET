// Character sheet template engine types.
//
// A game system is a data-driven template: sections of fields that one
// renderer (SheetRenderer) can draw for any system. Adding a system later
// means adding a template file, not new UI.

export type SheetFieldType = 'number' | 'text' | 'textarea' | 'select' | 'tag_list' | 'radio';

/**
 * What a field can hold.
 *
 * Scalars for everything the generic renderer draws, plus an array for the sections that
 * keep a list under one field rather than numbered ones — cyberware, where the number of
 * pieces is a property of the character rather than a limit chosen by the storage. The
 * socket handler that receives these never restricted the value; only the types did.
 */
export type SheetFieldValue = string | number | unknown[];

export interface SheetOption { value: string; label: string }

/**
 * A value that lives in another system and is overlaid onto the sheet at read time.
 *
 * Named once so the handful of places that switch on it cannot drift apart - adding
 * a source and missing one of them is a field that reads as undefined with nothing
 * to show for it.
 */
export type SheetLinkSource =
  | 'token_hp' | 'token_hp_max' | 'bank_balance' | 'token_ac' | 'token_ac_ranged';

/** Which of a field's rolls, and the changes picked, from the chooser by the sheet (6b2b); `given`, the feature that gives the roll (featureRolls.ts). */
export interface RollPick { rollId: string; changes: string[]; given?: import('./featureRolls').GivenAsk }

/** One of a custom system's rolls, as a sheet offers it (backend runtime.js renderOf rolls). */
export interface CustomFieldRoll {
  id: string; label: string;
  /** A change's cost (6b3a): the stat and its name, how much, taken or (`adds`) added, and the stat's highest when added to. */
  /** `keep`: a change keeping the highest or lowest die (Advantage, Disadvantage), offered as one choice with STRAIGHT ROLL. */
  changes: { id: string; label: string; keep?: 'highest' | 'lowest'; cost?: { from: string; amount: number; label?: string; adds?: boolean; max?: number } }[];
}

export interface SheetField {
  id: string;
  label: string;
  type: SheetFieldType;
  /** A custom system's ranked stat (7f1c1): this select is its rank, and the stat named here holds its worth, shown beside it. */
  worthField?: string;
  /** 'public' fields appear on the quick-sheet card other players see.
   *  Default is private. The server enforces this - the client flag only
   *  drives edit-time hints. */
  visibility?: 'public' | 'private';
  /** Combat-sensitive values (SP, AC...) - never exposed to non-owners,
   *  server-enforced regardless of visibility. */
  sensitivity?: 'combat';
  /** For skill rows: the id of the stat field this skill keys off.
   *  The renderer shows BASE = skill level + stat value. */
  stat?: string;
  /** Paired field id holding this field's maximum (renders as current/max). */
  maxField?: string;
  /** Id of the field this one refills from, with a button under the input to do it.
   *  For a pool that empties in play and comes back all at once on a rest or a scene
   *  change: the player still types into it freely, this is only the shortcut back to
   *  full. `maxField` is the pairing that renders and clamps; this is the button. */
  refillFrom?: string;
  /** Short helper text shown as a tooltip on the field. */
  hint?: string;
  /** Recomputed by the server on every save, so anything written here is overwritten.
   *  The hints have always said so in prose; this says it in a form code can read —
   *  a cyberware modifier pointed at a derived field could never hold. */
  derived?: true;
  /** Example value shown as ghost text inside an empty field (input placeholder). */
  placeholder?: string;
  /**
   * A field something else has replaced, kept only while it still holds text.
   *
   * The free-text Gear box is the case: the INVENTORY rows do its job properly now, but
   * existing sheets have real notes typed into it and deleting the field would take them
   * with it. So it renders while it has content and goes away the moment it is emptied -
   * nobody loses anything, and nobody new is offered the box that was replaced.
   *
   * Retiring is a display decision only: the value stays stored, the importer still fills
   * it, and clearing the flag brings it back.
   */
  retired?: true;
  /** A unit caption under the value, e.g. METERS.
   *  For a number that means nothing on its own - the same small caption the CUR/MAX pair
   *  already uses, rather than a suffix inside the box, because a number input fills its
   *  cell and has nowhere to put one. */
  unit?: string;
  /** Render this other field beside me on the same full-width row, each with its own
   *  label. For two short controls that would each waste a line alone - CARRY and ENC on
   *  a weapon, where the stat row above has no space left for either. */
  inlineField?: string;
  /** Give this field a row of its own spanning the whole grid, with its label above it.
   *  For a notes box inside a repeated entry, where a grid cell will not do. */
  fullWidth?: boolean;
  /** Begin a new row here even if the previous one is not full. Without it a group whose
   *  field count is not a multiple of `columns` bleeds one row's fields into the next,
   *  which quietly breaks anything keyed on a row's first field. */
  startsRow?: boolean;
  /** For 'tag_list': the name on the chip. Without it the chip falls back to looking the
   *  id up in `tagOptions`, which is wrong whenever that list narrows as things are
   *  added - a picker that stops offering what is already fitted leaves the chip with
   *  nothing to find, and it prints the raw id. */
  tagLabel?: (value: string) => string;
  /** For 'tag_list': a short suffix on each chip, e.g. what it costs to install. */
  tagHint?: (value: string) => string;
  /** For 'tag_list': a line under the list — a budget, a total, a warning. */
  tagSummary?: (values: string[], data: SheetData) => { text: string; warn?: boolean };
  /** For 'tag_list': narrow the choices using the rest of the sheet. */
  tagOptions?: (data: SheetData) => SheetOption[];
  /** For 'tag_list': also accept a typed entry, with this as the input's placeholder.
   *  For a list that cannot be complete - languages, where the two a character starts
   *  with are their city's tongue and their enclave's, both invented per campaign. */
  allowCustom?: string;
  /** For 'tag_list': the placeholder on the picker. Defaults to '+ ADD…'. */
  addLabel?: string;
  /** Hint that this field is rollable (Phase 2 wires the actual roll). */
  roll?: { formula: string; label: string };
  /**
   * A custom system's rolls this field has a die button for (6b2a), each with the changes a player
   * may pick; how each rolls stays on the server. The first is what the button rolls.
   */
  customRolls?: CustomFieldRoll[];
  /** Linked field: the value lives in another system and is overlaid by the
   *  server at read time (never stored in the sheet's JSON).
   *  - token_hp / token_hp_max: the player's rhombus health
   *  - bank_balance: the player's bank balance (read-only on the sheet)
   *  - token_ac: the token's melee armor class (writable; see sourceWritable)
   *  - token_ac_ranged: the token's ranged armor class (writable). Only declared by
   *    a system whose two ACs are separate numbers; where a template links only
   *    `token_ac`, that one field still means both columns. */
  source?: SheetLinkSource;
  /** Writable linked field: renders as a normal input; the server routes the
   *  write to the owning system (e.g. token_ac -> the token's AC). */
  sourceWritable?: boolean;
  /** A value the owner sees but only the GM sets (a custom system's XP, say). Read-only on
   *  the sheet unless the renderer is told the viewer is the GM; the server refuses the
   *  owner's edit either way. The built-in sheets mark nothing with it. */
  gmOnly?: true;
  /** For 'select' fields: the allowed choices. Supply one with an empty value to name
   *  the blank state; otherwise an em-dash placeholder is added for you. */
  options?: SheetOption[];
  /** For 'select' fields: other fields to write when this one changes.
   *
   *  Picking a vehicle type fills its stat block from the book. Given the chosen value
   *  and the current data, so it can decline to overwrite what someone has already
   *  typed. Returning {} writes nothing. */
  presetFill?: (value: string, data: SheetData) => Record<string, string | number>;
}

/** 'weapons' lays fields out as structured rows (name / dmg / skill / rof),
 *  chunked in field order - every section.columns (default 4) consecutive
 *  fields form one row. 'spells' is the same shape plus a CAST button per
 *  row (one-click: rolls the row's damage dice and spends its Effort cost).
 *  'ability_list' is a dynamic add/remove list stored as JSON in a single
 *  field; each item has name, cost, attr (dropdown), die, and effect. */
export type SectionLayout = 'grid' | 'list' | 'skills' | 'notes' | 'weapons' | 'spells' | 'ability_list' | 'cyberware' | 'encumbrance' | 'weapon_stash' | 'inventory' | 'choices' | 'rests' | 'spend';

/** Configuration for the 'ability_list' section layout. */
export interface AbilityListConfig {
  /** Label for the cost column (default: 'COST'). */
  costLabel?: string;
  /** Attribute dropdown options. Omit to hide the attribute column. */
  attrs?: { value: string; label: string }[];
  /** Roll/cast button label (default: 'ROLL'). */
  rollLabel?: string;
}

export interface SheetSection {
  id: string;
  label: string;
  layout: SectionLayout;
  /**
   * Fields per repeated entry, for sections that hold several of the same thing.
   *
   * Set it and the section shows only entries that have data, plus one blank and a
   * button to reveal the next — so a sheet with one vehicle shows one vehicle, and the
   * ones you have filled in come back on their own after a reload. Leave it unset and
   * the section renders every row it declares, which is what weapons and spells do.
   */
  groupSize?: number;
  /** inventory layout: show the Encumbrance column. Only for a system that has a
   *  carrying rule - inventing one for a game without it would be worse than not
   *  counting. */
  inventoryEnc?: boolean;
  /** grid layout: number of columns (default 4) */
  columns?: number;
  /**
   * Hide a row of a repeated entry, given its fields and the sheet's data.
   *
   * A vehicle with no hardpoints has no mounts, and drawing three empty mount rows for a
   * motorcycle states something false about it. Applied at render time only, so the
   * grouping arithmetic is untouched and a hidden row keeps whatever is stored in it.
   */
  rowHidden?: (row: SheetField[], data: SheetData) => boolean;
  /**
   * Fields to write when + ADD creates an entry, given its 1-based index.
   *
   * With it, a section holds nothing until you add something and each entry starts from a
   * sensible default. Without it, ADD reveals a blank row as before.
   */
  onAdd?: (index: number) => Record<string, string | number>;
  /** A button in the section's header bar, beside the collapse toggle rather than inside
   *  the section — so it stays reachable when the section is closed. */
  headerAction?: string;
  /** Which bottom tab this section lives under (default: the first tab). */
  tab?: string;
  fields: SheetField[];
  /** ability_list layout configuration. */
  listConfig?: AbilityListConfig;
}

/** Drives the identity header block: portrait frame, name, subtitle line,
 *  HP bar, and at-a-glance chips. All values read from sheet data. */
export interface SheetHeader {
  /** IMPORTANT: the sheet is the single source of truth for player identity.
   *  The backend mirrors this field (plus `description`) onto the player's
   *  token and uses it as the roll display name — via its own map in
   *  backend/sheets/identity.js NAME_FIELDS, which defaults to 'name'.
   *  Use 'name' as the id (relabel it per system — CP:R labels it Handle).
   *  If a template must use another id, add a matching entry to
   *  NAME_FIELDS or tokens/rolls will fall back to the login username. */
  nameField: string;
  subtitleFields?: string[];
  hpField?: string;
  hpMaxField?: string;
  chips?: { field: string; label: string }[];
  /** If set, a row of clickable pips is shown for this field (current/max).
   *  Clicking a pip decrements the current value by 1 (spend). */
  luckField?: string;
  luckMaxField?: string;
  /** Label shown above the pip row. Defaults to 'LUCK'. */
  luckLabel?: string;
  /** An experience bar under the HP bar, filling from what this level cost toward what
   *  the next one does. Display only: levelling is a choice a player makes, so the bar
   *  says when they are ready and leaves the level field alone.
   *  Which threshold column it measures against is a house rule, not a field - the whole
   *  table advances at one rate. */
  xpBar?: { xpField: string; levelField: string };
}

/** How this system's defense value appears on tokens. When absent, a D&D-style AC. */
export interface TokenDefense {
  /** Whether the token has an armor class of its own, typed on the sheet's vitals box. False = defense lives in the
   *  sheet's own fields (e.g. CP:R armor SP). */
  editOnToken: boolean;
  /** What attack banners call the to-hit target ('AC', 'DV'...). */
  label: string;
}

/** A custom system's bank settings (backend/systemBuilder/bank.js bankOf): whether the bank window
 *  celebrates, and its own whale threshold in the main currency's smallest unit, or null. */
export interface CustomBank {
  celebrations: boolean;
  whale: number | null;
}

/** One of a custom system's house rules as the game runs it (4j): whether the table has it on. */
export interface HouseRuleState { id: string; name: string; description: string; starts: boolean; on: boolean }

export interface SheetTemplate {
  id: string;
  name: string;
  header?: SheetHeader;
  /** When set, dropping to 0 HP shows a MORTALLY WOUNDED banner with a
   *  DEATH SAVE button. The server rolls 1d10 + penalty vs statField and
   *  tracks the escalating penalty in penaltyField. */
  deathSave?: { statField: string; penaltyField: string };
  /** When set, dropping to 0 HP shows a MORTALLY WOUNDED banner with a
   *  STABILIZE button (CWN-style: an ally's Heal check vs a rising DC; the
   *  server rolls the clicking user's own sheet). Mutually exclusive with
   *  deathSave in practice - a template defines one death flow. */
  stabilize?: boolean;
  /** NPC power tiers offered by GENERATE_SHEET (must mirror the server's
   *  npcTiers registry for this system). Absent = untiered generation. */
  npcTiers?: { id: string; label: string }[];
  /** A custom system's words for the app's terms, every form resolved by the server
   *  (sheets/words.ts reads them). Absent on the built-in systems, whose wording is their own. */
  words?: Record<string, { singular: string; plural: string; short: string }>;
  /** The parts of the app a custom system set on or off (sheets/parts.ts reads them); a part
   *  not listed is on. Absent on the built-in systems. */
  parts?: Record<string, { on: boolean }>;
  /** A custom system whose SETUP says NO HEALTH (sheets/parts.ts tokenHealthOn reads it). */
  noHealth?: boolean;
  /** The building types and shop catalogues a custom system renamed or turned off
   *  (data/buildingTypes.ts reads them). Absent on the built-in systems. */
  buildings?: import('./customTemplates').CustomBuildings;
  /** A custom system's currencies, the first the main one (sheets/currencies.ts reads them).
   *  Absent on the built-in systems, which keep the app's single money. */
  currencies?: import('./currencies').Currency[];
  /** A custom system's bank settings (sheets/moneyText.ts celebrationsFor reads them). Absent on
   *  the built-in systems, which celebrate as they always have. */
  bank?: CustomBank;
  /** A custom system's distance unit (sheets/distance.ts reads it). Absent on the built-in
   *  systems, whose ruler reads feet as it always has. */
  distance?: string;
  /** A custom system's house rules, each with whether the table has it on (sheets/houseRules.ts
   *  houseRulesIn reads them). Absent on the built-in systems, whose house rules are their own. */
  houseRules?: HouseRuleState[];
  /** A custom system's rule for when health runs out, as a sheet shows it (8c3, sheets/dyingBox.ts); absent without one. */
  dying?: import('./dyingBox').DyingShown;
  /** A custom system's luck, as a sheet shows it (8c6, sheets/luckPoints.ts); absent without it. */
  luck?: import('./luckPoints').LuckShown;
  /** A custom system's stress, sanity and the like, as a sheet shows them (sheets/gaugeBox.ts); absent without any. */
  gauges?: import('./gaugeBox').GaugeShown[];
  /** A custom system's rolls, with what each is ROLLED BY, for those a feature gives (sheets/featureRolls.ts). */
  rolls?: import('./featureRolls').RollShown[];
  /** Its conditions that pick a roll's changes by themselves (2026-12-29; sheets/rollChanges.ts). */
  conditionPicks?: import('./rollChanges').PickingCondition[];
  /** The game has casting pools (9d3e). */
  casting?: boolean;
  /** A game made in the builder: its kinds of action and moves, for its ACTIONS tab (sheets/actionsTab.ts). */
  actions?: import('./actionsTab').ActionsShown;
  /** A custom system's lists to pick from, in words (backend choices.js choicesShown, 7a3b1): what
   *  its CHOICES block draws, with the character's own picks from the sheet's worked-out view. */
  choices?: import('./choicesShown').ChoiceListShown[];
  /** A custom system's rests for the sheet's REST section (backend recovery.js restingShown, R3b). */
  resting?: import('./choicesShown').RestingShown;
  /** The guided new character (7c2), for a custom system with it on. */
  creation?: import('./newCharacterFlow').CreationShown;
  /** The XP table (7d2a): there while characters earn XP toward levels. */
  levels?: import('./xpMeter').LevelsShown;
  /** SPEND XP's price list, by name (backend spendXp.js spendShown, 7f2c1): there while characters spend XP. */
  spend?: import('./spendShown').SpendShown | null;
  /** IMPROVE BY USE (backend improveByUse.js improveShown, 7f3b): the stats with a mark, what marks them, their rest. */
  improve?: import('./improveShown').ImproveShown | null;
  /** A custom system's items and slots (backend choices.js itemsRenderedOf, 7e3b): WEAR and ATTUNE on the GEAR tab. */
  items?: import('./gearItems').ItemsShown;
  /** Which of the GAME tab's encumbrance and condition switches a custom system has anything for (8a6b, sheets/tableSwitches.ts). */
  switches?: import('./tableSwitches').TableSwitches;
  /** The layout an NPC's sheet is drawn with, when the system gives NPCs one of their own
   *  (a custom system's stat block). Absent = NPCs use this template. */
  npcLayout?: SheetTemplate;
  /** When false, the fumble-shield pip control is hidden even if the
   *  luck_negates_fumble house rule is on. Set false for systems whose
   *  critical-failure mechanic is not a nat-1 on a single die (e.g. SR6
   *  glitches are pool-based). Defaults to true. */
  allowFumbleShield?: boolean;
  tokenDefense?: TokenDefense;
  /** Bottom tab bar, in order. Sections map to tabs via section.tab. */
  tabs?: string[];
  /** The tab the sheet opens on, when it isn't the first. */
  opens?: string;
  sections: SheetSection[];
}

export interface SheetData {
  /**
   * Scalars for everything the generic renderer draws, plus arrays for the sections that
   * keep a list under one field — cyberware, where the number of pieces belongs to the
   * character rather than to the storage. Widened here as well as on the change callback,
   * or a sheet cannot hold what the callback is allowed to write to it.
   */
  [fieldId: string]: SheetFieldValue | null | undefined;
}

export interface CharacterSheet {
  id: number;
  username: string;
  system: string;
  data: SheetData;
  portrait_url: string | null;
  /** Where CROP.EXE has the face (utils/portraitCrop.ts). */
  portrait_crop?: string | null;
  /** An NPC's token's color, the GM's (components/NpcToken.tsx): none, its side's. */
  token_color?: string | null;
  is_npc: number;
  npc_label?: string | null;
  /** Envelope fields the server attaches, not stored on the sheet. */
  players?: string[];
  /** The vehicle this character is sitting in, if any. Shared state, not sheet data. */
  inVehicle?: { name: string; moving: boolean; hp: number; hpMax: number } | null;
  ride?: { owner: string; vehicleName: string; mounts: { index: number; name: string; dmg: string; skill: string }[] } | null;
  /**
   * The player's own token (8s3a, backend sheets/ownToken.js), for the vitals strip: its id to change health through
   * the HEALTH window's own route, and its health, conditions and injuries (raw, as the map has them). Null with none
   * on the map; absent on a sheet that isn't the player's own.
   */
  token?: SheetToken | null;
  /** An NPC's (2026-12-22): the conditions on the token it was opened from, raw as the map keeps them; null on no token. */
  conditions?: string | null;
}

export interface SheetToken {
  id: number;
  name: string;
  shape: string;
  owner: string;
  hp_current: number | null;
  hp_max: number | null;
  hp_temp: number | null;
  conditions: string | null;
  injuries: string | null;
  /** Its armor class, for the vitals box to show: ranged null means the melee one stands for both. */
  melee_ac?: number | null;
  /** Down under its game's dying rule (8c3): as kept, its player's and the GM's to read in full. */
  dying?: string | null;
  ranged_ac?: number | null;
}
