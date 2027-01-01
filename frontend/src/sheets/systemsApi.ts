// The system builder's requests to the server (4a1b2): backend/routes/systems.js, main admin only. Each
// answers { ok: true, value } or { ok: false, error }, the error being the server's own words
// ("Another system is already called Ember.") so the window can show them where they apply.
// What the answers mean is systemsLibrary.ts.

import type { InstallMode, InstallPreview, InstallResult, LibrarySystem } from './systemsLibrary';
import type { PublishPreview } from './versionPreview';
import type { ImportPreview } from './choicesImport';
import type { ItemsImportPreview } from './itemsImport';
import type { FormulaKind, FormulaRead } from './formulaBox';
import type { Offer } from './rollOffers';
import type { ArmorShown } from './armorTakes';
import type { CustomRenderSheet } from './customTemplates';
import type { GameCondition } from './tokenConditions';
import type { TableEntry } from './tableConditions';
import type { CustomDie } from '../types';

type Problem = { where: string; message: string };

/** A system's definition as stored: the builder edits it whole (backend/systemBuilder/definition.js). */
export type Definition = { format: number; name: string; author?: string; [section: string]: unknown };

/** The builder pages with a map, so a FORMS / GRAPH choice (backend routes/systems.js MAP_PAGES). */
export type MapPage = 'rules';
export type BuilderView = 'forms' | 'graph';

/** One system as GET /api/systems/:id answers (store.getSystem). */
export interface SystemCopies {
  id: string;
  name: string;
  version: number;
  updatedAt: string;
  publishedAt: string | null;
  draft: Definition | null;
  published: Definition | null;
  problems: Problem[];
}

/** One box of a tier worked out (backend/systemBuilder/tierRolls.js rollBox). */
export type TriedBox =
  | { value: number | string; dice: { count: number; sides: number; rolls: number[] }[] }
  | { blank: true }
  | { error: string };
/** A roll made by TEST ROLL (backend tableRolls.js rollField, rollStyles.js makeRoll). */
/** A handful of a system's own die thrown by TEST (backend routes/systems.js test-dice). */
export interface TestedDice {
  /** Each face as the log writes it: its number and its symbols' marks, '·' for a blank. */
  faces: string[];
  symbols: { counted: Record<string, number>; left: Record<string, number> };
  total: number;
  historyText: string;
}

export interface TestedRoll {
  /** The field it was rolled for, and every field it is rolled by. */
  field: string | null;
  fields: string[];
  result: {
    /** A kind of dice: a system's own die (`die`) has its faces' places and symbols (6c3). */
    groups: { name?: string; die?: string; signed?: true; sides: number | 'F'; faces: { value: number; kept: boolean; extra?: boolean; minus?: boolean; face?: number; blank?: true; symbols?: string[] }[] }[];
    dice: number; add: number; total: number; target: number | null; success: boolean | null; band: string | null;
    natural: { label: string; critical?: 'success' | 'failure' } | null;
    matches: { label: string; sets: number; critical?: 'success' | 'failure' }[];
    glitch: string | null; effects: string[]; critical: 'success' | 'failure' | null;
    changes: string[]; costs: { from: string; amount: number; adds?: true }[]; zero?: true;
    /** Conditions' modifiers on all rolls, each added as its own term (6b3b). */
    terms?: { label: string; amount: number }[];
    /** The symbols counted and what is left of each, when the roll's dice show any (6c3). */
    symbols?: { counted: Record<string, number>; left: Record<string, number> };
  };
  historyText: string;
  total: number;
}

