import * as THREE from 'three';
import type { ThemeColors } from '../../theme/themes';
import { LAMP_TALL } from '../../utils/overpassLook';
import type { Lights, Spot } from './placeLights';
import { POOL, type RaisedLamp } from './raisedLamps';

// Every street light and detail on the map in two meshes, so a whole city's go to the screen in two goes: the boxes they are made of, and what is
// painted or shines on the street. Nothing of it moves, so it costs nothing between frames.

/** What a box is to the shader: plain, a strip of light, or something with a picture on its front. */
const PLAIN = 0, LIT = 1, MACHINE = 2, POSTER = 3;
/** What a flat piece is: light on the ground, the glow around a lamp, which always faces the camera, or the stripes of a crossing. */
const GROUND = 0, GLOW = 1, STRIPES = 2;

const BOX_VERTEX = `
#include <common>
#include <fog_pars_vertex>
#include <logdepthbuf_pars_vertex>
attribute vec3 tint;
attribute vec2 way;
varying vec2 vAt;
varying vec3 vTint;
varying vec2 vWay;
varying float vShade;
varying float vFront;
void main() {
  vAt = uv;
  vTint = tint;
  vWay = way;
  vFront = normal.z;
  // Its sides differ a little, so it reads as solid.
  vec3 n = normalize(mat3(instanceMatrix) * (normal / vec3(dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz), dot(instanceMatrix[1].xyz, instanceMatrix[1].xyz), dot(instanceMatrix[2].xyz, instanceMatrix[2].xyz))));
  vShade = .72 + .2 * n.y + .16 * n.x * n.x;
  vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(position, 1.);
  gl_Position = projectionMatrix * mvPosition;
  #include <logdepthbuf_vertex>
  #include <fog_vertex>
}`;

const BOX_FRAGMENT = `
#include <common>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
varying vec2 vAt;
varying vec3 vTint;
varying vec2 vWay; // what it is, and its own number
varying float vShade;
varying float vFront;
float hash(float n) { return fract(sin(n * 91.7) * 4375.5); }
float box(vec2 from, vec2 to) { return step(from.x, vAt.x) * step(vAt.x, to.x) * step(from.y, vAt.y) * step(vAt.y, to.y); }
void main() {
  #include <logdepthbuf_fragment>
  vec3 c = vTint * vShade;
  if (vWay.x > 1.5) c *= .3;
  if (vWay.x > .5 && vWay.x < 1.5) c = vTint;
  else if (vWay.x > 1.5 && vFront > .5 && vWay.x < 2.5) {
    // Rows of cans behind glass, and the slot they fall into. From far off the glass is one light.
    vec2 g = vec2(vAt.x * 4., vAt.y * 6.), f = fract(g) - .5;
    float seen = clamp(1. - max(fwidth(g.x), fwidth(g.y)) * 1.4, 0., 1.), can = step(abs(f.x), .3) * step(abs(f.y), .36), one = hash(floor(g.x) + floor(g.y) * 7. + floor(vWay.y * 31. + .5));
    vec3 cans = mix(vTint, vec3(1.), .55 * one) * (.35 + .75 * can * seen + .4 * (1. - seen));
    c = mix(vTint * (box(vec2(.2, .12), vec2(.8, .22)) * .9 + .12), cans, box(vec2(.07, .32), vec2(.93, .94)));
  } else if (vWay.x > 2.5 && vFront > .5) {
    // A poster: bands of its color, a ring and a line under it.
    float ring = smoothstep(.09, .05, abs(length((vAt - vec2(.5, .62)) * vec2(.56, 1.) * 2.2) - .3)), sheet = box(vec2(.06, .04), vec2(.94, .96));
    c = mix(vTint * .25, vTint * (.42 + .2 * step(.5, fract(vAt.y * 3. + vWay.y * 5.))) + ring + box(vec2(.2, .12), vec2(.8, .2)) * .8, sheet);
  }
  #ifdef USE_FOG
    c = mix(c, fogColor, smoothstep(fogNear, fogFar, vFogDepth));
  #endif
  gl_FragColor = vec4(c, 1.);
}`;

