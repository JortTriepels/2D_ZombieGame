import { describe, expect, it } from 'vitest';
import { FIXED_DT } from '../src/shared/config/constants.ts';
import { FACILITY_MAP } from '../src/shared/config/maps/facility.ts';
import { SCHOOL_MAP } from '../src/shared/config/maps/school.ts';
import { GameWorld } from '../src/shared/sim/GameWorld.ts';
import type { GameEvent } from '../src/shared/types/events.ts';
import { createIdlePlayerInput, type PlayerInput } from '../src/shared/types/input.ts';

function makeInput(overrides: Partial<PlayerInput> = {}): PlayerInput {
  return { ...createIdlePlayerInput(0), ...overrides };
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

    expect(world.state.powerOn).toBe(false);
    expect(world.state.lightingUnlocked).toBe(false);
    expect(world.state.lightingMode).toBe('current');

    expect(world.toggleLightingMode()).toBe(false);
    expect(world.state.lightingMode).toBe('current');
    expect(world.state.toast?.text).toContain('Power required');
    expect(events.some((e) => e.type === 'lighting_locked')).toBe(true);

    const p = world.getPrimaryPlayer();
    p.x = world.map.powerSwitch.x;
    p.y = world.map.powerSwitch.y;
    world.fixedUpdateSolo(FIXED_DT, makeInput({ interactJustPressed: true }));
    expect(world.state.powerOn).toBe(true);
    expect(world.state.lightingUnlocked).toBe(true);
    expect(world.state.lightingMode).toBe('full');
    expect(world.state.powerFlickerTimer).toBeGreaterThan(0.5);

    expect(world.toggleLightingMode()).toBe(true);
    expect(world.state.lightingMode).toBe('current');
    expect(world.state.toast?.text).toContain('CURRENT');

    expect(world.toggleLightingMode()).toBe(true);
    expect(world.state.lightingMode).toBe('full');
    expect(world.state.toast?.text).toContain('FULL');

    world.loadMap(SCHOOL_MAP, true);
    expect(world.state.powerOn).toBe(false);
    expect(world.state.lightingUnlocked).toBe(false);
    expect(world.state.lightingMode).toBe('current');
    expect(world.state.powerFlickerTimer).toBe(0);
  });
});
