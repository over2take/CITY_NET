import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { pullsOf, setBusy, type Building, type Pull } from '../traffic/busy';
import { CAR_HEIGHT, CAR_WIDTH, carCount, MOST_CARS, Traffic } from '../traffic/drive';
import { trafficDecks } from '../traffic/fromMap';
import { mouthsOf } from '../utils/streetSides';
import { AMOUNTS, type TrafficLevel } from '../traffic/levels';
import { network, type Road } from '../traffic/network';
import type { OverpassRow } from '../utils/overpassHelpers';

const COLORS = ['#00ffaa', '#ff7744', '#ffe566'].map(c => new THREE.Color(c));
/** The longest step the cars drive at once, and the most they catch up on after a slow frame or a while in another tab. */
const STEP = .05, CATCH_UP = .25;

const FORWARD = new THREE.Vector3(1, 0, 0);
const NO_BUILDINGS: Building[] = [], NO_DECKS: OverpassRow[] = [];

/** The cars on the map's streets. How they drive is in traffic/, and this only draws them. */
export const GhostTraffic = React.memo(({ roads, overpasses = NO_DECKS, buildings = NO_BUILDINGS, level = 'NORMAL' }:
  { roads: Road[]; overpasses?: OverpassRow[]; buildings?: Building[]; level?: TrafficLevel }) => {
  const mesh = useRef<THREE.InstancedMesh>(null), traffic = useRef<Traffic>(null);
  const net = useMemo(() => network([...roads, ...mouthsOf(overpasses, roads)], trafficDecks(overpasses, roads)), [roads, overpasses]);
  // Most changes to the locations are a token that moved. The cars only care where the buildings are.
  const found = useMemo(() => JSON.stringify(pullsOf(buildings)), [buildings]), pulls = useMemo<Pull[]>(() => JSON.parse(found), [found]);

  useEffect(() => {
    const old = traffic.current, now = old?.net === net ? old : new Traffic(net);
    setBusy(net, pulls);
    if (old && now !== old) now.takeOver(old);
    if (old) now.settle();
    now.fill(carCount(net, AMOUNTS[level]));
    traffic.current = now;
  }, [net, pulls, level]);

  const at = useMemo(() => ({ place: new THREE.Object3D(), way: new THREE.Vector3(), color: new THREE.Color() }), []);
  useFrame((_, delta) => {
    const shown = mesh.current, now = traffic.current;
    if (!shown || !now) return;
    for (let left = Math.min(delta, CATCH_UP); left > 0; left -= STEP) now.step(Math.min(left, STEP));
    let count = 0;
    for (const car of now.cars) {
      if (!car.fade || count === MOST_CARS) continue;
      const { x, y, z, dx, dy, dz } = now.where(car);
      at.place.position.set(x, y, z);
      at.place.scale.set(car.length, CAR_HEIGHT, CAR_WIDTH);
      at.place.quaternion.setFromUnitVectors(FORWARD, at.way.set(dx, dy, dz).normalize());
      at.place.updateMatrix();
      shown.setMatrixAt(count, at.place.matrix);
      shown.setColorAt(count++, at.color.copy(COLORS[car.color]).multiplyScalar(car.fade));
    }
    shown.count = count;
    shown.instanceMatrix.needsUpdate = true;
    if (shown.instanceColor) shown.instanceColor.needsUpdate = true;
  });

  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, MOST_CARS]} frustumCulled={false} renderOrder={2}>
      <boxGeometry args={[1, 1, 1]} />
      <meshBasicMaterial transparent blending={THREE.AdditiveBlending} depthWrite={false} />
    </instancedMesh>
  );
});
