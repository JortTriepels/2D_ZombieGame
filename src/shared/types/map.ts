export enum TileType {
  VOID = 0,
  FLOOR = 1,
  WALL = 2,
  DOOR_CLOSED = 3,
  DOOR_OPEN = 4,
  WINDOW = 5,
  EXTERIOR_GROUND = 6,
  LOW_COVER = 7, // Blocks movement/pathfinding; bullets fire over
}

export type ZoneId = string;

export type PerkId = 'vitality' | 'sleight' | 'trigger' | 'stride';

export type PowerUpType =
  | 'max_ammo'
  | 'insta_kill'
  | 'double_points'
  | 'nuke'
  | 'carpenter';

export type MapTheme = 'facility' | 'school';

export type FloorPattern =
  | 'concrete'
  | 'grate'
  | 'linoleum_checker'
  | 'terrazzo'
  | 'classroom_tile'
  | 'gym_hardwood'
  | 'boiler_concrete';

export interface ZoneDefinition {
  id: ZoneId;
  char: string;
  label: string;
  floorRgb: [number, number, number];
  pattern: FloorPattern;
  stencil?: { tx: number; ty: number; text?: string };
}

export type MapPropKind =
  | 'locker_row'
  | 'chalkboard'
  | 'desk'
  | 'lab_bench'
  | 'lunch_table'
  | 'gym_court'
  | 'bleachers'
  | 'boiler_unit'
  | 'reception_counter';

export interface MapProp {
  kind: MapPropKind;
  tx: number;
  ty: number;
  wTiles: number;
  hTiles: number;
  orientation?: 'horizontal' | 'vertical';
}

export interface GridCoord {
  tx: number;
  ty: number;
}

export interface Barricade {
  id: string;
  zoneId: ZoneId;
  tileX: number;
  tileY: number;
  exteriorTileX: number;
  exteriorTileY: number;
  interiorTileX: number;
  interiorTileY: number;
  spawnX: number;
  spawnY: number;
  orientation: 'horizontal' | 'vertical';
  planks: number;
  maxPlanks: number;
  repairProgress: number;
  occupiedByZombieId: number | null;
}

export interface DoorBarrier {
  id: string;
  label: string;
  cost: number;
  zoneA: ZoneId;
  zoneB: ZoneId;
  tiles: GridCoord[];
  promptX: number;
  promptY: number;
  isOpen: boolean;
}

export interface WallBuyStation {
  id: string;
  weaponId: string;
  cost: number;
  ammoCost: number;
  upgradedAmmoCost: number;
  x: number;
  y: number;
  facingAngle: number;
  zoneId: ZoneId;
}

export interface PerkMachineStation {
  id: string;
  perkId: PerkId;
  cost: number;
  x: number;
  y: number;
  facingAngle: number;
  requiresPower: boolean;
  zoneId: ZoneId;
}

export interface PowerSwitchStation {
  id: string;
  x: number;
  y: number;
  zoneId: ZoneId;
}

export interface MysteryBoxState {
  id: string;
  x: number;
  y: number;
  cost: number;
  zoneId: ZoneId;
  phase: 'idle' | 'rolling' | 'ready';
  timer: number;
  cycleAccum: number;
  displayWeaponId: string | null;
  rolledWeaponId: string | null;
  activeUserId: string | null;
}

export interface UpgradeStationState {
  id: string;
  x: number;
  y: number;
  cost: number;
  requiresPower: boolean;
  zoneId: ZoneId;
  phase: 'idle' | 'upgrading' | 'ready';
  timer: number;
  activeUserId: string | null;
  storedWeapon: {
    configId: string;
    upgraded: boolean;
    magAmmo: number;
    reserveAmmo: number;
  } | null;
}

export interface MapLight {
  x: number;
  y: number;
  radius: number;
  colorOff: string;
  colorOn: string;
  intensityOff: number;
  intensityOn: number;
}

export interface MapDefinition {
  id: string;
  name: string;
  subtitle: string;
  description: string;
  sizeTag: string;
  difficultyTag: string;
  theme: MapTheme;
  accentColor: string;
  startingZoneId: ZoneId;
  powerRoomLabel: string;
  tileSize: number;
  zones: ZoneDefinition[];
  asciiGrid: string[];
  zoneGrid: string[];
  playerSpawn: GridCoord;
  props?: MapProp[];
  doors: Array<{
    id: string;
    label: string;
    cost: number;
    zoneA: ZoneId;
    zoneB: ZoneId;
    tiles: GridCoord[];
  }>;
  barricades: Array<{
    id: string;
    zoneId: ZoneId;
    tileX: number;
    tileY: number;
    exteriorTileX: number;
    exteriorTileY: number;
    interiorTileX: number;
    interiorTileY: number;
    spawnTileX: number;
    spawnTileY: number;
    orientation: 'horizontal' | 'vertical';
  }>;
  wallBuys: Array<{
    id: string;
    weaponId: string;
    cost: number;
    tileX: number;
    tileY: number;
    facingAngle: number;
    zoneId: ZoneId;
  }>;
  perkMachines: Array<{
    id: string;
    perkId: PerkId;
    cost: number;
    tileX: number;
    tileY: number;
    facingAngle: number;
    requiresPower: boolean;
    zoneId: ZoneId;
  }>;
  powerSwitch: {
    id: string;
    tileX: number;
    tileY: number;
    zoneId: ZoneId;
  };
  mysteryBox: {
    id: string;
    tileX: number;
    tileY: number;
    cost: number;
    zoneId: ZoneId;
  };
  upgradeStation: {
    id: string;
    tileX: number;
    tileY: number;
    cost: number;
    requiresPower: boolean;
    zoneId: ZoneId;
  };
  lights: MapLight[];
}
