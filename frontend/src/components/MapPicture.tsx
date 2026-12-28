import React, { Suspense, useEffect, useState } from 'react';
import { useLoader } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { IS_SPECTATOR } from '../streamerMode';

/** A picture that is there sooner than this needs no words. */
const WORDS_AFTER = 300;

/** In the middle of a battle map whose picture is not there: that it is loading, or that it did not load. Not on the stream. */
export function MapWords({ onTryAgain }: { onTryAgain?: () => void }) {
  const failed = !!onTryAgain;
  const [late, setLate] = useState(false);
  useEffect(() => {
    const wait = setTimeout(() => setLate(true), WORDS_AFTER);
    return () => clearTimeout(wait);
  }, []);
  if (IS_SPECTATOR || !(failed || late)) return null;
  return (
    <Html center zIndexRange={[100, 0]} wrapperClass="map-clickable-layer" style={{ pointerEvents: failed ? 'auto' : 'none' }}>
      <div className="panel map-words" role={failed ? 'alert' : 'status'}>
        {failed ? <>
          <div style={{ color: 'var(--danger)' }}>THE MAP'S PICTURE DID NOT LOAD.</div>
          <div>If it keeps failing, the GM can upload it again.</div>
          <button type="button" className="utility-btn" onClick={onTryAgain}>TRY AGAIN</button>
        </> : 'LOADING THE MAP…'}
      </div>
    </Html>
  );
}

/** A picture that can't be had is this map's trouble alone: without it, the whole page went blank. */
class Guard extends React.Component<{ onFail: () => void; instead: React.ReactNode; children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { this.props.onFail(); }
  render() { return this.state.failed ? this.props.instead : this.props.children; }
}

/**
 * Where a battle map waits for its picture. It waits by itself: without a place of its own the wait went up to the page, and no click
 * on anything was answered until the picture was there (2026-12-27).
 */
export function MapPicture({ url, children }: { url: string; children: React.ReactNode }) {
  const [tries, setTries] = useState(0);
  return (
    // What failed is kept as failed, so it is let go of: TRY AGAIN and entering the map once more both ask for it anew.
    <Guard key={`${tries} ${url}`} onFail={() => useLoader.clear(THREE.TextureLoader, url)} instead={<MapWords onTryAgain={() => setTries((n) => n + 1)} />}>
      <Suspense fallback={<MapWords />}>{children}</Suspense>
    </Guard>
  );
}
