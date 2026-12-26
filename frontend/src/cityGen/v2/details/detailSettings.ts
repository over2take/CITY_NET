import { standaloneDesigns } from '../parking/garageCatalog';
import { campusLabels, type CampusKind } from '../sites/campusLayouts';
import { campusRoles, rowRoles } from '../buildings/modelSelection';
import { type BuildingRole } from '../../buildingSelection';
import { courtChoices, usesCourtRole } from '../sites/openCourts';
import type { CityDetails, GenerateCityOptions, OpenSpots } from '../../types';
import type { GarageDesign } from '../parking/garageSites';

export interface ParkingPreset {
  streetDensity: number;
  garageDensity?: number;
  designs?: readonly GarageDesign[];
  parking?: boolean;
  features?: Partial<Record<'street' | 'bays' | 'garages', boolean>>;
}

type DetailPreset = ParkingPreset & { supported?: boolean };

type Settings = Pick<GenerateCityOptions, 'layout' | 'sectionType' | 'excludeRoads'> & CityDetails;
export const OPEN_SPOTS: Record<OpenSpots, number> = { off: 0, half: .5, most: .75, all: 1 };
/** What the generator does with the open spots until the GM picks something. */
export const spotsChosen = (details: CityDetails): OpenSpots => details.openSpots ?? 'most';
export const campusKeys = Object.keys(campusLabels) as CampusKind[];

/** A preset opts into the shared planners explicitly. Keep stored choices intact
 * when the active layout, zoning or a parent switch pauses a feature. */
export function resolveDetails(settings: Settings, preset: DetailPreset = {
  streetDensity: 80, garageDensity: 25, designs: standaloneDesigns,
}) {
  const supported = preset.supported ?? settings.layout === 'METROPOLIS';
  const enabled = supported && settings.sectionType === 'MIXED' && !settings.excludeRoads;
  const alleys = enabled && settings.alleysEnabled !== false;
  const parking = enabled && (settings.parkingEnabled ?? settings.alleyParking ?? preset.parking ?? false);
  const street = parking && preset.features?.street !== false && settings.streetLots !== false;
  const bays = parking && alleys && preset.features?.bays !== false && settings.alleyBays !== false;
  const garages = parking && preset.features?.garages !== false && settings.parkingGarages !== false;
  const density = settings.surfaceParkingDensity ?? preset.streetDensity;
  const courts = enabled ? courtChoices(settings, garages) : [];
  const campuses = enabled && settings.campusLayouts
    ? campusKeys.filter(k => settings.campusKinds?.[k] !== false) : [];
  const usesRole = (role: BuildingRole | undefined) => !!role && (
    (alleys && rowRoles.has(role)) || usesCourtRole(courts, role) ||
    (campuses.length > 0 && campusRoles.has(role)));
  return {
    enabled, alleys, parking, street, bays, garages, courts, campuses, usesRole,
    // Only presets with standalone meshes may claim space outside Garage Court.
    designs: garages ? preset.designs ?? [] : [],
    garageDensity: garages ? settings.garageDensity ?? preset.garageDensity ?? 0 : 0,
    streetDensity: street ? density : 0,
    alleyDetails: alleys ? settings.alleyDetails : undefined,
    courtDetail: enabled ? settings.courtDetail ?? 0 : 0,
    infill: enabled ? settings.campusInfill ?? 0 : 0,
    /** The share of them that gets something. */
    openSpots: enabled ? OPEN_SPOTS[settings.openSpots ?? 'off'] : 0,
  };
}
