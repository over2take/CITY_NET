import React, { useEffect, useMemo, useRef, useContext } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { buildOverpassGeometry, DECK_THICKNESS, savedOverpasses } from '../utils/overpassHelpers';
import type { BridgeLook, DeckTile, OverpassPillar, OverpassRow } from '../utils/overpassHelpers';
import { useBuildingClick } from '../hooks/useBuildingClick';
import { deckEdges, deckFill, PILLAR_SHAPE } from '../utils/deckOutline';
import { markColor } from '../utils/placeMarks';
import type { Bridge as MapBridge } from '../utils/bridges';
import { bridgeTowers } from '../utils/bridgeTowers';
import { courseOf } from '../utils/deckCourse';
import { goesOn, overpassLamps, overpassLegs, type Legs } from '../utils/overpassLook';
import { overpassStructure } from '../utils/overpassStructure';
import { heldEnds, openings, rampJoins, type Opening, type RampJoin } from '../utils/ramps';
import { clearOf, deckPieces, raisedJunctions, type Mouth } from '../utils/raisedJunctions';
import { continuousDeck, deckLine, deckSeams } from '../utils/continuousDeck';
import { ThemeContext } from '../theme/themes';
import type { DrawnRoads } from '../utils/drawnOverpass';
import { DRAW_ORDER } from '../utils/drawOrder';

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

/** The whole of a picked bridge in the color of its edges, as a picked building is. */
const GLOW = 0.3;

/** Picking a bridge by a click. Dragging the map or a token over one isn't one. */
interface Picking { onSelect?: (id: number) => void; isDragging?: boolean }

interface Bridge {
  id: number;
  /** Its own among all pieces: a road that stops at another on both sides of it is drawn in two. */
  piece: string;
  path: { x: number; y: number; z: number }[];
  width: number;
  pillars: OverpassPillar[];
  look: BridgeLook;
  /** Where the legs and lamps of an overpass stand along it. */
  legs: Legs;
  lamps: number[];
  /** Whether another raised road goes on from its start and from its end. */
  joined: boolean[];
  /** Where ramps leave it or other roads join it, where it stops at one itself, and where it leaves another road as a ramp. */
  open: Opening[];
  mouths: Mouth[];
  joins: RampJoin[];
}

/** A bridge or overpass with a City Gen 2.0 look: one smooth deck, and what stands on and under it. */
const BridgeModel = React.memo(({ bridge, sidewalks, mark, selected, onSelect, isDragging }: {
  bridge: Bridge; sidewalks: boolean;
  /** The color of a named, starred or dangerous one, on all but its road. */
  mark?: string;
  selected?: boolean;
} & Picking) => {
  const theme = useContext(ThemeContext);
  const click = useBuildingClick(isDragging, () => bridge, ({ id }) => onSelect?.(id));
  const lineRef = useRef<THREE.MeshBasicMaterial>(null);
  const { deck, line, seams, solid, lines } = useMemo(() => {
    const look = { ...bridge.look, walk: bridge.look.walk && sidewalks }, { path, width } = bridge;
    return {
      deck: continuousDeck(path, width, look.walk, theme, mark, look.lanes, bridge), line: look.lanes === 1 ? null : deckLine(path, width, look.lanes, bridge.open),
      seams: look.walk ? deckSeams(path, width) : null,
      ...(look.lanes ? overpassStructure({ ...bridge, look }, theme, mark) : bridgeTowers({ ...bridge, look }, theme, mark)),
    };
  }, [bridge, sidewalks, theme, mark]);
  useEffect(() => () => [deck, line, seams, solid, lines].forEach(g => g?.dispose()), [deck, line, seams, solid, lines]);
  useFrame(({ clock }) => {
    // In step with the line down the middle of the streets.
    if (lineRef.current) lineRef.current.opacity = 0.5 + Math.sin(clock.elapsedTime * 1.5) * 0.4;
  });
  return (
    <group name="bridge" {...(onSelect ? click : {})}>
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
        <lineBasicMaterial vertexColors transparent />
      </lineSegments>
      {seams && (
        <lineSegments geometry={seams} raycast={() => null} renderOrder={1}>
          <lineBasicMaterial color={mark ?? theme.primary} transparent opacity={0.55} depthWrite={false} />
        </lineSegments>
      )}
      {line && (
        <mesh geometry={line} raycast={() => null} renderOrder={1}>
          <meshBasicMaterial ref={lineRef} color={theme.highlight} transparent opacity={0.9} side={THREE.DoubleSide} blending={THREE.AdditiveBlending} depthWrite={false}
            polygonOffset polygonOffsetFactor={-1} polygonOffsetUnits={-4} />
        </mesh>
      )}
      {selected && [deck, solid].map((shape, i) => (
        <mesh key={i} name="bridge-glow" geometry={shape} raycast={() => null} renderOrder={1}>
          <meshBasicMaterial color={mark ?? theme.primary} transparent opacity={GLOW} side={THREE.DoubleSide} depthWrite={false}
            polygonOffset polygonOffsetFactor={-1} polygonOffsetUnits={-1} />
        </mesh>
      ))}
    </group>
  );
});

