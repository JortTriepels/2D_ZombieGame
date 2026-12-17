export enum TileType {
  VOID = 0,
  FLOOR = 1,
  WALL = 2,
  DOOR_CLOSED = 3,
  DOOR_OPEN = 4,
  WINDOW = 5,
  EXTERIOR_GROUND = 6,
}

export type ZoneId = 'spawn' | 'hallway' | 'power_room' | 'courtyard';

export type PerkId = 'vitality' | 'sleight' | 'trigger' | 'stride';

export type PowerUpType =
  | 'max_ammo'
  | 'insta_kill'
  | 'double_points'
  | 'nuke'
  | 'carpenter';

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
  tileSize: number;
  asciiGrid: string[];
  zoneGrid: string[];
  playerSpawn: GridCoord;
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