/** A tier worked out for a level (tierRolls.js rollTier). */
/** What TRY IT's sheet asks the server (backend systemBuilder/trySheet.js ACTS): `act` and what its socket would get. */
export type TrySheetAction = { act: 'choices' | 'level' | 'item' | 'count' | 'spend' | 'improve' | 'roll' | 'gear' | 'typed' | 'give' | 'xp' | 'resistances' | 'taken' | 'turn' | 'dying' | 'strike' | 'hitBack' | 'cast' | 'refill' | 'offer' } & Record<string, unknown>;
/** What a typed hit comes to on TRY IT's character (8t3b): as rolled, as taken, and the log's words. */
export interface TriedHit { rolled: number; taken: number; words: string }
/** What a turn left on TRY IT's character (8t4a): its pretend token, its conditions as a token keeps them, the log's lines. */
export interface TriedTurn {
  token: { current: number; max: number; temp: number };
  conditions: { id: string; value?: number; left?: number; started?: boolean }[];
  /** Its state down after the turn (8t4b), as TRY IT keeps it. */
  dying?: DownKept | null;
  lines: string[];
}
/** A roll made on TRY IT's sheet, for ATTACK IT (8t5a): a field's ROLL, a gear line's one-d20 HIT, its DAMAGE (with its parts), other dice. */
export interface TriedMade { kind: 'roll' | 'hit' | 'damage' | 'heal' | 'dice'; total: number; what?: string; parts?: { value: number; type?: string }[];
  /** How a target's armor counts against it, where not in full (2026-12-29). */ armor?: string;
  /** A to-hit made against a defense, as the game's criticals judge it (backend systemBuilder/criticals.js). */ verdict?: { hit: boolean; critical: boolean; because: string | null; /** One to stay under its own number (2026-12-29): no DEFENSE it was against. */ own?: boolean; /** The target's condition that made it critical. */ by?: string };
  /** What a HIT beat its target by, and why, for the DAMAGE after it to read (2026-12-29, sheets/skillHit.ts). */ won?: { by: number; why: string | null };
  /** A spell's DAMAGE with no HIT before it (2026-12-16): ATTACK IT, waiting, takes it as it is. */ aimed?: boolean;
  /** One rolled again or added to (2026-12-29): the to-hit it made is judged anew. */ again?: boolean }
/** APPLY DAMAGE (8t5b): AUTO taken off, CONFIRM kept waiting for APPLY or DISMISS, OFF only said. */
export type ApplyDamage = 'auto' | 'confirm' | 'off';
/** ATTACK IT's DAMAGE on the NPC (8t5a), under APPLY DAMAGE (8t5b): what it takes and the log's words. */
export interface TriedStruck { rolled: number; taken: number; apply: ApplyDamage; words: string;
  /** Where armor stood in its way (2026-12-29): the NPC's sheet and armor as a hit taken at once left them, and what works a kept one out again. */
  sheet?: Record<string, unknown>; armor?: ArmorShown | null; again?: HitAgain }
/** A hit kept waiting, as it is worked out again when it is applied: its parts, how armor counts, whether critical, what armor rolled. */
export interface HitAgain { parts: { value: number; type?: string }[]; rolls: Record<string, unknown>; counts?: string; critical?: boolean }
/** IT HITS BACK (8t5c): whether the NPC's attack hit the character, and what it takes under APPLY DAMAGE. */
export type TriedBack = { hit: false } | ({ hit: true } & TriedStruck);
/** TRY IT's character down (8t4b), as the table keeps a token's `dying` (backend systemBuilder/dying.js stateOf). */
export interface DownKept { state: 'dying' | 'stable' | 'dead'; saves: number; fails: number; made: number; turns: number; due: boolean }
/** What the DYING box's ask did (8t4b): the state after, the log's line, and HP a natural gives back. */
export interface TriedDown { dying: DownKept | null; line: string | null; heal: number }
/** A roll from TRY IT's sheet as the dice tray hears one (a diceRollBroadcast). */
export type TryRoll = { historyString: string; total: number } & Record<string, unknown>;
/** What a point of stress, sanity or the like did on TRY IT's character. */
export interface TriedPoints { lines: string[]; conditions?: { id: string; value?: number; left?: number }[] }
/** TRY IT's sheet after an action: the sheet worked out and its rolls, a count's left and most; or a RELOAD asking which. */
export type TriedSheet =
  | { ok: true; sheet: Record<string, unknown>; rolls: TryRoll[]; /** A point of stress or the like crossed (2026-12-23): what the player and the GM are told, and the conditions as it left them. */ points?: TriedPoints; now?: number; most?: number; /** How many levels above its own a spell was cast. */ above?: number; hit?: TriedHit; turn?: TriedTurn; down?: TriedDown; made?: TriedMade; struck?: TriedStruck; back?: TriedBack;
    /** What the roll may be done with after it is seen (2026-12-29), and how it was made, handed back as it is to take one. */ offer?: { offers: Offer[]; redo: Record<string, unknown> } }
  | { ok: false; ask: { line: number; name: string; qty: number }[] };