const FLAT_VERTEX = `
#include <common>
#include <fog_pars_vertex>
#include <logdepthbuf_pars_vertex>
attribute vec3 tint;
attribute vec2 way;
varying vec2 vAt;
varying vec3 vTint;
varying vec2 vWay;
varying float vWide;
void main() {
  vAt = uv;
  vTint = tint;
  vWay = way;
  vWide = length(instanceMatrix[0].xyz);
  vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(position, 1.);
  if (way.x > .5 && way.x < 1.5) {
    mvPosition = modelViewMatrix * instanceMatrix[3];
    mvPosition.xy += position.xy * vWide;
  }
  gl_Position = projectionMatrix * mvPosition;
  #include <logdepthbuf_vertex>
  #include <fog_vertex>
}`;

const FLAT_FRAGMENT = `
#include <common>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
varying vec2 vAt;
varying vec3 vTint;
varying vec2 vWay; // what it is, and how strong
varying float vWide;
void main() {
  #include <logdepthbuf_fragment>
  vec2 p = vAt * 2. - 1.;
  float r = length(p);
  vec4 k;
  if (vWay.x < .5) {
    float a = smoothstep(1., .05, r);
    k = vec4(vTint * a * a * .62, 0.);
  } else if (vWay.x < 1.5) {
    k = vec4(vTint * exp(-r * r * 5.) * smoothstep(1., .5, r) * .55, 0.);
  } else {
    // A stripe each .72 of the street. From far off they are one paler band.
    float x = vAt.x * vWide / .72, f = fwidth(x), s = 1. - smoothstep(.27 - f, .27 + f, abs(fract(x) - .5));
    s = mix(s, .54, clamp(f * 1.4 - .3, 0., 1.));
    k = vec4(vTint, 1.) * s * smoothstep(1., .96, abs(p.x)) * vWay.y;
  }
  #ifdef USE_FOG
    k.rgb = mix(k.rgb, fogColor * k.a, smoothstep(fogNear, fogFar, vFogDepth));
  #endif
  gl_FragColor = k;
}`;

export type LightColors = Pick<ThemeColors, 'primary' | 'highlight' | 'friendly' | 'background' | 'border'>;
type Color = [number, number, number];
interface Piece { place: THREE.Matrix4; color: Color; way: [number, number] }

/** A color as the theme has it, with nothing done to it. */
const raw = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255) as Color;
const mix = (a: Color, b: Color, k: number) => a.map((v, i) => v + (b[i] - v) * k) as Color;
const WHITE: Color = [1, 1, 1];
/** How high the arm of a lamp starts, and how much it rises to its end. */
const TALL = 5.8, RISE = .1;

