import React, { useRef, useState, useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { Html } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { HealthBar } from '../HealthBar';
import { useStreamerVisibility } from '../context/StreamerVisibilityContext';
import { IS_SPECTATOR } from '../streamerMode';
import { parseVehicleState } from '../types';
import { canMoveToken } from '../utils/tokenControl';
import { useParts } from '../sheets/parts';
import { useConditionList } from '../hooks/useConditionList';
import { parseOnToken, shownConditions, mapIcons } from '../sheets/tokenConditions';
import { ConditionIcon } from './ConditionIcon';

/**
 * Marks a token as being inside a vehicle.
 *
 * Always drawn rather than gated behind hover, unlike the name tag: cover you have to
 * hover to discover is cover nobody accounts for. The state is mirrored onto the token
 * by the server, so this never reads anyone's sheet.
 */
function VehicleTag({ raw, height, isBattleMap }: { raw: string | null | undefined; height: number; isBattleMap: boolean }) {
  const vehicle = parseVehicleState(raw);
  if (!vehicle) return null;
  return (
    <Html
      position={[0, isBattleMap ? 0.1 : (height * 0.8) + 1.6, 0]}
      center
      zIndexRange={[100, 0]}
      occlude={!isBattleMap}
      style={{ pointerEvents: 'none', userSelect: 'none' }}
    >
      <div style={{
        // Framed in the theme's own colour like every other token label; the accent is
        // reserved for the text, which is the part that says a vehicle is involved.
        background: 'rgba(0,0,0,0.8)', border: '1px solid var(--green)', padding: '1px 5px',
        fontSize: '9px', color: 'var(--vehicle)', whiteSpace: 'nowrap', textTransform: 'uppercase',
        fontFamily: 'monospace', letterSpacing: '1px',
        transform: isBattleMap ? 'translateY(-24px)' : undefined,
      }}>
        {vehicle.name} · AC {vehicle.ac} · AR {vehicle.armorRating} · {vehicle.hp}/{vehicle.hpMax}
        {vehicle.moving ? ' · MOVING' : ''}
        {(vehicle.occupants?.length ?? 0) > 1 && (
          // Only worth saying when it is shared: one name on your own car is noise.
          <div style={{ opacity: 0.8, fontSize: '8px' }}>{vehicle.occupants!.join(' · ')}</div>
        )}
      </div>
    </Html>
  );
}

/**
 * A token's conditions on the map (4e2b2; approved mockup docs/mockups/builder-conditions.html,
 * 2026-10-09): up to four icons above it, then +N, pointing at one naming it. Drawn for everyone
 * and whatever the game's health, since a game without token health may track harm in conditions
 * alone. The game's list is one request shared by every token (useConditionList).
 * First in the row (8w2; approved mockup waiting-hits-quicker): a blinking ! while a hit waits on the token that this viewer
 * may apply (`waiting`), clicked to open the token's HEALTH at its waiting hits (`onWaiting`).
 */
function ConditionIcons({ raw, gameSystem, height, isBattleMap, waiting = false, onWaiting }: { raw: string | null | undefined; gameSystem?: string; height: number; isBattleMap: boolean; waiting?: boolean; onWaiting?: () => void }) {
  const game = useConditionList(gameSystem);
  const { icons, more, moreNames } = mapIcons(shownConditions(parseOnToken(raw), game));
  if (!icons.length && !waiting) return null;
  return (
    <Html
      position={[0, isBattleMap ? 0.1 : (height * 0.8) + 4.4, 0]}
      center
      zIndexRange={[100, 0]}
      occlude={!isBattleMap}
      // Above the map's canvas from the start (App.css .map-clickable-layer): drei sets the layer's z-index only as the
      // camera moves, and a second mount (React's StrictMode, the dev server) wipes it, leaving the ! under the canvas.
      wrapperClass="map-clickable-layer"
      style={{ pointerEvents: 'none', userSelect: 'none' }}
    >
      {/* A number hangs off its icon's corner (8d3a): the row spaced wider while one shows, so it never touches the next icon. */}
      <div data-testid="map-conditions" style={{ display: 'flex', gap: icons.some((c) => c.value !== undefined) ? '8px' : '3px', transform: isBattleMap ? 'translateY(-60px)' : undefined }}>
        {waiting && (
          <button type="button" className="waiting-bang" title="A hit waits: open its HEALTH" aria-label="A hit waits: open its HEALTH"
            onClick={(e) => { e.stopPropagation(); onWaiting?.(); }}
            style={{
              width: '24px', height: '24px', padding: 0, display: 'grid', placeItems: 'center', boxSizing: 'border-box', pointerEvents: 'auto', cursor: 'pointer',
              border: '2px solid var(--danger)', color: 'var(--danger)', background: 'var(--black)', fontFamily: 'monospace', fontSize: '16px', fontWeight: 900, lineHeight: 1,
            }}>!</button>
        )}
        {icons.map((c) => (
          <span key={c.id} title={c.value === undefined ? c.name : `${c.name} ${c.value}`} style={{
            // Half again the first size (the user, 2026-11-30: twice, then 25% less), so they read on the map.
            position: 'relative', width: '24px', height: '24px', display: 'grid', placeItems: 'center', boxSizing: 'border-box',
            border: '1px solid var(--warning)', color: 'var(--warning)', background: 'var(--black)',
          }}>
            <ConditionIcon icon={c.icon} drawn={c.drawn} size={16} title={c.name} />
            {/* Its number (8d3a), in the corner, filled so it reads over the icon. */}
            {c.value !== undefined && (
              <span data-testid="map-condition-number" style={{
                position: 'absolute', right: '-5px', bottom: '-5px', minWidth: '13px', height: '13px', padding: '0 2px', boxSizing: 'border-box',
                display: 'grid', placeItems: 'center', background: 'var(--warning)', color: 'var(--black)', fontFamily: 'monospace',
                fontSize: '10px', fontWeight: 'bold', lineHeight: 1, letterSpacing: 0, textIndent: 0,
              }}>{c.value}</span>
            )}
          </span>
        ))}
        {more > 0 && (
          <span title={moreNames.join(', ')} style={{
            // The same square as an icon, its words centered whatever the theme's spacing (the user: not centered, not readable).
            minWidth: '24px', height: '24px', padding: '0 3px', display: 'grid', placeItems: 'center', boxSizing: 'border-box',
            border: '1px solid var(--warning)', color: 'var(--warning)', background: 'var(--black)', fontFamily: 'monospace',
            fontSize: '12px', fontWeight: 'bold', lineHeight: 1, letterSpacing: 0, textIndent: 0,
          }} data-testid="map-conditions-more">+{more}</span>
        )}
      </div>
    </Html>
  );
}

// Streamer name tags follow the admin's hover: the admin broadcasts hover
// state per rhombus; the spectator shows the tag only for that rhombus.
const useStreamerHover = (socket: any, locationId: number, isAdmin: boolean, isHovered: boolean) => {
  const [streamerHovered, setStreamerHovered] = useState(false);

  useEffect(() => {
    if (IS_SPECTATOR || !isAdmin || !socket) return;
    socket.emit('streamerHover', { id: locationId, hovered: isHovered });
  }, [isHovered, isAdmin, socket, locationId]);

  useEffect(() => {
    if (!IS_SPECTATOR || !socket) return;
    const handle = (d: any) => { if (d.id === locationId) setStreamerHovered(!!d.hovered); };
    socket.on('streamerHover', handle);
    return () => { socket.off('streamerHover', handle); };
  }, [socket, locationId]);

  return streamerHovered;
};

export const EnemyRhombus = React.memo(({ gameSystem, location, onClick, isSelected, setTargetObject, token, refreshLocations, setIsDragging, socket, roads, isBattleMap, measureMode, waitingHit, onWaitingHit }: any) => {
  // No health bar where the game has token health off (3b6d).
  const healthOn = useParts(gameSystem)('token_health');
  const meshRef = useRef<THREE.Mesh>(null);
  const coreRef = useRef<THREE.Mesh>(null);
  const lightRef = useRef<THREE.PointLight>(null);
  const groupRef = useRef<THREE.Group>(null);
  const { controls, raycaster } = useThree();
  const plane = useMemo(() => new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), []);
  const intersection = useMemo(() => new THREE.Vector3(), []);
  
  const isAdmin = token !== '';
  const streamerVis = useStreamerVisibility();
  const [isHovered, setIsHovered] = useState(false);
  const streamerHovered = useStreamerHover(socket, location.id, isAdmin, isHovered);
  const [isLocalDragging, setIsLocalDragging] = useState(false);
    useEffect(() => {
        const handleGlobalUp = () => {
            setIsLocalDragging((prev) => {
                if (prev) {
                    if (controls) (controls as any).enabled = true;
                    setIsDragging(false);
                }
                return false;
            });
        };
        window.addEventListener('pointerup', handleGlobalUp);
        return () => window.removeEventListener('pointerup', handleGlobalUp);
    }, [controls, setIsDragging]);
  const localPos = useRef({ x: location.x, z: location.z });
  const pathPoints = useRef<{ x: number; z: number }[]>([]);
  const [dragOffset, setDragOffset] = useState(new THREE.Vector3());

  // Smooth movement interpolation
  const visualPos = useRef(new THREE.Vector3(location.x, location.y + (location.height / 4), location.z));

  const [animState, setAnimState] = useState<'none' | 'appearing' | 'fading'>('none');
  const animStartTime = useRef<number | null>(null);
  const hasAppeared = useRef(false);
  const waypointTimers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const isAnimatingPath = useRef(false);

  const isOnline = true; // Enemies are system-owned and always 'online'

  // Trigger appearing animation on first session mount
  useEffect(() => {
    if (!hasAppeared.current) {
        setAnimState('appearing');
        animStartTime.current = Date.now();
        hasAppeared.current = true;
    }
  }, []);

  useEffect(() => {
    if (!socket) return;
    const handleFade = (data: any) => { if (data.id === location.id) { setAnimState('fading'); animStartTime.current = Date.now(); } };
    const handleAppear = (data: any) => { if (data.id === location.id) { setAnimState('appearing'); animStartTime.current = Date.now(); } };
    const handlePath = (data: any) => {
      if (data.id !== location.id || !Array.isArray(data.waypoints)) return;
      waypointTimers.current.forEach(clearTimeout);
      waypointTimers.current = [];
      isAnimatingPath.current = true;
      const interval = 80; // ms between waypoints
      data.waypoints.forEach((wp: { x: number; z: number }, i: number) => {
        const t = setTimeout(() => {
          localPos.current = { x: wp.x, z: wp.z };
          if (i === data.waypoints.length - 1) isAnimatingPath.current = false;
        }, i * interval);
        waypointTimers.current.push(t);
      });
    };
    socket.on('rhombusFading', handleFade);
    socket.on('rhombusAppearing', handleAppear);
    socket.on('rhombusPath', handlePath);
    return () => {
      socket.off('rhombusFading', handleFade);
      socket.off('rhombusAppearing', handleAppear);
      socket.off('rhombusPath', handlePath);
      waypointTimers.current.forEach(clearTimeout);
      isAnimatingPath.current = false;
    };
  }, [location.id, socket]);

  useEffect(() => {
    if (isAnimatingPath.current) return;
    localPos.current = { x: location.x, z: location.z };
  }, [location.x, location.z]);

  useFrame((state, delta) => {
    if (!meshRef.current) return;

    // Interpolate towards localPos (35% slower + frame-rate independent)
    const targetY = location.y + (location.height / 4);
    visualPos.current.x = THREE.MathUtils.lerp(visualPos.current.x, localPos.current.x, 2.6 * delta);
    visualPos.current.z = THREE.MathUtils.lerp(visualPos.current.z, localPos.current.z, 2.6 * delta);
    visualPos.current.y = THREE.MathUtils.lerp(visualPos.current.y, targetY, 2.6 * delta);

    if (groupRef.current) {
        groupRef.current.position.copy(visualPos.current);
        // Attack hit wiggle: decaying positional shake triggered via window.rhombusWiggles
        const wigStart = (window as any).rhombusWiggles?.[location.id];
        if (wigStart) {
            const wt = (Date.now() - wigStart) / 600;
            if (wt < 1) {
                const amp = (1 - wt) * 0.8;
                groupRef.current.position.x += Math.sin(wt * Math.PI * 8) * amp;
                groupRef.current.position.z += Math.cos(wt * Math.PI * 6) * amp * 0.5;
            } else {
                delete (window as any).rhombusWiggles[location.id];
            }
        }
    }

    const d = state.camera.position.distanceTo(visualPos.current);
    const zoomComp = Math.max(1, d / 120);
    
    let baseOpacity = 0.9;
    let scaleMult = 1.0;
    let rotationSpeed = 1.0;
    let flicker = 1.0;

    if (animState !== 'none' && animStartTime.current) {
        const elapsed = (Date.now() - animStartTime.current) / 1000;
        const progress = Math.min(1, elapsed / 3); 
        if (animState === 'fading') {
          baseOpacity = Math.max(0, 0.9 * (1 - Math.pow(progress, 2)));
          if (progress > 0.5) flicker = Math.random() > 0.5 ? 1.2 : 0.2;
          rotationSpeed = 1.0 + progress * 20;
          scaleMult = (progress < 0.2 ? 1.0 + progress * 2 : (1.4 * (1 - (progress - 0.2) / 0.8)));
          if (progress >= 1) { setAnimState('none'); baseOpacity = 0; scaleMult = 0.001; }
        } else if (animState === 'appearing') {
          baseOpacity = 0.9 * Math.pow(progress, 2);
          if (progress < 0.5) flicker = Math.random() > 0.5 ? 1.2 : 0.2;
          rotationSpeed = 20 * (1 - progress) + 1.0;
          scaleMult = (progress > 0.8 ? 1.0 + (1 - progress) * 2 : (1.4 * progress / 0.8));
          if (progress >= 1) { setAnimState('none'); baseOpacity = 0.9; scaleMult = 1.0; }
        }
    } else {
        baseOpacity = 0.9;
        scaleMult = 1.0;
    }

    const finalScaleMult = scaleMult * zoomComp;
      const battleMapScale = isBattleMap ? 4 : 1;
      const scale = 1.875 * finalScaleMult * battleMapScale;
      
      meshRef.current.scale.set(scale, scale, scale);
    meshRef.current.rotation.y += 0.04 * rotationSpeed;
    meshRef.current.rotation.z += 0.02 * rotationSpeed;

    // Red Pulsing Effect (Dramatic Red to Dark Red)
    const pulse = (0.5 + Math.sin(state.clock.elapsedTime * 6) * 0.5) * flicker;
    if (meshRef.current.material) {
        (meshRef.current.material as THREE.MeshBasicMaterial).color.setRGB(0.2 + pulse * 0.8, 0, 0);
        (meshRef.current.material as any).opacity = baseOpacity;
    }
    if (lightRef.current) lightRef.current.intensity = (1.0 + pulse * 4.0) * (baseOpacity / 0.9);
    
    if (coreRef.current) {
        coreRef.current.rotation.y -= 0.06 * rotationSpeed;
        coreRef.current.scale.set((0.4 + pulse * 0.1) * scaleMult * battleMapScale, (0.4 + pulse * 0.1) * scaleMult * battleMapScale, (0.4 + pulse * 0.1) * scaleMult * battleMapScale);
    }

    if (!(window as any).activeRhombuses) (window as any).activeRhombuses = {};
    (window as any).activeRhombuses[location.id] = visualPos.current;
  });

  useEffect(() => {
    return () => {
      if ((window as any).activeRhombuses) {
        delete (window as any).activeRhombuses[location.id];
      }
    };
  }, [location.id]);

  const dragDist = useRef(0);

  const handlePointerDown = (e: any) => {
      if (measureMode) return;
      e.stopPropagation();
    dragDist.current = 0;

    // Only allow dragging if the user is an Admin
    if (!isAdmin) return;

    pathPoints.current = [{ x: localPos.current.x, z: localPos.current.z }];
    try { e.target.setPointerCapture(e.pointerId); } catch (err) {}
    const currentRaycaster = e.raycaster || raycaster;
    if (currentRaycaster && currentRaycaster.ray) {
        currentRaycaster.ray.intersectPlane(plane, intersection);
        setDragOffset(new THREE.Vector3(localPos.current.x - intersection.x, 0, localPos.current.z - intersection.z));
    }
    if (controls) (controls as any).enabled = false;
    setIsLocalDragging(true);
    setIsDragging(true);
  };

  const handlePointerMove = (e: any) => {
    if (measureMode) return;
    if (!isAdmin || e.buttons !== 1) return;
    dragDist.current += Math.abs(e.movementX) + Math.abs(e.movementY);
    const currentRaycaster = e.raycaster || raycaster;
    if (currentRaycaster && currentRaycaster.ray) {
        currentRaycaster.ray.intersectPlane(plane, intersection);
        const targetX = intersection.x + dragOffset.x;
        const targetZ = intersection.z + dragOffset.z;
        localPos.current = { x: targetX, z: targetZ };
        pathPoints.current.push({ x: targetX, z: targetZ });
    }
  };

  const handlePointerUp = async (e: any) => {
      if (measureMode) return;
      try { e.target.releasePointerCapture(e.pointerId); } catch (err) {}
    if (controls) (controls as any).enabled = true;
    setIsLocalDragging(false);
    setIsDragging(false);

    // EVERYONE can open the info window with a click
    if (dragDist.current < 15) {
        e.stopPropagation();
        onClick(); // Stationary click -> open info window
    } else if (isAdmin) {
        const pts = pathPoints.current;
        const waypoints = Array.from({ length: 30 }, (_, i) => {
          const idx = Math.round(i * (pts.length - 1) / 29);
          return pts[idx];
        });
        socket.emit('moveRhombusPath', { id: location.id, waypoints });
    }
  };

  return (
    <group
        ref={(group) => {
            groupRef.current = group as any;
            if (group) {
                if (group.position) group.position.copy(visualPos.current);
            }
            if (isSelected && group) { setTargetObject(group); }
        }}
    >
      <mesh 
          ref={meshRef as any}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerOver={(e) => { e.stopPropagation(); setIsHovered(true); }}
          onPointerOut={(e) => { e.stopPropagation(); setIsHovered(false); }}
      >
        <octahedronGeometry args={[0.5]} />
        <meshBasicMaterial color="var(--danger)" transparent opacity={0.9} />
      </mesh>
      
      

      {/* Enemy Core - Pulsing Void */}
      <mesh ref={coreRef as any} scale={[0.5, 0.5, 0.5]}>
        <octahedronGeometry args={[0.5]} />
        <meshBasicMaterial color="#220000" />
      </mesh>
      
      {isAdmin && healthOn && (
          <HealthBar hpCurrent={location.hp_current} hpMax={location.hp_max} hpTemp={location.hp_temp} position={[0, 0, 0]} isBattleMap={isBattleMap} />
      )}

      <VehicleTag raw={location.vehicle_state} height={location.height} isBattleMap={isBattleMap} />
      <ConditionIcons raw={location.conditions} gameSystem={gameSystem} height={location.height} isBattleMap={isBattleMap} waiting={!!waitingHit} onWaiting={onWaitingHit} />

      {location.name && (isHovered || isSelected || (IS_SPECTATOR && streamerVis.showPlayerNames && streamerHovered)) && (
          <Html position={[0, isBattleMap ? 0.1 : ((location.height * 0.8) + 3), 0]} center zIndexRange={[100, 0]} occlude={!isBattleMap} style={{ pointerEvents: 'none', userSelect: 'none' }}>
            <div style={{ background: 'rgba(0,0,0,0.7)', border: `1px solid var(--danger)`, padding: '2px 6px', fontSize: '10px', color: '#fff', whiteSpace: 'nowrap', textTransform: 'uppercase', fontFamily: 'monospace', letterSpacing: '1px', transform: isBattleMap ? 'translateY(-40px)' : undefined }}>
                {location.name}
            </div>
          </Html>
      )}

      {/* Red Alert Light */}
      <pointLight ref={lightRef as any} color="var(--danger)" intensity={3} distance={15} decay={2} />
    </group>
  );
});

