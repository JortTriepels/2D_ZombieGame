import { describe, expect, it } from 'vitest';
import { FIXED_DT, PLAYER_KEYBOARD_TURN_SPEED } from '../src/config/constants.ts';
import type { InputSnapshot } from '../src/core/InputManager.ts';
import { normalizeAngle } from '../src/core/Math2D.ts';
import { GameWorld } from '../src/sim/GameWorld.ts';

function makeInput(overrides: Partial<InputSnapshot> = {}): InputSnapshot {
  return {
    moveX: 0,
    moveY: 0,
    mouseScreenX: 0,
    mouseScreenY: 0,
    mouseWorldX: 0,
    mouseWorldY: 0,
    aimMode: 'keyboard',
    turnDir: 0,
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

describe('Optional Full Keyboard Controls (O/P Aim & Space Shoot)', () => {
  it('rotates aim left with O, right with P, holds aim when released, and fires along facing angle', () => {
    const world = new GameWorld();
    world.reset(true);
    world.state.round.phase = 'active';
    world.state.round.remainingToSpawn = 5;
    world.state.round.spawnTimer = 999;

    const initialAngle = world.state.player.angle;

    // Hold P (turn right / clockwise) for 15 ticks (0.25s)
    for (let i = 0; i < 15; i++) {
      world.fixedUpdate(FIXED_DT, makeInput({ aimMode: 'keyboard', turnDir: 1 }));
    }
    const expectedRight = normalizeAngle(initialAngle + PLAYER_KEYBOARD_TURN_SPEED * 15 * FIXED_DT);
    expect(world.state.player.angle).toBeCloseTo(expectedRight, 4);

    // Release O/P: angle must remain locked in keyboard mode despite stationary mouse at (0,0)
    world.fixedUpdate(FIXED_DT, makeInput({ aimMode: 'keyboard', turnDir: 0, mouseWorldX: 0, mouseWorldY: 0 }));
    expect(world.state.player.angle).toBeCloseTo(expectedRight, 4);

    // Hold O (turn left / counter-clockwise) for 30 ticks (0.5s)
    for (let i = 0; i < 30; i++) {
      world.fixedUpdate(FIXED_DT, makeInput({ aimMode: 'keyboard', turnDir: -1 }));
    }
    const expectedLeft = normalizeAngle(expectedRight - PLAYER_KEYBOARD_TURN_SPEED * 30 * FIXED_DT);
    expect(world.state.player.angle).toBeCloseTo(expectedLeft, 4);

    // Shoot with Space (fireJustPressed + fireHeld) in keyboard mode
    const magBefore = world.state.player.weapons[0].magAmmo;
    world.fixedUpdate(
      FIXED_DT,
      makeInput({ aimMode: 'keyboard', turnDir: 0, fireJustPressed: true, fireHeld: true })
    );
    expect(world.state.player.weapons[0].magAmmo).toBe(magBefore - 1);

    const activeProj = world.projectiles.items.find((p) => p.active)!;
    const projAngle = Math.atan2(activeProj.vy, activeProj.vx);
    // Projectile travels closely along keyboard-aimed player angle (within weapon spread)
    expect(Math.abs(normalizeAngle(projAngle - expectedLeft))).toBeLessThan(0.08);

    // Moving the mouse seamlessly returns to mouse aim mode
    world.fixedUpdate(
      FIXED_DT,
      makeInput({
        aimMode: 'mouse',
        turnDir: 0,
        mouseWorldX: world.state.player.x + 200,
        mouseWorldY: world.state.player.y,
      })
    );
    expect(world.state.player.angle).toBeCloseTo(0, 4);
  });
});
