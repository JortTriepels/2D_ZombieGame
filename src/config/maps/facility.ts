import { TILE_SIZE } from '../constants.ts';
import type { MapDefinition } from '../../types/map.ts';

// 44 cols (x: 0..43) x 32 rows (y: 0..31)
// Legend:
//   'e' = EXTERIOR_GROUND
//   '#' = WALL
//   '.' = FLOOR
//   'W' = WINDOW
//   'D' = DOOR_CLOSED
const ASCII_GRID: string[] = [
  //01234567890123456789012345678901234567890123
  'eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee', // 0
  'eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee', // 1
  'eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee', // 2
  'eee#########W##############W#######W#####eee', // 3  North outer wall: W at x=12, 27, 35
  'eee#.................#..................#eee', // 4
  'eee#.................#..................#eee', // 5
  'eee#....##.....##....#....###....###....#eee', // 6  Hallway & Power pillars
  'eeeW....##.....##....#....###....###....#eee', // 7  W at (3,7)
  'eee#.................#..................#eee', // 8
  'eee#.................D..................#eee', // 9  Door Hall->Power at (21,9)
  'eee#......#####......D..................Weee', // 10 Door Hall->Power at (21,10), W at (40,10)
  'eee#.................#....###....###....#eee', // 11
  'eeeW.................#....###....###....#eee', // 12 W at (3,12)
  'eee#.................#..................#eee', // 13
  'eee#.................#..................#eee', // 14
  'eee#.................#..................#eee', // 15
  'eee#########DD#################DD########eee', // 16 Mid horizontal wall: Doors (11,16)(12,16) & (30,16)(31,16)
  'eee#.................#..................#eee', // 17
  'eee#.................#..................#eee', // 18
  'eee#.................#..................#eee', // 19
  'eee#....##.....##....#......######......Weee', // 20 Spawn pillars, Courtyard center island, W at (40,20)
  'eee#....##.....##....D......######......#eee', // 21 Door Spawn->Court at (21,21)
  'eeeW.................D......######......#eee', // 22 W at (3,22), Door Spawn->Court at (21,22)
  'eee#.................#..................#eee', // 23
  'eee#.................#..................#eee', // 24
  'eee#.................#..................Weee', // 25 W at (40,25)
  'eee#.................#..................#eee', // 26
  'eee#.................#..................#eee', // 27
  'eee#####W#######W##############W#########eee', // 28 South outer wall: W at x=8, 16, 31
  'eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee', // 29
  'eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee', // 30
  'eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee', // 31
];

// Zone lookup grid (same dimensions):
// 'S' = spawn, 'H' = hallway, 'P' = power_room, 'C' = courtyard, '.' = exterior/shared
const ZONE_GRID: string[] = Array.from({ length: 32 }, (_, y) => {
  let row = '';
  for (let x = 0; x < 44; x++) {
    if (x < 3 || x > 40 || y < 3 || y > 28) {
      row += '.';
    } else if (x <= 21 && y >= 16) {
      row += 'S';
    } else if (x <= 21 && y < 16) {
      row += 'H';
    } else if (x > 21 && y < 16) {
      row += 'P';
    } else {
      row += 'C';
    }
  }
  return row;
});

function tileCenter(tx: number, ty: number): { x: number; y: number } {
  return { x: (tx + 0.5) * TILE_SIZE, y: (ty + 0.5) * TILE_SIZE };
}

