import { describe, expect, it } from 'vitest';
import {
  BARRICADE_REPAIR_ROUND_CAP,
  FIXED_DT,
  POINTS_KILL_CRIT,
  POINTS_NUKE,
} from '../src/config/constants.ts';
import { getZombieHpForRound, getZombiesForRound } from '../src/config/rounds.ts';
import { createWeaponInstance, getWeaponStats } from '../src/config/weapons.ts';
import type { InputSnapshot } from '../src/core/InputManager.ts';
import { damageZombie } from '../src/sim/CombatSystem.ts';
import { GameWorld } from '../src/sim/GameWorld.ts';
import { applyPowerUp } from '../src/sim/PowerUpSystem.ts';
import { spawnZombieAtUnlockedBarricade } from '../src/sim/WaveSystem.ts';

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

describe('Round Scaling, Economy & Power-Ups', () => {
  it('scales round zombie count and HP monotonically following CoD curve', () => {
    expect(getZombieHpForRound(1)).toBe(150);
    expect(getZombieHpForRound(2)).toBe(250);
    expect(getZombieHpForRound(9)).toBe(950);
    expect(getZombieHpForRound(10)).toBe(1045);
    expect(getZombiesForRound(5)).toBeGreaterThan(getZombiesForRound(1));
    expect(getZombiesForRound(12)).toBeGreaterThan(getZombiesForRound(5));
  });

  it('applies Double Points and Insta-Kill power-ups accurately', () => {
    const world = new GameWorld();
    world.reset(true);
    world.state.round.phase = 'active';
    world.state.round.remainingToSpawn = 0;

    spawnZombieAtUnlockedBarricade(world);
    const z = world.state.zombies.find((item) => item.active)!;
    z.hp = 5000;
    z.maxHp = 5000;

    applyPowerUp(world, 'double_points', world.state.player.x, world.state.player.y);
    applyPowerUp(world, 'insta_kill', world.state.player.x, world.state.player.y);

    const pointsBefore = world.state.points;
    const killed = damageZombie(world, z, 10, true, false, 0);

    expect(killed).toBe(true);
    // Bullet hit (+10 * 2) + Crit kill (+100 * 2) = +220 points
    expect(world.state.points - pointsBefore).toBe((10 + POINTS_KILL_CRIT) * 2);
  });

  it('clears active zombies on Nuke and rebuilds barricades on Carpenter', () => {
    const world = new GameWorld();
    world.reset(true);
    world.state.round.phase = 'active';
    world.state.round.remainingToSpawn = 0;

    for (let i = 0; i < 5; i++) spawnZombieAtUnlockedBarricade(world);
    expect(world.state.zombies.filter((z) => z.active).length).toBe(5);

    const ptsBefore = world.state.points;
    applyPowerUp(world, 'nuke', 0, 0);
    expect(world.state.zombies.filter((z) => z.active).length).toBe(0);
    expect(world.state.points - ptsBefore).toBe(POINTS_NUKE);

    // Damage spawn barricades then fire Carpenter
    const spawnBarricade = world.map.barricades.find((b) => b.zoneId === 'spawn')!;
    spawnBarricade.planks = 0;
    applyPowerUp(world, 'carpenter', 0, 0);
    expect(spawnBarricade.planks).toBe(spawnBarricade.maxPlanks);
  });

  it('enforces per-round repair point cap while still allowing defensive repairs', () => {
    const world = new GameWorld();
    world.reset(true);
    world.state.round.phase = 'active';
    world.state.round.remainingToSpawn = 5;
    world.state.round.spawnTimer = 999;

    const b = world.map.barricades.find((bar) => bar.id === 'win_spawn_w')!;
    b.planks = 0;
    // Place player right beside window
    world.state.player.x = world.map.tileCenterX(b.interiorTileX);
    world.state.player.y = world.map.tileCenterY(b.interiorTileY);

    // Repair 6 planks -> earns 60 pts
    const ptsStart = world.state.points;
    for (let step = 0; step < 60 * 6; step++) {
      world.fixedUpdate(FIXED_DT, makeInput({ interactHeld: true }));
    }
    expect(b.planks).toBe(6);
    expect(world.state.points - ptsStart).toBe(BARRICADE_REPAIR_ROUND_CAP);

    // Tear 2 more planks in same round & repair again -> planks rebuild, points stay capped
    b.planks = 4;
    const ptsAfterCap = world.state.points;
    for (let step = 0; step < 60 * 3; step++) {
      world.fixedUpdate(FIXED_DT, makeInput({ interactHeld: true }));
    }
    expect(b.planks).toBe(6);
    expect(world.state.points).toBe(ptsAfterCap);
  });

  it('supports doors, power switch gating, perks, wall buys, and Pack-a-Punch upgrades', () => {
    const world = new GameWorld();
    world.reset(true);
    world.state.round.phase = 'active';
    world.state.round.remainingToSpawn = 5;
    world.state.round.spawnTimer = 999;
    world.state.points = 15000;

    // 1. Open Spawn -> Hallway door
    const hallDoor = world.map.doors.find((d) => d.id === 'door_spawn_hall')!;
    world.state.player.x = hallDoor.promptX;
    world.state.player.y = hallDoor.promptY + 24;
    world.fixedUpdate(FIXED_DT, makeInput({ interactJustPressed: true }));
    expect(hallDoor.isOpen).toBe(true);
    expect(world.state.unlockedZones.has('hallway')).toBe(true);

    // 2. Perk machine should refuse purchase before Power Switch is on
    const vitality = world.map.perkMachines.find((p) => p.perkId === 'vitality')!;
    world.state.player.x = vitality.x;
    world.state.player.y = vitality.y;
    world.fixedUpdate(FIXED_DT, makeInput({ interactJustPressed: true }));
    expect(world.state.player.perks.has('vitality')).toBe(false);

    // 3. Flip Power Switch
    world.state.player.x = world.map.powerSwitch.x;
    world.state.player.y = world.map.powerSwitch.y;
    world.fixedUpdate(FIXED_DT, makeInput({ interactJustPressed: true }));
    expect(world.state.powerOn).toBe(true);

    // 4. Purchase Vitality Brew perk -> Max HP becomes 225
    world.state.player.x = vitality.x;
    world.state.player.y = vitality.y;
    world.fixedUpdate(FIXED_DT, makeInput({ interactJustPressed: true }));
    expect(world.state.player.perks.has('vitality')).toBe(true);
    expect(world.state.player.maxHp).toBe(225);

    // 5. Buy Wall Buy weapon into slot 2
    const m14Buy = world.map.wallBuys.find((w) => w.weaponId === 'm14')!;
    world.state.player.x = m14Buy.x;
    world.state.player.y = m14Buy.y;
    world.fixedUpdate(FIXED_DT, makeInput({ interactJustPressed: true }));
    expect(world.state.player.weapons[1]?.configId).toBe('m14');

    // 6. Upgrade active weapon at Pack-a-Punch
    const us = world.map.upgradeStation;
    world.state.player.x = us.x;
    world.state.player.y = us.y;
    world.fixedUpdate(FIXED_DT, makeInput({ interactJustPressed: true }));
    expect(us.phase).toBe('upgrading');

    // Wait 2.1s for charge to finish, then claim
    for (let i = 0; i < 130; i++) {
      world.fixedUpdate(FIXED_DT, makeInput());
    }
    expect(us.phase).toBe('ready');
    world.fixedUpdate(FIXED_DT, makeInput({ interactJustPressed: true }));
    expect(us.phase).toBe('idle');
    const activeW = world.state.player.weapons[world.state.player.activeSlot]!;
    expect(activeW.configId).toBe('m14');
    expect(activeW.upgraded).toBe(true);
  });

  it('boosts damage and magazine size for Pack-a-Punched weapons', () => {
    const base = createWeaponInstance('raygun', false);
    const pap = createWeaponInstance('raygun', true);
    expect(getWeaponStats(pap).damage).toBeGreaterThan(getWeaponStats(base).damage);
    expect(getWeaponStats(pap).magSize).toBeGreaterThan(getWeaponStats(base).magSize);
  });
});
