import type { CSSProperties, ReactNode } from 'react';
import { Html } from '@react-three/drei';

/** The swords over a building or a bridge while someone is on one of its battle maps. */
export const BattleSwords = ({ position }: { position: [number, number, number] }) => (
  <Html position={position} center wrapperClass="battle-indicator" style={{ pointerEvents: 'none' }}>
    <div style={{ fontSize: '24px', filter: 'drop-shadow(0 0 10px var(--danger))', animation: 'pulse 1.5s infinite', pointerEvents: 'none' }}>
      ⚔️
    </div>
  </Html>
);

/** A button of the admin panel to do with a place's battle maps, in their own color. */
export const BattleMapsButton = ({ onClick, style, children }: { onClick: () => void; style?: CSSProperties; children: ReactNode }) => (
  <button type="button" className="upload-btn" style={{ backgroundColor: '#5500ff', ...style }} onClick={onClick}>{children}</button>
);