export const FACILITY_MAP: MapDefinition = {
  id: 'facility',
  name: 'Sector 9 Facility',
  tileSize: TILE_SIZE,
  asciiGrid: ASCII_GRID,
  zoneGrid: ZONE_GRID,
  playerSpawn: { tx: 12, ty: 22 },
  doors: [
    {
      id: 'door_spawn_hall',
      label: 'North Hallway Door',
      cost: 750,
      zoneA: 'spawn',
      zoneB: 'hallway',
      tiles: [
        { tx: 11, ty: 16 },
        { tx: 12, ty: 16 },
      ],
    },
    {
      id: 'door_spawn_court',
      label: 'Courtyard Gate',
      cost: 1000,
      zoneA: 'spawn',
      zoneB: 'courtyard',
      tiles: [
        { tx: 21, ty: 21 },
        { tx: 21, ty: 22 },
      ],
    },
    {
      id: 'door_hall_power',
      label: 'Power Room Bulkhead',
      cost: 1000,
      zoneA: 'hallway',
      zoneB: 'power_room',
      tiles: [
        { tx: 21, ty: 9 },
        { tx: 21, ty: 10 },
      ],
    },
    {
      id: 'door_power_court',
      label: 'Generator Yard Shutter',
      cost: 1250,
      zoneA: 'power_room',
      zoneB: 'courtyard',
      tiles: [
        { tx: 30, ty: 16 },
        { tx: 31, ty: 16 },
      ],
    },
  ],
  barricades: [
    // Spawn Lobby (3)
    {
      id: 'win_spawn_w',
      zoneId: 'spawn',
      tileX: 3,
      tileY: 22,
      exteriorTileX: 2,
      exteriorTileY: 22,
      interiorTileX: 4,
      interiorTileY: 22,
      spawnTileX: 0,
      spawnTileY: 22,
      orientation: 'vertical',
    },
    {
      id: 'win_spawn_s1',
      zoneId: 'spawn',
      tileX: 8,
      tileY: 28,
      exteriorTileX: 8,
      exteriorTileY: 29,
      interiorTileX: 8,
      interiorTileY: 27,
      spawnTileX: 8,
      spawnTileY: 31,
      orientation: 'horizontal',
    },
    {
      id: 'win_spawn_s2',
      zoneId: 'spawn',
      tileX: 16,
      tileY: 28,
      exteriorTileX: 16,
      exteriorTileY: 29,
      interiorTileX: 16,
      interiorTileY: 27,
      spawnTileX: 16,
      spawnTileY: 31,
      orientation: 'horizontal',
    },
    // Hallway (3)
    {
      id: 'win_hall_w1',
      zoneId: 'hallway',
      tileX: 3,
      tileY: 12,
      exteriorTileX: 2,
      exteriorTileY: 12,
      interiorTileX: 4,
      interiorTileY: 12,
      spawnTileX: 0,
      spawnTileY: 12,
      orientation: 'vertical',
    },
    {
      id: 'win_hall_w2',
      zoneId: 'hallway',
      tileX: 3,
      tileY: 7,
      exteriorTileX: 2,
      exteriorTileY: 7,
      interiorTileX: 4,
      interiorTileY: 7,
      spawnTileX: 0,
      spawnTileY: 7,
      orientation: 'vertical',
    },
    {
      id: 'win_hall_n',
      zoneId: 'hallway',
      tileX: 12,
      tileY: 3,
      exteriorTileX: 12,
      exteriorTileY: 2,
      interiorTileX: 12,
      interiorTileY: 4,
      spawnTileX: 12,
      spawnTileY: 0,
      orientation: 'horizontal',
    },
    // Power Room (3)
    {
      id: 'win_pow_n1',
      zoneId: 'power_room',
      tileX: 27,
      tileY: 3,
      exteriorTileX: 27,
      exteriorTileY: 2,
      interiorTileX: 27,
      interiorTileY: 4,
      spawnTileX: 27,
      spawnTileY: 0,
      orientation: 'horizontal',
    },
    {
      id: 'win_pow_n2',
      zoneId: 'power_room',
      tileX: 35,
      tileY: 3,
      exteriorTileX: 35,
      exteriorTileY: 2,
      interiorTileX: 35,
      interiorTileY: 4,
      spawnTileX: 35,
      spawnTileY: 0,
      orientation: 'horizontal',
    },
    {
      id: 'win_pow_e',
      zoneId: 'power_room',
      tileX: 40,
      tileY: 10,
      exteriorTileX: 41,
      exteriorTileY: 10,
      interiorTileX: 39,
      interiorTileY: 10,
      spawnTileX: 43,
      spawnTileY: 10,
      orientation: 'vertical',
    },
    // Courtyard (3)
    {
      id: 'win_court_e1',
      zoneId: 'courtyard',
      tileX: 40,
      tileY: 20,
      exteriorTileX: 41,
      exteriorTileY: 20,
      interiorTileX: 39,
      interiorTileY: 20,
      spawnTileX: 43,
      spawnTileY: 20,
      orientation: 'vertical',
    },
    {
      id: 'win_court_e2',
      zoneId: 'courtyard',
      tileX: 40,
      tileY: 25,
      exteriorTileX: 41,
      exteriorTileY: 25,
      interiorTileX: 39,
      interiorTileY: 25,
      spawnTileX: 43,
      spawnTileY: 25,
      orientation: 'vertical',
    },
    {
      id: 'win_court_s',
      zoneId: 'courtyard',
      tileX: 31,
      tileY: 28,
      exteriorTileX: 31,
      exteriorTileY: 29,
      interiorTileX: 31,
      interiorTileY: 27,
      spawnTileX: 31,
      spawnTileY: 31,
      orientation: 'horizontal',
    },
  ],
  wallBuys: [
    {
      id: 'wb_m14',
      weaponId: 'm14',
      cost: 500,
      tileX: 6,
      tileY: 17,
      facingAngle: Math.PI / 2,
      zoneId: 'spawn',
    },
    {
      id: 'wb_shotgun',
      weaponId: 'trench_shotgun',
      cost: 500,
      tileX: 20,
      tileY: 25,
      facingAngle: Math.PI,
      zoneId: 'spawn',
    },
    {
      id: 'wb_mp5',
      weaponId: 'mp5',
      cost: 1000,
      tileX: 17,
      tileY: 15,
      facingAngle: -Math.PI / 2,
      zoneId: 'hallway',
    },
    {
      id: 'wb_stg44',
      weaponId: 'stg44',
      cost: 1500,
      tileX: 24,
      tileY: 4,
      facingAngle: Math.PI / 2,
      zoneId: 'power_room',
    },
  ],
  perkMachines: [
    {
      id: 'perk_sleight',
      perkId: 'sleight',
      cost: 3000,
      tileX: 5,
      tileY: 4,
      facingAngle: Math.PI / 2,
      requiresPower: true,
      zoneId: 'hallway',
    },
    {
      id: 'perk_vitality',
      perkId: 'vitality',
      cost: 2500,
      tileX: 39,
      tileY: 5,
      facingAngle: Math.PI,
      requiresPower: true,
      zoneId: 'power_room',
    },
    {
      id: 'perk_trigger',
      perkId: 'trigger',
      cost: 2000,
      tileX: 23,
      tileY: 17,
      facingAngle: Math.PI / 2,
      requiresPower: true,
      zoneId: 'courtyard',
    },
    {
      id: 'perk_stride',
      perkId: 'stride',
      cost: 2000,
      tileX: 39,
      tileY: 17,
      facingAngle: Math.PI,
      requiresPower: true,
      zoneId: 'courtyard',
    },
  ],
  powerSwitch: {
    id: 'power_switch',
    tileX: 31,
    tileY: 4,
    zoneId: 'power_room',
  },
  mysteryBox: {
    id: 'mystery_box',
    tileX: 25,
    tileY: 26,
    cost: 950,
    zoneId: 'courtyard',
  },
  upgradeStation: {
    id: 'upgrade_station',
    tileX: 37,
    tileY: 27,
    cost: 5000,
    requiresPower: true,
    zoneId: 'courtyard',
  },
  lights: [
    // Spawn Lobby
    {
      ...tileCenter(12, 22),
      radius: 280,
      colorOff: 'rgba(255, 162, 74, 1)',
      colorOn: 'rgba(218, 232, 255, 1)',
      intensityOff: 0.48,
      intensityOn: 0.85,
    },
    {
      ...tileCenter(7, 19),
      radius: 190,
      colorOff: 'rgba(255, 130, 60, 1)',
      colorOn: 'rgba(205, 225, 255, 1)',
      intensityOff: 0.35,
      intensityOn: 0.72,
    },
    // Hallway
    {
      ...tileCenter(12, 10),
      radius: 260,
      colorOff: 'rgba(255, 120, 50, 1)',
      colorOn: 'rgba(210, 235, 255, 1)',
      intensityOff: 0.32,
      intensityOn: 0.8,
    },
    // Power Room
    {
      ...tileCenter(31, 9),
      radius: 310,
      colorOff: 'rgba(255, 92, 62, 1)',
      colorOn: 'rgba(185, 238, 255, 1)',
      intensityOff: 0.42,
      intensityOn: 0.9,
    },
    // Courtyard
    {
      ...tileCenter(30, 22),
      radius: 340,
      colorOff: 'rgba(140, 170, 225, 1)',
      colorOn: 'rgba(210, 230, 255, 1)',
      intensityOff: 0.45,
      intensityOn: 0.88,
    },
  ],
};
