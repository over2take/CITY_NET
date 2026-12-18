import { neighborhoodModels, orient, selectBuilding, type BuildingModel, type BuildingRole } from './buildingSelection';
import { envelope, faceStreet } from './frontage';
import { seedFrom, stageRng } from './rng';
import type { planAlley } from './alleys';
import type { Block, CityDetails, OpenCourt, OpenCourtKind, RawBuilding, RoadSegment } from './types';

const courtRoles = new Set<BuildingRole>(['residential', 'storefront', 'civic']);
const defaults = neighborhoodModels(courtRoles);

export function courtModels(custom: BuildingModel[]) {
  return [...defaults, ...custom.filter(m => courtRoles.has(m.role))];
}

export function usesCourtRole(choices: OpenCourtKind[], role: BuildingRole) {
  return choices.length > 0 && courtRoles.has(role) && (role !== 'civic' || choices.includes('market'));
}

type Plan = NonNullable<ReturnType<typeof planAlley>>;

export const OPEN_COURT_KINDS = ['market', 'garden', 'garage'] as const;

export function garageEnabled(options: CityDetails) {
  return !!options.alleyParking && options.parkingGarages !== false;
}

export function courtChoices(options: CityDetails): OpenCourtKind[] {
  if (!options.openCourts) return [];
  return OPEN_COURT_KINDS.filter(kind =>
    options.courtKinds?.[kind] !== false && (kind !== 'garage' || garageEnabled(options)));
}

/** Local X runs along the shopfronts, positive Z faces the boulevard.
 * Keep the pedestrian cut six units wide even as the parcels scale. */
export function planOpenCourt(site: Block, plan: Plan, front: number, first: number,
  kind: OpenCourtKind, boulevard?: RoadSegment, models = defaults, recent: ReadonlySet<string> = new Set()) {
  const seed = seedFrom([site.x, site.z, site.w, site.d].join('/'));
  const used = new Set<string>();
  const { alongX, low, high } = plan;
  const half = plan.halfLot(site, front);
  const w = (alongX ? half.w : half.d) / 2;
  const depth = (side: number) => {
    const lot = plan.halfLot(site, side);
    return (alongX ? lot.d : lot.w) + Math.min(plan.lane.w, plan.lane.d) / 2;
  };
  const d = Math.min(depth(front), depth(-front));
  if (w < 31 || d < 22 || (kind === 'garage' && (w < 39 || d < 28))) return;
  const x = alongX ? half.x : site.x, z = alongX ? site.z : half.z;
  const yaw = alongX ? (front > 0 ? 0 : Math.PI) : front * Math.PI / 2;
  const c = Math.round(Math.cos(yaw)), s = Math.round(Math.sin(yaw));
  const id = 'gen_open_' + first + '_';
  const parts: RawBuilding[] = [];
  const localRoad = boulevard && {
    ...boulevard, x1: front * (boulevard.x1 - x), x2: front * (boulevard.x2 - x),
    z1: front * (boulevard.z1 - z), z2: front * (boulevard.z2 - z),
  };
  function add(group: RawBuilding[], key: string, name = 'URBAN') {
    for (const p of group) {
      parts.push({ ...p, name, temp_block_id: id + key, rotation: (p.rotation ?? 0) + yaw,
        x: x + c * p.x + s * p.z, z: z - s * p.x + c * p.z });
    }
  }
  function building(key: string, role: BuildingRole, l: number, r: number, b: number, f: number,
    wing = 0, street = false) {
    const lot = { x: (l + r) / 2, z: (b + f) / 2, w: r - l, d: f - b };
    const local = { x: 0, z: 0, w: wing ? lot.d : lot.w, d: wing ? lot.w : lot.d };
    const roll = stageRng(seed, 'court-' + kind + '-' + key);
    const choice = selectBuilding(models, role, local, roll, used, recent, .82)
      ?? selectBuilding(models, role, local, roll, new Set(), recent, .82);
    if (!choice) return false;
    const original = orient(choice.parts, lot, !wing, wing || 1);
    const group = street && localRoad ? faceStreet(original, lot, localRoad, 1) : original;
    if (!group || group.some(part => {
      const box = envelope(part);
      return Math.abs(box.x) - box.width / 2 < 3 || box.z - box.depth / 2 < b - .01;
    })) return false;
    used.add(choice.key);
    add(group.map(p => ({ ...p, design: choice.key })), key, street && kind !== 'garden' ? 'MARKETS' : 'URBAN');
    return true;
  }

  const back = -d * .38, shop = d * .59;
  const gap = Math.max(5, w * .13);
  for (const side of [-1, 1]) {
    const left = side < 0, l = left ? -w : gap, r = left ? -gap : w;
    const count = kind === 'garden' && !left ? 1 : 2;
    const pitch = (r - l) / count;
    for (let i = 0; i < count; i++) {
      const role = kind === 'garden' && !i ? 'residential' : 'storefront';
      if (!building('shop' + side + '_' + i, role, l + pitch * i + 1, l + pitch * (i + 1) - 1,
        shop, d - .5, 0, true)) return;
    }
    if (kind === 'garage' && left) {
      add(parkingDeck(l + 1, r - 2, -d + 1, back + 2), 'deck');
    } else {
      const anchor = !left && kind === 'market' ? 'civic' : 'residential';
      if (!building('anchor' + side, anchor, l + 1, r - 1, -d + 1, back)) return;
    }
    const wing = kind === 'market' || (kind === 'garden' && left);
    if (wing && !building('wing' + side, left ? 'storefront' : 'residential',
      left ? -w + 1 : w * .59, left ? -w * .59 : w - 1, back + 2, d * .18, side)) return;
    const edge = w * (wing ? .52 : .82);
    const garden: RawBuilding[] = [];
    function detail(u: number, v: number, width: number, depth: number, height: number, shape = 'box') {
      garden.push({ x: side * u, z: v, y: 0, width, depth, height, shape, name: '', color: '',
        ...(garden.length ? { parent_name: 'ROOT' } : {}) });
    }
    for (const v of [-d * .16, d * .2]) {
      if (kind !== 'market') detail((edge + 6) / 2, v, edge - 6, 2.5, .65);
      for (let u = 8; u <= edge - 1; u += 7) detail(u, v, 2.6, 2.6, 4, 'pyramid');
    }
    if (kind !== 'market') detail(7, 0, 1, 4, .9);
    add(garden, 'garden' + side);
  }
  // Save from centerline to centerline so the renderer can clip to either sidewalk.
  const start = alongX ? low.z1 : low.x1;
  const end = boulevard ? boulevard.z1 + (x - boulevard.x1) *
    (boulevard.z2 - boulevard.z1) / (boulevard.x2 - boulevard.x1) : high.z1;
  const a = boulevard && front < 0 ? end : start;
  const b = alongX ? (front > 0 ? end : high.z1) : high.x1;
  const passage = alongX ? { x, z: (a + b) / 2, w: 6, d: b - a }
    : { x: (a + b) / 2, z, w: b - a, d: 6 };
  const court: OpenCourt = { site, kind, passage, plotPrefix: id };
  return { parts, court, used };
}