export const FriendlyRhombus = React.memo(({ gameSystem, location, onClick, isSelected, setTargetObject, token, userName, refreshLocations, setIsDragging, socket, roads, isBattleMap, measureMode, waitingHit, onWaitingHit }: any) => {
  // No health bar where the game has token health off (3b6d).
  const healthOn = useParts(gameSystem)('token_health');
  const groupRef = useRef<THREE.Group>(null);
  const meshGroupRef = useRef<THREE.Group>(null);
  const lightRef = useRef<THREE.PointLight>(null);
  const { controls, raycaster } = useThree();
  const plane = useMemo(() => new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), []);
  const intersection = useMemo(() => new THREE.Vector3(), []);
  
  const isAdmin = token !== '';
  // A friendly NPC can be handed to specific players, or to everyone. The server decides
  // for real on every move; this is so the map does not offer a drag it would refuse.
  const canMove = canMoveToken(location, { isAdmin, userName });
  const streamerVis = useStreamerVisibility();
  const [isHovered, setIsHovered] = useState(false);
  const streamerHovered = useStreamerHover(socket, location.id, isAdmin, isHovered);
  const [isLocalDragging, setIsLocalDragging] = useState(false);
  useEffect(() => {
      const handleGlobalUp = () => {
          setIsLocalDragging((prev) => {
              if (prev) {
                  if (controls) (controls as any).enabled = true;
                  setIsDragging(false);
              }
              return false;
          });
      };
      window.addEventListener('pointerup', handleGlobalUp);
      return () => window.removeEventListener('pointerup', handleGlobalUp);
  }, [controls, setIsDragging]);
  const localPos = useRef({ x: location.x, z: location.z });
  const pathPoints = useRef<{ x: number; z: number }[]>([]);
  const [dragOffset, setDragOffset] = useState(new THREE.Vector3());
  const waypointTimers = useRef<ReturnType<typeof setTimeout>[]>([]);

  const visualPos = useRef(new THREE.Vector3(location.x, location.y + (location.height / 4), location.z));

  const [animState, setAnimState] = useState<'none' | 'appearing' | 'fading'>('none');
  const animStartTime = useRef<number | null>(null);
  const hasAppeared = useRef(false);
  const isAnimatingPath = useRef(false);

  useEffect(() => {
    if (!hasAppeared.current) {
        setAnimState('appearing');
        animStartTime.current = Date.now();
        hasAppeared.current = true;
    }
  }, []);

  useEffect(() => {
    if (!socket) return;
    const handleFade = (data: any) => { if (data.id === location.id) { setAnimState('fading'); animStartTime.current = Date.now(); } };
    const handleAppear = (data: any) => { if (data.id === location.id) { setAnimState('appearing'); animStartTime.current = Date.now(); } };
    const handlePath = (data: any) => {
      if (data.id !== location.id || !Array.isArray(data.waypoints)) return;
      waypointTimers.current.forEach(clearTimeout);
      waypointTimers.current = [];
      isAnimatingPath.current = true;
      const interval = 80;
      data.waypoints.forEach((wp: { x: number; z: number }, i: number) => {
        const t = setTimeout(() => {
          localPos.current = { x: wp.x, z: wp.z };
          if (i === data.waypoints.length - 1) isAnimatingPath.current = false;
        }, i * interval);
        waypointTimers.current.push(t);
      });
    };
    socket.on('rhombusFading', handleFade);
    socket.on('rhombusAppearing', handleAppear);
    socket.on('rhombusPath', handlePath);
    return () => {
      socket.off('rhombusFading', handleFade);
      socket.off('rhombusAppearing', handleAppear);
      socket.off('rhombusPath', handlePath);
      waypointTimers.current.forEach(clearTimeout);
      isAnimatingPath.current = false;
    };
  }, [location.id, socket]);

  useEffect(() => {
    if (isAnimatingPath.current) return;
    localPos.current = { x: location.x, z: location.z };
  }, [location.x, location.z]);

  useFrame((state, delta) => {
    if (!meshGroupRef.current) return;
    
    const targetY = location.y + (location.height / 4);
    visualPos.current.x = THREE.MathUtils.lerp(visualPos.current.x, localPos.current.x, 2.6 * delta);
    visualPos.current.z = THREE.MathUtils.lerp(visualPos.current.z, localPos.current.z, 2.6 * delta);
    visualPos.current.y = THREE.MathUtils.lerp(visualPos.current.y, targetY, 2.6 * delta);

    if (groupRef.current) {
        groupRef.current.position.copy(visualPos.current);
        // Attack hit wiggle: decaying positional shake triggered via window.rhombusWiggles
        const wigStart = (window as any).rhombusWiggles?.[location.id];
        if (wigStart) {
            const wt = (Date.now() - wigStart) / 600;
            if (wt < 1) {
                const amp = (1 - wt) * 0.8;
                groupRef.current.position.x += Math.sin(wt * Math.PI * 8) * amp;
                groupRef.current.position.z += Math.cos(wt * Math.PI * 6) * amp * 0.5;
            } else {
                delete (window as any).rhombusWiggles[location.id];
            }
        }
    }

    const d = state.camera.position.distanceTo(visualPos.current);
    const zoomComp = Math.max(1, d / 120);
    
    let baseOpacity = 0.9;
    let scaleMult = 1.0;
    let rotationSpeed = 1.0;
    let flicker = 1.0;

    if (animState !== 'none' && animStartTime.current) {
        const elapsed = (Date.now() - animStartTime.current) / 1000;
        const progress = Math.min(1, elapsed / 3); 
        if (animState === 'fading') {
          baseOpacity = Math.max(0, 0.9 * (1 - Math.pow(progress, 2)));
          if (progress > 0.5) flicker = Math.random() > 0.5 ? 1.2 : 0.2;
          rotationSpeed = 1.0 + progress * 20;
          scaleMult = (progress < 0.2 ? 1.0 + progress * 2 : (1.4 * (1 - (progress - 0.2) / 0.8)));
          if (progress >= 1) { setAnimState('none'); baseOpacity = 0; scaleMult = 0.001; }
        } else if (animState === 'appearing') {
          baseOpacity = 0.9 * Math.pow(progress, 2);
          if (progress < 0.5) flicker = Math.random() > 0.5 ? 1.2 : 0.2;
          rotationSpeed = 20 * (1 - progress) + 1.0;
          scaleMult = (progress > 0.8 ? 1.0 + (1 - progress) * 2 : (1.4 * progress / 0.8));
          if (progress >= 1) { setAnimState('none'); baseOpacity = 0.9; scaleMult = 1.0; }
        }
    } else {
        baseOpacity = 0.9;
        scaleMult = 1.0;
    }

    const finalScaleMult = scaleMult * zoomComp;
    const battleMapScale = isBattleMap ? 4 : 1;
    const scale = 1.875 * finalScaleMult * battleMapScale;
      
    meshGroupRef.current.scale.set(scale, scale, scale);
    const time = state.clock.elapsedTime;
    meshGroupRef.current.rotation.y += 0.05 * rotationSpeed;
    meshGroupRef.current.rotation.x = Math.sin(time * 1.5) * Math.PI * 0.2; 
    meshGroupRef.current.rotation.z += 0.02 * rotationSpeed;
    meshGroupRef.current.position.y = Math.sin(time * 3) * 0.2;

    const pulse = (0.5 + Math.sin(state.clock.elapsedTime * 6) * 0.5) * flicker;
    
    meshGroupRef.current.children.forEach(child => {
        if ((child as any).isMesh && (child as any).material) {
            ((child as any).material as THREE.MeshBasicMaterial).color.setRGB(0, 0.2 + pulse * 0.8, 0.2 + pulse * 0.8);
            ((child as any).material as any).opacity = baseOpacity;
        }
    });

    if (lightRef.current) lightRef.current.intensity = (1.0 + pulse * 4.0) * (baseOpacity / 0.9);

    if (!(window as any).activeRhombuses) (window as any).activeRhombuses = {};
    (window as any).activeRhombuses[location.id] = visualPos.current;
  });

  useEffect(() => {
    return () => {
      if ((window as any).activeRhombuses) {
        delete (window as any).activeRhombuses[location.id];
      }
    };
  }, [location.id]);

  const dragDist = useRef(0);

  const handlePointerDown = (e: any) => {
      if (measureMode) return;
      e.stopPropagation();
    dragDist.current = 0;
    if (!canMove) return;
    pathPoints.current = [{ x: localPos.current.x, z: localPos.current.z }];
    try { e.target.setPointerCapture(e.pointerId); } catch (err) {}
    const currentRaycaster = e.raycaster || raycaster;
    if (currentRaycaster && currentRaycaster.ray) {
        currentRaycaster.ray.intersectPlane(plane, intersection);
        setDragOffset(new THREE.Vector3(localPos.current.x - intersection.x, 0, localPos.current.z - intersection.z));
    }
    if (controls) (controls as any).enabled = false;
    setIsLocalDragging(true);
    setIsDragging(true);
  };

  const handlePointerMove = (e: any) => {
    if (measureMode) return;
    if (!canMove || e.buttons !== 1) return;
    dragDist.current += Math.abs(e.movementX) + Math.abs(e.movementY);
    const currentRaycaster = e.raycaster || raycaster;
    if (currentRaycaster && currentRaycaster.ray) {
        currentRaycaster.ray.intersectPlane(plane, intersection);
        const targetX = intersection.x + dragOffset.x;
        const targetZ = intersection.z + dragOffset.z;
        localPos.current = { x: targetX, z: targetZ };
        pathPoints.current.push({ x: targetX, z: targetZ });
    }
  };

  const handlePointerUp = async (e: any) => {
      if (measureMode) return;
      try { e.target.releasePointerCapture(e.pointerId); } catch (err) {}
    if (controls) (controls as any).enabled = true;
    setIsLocalDragging(false);
    setIsDragging(false);

    if (dragDist.current < 15) {
        e.stopPropagation();
        onClick();
    } else if (canMove) {
        const pts = pathPoints.current;
        const waypoints = Array.from({ length: 30 }, (_, i) => {
          const idx = Math.round(i * (pts.length - 1) / 29);
          return pts[idx];
        });
        socket.emit('moveRhombusPath', { id: location.id, waypoints });
    }
  };

  return (
    <group 
        ref={(group) => { 
            groupRef.current = group as any;
            if (group) if (group.position) group.position.copy(visualPos.current);
            if (isSelected && group) setTargetObject(group);
        }}
    >
      <group
        ref={meshGroupRef as any}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerOver={(e) => { e.stopPropagation(); setIsHovered(true); }}
        onPointerOut={(e) => { e.stopPropagation(); setIsHovered(false); }}
      >
        <mesh>
          <coneGeometry args={[0.5, 0.8, 4]} />
          <meshBasicMaterial color="#00ccff" transparent opacity={0.9} />
        </mesh>
      </group>
      
      {isAdmin && healthOn && (
          <HealthBar hpCurrent={location.hp_current} hpMax={location.hp_max} hpTemp={location.hp_temp} position={[0, 0, 0]} isBattleMap={isBattleMap} />
      )}

      <VehicleTag raw={location.vehicle_state} height={location.height} isBattleMap={isBattleMap} />
      <ConditionIcons raw={location.conditions} gameSystem={gameSystem} height={location.height} isBattleMap={isBattleMap} waiting={!!waitingHit} onWaiting={onWaitingHit} />

      {location.name && (isHovered || isSelected || (IS_SPECTATOR && streamerVis.showPlayerNames && streamerHovered)) && (
          <Html position={[0, isBattleMap ? 0.1 : ((location.height * 0.8) + 3), 0]} center zIndexRange={[100, 0]} occlude={!isBattleMap} style={{ pointerEvents: 'none', userSelect: 'none' }}>
            <div style={{ background: 'rgba(0,0,0,0.7)', border: `1px solid #00ccff`, padding: '2px 6px', fontSize: '10px', color: '#fff', whiteSpace: 'nowrap', textTransform: 'uppercase', fontFamily: 'monospace', letterSpacing: '1px', transform: isBattleMap ? 'translateY(-40px)' : undefined }}>
                {location.name}
            </div>
          </Html>
      )}
      
      <pointLight ref={lightRef as any} color="#00ccff" intensity={3} distance={15} decay={2} />
    </group>
  );
});

