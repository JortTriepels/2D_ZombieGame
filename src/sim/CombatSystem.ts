import {
  POINTS_BULLET_HIT,
  POINTS_KILL_BODY,
  POINTS_KILL_CRIT,
  POINTS_KILL_MELEE,
  ZOMBIE_CRIT_CORE_RATIO,
} from '../config/constants.ts';
import { clamp, segmentCircleDistance } from '../core/Math2D.ts';
import { raycastBulletWall } from '../map/Collision.ts';
import type { Projectile, Zombie } from '../types/entities.ts';
import type { LightningSegment } from '../types/events.ts';
import type { GameWorld } from './GameWorld.ts';
import { maybeSpawnPowerUp } from './PowerUpSystem.ts';

export function updateCombatSystem(world: GameWorld, dt: number): void {
  const projectiles = world.projectiles.items;

  for (let i = 0; i < projectiles.length; i++) {
    const p = projectiles[i];
    if (!p.active) continue;

    p.prevX = p.x;
    p.prevY = p.y;
    const stepX = p.vx * dt;
    const stepY = p.vy * dt;
    const stepDist = Math.hypot(stepX, stepY);

    // Clamp final segment if projectile hits its hard maxRange this tick
    let clippedByRange = false;
    if (p.maxRange > 0 && p.distanceTraveled + stepDist >= p.maxRange) {
      const remaining = Math.max(0, p.maxRange - p.distanceTraveled);
      const frac = stepDist > 1e-6 ? remaining / stepDist : 0;
      p.x += stepX * frac;
      p.y += stepY * frac;
      p.distanceTraveled = p.maxRange;
      clippedByRange = true;
    } else {
      p.x += stepX;
      p.y += stepY;
      p.distanceTraveled += stepDist;
    }

    p.life -= dt;
    if (p.life <= 0) {
      p.active = false;
      continue;
    }

    // Check wall impact along segment
    const wallHit = raycastBulletWall(world.map, p.prevX, p.prevY, p.x, p.y);
    const endX = wallHit ? wallHit.x : p.x;
    const endY = wallHit ? wallHit.y : p.y;

    // Collect zombies intersected along segment, sorted by closest parameter t
    const hitCandidates: Array<{
      zombie: Zombie;
      t: number;
      isCrit: boolean;
      hitX: number;
      hitY: number;
    }> = [];
    const midX = (p.prevX + endX) * 0.5;
    const midY = (p.prevY + endY) * 0.5;
    const queryR = Math.hypot(endX - p.prevX, endY - p.prevY) * 0.5 + 24;

    const segDx = endX - p.prevX;
    const segDy = endY - p.prevY;
    const segLen = Math.hypot(segDx, segDy);
    const invSegLen = segLen > 1e-6 ? 1 / segLen : 0;
    const ux = segDx * invSegLen;
    const uy = segDy * invSegLen;

    world.zombieHash.queryRadius(midX, midY, queryR, (z) => {
      if (!z.active || p.hitZombieIds.has(z.id)) return;
      const res = segmentCircleDistance(p.prevX, p.prevY, endX, endY, z.x, z.y);
      const hitRad = z.radius + (p.isWonder ? 6 : 2.5);
      if (res.distSq <= hitRad * hitRad) {
        const critRad = z.radius * ZOMBIE_CRIT_CORE_RATIO;
        // Measure perpendicular distance to trajectory line so 60Hz tick boundaries
        // never turn a dead-center headshot into a body hit
        const perpDist =
          segLen > 1e-6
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

    for (let h = 0; h < hitCandidates.length; h++) {
      const hit = hitCandidates[h];
      if (!hit.zombie.active) continue;
      p.hitZombieIds.add(hit.zombie.id);
      world.state.stats.shotsHit++;

      const baseDmg = p.damage * rangeMult;
      const dmg = hit.isCrit ? baseDmg * p.critMultiplier : baseDmg;
      damageZombie(world, hit.zombie, dmg, hit.isCrit, false, shotAngle);

      // Chain-Lightning Wonder Weapon (Tesla Arc Cannon)
      if (p.chainCount > 0) {
        triggerLightningChain(world, p, hit.zombie, baseDmg);
        p.active = false;
        stoppedByZombie = true;
        break;
      }

      // Explosive Splash Wonder / PaP Weapon
      if (p.splashRadius > 0) {
        triggerSplashDamage(world, p, hit.hitX, hit.hitY, hit.zombie.id);
        p.active = false;
        stoppedByZombie = true;
        break;
      }

      // Piercing penetration (Sniper, Marksman, Heavy LMG, Upgraded Guns)
      if (p.pierceLeft > 0) {
        p.pierceLeft--;
        p.damage *= p.pierceFalloff;
      } else {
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
      } else if (clippedByRange) {
        p.active = false;
      }
    }
  }
}

function computeRangeFalloff(p: Projectile): number {
  if (p.maxRange <= 0 || p.minRangeDamageRatio >= 1) return 1;
  if (p.distanceTraveled <= p.falloffStart) return 1;
  const span = Math.max(1, p.maxRange - p.falloffStart);
  const t = clamp((p.distanceTraveled - p.falloffStart) / span, 0, 1);
  return 1 - t * (1 - p.minRangeDamageRatio);
}

function triggerLightningChain(
  world: GameWorld,
  p: Projectile,
  primaryTarget: Zombie,
  primaryDamage: number
): void {
  const visited = new Set<number>([primaryTarget.id]);
  const segments: LightningSegment[] = [];
  let curX = primaryTarget.x;
  let curY = primaryTarget.y;
  let hopDamage = primaryDamage * p.chainDamageRatio;
  const maxRangeSq = p.chainRange * p.chainRange;

  for (let hop = 0; hop < p.chainCount; hop++) {
    let bestTarget: Zombie | null = null;
    let bestDistSq = maxRangeSq;

    world.zombieHash.queryRadius(curX, curY, p.chainRange + 20, (z) => {
      if (!z.active || visited.has(z.id)) return;
      const dx = z.x - curX;
      const dy = z.y - curY;
      const dSq = dx * dx + dy * dy;
      if (dSq <= bestDistSq) {
        bestDistSq = dSq;
        bestTarget = z;
      }
    });

    if (!bestTarget) break;
    const nextZombie: Zombie = bestTarget;
    visited.add(nextZombie.id);
    segments.push({ x1: curX, y1: curY, x2: nextZombie.x, y2: nextZombie.y });

    const arcAngle = Math.atan2(nextZombie.y - curY, nextZombie.x - curX);
    damageZombie(world, nextZombie, hopDamage, false, false, arcAngle);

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

function triggerSplashDamage(
  world: GameWorld,
  p: Projectile,
  cx: number,
  cy: number,
  directZombieId: number
): void {
  world.events.emit({
    type: 'explosion',
    x: cx,
    y: cy,
    radius: p.splashRadius,
    color: p.color,
  });

  const rSq = p.splashRadius * p.splashRadius;
  world.zombieHash.queryRadius(cx, cy, p.splashRadius + 20, (z) => {
    if (!z.active || z.id === directZombieId) return;
    const dx = z.x - cx;
    const dy = z.y - cy;
    const dSq = dx * dx + dy * dy;
    if (dSq <= rSq) {
      const falloff = 1 - (Math.sqrt(dSq) / p.splashRadius) * 0.45;
      damageZombie(world, z, p.splashDamage * falloff, false, false, Math.atan2(dy, dx));
    }
  });
}

export function damageZombie(
  world: GameWorld,
  zombie: Zombie,
  rawDamage: number,
  isCrit: boolean,
  isMelee: boolean,
  impactAngle: number
): boolean {
  if (!zombie.active) return false;

  const instaKill = world.state.activePowerUps.insta_kill > 0;
  const effectiveDamage = instaKill ? zombie.hp + 999 : rawDamage;

  zombie.hp -= effectiveDamage;
  zombie.hitFlashTimer = 0.1;

  if (!isMelee) {
    world.awardPoints(POINTS_BULLET_HIT, zombie.x, zombie.y - 12, false);
  }

  const killed = zombie.hp <= 0;
  world.state.hitMarkerTimer = killed ? 0.18 : 0.12;
  world.state.hitMarkerCrit = isCrit;
  world.state.hitMarkerKill = killed;

  world.events.emit({
    type: 'zombie_hit',
    x: zombie.x,
    y: zombie.y,
    angle: impactAngle,
    isCrit,
    isMelee,
    killed,
  });

  if (killed) {
    killZombie(world, zombie, isCrit, isMelee, true);
  }
  return killed;
}

export function killZombie(
  world: GameWorld,
  zombie: Zombie,
  isCrit: boolean,
  isMelee: boolean,
  grantRewards: boolean
): void {
  if (!zombie.active) return;

  if (zombie.targetBarricadeId) {
    const b = world.map.barricadeById.get(zombie.targetBarricadeId);
    if (b && b.occupiedByZombieId === zombie.id) {
      b.occupiedByZombieId = null;
    }
  }

  zombie.active = false;
  world.state.round.aliveCount = Math.max(0, world.state.round.aliveCount - 1);
  world.state.stats.kills++;

  if (grantRewards) {
    if (isMelee) {
      world.state.stats.meleeKills++;
      world.awardPoints(POINTS_KILL_MELEE, zombie.x, zombie.y - 16, true);
    } else if (isCrit) {
      world.state.stats.critKills++;
      world.awardPoints(POINTS_KILL_CRIT, zombie.x, zombie.y - 16, true);
    } else {
      world.awardPoints(POINTS_KILL_BODY, zombie.x, zombie.y - 16, false);
    }

    if (zombie.enteredPlayableArea) {
      maybeSpawnPowerUp(world, zombie.x, zombie.y);
    }
  }
}