export function chooseCourt(site: Block, value: number, choices: readonly OpenCourtKind[]) {
  const rng = stageRng(seedFrom([site.x, site.z, site.w, site.d].join('/')), 'open-court');
  if (rng() >= .52) return;
  const weights = choices.map(k => k === 'garage' ? (value >= .36 ? .55 : .15)
    : (k === 'garden') === (value < .36) ? 2 : 1);
  let pick = rng() * weights.reduce((sum, weight) => sum + weight, 0);
  return choices.find((_, i) => (pick -= weights[i]) < 0);
}

/** Four open decks with alternating ramps and a clear side-street entrance. */
function parkingDeck(l: number, r: number, b: number, f: number) {
  const parts: RawBuilding[] = [];
  const sx = (r - l) / 40, sz = (f - b) / 29;
  function box(u: number, v: number, w: number, d: number, y: number, h: number, tilt = 0) {
    parts.push({ x: l + u * sx, z: b + v * sz, width: w * sx, depth: d * sz, y, height: h,
      rotation_z: tilt, color: '', shape: 'box', name: '', design: 'West Deck',
      ...(parts.length ? { parent_name: 'ROOT' } : {}) });
  }
  for (let i = 0; i < 4; i++) {
    const y = i * 3.5;
    box(20, 18.5, 40, 21, y, .55);
    for (const u of [5, 35]) box(u, 4, 10, 8, y, .55);
    if (i < 3) box(20, 4, Math.hypot(20, 3.5 / sx), 6.8, y + 1.75, .55,
      (i % 2 ? -1 : 1) * Math.atan2(3.5, 20 * sx));
    box(20, 28.6, 40, .7, y + .55, 1);
    box(20, .4, 40, .7, y + .55, 1);
  }
  for (const u of [1, 13, 26, 39]) for (const v of [1, 16, 28]) box(u, v, 1, 1, 0, 11);
  box(36, 13, 6, 7, 0, 14);
  for (let u = 3; u <= 36; u += 3) box(u, 24, .12, 5, 11.06, .06);
  for (const u of [4.5, 10.5, 13.5, 28.5, 31.5]) box(u, 24, 1.8, 4, 11.1, 1);
  return parts;
}
