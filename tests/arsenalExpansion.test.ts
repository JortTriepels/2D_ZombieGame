import { describe, expect, it } from 'vitest';
import readmeContent from '../README.md?raw';
import { FIXED_DT, PLAYER_BASE_SPEED } from '../src/shared/config/constants.ts';
import { MAP_REGISTRY } from '../src/shared/config/maps/index.ts';
import { WEAPONS, createWeaponInstance, getWeaponStats } from '../src/shared/config/weapons.ts';
import { GameWorld } from '../src/shared/sim/GameWorld.ts';
import { spawnZombieAtUnlockedBarricade } from '../src/shared/sim/WaveSystem.ts';
import type { GameEvent } from '../src/shared/types/events.ts';
import { createIdlePlayerInput, type PlayerInput } from '../src/shared/types/input.ts';

function makeInput(overrides: Partial<PlayerInput> = {}): PlayerInput {
  return { ...createIdlePlayerInput(0), ...overrides };
}

function setupOpenRangeWorld(): GameWorld {
  const world = new GameWorld();
  world.reset(true);
  for (const d of world.map.doors) world.map.openDoor(d);
  world.state.round.phase = 'active';
  world.state.round.remainingToSpawn = 50;
  world.state.round.spawnTimer = 999;
  const p = world.getPrimaryPlayer();
  p.x = world.map.tileCenterX(5);
  p.y = world.map.tileCenterY(25);
  return world;
}

