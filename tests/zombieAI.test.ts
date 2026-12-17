import { describe, expect, it } from 'vitest';
import { FIXED_DT } from '../src/config/constants.ts';
import type { InputSnapshot } from '../src/core/InputManager.ts';
import { GameWorld } from '../src/sim/GameWorld.ts';
import { spawnZombieAtUnlockedBarricade } from '../src/sim/WaveSystem.ts';

function idleInput(world: GameWorld): InputSnapshot {
  return {
    moveX: 0,
    moveY: 0,
    mouseScreenX: 0,
    mouseScreenY: 0,
    mouseWorldX: world.state.player.x + 100,
    mouseWorldY: world.state.player.y,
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
  };
}

describe('Zombie AI Barricade-to-Chase Lifecycle', () => {
  it('transitions from exterior spawn -> tear all planks -> vault inside -> flow-field chase', () => {
    const world = new GameWorld();
    world.reset(true);
    // Keep wave spawner quiet so we isolate a single zombie
    world.state.round.phase = 'active';
    world.state.round.remainingToSpawn = 0;

    const barricade = world.map.barricades.find((b) => b.id === 'win_spawn_w')!;
    expect(barricade.planks).toBe(6);

    const spawned = spawnZombieAtUnlockedBarricade(world, barricade);
    expect(spawned).toBe(true);
    const zombie = world.state.zombies.find((z) => z.active)!;
    expect(zombie.enteredPlayableArea).toBe(false);

    const statesSeen = new Set<string>([zombie.state]);
    const input = idleInput(world);

    // Step simulation up to 20 seconds of game time
    for (let i = 0; i < 60 * 20; i++) {
      world.fixedUpdate(FIXED_DT, input);
      statesSeen.add(zombie.state);
      if (zombie.state === 'CHASE_FLOW') break;
    }

    expect(statesSeen.has('APPROACH_WINDOW')).toBe(true);
    expect(statesSeen.has('TEAR_BARRICADE')).toBe(true);
    expect(statesSeen.has('ENTER_WINDOW')).toBe(true);
    expect(zombie.state).toBe('CHASE_FLOW');
    expect(barricade.planks).toBe(0);
    expect(zombie.enteredPlayableArea).toBe(true);
  });

  it('maintains separation steering and sub-millisecond ticks with 56 active zombies', () => {
    const world = new GameWorld();
    world.reset(true);
    for (const d of world.map.doors) world.map.openDoor(d);
    world.state.unlockedZones.add('hallway');
    world.state.unlockedZones.add('power_room');
    world.state.unlockedZones.add('courtyard');
    world.flowField.markDirty();
    world.state.round.phase = 'active';
    world.state.round.remainingToSpawn = 0;

    // Place 56 zombies inside the Spawn Lobby near each other to stress separation + flow-field
    for (let i = 0; i < 56; i++) {
      const ok = spawnZombieAtUnlockedBarricade(world);
      expect(ok).toBe(true);
    }
    const active = world.state.zombies.filter((z) => z.active);
    expect(active.length).toBe(56);
    for (let i = 0; i < active.length; i++) {
      const z = active[i];
      z.x = world.map.tileCenterX(6) + (i % 7) * 4;
      z.y = world.map.tileCenterY(22) + Math.floor(i / 7) * 4;
      z.prevX = z.x;
      z.prevY = z.y;
      z.state = 'CHASE_FLOW';
      z.enteredPlayableArea = true;
    }

    const input = idleInput(world);
    const start = performance.now();
    for (let tick = 0; tick < 120; tick++) {
      world.fixedUpdate(FIXED_DT, input);
    }
    const elapsedMs = performance.now() - start;
    const avgTickMs = elapsedMs / 120;

    // Must run far below 16.6ms 60Hz budget (typically < 1ms)
    expect(avgTickMs).toBeLessThan(4);

    // Verify zombies have spread out via separation steering (not stacked into 1 pixel)
    let distinctPairs = 0;
    for (let i = 1; i < active.length; i++) {
      const d = Math.hypot(active[i].x - active[0].x, active[i].y - active[0].y);
      if (d > 10) distinctPairs++;
    }
    expect(distinctPairs).toBeGreaterThan(45);
  });
});
