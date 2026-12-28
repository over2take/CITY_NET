// ─── Core Map Data ────────────────────────────────────────────────────────────

export interface Location {
  id: number;
  name: string;
  description: string | null;
  npcs: string | null;
  x: number;
  y: number;
  z: number;
  width: number;
  height: number;
  depth: number;
  shape: 'box' | 'cylinder' | 'sphere' | 'rhombus' | string;
  color: string;
  district_name: string | null;
  district_color: string | null;
  parent_id: number | null;
  is_target: number;
  isFavorite: number;
  isDanger: number;
  owner: string | null;
  notifications_enabled: number;
  rotation: number;
  rotation_x: number;
  rotation_z: number;
  classification: string | null;
  /**
   * What the building is for - a shop type, or null. Distinct from `classification`,
   * which is the mesh a custom structure is drawn from. See data/buildingTypes.
   */
  building_type?: string | null;
  /** Which of the PREMADE STRUCTURES it is, or the kind of block it was generated on; its name stops saying so once it is renamed. */
  structure_type?: string | null;
  /** What this shop pays for second-hand goods. Null means "use the global rate". */
  buyback_pct?: number | null;
  /** A building's photo, which everyone sees in its info window. Null means none. */
  photo_url?: string | null;
  /**
   * A token's portrait, joined in by the location list from the linked sheet. For an NPC
   * this skips the sheet's silhouette setting, so NPC windows take the portrait from the
   * sheet link instead - only a player's is read from here. A silhouetted NPC's comes back
   * null to anyone but the GM.
   */
  portrait_url?: string | null;
  /** Where CROP.EXE has the face (utils/portraitCrop.ts), silhouetted or not as the picture is. */
  portrait_crop?: string | null;
  /** The pattern of a photo token's ring (utils/ringPatterns.ts), a player's own or the GM's for an NPC, PLAIN for none. */
  token_ring?: string | null;
  /** The color the GM gave an NPC's token, none for its side's. A player's is `color`. */
  token_color?: string | null;
  /** The linked NPC sheet's silhouette setting: nonzero hides the face. */
  portrait_shadow_filter?: number | null;
  /** The linked NPC sheet, for the GM's initiative rolls. Only sent to the GM. */
  sheet_data?: string | null;
  polyCount: number;
  battle_map_id: number | null;
  floor_index: number | null;
  hp_current: number | null;
  hp_max: number | null;
  hp_temp: number | null;
  /** Down under its game's dying rule (8c1b1): the word's state alone for anyone but its player and the GM. */
  dying?: string | null;
  melee_ac: number | null;
  ranged_ac: number | null;
  map_scale_multiplier: number;
  has_signage: number;
  has_sidewalk: number;
  is_hidden: number;
  /** JSON blob mirrored from the owner's sheet when they are riding in a vehicle;
   *  null when on foot. Parse it with `parseVehicleState`. */
  vehicle_state?: string | null;
}

/** The vehicle someone is riding in, as everyone else is allowed to see it: the numbers
 *  you are shooting at, not their sheet. */
export interface AttackVehicle {
  name: string;
  ac: number;
  armorRating: number;
  hp: number;
  hpMax: number;
  moving: boolean;
  /** Everyone declared to be in this vehicle, owner included. */
  occupants?: string[];
}

/** Tokens carry the state as a string so it survives the generic locations payload. */
export const parseVehicleState = (raw: string | null | undefined): AttackVehicle | null => {
  if (!raw) return null;
  try { return JSON.parse(raw) as AttackVehicle; } catch { return null; }
};

export interface District {
  id: number;
  name: string;
  color: string;
}

export interface Road {
  id: number;
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  width: number;
  /** 1 for a City Gen 2.0 road, which joins its neighbors in one outline. */
  joined?: number;
}

export interface WaterBody {
  id: number;
  points_json: string;
  points: { x: number; z: number }[];
  map_scale_multiplier: string;
}

export interface BattleMap {
  id: number;
  location_id: number;
  designation: string;
  image_url: string;
  order_index: number;
}

export interface SavedMap {
  id: number;
  name: string;
  timestamp: string;
}

// ─── Users & Session ──────────────────────────────────────────────────────────

export interface ActiveUser {
  userName: string;
  isAdmin: boolean;
  isTemporaryAdmin: boolean;
  isNPC?: boolean;
  isActive?: boolean;
  currentBattleMapId?: number | null;
  currentFloorIndex?: number | null;
}

/** A player asking to edit a building or a bridge: one of the two numbers, and its name when they asked. */
export interface PendingRequest {
  userId: string;
  userName: string;
  locationId?: number;
  bridgeId?: number;
  locationName: string;
}

// ─── Chat & Messaging ─────────────────────────────────────────────────────────

