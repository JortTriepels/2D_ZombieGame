import { getWeaponConfig, getWeaponStats } from '../config/weapons.ts';
import type { InputSnapshot } from '../core/InputManager.ts';
import type { WeaponInstance } from '../types/weapons.ts';
import type { GameWorld } from './GameWorld.ts';

export function getActiveWeapon(world: GameWorld): WeaponInstance {
  const p = world.state.player;
  return p.weapons[p.activeSlot] ?? p.weapons[0];
}

export function updateWeaponSystem(world: GameWorld, dt: number, input: InputSnapshot): void {
  const player = world.state.player;
  const activeWeapon = getActiveWeapon(world);
  const cfg = getWeaponConfig(activeWeapon.configId);
  const stats = getWeaponStats(activeWeapon);

  if (player.fireCooldown > 0) {
    player.fireCooldown = Math.max(0, player.fireCooldown - dt);
  }

  // Weapon swap (Q, 1, 2, scroll wheel)
  if (input.swapJustPressed && player.weapons[1] !== null) {
    player.activeSlot = player.activeSlot === 0 ? 1 : 0;
    player.reloadTimer = 0;
    player.burstRemaining = 0;
    player.burstTimer = 0;
    player.fireCooldown = Math.max(player.fireCooldown, 0.14);
    world.events.emit({ type: 'weapon_swapped' });
    return;
  }

  // Ongoing reload progress
  if (player.reloadTimer > 0) {
    player.reloadTimer -= dt;
    if (player.reloadTimer <= 0) {
      player.reloadTimer = 0;
      const needed = stats.magSize - activeWeapon.magAmmo;
      const loaded = Math.min(needed, activeWeapon.reserveAmmo);
      activeWeapon.magAmmo += loaded;
      activeWeapon.reserveAmmo -= loaded;
      world.events.emit({ type: 'weapon_reload_done', soundProfile: stats.soundProfile });
    }
    return;
  }

  // Manual reload request
  if (input.reloadJustPressed) {
    startReload(world, activeWeapon);
    return;
  }

  // Continue in-progress 3-round burst
  if (player.burstRemaining > 0) {
    player.burstTimer -= dt;
    if (player.burstTimer <= 0) {
      if (activeWeapon.magAmmo > 0) {
        player.burstRemaining--;
        const burstFinished = player.burstRemaining === 0;
        fireSingleShot(world, activeWeapon, burstFinished);
        if (!burstFinished) {
          player.burstTimer = stats.burstInterval ?? 0.052;
        }
      } else {
        player.burstRemaining = 0;
        player.burstTimer = 0;
        if (activeWeapon.reserveAmmo > 0) {
          startReload(world, activeWeapon);
        }
      }
    }
    return;
  }

  // Fire handling
  const triggerPulled = cfg.fireMode === 'auto' ? input.fireHeld : input.fireJustPressed;
  if (!triggerPulled || player.fireCooldown > 0 || player.meleeAnimTimer > 0.08) {
    return;
  }

  if (activeWeapon.magAmmo <= 0) {
    if (activeWeapon.reserveAmmo > 0) {
      startReload(world, activeWeapon);
    } else if (input.fireJustPressed) {
      world.events.emit({ type: 'weapon_empty' });
    }
    return;
  }

  if (cfg.fireMode === 'burst') {
    const burstSize = stats.burstCount ?? 3;
    const moreToFire = Math.min(burstSize - 1, activeWeapon.magAmmo - 1);
    fireSingleShot(world, activeWeapon, moreToFire <= 0);
    if (moreToFire > 0) {
      player.burstRemaining = moreToFire;
      player.burstTimer = stats.burstInterval ?? 0.052;
    }
  } else {
    fireSingleShot(world, activeWeapon, true);
  }
}

export function startReload(world: GameWorld, weapon: WeaponInstance): boolean {
  const player = world.state.player;
  const stats = getWeaponStats(weapon);
  if (player.reloadTimer > 0) return false;
  if (weapon.magAmmo >= stats.magSize || weapon.reserveAmmo <= 0) return false;

  player.burstRemaining = 0;
  player.burstTimer = 0;
  const hasSleight = player.perks.has('sleight');
  const duration = hasSleight ? stats.reloadTime * 0.5 : stats.reloadTime;
  player.reloadTimer = duration;
  player.reloadDuration = duration;
  world.events.emit({
    type: 'weapon_reload_start',
    duration,
    soundProfile: stats.soundProfile,
  });
  return true;
}

