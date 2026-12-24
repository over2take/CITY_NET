export const ZONE_TYPE_NAMES: ReadonlySet<string> = new Set(['CORPO', 'URBAN', 'SLUMS', 'INDUSTRIAL', 'PARK', 'HOLOTREE_TRUNK', 'HOLOTREE_CANOPY', 'LANDMARK', 'MARKETS', 'CUSTOM']);

export const isUserDefinedName = (name: string | undefined | null) =>
  !!name && name.trim() !== '' && !ZONE_TYPE_NAMES.has(name.trim());

export const getStructLabel = (loc: any) => {
  const prefix = loc.name && ZONE_TYPE_NAMES.has(loc.name.trim()) && !loc.name.trim().startsWith('HOLOTREE_') ? loc.name.trim() : '';
  return prefix ? `${prefix}_struct_${loc.id}` : `STRUCT_${loc.id}`;
};

interface Box { x: number; y?: number | null; z: number; width?: number | null; height?: number | null; depth?: number | null }

/** What ZOOM TO aims at for something of one or more boxes, a building with its parts or a district: the middle of all of it, and its longest side. */
export const zoomTo = (boxes: Box[]): { pos: [number, number, number]; size: number } => {
  const span = (at: (b: Box) => number, long: (b: Box) => number) => [Math.min(...boxes.map(at)), Math.max(...boxes.map((b) => at(b) + long(b)))];
  const [w, h, d] = [(b: Box) => b.width || 2, (b: Box) => b.height || 2, (b: Box) => b.depth || 2];
  const sides = [span((b) => b.x - w(b) / 2, w), span((b) => b.y || 0, h), span((b) => b.z - d(b) / 2, d)];
  const [x, y, z] = sides.map(([from, to]) => (from + to) / 2);
  return { pos: [x, y, z], size: Math.max(...sides.map(([from, to]) => to - from)) };
};