interface OlderBridge { id: number; tiles: DeckTile[]; pillars: OverpassPillar[]; width: number }

/** What sets apart a bridge drawn as tiles and pillars: its edges lit in the color of its mark, and the glow of a picked one. */
const OlderBridgeMarks = React.memo(({ bridge, mark, selected }: { bridge: OlderBridge; mark?: string; selected: boolean }) => {
  const theme = useContext(ThemeContext);
  const edges = useMemo(() => (mark ? deckEdges(bridge) : null), [bridge, mark]);
  const fill = useMemo(() => (selected ? deckFill(bridge) : null), [bridge, selected]);
  useEffect(() => () => edges?.dispose(), [edges]);
  useEffect(() => () => fill?.dispose(), [fill]);
  return (
    <group name="bridge-marks">
      {edges && <lineSegments geometry={edges} raycast={() => null} renderOrder={1}><lineBasicMaterial color={mark} /></lineSegments>}
      {fill && (
        <mesh name="bridge-glow" geometry={fill} raycast={() => null} renderOrder={1}>
          <meshBasicMaterial color={mark ?? theme.primary} transparent opacity={GLOW} depthWrite={false} />
        </mesh>
      )}
    </group>
  );
});

/** Saved overpasses from the DB. One with a City Gen 2.0 look is a model of its own, the rest are instanced decks + pillars. */
export const Overpasses = React.memo(({ overpasses, roads, sidewalks = true, bridges: known, only, hidden, selectedId, onSelect, isDragging }: {
  overpasses: OverpassRow[]; roads: any[]; sidewalks?: boolean;
  /** Those that are bridges: they take a click and the colors of their marks. The rest are pieces of street. */
  bridges?: MapBridge[];
  /** The only ones to draw, or those not to, by id. The others still count for where legs stand and roads join. */
  only?: number[];
  hidden?: number[];
  selectedId?: number | null;
} & Picking) => {
  const theme = useContext(ThemeContext);
  const deckRef = useRef<THREE.InstancedMesh>(null);
  const edgeRef = useRef<THREE.InstancedMesh>(null);
  const pillarRef = useRef<THREE.InstancedMesh>(null);

  const geometry = useMemo(() => {
    const tiles: Array<DeckTile & { id: number; width: number }> = [];
    const pillars: Array<OverpassPillar & { id: number }> = [];
    const bridges: Bridge[] = [];
    const older: OlderBridge[] = [];
    const joins = rampJoins(overpasses), junctions = raisedJunctions(overpasses), held = heldEnds(overpasses, joins);
    savedOverpasses(overpasses, roads || []).forEach(o => {
      if ((only && !only.includes(o.row.id)) || hidden?.includes(o.row.id)) return;
      if (o.look) {
        const { path, pillars, look } = o, { id, width } = o.row, others = look.lanes ? overpasses.filter(other => other.id !== id) : [];
        const mine = joins.filter(({ ramp }) => ramp === o.row), [start, end] = goesOn(path, others).map((on, i) => on || !!held.get(id)?.[i]);
        const legs = look.lanes ? overpassLegs(path, width, roads || [], others, look.lanes) : { side: 0, at: [] };
        const lamps = look.lanes && look.lanes > 1 ? overpassLamps(path, width, others).filter(clearOf(id, junctions)) : [], { seen } = courseOf(path);
        deckPieces(id, path, junctions, openings(o.row, joins)).forEach(({ from, to, path: part, open, mouths, joined }, i, pieces) => {
          const here = (places: number[]) => (pieces.length > 1 || mouths.length ? places.filter(s => s > from && s < to).map(s => s - from) : places);
          bridges.push({ id, piece: i ? `${id} ${i}` : `${id}`, path: part, width, look, legs: { ...legs, at: here(legs.at) }, lamps: here(lamps),
            pillars: pieces.length > 1 ? pillars.filter(p => { const { s } = seen(p.x, p.z); return s > from && s < to; }) : pillars,
            joined: [joined[0] || (from <= 0 && start), joined[1] || (i === pieces.length - 1 && end)], open, mouths, joins: mine });
        });
        return;
      }
      const { id, width } = o.row;
      o.tiles.forEach(t => tiles.push({ ...t, id, width }));
      o.pillars.forEach(p => pillars.push({ ...p, id }));
      older.push({ id, tiles: o.tiles, pillars: o.pillars, width });
    });
    return { tiles, pillars, bridges, older };
  }, [overpasses, roads, only, hidden]);

  /** The color of each bridge's marks, by id. An overpass isn't in it at all. */
  const marks = useMemo(() => new Map((known ?? []).map(b => [b.id, markColor(b.row, b.known, theme)])), [known, theme]);
  const bridgeOf = (piece?: { id: number }) => (piece && marks.has(piece.id) ? piece : undefined);
  const onDeck = useBuildingClick(isDragging, i => bridgeOf(geometry.tiles[i ?? -1]), ({ id }) => onSelect?.(id));
  const onPillar = useBuildingClick(isDragging, i => bridgeOf(geometry.pillars[i ?? -1]), ({ id }) => onSelect?.(id));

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
      // Kept from the first click on: without a new one, a road built later is never found under the pointer.
      deckRef.current.computeBoundingSphere();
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
      pillarRef.current.computeBoundingSphere();
    }
  }, [geometry]);

  useEffect(() => {
    const pillars = pillarRef.current;
    if (!pillars?.setColorAt) return;
    geometry.pillars.forEach((p, i) => pillars.setColorAt(i, new THREE.Color(marks.get(p.id) ?? theme.border)));
    if (pillars.instanceColor) pillars.instanceColor.needsUpdate = true;
  }, [geometry, marks, theme]);

  // Fixed buffer size — instancedMesh allocates its WebGL buffer at mount and
  // cannot grow. Map switches recompute geometry but keep the same mesh alive,
  // so we need headroom for the largest overpass set any map could have.
  const MAX_TILES = 2000;
  const MAX_PILLARS = 500;

  const bridges = geometry.bridges.map(bridge => (
    <BridgeModel key={bridge.piece} bridge={bridge} sidewalks={sidewalks} mark={marks.get(bridge.id)} selected={bridge.id === selectedId}
      onSelect={marks.has(bridge.id) ? onSelect : undefined} isDragging={isDragging} />
  ));
  if (geometry.tiles.length === 0) return bridges.length ? <group>{bridges}</group> : null;

  return (
    <group>
      {bridges}
      {geometry.older.filter(b => marks.get(b.id) || b.id === selectedId).map(b => (
        <OlderBridgeMarks key={b.id} bridge={b} mark={marks.get(b.id)} selected={b.id === selectedId} />
      ))}
      <instancedMesh ref={deckRef} args={[null as any, null as any, MAX_TILES]} frustumCulled={false} renderOrder={DRAW_ORDER.deck} {...(onSelect ? onDeck : {})}>
        <boxGeometry args={[1, 1, 1]} />
        <meshBasicMaterial color={theme.border} transparent opacity={0.7} />
      </instancedMesh>
      <instancedMesh ref={edgeRef} args={[null as any, null as any, MAX_TILES]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshBasicMaterial color={theme.highlight} transparent opacity={0.8} blending={THREE.AdditiveBlending} depthWrite={false} />
      </instancedMesh>
      <instancedMesh ref={pillarRef} args={[null as any, null as any, MAX_PILLARS]} frustumCulled={false} renderOrder={DRAW_ORDER.pillar} {...(onSelect ? onPillar : {})}>
        <cylinderGeometry args={PILLAR_SHAPE} />
        {/* Each pillar has a color of its own, set above. */}
        <meshBasicMaterial transparent opacity={0.7} />
      </instancedMesh>
    </group>
  );
});

/**
 * The overpass being drawn in DRAW_ROADS, live as the trail, HEIGHT, or RAMP_LENGTH change. With the 2.0 look it is
 * the very road that will be built (`drawn`), with those it joins. A LEGACY one is a semi-transparent ghost.
 */
export const OverpassPreview = React.memo(({ drawn, overpasses, ...ghost }: GhostProps & { drawn?: DrawnRoads | null; overpasses?: OverpassRow[] }) => {
  const all = useMemo(() => [...overpasses ?? [], ...drawn?.rows ?? []], [overpasses, drawn]);
  const only = useMemo(() => (drawn ? [...drawn.joined, ...drawn.rows.map(row => row.id)] : []), [drawn]);
  return drawn ? <Overpasses overpasses={all} roads={ghost.roads} only={only} /> : <OverpassGhost {...ghost} />;
});

interface GhostProps {
  trail: THREE.Vector3[][];
  height: number;
  width: number;
  rampLength: number;
  rampLengthStart?: number;
  rampLengthEnd?: number;
  pillarSpacing?: number;
  roads: any[];
}

const OverpassGhost = React.memo(({ trail, height, width, rampLength, rampLengthStart, rampLengthEnd, pillarSpacing = 12, roads }: GhostProps) => {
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
