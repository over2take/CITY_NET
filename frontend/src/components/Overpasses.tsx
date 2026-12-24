import React, { useEffect, useMemo, useRef, useContext } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { buildOverpassGeometry, parseOverpassPoints, sampleOverpassPath } from '../utils/overpassHelpers';
import type { BridgeLook, DeckTile, OverpassPillar, OverpassPoint } from '../utils/overpassHelpers';
import { bridgeTowers } from '../utils/bridgeTowers';
import { continuousDeck, deckLine, deckSeams } from '../utils/continuousDeck';
import { ThemeContext } from '../theme/themes';
import { DRAW_ORDER } from '../utils/drawOrder';

const DECK_THICKNESS = 0.5;

interface OverpassRow {
  id: number;
  points: string | OverpassPoint[]; // JSON array of {x, z}
  height: number;
  width: number;
  ramp_length: number;
  ramp_length_start?: number | null;
  ramp_length_end?: number | null;
  pillar_spacing: number;
}

const parsePoints = parseOverpassPoints;

/** Set an instance matrix for one deck tile (Euler 'YZX': pitch in the local frame, then yaw). */
const applyTileMatrix = (obj: THREE.Object3D, t: DeckTile, width: number) => {
  obj.position.set(t.x, t.y, t.z);
  obj.rotation.set(0, t.yaw, t.pitch, 'YZX');
  obj.scale.set(t.length, DECK_THICKNESS, width);
  obj.updateMatrix();
};

const applyPillarMatrix = (obj: THREE.Object3D, p: OverpassPillar) => {
  obj.position.set(p.x, p.height / 2, p.z);
  obj.rotation.set(0, 0, 0);
  obj.scale.set(1, p.height, 1);
  obj.updateMatrix();
};

interface Bridge {
  id: number;
  path: { x: number; y: number; z: number }[];
  width: number;
  pillars: OverpassPillar[];
  look: BridgeLook;
}

/** A bridge with a City Gen 2.0 look: one smooth deck, and the gates or towers on it. */
const BridgeModel = React.memo(({ bridge, sidewalks }: { bridge: Bridge; sidewalks: boolean }) => {
  const theme = useContext(ThemeContext);
  const lineRef = useRef<THREE.MeshBasicMaterial>(null);
  const { deck, line, seams, solid, lines } = useMemo(() => {
    const look = { ...bridge.look, walk: bridge.look.walk && sidewalks };
    return {
      deck: continuousDeck(bridge.path, bridge.width, look.walk, theme), line: deckLine(bridge.path, bridge.width),
      seams: look.walk ? deckSeams(bridge.path, bridge.width) : null,
      ...bridgeTowers({ ...bridge, look }, theme),
    };
  }, [bridge, sidewalks, theme]);
  useEffect(() => () => [deck, line, seams, solid, lines].forEach(g => g?.dispose()), [deck, line, seams, solid, lines]);
  useFrame(({ clock }) => {
    // In step with the line down the middle of the streets.
    if (lineRef.current) lineRef.current.opacity = 0.5 + Math.sin(clock.elapsedTime * 1.5) * 0.4;
  });
  return (
    <group name="bridge">
      {/* Solid ground, then the streets' own see-through paint on it. A single solid color comes out darker than the
          streets, as the renderer adjusts it after mixing rather than before. */}
      <mesh geometry={deck} renderOrder={DRAW_ORDER.deck}>
        <meshBasicMaterial color={theme.background} side={THREE.DoubleSide} toneMapped={false} />
      </mesh>
      <mesh geometry={deck} renderOrder={DRAW_ORDER.deck} raycast={() => null}>
        <meshBasicMaterial vertexColors transparent side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
      <mesh geometry={solid} renderOrder={DRAW_ORDER.pillar}>
        <meshBasicMaterial vertexColors side={THREE.DoubleSide} polygonOffset polygonOffsetFactor={1} polygonOffsetUnits={1} />
      </mesh>
      <lineSegments geometry={lines} raycast={() => null}>
        <lineBasicMaterial vertexColors />
      </lineSegments>
      {seams && (
        <lineSegments geometry={seams} raycast={() => null} renderOrder={1}>
          <lineBasicMaterial color={theme.primary} transparent opacity={0.55} depthWrite={false} />
        </lineSegments>
      )}
      <mesh geometry={line} raycast={() => null} renderOrder={1}>
        <meshBasicMaterial ref={lineRef} color={theme.highlight} transparent opacity={0.9} side={THREE.DoubleSide} blending={THREE.AdditiveBlending} depthWrite={false}
          polygonOffset polygonOffsetFactor={-1} polygonOffsetUnits={-4} />
      </mesh>
    </group>
  );
});

