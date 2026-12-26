import React, { useContext, useEffect, useMemo, useState } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { ThemeContext } from '../../../theme/themes';
import { signedBuildings, type SignRow } from '../generated/fromMap';
import { drawNames, nameCells } from '../generated/names';
import { placeSigns, type SignedBuilding, type SignRules, type Street } from '../generated/placeSigns';
import { SHEET } from '../generated/sheet';
import { frameMeshes, signMesh, signUniforms } from '../generated/signMesh';

/** The image all the signs share, got once and kept: turning SIGNAGE off and on is quick. */
let sheet: Promise<THREE.Texture> | undefined;
const loadSheet = () => (sheet ??= new THREE.TextureLoader().loadAsync(SHEET.url).then(asSigns).catch((error: unknown) => { sheet = undefined; throw error; }));

/** Set up as the shader reads it: the top of the picture first, and see-through where there is nothing. */
function asSigns(texture: THREE.Texture): THREE.Texture {
  texture.flipY = false;
  texture.premultiplyAlpha = true;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}

const calm = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** The signs the city makes for itself, on every map: where they go is in generated/, and this only draws them. One mesh for all of them, one for
 * the boxes they hang on and one for the lines around those, however many there are. */
export const AutoSignage = React.memo(({ locations, roads, density, banners, moving, glow, lines }: { locations: SignRow[]; roads: Street[]; density: number; banners: SignRules['banners']; moving: boolean; glow: boolean; lines: boolean }) => {
  const theme = useContext(ThemeContext), [picture, setPicture] = useState<THREE.Texture | null>(null);
  useEffect(() => {
    let here = true;
    loadSheet().then(texture => { if (here) setPicture(texture); }, () => {});
    return () => { here = false; };
  }, []);

  // Most changes to the locations are a token that moved. The signs only care about the buildings.
  const found = useMemo(() => JSON.stringify(signedBuildings(locations)), [locations]), buildings = useMemo<SignedBuilding[]>(() => JSON.parse(found), [found]);
  const placed = useMemo(() => placeSigns(buildings, roads, { density, banners }), [buildings, roads, density, banners]);
  const shown = useMemo(() => {
    const uniforms = signUniforms(), names = nameCells(placed.signs.flatMap(s => s.name ?? []));
    if (names.cells.size) uniforms.names.value = asSigns(new THREE.CanvasTexture(drawNames(names)));
    return { uniforms, signs: signMesh(placed.signs.filter(s => (glow || !s.down) && (lines || s.kind !== 'line')), names, uniforms), ...frameMeshes(placed.frames) };
  }, [placed, glow, lines]);
  useEffect(() => () => {
    shown.uniforms.names.value?.dispose();
    for (const one of [shown.signs, shown.boxes, shown.edges]) {
      one.geometry.dispose();
      (one.material as THREE.Material).dispose();
    }
    shown.signs.dispose();
    shown.boxes.dispose();
  }, [shown]);

  useMemo(() => {
    (shown.boxes.material as THREE.MeshBasicMaterial).color.set(theme.background).lerp(new THREE.Color('#000000'), .3);
    (shown.edges.material as THREE.LineBasicMaterial).color.set(theme.primary);
  }, [shown, theme]);
  shown.uniforms.sheet.value = picture;

  useFrame((_, delta) => {
    const moves = moving && !calm();
    shown.uniforms.moving.value = moves ? 1 : 0;
    if (moves) shown.uniforms.time.value += Math.min(delta, .1);
  });

  if (!picture) return null;
  return (
    <group name="generated-signs">
      <primitive object={shown.boxes} />
      <primitive object={shown.edges} />
      <primitive object={shown.signs} />
    </group>
  );
});
