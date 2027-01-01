// Where each body part sits on the injury map's figure (HitPoints.tsx InjuryMap, StreamerOverlay.tsx), as a share of it.
// Its own module (8t3c): a component file may only export components (react-refresh/only-export-components).

import type React from 'react';

export const INJURY_ZONES: Record<string, React.CSSProperties> = {
  head:      { left: '38%', top: '9%',  width: '24%', height: '20%' },
  torso:     { left: '33%', top: '29%', width: '34%', height: '35%' },
  right_arm: { left: '6%',  top: '29%', width: '26%', height: '35%' },
  left_arm:  { left: '68%', top: '29%', width: '26%', height: '35%' },
  right_leg: { left: '26%', top: '65%', width: '22%', height: '30%' },
  left_leg:  { left: '52%', top: '65%', width: '22%', height: '30%' },
};