/** Saved overpasses from the DB. One with a City Gen 2.0 look is a model of its own, the rest are instanced decks + pillars. */
export const Overpasses = React.memo(({ overpasses, roads, sidewalks = true }: {
  overpasses: OverpassRow[]; roads: any[]; sidewalks?: boolean;
}) => {
  const theme = useContext(ThemeContext);
  const deckRef = useRef<THREE.InstancedMesh>(null);
  const edgeRef = useRef<THREE.InstancedMesh>(null);
  const pillarRef = useRef<THREE.InstancedMesh>(null);

  const geometry = useMemo(() => {
    const tiles: Array<DeckTile & { width: number }> = [];
    const pillars: OverpassPillar[] = [];
    const bridges: Bridge[] = [];
    // Height travels with each parsed path so pillar placement can tell a deck
    // it would spear from one that merely passes overhead.
    const allParsed = (overpasses || []).map(o => ({ points: parsePoints(o.points), width: o.width || 4, height: o.height }));
    (overpasses || []).forEach((o, idx) => {
      const pts = allParsed[idx].points;
      if (pts.length < 2) return;
      const otherOverpasses = allParsed.filter((_, i) => i !== idx);
      const params = {
        height: o.height, width: o.width,
        rampLength: o.ramp_length,
        rampLengthStart: o.ramp_length_start ?? undefined,
        rampLengthEnd: o.ramp_length_end ?? undefined,
        pillarSpacing: o.pillar_spacing,
      };
      const g = buildOverpassGeometry(pts, params, roads || [], { otherOverpasses });
      const { look } = pts[0];
      if (look && pts.length === 2 && g.tiles.length) {
        bridges.push({ id: o.id, path: sampleOverpassPath(pts, params), width: o.width, pillars: g.pillars, look });
        return;
      }
      g.tiles.forEach(t => tiles.push({ ...t, width: o.width }));
      pillars.push(...g.pillars);
    });
    return { tiles, pillars, bridges };
  }, [overpasses, roads]);

  useFrame((state) => {
    if (edgeRef.current?.material) {
      (edgeRef.current.material as THREE.MeshBasicMaterial).opacity = 0.55 + Math.sin(state.clock.elapsedTime * 1.5) * 0.3;
    }
  });

  useEffect(() => {
    const tmp = new THREE.Object3D();
    if (deckRef.current?.setMatrixAt) {
      geometry.tiles.forEach((t, i) => { applyTileMatrix(tmp, t, t.width); deckRef.current!.setMatrixAt(i, tmp.matrix); });
      deckRef.current.count = geometry.tiles.length;
      deckRef.current.instanceMatrix.needsUpdate = true;
    }
    if (edgeRef.current?.setMatrixAt) {
      geometry.tiles.forEach((t, i) => {
        // Thin glowing strip riding on top of each deck tile
        tmp.position.set(t.x, t.y + DECK_THICKNESS / 2 + 0.02, t.z);
        tmp.rotation.set(0, t.yaw, t.pitch, 'YZX');
        tmp.scale.set(t.length, 0.04, t.width * 0.12);
        tmp.updateMatrix();
        edgeRef.current!.setMatrixAt(i, tmp.matrix);
      });
      edgeRef.current.count = geometry.tiles.length;
      edgeRef.current.instanceMatrix.needsUpdate = true;
    }
    if (pillarRef.current?.setMatrixAt) {
      geometry.pillars.forEach((p, i) => { applyPillarMatrix(tmp, p); pillarRef.current!.setMatrixAt(i, tmp.matrix); });
      pillarRef.current.count = geometry.pillars.length;
      pillarRef.current.instanceMatrix.needsUpdate = true;
    }
  }, [geometry]);

  // Fixed buffer size — instancedMesh allocates its WebGL buffer at mount and
  // cannot grow. Map switches recompute geometry but keep the same mesh alive,
  // so we need headroom for the largest overpass set any map could have.
  const MAX_TILES = 2000;
  const MAX_PILLARS = 500;

  const bridges = geometry.bridges.map(bridge => <BridgeModel key={bridge.id} bridge={bridge} sidewalks={sidewalks} />);
  if (geometry.tiles.length === 0) return bridges.length ? <group>{bridges}</group> : null;

  return (
    <group>
      {bridges}
      <instancedMesh ref={deckRef} args={[null as any, null as any, MAX_TILES]} frustumCulled={false} renderOrder={DRAW_ORDER.deck}>
        <boxGeometry args={[1, 1, 1]} />
        <meshBasicMaterial color={theme.border} transparent opacity={0.7} />
      </instancedMesh>
      <instancedMesh ref={edgeRef} args={[null as any, null as any, MAX_TILES]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshBasicMaterial color={theme.highlight} transparent opacity={0.8} blending={THREE.AdditiveBlending} depthWrite={false} />
      </instancedMesh>
      <instancedMesh ref={pillarRef} args={[null as any, null as any, MAX_PILLARS]} frustumCulled={false} renderOrder={DRAW_ORDER.pillar}>
        <cylinderGeometry args={[0.5, 0.8, 1, 8]} />
        <meshBasicMaterial color={theme.border} transparent opacity={0.7} />
      </instancedMesh>
    </group>
  );
});

/**
 * Semi-transparent ghost of the overpass being drawn in DRAW_ROADS.
 * Recomputes live as the trail, HEIGHT, or RAMP_LENGTH change.
 */
export const OverpassPreview = React.memo(({ trail, height, width, rampLength, rampLengthStart, rampLengthEnd, pillarSpacing = 12, roads }: {
  trail: THREE.Vector3[][];
  height: number;
  width: number;
  rampLength: number;
  rampLengthStart?: number;
  rampLengthEnd?: number;
  pillarSpacing?: number;
  roads: any[];
}) => {
  const theme = useContext(ThemeContext);
  const geometry = useMemo(() => {
    const tiles: DeckTile[] = [];
    const pillars: OverpassPillar[] = [];
    (trail || []).forEach(path => {
      if (!path || path.length < 2) return;
      const pts = path.map(p => ({ x: p.x, z: p.z }));
      const g = buildOverpassGeometry(pts, { height, width, rampLength, rampLengthStart, rampLengthEnd, pillarSpacing }, roads || []);
      tiles.push(...g.tiles);
      pillars.push(...g.pillars);
    });
    return { tiles, pillars };
  }, [trail, height, width, rampLength, rampLengthStart, rampLengthEnd, pillarSpacing, roads]);

  if (geometry.tiles.length === 0) return null;

  return (
    <group>
      {geometry.tiles.map((t, i) => (
        <mesh key={`t${i}`} position={[t.x, t.y, t.z]} rotation={new THREE.Euler(0, t.yaw, t.pitch, 'YZX')}>
          <boxGeometry args={[t.length, DECK_THICKNESS, width]} />
          <meshBasicMaterial color={theme.highlight} transparent opacity={0.3} depthWrite={false} />
        </mesh>
      ))}
      {geometry.pillars.map((p, i) => (
        <mesh key={`p${i}`} position={[p.x, p.height / 2, p.z]}>
          <cylinderGeometry args={[0.5, 0.8, p.height, 8]} />
          <meshBasicMaterial color={theme.highlight} transparent opacity={0.2} depthWrite={false} />
        </mesh>
      ))}
    </group>
  );
});
