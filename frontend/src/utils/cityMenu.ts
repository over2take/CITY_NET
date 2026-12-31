import type { LayoutType, WaterType } from '../cityGen';
import { alleyDefaults, alleyLabels, type AlleyKind } from '../cityGen/v2/blocks/alleyDetails';
import type { resolveDetails } from '../cityGen/v2/details/detailSettings';
import { campusLabels } from '../cityGen/v2/sites/campusLayouts';
import { roomFor, roomNeeded, type NeighborhoodAmount } from '../cityGen/v2/neighborhoods/plan';
import type { Bounds, CityDetails } from '../cityGen/types';
import type { Spot } from './cityArea';
import { SHAPES, type Shape } from './rampShapes';

// CITY_GENERATOR's menu (docs/mockups/city-menu.html, all A, 2026-12-25): its pages, its lists, what the ? beside each setting says, and the short
// line under a setting that says what its cog holds. The components only draw it.

export type CityPage = 'PLAN' | 'STREETS' | 'BLOCKS' | 'RESULT';
type Active = ReturnType<typeof resolveDetails>;

/** The layouts with blocks of their own to set up. */
export const hasBlocks = (layout: LayoutType) => layout === 'METROPOLIS';
/** A legacy layout has no BLOCKS page: nothing on it does anything there. */
export const cityPages = (layout: LayoutType): CityPage[] => ['PLAN', 'STREETS', ...(hasBlocks(layout) ? ['BLOCKS' as const] : []), 'RESULT'];

export const DEFAULT_LAYOUT: LayoutType = 'METROPOLIS';
/** Street layouts offered, with what each one reads as. The 2.0 ones come first. */
export const LAYOUT_GROUPS: { label: string; options: { value: LayoutType; label: string }[] }[] = [
  { label: '2.0', options: [
    { value: 'METROPOLIS', label: 'METROPOLIS — BLOCKS & BOULEVARDS (DEFAULT)' },
  ] },
  { label: 'Legacy', options: [
    { value: 'BSP', label: 'ORGANIC — IRREGULAR BLOCKS' },
    { value: 'GRID', label: 'GRID — PLANNED, SQUARE BLOCKS' },
    { value: 'SUPERBLOCK', label: 'SUPERBLOCK — TOWER IN PARK' },
    { value: 'RING', label: 'RING — BELTWAYS AND SPOKES' },
    { value: 'VORONOI', label: 'ORGANIC_CELLS — GREW, NOT PLANNED' },
    { value: 'PERIMETER', label: 'DOWNTOWN — DENSE BLOCKS, STREET WALL' },
  ] },
];

/** NONE is the default and the off switch, rather than a check box that could disagree with it. */
export const WATERS: WaterType[] = ['NONE', 'RIVER', 'COAST', 'LAKE'];

export type Neighborhoods = 'off' | NeighborhoodAmount;
/** NORMAL to start with, as the mockup was approved. */
export const NEIGHBORHOODS: Neighborhoods[] = ['off', 'few', 'normal', 'many'], DEFAULT_NEIGHBORHOODS: Neighborhoods = 'normal';
/** Whether the next city gets any. An area that isn't picked yet counts as large enough. */
export const makesNeighborhoods = (amount: Neighborhoods, area: Spot[] | null) => amount !== 'off' && (!area || roomFor(amount, area));
/** What stands under NEIGHBORHOODS when the area picked is too small for them. */
export const neighborhoodsNote = (amount: Neighborhoods, area: Spot[] | null) => amount === 'off' || makesNeighborhoods(amount, area) ? undefined
  : `THIS AREA IS TOO SMALL, SO IT IS MADE AS WITH OFF. NEEDS ABOUT ${roomNeeded(amount)} × ${roomNeeded(amount)}`;

/** What each shape of ramps is, beside its tick. */
export const RAMP_SAYS: Record<Shape, string> = {
  DIAMOND: 'Four ramps. The least room.',
  'TWO LOOPS': 'Six ramps, two of them loops.',
  CLOVERLEAF: 'Eight ramps, four of them loops. The most room.',
  'NEAR SIDE': 'Two ramps, where a street ends at it.',
  TRUMPET: 'Four ramps, one a loop, where a street ends at it.',
};
/** What stands under OVERPASSES: the shapes that are ticked. */
export const rampsNote = (shapes: readonly Shape[]) => !shapes.length ? 'NO RAMPS TICKED: THE HIGHWAY GETS NONE'
  : `RAMPS: ${shapes.length === SHAPES.length ? `ALL ${SHAPES.length} SHAPES` : SHAPES.filter(s => shapes.includes(s)).join(' · ')}`;

