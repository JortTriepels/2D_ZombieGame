import { describe, expect, it } from 'vitest';
import { FACILITY_MAP } from '../src/config/maps/facility.ts';
import { FlowField } from '../src/map/FlowField.ts';
import { TileMap } from '../src/map/TileMap.ts';

describe('FlowField pathfinding', () => {
  it('blocks closed rooms and opens routing immediately when a door opens', () => {
    const map = new TileMap(FACILITY_MAP);
    const ff = new FlowField(map.width, map.height);

    // Player in Spawn Lobby (12, 22)
    ff.compute(map, 12, 22);

    // Spawn tile itself has dist 0; Hallway tile (12, 12) should be unreachable while door is closed
    expect(ff.getDistanceAt(12, 22)).toBe(0);
    expect(ff.getDistanceAt(12, 12)).toBe(0xffff);

    // Open Spawn -> Hallway door
    const hallDoor = map.doors.find((d) => d.id === 'door_spawn_hall')!;
    map.openDoor(hallDoor);
    ff.markDirty();
    ff.updateIfNeeded(map, map.tileCenterX(12), map.tileCenterY(22));

    // Hallway tile is now reachable with finite decreasing gradient toward player
    const hallDist = ff.getDistanceAt(12, 12);
    expect(hallDist).toBeLessThan(0xffff);
    expect(hallDist).toBeGreaterThan(0);

    // Follow flow field vectors from Hallway (12, 12) and verify we arrive at Spawn (12, 22)
    let tx = 12;
    let ty = 12;
    const sample = { x: 0, y: 0 };
    for (let step = 0; step < 30; step++) {
      if (tx === 12 && ty === 22) break;
      const ok = ff.sample(map, map.tileCenterX(tx), map.tileCenterY(ty), sample);
      expect(ok).toBe(true);
      const nextTx = tx + Math.round(sample.x);
      const nextTy = ty + Math.round(sample.y);
      expect(ff.getDistanceAt(nextTx, nextTy)).toBeLessThan(ff.getDistanceAt(tx, ty));
      tx = nextTx;
      ty = nextTy;
    }
    expect(tx).toBe(12);
    expect(ty).toBe(22);
  });

  it('never generates diagonal flow vectors that cut across solid wall corners', () => {
    const map = new TileMap(FACILITY_MAP);
    const ff = new FlowField(map.width, map.height);
    // Open all doors to exercise full facility layout
    for (const d of map.doors) map.openDoor(d);
    ff.compute(map, 12, 22);

    for (let ty = 1; ty < map.height - 1; ty++) {
      for (let tx = 1; tx < map.width - 1; tx++) {
        const idx = ty * map.width + tx;
        const dx = Math.round(ff.dirX[idx]);
        const dy = Math.round(ff.dirY[idx]);
        if (dx !== 0 && dy !== 0) {
          expect(map.isInteriorWalkable(tx + dx, ty)).toBe(true);
          expect(map.isInteriorWalkable(tx, ty + dy)).toBe(true);
        }
      }
    }
  });
});