describe('5-Weapon Arsenal Expansion Mechanics', () => {
  it('AX-50 Sniper pierces multiple aligned zombies without double-hitting and applies pierce falloff', () => {
    const world = setupOpenRangeWorld();
    const p = world.getPrimaryPlayer();
    p.weapons[0] = createWeaponInstance('ax50', false);
    p.activeSlot = 0;

    const sniperStats = getWeaponStats(p.weapons[0]);
    const origSpread = sniperStats.spreadRad;
    sniperStats.spreadRad = 0;

    try {
      const targets = [];
      for (let i = 0; i < 6; i++) {
        spawnZombieAtUnlockedBarricade(world);
        const z = world.state.zombies.filter((item) => item.active)[i];
        z.x = p.x + 110 + i * 48;
        z.y = p.y;
        z.prevX = z.x;
        z.prevY = z.y;
        z.hp = 5000;
        z.maxHp = 5000;
        z.baseSpeed = 0;
        z.state = 'CHASE_FLOW';
        z.enteredPlayableArea = true;
        targets.push(z);
      }

      world.fixedUpdateSolo(FIXED_DT, makeInput({ aimAngle: 0, fireJustPressed: true, fireHeld: true }));
      for (let t = 0; t < 20; t++) {
        world.fixedUpdateSolo(FIXED_DT, makeInput({ aimAngle: 0 }));
      }

      const damages = targets.map((z) => 5000 - z.hp);
      expect(damages[0]).toBeCloseTo(420 * 3.5, 2);
      expect(damages[4]).toBeCloseTo(420 * 3.5 * Math.pow(0.85, 4), 2);
      expect(damages[5]).toBe(0);
      expect(damages[1]).toBeLessThan(damages[0]);
      expect(damages[4]).toBeLessThan(damages[3]);
    } finally {
      sniperStats.spreadRad = origSpread;
    }
  });

  it('AA-12 Drum Shotgun attenuates damage with distance and expires past maxRange', () => {
    const aa12Stats = getWeaponStats(createWeaponInstance('aa12', false));
    const origSpread = aa12Stats.spreadRad;
    aa12Stats.spreadRad = 0;

    try {
      const testRange = (distPx: number): number => {
        const w = setupOpenRangeWorld();
        const p = w.getPrimaryPlayer();
        p.weapons[0] = createWeaponInstance('aa12', false);
        spawnZombieAtUnlockedBarricade(w);
        const z = w.state.zombies.find((item) => item.active)!;
        z.x = p.x + distPx;
        z.y = p.y;
        z.hp = 5000;
        z.maxHp = 5000;
        z.baseSpeed = 0;
        z.state = 'CHASE_FLOW';
        z.enteredPlayableArea = true;

        w.fixedUpdateSolo(FIXED_DT, makeInput({ aimAngle: 0, fireJustPressed: true, fireHeld: true }));
        for (let t = 0; t < 35; t++) {
          w.fixedUpdateSolo(FIXED_DT, makeInput({ aimAngle: 0 }));
        }
        return 5000 - z.hp;
      };

      const closeDmg = testRange(100);
      const farDmg = testRange(320);
      const outOfRangeDmg = testRange(460);

      expect(closeDmg).toBeGreaterThan(farDmg);
      expect(farDmg).toBeGreaterThan(0);
      expect(outOfRangeDmg).toBe(0);
    } finally {
      aa12Stats.spreadRad = origSpread;
    }
  });

  it('M16A4 Burst Rifle fires a crisp 3-round burst from a single trigger pull', () => {
    const world = setupOpenRangeWorld();
    const p = world.getPrimaryPlayer();
    p.weapons[0] = createWeaponInstance('m16a4', false);
    const startMag = p.weapons[0].magAmmo;

    world.fixedUpdateSolo(FIXED_DT, makeInput({ aimAngle: 0, fireJustPressed: true }));
    for (let t = 0; t < 15; t++) {
      world.fixedUpdateSolo(FIXED_DT, makeInput({ aimAngle: 0 }));
    }

    expect(startMag - p.weapons[0].magAmmo).toBe(3);
    expect(p.stats.shotsFired).toBe(3);
  });

  it('MG-42 Belt LMG slows player movement via weapon weight and boosts massively on Pack-a-Punch', () => {
    const world = setupOpenRangeWorld();
    const p = world.getPrimaryPlayer();
    p.weapons[0] = createWeaponInstance('m1911', false);
    p.weapons[1] = createWeaponInstance('mg42', false);

    p.activeSlot = 0;
    world.fixedUpdateSolo(FIXED_DT, makeInput({ moveX: 1 }));
    const pistolSpeed = p.vx;

    p.activeSlot = 1;
    world.fixedUpdateSolo(FIXED_DT, makeInput({ moveX: 1 }));
    const lmgSpeed = p.vx;

    expect(pistolSpeed).toBeCloseTo(PLAYER_BASE_SPEED, 1);
    expect(lmgSpeed).toBeCloseTo(PLAYER_BASE_SPEED * 0.84, 1);

    const papMg42 = createWeaponInstance('mg42', true);
    expect(getWeaponStats(papMg42).magSize).toBe(200);
    expect(getWeaponStats(papMg42).reloadTime).toBeLessThan(getWeaponStats(p.weapons[1]!).reloadTime);
  });

  it('Tesla Arc Cannon chains lightning across 5 nearby zombies and Tempest DG-3 chains up to 8', () => {
    const runChainTest = (upgraded: boolean, zombieCount: number) => {
      const world = setupOpenRangeWorld();
      const events: GameEvent[] = [];
      world.events.subscribe((e) => events.push(e));
      const p = world.getPrimaryPlayer();
      p.weapons[0] = createWeaponInstance('tesla_arc', upgraded);

      const zombies = [];
      for (let i = 0; i < zombieCount; i++) {
        spawnZombieAtUnlockedBarricade(world);
        const z = world.state.zombies.filter((item) => item.active)[i];
        z.x = p.x + 120 + i * 32;
        z.y = p.y + (i % 2 === 0 ? 0 : 18);
        z.hp = 10000;
        z.maxHp = 10000;
        z.baseSpeed = 0;
        z.state = 'CHASE_FLOW';
        z.enteredPlayableArea = true;
        zombies.push(z);
      }

      world.fixedUpdateSolo(FIXED_DT, makeInput({ aimAngle: 0, fireJustPressed: true }));
      for (let t = 0; t < 25; t++) {
        world.fixedUpdateSolo(FIXED_DT, makeInput({ aimAngle: 0 }));
      }

      const damagedCount = zombies.filter((z) => z.hp < 10000).length;
      const chainEvent = events.find((e) => e.type === 'lightning_chain');
      return { damagedCount, chainEvent };
    };

    const baseRes = runChainTest(false, 8);
    expect(baseRes.damagedCount).toBe(6);
    expect(baseRes.chainEvent?.type).toBe('lightning_chain');
    if (baseRes.chainEvent?.type === 'lightning_chain') {
      expect(baseRes.chainEvent.segments.length).toBe(5);
    }

    const papRes = runChainTest(true, 10);
    expect(papRes.damagedCount).toBe(9);
    if (papRes.chainEvent?.type === 'lightning_chain') {
      expect(papRes.chainEvent.segments.length).toBe(8);
    }
  });

  it('keeps README.md in sync with every registered weapon, Pack-a-Punch name, and map', () => {
    expect(Object.keys(WEAPONS).length).toBe(13);
    for (const weapon of Object.values(WEAPONS)) {
      expect(readmeContent).toContain(weapon.name);
      expect(readmeContent).toContain(weapon.upgradedName);
    }
    for (const map of MAP_REGISTRY) {
      expect(readmeContent).toContain(map.name);
      expect(readmeContent).toContain(map.id);
    }
  });
});
