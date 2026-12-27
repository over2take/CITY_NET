import React, { useRef, useState, useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { Html } from '@react-three/drei';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { useTokenAnimation } from '../hooks/useTokenAnimation';
import { glide, tokenFrame } from '../utils/tokenMotion';
import { grab, landing, tokenHeight, type Spot } from '../utils/decks';
import { sendTokenPath } from '../utils/tokenMoves';
import { dashOffset } from '../utils/tokenDash';
import { HealthBar } from '../HealthBar';
import { useStreamerVisibility } from '../context/StreamerVisibilityContext';
import { IS_SPECTATOR } from '../streamerMode';
import { parseVehicleState } from '../types';
import { canMoveToken } from '../utils/tokenControl';
import { useParts } from '../sheets/parts';
import { useConditionList } from '../hooks/useConditionList';
import { parseOnToken, shownConditions, mapIcons } from '../sheets/tokenConditions';
import { ConditionIcon } from './ConditionIcon';
import { TokenGem } from './TokenGem';
import { edgesFrom, fadeGem, liftOff, SIDE_COLOR, turnGem } from '../utils/tokenGem';
import { RHOMBUS_LOOK } from '../utils/tokenLook';
import { PhotoToken } from './PhotoToken';
import { useTokenFace } from '../hooks/useTokenFace';
import { discLift, discOf, discReach, poseDisc } from '../utils/photoDisc';
import { NPC_TOKEN } from '../utils/mapDrop';
import { aboveToken, allButTokens, reachOf, TOKEN } from '../utils/aboveToken';

/**
 * Marks a token as being inside a vehicle.
 *
 * Always drawn rather than gated behind hover, unlike the name tag: cover you have to
 * hover to discover is cover nobody accounts for. The state is mirrored onto the token
 * by the server, so this never reads anyone's sheet.
 */
function VehicleTag({ vehicle }: { vehicle: NonNullable<ReturnType<typeof parseVehicleState>> }) {
  return (
      <div style={{
        // Framed in the theme's own colour like every other token label; the accent is
        // reserved for the text, which is the part that says a vehicle is involved.
        background: 'rgba(0,0,0,0.8)', border: '1px solid var(--green)', padding: '1px 5px',
        fontSize: '9px', color: 'var(--vehicle)', whiteSpace: 'nowrap', textTransform: 'uppercase',
        fontFamily: 'monospace', letterSpacing: '1px',
      }}>
        {vehicle.name} · AC {vehicle.ac} · AR {vehicle.armorRating} · {vehicle.hp}/{vehicle.hpMax}
        {vehicle.moving ? ' · MOVING' : ''}
        {(vehicle.occupants?.length ?? 0) > 1 && (
          // Only worth saying when it is shared: one name on your own car is noise.
          <div style={{ opacity: 0.8, fontSize: '8px' }}>{vehicle.occupants!.join(' · ')}</div>
        )}
      </div>
  );
}

/**
 * A token's conditions on the map (4e2b2; approved mockup docs/mockups/builder-conditions.html,
 * 2026-10-09): up to four icons, then +N, pointing at one naming it. Drawn for everyone
 * and whatever the game's health, since a game without token health may track harm in conditions
 * alone. The game's list is one request shared by every token (useConditionList).
 * First in the row (8w2; approved mockup waiting-hits-quicker): a blinking ! while a hit waits on the token that this viewer
 * may apply (`waiting`), clicked to open the token's HEALTH at its waiting hits (`onWaiting`).
 */
function ConditionIcons({ shown: { icons, more, moreNames }, waiting, onWaiting }: { shown: ReturnType<typeof mapIcons>; waiting: boolean; onWaiting?: () => void }) {
  return (
    <>
      {/* A number hangs off its icon's corner (8d3a): the row spaced wider while one shows, so it never touches the next icon. */}
      <div data-testid="map-conditions" style={{ display: 'flex', gap: icons.some((c) => c.value !== undefined) ? '8px' : '3px' }}>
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
    </>
  );
}

/**
 * What is said of a token, right above its edge on the screen (utils/aboveToken.ts), its conditions nearest it, then its vehicle, then its
 * name (`name`, while it is pointed at or selected).
 * `conditionsOn`, the table's TOKEN_CONDITIONS: off, no icons, though a waiting hit's ! still shows, being something to do.
 */
function TokenTags({ location, gameSystem, isBattleMap, reach, conditionsOn, waiting = false, onWaiting, name = null, color }: {
  location: { vehicle_state?: string | null; conditions?: string | null }; gameSystem?: string; isBattleMap: boolean; reach: number; conditionsOn: boolean;
  waiting?: boolean; onWaiting?: () => void; name?: string | null; color: string;
}) {
  const game = useConditionList(gameSystem);
  const place = useMemo(() => aboveToken(reach), [reach]);
  const scene = useThree((s) => s.scene);
  const front = useMemo(() => [{ current: allButTokens(scene) }], [scene]);
  const shown = mapIcons(shownConditions(parseOnToken(conditionsOn ? location.conditions : null), game));
  const vehicle = parseVehicleState(location.vehicle_state);
  const icons = shown.icons.length > 0 || waiting;
  if (!icons && !vehicle && !name) return null;
  return (
    <Html
      // A building in front hides it, a token never does.
      position={[0, isBattleMap ? 0.1 : reach + 0.4, 0]}
      calculatePosition={place}
      zIndexRange={[100, 0]}
      occlude={isBattleMap ? false : front}
      // Above the map's canvas from the start (App.css .map-clickable-layer): drei sets the layer's z-index only as the
      // camera moves, and a second mount (React's StrictMode, the dev server) wipes it, leaving the ! under the canvas.
      wrapperClass="map-clickable-layer"
      style={{ pointerEvents: 'none', userSelect: 'none', width: 'max-content', transform: 'translate(-50%, calc(-100% - 5px))' }}
    >
      <div data-testid="token-tags" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
        {name && <div style={{ background: 'rgba(0,0,0,0.7)', border: `1px solid ${color}`, padding: '2px 6px', fontSize: '10px', color: '#fff', whiteSpace: 'nowrap', textTransform: 'uppercase', fontFamily: 'monospace', letterSpacing: '1px' }}>{name}</div>}
        {vehicle && <VehicleTag vehicle={vehicle} />}
        {icons && <ConditionIcons shown={shown} waiting={waiting} onWaiting={onWaiting} />}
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

/** Moved less than so many pixels in all, a press on a token is a click: its window opens and it stays where it is. */
const CLICK = 15;

/** A melee attacker's dash in and back (utils/tokenDash.ts), on what is drawn alone. */
function addDash(group: THREE.Group, id: number, at: THREE.Vector3) {
  const dash = dashOffset(id, at, Date.now());
  if (dash) { group.position.x += dash.x; group.position.z += dash.z; }
}

// Hide the whole model, including opaque cores and lights, between animations.
function showToken(group: THREE.Group | null, id: number, position: THREE.Vector3, scale: number) {
  const registry = window as Window & { activeRhombuses?: Record<number, THREE.Vector3> };
  const active = registry.activeRhombuses ??= {};
  if (group) group.visible = scale > 0;
  if (scale > 0) active[id] = position;
  else delete active[id];
  return scale > 0;
}

export const EnemyRhombus = React.memo(({ gameSystem, location, onClick, isSelected, setTargetObject, token, refreshLocations, setIsDragging, socket, roads, isBattleMap, measureMode, waitingHit, onWaitingHit, healthBars = true, conditionsOn = true, decks = null, look = RHOMBUS_LOOK }: any) => {
  // No health bar where the game has token health off (3b6d).
  const healthOn = useParts(gameSystem)('token_health');
  const turnRef = useRef<THREE.Group>(null);
  const coreRef = useRef<THREE.Group>(null);
  const lightRef = useRef<THREE.PointLight>(null);
  const groupRef = useRef<THREE.Group>(null);
  /** What is around the token, its health bar, names and icons: it grows with it as the camera goes further out, or the token swallows it (2026-12-22). */
  const aroundRef = useRef<THREE.Group>(null);
  const { controls, raycaster } = useThree();
  
  const isAdmin = token !== '';
  const streamerVis = useStreamerVisibility();
  const [isHovered, setIsHovered] = useState(false);
  const streamerHovered = useStreamerHover(socket, location.id, isAdmin, isHovered);
  const [isLocalDragging, setIsLocalDragging] = useState(false);
  /** Held by the mouse: a place written down for it meanwhile, from the move before, is not where it goes. */
  const inHand = useRef(false);
  /** The button went down on this token, not on the map with the token then in its way. */
  const pressed = useRef(false);
  useEffect(() => { inHand.current = isLocalDragging; }, [isLocalDragging]);
    useEffect(() => {
        const handleGlobalUp = () => {
            pressed.current = false;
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
  /** How far beside the pointer the token was picked up. */
  const held = useRef<Spot>({ x: 0, z: 0 });

  // Smooth movement interpolation
  const visualPos = useRef(new THREE.Vector3(location.x, location.y + (location.height / 4), location.z));

  const waypointTimers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const isAnimatingPath = useRef(false);
  const motion = useTokenAnimation(location.id, socket, true, !!location.departing);
  const interactive = motion.phase === 'appearing' && !location.departing;

  useEffect(() => {
    if (!socket) return;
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
    socket.on('rhombusPath', handlePath);
    return () => {
      socket.off('rhombusPath', handlePath);
      waypointTimers.current.forEach(clearTimeout);
      isAnimatingPath.current = false;
    };
  }, [location.id, socket]);

  useEffect(() => {
    if (isAnimatingPath.current || inHand.current) return;
    localPos.current = { x: location.x, z: location.z };
  }, [location.x, location.z]);

  useFrame((state, delta) => {
    if (!turnRef.current || !coreRef.current) return;

    // Interpolate towards localPos (35% slower + frame-rate independent)
    visualPos.current.x = glide(visualPos.current.x, localPos.current.x, delta);
    visualPos.current.z = glide(visualPos.current.z, localPos.current.z, delta);
    visualPos.current.y = tokenHeight(visualPos.current.y, location.height / 4, decks, location.y, localPos.current, visualPos.current, delta);

    if (groupRef.current) {
        groupRef.current.position.copy(visualPos.current);
        addDash(groupRef.current, location.id, visualPos.current);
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
    aroundRef.current?.scale.setScalar(zoomComp);
    
    const { scaleMult, rotationSpeed } = tokenFrame(motion, Date.now());
    if (!showToken(groupRef.current, location.id, visualPos.current, scaleMult)) return;

    const scale = 1.875 * scaleMult * zoomComp * (isBattleMap ? 4 : 1);
    groupRef.current!.position.y += liftOff('enemy', scale, location.height / 4);
    const time = look.moving ? state.clock.elapsedTime : 0;
    turnGem('enemy', turnRef.current, coreRef.current, { seconds: look.moving ? delta : 0, time, speed: rotationSpeed, size: [scale, scale, scale] });
    fadeGem(scaleMult, edgesFrom(scale, d), turnRef.current, coreRef.current);

    // The light it throws around it beats.
    const pulse = (0.5 + Math.sin(time * 6) * 0.5);
    if (lightRef.current) lightRef.current.intensity = (1.0 + pulse * 4.0) * scaleMult;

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
    pressed.current = true;

    // Only allow dragging if the user is an Admin
    if (!isAdmin) return;

    pathPoints.current = [{ x: localPos.current.x, z: localPos.current.z }];
    try { e.target.setPointerCapture(e.pointerId); } catch (err) {}
    const currentRaycaster = e.raycaster || raycaster;
    if (currentRaycaster && currentRaycaster.ray) {
        held.current = grab(decks, currentRaycaster.ray, localPos.current);
    }
    if (controls) (controls as any).enabled = false;
    setIsLocalDragging(true);
    setIsDragging(true);
  };

  const handlePointerMove = (e: any) => {
    if (measureMode) return;
    if (!isAdmin || !pressed.current || e.buttons !== 1) return;
    dragDist.current += Math.abs(e.movementX) + Math.abs(e.movementY);
    if (dragDist.current < CLICK) return;
    const currentRaycaster = e.raycaster || raycaster;
    if (currentRaycaster && currentRaycaster.ray) {
        const spot = landing(decks, currentRaycaster.ray, held.current);
        if (!spot) return;
        localPos.current = spot;
        pathPoints.current.push(spot);
    }
  };

  const handlePointerUp = async (e: any) => {
      if (measureMode) return;
    if (!pressed.current) return;
    pressed.current = false;
      try { e.target.releasePointerCapture(e.pointerId); } catch (err) {}
    if (controls) (controls as any).enabled = true;
    setIsLocalDragging(false);
    setIsDragging(false);

    // EVERYONE can open the info window with a click
    if (dragDist.current < CLICK) {
        e.stopPropagation();
        onClick(); // Stationary click -> open info window
    } else if (isAdmin) {
        const pts = pathPoints.current;
        const waypoints = Array.from({ length: 30 }, (_, i) => {
          const idx = Math.round(i * (pts.length - 1) / 29);
          return pts[idx];
        });
        sendTokenPath(socket, location.id, waypoints);
    }
  };

  return (
    <group visible={false} userData={{ [TOKEN]: true, [NPC_TOKEN]: location.id }}
        ref={(group) => {
            groupRef.current = group as any;
            if (isSelected && group) { setTargetObject(group); }
        }}
    >
      <TokenGem side="enemy" color={SIDE_COLOR.enemy} selected={!!isSelected} turn={turnRef} core={coreRef}
        hands={interactive ? { onPointerDown: handlePointerDown, onPointerMove: handlePointerMove, onPointerUp: handlePointerUp, onPointerOver: (e) => { e.stopPropagation(); setIsHovered(true); }, onPointerOut: (e) => { e.stopPropagation(); setIsHovered(false); } } : {}} />

      {interactive && <group ref={aroundRef}>
        {isAdmin && healthOn && healthBars && (
            <HealthBar hpCurrent={location.hp_current} hpMax={location.hp_max} hpTemp={location.hp_temp} position={[0, 0, 0]} isBattleMap={isBattleMap} edge={reachOf('enemy', location, isBattleMap, false)} />
        )}

        <TokenTags location={location} gameSystem={gameSystem} isBattleMap={isBattleMap} reach={reachOf('enemy', location, isBattleMap, isAdmin && healthOn && healthBars)}
          conditionsOn={conditionsOn} waiting={!!waitingHit} onWaiting={onWaitingHit} color="var(--danger)" name={isHovered || isSelected || (IS_SPECTATOR && streamerVis.showPlayerNames && streamerHovered) ? location.name : null} />
      </group>}
      {/* Red Alert Light */}
      <pointLight ref={lightRef as any} color={SIDE_COLOR.enemy} intensity={3} distance={15} decay={2} />
    </group>
  );
});

export const FriendlyRhombus = React.memo(({ gameSystem, location, onClick, isSelected, setTargetObject, token, userName, refreshLocations, setIsDragging, socket, roads, isBattleMap, measureMode, waitingHit, onWaitingHit, healthBars = true, conditionsOn = true, decks = null, look = RHOMBUS_LOOK }: any) => {
  // No health bar where the game has token health off (3b6d).
  const healthOn = useParts(gameSystem)('token_health');
  const groupRef = useRef<THREE.Group>(null);
  /** What is around the token, its health bar, names and icons: it grows with it as the camera goes further out, or the token swallows it (2026-12-22). */
  const aroundRef = useRef<THREE.Group>(null);
  const turnRef = useRef<THREE.Group>(null);
  const coreRef = useRef<THREE.Group>(null);
  const lightRef = useRef<THREE.PointLight>(null);
  const { controls, raycaster } = useThree();
  
  const isAdmin = token !== '';
  // A friendly NPC can be handed to specific players, or to everyone. The server decides
  // for real on every move; this is so the map does not offer a drag it would refuse.
  const canMove = canMoveToken(location, { isAdmin, userName });
  const streamerVis = useStreamerVisibility();
  const [isHovered, setIsHovered] = useState(false);
  const streamerHovered = useStreamerHover(socket, location.id, isAdmin, isHovered);
  const [isLocalDragging, setIsLocalDragging] = useState(false);
  /** Held by the mouse: a place written down for it meanwhile, from the move before, is not where it goes. */
  const inHand = useRef(false);
  /** The button went down on this token, not on the map with the token then in its way. */
  const pressed = useRef(false);
  useEffect(() => { inHand.current = isLocalDragging; }, [isLocalDragging]);
  useEffect(() => {
      const handleGlobalUp = () => {
          pressed.current = false;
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
  /** How far beside the pointer the token was picked up. */
  const held = useRef<Spot>({ x: 0, z: 0 });
  const waypointTimers = useRef<ReturnType<typeof setTimeout>[]>([]);

  const visualPos = useRef(new THREE.Vector3(location.x, location.y + (location.height / 4), location.z));

  const isAnimatingPath = useRef(false);
  const motion = useTokenAnimation(location.id, socket, true, !!location.departing);
  const interactive = motion.phase === 'appearing' && !location.departing;

  useEffect(() => {
    if (!socket) return;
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
    socket.on('rhombusPath', handlePath);
    return () => {
      socket.off('rhombusPath', handlePath);
      waypointTimers.current.forEach(clearTimeout);
      isAnimatingPath.current = false;
    };
  }, [location.id, socket]);

  useEffect(() => {
    if (isAnimatingPath.current || inHand.current) return;
    localPos.current = { x: location.x, z: location.z };
  }, [location.x, location.z]);

  useFrame((state, delta) => {
    if (!turnRef.current || !coreRef.current) return;

    visualPos.current.x = glide(visualPos.current.x, localPos.current.x, delta);
    visualPos.current.z = glide(visualPos.current.z, localPos.current.z, delta);
    visualPos.current.y = tokenHeight(visualPos.current.y, location.height / 4, decks, location.y, localPos.current, visualPos.current, delta);

    if (groupRef.current) {
        groupRef.current.position.copy(visualPos.current);
        addDash(groupRef.current, location.id, visualPos.current);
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
    aroundRef.current?.scale.setScalar(zoomComp);
    
    const { scaleMult, rotationSpeed } = tokenFrame(motion, Date.now());
    if (!showToken(groupRef.current, location.id, visualPos.current, scaleMult)) return;

    const scale = 1.875 * scaleMult * zoomComp * (isBattleMap ? 4 : 1);
    groupRef.current!.position.y += liftOff('friendly', scale, location.height / 4);
    const time = look.moving ? state.clock.elapsedTime : 0;
    turnGem('friendly', turnRef.current, coreRef.current, { seconds: look.moving ? delta : 0, time, speed: rotationSpeed, size: [scale, scale, scale] });
    fadeGem(scaleMult, edgesFrom(scale, d), turnRef.current, coreRef.current);

    // The light it throws around it beats.
    const pulse = (0.5 + Math.sin(time * 6) * 0.5);

    if (lightRef.current) lightRef.current.intensity = (1.0 + pulse * 4.0) * scaleMult;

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
    pressed.current = true;
    if (!canMove) return;
    pathPoints.current = [{ x: localPos.current.x, z: localPos.current.z }];
    try { e.target.setPointerCapture(e.pointerId); } catch (err) {}
    const currentRaycaster = e.raycaster || raycaster;
    if (currentRaycaster && currentRaycaster.ray) {
        held.current = grab(decks, currentRaycaster.ray, localPos.current);
    }
    if (controls) (controls as any).enabled = false;
    setIsLocalDragging(true);
    setIsDragging(true);
  };

  const handlePointerMove = (e: any) => {
    if (measureMode) return;
    if (!canMove || !pressed.current || e.buttons !== 1) return;
    dragDist.current += Math.abs(e.movementX) + Math.abs(e.movementY);
    if (dragDist.current < CLICK) return;
    const currentRaycaster = e.raycaster || raycaster;
    if (currentRaycaster && currentRaycaster.ray) {
        const spot = landing(decks, currentRaycaster.ray, held.current);
        if (!spot) return;
        localPos.current = spot;
        pathPoints.current.push(spot);
    }
  };

  const handlePointerUp = async (e: any) => {
      if (measureMode) return;
    if (!pressed.current) return;
    pressed.current = false;
      try { e.target.releasePointerCapture(e.pointerId); } catch (err) {}
    if (controls) (controls as any).enabled = true;
    setIsLocalDragging(false);
    setIsDragging(false);

    if (dragDist.current < CLICK) {
        e.stopPropagation();
        onClick();
    } else if (canMove) {
        const pts = pathPoints.current;
        const waypoints = Array.from({ length: 30 }, (_, i) => {
          const idx = Math.round(i * (pts.length - 1) / 29);
          return pts[idx];
        });
        sendTokenPath(socket, location.id, waypoints);
    }
  };

  return (
    <group visible={false} userData={{ [TOKEN]: true, [NPC_TOKEN]: location.id }}
        ref={(group) => { 
            groupRef.current = group as any;
            if (isSelected && group) setTargetObject(group);
        }}
    >
      <TokenGem side="friendly" color={SIDE_COLOR.friendly} selected={!!isSelected} turn={turnRef} core={coreRef}
        hands={interactive ? { onPointerDown: handlePointerDown, onPointerMove: handlePointerMove, onPointerUp: handlePointerUp, onPointerOver: (e) => { e.stopPropagation(); setIsHovered(true); }, onPointerOut: (e) => { e.stopPropagation(); setIsHovered(false); } } : {}} />

      {interactive && <group ref={aroundRef}>
        {isAdmin && healthOn && healthBars && (
            <HealthBar hpCurrent={location.hp_current} hpMax={location.hp_max} hpTemp={location.hp_temp} position={[0, 0, 0]} isBattleMap={isBattleMap} edge={reachOf('friendly', location, isBattleMap, false)} />
        )}

        <TokenTags location={location} gameSystem={gameSystem} isBattleMap={isBattleMap} reach={reachOf('friendly', location, isBattleMap, isAdmin && healthOn && healthBars)}
          conditionsOn={conditionsOn} waiting={!!waitingHit} onWaiting={onWaitingHit} color="#00ccff" name={isHovered || isSelected || (IS_SPECTATOR && streamerVis.showPlayerNames && streamerHovered) ? location.name : null} />
      </group>}
      <pointLight ref={lightRef as any} color={SIDE_COLOR.friendly} intensity={3} distance={15} decay={2} />
    </group>
  );
});

export const PlayerRhombus = React.memo(({ gameSystem, location, onClick, isSelected, setTargetObject, token, userName, refreshLocations, setIsDragging, socket, activeUsers, roads, isBattleMap, battleMapPos, measureMode, waitingHit, onWaitingHit, healthBars = true, conditionsOn = true, decks = null, look = RHOMBUS_LOOK }: any) => {
  // No health bar where the game has token health off (3b6d).
  const healthOn = useParts(gameSystem)('token_health');
  const turnRef = useRef<THREE.Group>(null);
  const coreRef = useRef<THREE.Group>(null);
  /** A photo token's disc and the stem it stands on, and how much of it is there. */
  const discRef = useRef<THREE.Group>(null);
  const stemRef = useRef<THREE.Group>(null);
  const thereRef = useRef(0);
  const lightRef = useRef<THREE.PointLight>(null);
  const groupRef = useRef<THREE.Group>(null);
  /** What is around the token, its health bar, names and icons: it grows with it as the camera goes further out, or the token swallows it (2026-12-22). */
  const aroundRef = useRef<THREE.Group>(null);
  const { controls, raycaster } = useThree();
  
  const isAdmin = token !== '';
  const isOwner = location.owner === userName;
  const canManage = isAdmin || isOwner;
  const streamerVis = useStreamerVisibility();

  const isOnline = activeUsers.some((u: any) => u.userName === location.owner);
  const [isHovered, setIsHovered] = useState(false);
  const streamerHovered = useStreamerHover(socket, location.id, isAdmin, isHovered);

  const [isLocalDragging, setIsLocalDragging] = useState(false);
  /** Held by the mouse: a place written down for it meanwhile, from the move before, is not where it goes. */
  const inHand = useRef(false);
  /** The button went down on this token, not on the map with the token then in its way. */
  const pressed = useRef(false);
  useEffect(() => { inHand.current = isLocalDragging; }, [isLocalDragging]);
    useEffect(() => {
        const handleGlobalUp = () => {
            pressed.current = false;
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
  /** How far beside the pointer the token was picked up. */
  const held = useRef<Spot>({ x: 0, z: 0 });
  const waypointTimers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const isAnimatingPath = useRef(false);

  // Smooth movement interpolation
  const visualPos = useRef(new THREE.Vector3(
    isBattleMap && battleMapPos ? battleMapPos.x : location.x, 
    isBattleMap ? 0.1 : location.y + (location.height / 2), 
    isBattleMap && battleMapPos ? battleMapPos.z : location.z
  ));

  useEffect(() => {
    if (isAnimatingPath.current || inHand.current) return;
    localPos.current = { x: location.x, z: location.z };
  }, [location.x, location.z]);


  const motion = useTokenAnimation(location.id, socket, isOnline, !!location.departing);
  const interactive = motion.phase === 'appearing' && !location.departing;

  useEffect(() => {
    if (!socket) return;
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
    socket.on('rhombusPath', handlePath);
    return () => {
      socket.off('rhombusPath', handlePath);
      waypointTimers.current.forEach(clearTimeout);
      isAnimatingPath.current = false;
    };
  }, [location.id, socket]);

  useFrame((state, delta) => {
    const camPos = state.camera.position;
    
    // Interpolate towards localPos (35% slower + frame-rate independent)
    visualPos.current.x = glide(visualPos.current.x, localPos.current.x, delta);
    visualPos.current.z = glide(visualPos.current.z, localPos.current.z, delta);
    visualPos.current.y = tokenHeight(visualPos.current.y, location.height / 2, decks, location.y, localPos.current, visualPos.current, delta);

    if (groupRef.current) {
        groupRef.current.position.copy(visualPos.current);
        addDash(groupRef.current, location.id, visualPos.current);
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

    if (look.photo ? !discRef.current : !turnRef.current || !coreRef.current) return;

    if (lightRef.current) lightRef.current.visible = d < 150;

    const { scaleMult, rotationSpeed } = tokenFrame(motion, Date.now());
    if (!showToken(groupRef.current, location.id, visualPos.current, scaleMult)) return;

    const zoomComp = Math.max(1, d / 100); 
    aroundRef.current?.scale.setScalar(zoomComp);
    const time = look.moving ? state.clock.elapsedTime : 0;
    if (look.photo) {
      thereRef.current = scaleMult;
      groupRef.current!.position.y += discLift(isBattleMap, zoomComp, location.height / 2);
      poseDisc(discRef.current!, stemRef.current, state.camera, scaleMult, zoomComp);
    } else {
      const grown = scaleMult * zoomComp * (isBattleMap ? 2.8 : 1);
      groupRef.current!.position.y += liftOff('player', Math.max(location.width, location.height, location.depth) * grown, location.height / 2);
      turnGem('player', turnRef.current!, coreRef.current!, { seconds: look.moving ? delta : 0, time, speed: rotationSpeed, size: [location.width * grown, location.height * grown, location.depth * grown] });
      fadeGem(scaleMult, edgesFrom(location.width * grown, d), turnRef.current!, coreRef.current!);
    }

    // The light it throws around it beats.
    const pulse = (0.7 + Math.sin(time * 4) * 0.3);
    if (lightRef.current) lightRef.current.intensity = 2 * scaleMult * pulse;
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
    pressed.current = true;

    // Only allow dragging if the user has management rights (Owner or Admin)
    if (!canManage) return;

    pathPoints.current = [{ x: localPos.current.x, z: localPos.current.z }];
    try { e.target.setPointerCapture(e.pointerId); } catch (err) {}
    const currentRaycaster = e.raycaster || raycaster;
    if (currentRaycaster && currentRaycaster.ray) {
        held.current = grab(decks, currentRaycaster.ray, localPos.current);
    }
    if (controls) (controls as any).enabled = false;
    setIsLocalDragging(true);
    setIsDragging(true);
  };

  const handlePointerMove = (e: any) => {
    if (measureMode) return;
    if (!canManage || !pressed.current || e.buttons !== 1) return;
    dragDist.current += Math.abs(e.movementX) + Math.abs(e.movementY);
    if (dragDist.current < CLICK) return;
    const currentRaycaster = e.raycaster || raycaster;
    if (currentRaycaster && currentRaycaster.ray) {
        const spot = landing(decks, currentRaycaster.ray, held.current);
        if (!spot) return;
        localPos.current = spot;
        pathPoints.current.push(spot);
    }
  };

  const handlePointerUp = async (e: any) => {
      if (measureMode) return;
    if (!pressed.current) return;
    pressed.current = false;
      try { e.target.releasePointerCapture(e.pointerId); } catch (err) {}
    if (controls) (controls as any).enabled = true;
    setIsLocalDragging(false);
    setIsDragging(false);

    // EVERYONE can open the info window with a click
    if (dragDist.current < CLICK) {
        e.stopPropagation();
        onClick(); // Stationary click -> open info window
    } else if (canManage) {
        const pts = pathPoints.current;
        const waypoints = Array.from({ length: 30 }, (_, i) => {
          const idx = Math.round(i * (pts.length - 1) / 29);
          return pts[idx];
        });
        sendTokenPath(socket, location.id, waypoints);
    }
  };

  let baseColor = location.color || "#0c2b0c";
  if (location.district_color) baseColor = location.district_color;
  const face = useTokenFace(look.photo ? { name: location.name || location.owner || '', color: baseColor, portrait_url: location.portrait_url, portrait_crop: location.portrait_crop } : null);
  const photoReach = look.photo ? discReach(isBattleMap, !!face?.out) : undefined;
  const hands = interactive ? { onPointerDown: handlePointerDown, onPointerMove: handlePointerMove, onPointerUp: handlePointerUp, onPointerOver: (e: ThreeEvent<PointerEvent>) => { e.stopPropagation(); setIsHovered(true); }, onPointerOut: (e: ThreeEvent<PointerEvent>) => { e.stopPropagation(); setIsHovered(false); } } : {};

  return (
    <group visible={false} userData={{ [TOKEN]: true }}
        ref={(group) => { 
            groupRef.current = group as any;
            if (isSelected && group) { setTargetObject(group); } 
        }}
    >
      {look.photo
        ? <PhotoToken ring={location.token_ring} color={baseColor} background={look.background} face={face?.canvas ?? null} selected={!!isSelected} moving={look.moving} isBattleMap={isBattleMap}
            disc={discRef} stem={stemRef} there={thereRef} hands={hands} />
        : <TokenGem side="player" color={baseColor} selected={!!isSelected} turn={turnRef} core={coreRef} hands={hands} />}

      {interactive && <group ref={aroundRef}>
        {/* What hangs above the token only while it is drawn: its owner offline, it has shrunk to nothing, so its health bar,
            vehicle and conditions go with it rather than float over an empty spot (the user, 2026-11-25). */}
        {isOnline && streamerVis.showHealthBars && healthOn && healthBars && (
            <HealthBar key={look.photo ? 'photo' : 'gem'} hpCurrent={location.hp_current} hpMax={location.hp_max} hpTemp={location.hp_temp} position={[0, 0, 0]} isBattleMap={isBattleMap} reach={photoReach ?? Math.max(location.width, location.height, location.depth) / 2} edge={look.photo ? discOf(isBattleMap) : reachOf('player', location, isBattleMap, false)} />
        )}
        <TokenTags location={location} gameSystem={gameSystem} isBattleMap={isBattleMap} reach={reachOf('player', location, isBattleMap, isOnline && streamerVis.showHealthBars && healthOn && healthBars, photoReach)}
          conditionsOn={conditionsOn} waiting={!!waitingHit} onWaiting={onWaitingHit} color={baseColor} name={isHovered || isSelected || (IS_SPECTATOR && streamerVis.showPlayerNames && streamerHovered) ? location.name : null} />
      </group>}
      <pointLight ref={lightRef} color={baseColor} intensity={2} distance={15} decay={2} />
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
