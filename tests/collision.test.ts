import { describe, expect, it } from 'vitest';
import { PLAYER_RADIUS, ZOMBIE_CRIT_CORE_RATIO, ZOMBIE_RADIUS } from '../src/config/constants.ts';
import { FACILITY_MAP } from '../src/config/maps/facility.ts';
import { segmentCircleDistance } from '../src/core/Math2D.ts';
import { moveCircleWithTileCollision, raycastBulletWall } from '../src/map/Collision.ts';
import { TileMap } from '../src/map/TileMap.ts';

describe('Collision & Precision Crit Detection', () => {
  it('slides cleanly along walls without penetrating solid tiles', () => {
    const map = new TileMap(FACILITY_MAP);
    // Stand next to north wall of Spawn Lobby (row 16 is wall, row 17 is floor)
    const startX = map.tileCenterX(8);
    const startY = map.tileCenterY(17);

    // Push diagonally up-right into the wall
    let x = startX;
    let y = startY;
    for (let i = 0; i < 40; i++) {
      const res = moveCircleWithTileCollision(
        map,
        x,
        y,
        4,
        -4,
        PLAYER_RADIUS,
        (tx, ty) => map.isSolidForPlayer(tx, ty)
      );
      x = res.x;
      y = res.y;
    }

    // Must slide east while remaining south of wall boundary (17 * 48 + radius)
    expect(x).toBeGreaterThan(startX + 80);
    expect(y).toBeGreaterThanOrEqual(17 * map.tileSize + PLAYER_RADIUS - 0.05);
  });

  it('allows bullets to shoot through barricaded windows while blocking solid walls', () => {
    const map = new TileMap(FACILITY_MAP);
    // Window win_spawn_w is at (3, 22): interior (4, 22) -> exterior (1, 22)
    const throughWindow = raycastBulletWall(
      map,
      map.tileCenterX(4),
      map.tileCenterY(22),
      map.tileCenterX(1),
      map.tileCenterY(22)
    );
    expect(throughWindow).toBeNull();

    // Solid wall at (3, 20): interior (4, 20) -> exterior (1, 20) must stop bullet
    const intoWall = raycastBulletWall(
      map,
      map.tileCenterX(4),
      map.tileCenterY(20),
      map.tileCenterX(1),
      map.tileCenterY(20)
    );
    expect(intoWall).not.toBeNull();
  });

  it('distinguishes inner 35% precision bullseye crits from outer body hits', () => {
    const critRad = ZOMBIE_RADIUS * ZOMBIE_CRIT_CORE_RATIO;

    // Dead-center shot through (100, 100)
    const center = segmentCircleDistance(50, 100, 150, 100, 100, 100);
    expect(center.distSq).toBeLessThanOrEqual(critRad * critRad);

    // Grazing outer shoulder shot at y = 110 (distance 10 > critRad 5.25, <= radius 15)
    const grazing = segmentCircleDistance(50, 110, 150, 110, 100, 100);
    expect(grazing.distSq).toBeGreaterThan(critRad * critRad);
    expect(grazing.distSq).toBeLessThanOrEqual(ZOMBIE_RADIUS * ZOMBIE_RADIUS);
  });
});
