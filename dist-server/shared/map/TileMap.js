import { BARRICADE_MAX_PLANKS } from "../config/constants.js";
import { TileType } from "../types/map.js";
function charToTile(ch) {
    switch (ch) {
        case '.':
            return TileType.FLOOR;
        case '#':
            return TileType.WALL;
        case 'D':
            return TileType.DOOR_CLOSED;
        case 'W':
            return TileType.WINDOW;
        case 'e':
            return TileType.EXTERIOR_GROUND;
        case '_':
            return TileType.LOW_COVER;
        default:
            return TileType.VOID;
    }
}
export class TileMap {
    id;
    name;
    theme;
    startingZoneId;
    powerRoomLabel;
    tileSize;
    width;
    height;
    pixelWidth;
    pixelHeight;
    tiles;
    zones;
    zoneDefs;
    props;
    playerSpawnX;
    playerSpawnY;
    doors;
    barricades;
    barricadeById;
    wallBuys;
    perkMachines;
    powerSwitch;
    mysteryBox;
    upgradeStation;
    lights;
    constructor(def) {
        this.id = def.id;
        this.name = def.name;
        this.theme = def.theme;
        this.startingZoneId = def.startingZoneId;
        this.powerRoomLabel = def.powerRoomLabel;
        this.tileSize = def.tileSize;
        this.height = def.asciiGrid.length;
        this.width = def.asciiGrid[0].length;
        this.pixelWidth = this.width * this.tileSize;
        this.pixelHeight = this.height * this.tileSize;
        this.zoneDefs = new Map();
        const charToZoneId = new Map();
        for (const zDef of def.zones) {
            this.zoneDefs.set(zDef.id, zDef);
            charToZoneId.set(zDef.char, zDef.id);
        }
        this.props = (def.props ?? []).map((p) => ({ ...p }));
        this.tiles = new Uint8Array(this.width * this.height);
        this.zones = new Array(this.width * this.height);
        for (let y = 0; y < this.height; y++) {
            const row = def.asciiGrid[y];
            const zRow = def.zoneGrid[y];
            for (let x = 0; x < this.width; x++) {
                const idx = y * this.width + x;
                this.tiles[idx] = charToTile(row[x] ?? ' ');
                const zCh = zRow?.[x] ?? '.';
                this.zones[idx] = charToZoneId.get(zCh) ?? null;
            }
        }
        this.playerSpawnX = (def.playerSpawn.tx + 0.5) * this.tileSize;
        this.playerSpawnY = (def.playerSpawn.ty + 0.5) * this.tileSize;
        this.doors = def.doors.map((d) => {
            let sumX = 0;
            let sumY = 0;
            for (const t of d.tiles) {
                sumX += (t.tx + 0.5) * this.tileSize;
                sumY += (t.ty + 0.5) * this.tileSize;
            }
            return {
                id: d.id,
                label: d.label,
                cost: d.cost,
                zoneA: d.zoneA,
                zoneB: d.zoneB,
                tiles: d.tiles.map((t) => ({ ...t })),
                promptX: sumX / d.tiles.length,
                promptY: sumY / d.tiles.length,
                isOpen: false,
            };
        });
        this.barricades = def.barricades.map((b) => ({
            id: b.id,
            zoneId: b.zoneId,
            tileX: b.tileX,
            tileY: b.tileY,
            exteriorTileX: b.exteriorTileX,
            exteriorTileY: b.exteriorTileY,
            interiorTileX: b.interiorTileX,
            interiorTileY: b.interiorTileY,
            spawnX: (b.spawnTileX + 0.5) * this.tileSize,
            spawnY: (b.spawnTileY + 0.5) * this.tileSize,
            orientation: b.orientation,
            planks: BARRICADE_MAX_PLANKS,
            maxPlanks: BARRICADE_MAX_PLANKS,
            repairProgress: 0,
            occupiedByZombieId: null,
        }));
        this.barricadeById = new Map();
        for (const b of this.barricades) {
            this.barricadeById.set(b.id, b);
        }
        this.wallBuys = def.wallBuys.map((w) => ({
            id: w.id,
            weaponId: w.weaponId,
            cost: w.cost,
            ammoCost: Math.round(w.cost * 0.5),
            upgradedAmmoCost: 4500,
            x: (w.tileX + 0.5) * this.tileSize,
            y: (w.tileY + 0.5) * this.tileSize,
            facingAngle: w.facingAngle,
            zoneId: w.zoneId,
        }));
        this.perkMachines = def.perkMachines.map((p) => ({
            id: p.id,
            perkId: p.perkId,
            cost: p.cost,
            x: (p.tileX + 0.5) * this.tileSize,
            y: (p.tileY + 0.5) * this.tileSize,
            facingAngle: p.facingAngle,
            requiresPower: p.requiresPower,
            zoneId: p.zoneId,
        }));
        this.powerSwitch = {
            id: def.powerSwitch.id,
            x: (def.powerSwitch.tileX + 0.5) * this.tileSize,
            y: (def.powerSwitch.tileY + 0.5) * this.tileSize,
            zoneId: def.powerSwitch.zoneId,
        };
        this.mysteryBox = {
            id: def.mysteryBox.id,
            x: (def.mysteryBox.tileX + 0.5) * this.tileSize,
            y: (def.mysteryBox.tileY + 0.5) * this.tileSize,
            cost: def.mysteryBox.cost,
            zoneId: def.mysteryBox.zoneId,
            phase: 'idle',
            timer: 0,
            cycleAccum: 0,
            displayWeaponId: null,
            rolledWeaponId: null,
            activeUserId: null,
        };
        this.upgradeStation = {
            id: def.upgradeStation.id,
            x: (def.upgradeStation.tileX + 0.5) * this.tileSize,
            y: (def.upgradeStation.tileY + 0.5) * this.tileSize,
            cost: def.upgradeStation.cost,
            requiresPower: def.upgradeStation.requiresPower,
            zoneId: def.upgradeStation.zoneId,
            phase: 'idle',
            timer: 0,
            activeUserId: null,
            storedWeapon: null,
        };
        this.lights = def.lights.map((l) => ({ ...l }));
    }
    inBounds(tx, ty) {
        return tx >= 0 && ty >= 0 && tx < this.width && ty < this.height;
    }
    getTile(tx, ty) {
        if (!this.inBounds(tx, ty))
            return TileType.WALL;
        return this.tiles[ty * this.width + tx];
    }
    setTile(tx, ty, tile) {
        if (!this.inBounds(tx, ty))
            return;
        this.tiles[ty * this.width + tx] = tile;
    }
    getZoneAtTile(tx, ty) {
        if (!this.inBounds(tx, ty))
            return null;
        return this.zones[ty * this.width + tx];
    }
    getZoneDefinition(zoneId) {
        return this.zoneDefs.get(zoneId);
    }
    getZoneLabel(zoneId) {
        if (!zoneId)
            return this.name.toUpperCase();
        return this.zoneDefs.get(zoneId)?.label ?? zoneId.toUpperCase();
    }
    worldToTile(wx, wy) {
        return {
            tx: Math.floor(wx / this.tileSize),
            ty: Math.floor(wy / this.tileSize),
        };
    }
    tileCenterX(tx) {
        return (tx + 0.5) * this.tileSize;
    }
    tileCenterY(ty) {
        return (ty + 0.5) * this.tileSize;
    }
    isInteriorWalkable(tx, ty) {
        const t = this.getTile(tx, ty);
        return t === TileType.FLOOR || t === TileType.DOOR_OPEN;
    }
    isSolidForPlayer(tx, ty) {
        return !this.isInteriorWalkable(tx, ty);
    }
    isSolidForInteriorZombie(tx, ty) {
        return !this.isInteriorWalkable(tx, ty);
    }
    isSolidForBullet(tx, ty) {
        const t = this.getTile(tx, ty);
        // Bullets shoot through barricaded windows AND over waist-high LOW_COVER desks/tables
        return t === TileType.WALL || t === TileType.DOOR_CLOSED || t === TileType.VOID;
    }
    openDoor(door) {
        if (door.isOpen)
            return;
        door.isOpen = true;
        for (const coord of door.tiles) {
            this.setTile(coord.tx, coord.ty, TileType.DOOR_OPEN);
        }
    }
    hasLineOfSight(x1, y1, x2, y2, blockWindows = true) {
        const dx = x2 - x1;
        const dy = y2 - y1;
        const distance = Math.hypot(dx, dy);
        if (distance < 1)
            return true;
        const step = this.tileSize * 0.25;
        const steps = Math.ceil(distance / step);
        const inv = 1 / steps;
        for (let i = 1; i < steps; i++) {
            const px = x1 + dx * (i * inv);
            const py = y1 + dy * (i * inv);
            const tx = Math.floor(px / this.tileSize);
            const ty = Math.floor(py / this.tileSize);
            const t = this.getTile(tx, ty);
            // LOW_COVER blocks walking LOS so zombies smoothly route around desks/tables
            if (t === TileType.WALL ||
                t === TileType.DOOR_CLOSED ||
                t === TileType.VOID ||
                t === TileType.LOW_COVER) {
                return false;
            }
            if (blockWindows && (t === TileType.WINDOW || t === TileType.EXTERIOR_GROUND)) {
                return false;
            }
        }
        return true;
    }
}
//# sourceMappingURL=TileMap.js.map