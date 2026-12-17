import {
  MELEE_ANIM_TIME,
  MELEE_ARC_RAD,
  MELEE_COOLDOWN,
  MELEE_DAMAGE,
  MELEE_RANGE,
  PLAYER_BASE_SPEED,
  PLAYER_BASE_STAMINA,
  PLAYER_HP_REGEN_DELAY,
  PLAYER_HP_REGEN_RATE,
  PLAYER_KEYBOARD_TURN_SPEED,
  PLAYER_SPRINT_MULT,
  PLAYER_STAMINA_DRAIN,
  PLAYER_STAMINA_REGEN,
} from '../config/constants.ts';
import { getWeaponStats } from '../config/weapons.ts';
import type { InputSnapshot } from '../core/InputManager.ts';
import { clamp, normalizeAngle } from '../core/Math2D.ts';
import { moveCircleWithTileCollision } from '../map/Collision.ts';
import { damageZombie } from './CombatSystem.ts';
import type { GameWorld } from './GameWorld.ts';

export function updatePlayerSystem(world: GameWorld, dt: number, input: InputSnapshot): void {
  const player = world.state.player;
  const hasStride = player.perks.has('stride');

  // Update stamina pool for Stride perk
  player.maxStamina = hasStride ? PLAYER_BASE_STAMINA * 2 : PLAYER_BASE_STAMINA;

  // Aiming: optional keyboard rotation (O = left, P = right) or mouse world aim
  const turnDir = input.turnDir ?? 0;
  if (input.aimMode === 'keyboard' || turnDir !== 0) {
    if (turnDir !== 0) {
      player.angle = normalizeAngle(player.angle + turnDir * PLAYER_KEYBOARD_TURN_SPEED * dt);
    }
  } else {
    player.angle = Math.atan2(input.mouseWorldY - player.y, input.mouseWorldX - player.x);
  }

  const isMoving = Math.abs(input.moveX) > 0.01 || Math.abs(input.moveY) > 0.01;
  const wantsSprint = input.sprintHeld && isMoving && !input.fireHeld;

  if (wantsSprint && !player.staminaExhausted && player.stamina > 0) {
    player.isSprinting = true;
    player.stamina = Math.max(0, player.stamina - PLAYER_STAMINA_DRAIN * dt);
    if (player.stamina <= 0.5) {
      player.staminaExhausted = true;
      player.isSprinting = false;
    }
  } else {
    player.isSprinting = false;
    const regenRate = hasStride ? PLAYER_STAMINA_REGEN * 1.65 : PLAYER_STAMINA_REGEN;
    player.stamina = Math.min(player.maxStamina, player.stamina + regenRate * dt);
    if (player.staminaExhausted && player.stamina >= player.maxStamina * 0.28) {
      player.staminaExhausted = false;
    }
  }

  const activeWeapon = player.weapons[player.activeSlot] ?? player.weapons[0];
  const weaponWeightMult = getWeaponStats(activeWeapon).moveSpeedMult ?? 1.0;

  let speed = PLAYER_BASE_SPEED * weaponWeightMult;
  if (hasStride) speed *= 1.15;
  if (player.isSprinting) speed *= PLAYER_SPRINT_MULT;

  player.vx = input.moveX * speed;
  player.vy = input.moveY * speed;

  const moved = moveCircleWithTileCollision(
    world.map,
    player.x,
    player.y,
    player.vx * dt,
    player.vy * dt,
    player.radius,
    (tx, ty) => world.map.isSolidForPlayer(tx, ty)
  );
  player.x = moved.x;
  player.y = moved.y;

  if (isMoving) {
    player.walkPhase += dt * (player.isSprinting ? 14 : 9.5);
  }

  // Decay hit flash & bloom
  if (player.hitFlashTimer > 0) {
    player.hitFlashTimer = Math.max(0, player.hitFlashTimer - dt);
  }
  player.recoilBloom = Math.max(0, player.recoilBloom - dt * 0.22);

  // Health regeneration after delay
  player.timeSinceDamaged += dt;
  if (player.hp < player.maxHp && player.timeSinceDamaged >= PLAYER_HP_REGEN_DELAY) {
    player.hp = clamp(player.hp + PLAYER_HP_REGEN_RATE * dt, 0, player.maxHp);
  }

  // Melee cooldown & quick-knife strike
  if (player.meleeCooldown > 0) {
    player.meleeCooldown = Math.max(0, player.meleeCooldown - dt);
  }
  if (player.meleeAnimTimer > 0) {
    player.meleeAnimTimer = Math.max(0, player.meleeAnimTimer - dt);
  }

  if (input.meleeJustPressed && player.meleeCooldown <= 0) {
    performMeleeAttack(world);
  }
}

function performMeleeAttack(world: GameWorld): void {
  const player = world.state.player;
  player.meleeCooldown = MELEE_COOLDOWN;
  player.meleeAnimTimer = MELEE_ANIM_TIME;
  // Cancel reload & active burst on knife lunge (classic CoD reload-cancel!)
  player.reloadTimer = 0;
  player.burstRemaining = 0;
  player.burstTimer = 0;

  world.events.emit({
    type: 'melee_swing',
    x: player.x,
    y: player.y,
    angle: player.angle,
  });

  // Small forward lunge with wall safety
  const lunge = moveCircleWithTileCollision(
    world.map,
    player.x,
    player.y,
    Math.cos(player.angle) * 14,
    Math.sin(player.angle) * 14,
    player.radius,
    (tx, ty) => world.map.isSolidForPlayer(tx, ty)
  );
  player.x = lunge.x;
  player.y = lunge.y;

  const halfArc = MELEE_ARC_RAD * 0.5;
  let closestTarget: typeof world.state.zombies[number] | null = null;
  let closestDist = MELEE_RANGE + 18;

  for (let i = 0; i < world.state.zombies.length; i++) {
    const z = world.state.zombies[i];
    if (!z.active) continue;
    const dx = z.x - player.x;
    const dy = z.y - player.y;
    const d = Math.hypot(dx, dy);
    if (d > MELEE_RANGE + z.radius) continue;

    const angToZ = Math.atan2(dy, dx);
    if (Math.abs(normalizeAngle(angToZ - player.angle)) <= halfArc) {
      if (d < closestDist) {
        closestDist = d;
        closestTarget = z;
      }
    }
  }

  if (closestTarget) {
    damageZombie(world, closestTarget, MELEE_DAMAGE, false, true, player.angle);
  }
}

export function damagePlayer(world: GameWorld, amount: number): void {
  const player = world.state.player;
  if (world.state.status !== 'playing') return;

  player.hp = Math.max(0, player.hp - amount);
  player.timeSinceDamaged = 0;
  player.hitFlashTimer = 0.35;

  world.events.emit({
    type: 'player_damaged',
    x: player.x,
    y: player.y,
    hp: player.hp,
    maxHp: player.maxHp,
  });

  if (player.hp <= 0) {
    world.state.status = 'gameover';
    world.events.emit({ type: 'player_died' });
  }
}
