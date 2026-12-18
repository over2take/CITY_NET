import { campusLabels, type CampusKind } from './campusLayouts';
import { campusRoles, rowRoles, type BuildingRole } from './buildingSelection';
import { courtChoices, garageEnabled, usesCourtRole } from './openCourts';
import type { CityDetails, GenerateCityOptions } from './types';

type Settings = Pick<GenerateCityOptions, 'layout' | 'sectionType' | 'excludeRoads'> & CityDetails;
export const campusKeys = Object.keys(campusLabels) as CampusKind[];

/** A preset opts into the shared planners explicitly. Keep stored choices intact
 * when the active layout, zoning or a parent switch pauses a feature. */
export function resolveDetails(settings: Settings, preset = { supported: settings.layout === 'METROPOLIS', streetDensity: 80 }) {
  const enabled = preset.supported && settings.sectionType === 'MIXED' && !settings.excludeRoads;
  const alleys = enabled && settings.alleysEnabled !== false;
  const parking = enabled && !!settings.alleyParking;
  const street = parking && settings.streetLots !== false;
  const bays = parking && alleys && settings.alleyBays !== false;
  const garages = enabled && garageEnabled(settings);
  const density = settings.surfaceParkingDensity ?? preset.streetDensity;
  const courts = enabled ? courtChoices(settings) : [];
  const campuses = enabled && settings.campusLayouts
    ? campusKeys.filter(k => settings.campusKinds?.[k] !== false) : [];
  const usesRole = (role: BuildingRole | undefined) => !!role && (
    (alleys && rowRoles.has(role)) || usesCourtRole(courts, role) ||
    (campuses.length > 0 && campusRoles.has(role)));
  return {
    enabled, alleys, parking, street, bays, garages, courts, campuses, usesRole,
    streetDensity: street ? density : 0,
    alleyDetails: alleys ? settings.alleyDetails : undefined,
    courtDetail: enabled ? settings.courtDetail ?? 0 : 0,
    infill: enabled ? settings.campusInfill ?? 0 : 0,
  };
}