function fireSingleShot(
  world: GameWorld,
  weapon: WeaponInstance,
  applyCooldown: boolean
): void {
  const player = world.state.player;
  const cfg = getWeaponConfig(weapon.configId);
  const stats = getWeaponStats(weapon);
  const hasTrigger = player.perks.has('trigger');

  weapon.magAmmo--;
  world.state.stats.shotsFired++;

  if (applyCooldown) {
    const effectiveRpm = hasTrigger ? stats.rpm * 1.33 : stats.rpm;
    player.fireCooldown = 60 / effectiveRpm;
  }

  const damageMult = hasTrigger ? 1.25 : 1.0;
  const moving = Math.hypot(player.vx, player.vy) > 20;
  const totalSpread =
    stats.spreadRad + (moving ? stats.moveSpreadPenalty : 0) + player.recoilBloom;

  const muzzleDist = player.radius + stats.barrelLength;
  const muzzleX = player.x + Math.cos(player.angle) * muzzleDist;
  const muzzleY = player.y + Math.sin(player.angle) * muzzleDist;

  const isTesla = (stats.chainCount ?? 0) > 0;
  const isSniper = cfg.weaponClass === 'sniper';

  for (let i = 0; i < stats.pellets; i++) {
    const spreadOffset = (Math.random() * 2 - 1) * totalSpread;
    const shotAngle = player.angle + spreadOffset;
    const proj = world.projectiles.acquire();
    proj.x = muzzleX;
    proj.y = muzzleY;
    proj.prevX = player.x + Math.cos(player.angle) * (player.radius * 0.6);
    proj.prevY = player.y + Math.sin(player.angle) * (player.radius * 0.6);
    proj.vx = Math.cos(shotAngle) * stats.projectileSpeed;
    proj.vy = Math.sin(shotAngle) * stats.projectileSpeed;
    proj.damage = stats.damage * damageMult;
    proj.critMultiplier = stats.critMultiplier;
    proj.pierceLeft = stats.pierceCount;
    proj.pierceFalloff = stats.pierceFalloff ?? 1.0;
    proj.distanceTraveled = 0;
    proj.maxRange = stats.maxRange ?? 0;
    proj.falloffStart = stats.falloffStart ?? 0;
    proj.minRangeDamageRatio = stats.minRangeDamageRatio ?? 1.0;
    proj.splashRadius = stats.splashRadius;
    proj.splashDamage = stats.splashDamage * damageMult;
    proj.chainCount = stats.chainCount ?? 0;
    proj.chainRange = stats.chainRange ?? 0;
    proj.chainDamageRatio = stats.chainDamageRatio ?? 0.9;
    proj.maxLife = stats.splashRadius > 0 || isTesla ? 1.35 : isSniper ? 1.1 : 0.85;
    proj.life = proj.maxLife;
    proj.color = stats.tracerColor;
    proj.isWonder = cfg.weaponClass === 'wonder';
    proj.isTesla = isTesla;
    proj.isSniper = isSniper;
    proj.isUpgraded = weapon.upgraded;
    proj.hitZombieIds.clear();
  }

  player.recoilBloom = Math.min(0.11, player.recoilBloom + (isSniper ? 0.025 : 0.014));

  world.events.emit({
    type: 'weapon_fired',
    x: muzzleX,
    y: muzzleY,
    angle: player.angle,
    soundProfile: stats.soundProfile,
    upgraded: weapon.upgraded,
    muzzleColor: stats.muzzleColor,
    screenShake: stats.screenShake,
    pellets: stats.pellets,
  });

  // Auto-reload on empty magazine if reserve ammo exists
  if (weapon.magAmmo === 0 && weapon.reserveAmmo > 0) {
    player.burstRemaining = 0;
    player.burstTimer = 0;
    startReload(world, weapon);
  }
}
