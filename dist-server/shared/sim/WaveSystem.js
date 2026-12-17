import { ZOMBIE_RADIUS } from "../config/constants.js";
import { getMaxActiveZombies, getSpawnIntervalForRound, getZombieHpForRound, pickZombieArchetype, } from "../config/rounds.js";
import { distSq } from "../core/Math2D.js";
export function updateWaveSystem(world, dt) {
    const round = world.state.round;
    if (round.phase === 'intermission') {
        round.phaseTimer -= dt;
        if (round.phaseTimer <= 0) {
            round.phase = 'active';
            round.spawnTimer = 0.25;
            world.events.emit({ type: 'round_started', round: round.number });
        }
        return;
    }
    if (round.remainingToSpawn <= 0 && round.aliveCount <= 0) {
        world.events.emit({ type: 'round_cleared', round: round.number });
        world.triggerRoundIntermission(round.number + 1);
        return;
    }
    const playerCount = Math.max(1, world.getConnectedPlayers().length);
    const maxActive = getMaxActiveZombies(playerCount);
    if (round.remainingToSpawn > 0 && round.aliveCount < maxActive) {
        round.spawnTimer -= dt;
        if (round.spawnTimer <= 0) {
            const spawned = spawnZombieAtUnlockedBarricade(world);
            if (spawned) {
                round.remainingToSpawn--;
                round.aliveCount++;
            }
            round.spawnTimer = getSpawnIntervalForRound(round.number, playerCount);
        }
    }
}
export function spawnZombieAtUnlockedBarricade(world, forcedBarricade) {
    const slot = world.acquireZombieSlot();
    if (!slot)
        return false;
    const barricade = forcedBarricade ?? pickSpawnBarricade(world);
    if (!barricade)
        return false;
    const roundNum = world.state.round.number;
    const hp = getZombieHpForRound(roundNum);
    const { archetype, speed } = pickZombieArchetype(roundNum);
    const jitterX = (Math.random() - 0.5) * 28;
    const jitterY = (Math.random() - 0.5) * 28;
    const sx = barricade.spawnX + jitterX;
    const sy = barricade.spawnY + jitterY;
    const extX = world.map.tileCenterX(barricade.exteriorTileX);
    const extY = world.map.tileCenterY(barricade.exteriorTileY);
    const facing = Math.atan2(extY - sy, extX - sx);
    slot.id = world.nextZombieId++;
    slot.active = true;
    slot.x = sx;
    slot.y = sy;
    slot.prevX = sx;
    slot.prevY = sy;
    slot.vx = 0;
    slot.vy = 0;
    slot.angle = facing;
    slot.prevAngle = facing;
    slot.radius = ZOMBIE_RADIUS;
    slot.hp = hp;
    slot.maxHp = hp;
    slot.baseSpeed = speed;
    slot.archetype = archetype;
    slot.state = 'SPAWN_EXTERIOR';
    slot.targetBarricadeId = barricade.id;
    slot.targetPlayerId = null;
    slot.stateTimer = 0;
    slot.attackCooldown = 0;
    slot.hitFlashTimer = 0;
    slot.walkPhase = Math.random() * Math.PI * 2;
    slot.enteredPlayableArea = false;
    slot.groanTimer = 2.5 + Math.random() * 6;
    return true;
}
function pickSpawnBarricade(world) {
    const unlocked = world.state.unlockedZones;
    const candidates = [];
    for (let i = 0; i < world.map.barricades.length; i++) {
        const b = world.map.barricades[i];
        if (unlocked.has(b.zoneId)) {
            candidates.push(b);
        }
    }
    if (candidates.length === 0)
        return null;
    const targets = world.getAlivePlayers();
    const refPlayers = targets.length > 0 ? targets : world.state.players;
    if (refPlayers.length === 0)
        return candidates[0];
    // Weight toward barricades closest to ANY alive player so split squads both feel pressure
    let totalWeight = 0;
    const weights = new Array(candidates.length);
    for (let i = 0; i < candidates.length; i++) {
        const b = candidates[i];
        let minDistSq = Infinity;
        for (let p = 0; p < refPlayers.length; p++) {
            const d2 = distSq(refPlayers[p].x, refPlayers[p].y, b.spawnX, b.spawnY);
            if (d2 < minDistSq)
                minDistSq = d2;
        }
        const w = 1 / (1 + minDistSq / 350000);
        weights[i] = w;
        totalWeight += w;
    }
    let r = Math.random() * totalWeight;
    for (let i = 0; i < candidates.length; i++) {
        r -= weights[i];
        if (r <= 0)
            return candidates[i];
    }
    return candidates[candidates.length - 1];
}
//# sourceMappingURL=WaveSystem.js.map