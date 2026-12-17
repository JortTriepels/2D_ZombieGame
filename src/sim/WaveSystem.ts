import { MAX_ACTIVE_ZOMBIES, ZOMBIE_RADIUS } from '../config/constants.ts';
import {
  getSpawnIntervalForRound,
  getZombieHpForRound,
  pickZombieArchetype,
} from '../config/rounds.ts';
import { distSq } from '../core/Math2D.ts';
import type { Barricade } from '../types/map.ts';
import type { GameWorld } from './GameWorld.ts';

export function updateWaveSystem(world: GameWorld, dt: number): void {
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

  // Check for round completion
  if (round.remainingToSpawn <= 0 && round.aliveCount <= 0) {
    world.events.emit({ type: 'round_cleared', round: round.number });
    world.triggerRoundIntermission(round.number + 1);
    return;
  }

  // Spawn zombies up to concurrent active cap
  if (round.remainingToSpawn > 0 && round.aliveCount < MAX_ACTIVE_ZOMBIES) {
    round.spawnTimer -= dt;
    if (round.spawnTimer <= 0) {
      const spawned = spawnZombieAtUnlockedBarricade(world);
      if (spawned) {
        round.remainingToSpawn--;
        round.aliveCount++;
      }
      round.spawnTimer = getSpawnIntervalForRound(round.number);
    }
  }
}

export function spawnZombieAtUnlockedBarricade(
  world: GameWorld,
  forcedBarricade?: Barricade
): boolean {
  const slot = world.acquireZombieSlot();
  if (!slot) return false;

  const barricade = forcedBarricade ?? pickSpawnBarricade(world);
  if (!barricade) return false;

  const roundNum = world.state.round.number;
  const hp = getZombieHpForRound(roundNum);
  const { archetype, speed } = pickZombieArchetype(roundNum);

  // Small jitter around spawn tile so simultaneous spawns don't overlap identically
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
  slot.stateTimer = 0;
  slot.attackCooldown = 0;
  slot.hitFlashTimer = 0;
  slot.walkPhase = Math.random() * Math.PI * 2;
  slot.enteredPlayableArea = false;
  slot.groanTimer = 2.5 + Math.random() * 6;

  return true;
}

function pickSpawnBarricade(world: GameWorld): Barricade | null {
  const unlocked = world.state.unlockedZones;
  const candidates: Barricade[] = [];
  for (let i = 0; i < world.map.barricades.length; i++) {
    const b = world.map.barricades[i];
    if (unlocked.has(b.zoneId)) {
      candidates.push(b);
    }
  }
  if (candidates.length === 0) return null;

  // Weight toward closer active barricades so combat pressure stays lively across opened rooms
  const px = world.state.player.x;
  const py = world.state.player.y;
  let totalWeight = 0;
  const weights: number[] = new Array(candidates.length);

  for (let i = 0; i < candidates.length; i++) {
    const b = candidates[i];
    const d2 = distSq(px, py, b.spawnX, b.spawnY);
    const w = 1 / (1 + d2 / 350000);
    weights[i] = w;
    totalWeight += w;
  }

  let r = Math.random() * totalWeight;
  for (let i = 0; i < candidates.length; i++) {
    r -= weights[i];
    if (r <= 0) return candidates[i];
  }
  return candidates[candidates.length - 1];
}