export const PlayerRhombus = React.memo(({ gameSystem, location, onClick, isSelected, setTargetObject, token, userName, refreshLocations, setIsDragging, socket, activeUsers, roads, isBattleMap, battleMapPos, measureMode, waitingHit, onWaitingHit }: any) => {
  // No health bar where the game has token health off (3b6d).
  const healthOn = useParts(gameSystem)('token_health');
  const meshRef = useRef<THREE.Mesh>(null);
  const glowRef = useRef<THREE.Mesh>(null);
  const haloRef = useRef<THREE.Mesh>(null);
  const lightRef = useRef<THREE.PointLight>(null);
  const groupRef = useRef<THREE.Group>(null);
  const { controls, raycaster } = useThree();
  const plane = useMemo(() => new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), []);
  const intersection = useMemo(() => new THREE.Vector3(), []);
  
  const isAdmin = token !== '';
  const isOwner = location.owner === userName;
  const canManage = isAdmin || isOwner;
  const streamerVis = useStreamerVisibility();

  const isOnline = activeUsers.some((u: any) => u.userName === location.owner);
  const [isHovered, setIsHovered] = useState(false);
  const streamerHovered = useStreamerHover(socket, location.id, isAdmin, isHovered);

  const [isLocalDragging, setIsLocalDragging] = useState(false);
    useEffect(() => {
        const handleGlobalUp = () => {
            setIsLocalDragging((prev) => {
                if (prev) {
                    if (controls) (controls as any).enabled = true;
                    setIsDragging(false);
                }
                return false;
            });
        };
        window.addEventListener('pointerup', handleGlobalUp);
        return () => window.removeEventListener('pointerup', handleGlobalUp);
    }, [controls, setIsDragging]);
  const localPos = useRef({ x: location.x, z: location.z });
  const pathPoints = useRef<{ x: number; z: number }[]>([]);
  const [dragOffset, setDragOffset] = useState(new THREE.Vector3());
  const waypointTimers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const isAnimatingPath = useRef(false);

  // Smooth movement interpolation
  const visualPos = useRef(new THREE.Vector3(
    isBattleMap && battleMapPos ? battleMapPos.x : location.x, 
    isBattleMap ? 0.1 : location.y + (location.height / 2), 
    isBattleMap && battleMapPos ? battleMapPos.z : location.z
  ));

  useEffect(() => {
    if (isAnimatingPath.current) return;
    localPos.current = { x: location.x, z: location.z };
  }, [location.x, location.z]);

  const animStateRef = useRef<'none' | 'appearing' | 'fading'>('none');
  const animStartTime = useRef<number | null>(null);
  const hasAppeared = useRef(false);
  const isOnlineRef = useRef(false);

  // Trigger appearing animation on first session mount ONLY if online
  useEffect(() => {
    if (!hasAppeared.current && isOnline) {
        animStateRef.current = 'appearing';
        animStartTime.current = Date.now();
        hasAppeared.current = true;
    }
  }, [isOnline]);

  useEffect(() => {
    if (!socket) return;
    const handleFade = (data: any) => {
      if (data.id === location.id && animStateRef.current !== 'fading') {
        // Only animate if rhombus is currently visible (online or mid-appear)
        if (!isOnlineRef.current && animStateRef.current !== 'appearing') return;
        animStateRef.current = 'fading';
        animStartTime.current = Date.now();
      }
    };
    const handleAppear = (data: any) => { if (data.id === location.id) { animStateRef.current = 'appearing'; animStartTime.current = Date.now(); } };
    const handlePath = (data: any) => {
      if (data.id !== location.id || !Array.isArray(data.waypoints)) return;
      waypointTimers.current.forEach(clearTimeout);
      waypointTimers.current = [];
      isAnimatingPath.current = true;
      const interval = 80;
      data.waypoints.forEach((wp: { x: number; z: number }, i: number) => {
        const t = setTimeout(() => {
          localPos.current = { x: wp.x, z: wp.z };
          if (i === data.waypoints.length - 1) isAnimatingPath.current = false;
        }, i * interval);
        waypointTimers.current.push(t);
      });
    };
    socket.on('rhombusFading', handleFade);
    socket.on('rhombusAppearing', handleAppear);
    socket.on('rhombusPath', handlePath);
    return () => {
      socket.off('rhombusFading', handleFade);
      socket.off('rhombusAppearing', handleAppear);
      socket.off('rhombusPath', handlePath);
      waypointTimers.current.forEach(clearTimeout);
      isAnimatingPath.current = false;
    };
  }, [location.id, socket]);

  useFrame((state, delta) => {
    const camPos = state.camera.position;
    
    // Interpolate towards localPos (35% slower + frame-rate independent)
    const targetY = location.y + (location.height / 2);
    visualPos.current.x = THREE.MathUtils.lerp(visualPos.current.x, localPos.current.x, 2.6 * delta);
    visualPos.current.z = THREE.MathUtils.lerp(visualPos.current.z, localPos.current.z, 2.6 * delta);
    visualPos.current.y = THREE.MathUtils.lerp(visualPos.current.y, targetY, 2.6 * delta);

    if (groupRef.current) {
        groupRef.current.position.copy(visualPos.current);
        // Attack hit wiggle: decaying positional shake triggered via window.rhombusWiggles
        const wigStart = (window as any).rhombusWiggles?.[location.id];
        if (wigStart) {
            const wt = (Date.now() - wigStart) / 600;
            if (wt < 1) {
                const amp = (1 - wt) * 0.8;
                groupRef.current.position.x += Math.sin(wt * Math.PI * 8) * amp;
                groupRef.current.position.z += Math.cos(wt * Math.PI * 6) * amp * 0.5;
            } else {
                delete (window as any).rhombusWiggles[location.id];
            }
        }
    }

    const d = Math.sqrt((camPos.x - visualPos.current.x) ** 2 + (camPos.y - visualPos.current.y) ** 2 + (camPos.z - visualPos.current.z) ** 2);

    if (!meshRef.current) return;
    
    const isClose = d < 150;
    if (glowRef.current) glowRef.current.visible = isClose;
    if (haloRef.current) haloRef.current.visible = isClose;
    if (lightRef.current) lightRef.current.visible = isClose;
    
    const isOnline = activeUsers.some((u: any) => u.userName === location.owner);
    isOnlineRef.current = isOnline;
    const animState = animStateRef.current;
    let baseOpacity = isOnline ? 0.8 : 0;
    let scaleMult = 1.0;
    let rotationSpeed = 1.0;
    let flicker = 1.0;

    if (animState !== 'none' && animStartTime.current) {
        const elapsed = (Date.now() - animStartTime.current) / 1000;
        const progress = Math.min(1, elapsed / 3);
        if (animState === 'fading') {
          baseOpacity = Math.max(0, 0.8 * (1 - Math.pow(progress, 2)));
          if (progress > 0.5) flicker = Math.random() > 0.5 ? 1.2 : 0.2;
          rotationSpeed = 1.0 + progress * 20;
          scaleMult = (progress < 0.2 ? 1.0 + progress * 2 : (1.4 * (1 - (progress - 0.2) / 0.8)));
          if (progress >= 1) { animStateRef.current = 'none'; baseOpacity = 0; scaleMult = 0.001; }
        } else if (animState === 'appearing') {
          baseOpacity = 0.8 * Math.pow(progress, 2);
          if (progress < 0.5) flicker = Math.random() > 0.5 ? 1.2 : 0.2;
          rotationSpeed = 20 * (1 - progress) + 1.0;
          scaleMult = (progress > 0.8 ? 1.0 + (1 - progress) * 2 : (1.4 * progress / 0.8));
          if (progress >= 1) { animStateRef.current = 'none'; baseOpacity = 0.8; scaleMult = 1.0; }
        }
    } else {
        // Standard online state (if not animating)
        baseOpacity = isOnline ? 0.8 : 0;
        scaleMult = isOnline ? 1.0 : 0.001;
    }

    const zoomComp = Math.max(1, d / 100); 
    const battleMapScale = isBattleMap ? 2.8 : 1;
    const finalScaleMult = scaleMult * zoomComp * battleMapScale;

    // Player Pulse Effect (Sync with their own color)
    const pulse = (0.7 + Math.sin(state.clock.elapsedTime * 4) * 0.3) * flicker;
    const rotStepY = 0.02 * rotationSpeed;
    const rotStepZ = 0.01 * rotationSpeed;
    
    meshRef.current.rotation.y += rotStepY;
    meshRef.current.rotation.z += rotStepZ;
    if (glowRef.current) {
      glowRef.current.rotation.copy(meshRef.current.rotation);
      glowRef.current.scale.set(location.width * 1.2 * finalScaleMult, location.height * 1.2 * finalScaleMult, location.depth * 1.2 * finalScaleMult);
      if (glowRef.current.material) (glowRef.current.material as any).opacity = (baseOpacity * 0.4) * pulse;
      if (!(window as any).activeRhombuses) (window as any).activeRhombuses = {};
      (window as any).activeRhombuses[location.id] = visualPos.current;
    }

    if (haloRef.current) {
      haloRef.current.scale.set(location.width * 1.6 * finalScaleMult, location.height * 1.6 * finalScaleMult, location.depth * 1.6 * finalScaleMult);
      if (haloRef.current.material) (haloRef.current.material as any).opacity = (baseOpacity * 0.15) * pulse;
    }

    if (lightRef.current) {
      lightRef.current.intensity = 2.5 * baseOpacity * pulse;
    }

    meshRef.current.scale.set(location.width * finalScaleMult, location.height * finalScaleMult, location.depth * finalScaleMult);
    if (meshRef.current.material) (meshRef.current.material as any).opacity = baseOpacity * pulse;
  });

  useEffect(() => {
    return () => {
      if ((window as any).activeRhombuses) {
        delete (window as any).activeRhombuses[location.id];
      }
    };
  }, [location.id]);

  const dragDist = useRef(0);

  const handlePointerDown = (e: any) => {
      if (measureMode) return;
      e.stopPropagation();
    dragDist.current = 0;

    // Only allow dragging if the user has management rights (Owner or Admin)
    if (!canManage) return;

    pathPoints.current = [{ x: localPos.current.x, z: localPos.current.z }];
    try { e.target.setPointerCapture(e.pointerId); } catch (err) {}
    const currentRaycaster = e.raycaster || raycaster;
    if (currentRaycaster && currentRaycaster.ray) {
        currentRaycaster.ray.intersectPlane(plane, intersection);
        setDragOffset(new THREE.Vector3(localPos.current.x - intersection.x, 0, localPos.current.z - intersection.z));
    }
    if (controls) (controls as any).enabled = false;
    setIsLocalDragging(true);
    setIsDragging(true);
  };

  const handlePointerMove = (e: any) => {
    if (measureMode) return;
    if (!canManage || e.buttons !== 1) return;
    dragDist.current += Math.abs(e.movementX) + Math.abs(e.movementY);
    const currentRaycaster = e.raycaster || raycaster;
    if (currentRaycaster && currentRaycaster.ray) {
        currentRaycaster.ray.intersectPlane(plane, intersection);
        const targetX = intersection.x + dragOffset.x;
        const targetZ = intersection.z + dragOffset.z;
        localPos.current = { x: targetX, z: targetZ };
        pathPoints.current.push({ x: targetX, z: targetZ });
    }
  };

  const handlePointerUp = async (e: any) => {
      if (measureMode) return;
      try { e.target.releasePointerCapture(e.pointerId); } catch (err) {}
    if (controls) (controls as any).enabled = true;
    setIsLocalDragging(false);
    setIsDragging(false);

    // EVERYONE can open the info window with a click
    if (dragDist.current < 15) {
        e.stopPropagation();
        onClick(); // Stationary click -> open info window
    } else if (canManage) {
        const pts = pathPoints.current;
        const waypoints = Array.from({ length: 30 }, (_, i) => {
          const idx = Math.round(i * (pts.length - 1) / 29);
          return pts[idx];
        });
        socket.emit('moveRhombusPath', { id: location.id, waypoints });
    }
  };

  let baseColor = location.color || "#0c2b0c";
  if (location.district_color) baseColor = location.district_color;

  return (
    <group 
        ref={(group) => { 
            groupRef.current = group as any;
            if (group) {
                if (group.position) group.position.copy(visualPos.current);
            }
            if (isSelected && group) { setTargetObject(group); } 
        }}
    >
      <mesh 
          ref={meshRef as any}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerOver={(e) => { e.stopPropagation(); setIsHovered(true); }}
          onPointerOut={(e) => { e.stopPropagation(); setIsHovered(false); }}
      >
        <octahedronGeometry args={[0.5]} />
        <meshBasicMaterial transparent opacity={0.8} color={isSelected ? "#00ffff" : baseColor} />
        {/* Solid Inner Core */}
        <mesh scale={[0.4, 0.4, 0.4]}>
          <octahedronGeometry args={[0.5]} />
          <meshBasicMaterial color={isSelected ? "#ffffff" : baseColor} />
        </mesh>
      </mesh>

      {/* What hangs above the token only while it is drawn: its owner offline, it has shrunk to nothing, so its health bar,
          vehicle and conditions go with it rather than float over an empty spot (the user, 2026-11-25). */}
      {isOnline && streamerVis.showHealthBars && healthOn && (
          <HealthBar hpCurrent={location.hp_current} hpMax={location.hp_max} hpTemp={location.hp_temp} position={[0, 0, 0]} isBattleMap={isBattleMap} />
      )}
      {isOnline && <VehicleTag raw={location.vehicle_state} height={location.height} isBattleMap={isBattleMap} />}
      {isOnline && <ConditionIcons raw={location.conditions} gameSystem={gameSystem} height={location.height} isBattleMap={isBattleMap} waiting={!!waitingHit} onWaiting={onWaitingHit} />}

      {location.name && (isHovered || isSelected || (IS_SPECTATOR && streamerVis.showPlayerNames && streamerHovered)) && (
          <Html position={[0, isBattleMap ? 0.1 : ((location.height * 0.8) + 3), 0]} center zIndexRange={[100, 0]} occlude={!isBattleMap} style={{ pointerEvents: 'none', userSelect: 'none' }}>
            <div style={{ background: 'rgba(0,0,0,0.7)', border: `1px solid ${baseColor}`, padding: '2px 6px', fontSize: '10px', color: '#fff', whiteSpace: 'nowrap', textTransform: 'uppercase', fontFamily: 'monospace', letterSpacing: '1px', transform: isBattleMap ? 'translateY(-40px)' : undefined }}>
                {location.name}
            </div>
          </Html>
      )}

      <>
          <mesh ref={glowRef as any} scale={[1.2, 1.2, 1.2]} raycast={() => null}>
              <octahedronGeometry args={[0.5]} />
              <meshBasicMaterial color={baseColor} transparent opacity={0.4} blending={THREE.AdditiveBlending} depthWrite={false} />
          </mesh>
          <mesh ref={haloRef as any} scale={[1.6, 1.6, 1.6]} raycast={() => null}>
              <sphereGeometry args={[0.5, 6, 6]} />
              <meshBasicMaterial color={baseColor} transparent opacity={0.15} blending={THREE.AdditiveBlending} depthWrite={false} />
          </mesh>
          <pointLight ref={lightRef} color={baseColor} intensity={2.5} distance={15} decay={2} />
      </>
    </group>
  );
});

export const OverlapChecker = React.memo(({ locations, setOverlapIds }: any) => {
    const lastOverlaps = useRef('');
    useFrame(() => {
        const activeRhombuses = (window as any).activeRhombuses || {};
        const overlaps: number[] = [];
        for (let i = 0; i < locations.length; i++) {
            const l = locations[i];
            if (l.shape === 'rhombus' || l.shape === 'enemy_rhombus' || l.shape === 'road' || l.shape === 'intersection') continue;
            
            // Check against ALL active rhombuses
            let isOverlapping = false;
            for (const id in activeRhombuses) {
                const pPos = activeRhombuses[id];
                if (Math.abs(l.x - pPos.x) <= l.width/2 + 0.1 && Math.abs(l.z - pPos.z) <= l.depth/2 + 0.1) {
                    isOverlapping = true;
                    break;
                }
            }
            if (isOverlapping) {
                overlaps.push(l.id);
            }
        }
        const str = overlaps.join(',');
        if (str !== lastOverlaps.current) {
            lastOverlaps.current = str;
            setOverlapIds(overlaps);
        }
    });
    return null;
});
