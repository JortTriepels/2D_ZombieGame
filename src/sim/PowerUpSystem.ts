import {
  POINTS_CARPENTER,
  POINTS_NUKE,
  POWERUP_DURATION_TIMED,
  POWERUP_LIFETIME,
  POWERUP_MAX_PER_ROUND,
  POWERUP_PICKUP_RADIUS,
} from '../config/constants.ts';
import { POWERUPS, rollPowerUpType } from '../config/powerups.ts';
import { getWeaponStats } from '../config/weapons.ts';
import { distSq } from '../core/Math2D.ts';
import type { PowerUpType } from '../types/map.ts';
import { killZombie } from './CombatSystem.ts';
import type { GameWorld } from './GameWorld.ts';

export function maybeSpawnPowerUp(world: GameWorld, x: number, y: number): boolean {
  if (world.state.round.powerUpsDroppedThisRound >= POWERUP_MAX_PER_ROUND) {
    return false;
  }
  // ~7.5% drop chance per interior kill
  if (Math.random() > 0.075) return false;

  const type = rollPowerUpType();
  spawnPowerUp(world, type, x, y);
  return true;
}

export function spawnPowerUp(world: GameWorld, type: PowerUpType, x: number, y: number): void {
  world.state.round.powerUpsDroppedThisRound++;
  world.state.powerUpDrops.push({
    id: world.nextDropId++,
    type,
    x,
    y,
    life: POWERUP_LIFETIME,
    maxLife: POWERUP_LIFETIME,
    bobPhase: Math.random() * Math.PI * 2,
  });
  world.events.emit({ type: 'powerup_spawned', powerUpType: type, x, y });
}

export function updatePowerUpSystem(world: GameWorld, dt: number): void {
  // Tick active timed power-ups
  if (world.state.activePowerUps.insta_kill > 0) {
    world.state.activePowerUps.insta_kill = Math.max(
      0,
      world.state.activePowerUps.insta_kill - dt
    );
  }
  if (world.state.activePowerUps.double_points > 0) {
    world.state.activePowerUps.double_points = Math.max(
      0,
      world.state.activePowerUps.double_points - dt
    );
  }

  const player = world.state.player;
  const pickupSq = (POWERUP_PICKUP_RADIUS + player.radius) ** 2;
  const drops = world.state.powerUpDrops;

  for (let i = drops.length - 1; i >= 0; i--) {
    const drop = drops[i];
    drop.life -= dt;
    drop.bobPhase += dt * 4.5;

    if (drop.life <= 0) {
      drops.splice(i, 1);
      continue;
    }

    if (distSq(player.x, player.y, drop.x, drop.y) <= pickupSq) {
      applyPowerUp(world, drop.type, drop.x, drop.y);
      drops.splice(i, 1);
    }
  }
}

export function applyPowerUp(world: GameWorld, type: PowerUpType, x: number, y: number): void {
  const cfg = POWERUPS[type];
  world.events.emit({ type: 'powerup_collected', powerUpType: type, x, y });

  switch (type) {
    case 'max_ammo': {
      for (const w of world.state.player.weapons) {
        if (!w) continue;
        const stats = getWeaponStats(w);
        w.magAmmo = stats.magSize;
        w.reserveAmmo = stats.maxReserve;
      }
      world.state.player.reloadTimer = 0;
      world.setAnnouncement(cfg.name, 'ALL WEAPONS REFILLED', cfg.glowColor, 2.3);
      break;
    }
    case 'insta_kill': {
      world.state.activePowerUps.insta_kill = POWERUP_DURATION_TIMED;
      world.setAnnouncement(cfg.name, 'LETHAL STRIKES FOR 30S', cfg.glowColor, 2.3);
      break;
    }
    case 'double_points': {
      world.state.activePowerUps.double_points = POWERUP_DURATION_TIMED;
      world.setAnnouncement(cfg.name, '2X POINTS FOR 30S', cfg.glowColor, 2.3);
      break;
    }
    case 'nuke': {
      world.state.nukeFlashTimer = 0.85;
      for (let i = 0; i < world.state.zombies.length; i++) {
        const z = world.state.zombies[i];
        if (!z.active) continue;
        killZombie(world, z, false, false, false);
      }
      world.awardPoints(POINTS_NUKE, x, y - 16, true);
      world.setAnnouncement(cfg.name, `+${POINTS_NUKE} BONUS POINTS`, cfg.glowColor, 2.6);
      break;
    }
    case 'carpenter': {
      for (let i = 0; i < world.map.barricades.length; i++) {
        const b = world.map.barricades[i];
        if (world.state.unlockedZones.has(b.zoneId)) {
          b.planks = b.maxPlanks;
          b.repairProgress = 0;
        }
      }
      world.awardPoints(POINTS_CARPENTER, x, y - 16, true);
      world.setAnnouncement(cfg.name, 'ALL BARRICADES REBUILT', cfg.glowColor, 2.3);
      break;
    }
  }
}