export interface ChatMessage {
  id: number;
  sender: string;
  text: string;
  timestamp: string;
}

export interface PrivateMessage {
  id: number;
  sender: string;
  recipient: string;
  text: string;
  timestamp: string;
}

// ─── Banking ──────────────────────────────────────────────────────────────────

export interface BankData {
  username: string;
  balance: number;
  debt: number;
}

// ─── Dice ─────────────────────────────────────────────────────────────────────

export interface DiceRoll {
  userName: string;
  total: number;
  results: Record<number, number[]>;
  /** Side count per results key — set for custom dice, whose keys are names. */
  diceSides?: Record<string, number>;
  color: string;
  historyString: string;
  timestamp?: number;
}

// ─── Battle Map Session ───────────────────────────────────────────────────────

export interface BattleMapSessionData {
  locationId: number;
  currentFloorIndex: number;
  maps: BattleMap[];
}

export interface BattleMapPosition {
  x: number;
  z: number;
}

// ─── Custom Dice ──────────────────────────────────────────────────────────────

export interface CustomDieFace {
  value: string;
}

export interface CustomDie {
  /** Number for GM-authored dice; a `builtin:` string for system dice. */
  id: number | string;
  name: string;
  sides: number;
  faces: CustomDieFace[];
  /** True for system dice, which ship in code and cannot be edited or deleted; a custom system's own too (6c4a). */
  locked?: boolean;
  /** A custom system's die drawn in the danger color (a bad die). */
  color?: 'danger';
}

// ─── UI State ─────────────────────────────────────────────────────────────────

export type AnimState = 'none' | 'appearing' | 'fading';

export type ViewMode =
  | 'list'
  | 'editor'
  | 'bridge_editor'
  | 'generator'
  | 'district'
  | 'join'
  | 'draw_roads'
  | 'purge_roads'
  | 'draw_water'
  | 'city_gen'
  | 'battle_map'
  // The signs editor has always been one of these; the type never said so, because
  // AdminPanel's props are untyped and set it as a bare string. Anything guarding on it
  // from a typed file compiled to a comparison that could never be true.
  | 'signs';

export type SidebarMenu =
  | 'none'
  | 'quick_access'
  | 'nav_controls'
  | 'system_info'
  | 'character_controls'
  | 'city_data_base'
  | 'dice_menu'
  | 'initiative_tracker';

export interface CameraTarget {
  overhead?: boolean;
  pos: [number, number, number];
  size: number;
  /** Where to look from, in place of a spot off to the side worked out from the size. */
  from?: [number, number, number];
}

export interface ConfirmDialog {
  title: string;
  message: string;
  onConfirm: () => void;
  confirmText?: string;
  isAlert?: boolean;
}

export interface RhombusState {
  active: boolean;
  name?: string;
  description?: string;
  color?: string;
  hp_max?: number;
}

export interface DragOffset {
  x: number;
  y: number;
}

// ─── Measurement ──────────────────────────────────────────────────────────────

export interface MeasurementPoint {
  x: number;
  y: number;
  z: number;
}

export interface MeasurementData {
  owner: string;
  start: MeasurementPoint;
  end: MeasurementPoint;
  color: string;
  battle_map_id: number | null;
  floor_index: number | null;
  map_scale_multiplier: number;
  view: ViewMode;
  locationId: number | null;
  isFinal: boolean;
  timestamp?: number;
}

// ─── Global Settings ──────────────────────────────────────────────────────────

export interface GlobalSetting {
  key: string;
  value: string;
}

export type GlobalSettings = Record<string, string>;

// ─── Streamer Mode ────────────────────────────────────────────────────────────

export type StreamerCameraMode = 'director' | 'mirror' | 'locked';

export interface StreamerVisibility {
  showHealthBars: boolean;
  showPlayerNames: boolean;
  showRoads: boolean;
}

export interface DirectorState {
  cameraMode: StreamerCameraMode;
  target: { pos: [number, number, number]; lookAt: [number, number, number] } | null;
  visibility: StreamerVisibility;
  sceneTitle: string;
  letterbox: boolean;
  battleMap: { locationId: number; floorIndex: number } | null;
  selectedLocationId: number | null;
  /** A picked bridge: its ids are its own, so it can share one with a building. */
  selectedBridgeId: number | null;
}

export const ALL_VISIBLE: StreamerVisibility = {
  showHealthBars: true,
  showPlayerNames: true,
  showRoads: true,
};

export const DEFAULT_DIRECTOR_STATE: DirectorState = {
  cameraMode: 'director',
  target: null,
  visibility: ALL_VISIBLE,
  sceneTitle: '',
  letterbox: false,
  battleMap: null,
  selectedLocationId: null,
  selectedBridgeId: null,
};
