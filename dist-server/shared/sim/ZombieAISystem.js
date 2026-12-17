import { TILE_SIZE, ZOMBIE_ATTACK_COOLDOWN, ZOMBIE_ATTACK_DAMAGE, ZOMBIE_ATTACK_RANGE, ZOMBIE_ATTACK_WINDUP, ZOMBIE_RADIUS, ZOMBIE_TEAR_TIME, ZOMBIE_VAULT_TIME, } from "../config/constants.js";
import { distSq, lerp, lerpAngle } from "../core/Math2D.js";
import { moveCircleWithTileCollision } from "../map/Collision.js";
import { damagePlayer } from "./PlayerSystem.js";
const flowSample = { x: 0, y: 0 };
function findNearestAlivePlayer(world, x, y) {
    let best = null;
    let bestDistSq = Infinity;
    const players = world.state.players;
    for (let i = 0; i < players.length; i++) {
        const p = players[i];
        if (!p.connected || p.lifeState !== 'alive')
            continue;
        const d2 = distSq(x, y, p.x, p.y);
        if (d2 < bestDistSq) {
            bestDistSq = d2;
            best = p;
        }
    }
    return best;
}
export function updateZombieAISystem(world, dt) {
    const zombies = world.state.zombies;
    for (let i = 0; i < zombies.length; i++) {
        const z = zombies[i];
        if (!z.active)
            continue;
        if (z.hitFlashTimer > 0) {
            z.hitFlashTimer = Math.max(0, z.hitFlashTimer - dt);
        }
        if (z.attackCooldown > 0) {
            z.attackCooldown = Math.max(0, z.attackCooldown - dt);
        }
        z.groanTimer -= dt;
        if (z.groanTimer <= 0) {
            z.groanTimer = 5 + Math.random() * 9;
            const nearest = findNearestAlivePlayer(world, z.x, z.y);
            if (nearest && Math.hypot(nearest.x - z.x, nearest.y - z.y) < 420) {
                world.events.emit({ type: 'zombie_groan', x: z.x, y: z.y });
            }
        }
        switch (z.state) {
            case 'SPAWN_EXTERIOR':
                z.state = 'APPROACH_WINDOW';
                break;
            case 'APPROACH_WINDOW':
                updateApproachWindow(world, z, dt);
                break;
            case 'TEAR_BARRICADE':
                updateTearBarricade(world, z, dt);
                break;
            case 'ENTER_WINDOW':
                updateEnterWindow(world, z, dt);
                break;
            case 'CHASE_FLOW':
                updateChaseFlow(world, z, dt);
                break;
            case 'ATTACK_MELEE':
                updateAttackMelee(world, z, dt);
                break;
        }
    }
}
function updateApproachWindow(world, z, dt) {
    const barricade = z.targetBarricadeId
        ? world.map.barricadeById.get(z.targetBarricadeId)
        : undefined;
    if (!barricade) {
        z.enteredPlayableArea = true;
        z.state = 'CHASE_FLOW';
        return;
    }
    const extX = world.map.tileCenterX(barricade.exteriorTileX);
    const extY = world.map.tileCenterY(barricade.exteriorTileY);
    const winX = world.map.tileCenterX(barricade.tileX);
    const winY = world.map.tileCenterY(barricade.tileY);
    let targetX = extX;
    let targetY = extY;
    const slotTakenByOther = barricade.occupiedByZombieId !== null && barricade.occupiedByZombieId !== z.id;
    if (slotTakenByOther && barricade.planks > 0) {
        const outX = extX - winX;
        const outY = extY - winY;
        const inv = 1 / Math.max(1, Math.hypot(outX, outY));
        const lateralSign = z.id % 2 === 0 ? 1 : -1;
        targetX = extX + outX * inv * 24 - outY * inv * 14 * lateralSign;
        targetY = extY + outY * inv * 24 + outX * inv * 14 * lateralSign;
    }
    const dx = targetX - z.x;
    const dy = targetY - z.y;
    const d = Math.hypot(dx, dy);
    if (d > 6) {
        const moveSpeed = Math.min(z.baseSpeed, d / Math.max(dt, 0.001));
        z.vx = (dx / d) * moveSpeed;
        z.vy = (dy / d) * moveSpeed;
        z.x += z.vx * dt;
        z.y += z.vy * dt;
        z.angle = lerpAngle(z.angle, Math.atan2(dy, dx), Math.min(1, dt * 10));
        z.walkPhase += dt * (z.baseSpeed * 0.1);
    }
    else {
        z.vx = 0;
        z.vy = 0;
        z.angle = lerpAngle(z.angle, Math.atan2(winY - z.y, winX - z.x), Math.min(1, dt * 12));
        if (barricade.planks <= 0) {
            beginVault(world, z, barricade.interiorTileX, barricade.interiorTileY);
        }
        else if (!slotTakenByOther) {
            barricade.occupiedByZombieId = z.id;
            z.state = 'TEAR_BARRICADE';
            z.stateTimer = ZOMBIE_TEAR_TIME;
        }
    }
}
function updateTearBarricade(world, z, dt) {
    const barricade = z.targetBarricadeId
        ? world.map.barricadeById.get(z.targetBarricadeId)
        : undefined;
    if (!barricade) {
        z.enteredPlayableArea = true;
        z.state = 'CHASE_FLOW';
        return;
    }
    const winX = world.map.tileCenterX(barricade.tileX);
    const winY = world.map.tileCenterY(barricade.tileY);
    z.angle = lerpAngle(z.angle, Math.atan2(winY - z.y, winX - z.x), Math.min(1, dt * 12));
    z.walkPhase += dt * 5;
    if (barricade.planks <= 0) {
        if (barricade.occupiedByZombieId === z.id) {
            barricade.occupiedByZombieId = null;
        }
        beginVault(world, z, barricade.interiorTileX, barricade.interiorTileY);
        return;
    }
    z.stateTimer -= dt;
    if (z.stateTimer <= 0) {
        barricade.planks = Math.max(0, barricade.planks - 1);
        barricade.repairProgress = 0;
        world.events.emit({ type: 'plank_torn', x: winX, y: winY });
        if (barricade.planks <= 0) {
            if (barricade.occupiedByZombieId === z.id) {
                barricade.occupiedByZombieId = null;
            }
            beginVault(world, z, barricade.interiorTileX, barricade.interiorTileY);
        }
        else {
            z.stateTimer = ZOMBIE_TEAR_TIME;
        }
    }
}
function beginVault(world, z, intTx, intTy) {
    z.state = 'ENTER_WINDOW';
    z.stateTimer = 0;
    z.vaultStartX = z.x;
    z.vaultStartY = z.y;
    z.vaultEndX = world.map.tileCenterX(intTx);
    z.vaultEndY = world.map.tileCenterY(intTy);
}
function updateEnterWindow(_world, z, dt) {
    z.stateTimer += dt;
    const t = Math.min(1, z.stateTimer / ZOMBIE_VAULT_TIME);
    const smooth = t * t * (3 - 2 * t);
    z.x = lerp(z.vaultStartX, z.vaultEndX, smooth);
    z.y = lerp(z.vaultStartY, z.vaultEndY, smooth);
    z.angle = Math.atan2(z.vaultEndY - z.vaultStartY, z.vaultEndX - z.vaultStartX);
    z.walkPhase += dt * 11;
    if (t >= 1) {
        z.enteredPlayableArea = true;
        z.targetBarricadeId = null;
        z.state = 'CHASE_FLOW';
        z.stateTimer = 0;
    }
}
function updateChaseFlow(world, z, dt) {
    const target = findNearestAlivePlayer(world, z.x, z.y);
    if (!target) {
        z.vx = 0;
        z.vy = 0;
        return;
    }
    const toPlayerX = target.x - z.x;
    const toPlayerY = target.y - z.y;
    const distToPlayer = Math.hypot(toPlayerX, toPlayerY);
    if (distToPlayer <= ZOMBIE_ATTACK_RANGE && z.attackCooldown <= 0) {
        z.state = 'ATTACK_MELEE';
        z.targetPlayerId = target.id;
        z.stateTimer = ZOMBIE_ATTACK_WINDUP;
        z.vx = 0;
        z.vy = 0;
        return;
    }
    let desiredX = 0;
    let desiredY = 0;
    if (distToPlayer < TILE_SIZE * 3.2 &&
        distToPlayer > 1 &&
        world.map.hasLineOfSight(z.x, z.y, target.x, target.y, true)) {
        desiredX = toPlayerX / distToPlayer;
        desiredY = toPlayerY / distToPlayer;
    }
    else if (world.flowField.sample(world.map, z.x, z.y, flowSample)) {
        desiredX = flowSample.x;
        desiredY = flowSample.y;
        if (desiredX === 0 && desiredY === 0 && distToPlayer > 1) {
            desiredX = toPlayerX / distToPlayer;
            desiredY = toPlayerY / distToPlayer;
        }
    }
    else if (distToPlayer > 1) {
        desiredX = toPlayerX / distToPlayer;
        desiredY = toPlayerY / distToPlayer;
    }
    // Zombie-to-zombie separation steering via SpatialHash
    let sepX = 0;
    let sepY = 0;
    const sepRadius = ZOMBIE_RADIUS * 2.2;
    const sepRadiusSq = sepRadius * sepRadius;
    world.zombieHash.queryRadius(z.x, z.y, sepRadius, (other) => {
        if (!other.active || other.id === z.id || !other.enteredPlayableArea)
            return;
        const dx = z.x - other.x;
        const dy = z.y - other.y;
        const dSq = dx * dx + dy * dy;
        if (dSq > 0.001 && dSq < sepRadiusSq) {
            const d = Math.sqrt(dSq);
            const strength = (sepRadius - d) / sepRadius;
            sepX += (dx / d) * strength;
            sepY += (dy / d) * strength;
        }
        else if (dSq <= 0.001) {
            const fallbackAng = (z.id * 1.618) % (Math.PI * 2);
            sepX += Math.cos(fallbackAng);
            sepY += Math.sin(fallbackAng);
        }
    });
    let steerX = desiredX + sepX * 1.35;
    let steerY = desiredY + sepY * 1.35;
    const steerLen = Math.hypot(steerX, steerY);
    if (steerLen > 1e-4) {
        steerX /= steerLen;
        steerY /= steerLen;
    }
    z.vx = steerX * z.baseSpeed;
    z.vy = steerY * z.baseSpeed;
    const moved = moveCircleWithTileCollision(world.map, z.x, z.y, z.vx * dt, z.vy * dt, z.radius, (tx, ty) => world.map.isSolidForInteriorZombie(tx, ty));
    z.x = moved.x;
    z.y = moved.y;
    const lookTarget = distToPlayer < TILE_SIZE * 2.5
        ? Math.atan2(toPlayerY, toPlayerX)
        : Math.atan2(steerY, steerX);
    z.angle = lerpAngle(z.angle, lookTarget, Math.min(1, dt * 10));
    z.walkPhase += dt * (z.baseSpeed * 0.11);
}
function updateAttackMelee(world, z, dt) {
    const target = (z.targetPlayerId ? world.getPlayer(z.targetPlayerId) : undefined) ??
        findNearestAlivePlayer(world, z.x, z.y);
    if (!target || !target.connected || target.lifeState !== 'alive') {
        z.targetPlayerId = null;
        z.state = 'CHASE_FLOW';
        return;
    }
    const dx = target.x - z.x;
    const dy = target.y - z.y;
    const distToPlayer = Math.hypot(dx, dy);
    z.angle = lerpAngle(z.angle, Math.atan2(dy, dx), Math.min(1, dt * 14));
    z.stateTimer -= dt;
    if (z.stateTimer <= 0) {
        if (distToPlayer <= ZOMBIE_ATTACK_RANGE + 14) {
            damagePlayer(world, target, ZOMBIE_ATTACK_DAMAGE);
        }
        z.attackCooldown = ZOMBIE_ATTACK_COOLDOWN;
        z.targetPlayerId = null;
        z.state = 'CHASE_FLOW';
    }
}
//# sourceMappingURL=ZombieAISystem.js.map