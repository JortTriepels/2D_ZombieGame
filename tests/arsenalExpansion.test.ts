import { describe, expect, it } from 'vitest';
import readmeContent from '../README.md?raw';
import { FIXED_DT, PLAYER_BASE_SPEED } from '../src/config/constants.ts';
import { MAP_REGISTRY } from '../src/config/maps/index.ts';
import { WEAPONS, createWeaponInstance, getWeaponStats } from '../src/config/weapons.ts';
import type { InputSnapshot } from '../src/core/InputManager.ts';
import { GameWorld } from '../src/sim/GameWorld.ts';
import { spawnZombieAtUnlockedBarricade } from '../src/sim/WaveSystem.ts';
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

function setupOpenRangeWorld(): GameWorld {
  const world = new GameWorld();
  world.reset(true);
  for (const d of world.map.doors) world.map.openDoor(d);
  world.state.round.phase = 'active';
  world.state.round.remainingToSpawn = 50;
  world.state.round.spawnTimer = 999;
  // Open horizontal lane in Spawn Lobby (y = 25, x = 5..19 is clear floor)
  world.state.player.x = world.map.tileCenterX(5);
  world.state.player.y = world.map.tileCenterY(25);
  return world;
}

describe('5-Weapon Arsenal Expansion Mechanics', () => {
  it('AX-50 Sniper pierces multiple aligned zombies without double-hitting and applies pierce falloff', () => {
    const world = setupOpenRangeWorld();
    world.state.player.weapons[0] = createWeaponInstance('ax50', false);
    world.state.player.activeSlot = 0;

    const sniperStats = getWeaponStats(world.state.player.weapons[0]);
    const origSpread = sniperStats.spreadRad;
    sniperStats.spreadRad = 0;

    try {
      // Place 6 high-HP zombies lined up horizontally east of player
      const targets = [];
      for (let i = 0; i < 6; i++) {
        spawnZombieAtUnlockedBarricade(world);
        const z = world.state.zombies.filter((item) => item.active)[i];
        z.x = world.state.player.x + 110 + i * 48;
        z.y = world.state.player.y;
        z.prevX = z.x;
        z.prevY = z.y;
        z.hp = 5000;
        z.maxHp = 5000;
        z.baseSpeed = 0;
        z.state = 'CHASE_FLOW';
        z.enteredPlayableArea = true;
        targets.push(z);
      }

      // Fire 1 aimed sniper shot straight east
      const aimX = world.state.player.x + 600;
      const aimY = world.state.player.y;
      world.fixedUpdate(
        FIXED_DT,
        makeInput({ mouseWorldX: aimX, mouseWorldY: aimY, fireJustPressed: true, fireHeld: true })
      );
      for (let t = 0; t < 20; t++) {
        world.fixedUpdate(FIXED_DT, makeInput({ mouseWorldX: aimX, mouseWorldY: aimY }));
      }

      // Base AX-50 has pierceCount = 4 -> hits first 5 zombies (indices 0..4), stops before 6th (index 5)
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
    const world = setupOpenRangeWorld();
    world.state.player.weapons[0] = createWeaponInstance('aa12', false);

    // Zero spread for deterministic range check
    const aa12Stats = getWeaponStats(world.state.player.weapons[0]);
    const origSpread = aa12Stats.spreadRad;
    aa12Stats.spreadRad = 0;

    try {
      const testRange = (distPx: number): number => {
        const w = setupOpenRangeWorld();
        w.state.player.weapons[0] = createWeaponInstance('aa12', false);
        spawnZombieAtUnlockedBarricade(w);
        const z = w.state.zombies.find((item) => item.active)!;
        z.x = w.state.player.x + distPx;
        z.y = w.state.player.y;
        z.hp = 5000;
        z.maxHp = 5000;
        z.baseSpeed = 0;
        z.state = 'CHASE_FLOW';
        z.enteredPlayableArea = true;

        w.fixedUpdate(
          FIXED_DT,
          makeInput({
            mouseWorldX: z.x,
            mouseWorldY: z.y,
            fireJustPressed: true,
            fireHeld: true,
          })
        );
        for (let t = 0; t < 35; t++) {
          w.fixedUpdate(FIXED_DT, makeInput({ mouseWorldX: z.x, mouseWorldY: z.y }));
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
    world.state.player.weapons[0] = createWeaponInstance('m16a4', false);
    const startMag = world.state.player.weapons[0].magAmmo;

    const aimX = world.state.player.x + 300;
    const aimY = world.state.player.y;
    // Single click on tick 0, released immediately on subsequent ticks
    world.fixedUpdate(
      FIXED_DT,
      makeInput({ mouseWorldX: aimX, mouseWorldY: aimY, fireJustPressed: true })
    );
    for (let t = 0; t < 15; t++) {
      world.fixedUpdate(FIXED_DT, makeInput({ mouseWorldX: aimX, mouseWorldY: aimY }));
    }

    expect(startMag - world.state.player.weapons[0].magAmmo).toBe(3);
    expect(world.state.stats.shotsFired).toBe(3);
  });

  it('MG-42 Belt LMG slows player movement via weapon weight and boosts massively on Pack-a-Punch', () => {
    const world = setupOpenRangeWorld();
    world.state.player.weapons[0] = createWeaponInstance('m1911', false);
    world.state.player.weapons[1] = createWeaponInstance('mg42', false);

    // Measure walk velocity with pistol (1.0x)
    world.state.player.activeSlot = 0;
    world.fixedUpdate(FIXED_DT, makeInput({ moveX: 1, mouseWorldX: 900, mouseWorldY: 900 }));
    const pistolSpeed = world.state.player.vx;

    // Measure walk velocity with MG-42 (0.84x)
    world.state.player.activeSlot = 1;
    world.fixedUpdate(FIXED_DT, makeInput({ moveX: 1, mouseWorldX: 900, mouseWorldY: 900 }));
    const lmgSpeed = world.state.player.vx;

    expect(pistolSpeed).toBeCloseTo(PLAYER_BASE_SPEED, 1);
    expect(lmgSpeed).toBeCloseTo(PLAYER_BASE_SPEED * 0.84, 1);

    const papMg42 = createWeaponInstance('mg42', true);
    expect(getWeaponStats(papMg42).magSize).toBe(200);
    expect(getWeaponStats(papMg42).reloadTime).toBeLessThan(getWeaponStats(world.state.player.weapons[1]!).reloadTime);
  });

  it('Tesla Arc Cannon chains lightning across 5 nearby zombies and Tempest DG-3 chains up to 8', () => {
    const runChainTest = (upgraded: boolean, zombieCount: number) => {
      const world = setupOpenRangeWorld();
      const events: GameEvent[] = [];
      world.events.subscribe((e) => events.push(e));
      world.state.player.weapons[0] = createWeaponInstance('tesla_arc', upgraded);

      const zombies = [];
      for (let i = 0; i < zombieCount; i++) {
        spawnZombieAtUnlockedBarricade(world);
        const z = world.state.zombies.filter((item) => item.active)[i];
        z.x = world.state.player.x + 120 + i * 32;
        z.y = world.state.player.y + (i % 2 === 0 ? 0 : 18);
        z.hp = 10000;
        z.maxHp = 10000;
        z.baseSpeed = 0;
        z.state = 'CHASE_FLOW';
        z.enteredPlayableArea = true;
        zombies.push(z);
      }

      const aimX = zombies[0].x;
      const aimY = zombies[0].y;
      world.fixedUpdate(
        FIXED_DT,
        makeInput({ mouseWorldX: aimX, mouseWorldY: aimY, fireJustPressed: true })
      );
      for (let t = 0; t < 25; t++) {
        world.fixedUpdate(FIXED_DT, makeInput({ mouseWorldX: aimX, mouseWorldY: aimY }));
      }

      const damagedCount = zombies.filter((z) => z.hp < 10000).length;
      const chainEvent = events.find((e) => e.type === 'lightning_chain');
      return { damagedCount, chainEvent };
    };

    // Base Tesla Arc Cannon: primary + 5 jumps = 6 zombies hit
    const baseRes = runChainTest(false, 8);
    expect(baseRes.damagedCount).toBe(6);
    expect(baseRes.chainEvent?.type).toBe('lightning_chain');
    if (baseRes.chainEvent?.type === 'lightning_chain') {
      expect(baseRes.chainEvent.segments.length).toBe(5);
    }

    // Pack-a-Punched Tempest DG-3: primary + 8 jumps = 9 zombies hit
    const papRes = runChainTest(true, 10);
    expect(papRes.damagedCount).toBe(9);
    if (papRes.chainEvent?.type === 'lightning_chain') {
      expect(papRes.chainEvent.segments.length).toBe(8);
    }
  });

  it('keeps README.md in sync with every registered weapon, Pack-a-Punch name, and map', () => {
    const readme = readmeContent;

    expect(Object.keys(WEAPONS).length).toBe(13);
    for (const weapon of Object.values(WEAPONS)) {
      expect(readme).toContain(weapon.name);
      expect(readme).toContain(weapon.upgradedName);
    }

    for (const map of MAP_REGISTRY) {
      expect(readme).toContain(map.name);
      expect(readme).toContain(map.id);
    }
  });
});
