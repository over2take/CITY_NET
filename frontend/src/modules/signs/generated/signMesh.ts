import * as THREE from 'three';
import type { Frame, PlacedSign } from './placeSigns';
import { BANNER_LIGHT, CELLS, NEON, SHEET, cellOf, type Cell, type CellKind } from './sheet';
import type { NameSheet } from './names';
import { artKey, type SignArt } from './signArt';

// Every generated sign on the map is one mesh with one image, so a city full of them goes to the screen in one go. Each sign tells the shader
// where its picture is, its color and how it moves.

/** What kind of thing a sign is to the shader: a plain picture, neon that gets its color here, a soft light, a screen with scan lines, or a tube
 * of light. */
const PICTURE = 0, LIT = 1, LIGHT = 2, SCREEN = 3, TUBE = 4;
const LOOK: Record<CellKind, number> = { banner: SCREEN, screen: SCREEN, shop: PICTURE, corp: PICTURE, poster: PICTURE, neon: LIT, door: LIT, blade: LIT, line: TUBE, halo: LIGHT };
const MOTION = { still: 0, flicker: 1, change: 2 };
/** How far on the picture is that a banner or a screen changes to. */
const NEXT: Partial<Record<CellKind, number>> = { banner: 3, screen: 1 };

const VERTEX = `
#include <common>
#include <fog_pars_vertex>
#include <logdepthbuf_pars_vertex>
attribute vec4 cell;
attribute vec4 next;
attribute vec3 tint;
attribute vec4 way;
varying vec2 vAt;
varying vec4 vCell;
varying vec4 vNext;
varying vec3 vTint;
varying vec4 vWay;
varying vec2 vSize;
void main() {
  vAt = vec2(uv.x, 1. - uv.y);
  vCell = cell;
  vNext = next;
  vTint = tint;
  vWay = way;
  vSize = vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz));
  vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(position, 1.);
  gl_Position = projectionMatrix * mvPosition;
  #include <logdepthbuf_vertex>
  #include <fog_vertex>
}`;

