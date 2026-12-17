import { PLAYER_RADIUS, POINTS_CARPENTER, POINTS_NUKE, POWERUP_DURATION_TIMED, POWERUP_LIFETIME, POWERUP_MAX_PER_ROUND, POWERUP_PICKUP_RADIUS, } from "../config/constants.js";
import { POWERUPS, rollPowerUpType } from "../config/powerups.js";
import { getWeaponStats } from "../config/weapons.js";
import { distSq } from "../core/Math2D.js";
import { killZombie } from "./CombatSystem.js";
export function maybeSpawnPowerUp(world, x, y) {
    if (world.state.round.powerUpsDroppedThisRound >= POWERUP_MAX_PER_ROUND) {
        return false;
    }
    if (Math.random() > 0.075)
        return false;
    const type = rollPowerUpType();
    spawnPowerUp(world, type, x, y);
    return true;
}
export function spawnPowerUp(world, type, x, y) {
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
export function updatePowerUpSystem(world, dt) {
    if (world.state.activePowerUps.insta_kill > 0) {
        world.state.activePowerUps.insta_kill = Math.max(0, world.state.activePowerUps.insta_kill - dt);
    }
    if (world.state.activePowerUps.double_points > 0) {
        world.state.activePowerUps.double_points = Math.max(0, world.state.activePowerUps.double_points - dt);
    }
    const pickupSq = (POWERUP_PICKUP_RADIUS + PLAYER_RADIUS) ** 2;
    const drops = world.state.powerUpDrops;
    const players = world.state.players;
    for (let i = drops.length - 1; i >= 0; i--) {
        const drop = drops[i];
        drop.life -= dt;
        drop.bobPhase += dt * 4.5;
        if (drop.life <= 0) {
            drops.splice(i, 1);
            continue;
        }
        for (let pIdx = 0; pIdx < players.length; pIdx++) {
            const p = players[pIdx];
            if (!p.connected || p.lifeState !== 'alive')
                continue;
            if (distSq(p.x, p.y, drop.x, drop.y) <= pickupSq) {
                applyPowerUp(world, drop.type, drop.x, drop.y, p.id);
                drops.splice(i, 1);
                break;
            }
        }
    }
}
export function applyPowerUp(world, type, x, y, collectorId = world.state.localPlayerId) {
    const cfg = POWERUPS[type];
    world.events.emit({ type: 'powerup_collected', playerId: collectorId, powerUpType: type, x, y });
    switch (type) {
        case 'max_ammo': {
            for (const p of world.state.players) {
                if (!p.connected || p.lifeState === 'spectating')
                    continue;
                for (const w of p.weapons) {
                    if (!w)
                        continue;
                    const stats = getWeaponStats(w);
                    w.magAmmo = stats.magSize;
                    w.reserveAmmo = stats.maxReserve;
                }
                p.reloadTimer = 0;
            }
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
                if (!z.active)
                    continue;
                killZombie(world, collectorId, z, false, false, false);
            }
            for (const p of world.state.players) {
                if (!p.connected)
                    continue;
                world.awardPoints(p.id, POINTS_NUKE, p.x, p.y - 16, true);
            }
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
            for (const p of world.state.players) {
                if (!p.connected)
                    continue;
                world.awardPoints(p.id, POINTS_CARPENTER, p.x, p.y - 16, true);
            }
            world.setAnnouncement(cfg.name, 'ALL BARRICADES REBUILT', cfg.glowColor, 2.3);
            break;
        }
    }
}
//# sourceMappingURL=PowerUpSystem.js.map