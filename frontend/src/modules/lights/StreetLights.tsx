import React, { useContext, useEffect, useMemo } from 'react';
import type { Material } from 'three';
import { ThemeContext } from '../../theme/themes';
import { bridgeLandings, parseOverpassPoints, type OverpassRow } from '../../utils/overpassHelpers';
import { joinStreets, type Streets } from '../../utils/joinedStreets';
import { waterPoints, type BoundsWaterBody } from '../../utils/mapExportBounds';
import type { RoadSegment } from '../../utils/roadHelpers';
import { signedBuildings, type SignRow } from '../signs/generated/fromMap';
import type { SignedBuilding } from '../signs/generated/placeSigns';
import { lightMeshes } from './lightMesh';
import { lampsAt, placeLights } from './placeLights';
import { raisedLamps } from './raisedLamps';

/** The street lights, crossings, bus stops and vending machines of the map. Where they stand is placeLights.ts, and this only draws them. */
export const StreetLights = React.memo(({ roads, streets, overpasses, water, locations, density, glow }:
  { roads: RoadSegment[]; streets: Streets; overpasses: OverpassRow[]; water: BoundsWaterBody[]; locations: SignRow[]; /** The share of the lamps that are there, 0 to 1. */ density: number; glow: boolean }) => {
  const theme = useContext(ThemeContext);
  // Most changes to the locations are a token that moved. The lights only care about the buildings.
  const found = useMemo(() => JSON.stringify(signedBuildings(locations)), [locations]), buildings = useMemo<SignedBuilding[]>(() => JSON.parse(found), [found]);
  // The map has the outlines of its 2.0 streets. With older ones among them they are worked out here for all, once for as long as the roads stay.
  const outlines = useMemo(() => (streets.joined && roads.every(r => r.joined) ? streets.joined : joinStreets(roads, overpasses.flatMap(bridgeLandings))), [roads, streets, overpasses]);
  const all = useMemo(() => placeLights(roads, buildings, overpasses.map(o => ({ points: parseOverpassPoints(o.points), width: o.width })), water.map(waterPoints), outlines), [roads, buildings, overpasses, water, outlines]);
  // A raised road has all its lamps whatever LIGHT_DENSITY is: they are a part of it.
  const raised = useMemo(() => raisedLamps(overpasses), [overpasses]);
  const shown = useMemo(() => lightMeshes({ ...all, lamps: lampsAt(all.lamps, density), raised }, theme, glow), [all, raised, density, theme, glow]);
  useEffect(() => () => {
    for (const one of shown) {
      one.geometry.dispose();
      (one.material as Material).dispose();
      one.dispose();
    }
  }, [shown]);
  return <group name="street-lights">{shown.map((one, i) => <primitive key={i} object={one} />)}</group>;
});