const FRAGMENT = `
#include <common>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
uniform sampler2D sheet;
uniform sampler2D names;
uniform float time;
uniform float moving;
varying vec2 vAt;
varying vec4 vCell;
varying vec4 vNext;
varying vec3 vTint;
varying vec4 vWay; // how it moves, its own number, what it is, and 1 for a name
varying vec2 vSize;
float hash(float n) { return fract(sin(n * 91.7) * 4375.5); }
vec4 look(vec2 at, vec2 dx, vec2 dy) { return vWay.w > .5 ? textureGrad(names, at, dx, dy) : textureGrad(sheet, at, dx, dy); }
void main() {
  #include <logdepthbuf_fragment>
  float own = vWay.y, kind = vWay.z;
  bool lit = kind > .5 && kind < 1.5, light = kind > 1.5 && kind < 2.5, screen = kind > 2.5 && kind < 3.5, tube = kind > 3.5;
  vec2 p = vAt, dx = dFdx(vAt) * vCell.zw, dy = dFdy(vAt) * vCell.zw;
  vec4 c = vCell;
  // The next picture comes in slices, every 13 seconds.
  if (moving > .5 && vWay.x > 1.5) {
    float t = time / 13. + own * 7., f = fract(t);
    bool odd = mod(floor(t), 2.) > .5, turned = f > .94 && hash(floor(vAt.y * 26.) + floor(t)) < (f - .94) / .06;
    if (odd != turned) c = vNext;
    if (turned && f < .99) p.x = fract(p.x + .02 * sin(vAt.y * 90.));
  }
  // A glitch, for each sign about once in three minutes: for under a second the picture slips sideways in slices and its colors come apart.
  // It never flashes.
  float torn = 0., slip = clamp(vSize.y / vSize.x, .3, 1.);
  if (moving > .5 && !light && !tube) {
    float t = time / 8. + own * 13., f = fract(t) * 8.;
    if (f < .8 && hash(floor(t) * .37 + own * 5.) < .05) torn = 1. + floor(f * 7.);
  }
  if (torn > 0.) {
    float r = hash(floor(vAt.y * max(5., min(vSize.y * 3., 16.))) + torn * 3.1 + own * 7.);
    if (r < .5) p.x = fract(p.x + (hash(r * 17. + torn) - .5) * .3 * slip);
  }
  vec4 k = look(c.xy + p * c.zw, dx, dy);
  vec3 white = vec3(k.r);
  if (torn > 0.) {
    vec4 a = look(c.xy + vec2(min(p.x + .03 * slip, 1.), p.y) * c.zw, dx, dy), b = look(c.xy + vec2(max(p.x - .03 * slip, 0.), p.y) * c.zw, dx, dy);
    white = vec3(a.r, k.r, b.r);
    k = vec4(a.r, k.g, b.b, max(k.a, max(a.a, b.a)));
  }
  if (lit) {
    float on = 1.;
    if (moving > .5 && vWay.x > .5 && vWay.x < 1.5 && hash(floor(time * .35 + own * 9.)) >= .55 && hash(floor(time * 11. + own * 50.) + own) < .4) on = .18;
    k.rgb = (vTint * white * 1.08 + smoothstep(vec3(.72), vec3(1.), white) * .62) * mix(.22, 1., on);
  } else if (light) {
    k = vec4(vTint * k.r * .62, 0.);
  } else if (tube) {
    // A thin bright line in a soft glow. Farther off it gets fainter, never narrower than a dot of the screen, so it doesn't break up.
    float d = abs(vAt.x - .5) * vSize.x, dot1 = fwidth(vAt.x) * vSize.x, wide = max(.07, dot1 * .75), core = (1. - smoothstep(wide - dot1 * .5, wide + dot1 * .5, d)) * .07 / wide;
    float end = smoothstep(0., .5, min(vAt.y, 1. - vAt.y) * vSize.y), soft = pow(max(0., 1. - d / (vSize.x * .5)), 2.);
    k = vec4((vTint * .9 + .3) * max(core, .35 * step(d, wide)) + vTint * soft * .3, 0.) * end;
  }
  // Scan lines, at least four dots of the screen apart however far away it is, and a soft band of light that rolls down slowly.
  if (screen) {
    float q = vAt.y * vSize.y, z = log2(max(fwidth(q) * 4., .11)), e = exp2(floor(z) + 1.);
    k.rgb *= 1. - .34 * mix(.5 + .5 * cos(q / e * 6.2832), .5 + .5 * cos(q / e * 3.1416), fract(z));
    k.rgb *= 1. + .22 * moving * smoothstep(.16, 0., abs(fract(vAt.y - time * .09 + own) - .5));
  }
  #ifdef USE_FOG
    k.rgb = mix(k.rgb, fogColor * k.a, smoothstep(fogNear, fogFar, vFogDepth));
  #endif
  gl_FragColor = k;
}`;

/** A color as the image has it, with nothing done to it. */
const raw = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);

/** What each sign tells the shader, and where it stands. The lights come first, so none of them washes over a sign. A picture of the GM's own keeps
 * its colors, where the app's neon gets one here, and the light around a banner is the banner's. */
