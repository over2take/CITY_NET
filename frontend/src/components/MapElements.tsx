import { parseWaterBodies, submergedSpans } from '../cityGen/water';
import { sidewalkEdges } from '../utils/streetSidewalks';
import React, { useRef, useState, useEffect, useMemo, useContext } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { mapControls, viewFromAbove } from '../utils/cameraMoves';
import { SMALLEST_DRAG, type Spot } from '../utils/cityArea';
import { resolveDeployHealth } from '../utils/rhombusHelpers';
import { parseOverpassPoints, buildOverpassGeometry } from '../utils/overpassHelpers';
import { DRAW_ORDER } from '../utils/drawOrder';
import { fillLoops, type Streets } from '../utils/joinedStreets';
import { waterShapes } from '../utils/waterShapes';
import { standsLowIn } from '../utils/standsLow';
import { alleyRibbons, type PavedLane, buildRoadRibbonGeometry } from '../utils/roadHelpers';
import { ThemeContext } from '../theme/themes';
import { landing, type Decks } from '../utils/decks';
import { newChange } from '../utils/oneChange';
import { linksWith } from '../utils/rampShapes';

export const DistrictInteractions = React.memo(({ view, locations, onSelectionChange, roadTrail, setRoadTrail, waterTrail, setWaterTrail, onWaterDrawEnd, roadDrawMode, snapToGrid, drawingRoadWidth, isBatchSelecting, setSelectedIds, rhombusState, setRhombusState, userName, refreshLocations, token, roadLayerMode, cityGenDrawMode, genBoundaryTrail, setGenBoundaryTrail, onBoundaryDrawEnd, lookingAround = false, cityArea = null, decks = null }: any) => {
  const theme = useContext(ThemeContext);
  const { camera, gl, controls } = useThree();
  const [dragStart, setDragStart] = useState<THREE.Vector3 | null>(null);
  const [dragEnd, setDragEnd] = useState<THREE.Vector3 | null>(null);
  const [isPainting, setIsPainting] = useState(false);
  const raycaster = useRef(new THREE.Raycaster());
  const mouseScreenPos = useRef<{ x: number, y: number } | null>(null);
  const waterTrailRef = useRef<THREE.Vector3[]>([]);

  // city_gen can either drag a rectangle or trace a boundary. Tracing reuses the water
  // path exactly — same pointer handling, same feel — writing to a different trail.
  // Once a city is made the map is the GM's to look around, and the area stays picked (2026-12-25): only `picking` holds the camera and takes the mouse.
  const picking = view === 'city_gen' && !lookingAround;
  const tracingBoundary = picking && cityGenDrawMode === 'draw';
  const isTracing = view === 'draw_water' || tracingBoundary;
  const setTrail = tracingBoundary ? setGenBoundaryTrail : setWaterTrail;
  const activeTrail = tracingBoundary ? genBoundaryTrail : waterTrail;
  /** The last area there was and the line as it is now, for what runs later. */
  const now = useRef({ area: cityArea, line: genBoundaryTrail });
  useEffect(() => { now.current = { area: cityArea ?? now.current.area, line: genBoundaryTrail }; });
  const lineBefore = useRef<Spot[]>([]);
  const looked = useRef(false);
  /** DRAW_ROADS was open already: another layer of it is drawn from where the GM is. */
  const drawing = useRef(false);

  useFrame((state, delta) => {
    if (view === 'draw_roads' && isPainting && mouseScreenPos.current && controls) {
      const rect = gl.domElement.getBoundingClientRect();
      const mx = mouseScreenPos.current.x - rect.left;
      const my = mouseScreenPos.current.y - rect.top;
      const edgeSize = 40; 
      let panX = 0;
      let panZ = 0;

      if (mx < edgeSize) panX = -1;
      else if (mx > rect.width - edgeSize) panX = 1;
      
      if (my < edgeSize) panZ = -1;
      else if (my > rect.height - edgeSize) panZ = 1;

      if (panX !== 0 || panZ !== 0) {
        const speed = 40 * delta;
        if ((controls as any).moveTo) {
            const t = new THREE.Vector3();
            (controls as any).getTarget(t);
            (controls as any).moveTo(t.x + panX * speed, t.y, t.z + panZ * speed, false);
        } else {
            camera.position.x += panX * speed;
            camera.position.z += panZ * speed;
            (controls as any).target.x += panX * speed;
            (controls as any).target.z += panZ * speed;
        }
        
        camera.updateMatrixWorld();

        // Continue drawing road while panning
        const mouse = new THREE.Vector2((mx / rect.width) * 2 - 1, -(my / rect.height) * 2 + 1);
        raycaster.current.setFromCamera(mouse, camera);
        const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
        const target = new THREE.Vector3(); 
        raycaster.current.ray.intersectPlane(plane, target);
        if (snapToGrid) { target.x = Math.round(target.x); target.z = Math.round(target.z); }

        if (setRoadTrail) {
          setRoadTrail((prev: any) => {
              if (!prev || prev.length === 0) return prev;
              const newPaths = [...prev];
              const currentPath = [...newPaths[newPaths.length - 1]];
              if (roadDrawMode === 'straight') {
                  currentPath[1] = target.clone();
              } else {
                  const lastPos = currentPath[currentPath.length - 1];
                  if (!lastPos || target.distanceTo(lastPos) > 0.8) currentPath.push(target.clone());
              }
              newPaths[newPaths.length - 1] = currentPath;
              return newPaths;
          });
        }
      }
    }
  });

  useEffect(() => {
    // Back to picking after looking around: over the area there is, not the middle of the map.
    const area = picking && looked.current ? now.current.area : null;
    looked.current = view === 'city_gen' && lookingAround;
    const own = mapControls(controls), layer = drawing.current && view === 'draw_roads';
    drawing.current = view === 'draw_roads' && !!controls;
    if (own && layer) {
      const over = roadLayerMode === 'overpass';
      if (!over) {
        // A ROAD is drawn from straight above: over the ground in the middle of the screen, as far off as it was.
        const from = camera.position, to = camera.getWorldDirection(new THREE.Vector3()), far = Math.min(to.y < -0.05 ? -from.y / to.y : own.distance, own.maxDistance);
        const x = from.x + to.x * far, z = from.z + to.z * far;
        own.stop();
        own.setFocalOffset(0, 0, 0, false);
        own.setLookAt(x, far, z + 0.1, x, 0, z, false);
      }
      own.maxPolarAngle = over ? Math.PI / 2 : 0.01;
      return;
    }
    if ((view === 'district' || view === 'draw_roads' || view === 'draw_water' || picking || isBatchSelecting) && controls) {
      if ((controls as any).setLookAt) {
          const { x, z, height } = area ? viewFromAbove(area, camera as THREE.PerspectiveCamera, mapControls(controls)?.maxDistance) : { x: 0, z: 0, height: 100 };
          if (typeof (controls as any).stop === 'function') (controls as any).stop();
          // Straight over the middle, whatever was clicked before (Camera.tsx).
          mapControls(controls)?.setFocalOffset(0, 0, 0, false);
          (controls as any).setLookAt(x, height, z + 0.1, x, 0, z, false);
      } else {
          camera.position.set(0, 100, 0.1);
          (controls as any).target.set(0, 0, 0);
      }
      (controls as any).update();
      (controls as any).minPolarAngle = 0;
      // Allow free tilt in overpass mode so the user can preview ramp height
      (controls as any).maxPolarAngle = (view === 'draw_roads' && roadLayerMode === 'overpass') ? Math.PI / 2 : 0.01;
    } else if (controls) {
      (controls as any).minPolarAngle = 0;
      (controls as any).maxPolarAngle = Math.PI;
    }
  }, [view, controls, camera, roadLayerMode, picking, lookingAround]);

  useEffect(() => {
    if (view !== 'district' && view !== 'draw_roads' && view !== 'draw_water' && !picking && !isBatchSelecting && !rhombusState?.active) return;

    /** The ground under the pointer. With `on`, for a token, a raised road counts as ground. */
    const getMouseWorldPos = (e: MouseEvent, on: Decks = null) => {
        const rect = gl.domElement.getBoundingClientRect();
        const mouse = new THREE.Vector2(
          ((e.clientX - rect.left) / rect.width) * 2 - 1,
          -((e.clientY - rect.top) / rect.height) * 2 + 1
        );
        raycaster.current.setFromCamera(mouse, camera);
        const spot = landing(on, raycaster.current.ray);
        const target = new THREE.Vector3(spot?.x ?? 0, 0, spot?.z ?? 0);
        if (snapToGrid) { target.x = Math.round(target.x); target.z = Math.round(target.z); }
        return target;
    };

    const deployRhombus = async (pos: THREE.Vector3) => {
        // Enforce ONE rhombus per user per context
        const existing = locations.find((l: any) => l.shape === 'rhombus' && l.owner === userName);
        
        const newRhombus = {
            name: rhombusState.name || '',
            description: rhombusState.description || '',
            x: pos.x, y: 0.1, z: pos.z,
            width: 3.75, height: 3.75, depth: 3.75,
            shape: 'rhombus',
            color: rhombusState.color,
            owner: userName,
            ...resolveDeployHealth(existing, rhombusState),
            battle_map_id: null,
            floor_index: null
        };

        if (existing) {
            // Move existing
            await fetch(`/api/locations/${existing.id}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                body: JSON.stringify(newRhombus)
            });
        } else {
            // Create new
            await fetch('/api/locations', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(newRhombus)
            });
        }

        refreshLocations();
        setRhombusState(p => ({ ...p, active: false }));
    };

    const handlePointerDown = (e: PointerEvent) => {
        if (e.button !== 0) return;
        
        if (rhombusState?.active) {
            deployRhombus(getMouseWorldPos(e, decks));
            return;
        }

        const pos = getMouseWorldPos(e);

        if (view === 'draw_roads' && setRoadTrail) {
            if (controls) (controls as any).enabled = false;
            setIsPainting(true); 
            setRoadTrail((prev: any) => [...prev, [pos.clone(), pos.clone()]]);
        } else if (isTracing && setTrail) {
            if (controls) (controls as any).enabled = false;
            setIsPainting(true);
            const initialPath = [pos.clone()];
            lineBefore.current = now.current.line ?? [];
            setTrail(initialPath);
            waterTrailRef.current = initialPath;
        } else if (view === 'district' || picking || isBatchSelecting) {
            if (controls) (controls as any).enabled = false;
            setDragStart(pos.clone()); setDragEnd(pos.clone());
        }
    };

    const handlePointerMove = (e: PointerEvent) => {
        mouseScreenPos.current = { x: e.clientX, y: e.clientY };
        if (view === 'draw_roads' && isPainting && setRoadTrail) {
            const pos = getMouseWorldPos(e);
            setRoadTrail((prev: any) => {
                const newPaths = [...prev];
                const currentPath = [...newPaths[newPaths.length - 1]];
                if (roadDrawMode === 'straight') {
                    currentPath[1] = pos.clone();
                } else {
                    const lastPos = currentPath[currentPath.length - 1];
                    if (!lastPos || pos.distanceTo(lastPos) > 0.8) currentPath.push(pos.clone());
                }
                newPaths[newPaths.length - 1] = currentPath;
                return newPaths;
            });
        } else if (isTracing && isPainting && setTrail) {
            const pos = getMouseWorldPos(e);
            const lastPos = waterTrailRef.current[waterTrailRef.current.length - 1];
            if (!lastPos || pos.distanceTo(lastPos) > 0.8) {
                waterTrailRef.current.push(pos.clone());
                setTrail([...waterTrailRef.current]);
            }
        } else if (dragStart) {
            const pos = getMouseWorldPos(e); setDragEnd(pos.clone());
        }
    };

    const handlePointerUp = () => {
        mouseScreenPos.current = null;
        if (controls) (controls as any).enabled = true;
        if (view === 'draw_roads') { setIsPainting(false); return; }
        if (isTracing) {
            setIsPainting(false);
            const traced = [...waterTrailRef.current];
            if (tracingBoundary) {
                // The boundary stays on screen until GENERATE, so the GM can see the
                // area they drew. Water clears instead, because it saves immediately.
                // A click draws nothing, and leaves the line there was. Nothing traced: the mouse was let go of on the panel.
                if (traced.length > 2) onBoundaryDrawEnd?.(traced);
                else if (traced.length) setTrail?.(lineBefore.current);
                waterTrailRef.current = [];
                return;
            }
            if (onWaterDrawEnd && traced.length > 2) onWaterDrawEnd(traced);
            if (setWaterTrail) setWaterTrail([]);
            waterTrailRef.current = [];
            return;
        }
        if (!dragStart || !dragEnd) return;
        const minX = Math.min(dragStart.x, dragEnd.x); const maxX = Math.max(dragStart.x, dragEnd.x);
        const minZ = Math.min(dragStart.z, dragEnd.z); const maxZ = Math.max(dragStart.z, dragEnd.z);

        if (picking) {
            // A click picks nothing, and leaves the area there was.
            if (maxX - minX >= SMALLEST_DRAG && maxZ - minZ >= SMALLEST_DRAG) onSelectionChange({ min: new THREE.Vector3(minX, 0, minZ), max: new THREE.Vector3(maxX, 0, maxZ) });
        } else {
            const selectedIds: number[] = [];
            locations.forEach(loc => { if (loc.x >= minX && loc.x <= maxX && loc.z >= minZ && loc.z <= maxZ) selectedIds.push(loc.id); });
            if (selectedIds.length > 0) onSelectionChange(selectedIds);
        }
        setDragStart(null); setDragEnd(null);
    };

    gl.domElement.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    return () => {
        gl.domElement.removeEventListener('pointerdown', handlePointerDown);
        window.removeEventListener('pointermove', handlePointerMove);
        window.removeEventListener('pointerup', handlePointerUp);
    };
  }, [view, dragStart, dragEnd, isPainting, gl, camera, locations, onSelectionChange, controls, setRoadTrail, setWaterTrail, roadDrawMode, snapToGrid, rhombusState, setRhombusState, isBatchSelecting, userName, refreshLocations, decks, picking]);

  return (
    <>
      {dragStart && dragEnd && (
          <mesh position={[(dragStart.x + dragEnd.x) / 2, 0.1, (dragStart.z + dragEnd.z) / 2]}>
              <boxGeometry args={[Math.abs(dragEnd.x - dragStart.x), 0.1, Math.abs(dragEnd.z - dragStart.z)]} />
              <meshBasicMaterial color={theme.highlight} wireframe transparent opacity={0.5} />
          </mesh>
      )}
      {view === 'draw_roads' && roadTrail && roadTrail.length > 0 && (
          <group>
              {roadTrail.map((path, pathIdx) => (
                  <group key={pathIdx}>
                      {path.map((p: any, i: number) => {
                          if (i === path.length - 1) return null;
                          const pNext = path[i+1];
                          const dist = p.distanceTo(pNext);
                          if (dist < 0.1) return null;
                          const roadPos = p.clone().lerp(pNext, 0.5);
                          roadPos.y = 0.01;
                          return (
                              <group key={i} position={roadPos} onUpdate={(self) => self.lookAt(pNext)}>
                                  <mesh rotation={[-Math.PI / 2, 0, Math.PI / 2]}>
                                      <planeGeometry args={[dist, drawingRoadWidth]} />
                                      <meshBasicMaterial color={theme.highlight} transparent opacity={0.4} side={THREE.DoubleSide} />
                                  </mesh>
                              </group>
                          );
                      })}
                  </group>
              ))}
          </group>
      )}
      {isTracing && activeTrail && activeTrail.length > 0 && (
          <group>
              {activeTrail.map((p: any, i: number) => {
                  if (i === activeTrail.length - 1) return null;
                  const pNext = activeTrail[i+1];
                  const dist = p.distanceTo(pNext);
                  if (dist < 0.1) return null;
                  const linePos = p.clone().lerp(pNext, 0.5);
                  linePos.y = 0.02;
                  return (
                      <group key={i} position={linePos} onUpdate={(self) => self.lookAt(pNext)}>
                          <mesh rotation={[-Math.PI / 2, 0, Math.PI / 2]}>
                              <planeGeometry args={[dist, 0.5]} />
                              <meshBasicMaterial color={theme.friendly} transparent opacity={0.6} side={THREE.DoubleSide} />
                          </mesh>
                      </group>
                  );
              })}
              {activeTrail.length > 2 && (
                  // Draw closing line preview
                  <group position={activeTrail[activeTrail.length - 1].clone().lerp(activeTrail[0], 0.5)} onUpdate={(self) => self.lookAt(activeTrail[0])}>
                      <mesh rotation={[-Math.PI / 2, 0, Math.PI / 2]}>
                          <planeGeometry args={[activeTrail[activeTrail.length - 1].distanceTo(activeTrail[0]), 0.5]} />
                          <meshBasicMaterial color={theme.friendly} transparent opacity={0.3} side={THREE.DoubleSide} />
                      </mesh>
                  </group>
              )}
          </group>
      )}
    </>
  );
});

export const WaterBody = ({ body, crossed = false }: { body: any; crossed?: boolean }) => {
  const meshRef = useRef<THREE.Mesh>(null);
  const materialRef = useRef<THREE.ShaderMaterial>(null);
  const shape = useMemo(() => {
    try {
      const points = JSON.parse(body.points_json);
      if (!points || points.length < 3) return null;
      const path = (loop: { x: number; z: number }[]) => loop.map(p => new THREE.Vector2(p.x, -p.z));
      return waterShapes(points).map(({ points: outer, holes }) => {
        const s = new THREE.Shape(path(outer));
        s.holes = holes.map(hole => new THREE.Path(path(hole)));
        return s;
      });
    } catch (e) {
      return null;
    }
  }, [body.points_json]);

  const uniforms = useMemo(() => ({
    time: { value: 0 },
    baseColor: { value: new THREE.Color("#0055aa") },
    waveColor: { value: new THREE.Color("#33aaff") },
    ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
  }), []);

  const phaseOffset = useMemo(() => Math.random() * Math.PI * 2, []);
  
  useFrame((state) => {
    if (meshRef.current) {
      const wave = Math.sin(state.clock.elapsedTime * 1.5 + phaseOffset);
      meshRef.current.position.y = 0.035 + wave * 0.005; // slight bobbing
    }
    if (materialRef.current) {
      materialRef.current.uniforms.time.value = state.clock.elapsedTime;
    }
  });

  if (!shape) return null;

  return (
    <mesh ref={meshRef} position={[0, 0.035, 0]} rotation={[-Math.PI / 2, 0, 0]}>
      <shapeGeometry args={[shape]} />
      <shaderMaterial
        ref={materialRef}
        fog
        transparent={true}
        side={THREE.DoubleSide}
        depthWrite={true}
        polygonOffset={true}
        polygonOffsetFactor={crossed ? 0 : -4}
        polygonOffsetUnits={crossed ? 0 : -4}
        uniforms={uniforms}
        vertexShader={`
          varying vec2 vUv;
          varying vec3 vPos;
          #include <fog_pars_vertex>
          void main() {
            vUv = uv;
            vPos = position;
            vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
            gl_Position = projectionMatrix * mvPosition;
            #include <fog_vertex>
          }
        `}
        fragmentShader={`
          uniform float time;
          uniform vec3 baseColor;
          uniform vec3 waveColor;
          varying vec2 vUv;
          varying vec3 vPos;
          #include <fog_pars_fragment>
          
          void main() {
            // Organic, broken-up wavy lines traveling left to right
            
            // Base wavy movement
            float wave = sin(vPos.x * 2.5 - time * 1.5 + sin(vPos.y * 3.0) * 1.2);
            
            // Secondary noise/wave to break the lines into dashes and offset them
            float dashMask = sin(vPos.x * 4.0 - time * 1.0 + vPos.y * 8.0);
            
            // Cylinder gradient running right to left (+ time moves it left)
            float cylinder = sin(vPos.x * 1.5 + time * 2.0) * 0.5 + 0.5;
            
            // Combine and sharpen to create small, disconnected wave ripples
            // Multiply by cylinder gradient to sweep the opacity
            float lines = smoothstep(0.8, 1.0, wave) * smoothstep(0.2, 0.8, dashMask) * cylinder;
            
            vec3 finalColor = mix(baseColor, waveColor, lines * 0.8);
            float alpha = 0.5 + lines * 0.5;
            
            gl_FragColor = vec4(finalColor, alpha);
            #include <fog_fragment>
          }
        `}
      />
    </mesh>
  );
};

export const WaterBodies = React.memo(({ waterBodies, overpasses, locations }: {
  waterBodies: any[];
  locations?: Parameters<typeof standsLowIn>[1];
  overpasses?: { points: string }[];
}) => {
  // A slope-dependent depth bias can pull the water in front of a low
  // ramp or a quay in an oblique view. Keep the old bias on unrelated water bodies.
  const crossed = useMemo(() => {
    const spans = (overpasses ?? []).flatMap(row => {
      const points = parseOverpassPoints(row.points);
      return points[0]?.eased ? points.slice(1).map((b, i) => ({ x1: points[i].x, z1: points[i].z, x2: b.x, z2: b.z })) : [];
    });
    return waterBodies.map(body => {
      const polygons = parseWaterBodies([body]);
      return spans.some(span => submergedSpans(polygons, span).length > 0) || standsLowIn(polygons, locations ?? []);
    });
  }, [waterBodies, overpasses, locations]);
  return (
    <group>
      {waterBodies.map((body, i) => <WaterBody key={body.id} body={body} crossed={crossed[i]} />)}
    </group>
  );
});

function AlleySurfaces({ lanes, streets }: { lanes: PavedLane[]; streets: Streets }) {
  const theme = useContext(ThemeContext);
  const [base, trim, seams] = useMemo(() => {
    const { surfaces, edges, joints, accents } = alleyRibbons(lanes, sidewalkEdges(streets));
    return [buildRoadRibbonGeometry([], 1, 3, surfaces), buildRoadRibbonGeometry([], 1, 3, edges.concat(accents)),
      buildRoadRibbonGeometry([], 1, 3, joints)];
  }, [lanes, streets]);
  useEffect(() => () => { base.dispose(); trim.dispose(); seams.dispose(); }, [base, trim, seams]);
  return (
    <group name="service-alleys">
      <mesh geometry={base} position={[0, .041, 0]}>
        <meshBasicMaterial color={theme.primary} transparent opacity={.18} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
      <mesh geometry={seams} position={[0, .043, 0]}>
        <meshBasicMaterial color={theme.primary} transparent opacity={.34} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
      <mesh geometry={trim} position={[0, .045, 0]}>
        <meshBasicMaterial color={theme.primary} transparent opacity={.68} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
    </group>
  );
}

export const Roads = React.memo(({ streets, alleys }: {
  streets: Streets; alleys?: PavedLane[];
}) => {
  const theme = useContext(ThemeContext);
  const coreMatRef = useRef<THREE.MeshBasicMaterial>(null);

  useFrame((state) => {
    if (coreMatRef.current) {
      coreMatRef.current.opacity = 0.5 + Math.sin(state.clock.elapsedTime * 1.5) * 0.4;
    }
  });

  const { baseGeo, coreGeo, joinedGeo } = useMemo(() => {
    const { chains, patches, joined } = streets;
    const surface = joined && fillLoops(joined.curbs);
    return {
      baseGeo: buildRoadRibbonGeometry(chains, 1, 3, patches),
      coreGeo: buildRoadRibbonGeometry(joined ? [...chains, ...joined.lanes] : chains, 0.08),
      joinedGeo: surface && new THREE.BufferGeometry()
        .setAttribute('position', new THREE.Float32BufferAttribute(surface.positions, 3)).setIndex(surface.indices),
    };
  }, [streets]);

  useEffect(() => () => { baseGeo.dispose(); coreGeo.dispose(); joinedGeo?.dispose(); }, [baseGeo, coreGeo, joinedGeo]);

  return (
    <group>
      {!!alleys?.length && <AlleySurfaces lanes={alleys} streets={streets} />}
      {/* Road Base - Vibrant Cyber Green, then the 2.0 streets, one surface with no overlaps */}
      {[baseGeo, joinedGeo].map((geometry, i) => geometry && (
        <mesh key={i} geometry={geometry} position={[0, 0.05, 0]} frustumCulled={false} renderOrder={DRAW_ORDER.street}>
          <meshBasicMaterial color={theme.border} transparent opacity={0.7} side={THREE.DoubleSide} />
        </mesh>
      ))}

      {/* Road Core - Pulsing Neon Link. Always after the pavement: left to the renderer, turning the camera put it
          underneath, and dim. The offset keeps the two from flickering through each other at a distance. */}
      <mesh geometry={coreGeo} position={[0, 0.06, 0]} frustumCulled={false} renderOrder={1}>
        <meshBasicMaterial ref={coreMatRef} color={theme.highlight} transparent opacity={0.9} side={THREE.DoubleSide} blending={THREE.AdditiveBlending} depthWrite={false}
          polygonOffset polygonOffsetFactor={-1} polygonOffsetUnits={-4} />
      </mesh>
    </group>
  );
});

/** Find all segment IDs in the same connected chain as the clicked segment. */
const findChainIds = (clickedId: number, roads: any[], tol = 0.5): number[] => {
  const key = (x: number, z: number) => `${Math.round(x / tol)},${Math.round(z / tol)}`;
  const nodeMap = new Map<string, number[]>();
  roads.forEach(r => {
    const k0 = key(r.x1, r.z1), k1 = key(r.x2, r.z2);
    if (!nodeMap.has(k0)) nodeMap.set(k0, []);
    if (!nodeMap.has(k1)) nodeMap.set(k1, []);
    nodeMap.get(k0)!.push(r.id);
    nodeMap.get(k1)!.push(r.id);
  });
  const segById = new Map(roads.map(r => [r.id, r]));
  const visited = new Set<number>();
  const queue = [clickedId];
  while (queue.length) {
    const id = queue.pop()!;
    if (visited.has(id)) continue;
    visited.add(id);
    const seg = segById.get(id);
    if (!seg) continue;
    // Only walk through degree-2 nodes (straight road, no junction)
    for (const nodeKey of [key(seg.x1, seg.z1), key(seg.x2, seg.z2)]) {
      const neighbours = nodeMap.get(nodeKey) || [];
      if (neighbours.length === 2) neighbours.forEach(nid => { if (!visited.has(nid)) queue.push(nid); });
    }
  }
  return [...visited];
};

const segmentMatrix = (r: any, obj: THREE.Object3D) => {
  const p1 = new THREE.Vector3(r.x1, 0.05, r.z1);
  const p2 = new THREE.Vector3(r.x2, 0.05, r.z2);
  const dist = p1.distanceTo(p2) + (r.width * 0.1);
  obj.position.copy(p1.clone().lerp(p2, 0.5));
  obj.scale.set(dist, r.width, 1);
  obj.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), p2.clone().sub(p1).normalize());
  obj.rotateX(-Math.PI / 2);
};

export const RoadEraser = React.memo(({ roads, overpasses = [], token, eraseMode, refreshRoads, refreshOverpasses }: {
  roads: any[];
  overpasses?: any[];
  token: string;
  eraseMode: 'segment' | 'path';
  refreshRoads: () => void;
  refreshOverpasses?: () => void;
}) => {
  const theme = useContext(ThemeContext);
  const [hoveredRoadId, setHoveredRoadId] = useState<number | null>(null);
  const [hoveredOverpassId, setHoveredOverpassId] = useState<number | null>(null);

  const hoveredChain = useMemo(
    () => (hoveredRoadId !== null && eraseMode === 'path') ? new Set(findChainIds(hoveredRoadId, roads)) : null,
    [hoveredRoadId, eraseMode, roads]
  );

  const deleteRoadIds = async (ids: number[]) => {
    await Promise.all(ids.map(id =>
      fetch(`/api/roads/${id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } })
    ));
    refreshRoads();
  };

  const deleteOverpass = async (id: number) => {
    const init = { method: 'DELETE', headers: { ...newChange(), Authorization: `Bearer ${token}` } }, links = linksWith([id], overpasses, roads);
    await Promise.all([`/api/overpasses/${id}`, ...links.map(r => `/api/roads/${r.id}`)].map(url => fetch(url, init)));
    if (links.length) refreshRoads();
    refreshOverpasses?.();
  };

  // Build overpass deck tiles for each overpass so they're clickable in the scene
  const overpassTiles = useMemo(() => {
    return (overpasses || []).map(o => {
      const pts = parseOverpassPoints(o.points);
      if (pts.length < 2) return { id: o.id, tiles: [] };
      const { tiles } = buildOverpassGeometry(pts, {
        height: o.height, width: o.width,
        rampLength: o.ramp_length, pillarSpacing: o.pillar_spacing,
      }, roads);
      return { id: o.id, tiles, width: o.width };
    });
  }, [overpasses, roads]);

  return (
    <group>
      {/* Road segments */}
      {roads.map(r => {
        const isHovered = eraseMode === 'segment' ? r.id === hoveredRoadId : (hoveredChain?.has(r.id) ?? false);
        const p1 = new THREE.Vector3(r.x1, 0.05, r.z1);
        const p2 = new THREE.Vector3(r.x2, 0.05, r.z2);
        const dist = p1.distanceTo(p2) + (r.width * 0.1);
        const dir = p2.clone().sub(p1).normalize();
        const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), dir);
        const pitchQ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
        return (
          <mesh
            key={`road-${r.id}`}
            position={p1.clone().lerp(p2, 0.5)}
            quaternion={quat.clone().multiply(pitchQ)}
            scale={[dist, r.width, 1]}
            onPointerOver={(e) => { e.stopPropagation(); setHoveredRoadId(r.id); setHoveredOverpassId(null); }}
            onPointerOut={() => setHoveredRoadId(null)}
            onClick={async (e) => {
              e.stopPropagation();
              const ids = eraseMode === 'path' ? findChainIds(r.id, roads) : [r.id];
              await deleteRoadIds(ids);
            }}
          >
            <planeGeometry args={[1, 1]} />
            <meshBasicMaterial color={isHovered ? theme.danger : theme.border} transparent opacity={isHovered ? 0.85 : 0.7} side={THREE.DoubleSide} />
          </mesh>
        );
      })}

      {/* Overpass deck tiles — whole overpass deletes on click */}
      {overpassTiles.map(({ id, tiles, width }) =>
        (tiles as any[]).map((t, ti) => {
          const isHovered = id === hoveredOverpassId;
          return (
            <mesh
              key={`op-${id}-${ti}`}
              position={[t.x, t.y, t.z]}
              rotation={new THREE.Euler(0, t.yaw, t.pitch, 'YZX')}
              scale={[t.length, 0.5, width]}
              onPointerOver={(e) => { e.stopPropagation(); setHoveredOverpassId(id); setHoveredRoadId(null); }}
              onPointerOut={() => setHoveredOverpassId(null)}
              onClick={async (e) => { e.stopPropagation(); await deleteOverpass(id); }}
            >
              <boxGeometry args={[1, 1, 1]} />
              <meshBasicMaterial color={isHovered ? theme.danger : theme.border} transparent opacity={isHovered ? 0.85 : 0.75} />
            </mesh>
          );
        })
      )}
    </group>
  );
});