/** Every box and flat piece there is to draw. Without `glow` the lamps are lit and throw no light. */
export function lightPieces({ lamps, crossings, stops, machines, raised = [] }: Lights & { raised?: RaisedLamp[] }, theme: LightColors, glow: boolean): { boxes: Piece[]; flats: Piece[] } {
  const background = raw(theme.background), border = raw(theme.border), metal = mix(mix(background, border, .75), raw(theme.primary), .16), dark = mix(background, border, .45);
  // Nearly black, darker than any theme's street, so a lamp stands out from the street behind it.
  const pole = mix(background, border, .1);
  const light = mix(raw(theme.highlight), WHITE, .3), tints = [theme.highlight, theme.friendly, theme.primary].map(raw);
  const boxes: Piece[] = [], flats: Piece[] = [], at = new THREE.Object3D();
  at.rotation.order = 'YXZ';
  /** By the thing's own axes: `x` along the street, `y` up, `z` to the street. */
  const place = (o: Spot, [x, y, z]: Color, [w, h, d]: Color, tilt = 0) => {
    const s = Math.sin(o.yaw), c = Math.cos(o.yaw);
    at.position.set(o.x + c * x + s * z, y, o.z - s * x + c * z);
    at.rotation.set(tilt, o.yaw, 0);
    at.scale.set(w, h, d);
    at.updateMatrix();
    return at.matrix.clone();
  };
  const box = (o: Spot, where: Color, size: Color, color: Color, kind = PLAIN, tilt = 0) => boxes.push({ place: place(o, where, size, tilt), color, way: [kind, kind === MACHINE || kind === POSTER ? Math.abs(o.x + o.z) % 1 : 0] });
  const shine = (o: Spot, z: number, w: number, d: number, color: Color) => { if (glow) flats.push({ place: place(o, [0, .1, z], [w, d, 1], -Math.PI / 2), color, way: [GROUND, 1] }); };

  for (const l of lamps) {
    const r = l.reach;
    box(l, [0, TALL / 2, 0], [.15, TALL, .15], pole);
    box(l, [0, .3, 0], [.3, .6, .3], pole);
    box(l, [0, TALL + r * RISE / 2, r / 2 - .05], [.13, .11, r + .1], pole, PLAIN, -RISE);
    box(l, [0, TALL - .1 + r * RISE * .62, r * .62], [.19, .07, r * .7], mix(light, WHITE, .55), LIT, -RISE);
    shine(l, r * .72, 13, 10, light);
    if (glow) flats.push({ place: place(l, [0, TALL - .1 + r * RISE * .62, r * .62], [2.8, 2.8, 1]), color: light, way: [GLOW, 1] });
  }
  // The lamps on a raised road are part of it, so only their light is made here: around the strip under each end of the arm, and on the road below.
  for (const l of raised) {
    const piece = (up: number, size: Color, flat = false) => {
      at.position.set(l.x, l.y + up, l.z);
      at.rotation.set(0, l.yaw, l.pitch, 'YZX');
      if (flat) at.rotateX(-Math.PI / 2);
      at.scale.set(...size);
      at.updateMatrix();
      return at.matrix.clone();
    };
    boxes.push({ place: piece(LAMP_TALL - .17, [1.6, .34, .34]), color: mix(light, WHITE, .55), way: [LIT, 0] });
    if (glow) flats.push({ place: piece(.1, [POOL, l.wide, 1], true), color: light, way: [GROUND, 1] }, { place: piece(LAMP_TALL - .17, [2.8, 2.8, 1]), color: light, way: [GLOW, 1] });
  }
  // Pale paint, or dark where the theme's streets are bright themselves.
  const road = mix(background, border, .7), bright = road[0] * .3 + road[1] * .59 + road[2] * .11 > .4;
  const paint = bright ? mix(road, background, .75) : mix(background, mix(raw(theme.primary), WHITE, .35), .8);
  for (const c of crossings) flats.push({ place: place(c, [0, .075, 0], [c.width - .5, 1.15, 1], -Math.PI / 2), color: paint, way: [STRIPES, bright ? .85 : .62] });
  for (const s of stops) {
    const color = tints[s.tint];
    for (const x of [-1.45, 1.45]) box(s, [x, 1.05, -.34], [.1, 2.1, .1], metal);
    box(s, [0, 2.14, 0], [3.3, .1, 1.05], metal);
    box(s, [0, 2.06, .47], [3.2, .05, .05], mix(color, WHITE, .4), LIT);
    box(s, [-.45, 1.15, -.38], [1.9, 1.5, .05], dark);
    box(s, [-.45, .46, -.1], [1.7, .09, .36], metal);
    box(s, [1.05, 1.1, -.36], [.92, 1.6, .1], color, POSTER);
    shine(s, .5, 5.5, 3.6, color);
  }
  for (const m of machines) {
    box(m, [0, .7, 0], [.76, 1.4, .46], tints[m.tint], MACHINE);
    shine(m, .8, 2.6, 2.2, tints[m.tint]);
  }
  return { boxes, flats };
}

function mesh(pieces: Piece[], geometry: THREE.BufferGeometry, material: THREE.ShaderMaterial): THREE.InstancedMesh {
  geometry.setAttribute('tint', new THREE.InstancedBufferAttribute(new Float32Array(pieces.flatMap(p => p.color)), 3));
  geometry.setAttribute('way', new THREE.InstancedBufferAttribute(new Float32Array(pieces.flatMap(p => p.way)), 2));
  const shown = new THREE.InstancedMesh(geometry, material, pieces.length);
  pieces.forEach((p, i) => shown.setMatrixAt(i, p.place));
  // All over the map, so always drawn, and never in the way of a click.
  shown.frustumCulled = false;
  shown.raycast = () => {};
  return shown;
}

export function lightMeshes(lights: Parameters<typeof lightPieces>[0], theme: LightColors, glow: boolean): THREE.InstancedMesh[] {
  const { boxes, flats } = lightPieces(lights, theme, glow), uniforms = () => THREE.UniformsUtils.clone(THREE.UniformsLib.fog);
  const solid = mesh(boxes, new THREE.BoxGeometry(1, 1, 1), new THREE.ShaderMaterial({ uniforms: uniforms(), vertexShader: BOX_VERTEX, fragmentShader: BOX_FRAGMENT, fog: true }));
  const flat = mesh(flats, new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ uniforms: uniforms(), vertexShader: FLAT_VERTEX, fragmentShader: FLAT_FRAGMENT, fog: true, transparent: true, depthWrite: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }));
  // After the street and before the cars (2), which drive over a crossing.
  flat.renderOrder = 1;
  return [solid, flat];
}