export function signData(signs: PlacedSign[], names: NameSheet, art: SignArt[] = []) {
  const mine = new Map(art.map(a => [artKey(a), a.light]));
  const list = [...signs.filter(s => s.kind === 'halo'), ...signs.filter(s => s.kind !== 'halo')], count = list.length;
  const cell = new Float32Array(count * 4), next = new Float32Array(count * 4), tint = new Float32Array(count * 3), way = new Float32Array(count * 4), place = new Float32Array(count * 16);
  // A little in from the edge, so a picture's neighbor never shows.
  const inside = (c: Cell, sheet: { width: number; height: number }) => [(c.x + 1.5) / sheet.width, (c.y + 1.5) / sheet.height, (c.width - 3) / sheet.width, (c.height - 3) / sheet.height];
  const at = new THREE.Object3D();
  at.rotation.order = 'YXZ';
  list.forEach((s, i) => {
    const own = s.name === undefined ? undefined : names.cells.get(s.name), on = own ? NEXT.door : NEXT[s.kind];
    cell.set(own ? inside(own, names) : inside(cellOf(s.kind, s.cell), SHEET), i * 4);
    next.set(on ? inside(cellOf(s.kind, (s.cell + on) % CELLS[s.kind].count), SHEET) : cell.subarray(i * 4, i * 4 + 4), i * 4);
    tint.set(raw(s.banner === undefined ? NEON[s.tint] : mine.get(artKey({ kind: 'banner', cell: s.banner })) ?? BANNER_LIGHT[s.banner]), i * 3);
    way.set([MOTION[s.motion], s.seed, LOOK[s.kind] === LIT && !own && mine.has(artKey(s)) ? PICTURE : LOOK[s.kind], own ? 1 : 0], i * 4);
    at.position.set(s.x, s.y, s.z);
    at.rotation.set(s.down ? -Math.PI / 2 : 0, s.yaw, 0);
    at.scale.set(s.width, s.height, 1);
    at.updateMatrix();
    at.matrix.toArray(place, i * 16);
  });
  return { count, cell, next, tint, way, place };
}

export interface SignTextures { sheet: THREE.Texture; names: THREE.Texture | null }
export const signUniforms = () => ({ ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), sheet: { value: null as THREE.Texture | null }, names: { value: null as THREE.Texture | null }, time: { value: 0 }, moving: { value: 0 } });

export function signMesh(signs: PlacedSign[], names: NameSheet, uniforms: ReturnType<typeof signUniforms>, art: SignArt[] = []): THREE.InstancedMesh {
  const { count, cell, next, tint, way, place } = signData(signs, names, art), geometry = new THREE.PlaneGeometry(1, 1);
  geometry.setAttribute('cell', new THREE.InstancedBufferAttribute(cell, 4));
  geometry.setAttribute('next', new THREE.InstancedBufferAttribute(next, 4));
  geometry.setAttribute('tint', new THREE.InstancedBufferAttribute(tint, 3));
  geometry.setAttribute('way', new THREE.InstancedBufferAttribute(way, 4));
  const material = new THREE.ShaderMaterial({ uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false, fog: true,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  mesh.instanceMatrix.array.set(place);
  mesh.renderOrder = 10;
  return still(mesh);
}

/** What the signs hang on, dark boxes, and the edges of the bigger ones. */
export function frameMeshes(frames: Frame[]): { boxes: THREE.InstancedMesh; edges: THREE.LineSegments } {
  const box = new THREE.BoxGeometry(1, 1, 1), rim = new THREE.EdgesGeometry(box), corners = rim.getAttribute('position'), boxes = new THREE.InstancedMesh(box, new THREE.MeshBasicMaterial(), frames.length);
  const at = new THREE.Object3D(), point = new THREE.Vector3(), lines: number[] = [];
  frames.forEach((f, i) => {
    at.position.set(f.x, f.y, f.z);
    at.rotation.set(0, f.yaw, 0);
    at.scale.set(f.width, f.height, f.depth);
    at.updateMatrix();
    boxes.setMatrixAt(i, at.matrix);
    if (f.width * f.height > 1) for (let e = 0; e < corners.count; e++) lines.push(...point.fromBufferAttribute(corners, e).applyMatrix4(at.matrix).toArray());
  });
  rim.dispose();
  const edges = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(lines, 3)), new THREE.LineBasicMaterial({ transparent: true, opacity: .4 }));
  return { boxes: still(boxes), edges: still(edges) };
}

/** All over the map, so always drawn, and never in the way of a click. */
function still<T extends THREE.Object3D>(shown: T): T {
  shown.frustumCulled = false;
  shown.raycast = () => {};
  return shown;
}
