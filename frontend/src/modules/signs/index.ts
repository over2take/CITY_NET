// Custom signs: the meshes players place, and the procedural signage that dresses the city.
//
// Two things share this module because they draw the same kind of object, not because they
// are the same feature. Signs are placed by hand, stored in the database and editable;
// AutoSignage is worked out from where the buildings and streets are (generated/) and stored nowhere.
//
// The editor UI lives in AdminPanel for now — see components/SignEditor once it moves.

export { Signs } from './components/Signs';
export { AutoSignage } from './components/AutoSignage';
export { SignEditor } from './components/SignEditor';
export { useSignEditing } from './hooks/useSignEditing';
export { SignArtWindow } from './components/SignArtWindow';
export { useSignArt } from './hooks/useSignArt';
export { standBefore, type ArtPlace } from './generated/signArt';
export { signedBuildings } from './generated/fromMap';
export { placeSigns } from './generated/placeSigns';
export type { SignData, SignLine } from './components/Signs';
export type { SignRules } from './generated/placeSigns';
