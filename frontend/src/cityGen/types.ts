import type { LibraryModel, ModelRoles } from './buildingSelection';
// Shared types for the city generator.
//
// The generator is a pure pipeline: bounds + options + existing world state
// go in, a set of blocks / roads / buildings comes out. Nothing here touches
// React, the network, or the DOM — persistence is the caller's job.

/** Random source. Injected so generation can be made deterministic in tests. */
export type Rng = () => number;

/** Axis-aligned selection rectangle on the XZ plane. */
export interface Bounds {
  min: { x: number; z: number };
  max: { x: number; z: number };
}

/** One city block produced by the BSP split. x/z is the centre. */
export interface Block {
  x: number;
  z: number;
  w: number;
  d: number;
  /**
   * This is a finished building lot, not a city block — take `w`/`d` as the footprint.
   *
   * The generator normally trims road padding off a block, clamps its aspect toward
   * square and applies a per-zone setback. All three exist to turn a whole city block
   * into one sensible plot. A layout that has already subdivided a block into lots has
   * made those decisions itself, and leaving them on would pad neighbouring lots apart,
   * square up the narrow frontages and pull the row back off the street — undoing the
   * street wall that was the point of subdividing.
   */
  lot?: boolean;
  /** How it is turned, as a building on the map is. Only where streets lean, and only code that says so looks at it. */
  rotation?: number;
}

// Roads reuse the canonical shape from roadHelpers so consolidateRoads and
// the renderer stay the single source of truth for road geometry.
import type { RoadSegment } from '../utils/roadHelpers';
export type { RoadSegment };

import type { OverpassDensity, OverpassSpec } from './bridges';
import type { OverpassRow } from '../utils/overpassHelpers';
import type { Shape } from '../utils/rampShapes';
import type { Polygon } from './water';
import type { LayoutType } from './layouts';
import type { WaterType } from './waterGen';
import type { RoundaboutDensity } from './roundabouts';
export type { OverpassDensity, OverpassSpec };

/** Zoning preset chosen in the admin panel. */
export type SectionType = 'MIXED' | 'CORPO' | 'URBAN' | 'SLUMS' | 'INDUSTRIAL';

/**
 * A generated structure, shaped for POST /api/locations.
 * Deliberately loose — the building generators in Buildings.tsx emit a
 * superset of fields and the API accepts extras.
 */
export interface RawBuilding {
  name: string;
  description?: string;
  x: number;
  y: number;
  z: number;
  width: number;
  depth: number;
  height: number;
  color: string;
  shape: string;
  /** 'ROOT' | 'CORP_ROOT' marks a child that gets grouped under a root. */
  parent_name?: string;
  /** Set by the generator so the caller can group children to their root. */
  temp_block_id?: string;
  polyCount?: number;
  rotation?: number;
  [key: string]: unknown;
}

/** Anything with a footprint that new buildings must avoid. */
export interface Obstacle {
  x: number;
  z: number;
  width: number;
  depth: number;
  /** How it is turned, as on the map. Only checks that say so look at it. */
  rotation?: number;
  /** What it is on the map. Players and NPCs are in the same list as buildings. */
  shape?: string;
}

export interface GenerateCityOptions {
  includeReport?: boolean;
  sectionType: SectionType;
  /**
   * Generate only inside this polygon. `bounds` still frames the work — the split
   * recurses on the bounding box and blocks outside the shape are dropped.
   */
  boundary?: Polygon;
  /** Street layout. Defaults to BSP, which is what generation has always produced. */
  layout?: LayoutType;
  /**
   * Water to generate before laying the city out. Defaults to NONE — generation has
   * never produced water, and defaulting otherwise would put a river through the city
   * of everyone already using the button.
   */
  water?: WaterType;
  /**
   * Give parks ponds. Separate from `water` because it is a different scale of
   * decision — a river reshapes the whole city, a pond is scenery in one plot — and a
   * GM may well want one without the other. Off by default, on the same reasoning.
   */
  parkPonds?: boolean;
  /** Opt into urban courtyards. Omitted individual choices are enabled. */
  openCourts?: boolean;
  campusLayouts?: boolean;
  campusKinds?: Partial<Record<CampusKind, boolean>>;
  modelRoles?: ModelRoles;
  courtKinds?: Partial<Record<OpenCourtKind, boolean>>;
  alleysEnabled?: boolean;
  alleyDetails?: AlleyOptions;
  /** Enable street lots, alley bays and any selected garage courts. */
  parkingEnabled?: boolean;
  /** Legacy master switch, used only when parkingEnabled is absent. */
  alleyParking?: boolean;
  garageDensity?: number;
  /** Subtypes default on so existing Parking preferences keep their meaning. */
  streetLots?: boolean;
  alleyBays?: boolean;
  parkingGarages?: boolean;
  /** Percentage of blocks to check for independent street-access lots. */
  surfaceParkingDensity?: number;
  /** 0 open, 1 lit, 2 landscaped, 3 gatehouse and shelter. */
  courtDetail?: number;
  /** How many of the open spots left in a finished city get something. Off when omitted. */
  openSpots?: OpenSpots;
  /** Maximum satellite buildings per reserved corporate site, from 0 to 3. */
  campusInfill?: number;
  /**
   * Put roundabouts at junctions of major roads. An overlay on the finished network
   * rather than a layout, so it applies whichever layout is chosen. Defaults to 'off'.
   */
  roundabouts?: RoundaboutDensity;
  /** When true, no roads are generated and road collision is skipped. */
  excludeRoads: boolean;
  /** How freely roads bridge the water they cross. Defaults to 'normal'. */
  overpassDensity?: OverpassDensity;
  /** Raise one wide street over the other where they cross, if there is room. METROPOLIS only. Off when omitted. */
  overpasses?: boolean;
  /** What the ramps of the highway may look like, each where it fits. With none it gets no ramps. Omitted, it has the straight ones it always had, and
   * a city in neighborhoods has no highway. */
  ramps?: Shape[];
  /** Neighborhoods with streets that run their own way. METROPOLIS only, and off when omitted. An area without room for
   * two is made without them. */
  neighborhoods?: 'few' | 'normal' | 'many';
}