export interface TriedTier { level: number; hp: TriedBox; defense: TriedBox; values: Record<string, TriedBox>; /** Its sheet and what its armor stops, where the game's does (2026-12-29). */ sheet?: Record<string, unknown>; armor?: ArmorShown | null }

/** A draft's rest tried on a made-up character (backend/systemBuilder/tryRest.js, 4f6a). */
export interface TriedRest {
  ok: true;
  rest: { id: string; name: string };
  /** The character after the rest, its formulas worked out again. */
  sheet: Record<string, unknown>;
  token: { current: number; max: number; temp: number } | null;
  conditions: { id: string; left?: number; value?: number }[];
  changes: { what: string; label: string; from: number; to: number | null; pending?: string[] }[];
  gone: string[];
  rolls: { amount: string; value: number; dice: { count: number; sides: number; rolls: number[] }[] }[];
  /** The dice-log line the game would write. */
  line: string;
  /** What the player and the GM alone would be told: stress eased, and what a point it reached does (2026-12-23). */
  own?: string[];
}

/** Health tried on a pretend token (backend/systemBuilder/tryHealth.js). */
export interface TriedHealth {
  model: string;
  token: { current: number; max: number; temp: number };
  sheet: Record<string, unknown>;
  /** The action's report, or its refusal; null when nothing was done. */
  result: ({ ok: true; out?: boolean; placed?: string; turned?: number; penalty?: number } | { ok: false; error: string }) | null;
  full: Record<string, unknown>;
  others: Record<string, unknown>;
}

/** A built-in example as the library lists it (backend/systemBuilder/examples.js exampleList). */
export interface ExampleSummary { id: string; name: string; description: string }
/** A built-in game (4d1) or a genre starter (4d3). */
export type ExampleKind = 'example' | 'starter';

export type Answer<T> =
  | { ok: true; value: T }
  | { ok: false; error: string; status: number; changed?: boolean; problems?: Problem[] };

const UNREACHABLE = 'Could not reach the server.';

