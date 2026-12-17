import { TILE_SIZE } from "../constants.js";
const W = 52;
const H = 36;
function buildSchoolAsciiGrid() {
    const g = Array.from({ length: H }, () => Array(W).fill('e'));
    // Interior floor footprint (x: 4..47, y: 4..31)
    for (let y = 4; y <= 31; y++) {
        for (let x = 4; x <= 47; x++) {
            g[y][x] = '.';
        }
    }
    // Outer perimeter walls (x=3, x=48, y=3, y=32)
    for (let x = 3; x <= 48; x++) {
        g[3][x] = '#';
        g[32][x] = '#';
    }
    for (let y = 3; y <= 32; y++) {
        g[y][3] = '#';
        g[y][48] = '#';
    }
    // Internal dividing walls
    // Horizontal y=14 (separates Boiler & Classrooms from Locker Hallway)
    for (let x = 3; x <= 32; x++)
        g[14][x] = '#';
    // Horizontal y=21 (separates Locker Hallway & Gymnasium from Entrance & Cafeteria)
    for (let x = 3; x <= 48; x++)
        g[21][x] = '#';
    // Vertical x=15 (separates Boiler Room from Classrooms)
    for (let y = 3; y <= 14; y++)
        g[y][15] = '#';
    // Vertical x=32 (separates Classrooms & Locker Hallway from Gymnasium)
    for (let y = 3; y <= 21; y++)
        g[y][32] = '#';
    // Vertical x=26 (separates Front Entrance from Cafeteria)
    for (let y = 21; y <= 32; y++)
        g[y][26] = '#';
    // Partial classroom partition wall between History Room & Science Lab (open archway y=9..13)
    for (let y = 4; y <= 8; y++)
        g[y][23] = '#';
    // Solid boiler machinery block inside Boiler Room
    g[6][8] = '#';
    g[6][9] = '#';
    g[7][8] = '#';
    g[7][9] = '#';
    // Low-cover furniture ('_' — blocks movement/pathfinding, bullets shoot over!)
    // Front Entrance reception desk
    g[24][12] = '_';
    g[24][13] = '_';
    g[24][14] = '_';
    g[24][15] = '_';
    // History Classroom wooden desks
    g[7][18] = '_';
    g[7][20] = '_';
    g[10][18] = '_';
    g[10][20] = '_';
    // Science Lab workbenches
    g[7][26] = '_';
    g[7][27] = '_';
    g[10][26] = '_';
    g[10][27] = '_';
    // Cafeteria long lunch tables
    for (let x = 31; x <= 33; x++) {
        g[25][x] = '_';
        g[28][x] = '_';
    }
    for (let x = 41; x <= 43; x++) {
        g[25][x] = '_';
        g[28][x] = '_';
    }
    // Doors (7 double-wide unlockable barriers)
    const doorTiles = [
        // Entrance -> Locker Hallway
        [14, 21], [15, 21],
        // Entrance -> Cafeteria
        [26, 26], [26, 27],
        // Locker Hallway -> Boiler Room
        [8, 14], [9, 14],
        // Locker Hallway -> Classrooms
        [21, 14], [22, 14],
        // Boiler Room -> Classrooms
        [15, 9], [15, 10],
        // Locker Hallway -> Gymnasium
        [32, 17], [32, 18],
        // Cafeteria -> Gymnasium
        [39, 21], [40, 21],
    ];
    for (const [tx, ty] of doorTiles) {
        g[ty][tx] = 'D';
    }
    // Barricaded exterior windows (14)
    const windowTiles = [
        // Entrance (3)
        [3, 27], [10, 32], [20, 32],
        // Locker Hallway (2)
        [3, 17], [3, 19],
        // Boiler Room (2)
        [3, 8], [9, 3],
        // Classrooms (2)
        [19, 3], [28, 3],
        // Cafeteria (2)
        [36, 32], [48, 27],
        // Gymnasium (3)
        [40, 3], [48, 8], [48, 15],
    ];
    for (const [tx, ty] of windowTiles) {
        g[ty][tx] = 'W';
    }
    return g.map((row) => row.join(''));
}
function buildSchoolZoneGrid() {
    const rows = [];
    for (let y = 0; y < H; y++) {
        let row = '';
        for (let x = 0; x < W; x++) {
            if (x < 3 || x > 48 || y < 3 || y > 32) {
                row += '.';
            }
            else if (x <= 15 && y <= 14) {
                row += 'B'; // Boiler Room
            }
            else if (x > 15 && x <= 32 && y <= 14) {
                row += 'C'; // Classrooms / Science Lab
            }
            else if (x <= 32 && y > 14 && y <= 21) {
                row += 'H'; // Main Locker Hallway
            }
            else if (x > 32 && y <= 21) {
                row += 'G'; // Gymnasium
            }
            else if (x <= 26 && y > 21) {
                row += 'E'; // Front Entrance (Spawn)
            }
            else {
                row += 'F'; // Cafeteria
            }
        }
        rows.push(row);
    }
    return rows;
}
function tileCenter(tx, ty) {
    return { x: (tx + 0.5) * TILE_SIZE, y: (ty + 0.5) * TILE_SIZE };
}
export const SCHOOL_MAP = {
    id: 'school',
    name: 'Oakridge High School',
    subtitle: 'ABANDONED ACADEMIC CAMPUS',
    description: 'A sprawling 6-zone campus contrasting tight locker corridors and low-cover classrooms against a massive hardwood gymnasium kiting court.',
    sizeTag: 'LARGE · 6 ZONES',
    difficultyTag: 'TACTICAL',
    theme: 'school',
    accentColor: '#f59f00',
    startingZoneId: 'entrance',
    powerRoomLabel: 'Boiler Room',
    tileSize: TILE_SIZE,
    zones: [
        {
            id: 'entrance',
            char: 'E',
            label: 'FRONT ENTRANCE',
            floorRgb: [72, 68, 60],
            pattern: 'terrazzo',
            stencil: { tx: 14.5, ty: 29.2, text: 'FRONT LOBBY' },
        },
        {
            id: 'locker_hall',
            char: 'H',
            label: 'LOCKER HALLWAY',
            floorRgb: [64, 72, 76],
            pattern: 'linoleum_checker',
            stencil: { tx: 18, ty: 18, text: 'MAIN HALLWAY' },
        },
        {
            id: 'classrooms',
            char: 'C',
            label: 'CLASSROOMS & LAB',
            floorRgb: [68, 70, 62],
            pattern: 'classroom_tile',
            stencil: { tx: 27.5, ty: 12.2, text: 'SCIENCE LAB' },
        },
        {
            id: 'boiler_room',
            char: 'B',
            label: 'BOILER ROOM',
            floorRgb: [46, 48, 52],
            pattern: 'boiler_concrete',
            stencil: { tx: 9.5, ty: 12.2, text: 'BOILER ROOM' },
        },
        {
            id: 'cafeteria',
            char: 'F',
            label: 'CAFETERIA',
            floorRgb: [76, 66, 60],
            pattern: 'linoleum_checker',
            stencil: { tx: 37, ty: 30, text: 'CAFETERIA' },
        },
        {
            id: 'gymnasium',
            char: 'G',
            label: 'GYMNASIUM',
            floorRgb: [122, 88, 52],
            pattern: 'gym_hardwood',
            stencil: { tx: 40.5, ty: 12.5, text: 'GYMNASIUM' },
        },
    ],
    asciiGrid: buildSchoolAsciiGrid(),
    zoneGrid: buildSchoolZoneGrid(),
    playerSpawn: { tx: 14, ty: 27 },
    props: [
        // Locker rows flush along the Main Locker Hallway walls
        { kind: 'locker_row', tx: 4, ty: 15, wTiles: 4, hTiles: 1, orientation: 'horizontal' },
        { kind: 'locker_row', tx: 10, ty: 15, wTiles: 10, hTiles: 1, orientation: 'horizontal' },
        { kind: 'locker_row', tx: 5, ty: 20, wTiles: 8, hTiles: 1, orientation: 'horizontal' },
        { kind: 'locker_row', tx: 17, ty: 20, wTiles: 13, hTiles: 1, orientation: 'horizontal' },
        // Classroom chalkboards mounted on north wall
        { kind: 'chalkboard', tx: 16, ty: 4, wTiles: 3, hTiles: 1, orientation: 'horizontal' },
        { kind: 'chalkboard', tx: 24, ty: 4, wTiles: 4, hTiles: 1, orientation: 'horizontal' },
        // Gymnasium basketball court markings & bleachers
        { kind: 'gym_court', tx: 34, ty: 6, wTiles: 12, hTiles: 13 },
        { kind: 'bleachers', tx: 33, ty: 4, wTiles: 6, hTiles: 1, orientation: 'horizontal' },
        // Reception desk visual detail over low-cover tiles
        { kind: 'reception_counter', tx: 12, ty: 24, wTiles: 4, hTiles: 1, orientation: 'horizontal' },
        // Boiler tanks over solid boiler block
        { kind: 'boiler_unit', tx: 8, ty: 6, wTiles: 2, hTiles: 2 },
    ],
    doors: [
        {
            id: 'door_ent_hall',
            label: 'Main Hallway Double Doors',
            cost: 750,
            zoneA: 'entrance',
            zoneB: 'locker_hall',
            tiles: [
                { tx: 14, ty: 21 },
                { tx: 15, ty: 21 },
            ],
        },
        {
            id: 'door_ent_cafe',
            label: 'Cafeteria Wing Doors',
            cost: 1000,
            zoneA: 'entrance',
            zoneB: 'cafeteria',
            tiles: [
                { tx: 26, ty: 26 },
                { tx: 26, ty: 27 },
            ],
        },
        {
            id: 'door_hall_class',
            label: 'Classroom Corridor',
            cost: 750,
            zoneA: 'locker_hall',
            zoneB: 'classrooms',
            tiles: [
                { tx: 21, ty: 14 },
                { tx: 22, ty: 14 },
            ],
        },
        {
            id: 'door_hall_boiler',
            label: 'Boiler Room Steel Door',
            cost: 1000,
            zoneA: 'locker_hall',
            zoneB: 'boiler_room',
            tiles: [
                { tx: 8, ty: 14 },
                { tx: 9, ty: 14 },
            ],
        },
        {
            id: 'door_boiler_class',
            label: 'Maintenance Pass-Through',
            cost: 1000,
            zoneA: 'boiler_room',
            zoneB: 'classrooms',
            tiles: [
                { tx: 15, ty: 9 },
                { tx: 15, ty: 10 },
            ],
        },
        {
            id: 'door_hall_gym',
            label: 'Gymnasium Double Doors',
            cost: 1250,
            zoneA: 'locker_hall',
            zoneB: 'gymnasium',
            tiles: [
                { tx: 32, ty: 17 },
                { tx: 32, ty: 18 },
            ],
        },
        {
            id: 'door_cafe_gym',
            label: 'Gym Rear Shutter',
            cost: 1250,
            zoneA: 'cafeteria',
            zoneB: 'gymnasium',
            tiles: [
                { tx: 39, ty: 21 },
                { tx: 40, ty: 21 },
            ],
        },
    ],
    barricades: [
        // Front Entrance (3)
        {
            id: 's_win_ent_w',
            zoneId: 'entrance',
            tileX: 3,
            tileY: 27,
            exteriorTileX: 2,
            exteriorTileY: 27,
            interiorTileX: 4,
            interiorTileY: 27,
            spawnTileX: 0,
            spawnTileY: 27,
            orientation: 'vertical',
        },
        {
            id: 's_win_ent_s1',
            zoneId: 'entrance',
            tileX: 10,
            tileY: 32,
            exteriorTileX: 10,
            exteriorTileY: 33,
            interiorTileX: 10,
            interiorTileY: 31,
            spawnTileX: 10,
            spawnTileY: 35,
            orientation: 'horizontal',
        },
        {
            id: 's_win_ent_s2',
            zoneId: 'entrance',
            tileX: 20,
            tileY: 32,
            exteriorTileX: 20,
            exteriorTileY: 33,
            interiorTileX: 20,
            interiorTileY: 31,
            spawnTileX: 20,
            spawnTileY: 35,
            orientation: 'horizontal',
        },
        // Main Locker Hallway (2)
        {
            id: 's_win_hall_w1',
            zoneId: 'locker_hall',
            tileX: 3,
            tileY: 17,
            exteriorTileX: 2,
            exteriorTileY: 17,
            interiorTileX: 4,
            interiorTileY: 17,
            spawnTileX: 0,
            spawnTileY: 17,
            orientation: 'vertical',
        },
        {
            id: 's_win_hall_w2',
            zoneId: 'locker_hall',
            tileX: 3,
            tileY: 19,
            exteriorTileX: 2,
            exteriorTileY: 19,
            interiorTileX: 4,
            interiorTileY: 19,
            spawnTileX: 0,
            spawnTileY: 19,
            orientation: 'vertical',
        },
        // Boiler Room (2)
        {
            id: 's_win_boil_w',
            zoneId: 'boiler_room',
            tileX: 3,
            tileY: 8,
            exteriorTileX: 2,
            exteriorTileY: 8,
            interiorTileX: 4,
            interiorTileY: 8,
            spawnTileX: 0,
            spawnTileY: 8,
            orientation: 'vertical',
        },
        {
            id: 's_win_boil_n',
            zoneId: 'boiler_room',
            tileX: 9,
            tileY: 3,
            exteriorTileX: 9,
            exteriorTileY: 2,
            interiorTileX: 9,
            interiorTileY: 4,
            spawnTileX: 9,
            spawnTileY: 0,
            orientation: 'horizontal',
        },
        // Classrooms & Science Lab (2)
        {
            id: 's_win_cls_n1',
            zoneId: 'classrooms',
            tileX: 19,
            tileY: 3,
            exteriorTileX: 19,
            exteriorTileY: 2,
            interiorTileX: 19,
            interiorTileY: 4,
            spawnTileX: 19,
            spawnTileY: 0,
            orientation: 'horizontal',
        },
        {
            id: 's_win_cls_n2',
            zoneId: 'classrooms',
            tileX: 28,
            tileY: 3,
            exteriorTileX: 28,
            exteriorTileY: 2,
            interiorTileX: 28,
            interiorTileY: 4,
            spawnTileX: 28,
            spawnTileY: 0,
            orientation: 'horizontal',
        },
        // Cafeteria (2)
        {
            id: 's_win_cafe_s',
            zoneId: 'cafeteria',
            tileX: 36,
            tileY: 32,
            exteriorTileX: 36,
            exteriorTileY: 33,
            interiorTileX: 36,
            interiorTileY: 31,
            spawnTileX: 36,
            spawnTileY: 35,
            orientation: 'horizontal',
        },
        {
            id: 's_win_cafe_e',
            zoneId: 'cafeteria',
            tileX: 48,
            tileY: 27,
            exteriorTileX: 49,
            exteriorTileY: 27,
            interiorTileX: 47,
            interiorTileY: 27,
            spawnTileX: 51,
            spawnTileY: 27,
            orientation: 'vertical',
        },
        // Gymnasium (3)
        {
            id: 's_win_gym_n',
            zoneId: 'gymnasium',
            tileX: 40,
            tileY: 3,
            exteriorTileX: 40,
            exteriorTileY: 2,
            interiorTileX: 40,
            interiorTileY: 4,
            spawnTileX: 40,
            spawnTileY: 0,
            orientation: 'horizontal',
        },
        {
            id: 's_win_gym_e1',
            zoneId: 'gymnasium',
            tileX: 48,
            tileY: 8,
            exteriorTileX: 49,
            exteriorTileY: 8,
            interiorTileX: 47,
            interiorTileY: 8,
            spawnTileX: 51,
            spawnTileY: 8,
            orientation: 'vertical',
        },
        {
            id: 's_win_gym_e2',
            zoneId: 'gymnasium',
            tileX: 48,
            tileY: 15,
            exteriorTileX: 49,
            exteriorTileY: 15,
            interiorTileX: 47,
            interiorTileY: 15,
            spawnTileX: 51,
            spawnTileY: 15,
            orientation: 'vertical',
        },
    ],
    wallBuys: [
        {
            id: 's_wb_m14',
            weaponId: 'm14',
            cost: 500,
            tileX: 7,
            tileY: 22,
            facingAngle: Math.PI / 2,
            zoneId: 'entrance',
        },
        {
            id: 's_wb_shotgun',
            weaponId: 'trench_shotgun',
            cost: 500,
            tileX: 24,
            tileY: 30,
            facingAngle: Math.PI,
            zoneId: 'entrance',
        },
        {
            id: 's_wb_mp5',
            weaponId: 'mp5',
            cost: 1000,
            tileX: 27,
            tileY: 15,
            facingAngle: Math.PI / 2,
            zoneId: 'locker_hall',
        },
        {
            id: 's_wb_b93',
            weaponId: 'b93_auto',
            cost: 1000,
            tileX: 31,
            tileY: 6,
            facingAngle: Math.PI,
            zoneId: 'classrooms',
        },
        {
            id: 's_wb_stg44',
            weaponId: 'stg44',
            cost: 1500,
            tileX: 46,
            tileY: 23,
            facingAngle: Math.PI,
            zoneId: 'cafeteria',
        },
        {
            id: 's_wb_m16a4',
            weaponId: 'm16a4',
            cost: 1250,
            tileX: 33,
            tileY: 11,
            facingAngle: 0,
            zoneId: 'gymnasium',
        },
    ],
    perkMachines: [
        {
            id: 's_perk_vitality',
            perkId: 'vitality',
            cost: 2500,
            tileX: 13,
            tileY: 5,
            facingAngle: Math.PI,
            requiresPower: true,
            zoneId: 'boiler_room',
        },
        {
            id: 's_perk_sleight',
            perkId: 'sleight',
            cost: 3000,
            tileX: 16,
            tileY: 12,
            facingAngle: 0,
            requiresPower: true,
            zoneId: 'classrooms',
        },
        {
            id: 's_perk_trigger',
            perkId: 'trigger',
            cost: 2000,
            tileX: 28,
            tileY: 22,
            facingAngle: Math.PI / 2,
            requiresPower: true,
            zoneId: 'cafeteria',
        },
        {
            id: 's_perk_stride',
            perkId: 'stride',
            cost: 2000,
            tileX: 34,
            tileY: 19,
            facingAngle: 0,
            requiresPower: true,
            zoneId: 'gymnasium',
        },
    ],
    powerSwitch: {
        id: 's_power_switch',
        tileX: 5,
        tileY: 4,
        zoneId: 'boiler_room',
    },
    mysteryBox: {
        id: 's_mystery_box',
        tileX: 29,
        tileY: 12,
        cost: 950,
        zoneId: 'classrooms',
    },
    upgradeStation: {
        id: 's_upgrade_station',
        tileX: 45,
        tileY: 5,
        cost: 5000,
        requiresPower: true,
        zoneId: 'gymnasium',
    },
    lights: [
        // Front Entrance
        {
            ...tileCenter(14, 27),
            radius: 290,
            colorOff: 'rgba(255, 175, 88, 1)',
            colorOn: 'rgba(240, 246, 255, 1)',
            intensityOff: 0.46,
            intensityOn: 0.9,
        },
        // Main Locker Hallway (2 ceiling tubes)
        {
            ...tileCenter(11, 17.5),
            radius: 260,
            colorOff: 'rgba(255, 145, 72, 1)',
            colorOn: 'rgba(235, 245, 255, 1)',
            intensityOff: 0.34,
            intensityOn: 0.88,
        },
        {
            ...tileCenter(24, 17.5),
            radius: 260,
            colorOff: 'rgba(255, 145, 72, 1)',
            colorOn: 'rgba(235, 245, 255, 1)',
            intensityOff: 0.34,
            intensityOn: 0.88,
        },
        // Boiler Room
        {
            ...tileCenter(9, 9),
            radius: 240,
            colorOff: 'rgba(255, 92, 60, 1)',
            colorOn: 'rgba(220, 238, 255, 1)',
            intensityOff: 0.38,
            intensityOn: 0.85,
        },
        // Classrooms & Science Lab
        {
            ...tileCenter(23, 8.5),
            radius: 300,
            colorOff: 'rgba(255, 165, 82, 1)',
            colorOn: 'rgba(240, 248, 255, 1)',
            intensityOff: 0.35,
            intensityOn: 0.88,
        },
        // Cafeteria
        {
            ...tileCenter(37, 26.5),
            radius: 320,
            colorOff: 'rgba(255, 158, 78, 1)',
            colorOn: 'rgba(242, 246, 255, 1)',
            intensityOff: 0.4,
            intensityOn: 0.9,
        },
        // Gymnasium overhead stadium lamps
        {
            ...tileCenter(40, 12),
            radius: 420,
            colorOff: 'rgba(255, 180, 96, 1)',
            colorOn: 'rgba(255, 252, 240, 1)',
            intensityOff: 0.42,
            intensityOn: 0.95,
        },
    ],
};
//# sourceMappingURL=school.js.map