import { useLayoutEffect, useRef, useState } from 'react';
import type { Socket } from 'socket.io-client';
import { tokenFrame, type Motion } from '../utils/tokenMotion';

export function useTokenAnimation(id: number, socket: Socket | null, online: boolean, departing: boolean) {
  const [motion, setMotion] = useState<Motion>(() => ({
    phase: online && !departing ? 'appearing' : 'hidden', since: Date.now(), from: 0,
  }));
  const previous = useRef({ online, departing });

  useLayoutEffect(() => {
    const before = previous.current;
    previous.current = { online, departing };
    const appear = () => {
      const since = Date.now();
      setMotion(current => current.phase === 'appearing' ? current : {
        phase: 'appearing', since, from: tokenFrame(current, since, 1).scaleMult,
      });
    };
    const fade = () => {
      const since = Date.now();
      setMotion(current => current.phase !== 'appearing' ? current : {
        phase: 'fading', since, from: tokenFrame(current, since, 1).scaleMult,
      });
    };
    if (departing || !online) fade();
    else if (before.departing || !before.online) appear();

    if (!socket || departing) return;
    const handleFade = (data: { id: number }) => { if (data.id === id) fade(); };
    const handleAppear = (data: { id: number }) => { if (data.id === id) appear(); };
    socket.on('rhombusFading', handleFade);
    socket.on('rhombusAppearing', handleAppear);
    return () => {
      socket.off('rhombusFading', handleFade);
      socket.off('rhombusAppearing', handleAppear);
    };
  }, [id, socket, online, departing]);

  return motion;
}
