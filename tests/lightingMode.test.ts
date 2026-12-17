import { describe, expect, it } from 'vitest';
import { FIXED_DT } from '../src/config/constants.ts';
import { FACILITY_MAP } from '../src/config/maps/facility.ts';
import { SCHOOL_MAP } from '../src/config/maps/school.ts';
import type { InputSnapshot } from '../src/core/InputManager.ts';
import { GameWorld } from '../src/sim/GameWorld.ts';
import type { GameEvent } from '../src/types/events.ts';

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

describe('Power-Activated Full Lighting & Toggle Lifecycle', () => {
  it('starts locked in Current Lighting, blocks pre-power toggle, unlocks on Power, and resets cleanly', () => {
    const world = new GameWorld(FACILITY_MAP);
    const events: GameEvent[] = [];
    world.events.subscribe((e) => events.push(e));

    world.reset(true);
    world.state.round.phase = 'active';
    world.state.round.remainingToSpawn = 5;
    world.state.round.spawnTimer = 999;

    // 1. Pre-power default: locked in Current Lighting
    expect(world.state.powerOn).toBe(false);
    expect(world.state.lightingUnlocked).toBe(false);
    expect(world.state.lightingMode).toBe('current');

    // 2. Pressing [L] before power stays locked and shows toast
    world.fixedUpdate(FIXED_DT, makeInput({ toggleLightingJustPressed: true }));
    expect(world.state.lightingMode).toBe('current');
    expect(world.state.toast?.text).toContain('Power required');
    expect(events.some((e) => e.type === 'lighting_locked')).toBe(true);

    // 3. Flipping Power Switch unlocks Full Lighting + starts flicker surge
    world.state.player.x = world.map.powerSwitch.x;
    world.state.player.y = world.map.powerSwitch.y;
    world.fixedUpdate(FIXED_DT, makeInput({ interactJustPressed: true }));
    expect(world.state.powerOn).toBe(true);
    expect(world.state.lightingUnlocked).toBe(true);
    expect(world.state.lightingMode).toBe('full');
    expect(world.state.powerFlickerTimer).toBeGreaterThan(0.5);

    // 4. Post-power [L] toggles Full -> Current -> Full freely
    world.fixedUpdate(FIXED_DT, makeInput({ toggleLightingJustPressed: true }));
    expect(world.state.lightingMode).toBe('current');
    expect(world.state.toast?.text).toContain('CURRENT');

    world.fixedUpdate(FIXED_DT, makeInput({ toggleLightingJustPressed: true }));
    expect(world.state.lightingMode).toBe('full');
    expect(world.state.toast?.text).toContain('FULL');

    // 5. Starting a new match or switching maps resets Power & Lighting lock state
    world.loadMap(SCHOOL_MAP, true);
    expect(world.state.powerOn).toBe(false);
    expect(world.state.lightingUnlocked).toBe(false);
    expect(world.state.lightingMode).toBe('current');
    expect(world.state.powerFlickerTimer).toBe(0);
  });
});
