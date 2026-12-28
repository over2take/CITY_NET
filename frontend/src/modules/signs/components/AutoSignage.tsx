import React, { useContext, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { ThemeContext } from '../../../theme/themes';
import { DressedSheet } from '../generated/dressSheet';
import { signedBuildings, type SignRow } from '../generated/fromMap';
import { drawNames, nameCells } from '../generated/names';
import { placeSigns, type SignedBuilding, type SignRules, type Street } from '../generated/placeSigns';
import { SHEET } from '../generated/sheet';
import type { SignArt } from '../generated/signArt';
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

const NONE: SignArt[] = [];
const calm = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** The signs the city makes for itself, on every map: where they go is in generated/, and this only draws them. One mesh for all of them, one for
 * the boxes they hang on and one for the lines around those, however many there are. */
export const AutoSignage = React.memo(({ locations, roads, density, banners, moving, glow, lines, art }: { locations: SignRow[]; roads: Street[]; density: number; banners: SignRules['banners']; moving: boolean; glow: boolean; lines: boolean; /** The GM's own pictures. Undefined while the server is asked: no sign shows until it is known. */ art: SignArt[] | undefined }) => {
  const theme = useContext(ThemeContext), [base, setBase] = useState<THREE.Texture | null>(null);
  useEffect(() => {
    let here = true;
    loadSheet().then(texture => { if (here) setBase(texture); }, () => {});
    return () => { here = false; };
  }, []);
  // The app's pictures with the GM's own in their places. What was there stays until the new ones are here.
  const [worn, setWorn] = useState<{ sheet: THREE.Texture; art: SignArt[] } | null>(null), dressed = useRef<DressedSheet>(undefined);
  useEffect(() => {
    if (!base) return;
    const mine = dressed.current = new DressedSheet(base, asSigns);
    return () => { mine.dispose(); };
  }, [base]);
  useEffect(() => {
    if (!base || !art) return;
    let here = true;
    void dressed.current!.wear(art, () => here).then(now => { if (now) setWorn(now); });
    return () => { here = false; };
  }, [base, art]);
  const picture = worn?.sheet, mine = worn?.art ?? NONE;

  // Most changes to the locations are a token that moved. The signs only care about the buildings.
  const found = useMemo(() => JSON.stringify(signedBuildings(locations)), [locations]), buildings = useMemo<SignedBuilding[]>(() => JSON.parse(found), [found]);
  const placed = useMemo(() => placeSigns(buildings, roads, { density, banners }), [buildings, roads, density, banners]);
  const shown = useMemo(() => {
    const uniforms = signUniforms(), names = nameCells(placed.signs.flatMap(s => s.name ?? []));
    if (names.cells.size) uniforms.names.value = asSigns(new THREE.CanvasTexture(drawNames(names)));
    return { uniforms, signs: signMesh(placed.signs.filter(s => (glow || !s.down) && (lines || s.kind !== 'line')), names, uniforms, mine), ...frameMeshes(placed.frames) };
  }, [placed, glow, lines, mine]);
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
  shown.uniforms.sheet.value = picture ?? null;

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
