import { BLEEDOUT_DURATION, MELEE_ANIM_TIME, MELEE_ARC_RAD, MELEE_COOLDOWN, MELEE_DAMAGE, MELEE_RANGE, PLAYER_BASE_HP, PLAYER_BASE_SPEED, PLAYER_BASE_STAMINA, PLAYER_DOWNED_SPEED_MULT, PLAYER_HP_REGEN_DELAY, PLAYER_HP_REGEN_RATE, PLAYER_SPRINT_MULT, PLAYER_STAMINA_DRAIN, PLAYER_STAMINA_REGEN, } from "../config/constants.js";
import { getWeaponStats } from "../config/weapons.js";
import { clamp, normalizeAngle } from "../core/Math2D.js";
import { moveCircleWithTileCollision } from "../map/Collision.js";
import { damageZombie } from "./CombatSystem.js";
export function updatePlayerSystem(world, player, dt, input) {
    if (player.lifeState === 'spectating') {
        player.vx = 0;
        player.vy = 0;
        player.activePrompt = null;
        return;
    }
    if (player.hitFlashTimer > 0) {
        player.hitFlashTimer = Math.max(0, player.hitFlashTimer - dt);
    }
    if (player.invulnTimer > 0) {
        player.invulnTimer = Math.max(0, player.invulnTimer - dt);
    }
    // Clamp normalized input vector to prevent speed exploits over network
    let moveX = clamp(input.moveX, -1, 1);
    let moveY = clamp(input.moveY, -1, 1);
    const mag = Math.hypot(moveX, moveY);
    if (mag > 1) {
        moveX /= mag;
        moveY /= mag;
    }
    player.angle = Number.isFinite(input.aimAngle) ? normalizeAngle(input.aimAngle) : player.angle;
    // Downed state: slow crawl + bleed-out countdown (paused while being revived!)
    if (player.lifeState === 'downed') {
        player.isSprinting = false;
        player.activePrompt = null;
        player.reloadTimer = 0;
        player.burstRemaining = 0;
        const crawlSpeed = PLAYER_BASE_SPEED * PLAYER_DOWNED_SPEED_MULT;
        player.vx = moveX * crawlSpeed;
        player.vy = moveY * crawlSpeed;
        const moved = moveCircleWithTileCollision(world.map, player.x, player.y, player.vx * dt, player.vy * dt, player.radius, (tx, ty) => world.map.isSolidForPlayer(tx, ty));
        player.x = moved.x;
        player.y = moved.y;
        if (player.revivedByPlayerId === null) {
            player.bleedOutTimer -= dt;
            if (player.bleedOutTimer <= 0) {
                player.bleedOutTimer = 0;
                player.lifeState = 'spectating';
                player.reviveProgress = 0;
                world.events.emit({
                    type: 'player_bled_out',
                    playerId: player.id,
                    playerName: player.name,
                });
                world.checkAllDownedGameOver();
            }
        }
        return;
    }
    const hasStride = player.perks.has('stride');
    player.maxStamina = hasStride ? PLAYER_BASE_STAMINA * 2 : PLAYER_BASE_STAMINA;
    const isMoving = mag > 0.01;
    const wantsSprint = input.sprintHeld && isMoving && !input.fireHeld;
    if (wantsSprint && !player.staminaExhausted && player.stamina > 0) {
        player.isSprinting = true;
        player.stamina = Math.max(0, player.stamina - PLAYER_STAMINA_DRAIN * dt);
        if (player.stamina <= 0.5) {
            player.staminaExhausted = true;
            player.isSprinting = false;
        }
    }
    else {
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
    if (hasStride)
        speed *= 1.15;
    if (player.isSprinting)
        speed *= PLAYER_SPRINT_MULT;
    player.vx = moveX * speed;
    player.vy = moveY * speed;
    const moved = moveCircleWithTileCollision(world.map, player.x, player.y, player.vx * dt, player.vy * dt, player.radius, (tx, ty) => world.map.isSolidForPlayer(tx, ty));
    player.x = moved.x;
    player.y = moved.y;
    if (isMoving) {
        player.walkPhase += dt * (player.isSprinting ? 14 : 9.5);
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
        performMeleeAttack(world, player);
    }
}
function performMeleeAttack(world, player) {
    player.meleeCooldown = MELEE_COOLDOWN;
    player.meleeAnimTimer = MELEE_ANIM_TIME;
    player.reloadTimer = 0;
    player.burstRemaining = 0;
    player.burstTimer = 0;
    world.events.emit({
        type: 'melee_swing',
        playerId: player.id,
        x: player.x,
        y: player.y,
        angle: player.angle,
    });
    const lunge = moveCircleWithTileCollision(world.map, player.x, player.y, Math.cos(player.angle) * 14, Math.sin(player.angle) * 14, player.radius, (tx, ty) => world.map.isSolidForPlayer(tx, ty));
    player.x = lunge.x;
    player.y = lunge.y;
    const halfArc = MELEE_ARC_RAD * 0.5;
    let closestTarget = null;
    let closestDist = MELEE_RANGE + 18;
    for (let i = 0; i < world.state.zombies.length; i++) {
        const z = world.state.zombies[i];
        if (!z.active)
            continue;
        const dx = z.x - player.x;
        const dy = z.y - player.y;
        const d = Math.hypot(dx, dy);
        if (d > MELEE_RANGE + z.radius)
            continue;
        const angToZ = Math.atan2(dy, dx);
        if (Math.abs(normalizeAngle(angToZ - player.angle)) <= halfArc) {
            if (d < closestDist) {
                closestDist = d;
                closestTarget = z;
            }
        }
    }
    if (closestTarget) {
        damageZombie(world, player.id, closestTarget, MELEE_DAMAGE, false, true, player.angle);
    }
}
export function damagePlayer(world, player, amount) {
    if (world.state.status !== 'playing')
        return;
    if (player.lifeState !== 'alive' || player.invulnTimer > 0)
        return;
    player.hp = Math.max(0, player.hp - amount);
    player.timeSinceDamaged = 0;
    player.hitFlashTimer = 0.35;
    world.events.emit({
        type: 'player_damaged',
        playerId: player.id,
        x: player.x,
        y: player.y,
        hp: player.hp,
        maxHp: player.maxHp,
    });
    if (player.hp <= 0) {
        player.stats.downs++;
        const hasOtherAliveTeammate = world.state.mode === 'coop' &&
            world.state.players.some((other) => other.id !== player.id && other.connected && other.lifeState === 'alive');
        if (hasOtherAliveTeammate) {
            // Enter Downed state! Lose perks (classic CoD Zombies rule)
            player.lifeState = 'downed';
            player.bleedOutTimer = BLEEDOUT_DURATION;
            player.reviveProgress = 0;
            player.revivedByPlayerId = null;
            player.perks.clear();
            player.maxHp = PLAYER_BASE_HP;
            player.reloadTimer = 0;
            player.burstRemaining = 0;
            world.flowField.markDirty();
            world.events.emit({
                type: 'player_downed',
                playerId: player.id,
                playerName: player.name,
                x: player.x,
                y: player.y,
            });
        }
        else {
            // Solo death or final standing Co-op teammate downed -> Game Over
            player.lifeState = 'downed';
            world.state.status = 'gameover';
            world.events.emit({ type: 'player_died' });
        }
    }
}
//# sourceMappingURL=PlayerSystem.js.map