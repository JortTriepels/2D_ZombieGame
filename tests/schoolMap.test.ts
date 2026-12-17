import { describe, expect, it } from 'vitest';
import { FIXED_DT, PLAYER_RADIUS } from '../src/shared/config/constants.ts';
import { MAP_REGISTRY, getMapById } from '../src/shared/config/maps/index.ts';
import { SCHOOL_MAP } from '../src/shared/config/maps/school.ts';
import { moveCircleWithTileCollision, raycastBulletWall } from '../src/shared/map/Collision.ts';
import { FlowField } from '../src/shared/map/FlowField.ts';
import { TileMap } from '../src/shared/map/TileMap.ts';
import { GameWorld } from '../src/shared/sim/GameWorld.ts';
import { createIdlePlayerInput, type PlayerInput } from '../src/shared/types/input.ts';
import { TileType } from '../src/shared/types/map.ts';

function makeInput(overrides: Partial<PlayerInput> = {}): PlayerInput {
  return { ...createIdlePlayerInput(0), ...overrides };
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

    for (const b of map.barricades) {
      expect(map.getTile(b.tileX, b.tileY)).toBe(TileType.WINDOW);
      expect(map.getTile(b.exteriorTileX, b.exteriorTileY)).toBe(TileType.EXTERIOR_GROUND);
      expect(map.isInteriorWalkable(b.interiorTileX, b.interiorTileY)).toBe(true);
    }

    for (const d of map.doors) map.openDoor(d);
    const ff = new FlowField(map.width, map.height);
    ff.compute(map, SCHOOL_MAP.playerSpawn.tx, SCHOOL_MAP.playerSpawn.ty);

    const landmarks = [
      SCHOOL_MAP.powerSwitch,
      SCHOOL_MAP.mysteryBox,
      SCHOOL_MAP.upgradeStation,
      { tileX: 18, tileY: 18 },
      { tileX: 37, tileY: 26 },
    ];
    for (const lm of landmarks) {
      expect(ff.getDistanceAt(lm.tileX, lm.tileY)).toBeLessThan(0xffff);
    }
  });

  it('blocks player/zombie movement at LOW_COVER classroom desks while allowing bullets to fire over', () => {
    const map = new TileMap(SCHOOL_MAP);
    expect(map.getTile(18, 7)).toBe(TileType.LOW_COVER);
    expect(map.isSolidForPlayer(18, 7)).toBe(true);
    expect(map.isSolidForInteriorZombie(18, 7)).toBe(true);
    expect(map.isSolidForBullet(18, 7)).toBe(false);

    const hit = raycastBulletWall(
      map,
      map.tileCenterX(17),
      map.tileCenterY(7),
      map.tileCenterX(19),
      map.tileCenterY(7)
    );
    expect(hit).toBeNull();

    const moved = moveCircleWithTileCollision(
      map,
      map.tileCenterX(17),
      map.tileCenterY(7),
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
    const p = world.getPrimaryPlayer();
    p.points = 10000;

    p.x = world.map.powerSwitch.x;
    p.y = world.map.powerSwitch.y;
    world.fixedUpdateSolo(FIXED_DT, makeInput({ interactJustPressed: true }));
    expect(world.state.powerOn).toBe(true);
    expect(world.state.lightingUnlocked).toBe(true);
    expect(world.state.lightingMode).toBe('full');

    const stride = world.map.perkMachines.find((pm) => pm.perkId === 'stride')!;
    p.x = stride.x;
    p.y = stride.y;
    world.fixedUpdateSolo(FIXED_DT, makeInput({ interactJustPressed: true }));
    expect(p.perks.has('stride')).toBe(true);
  });
});
