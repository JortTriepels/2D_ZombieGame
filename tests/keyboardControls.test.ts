import { describe, expect, it } from 'vitest';
import { FIXED_DT, PLAYER_KEYBOARD_TURN_SPEED } from '../src/shared/config/constants.ts';
import { normalizeAngle } from '../src/shared/core/Math2D.ts';
import { GameWorld } from '../src/shared/sim/GameWorld.ts';
import { createIdlePlayerInput } from '../src/shared/types/input.ts';

describe('Optional Full Keyboard Controls (O/P Aim & Space Shoot)', () => {
  it('rotates aim smoothly via keyboard turn angle and fires along facing direction', () => {
    const world = new GameWorld();
    world.reset(true);
    world.state.round.phase = 'active';
    world.state.round.remainingToSpawn = 5;
    world.state.round.spawnTimer = 999;

    const p = world.getPrimaryPlayer();
    let aimAngle = p.angle;

    // Simulate holding P (clockwise) for 15 ticks
    for (let i = 0; i < 15; i++) {
      aimAngle = normalizeAngle(aimAngle + PLAYER_KEYBOARD_TURN_SPEED * FIXED_DT);
      world.fixedUpdateSolo(FIXED_DT, { ...createIdlePlayerInput(aimAngle) });
    }
    expect(p.angle).toBeCloseTo(aimAngle, 4);

    // Simulate holding O (counter-clockwise) for 30 ticks
    for (let i = 0; i < 30; i++) {
      aimAngle = normalizeAngle(aimAngle - PLAYER_KEYBOARD_TURN_SPEED * FIXED_DT);
      world.fixedUpdateSolo(FIXED_DT, { ...createIdlePlayerInput(aimAngle) });
    }
    expect(p.angle).toBeCloseTo(aimAngle, 4);

    // Fire along keyboard-aimed angle
    const magBefore = p.weapons[0].magAmmo;
    world.fixedUpdateSolo(FIXED_DT, {
      ...createIdlePlayerInput(aimAngle),
      fireJustPressed: true,
      fireHeld: true,
    });
    expect(p.weapons[0].magAmmo).toBe(magBefore - 1);

    const activeProj = world.projectiles.items.find((proj) => proj.active)!;
    const projAngle = Math.atan2(activeProj.vy, activeProj.vx);
    expect(Math.abs(normalizeAngle(projAngle - aimAngle))).toBeLessThan(0.08);
  });
});