const ROLES = ' Your own models can stand here too: give them a role in + COMBINE_STRUCTURES.';
/** What the ? beside each setting says. */
export const CITY_SETTING_HELP = {
  LAYOUT: 'How the streets run. The 2.0 layouts come first. The legacy ones are the older generator, as it always was.',
  ZONING: 'What kind of buildings go up. MIXED has all of them, each in its own part of the city.',
  AREA: 'Drag a rectangle on the map, or draw any shape. A size typed here, 1 to 1,000, keeps the middle where it is. Once a city is made, NEW_AREA picks another place.',
  SEED: 'Same seed, same area and same settings make the same city. Leave it empty for a new one each time.',
  ROADS: 'OFF places buildings only.',
  NEIGHBORHOODS: 'Each part of the city gets streets and buildings that run their own way, with a wide street between two of them. FEW makes large ones, MANY small ones. OFF runs every street one of two ways, as before 2.1. There the same seed still makes the same city, if DIAMOND is all that is ticked behind the cog of OVERPASSES.',
  BRIDGES: 'How often a road that reaches water is carried over it. Very wide water never is.',
  OVERPASSES: 'A highway from edge to edge above the wide streets, where there is a way across. It is the bridge itself where it crosses a river. Its ramps take the shapes you tick behind the cog, wherever each has room, and RESULT says where they are. Inside a loop stand trees, a works yard or a storage yard. Not every city has room for a highway. With NEIGHBORHOODS off, one wide street may go over the other instead. Highways and overpasses you drew in DRAW_ROADS stay where they are, ON or OFF: the city goes around them, and then plans no highway of its own.',
  ROUNDABOUTS: 'Where wide streets meet, with a monument or trees in the middle.',
  WATER: 'Goes in before the streets, which go around it: a river through the city, a coast on one edge, or a lake inside it. NONE keeps what you drew yourself.',
  PARK_PONDS: 'Some parks get a pond. It changes no streets.',
  ALLEYS: 'Paved lanes behind rows of buildings, where there is room. Off, there are no street rows either. The markings and equipment work without PARKING.' + ROLES,
  PARKING: 'Lots along the streets, parking in the alleys, and garages. 0% makes none, 100% tries every block.',
  OPEN_COURTS: 'Blocks built around an open middle. They can take the place of street rows.' + ROLES,
  CAMPUSES: 'Large company sites laid out as one. They take some sites from INFILL.' + ROLES,
  TERRACES: 'What stands on the plazas in front of company towers, with or without OPEN_COURTS.',
  INFILL: 'How many smaller buildings may go on the edges of a standard company site.',
  OPEN_SPOTS: 'How much of what is left empty on the blocks gets a landing pad, food court, ball court, container homes, tanks, a holo globe or an unfinished tower, by the type of block.',
  GENERATE: 'GENERATE_CITY_GRID fills open space. REGENERATE first takes away what was generated in the area, and asks before it does.',
};
export type CitySetting = keyof typeof CITY_SETTING_HELP;

/** Short names, so one line holds all of them. */
export const TERRACE_KINDS = ['OPEN', 'LIGHTS', 'LIGHTS + TREES', 'LIGHTS + TREES + GATEHOUSE'];
export const ALLEY_KINDS = Object.keys(alleyLabels) as AlleyKind[];

const joined = (parts: (string | false)[], none: string) => parts.filter(Boolean).join(' · ') || none;

/** What stands under a setting that is on: what its cog holds, in a few words. */
export const settingNotes = {
  ALLEYS: ({ alleyDetails = alleyDefaults }: CityDetails) => {
    const on = ALLEY_KINDS.filter(kind => alleyDetails[kind]).length;
    return on && alleyDetails.density ? `${on} OF ${ALLEY_KINDS.length} DETAILS · ${alleyDetails.density}%` : 'PLAIN, NO DETAILS';
  },
  PARKING: (active: Active) => joined([
    active.streetDensity > 0 && `STREET ${active.streetDensity}%`, active.bays && 'ALLEYS',
    active.designs.length > 0 && active.garageDensity > 0 && `GARAGES ${active.garageDensity}%`,
    active.courts.includes('garage') && 'GARAGE COURT',
  ], 'NOTHING PICKED: NO PARKING IS MADE'),
  OPEN_COURTS: (active: Active) => joined(active.courts.map(kind => kind.toUpperCase()), 'NOTHING PICKED: NO COURTS ARE MADE'),
  CAMPUSES: (active: Active) => joined(active.campuses.map(kind => campusLabels[kind].toUpperCase()), 'NOTHING PICKED: NONE ARE MADE'),
};

/** The size of the area dragged, or how it is being picked: the start of the line above the buttons. */
export function areaNote(mode: 'rect' | 'draw', bounds: Bounds | null | undefined, points: number): string {
  if (mode === 'draw') return points > 2 ? 'DRAWN AREA' : 'NO AREA';
  return bounds ? `${Math.round(Math.abs(bounds.max.x - bounds.min.x))} × ${Math.round(Math.abs(bounds.max.z - bounds.min.z))}` : 'NO AREA';
}
