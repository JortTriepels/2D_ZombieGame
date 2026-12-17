import { describe, expect, it } from 'vitest';
import { FIXED_DT, PLAYER_RADIUS } from '../src/config/constants.ts';
import { MAP_REGISTRY, getMapById } from '../src/config/maps/index.ts';
import { SCHOOL_MAP } from '../src/config/maps/school.ts';
import type { InputSnapshot } from '../src/core/InputManager.ts';
import { moveCircleWithTileCollision, raycastBulletWall } from '../src/map/Collision.ts';
import { FlowField } from '../src/map/FlowField.ts';
import { TileMap } from '../src/map/TileMap.ts';
import { GameWorld } from '../src/sim/GameWorld.ts';
import { TileType } from '../src/types/map.ts';

function makeInput(overrides: Partial<InputSnapshot> = {}): InputSnapshot {
  return {
    moveX: 0,
    moveY: 0,
    mouseScreenX: 0,
    mouseScreenY: 0,
    mouseWorldX: 0,
    mouseWorldY: 0,
    fireHeld: false,
    fireJustPressed: false,
    reloadJustPressed: false,
    swapJustPressed: false,
    meleeJustPressed: false,
    sprintHeld: false,
    interactHeld: false,
    interactJustPressed: false,
    pauseJustPressed: false,
    toggleLightingJustPressed: false,
    ...overrides,
  };
}

describe('MapRegistry & Oakridge High School Map', () => {
  it('registers both Sector 9 Facility and Oakridge High School cleanly', () => {
    expect(MAP_REGISTRY.length).toBeGreaterThanOrEqual(2);
    expect(getMapById('facility').id).toBe('facility');
    expect(getMapById('school').id).toBe('school');
  });

  it('has valid tile geometry, barricades, and full 6-zone FlowField connectivity once doors open', () => {
    const map = new TileMap(SCHOOL_MAP);
    expect(map.width).toBe(52);
    expect(map.height).toBe(36);
    expect(map.zoneDefs.size).toBe(6);
    expect(map.barricades.length).toBe(14);

    // Every barricade must sit on a WINDOW tile with valid exterior & interior walkable tiles
    for (const b of map.barricades) {
      expect(map.getTile(b.tileX, b.tileY)).toBe(TileType.WINDOW);
      expect(map.getTile(b.exteriorTileX, b.exteriorTileY)).toBe(TileType.EXTERIOR_GROUND);
      expect(map.isInteriorWalkable(b.interiorTileX, b.interiorTileY)).toBe(true);
    }

    // Open all 7 doors and verify every zone (Boiler, Classrooms, Hallway, Cafeteria, Gym) reaches Spawn
    for (const d of map.doors) map.openDoor(d);
    const ff = new FlowField(map.width, map.height);
    ff.compute(map, SCHOOL_MAP.playerSpawn.tx, SCHOOL_MAP.playerSpawn.ty);

    // Check key landmarks in each zone are reachable
    const landmarks = [
      SCHOOL_MAP.powerSwitch, // Boiler Room
      SCHOOL_MAP.mysteryBox, // Classrooms / Science Lab
      SCHOOL_MAP.upgradeStation, // Gymnasium
      { tileX: 18, tileY: 18 }, // Main Locker Hallway
      { tileX: 37, tileY: 26 }, // Cafeteria
    ];
    for (const lm of landmarks) {
      expect(ff.getDistanceAt(lm.tileX, lm.tileY)).toBeLessThan(0xffff);
    }
  });

  it('blocks player/zombie movement at LOW_COVER classroom desks while allowing bullets to fire over', () => {
    const map = new TileMap(SCHOOL_MAP);
    // History classroom desk is at (18, 7)
    expect(map.getTile(18, 7)).toBe(TileType.LOW_COVER);
    expect(map.isSolidForPlayer(18, 7)).toBe(true);
    expect(map.isSolidForInteriorZombie(18, 7)).toBe(true);
    expect(map.isSolidForBullet(18, 7)).toBe(false);

    // Bullet ray from (17, 7) across desk (18, 7) to (19, 7) must pass unobstructed
    const hit = raycastBulletWall(
      map,
      map.tileCenterX(17),
      map.tileCenterY(7),
      map.tileCenterX(19),
      map.tileCenterY(7)
    );
    expect(hit).toBeNull();

    // Player walking right from (17, 7) into desk (18, 7) must be stopped at desk edge
    const startX = map.tileCenterX(17);
    const startY = map.tileCenterY(7);
    const moved = moveCircleWithTileCollision(
      map,
      startX,
      startY,
      36,
      0,
      PLAYER_RADIUS,
      (tx, ty) => map.isSolidForPlayer(tx, ty)
    );
    expect(moved.collided).toBe(true);
    expect(moved.x).toBeLessThanOrEqual(18 * map.tileSize - PLAYER_RADIUS + 0.05);
  });

  it('supports clean map switching and full Boiler Room Power -> Perk progression on School map', () => {
    const world = new GameWorld(getMapById('facility'));
    world.loadMap(SCHOOL_MAP, true);
    expect(world.map.id).toBe('school');
    expect(world.state.unlockedZones.has('entrance')).toBe(true);
    expect(world.state.unlockedZones.has('spawn')).toBe(false);

    world.state.round.phase = 'active';
    world.state.round.remainingToSpawn = 5;
    world.state.round.spawnTimer = 999;
    world.state.points = 10000;

    // Flip Power Switch in Boiler Room
    world.state.player.x = world.map.powerSwitch.x;
    world.state.player.y = world.map.powerSwitch.y;
    world.fixedUpdate(FIXED_DT, makeInput({ interactJustPressed: true }));
    expect(world.state.powerOn).toBe(true);
    expect(world.state.lightingUnlocked).toBe(true);
    expect(world.state.lightingMode).toBe('full');

    // Buy Stride Spritz in Gymnasium
    const stride = world.map.perkMachines.find((p) => p.perkId === 'stride')!;
    world.state.player.x = stride.x;
    world.state.player.y = stride.y;
    world.fixedUpdate(FIXED_DT, makeInput({ interactJustPressed: true }));
    expect(world.state.player.perks.has('stride')).toBe(true);
  });
});
