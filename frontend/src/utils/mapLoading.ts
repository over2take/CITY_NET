import type { Location } from '../types';
import { isTokenShape } from './mapExportBounds';

/** OPEN: signing in, or refreshing. GM: the one who pressed LOAD. PLAYER: everybody else while they do. */
export type LoadKind = 'open' | 'gm' | 'player';
export type LoadStep = 'place' | 'receive' | 'streets' | 'buildings';
export interface MapLoad {
  kind: LoadKind;
  /** The saved map's name, known only to the GM who loads it: players are never told. */
  name: string;
  step: LoadStep;
  buildings: number;
  /** The server gave no answer. It is asked again by itself. */
  failed: boolean;
  /** The sign waits half a second, so a small map never flashes it. */
  shown: boolean;
}

export const SIGN_AFTER = 500;
/** Once up, it is there long enough to be read. */
export const SIGN_STAYS = 600;
/** The GM's own request was answered, but the server's word to everybody has not come: it is not waited for longer than this. */
export const WORD_WITHIN = 1000;
export const TRY_AGAIN_AFTER = 3000;
/** Drawing this many can hold the browser up, so the sign is there before it starts, however soon the map came. */
export const MANY_ROWS = 1500;

export const loadTitle = ({ kind, name }: Pick<MapLoad, 'kind' | 'name'>) =>
  kind === 'player' ? 'THE GM IS CHANGING THE MAP' : name ? `LOADING ${name}` : 'LOADING THE MAP';

/** The steps up to the one it is at. */
export function loadSteps({ kind, name, step, buildings }: MapLoad): string[] {
  const all: [LoadStep, string][] = [
    ['receive', 'Receive the map'],
    ['streets', 'Draw streets and water'],
    ['buildings', `Draw ${buildings.toLocaleString('en-US')} building${buildings === 1 ? '' : 's'}`],
  ];
  if (kind !== 'open') all.unshift(['place', name ? 'Put the saved map in place' : 'Put the new map in place']);
  return all.slice(0, all.findIndex(([id]) => id === step) + 1).map(([, words]) => words);
}

/** A building of several parts counts once. Tokens, parks and trees aren't buildings. */
export const buildingsIn = (rows: Pick<Location, 'parent_id' | 'shape' | 'name'>[]) =>
  rows.filter(row => !row.parent_id && !isTokenShape(row.shape) && !/^(PARK$|HOLOTREE_)/.test(row.name ?? '')).length;