/** One request, its answer read whatever happened. `status` 0 when the server was never reached. */
const call = async <T>(fetcher: typeof fetch, token: string, url: string, method = 'GET', body?: unknown): Promise<Answer<T>> => {
  let res: Response;
  try {
    res = await fetcher(url, {
      method,
      headers: { ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), Authorization: `Bearer ${token}` },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  } catch {
    return { ok: false, error: UNREACHABLE, status: 0 };
  }
  return answerOf<T>(res);
};

/** A zip sent as its own bytes (a system and its pictures, POST /api/systems/install/zip...). */
const sendZip = async <T>(fetcher: typeof fetch, token: string, url: string, zip: Blob): Promise<Answer<T>> => {
  let res: Response;
  try {
    res = await fetcher(url, { method: 'POST', headers: { 'Content-Type': 'application/zip', Authorization: `Bearer ${token}` }, body: zip });
  } catch {
    return { ok: false, error: UNREACHABLE, status: 0 };
  }
  return answerOf<T>(res);
};

/** What the server answered: its JSON, or its own words for a refusal. */
const answerOf = async <T>(res: Response): Promise<Answer<T>> => {
  const json = await res.json().catch(() => null);
  if (res.ok) return { ok: true, value: json as T };
  return {
    ok: false,
    status: res.status,
    error: json && typeof json.error === 'string' ? json.error : UNREACHABLE,
    ...(json && json.changed === true ? { changed: true } : {}),
    ...(json && Array.isArray(json.problems) ? { problems: json.problems } : {}),
  };
};

/** The requests, for one GM's token. */
export const systemsApi = (token: string, fetcher: typeof fetch = fetch) => {
  const id = (systemId: string) => `/api/systems/${encodeURIComponent(systemId)}`;
  return {
    list: () => call<LibrarySystem[]>(fetcher, token, '/api/systems'),
    /** One system with both copies and the draft's problems: the facts panel and the builder. */
    get: (systemId: string) => call<SystemCopies>(fetcher, token, id(systemId)),
    /** Store the builder's draft; its problems come back, stored either way. */
    saveDraft: (systemId: string, definition: Definition) =>
      call<{ problems: Problem[] }>(fetcher, token, `${id(systemId)}/draft`, 'PUT', { definition }),
    /**
     * A draft's formulas worked out from its sample character, without saving (STATS & RULES):
     * the values that can be worked out yet, and the formulas' problems.
     */
    previewValues: (definition: Definition) =>
      call<{ values: Record<string, number>; problems: Problem[]; /** Stress, sanity and the like, where each starts for the sample. */ gauges?: Record<string, { current: number; most: number }> }>(fetcher, token, '/api/systems/preview-values', 'POST', { definition }),
    /** The formula box (formula box 1): each formula read as the game reads it, for the sample character. */
    previewFormulas: (definition: Definition, formulas: { text: string; kind: FormulaKind; roll?: string; number?: boolean; slot?: number; cast?: boolean; spent?: number; won?: boolean }[]) =>
      call<{ results: FormulaRead[]; sampleLevel: number }>(fetcher, token, '/api/systems/preview-formulas', 'POST', { definition, formulas }),
    /**
     * TEST ROLL (6b1a): one of a draft's rolls made for its sample character by the table's own
     * engine, for `fieldId` or the first field it is rolled by, with the changes picked. Changes
     * nothing, logs nothing.
     */
    testRoll: (definition: Definition, rollId: string, fieldId?: string | null, changes: string[] = [], conditions: (string | { id: string; value: number })[] = []) =>
      call<TestedRoll>(fetcher, token, '/api/systems/test-roll', 'POST', { definition, rollId, fieldId: fieldId ?? undefined, changes, conditions }),
    /** The DICE tab's TEST (6c2a): a handful of a draft's own die thrown on the server, its faces as the log writes them and its symbols counted. */
    /** The table's dice from CUSTOM_DIE.EXE (routes/custom_dice.js), for COPY FROM THE TABLE'S DICE. */
    tableDice: () => call<CustomDie[]>(fetcher, token, '/api/custom_dice'),
    testDice: (definition: Definition, dieId: string, count: number) =>
      call<TestedDice>(fetcher, token, '/api/systems/test-dice', 'POST', { definition, dieId, count }),
    /**
     * A draft's sheet as it would be drawn (its own or the starter, without the parts it turned
     * off), and the starter sheet CUSTOMIZE copies, without saving (CHARACTER SHEET).
     */
    previewSheet: (definition: Definition) =>
      call<{ sheet: CustomRenderSheet; starter: CustomRenderSheet }>(fetcher, token, '/api/systems/preview-sheet', 'POST', { definition }),
    /**
     * The CHOICES page's IMPORT, PREVIEW (choices import 2): a file read against one of a draft's
     * lists by the server, with what it would change and the list as it would be. Changes nothing.
     */
    importChoices: (definition: Definition, list: string, text: string) =>
      call<ImportPreview>(fetcher, token, '/api/systems/import-choices', 'POST', { definition, list, text }),
    /** The ITEMS tab's IMPORT (8aL3a): a file of items read against a draft, what would change; nothing saved. */
    importItems: (definition: Definition, text: string) =>
      call<ItemsImportPreview>(fetcher, token, '/api/systems/import-items', 'POST', { definition, text }),
    /**
     * One of a draft's NPC tiers worked out and rolled for a level, without saving (NPCS, TRY IT):
     * each box's value and dice, or what is wrong with it.
     */
    tryTier: (definition: Definition, tier: string, level: number) =>
      call<TriedTier>(fetcher, token, '/api/systems/try-tier', 'POST', { definition, tier, level }),
    /**
     * A made-up character's health under a draft's model, without saving (TRY IT): an action, if
     * any, applied to a pretend token and sheet by the game's own rules, and the HEALTH folder's
     * views of the result for the owner (`full`) and for everyone else (`others`).
     */
    /**
     * One of a draft's rests on a made-up character (4f6a): previewed with dice waiting, or rolled
     * when `roll` (TRY IT's CALL A REST). Changes nothing.
     */
    tryRest: (definition: Definition, state: { rest: string; sheet?: Record<string, unknown>; token?: { current: number; max: number; temp?: number } | null; conditions?: { id: string }[]; roll?: boolean }) =>
      call<TriedRest>(fetcher, token, '/api/systems/try-rest', 'POST', { definition, ...state }),
    tryHealth: (definition: Definition, state: { token: { current: number; max: number; temp?: number }; sheet?: Record<string, unknown>; action?: Record<string, unknown> }) =>
      call<TriedHealth>(fetcher, token, '/api/systems/try-health', 'POST', { definition, ...state }),
    /**
     * TRY IT's sheet (8t1a, 8t1b, 8t2a): one thing SHEET.EXE does, done to a made-up character on the draft by the table's own
     * rules, AS THE GM when `gm`; its rolls under `conditions`, their APPLIED changes made unless `conditionModifiers` is false
     * (THE TABLE's, 8t4c). The sheet after, worked out, and any roll as the tray hears it;
     * a RELOAD with several lines to fill from answers `ask`. Changes nothing.
     */
    trySheet: (definition: Definition, state: { sheet: Record<string, unknown>; action: TrySheetAction; gm?: boolean; recoveryOpen?: boolean; conditions?: { id: string; value?: number; left?: number; started?: boolean }[]; health?: { current: number; max: number; temp: number }; conditionModifiers?: boolean }) =>
      call<TriedSheet>(fetcher, token, '/api/systems/try-sheet', 'POST', { definition, ...state }),
    /** TRY IT's sheet as the players' is drawn (8t2a): the draft's render copy, its improvements as features. */
    previewRender: (definition: Definition) =>
      call<{ render: Record<string, unknown> }>(fetcher, token, '/api/systems/preview-render', 'POST', { definition }),
    /**
     * What PUBLISH would change (4h1b, sheets/versionPreview.ts): the stored draft against the published
     * version, for every character playing it or on the SAMPLE values; `first` for a first version.
     */
    publishPreview: (systemId: string) => call<PublishPreview>(fetcher, token, `${id(systemId)}/publish-preview`),
    /** Make the stored draft what the game runs; refused, with `problems`, while it has any. */
    /** How many buildings are each of the system's own shops in it (8a7b3b), for FEATURES' DELETE. */
    shopBuildings: (systemId: string) => call<{ counts: Record<string, number> }>(fetcher, token, `${id(systemId)}/shop-buildings`),
    publish: (systemId: string) => call<{ version: number; dropped?: number }>(fetcher, token, `${id(systemId)}/publish`, 'POST', {}),
    create: (name: string) => call<{ id: string }>(fetcher, token, '/api/systems', 'POST', { name }),
    /**
     * The built-in examples (4d1) or the genre starters (4d3) to copy: what each is called and
     * does, without its definition.
     */
    examples: (kind: ExampleKind = 'example') =>
      call<ExampleSummary[]>(fetcher, token, kind === 'starter' ? '/api/systems/examples?kind=starter' : '/api/systems/examples'),
    /** One example or starter whole, with which it is: its card in + NEW, and the builder looking at it. */
    example: (exampleId: string) =>
      call<{ id: string; kind: ExampleKind; definition: Definition }>(fetcher, token, `/api/systems/examples/${encodeURIComponent(exampleId)}`),
    /** A new draft copied from a built-in example under the GM's own name; no link back. */
    createFromExample: (name: string, example: string) => call<{ id: string }>(fetcher, token, '/api/systems', 'POST', { name, example }),
    /** A running system's house rules switched at the table (4j5a): the GM or a granted editor. */
    setHouseRules: (systemId: string, rules: Record<string, boolean>) =>
      call<{ house_rules: import('./types').HouseRuleState[] }>(fetcher, token, `${id(systemId)}/house-rules`, 'PUT', { rules }),
    /** Whether the builder's first-time tour has been seen (4i): one setting, on the server. */
    tourSeen: () => call<{ seen: boolean }>(fetcher, token, '/api/systems/tour'),
    /** The tour seen (finished or skipped), or to be shown again the next time the builder opens. */
    setTourSeen: (seen: boolean) => call<{ seen: boolean }>(fetcher, token, '/api/systems/tour', 'PUT', { seen }),
    /** FORMS or GRAPH on each builder page with a map (Phase 5: STATS & RULES only), as last picked. */
    views: () => call<{ views: Record<MapPage, BuilderView> }>(fetcher, token, '/api/systems/view'),
    setView: (page: MapPage, view: BuilderView) => call<{ page: MapPage; view: BuilderView }>(fetcher, token, '/api/systems/view', 'PUT', { page, view }),
    rename: (systemId: string, name: string) => call<{ name: string }>(fetcher, token, `${id(systemId)}/name`, 'PUT', { name }),
    duplicate: (systemId: string) => call<{ id: string; name: string }>(fetcher, token, `${id(systemId)}/duplicate`, 'POST', {}),
    remove: (systemId: string) => call<{ deleted: true }>(fetcher, token, id(systemId), 'DELETE'),
    preview: (file: string) => call<InstallPreview>(fetcher, token, '/api/systems/install/preview', 'POST', { file }),
    install: (file: string, mode: InstallMode, replaceChanges = false) =>
      call<InstallResult>(fetcher, token, '/api/systems/install', 'POST', { file, mode, ...(replaceChanges ? { replaceChanges: true } : {}) }),
    /** The same for a zip of a system and its pictures, sent as it is. */
    previewZip: (zip: Blob) => sendZip<InstallPreview>(fetcher, token, '/api/systems/install/zip/preview', zip),
    installZip: (zip: Blob, mode: InstallMode, replaceChanges = false) =>
      sendZip<InstallResult>(fetcher, token, `/api/systems/install/zip?mode=${encodeURIComponent(mode)}${replaceChanges ? '&replaceChanges=1' : ''}`, zip),
    /**
     * A currency's or a condition's icon image (PNG, WebP or SVG, a quarter of a megabyte at most),
     * stored by the server under its content hash: the address the currency's or condition's
     * `icon` then names.
     */
    /**
     * A built-in game's own conditions, the whole set replaced (4e2c2; the GAME tab): the game's list
     * comes back, the standard ones first.
     */
    saveTableConditions: (system: string, conditions: Record<string, TableEntry>) =>
      call<{ conditions: GameCondition[] }>(fetcher, token, `/api/systems/table-conditions/${encodeURIComponent(system)}`, 'PUT', { conditions }),
    uploadIcon: async (file: File, kind: 'currency' | 'condition' = 'currency'): Promise<Answer<{ icon: string }>> => {
      const form = new FormData();
      form.append('icon', file);
      let res: Response;
      try {
        res = await fetcher(`/api/systems/${kind}-icons`, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: form });
      } catch {
        return { ok: false, error: UNREACHABLE, status: 0 };
      }
      const json = await res.json().catch(() => null);
      if (res.ok && json && typeof json.icon === 'string') return { ok: true, value: { icon: json.icon } };
      return { ok: false, status: res.status, error: json && typeof json.error === 'string' ? json.error : 'The icon could not be uploaded.' };
    },
    /**
     * A published system as a file to save, its name and contents: with `images`, a zip of it and
     * its uploaded pictures when it has some; otherwise its .citysys without them.
     */
    exportFile: async (systemId: string, images = false): Promise<Answer<{ fileName: string; file: Blob }>> => {
      let res: Response;
      try {
        res = await fetcher(`${id(systemId)}/export${images ? '?images=1' : ''}`, { headers: { Authorization: `Bearer ${token}` } });
      } catch {
        return { ok: false, error: UNREACHABLE, status: 0 };
      }
      if (!res.ok) {
        const json = await res.json().catch(() => null);
        return { ok: false, status: res.status, error: json && typeof json.error === 'string' ? json.error : UNREACHABLE };
      }
      const named = /filename="([^"]+)"/.exec(res.headers.get('Content-Disposition') || '');
      return { ok: true, value: { fileName: named ? named[1] : 'system.citysys', file: await res.blob() } };
    },
    /**
     * The blank PDF form a draft would give players to fill in and upload through IMPORT (4h2c),
     * made by the server from the draft as it stands (POST /api/systems/form.pdf). Changes nothing.
     */
    formPdf: async (definition: Definition): Promise<Answer<Blob>> => {
      let res: Response;
      try {
        res = await fetcher('/api/systems/form.pdf', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ definition }),
        });
      } catch {
        return { ok: false, error: UNREACHABLE, status: 0 };
      }
      if (!res.ok) {
        const json = await res.json().catch(() => null);
        return { ok: false, status: res.status, error: json && typeof json.error === 'string' ? json.error : UNREACHABLE };
      }
      return { ok: true, value: await res.blob() };
    },
  };
};