export interface GenerateCityContext {
  library?: LibraryModel[];
  /** Existing locations, used to seed the collision grid. */
  locations: Obstacle[];
  /** Existing roads, merged with new ones for collision and consolidation. */
  roads: RoadSegment[];
  /**
   * Water body rows as served by the API (outline in `points_json`).
   * Buildings avoid them and roads stop at the shore. Omit for dry land.
   */
  waterBodies?: unknown[];
  /** Raised road rows as served by the API. METROPOLIS lays its streets and buildings around those in its area. */
  overpasses?: OverpassRow[];
}

/** Metropolis local streets carry two lanes. Only the center of the service
 * corridor is paved. Keep its shoulders free of buildings and parked cars. */
export const LOCAL_STREET_WIDTH = 4;
export const ALLEY_PAVEMENT_WIDTH = LOCAL_STREET_WIDTH / 2 * 1.25;

/** Keep the district plan stable. A lane describes the smaller parcels
 * actually used by its buildings, keyed by their temporary grouping IDs. */
export interface ServiceAlley extends Block {
  value?: number;
  marked?: boolean;
  /** For tapered blocks w spans the side streets, d is perpendicular clearance. */
  slope?: number;
  lots: (Block & { plotId: string })[];
}

export type OpenCourtKind = 'market' | 'garden' | 'garage';
export interface OpenCourt { kind: OpenCourtKind; site: Block; passage: Block; plotPrefix: string }

export type CityDetails = Pick<GenerateCityOptions, 'campusLayouts' | 'campusKinds' | 'openCourts' | 'courtKinds' | 'alleyDetails' | 'alleysEnabled' | 'parkingEnabled' | 'garageDensity' | 'alleyParking' | 'streetLots' | 'alleyBays' | 'parkingGarages' | 'surfaceParkingDensity' | 'courtDetail' | 'campusInfill' | 'openSpots'>;
export type OpenSpots = 'off' | 'half' | 'most' | 'all';

export interface GenerateCityResult {
  report?: PlacementRow[];
  /** Optional count of distinct parking areas, independent of stripe and car counts. */
  parkingAreas?: { street: number; alley: number; garages: number };
  /** Unbuilt service lanes. Planning geometry only, never saved as roads. */
  alleys?: ServiceAlley[];
  alleyCounts?: Record<AlleyKind, number>;
  openCourts?: OpenCourt[];
  campusLayouts?: CampusLayout[];
  /** Open corporate courts. Planning geometry only, never saved as obstacles. */
  plazas?: Block[];
  blocks: Block[];
  /** Roads ready to POST, trimmed at any shoreline. Empty when excludeRoads. */
  roads: RoadSegment[];
  buildings: RawBuilding[];
  /** Bridges spanning water crossings that qualified. */
  overpasses: OverpassSpec[];
  /** Water the run generated, for the caller to persist. Empty unless asked for. */
  waterBodies: Polygon[];
}

export type CivicSelector = (site: Block, roll: number, setting: 'plot' | 'island') => RawBuilding[] | undefined;

export type IndustrialSelector = (site: Block, roll: number, padHeight: number) => RawBuilding[] | undefined;

export type CampusKind = 'twin' | 'union' | 'cascade';
export interface CampusLayout {
  kind: CampusKind;
  anchor: number;
  site: Block;
  passage: Block;
  designs: string[];
}

export type AlleyKind = 'markings' | 'utility' | 'bins' | 'loading' | 'vehicles';
export type AlleyOptions = { density: number } & Record<AlleyKind, boolean>;

export type PlacementRow = { label: string; sites: { x: number; z: number }[]; hint?: string };
