import { pointInWater, type WaterPolygon } from '../cityGen/water';
import { isTokenShape } from './mapExportBounds';

/** Up to here the water, drawn a few pixels nearer the camera than it is, covers what stands in it: a dock's quay. */
const LOW = 2;

/** Whether a low part of a structure, not a token, stands in this water. */
export const standsLowIn = (water: WaterPolygon[], places: { shape?: string; x: number; y: number; z: number; height: number }[]) =>
  places.some(p => p.y + p.height > 0 && p.y + p.height <= LOW && !isTokenShape(p.shape ?? 'box') && pointInWater(water, p.x, p.z));
