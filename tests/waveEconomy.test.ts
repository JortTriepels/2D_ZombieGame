import { describe, expect, it } from 'vitest';
import {
  BARRICADE_REPAIR_ROUND_CAP,
  FIXED_DT,
  POINTS_KILL_CRIT,
  POINTS_NUKE,
} from '../src/shared/config/constants.ts';
import { getZombieHpForRound, getZombiesForRound } from '../src/shared/config/rounds.ts';
import { createWeaponInstance, getWeaponStats } from '../src/shared/config/weapons.ts';
import { damageZombie } from '../src/shared/sim/CombatSystem.ts';
import { GameWorld } from '../src/shared/sim/GameWorld.ts';
import { applyPowerUp } from '../src/shared/sim/PowerUpSystem.ts';
import { spawnZombieAtUnlockedBarricade } from '../src/shared/sim/WaveSystem.ts';
import { createIdlePlayerInput, type PlayerInput } from '../src/shared/types/input.ts';

function makeInput(overrides: Partial<PlayerInput> = {}): PlayerInput {
  return { ...createIdlePlayerInput(0), ...overrides };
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

    const p = world.getPrimaryPlayer();
    applyPowerUp(world, 'double_points', p.x, p.y, p.id);
    applyPowerUp(world, 'insta_kill', p.x, p.y, p.id);

    const pointsBefore = p.points;
    const killed = damageZombie(world, p.id, z, 10, true, false, 0);

    expect(killed).toBe(true);
    expect(p.points - pointsBefore).toBe((10 + POINTS_KILL_CRIT) * 2);
  });

  it('clears active zombies on Nuke and rebuilds barricades on Carpenter', () => {
    const world = new GameWorld();
    world.reset(true);
    world.state.round.phase = 'active';
    world.state.round.remainingToSpawn = 0;

    for (let i = 0; i < 5; i++) spawnZombieAtUnlockedBarricade(world);
    expect(world.state.zombies.filter((z) => z.active).length).toBe(5);

    const p = world.getPrimaryPlayer();
    const ptsBefore = p.points;
    applyPowerUp(world, 'nuke', 0, 0, p.id);
    expect(world.state.zombies.filter((z) => z.active).length).toBe(0);
    expect(p.points - ptsBefore).toBe(POINTS_NUKE);

    const spawnBarricade = world.map.barricades.find((b) => b.zoneId === 'spawn')!;
    spawnBarricade.planks = 0;
    applyPowerUp(world, 'carpenter', 0, 0, p.id);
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
    const p = world.getPrimaryPlayer();
    p.x = world.map.tileCenterX(b.interiorTileX);
    p.y = world.map.tileCenterY(b.interiorTileY);

    const ptsStart = p.points;
    for (let step = 0; step < 60 * 6; step++) {
      world.fixedUpdateSolo(FIXED_DT, makeInput({ interactHeld: true }));
    }
    expect(b.planks).toBe(6);
    expect(p.points - ptsStart).toBe(BARRICADE_REPAIR_ROUND_CAP);

    b.planks = 4;
    const ptsAfterCap = p.points;
    for (let step = 0; step < 60 * 3; step++) {
      world.fixedUpdateSolo(FIXED_DT, makeInput({ interactHeld: true }));
    }
    expect(b.planks).toBe(6);
    expect(p.points).toBe(ptsAfterCap);
  });

  it('supports doors, power switch gating, perks, wall buys, and Pack-a-Punch upgrades', () => {
    const world = new GameWorld();
    world.reset(true);
    world.state.round.phase = 'active';
    world.state.round.remainingToSpawn = 5;
    world.state.round.spawnTimer = 999;
    const p = world.getPrimaryPlayer();
    p.points = 15000;

    const hallDoor = world.map.doors.find((d) => d.id === 'door_spawn_hall')!;
    p.x = hallDoor.promptX;
    p.y = hallDoor.promptY + 24;
    world.fixedUpdateSolo(FIXED_DT, makeInput({ interactJustPressed: true }));
    expect(hallDoor.isOpen).toBe(true);
    expect(world.state.unlockedZones.has('hallway')).toBe(true);

    const vitality = world.map.perkMachines.find((pm) => pm.perkId === 'vitality')!;
    p.x = vitality.x;
    p.y = vitality.y;
    world.fixedUpdateSolo(FIXED_DT, makeInput({ interactJustPressed: true }));
    expect(p.perks.has('vitality')).toBe(false);

    p.x = world.map.powerSwitch.x;
    p.y = world.map.powerSwitch.y;
    world.fixedUpdateSolo(FIXED_DT, makeInput({ interactJustPressed: true }));
    expect(world.state.powerOn).toBe(true);

    p.x = vitality.x;
    p.y = vitality.y;
    world.fixedUpdateSolo(FIXED_DT, makeInput({ interactJustPressed: true }));
    expect(p.perks.has('vitality')).toBe(true);
    expect(p.maxHp).toBe(225);

    const m14Buy = world.map.wallBuys.find((w) => w.weaponId === 'm14')!;
    p.x = m14Buy.x;
    p.y = m14Buy.y;
    world.fixedUpdateSolo(FIXED_DT, makeInput({ interactJustPressed: true }));
    expect(p.weapons[1]?.configId).toBe('m14');

    const us = world.map.upgradeStation;
    p.x = us.x;
    p.y = us.y;
    world.fixedUpdateSolo(FIXED_DT, makeInput({ interactJustPressed: true }));
    expect(us.phase).toBe('upgrading');

    for (let i = 0; i < 130; i++) {
      world.fixedUpdateSolo(FIXED_DT, makeInput());
    }
    expect(us.phase).toBe('ready');
    world.fixedUpdateSolo(FIXED_DT, makeInput({ interactJustPressed: true }));
    expect(us.phase).toBe('idle');
    const activeW = p.weapons[p.activeSlot]!;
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
