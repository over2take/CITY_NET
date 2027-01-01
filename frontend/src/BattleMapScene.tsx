import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useLoader, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { OrthographicCamera, CameraControls } from '@react-three/drei';
import { IS_SPECTATOR } from './streamerMode';
import { isVideoMap } from './battleMapMedia';
import { useVideoMapTexture } from './hooks/useVideoMapTexture';
import { GlobalCameraCapture, KeyboardPan } from './components/Camera';
import { MapPicture, MapWords } from './components/MapPicture';
import { BATTLE_CONTROLS, mapControls, MAP_HEIGHT, wholeMapZoom } from './utils/cameraMoves';
import { keyboardPanOn } from './utils/keyboardPan';

// The two kinds of map are separate components rather than one with a branch in it,
// because `useLoader` suspends until the picture is there (MapPicture.tsx waits for it) and
// a video has a texture from the start, so the two can't be handled the same way. Hooks
// also cannot be called conditionally, which settles it.

const MapPlane = ({ texture, aspect, onMapClick, onShape }: any) => {
  const mapHeight = MAP_HEIGHT;
  useEffect(() => { onShape?.(aspect); }, [aspect, onShape]);
  const mapWidth = mapHeight * aspect;
  return (
    <mesh
      position={[0, 0, 0]}
      rotation={[-Math.PI / 2, 0, 0]}
      onPointerDown={(e: any) => {
        if (e.button === 0 && typeof onMapClick === 'function') {
          e.stopPropagation();
          onMapClick(e.point);
        }
      }}
    >
      <planeGeometry args={[mapWidth, mapHeight]} />
      <meshBasicMaterial map={texture} />
    </mesh>
  );
};

/** A still map. Unchanged: this is the path every existing map takes. */
const ImageMapPlane = ({ mapUrl, onMapClick, onShape }: any) => {
  const textureObj = useLoader(THREE.TextureLoader, mapUrl);
  const texture = (Array.isArray(textureObj) ? textureObj[0] : textureObj) as THREE.Texture;
  const image = texture.image as any;
  const aspect = image && image.height ? image.width / image.height : 1;
  return <MapPlane texture={texture} aspect={aspect} onMapClick={onMapClick} onShape={onShape} />;
};

/** An animated map. It has a plane to click on from the start, with words over it until its first picture is there. */
const VideoMapPlane = ({ mapUrl, onMapClick, onShape }: any) => {
  const [tries, setTries] = useState(0);
  const { texture, aspect, state } = useVideoMapTexture(mapUrl, tries);
  if (!texture) return null;
  return (
    <>
      <MapPlane texture={texture} aspect={aspect} onMapClick={onMapClick} onShape={onShape} />
      {state !== 'ready' && <MapWords key={state} onTryAgain={state === 'failed' ? () => setTries((n) => n + 1) : undefined} />}
    </>
  );
};

/** Shows the whole map: as it is entered, and when `wanted` (⌂ in QUICK_ACCESS) is asked for on it. A change of floor leaves the view be. */
const WholeMap = ({ shape, wanted, onDone }: { shape: number | null; wanted: unknown; onDone?: () => void }) => {
  const { controls, size } = useThree();
  const entered = useRef<unknown>(null);
  useEffect(() => {
    const c = mapControls(controls);
    if (!shape || !c || !(c.camera as THREE.OrthographicCamera).isOrthographicCamera || (entered.current === c && !wanted)) return;
    const smooth = entered.current === c;
    entered.current = c;
    c.moveTo(0, 0, 0, smooth);
    c.zoomTo(wholeMapZoom(size, shape), smooth);
    if (wanted) onDone?.();
  }, [controls, shape, wanted, onDone, size]);
  return null;
};

export const BattleMapScene = ({ mapUrl, onMapClick, measureMode, controlsRef, wholeMap, onWholeMap }: any) => {
  const [shape, setShape] = useState<number | null>(null);
  const onShape = useCallback((aspect: number) => setShape(aspect), []);

  const Plane = isVideoMap(mapUrl) ? VideoMapPlane : ImageMapPlane;

  return (
    <>
      <OrthographicCamera makeDefault position={[0, 100, 0]} up={[0, 0, -1]} zoom={2} near={0.1} far={1000} />
      {/* The city's controls, not drei's MapControls: the same easing, and the wheel goes toward the mouse as it does there. */}
      <CameraControls ref={controlsRef} makeDefault enabled={!measureMode && !IS_SPECTATOR} {...BATTLE_CONTROLS} />
      <KeyboardPan active={keyboardPanOn({ spectator: IS_SPECTATOR })} />
      <GlobalCameraCapture />
      <WholeMap shape={shape} wanted={wholeMap} onDone={onWholeMap} />
      <ambientLight intensity={1} />

      {/* Map Background */}
      <MapPicture url={mapUrl}><Plane mapUrl={mapUrl} onMapClick={onMapClick} onShape={onShape} /></MapPicture>
    </>
  );
};
