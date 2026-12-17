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
      world.events.emit({ type: 'weapon_reload_done' });
    }
    return;
  }

  // Manual reload request
  if (input.reloadJustPressed) {
    startReload(world, activeWeapon);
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

  fireActiveWeapon(world, activeWeapon);
}

export function startReload(world: GameWorld, weapon: WeaponInstance): boolean {
  const player = world.state.player;
  const stats = getWeaponStats(weapon);
  if (player.reloadTimer > 0) return false;
  if (weapon.magAmmo >= stats.magSize || weapon.reserveAmmo <= 0) return false;

  const hasSleight = player.perks.has('sleight');
  const duration = hasSleight ? stats.reloadTime * 0.5 : stats.reloadTime;
  player.reloadTimer = duration;
  player.reloadDuration = duration;
  world.events.emit({ type: 'weapon_reload_start', duration });
  return true;
}

function fireActiveWeapon(world: GameWorld, weapon: WeaponInstance): void {
  const player = world.state.player;
  const stats = getWeaponStats(weapon);
  const hasTrigger = player.perks.has('trigger');

  weapon.magAmmo--;
  world.state.stats.shotsFired++;

  const effectiveRpm = hasTrigger ? stats.rpm * 1.33 : stats.rpm;
  player.fireCooldown = 60 / effectiveRpm;

  const damageMult = hasTrigger ? 1.25 : 1.0;
  const moving = Math.hypot(player.vx, player.vy) > 20;
  const totalSpread =
    stats.spreadRad + (moving ? stats.moveSpreadPenalty : 0) + player.recoilBloom;

  const muzzleDist = player.radius + stats.barrelLength;
  const muzzleX = player.x + Math.cos(player.angle) * muzzleDist;
  const muzzleY = player.y + Math.sin(player.angle) * muzzleDist;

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
    proj.splashRadius = stats.splashRadius;
    proj.splashDamage = stats.splashDamage * damageMult;
    proj.maxLife = stats.splashRadius > 0 ? 1.35 : 0.85;
    proj.life = proj.maxLife;
    proj.color = stats.tracerColor;
    proj.isWonder = stats.soundProfile === 'wonder';
    proj.isUpgraded = weapon.upgraded;
    proj.hitZombieIds.clear();
  }

  player.recoilBloom = Math.min(0.11, player.recoilBloom + 0.015);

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
    startReload(world, weapon);
  }
}
