import { COOP_BULLET_HIT_FORGIVENESS, POINTS_BULLET_HIT, POINTS_KILL_BODY, POINTS_KILL_CRIT, POINTS_KILL_MELEE, ZOMBIE_CRIT_CORE_RATIO, } from "../config/constants.js";
import { clamp, segmentCircleDistance } from "../core/Math2D.js";
import { raycastBulletWall } from "../map/Collision.js";
import { maybeSpawnPowerUp } from "./PowerUpSystem.js";
export function updateCombatSystem(world, dt) {
    const projectiles = world.projectiles.items;
    const hitForgiveness = world.state.mode === 'coop' ? COOP_BULLET_HIT_FORGIVENESS : 0;
    for (let i = 0; i < projectiles.length; i++) {
        const p = projectiles[i];
        if (!p.active)
            continue;
        p.prevX = p.x;
        p.prevY = p.y;
        const stepX = p.vx * dt;
        const stepY = p.vy * dt;
        const stepDist = Math.hypot(stepX, stepY);
        let clippedByRange = false;
        if (p.maxRange > 0 && p.distanceTraveled + stepDist >= p.maxRange) {
            const remaining = Math.max(0, p.maxRange - p.distanceTraveled);
            const frac = stepDist > 1e-6 ? remaining / stepDist : 0;
            p.x += stepX * frac;
            p.y += stepY * frac;
            p.distanceTraveled = p.maxRange;
            clippedByRange = true;
        }
        else {
            p.x += stepX;
            p.y += stepY;
            p.distanceTraveled += stepDist;
        }
        p.life -= dt;
        if (p.life <= 0) {
            p.active = false;
            continue;
        }
        const wallHit = raycastBulletWall(world.map, p.prevX, p.prevY, p.x, p.y);
        const endX = wallHit ? wallHit.x : p.x;
        const endY = wallHit ? wallHit.y : p.y;
        const hitCandidates = [];
        const midX = (p.prevX + endX) * 0.5;
        const midY = (p.prevY + endY) * 0.5;
        const queryR = Math.hypot(endX - p.prevX, endY - p.prevY) * 0.5 + 26;
        const segDx = endX - p.prevX;
        const segDy = endY - p.prevY;
        const segLen = Math.hypot(segDx, segDy);
        const invSegLen = segLen > 1e-6 ? 1 / segLen : 0;
        const ux = segDx * invSegLen;
        const uy = segDy * invSegLen;
        world.zombieHash.queryRadius(midX, midY, queryR, (z) => {
            if (!z.active || p.hitZombieIds.has(z.id))
                return;
            const res = segmentCircleDistance(p.prevX, p.prevY, endX, endY, z.x, z.y);
            const hitRad = z.radius + (p.isWonder ? 6 : 2.5) + hitForgiveness;
            if (res.distSq <= hitRad * hitRad) {
                const critRad = z.radius * ZOMBIE_CRIT_CORE_RATIO;
                const perpDist = segLen > 1e-6
                    ? Math.abs((z.x - p.prevX) * uy - (z.y - p.prevY) * ux)
                    : Math.sqrt(res.distSq);
                const isCrit = !p.isWonder && perpDist <= critRad;
                hitCandidates.push({ zombie: z, t: res.t, isCrit, hitX: res.hitX, hitY: res.hitY });
            }
        });
        if (hitCandidates.length > 1) {
            hitCandidates.sort((a, b) => a.t - b.t);
        }
        const shotAngle = Math.atan2(p.vy, p.vx);
        const rangeMult = computeRangeFalloff(p);
        let stoppedByZombie = false;
        const shooter = world.getPlayer(p.ownerId);
        for (let h = 0; h < hitCandidates.length; h++) {
            const hit = hitCandidates[h];
            if (!hit.zombie.active)
                continue;
            p.hitZombieIds.add(hit.zombie.id);
            if (shooter)
                shooter.stats.shotsHit++;
            const baseDmg = p.damage * rangeMult;
            const dmg = hit.isCrit ? baseDmg * p.critMultiplier : baseDmg;
            damageZombie(world, p.ownerId, hit.zombie, dmg, hit.isCrit, false, shotAngle);
            if (p.chainCount > 0) {
                triggerLightningChain(world, p, hit.zombie, baseDmg);
                p.active = false;
                stoppedByZombie = true;
                break;
            }
            if (p.splashRadius > 0) {
                triggerSplashDamage(world, p, hit.hitX, hit.hitY, hit.zombie.id);
                p.active = false;
                stoppedByZombie = true;
                break;
            }
            if (p.pierceLeft > 0) {
                p.pierceLeft--;
                p.damage *= p.pierceFalloff;
            }
            else {
                p.active = false;
                stoppedByZombie = true;
                break;
            }
        }
        if (!stoppedByZombie) {
            if (wallHit) {
                if (p.splashRadius > 0) {
                    triggerSplashDamage(world, p, wallHit.x, wallHit.y, -1);
                }
                p.active = false;
            }
            else if (clippedByRange) {
                p.active = false;
            }
        }
    }
}
function computeRangeFalloff(p) {
    if (p.maxRange <= 0 || p.minRangeDamageRatio >= 1)
        return 1;
    if (p.distanceTraveled <= p.falloffStart)
        return 1;
    const span = Math.max(1, p.maxRange - p.falloffStart);
    const t = clamp((p.distanceTraveled - p.falloffStart) / span, 0, 1);
    return 1 - t * (1 - p.minRangeDamageRatio);
}
function triggerLightningChain(world, p, primaryTarget, primaryDamage) {
    const visited = new Set([primaryTarget.id]);
    const segments = [];
    let curX = primaryTarget.x;
    let curY = primaryTarget.y;
    let hopDamage = primaryDamage * p.chainDamageRatio;
    const maxRangeSq = p.chainRange * p.chainRange;
    for (let hop = 0; hop < p.chainCount; hop++) {
        let bestTarget = null;
        let bestDistSq = maxRangeSq;
        world.zombieHash.queryRadius(curX, curY, p.chainRange + 20, (z) => {
            if (!z.active || visited.has(z.id))
                return;
            const dx = z.x - curX;
            const dy = z.y - curY;
            const dSq = dx * dx + dy * dy;
            if (dSq <= bestDistSq) {
                bestDistSq = dSq;
                bestTarget = z;
            }
        });
        if (!bestTarget)
            break;
        const nextZombie = bestTarget;
        visited.add(nextZombie.id);
        segments.push({ x1: curX, y1: curY, x2: nextZombie.x, y2: nextZombie.y });
        const arcAngle = Math.atan2(nextZombie.y - curY, nextZombie.x - curX);
        damageZombie(world, p.ownerId, nextZombie, hopDamage, false, false, arcAngle);
        curX = nextZombie.x;
        curY = nextZombie.y;
        hopDamage *= p.chainDamageRatio;
    }
    world.events.emit({
        type: 'lightning_chain',
        segments,
        color: p.color,
        upgraded: p.isUpgraded,
    });
}
function triggerSplashDamage(world, p, cx, cy, directZombieId) {
    world.events.emit({
        type: 'explosion',
        x: cx,
        y: cy,
        radius: p.splashRadius,
        color: p.color,
    });
    const rSq = p.splashRadius * p.splashRadius;
    world.zombieHash.queryRadius(cx, cy, p.splashRadius + 20, (z) => {
        if (!z.active || z.id === directZombieId)
            return;
        const dx = z.x - cx;
        const dy = z.y - cy;
        const dSq = dx * dx + dy * dy;
        if (dSq <= rSq) {
            const falloff = 1 - (Math.sqrt(dSq) / p.splashRadius) * 0.45;
            damageZombie(world, p.ownerId, z, p.splashDamage * falloff, false, false, Math.atan2(dy, dx));
        }
    });
}
export function damageZombie(world, attackerId, zombie, rawDamage, isCrit, isMelee, impactAngle) {
    if (!zombie.active)
        return false;
    const instaKill = world.state.activePowerUps.insta_kill > 0;
    const effectiveDamage = instaKill ? zombie.hp + 999 : rawDamage;
    zombie.hp -= effectiveDamage;
    zombie.hitFlashTimer = 0.1;
    if (!isMelee) {
        world.awardPoints(attackerId, POINTS_BULLET_HIT, zombie.x, zombie.y - 12, false);
    }
    const killed = zombie.hp <= 0;
    if (attackerId === world.state.localPlayerId) {
        world.state.hitMarkerTimer = killed ? 0.18 : 0.12;
        world.state.hitMarkerCrit = isCrit;
        world.state.hitMarkerKill = killed;
    }
    world.events.emit({
        type: 'zombie_hit',
        attackerId,
        x: zombie.x,
        y: zombie.y,
        angle: impactAngle,
        isCrit,
        isMelee,
        killed,
    });
    if (killed) {
        killZombie(world, attackerId, zombie, isCrit, isMelee, true);
    }
    return killed;
}
export function killZombie(world, attackerId, zombie, isCrit, isMelee, grantRewards) {
    if (!zombie.active)
        return;
    if (zombie.targetBarricadeId) {
        const b = world.map.barricadeById.get(zombie.targetBarricadeId);
        if (b && b.occupiedByZombieId === zombie.id) {
            b.occupiedByZombieId = null;
        }
    }
    zombie.active = false;
    world.state.round.aliveCount = Math.max(0, world.state.round.aliveCount - 1);
    const attacker = world.getPlayer(attackerId);
    if (attacker) {
        attacker.stats.kills++;
    }
    if (grantRewards) {
        if (isMelee) {
            if (attacker)
                attacker.stats.meleeKills++;
            world.awardPoints(attackerId, POINTS_KILL_MELEE, zombie.x, zombie.y - 16, true);
        }
        else if (isCrit) {
            if (attacker)
                attacker.stats.critKills++;
            world.awardPoints(attackerId, POINTS_KILL_CRIT, zombie.x, zombie.y - 16, true);
        }
        else {
            world.awardPoints(attackerId, POINTS_KILL_BODY, zombie.x, zombie.y - 16, false);
        }
        if (zombie.enteredPlayableArea) {
            maybeSpawnPowerUp(world, zombie.x, zombie.y);
        }
    }
}
//# sourceMappingURL=CombatSystem.js.map