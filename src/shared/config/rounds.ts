import { MAX_ACTIVE_ZOMBIES, MAX_ZOMBIE_POOL_SIZE } from './constants.ts';
import type { ZombieArchetype } from '../types/entities.ts';

export const INTERMISSION_DURATION = 5.5;

export function getZombiesForRound(round: number, playerCount = 1): number {
  const base = 6 + round * 3.5 + Math.pow(round, 1.35);
  const mult = 1 + Math.max(0, playerCount - 1) * 0.45;
  return Math.floor(base * mult);
}

export function getMaxActiveZombies(playerCount = 1): number {
  if (playerCount <= 1) return MAX_ACTIVE_ZOMBIES;
  return Math.min(MAX_ZOMBIE_POOL_SIZE, MAX_ACTIVE_ZOMBIES + (playerCount - 1) * 6);
}

export function getZombieHpForRound(round: number): number {
  if (round <= 1) return 150;
  if (round <= 9) {
    return 150 + (round - 1) * 100;
  }
  let hp = 950;
  for (let r = 10; r <= round; r++) {
    hp = Math.round(hp * 1.1);
  }
  return hp;
}

export function getSpawnIntervalForRound(round: number, playerCount = 1): number {
  const soloInterval = Math.max(0.28, 1.65 * Math.pow(0.9, round - 1));
  const speedUp = 1 + Math.max(0, playerCount - 1) * 0.25;
  return Math.max(0.18, soloInterval / speedUp);
}

export function pickZombieArchetype(
  round: number,
  rng: () => number = Math.random
): { archetype: ZombieArchetype; speed: number } {
  const roll = rng();
  if (round === 1) {
    return { archetype: 'walker', speed: 58 + rng() * 14 };
  }
  if (round === 2) {
    if (roll < 0.72) return { archetype: 'walker', speed: 62 + rng() * 16 };
    return { archetype: 'jogger', speed: 94 + rng() * 16 };
  }
  if (round <= 4) {
    if (roll < 0.35) return { archetype: 'walker', speed: 68 + rng() * 14 };
    if (roll < 0.85) return { archetype: 'jogger', speed: 98 + rng() * 18 };
    return { archetype: 'sprinter', speed: 136 + rng() * 16 };
  }
  const sprinterChance = Math.min(0.85, 0.25 + (round - 4) * 0.11);
  const joggerChance = Math.min(0.95, sprinterChance + 0.35);
  if (roll < sprinterChance) {
    const roundBoost = Math.min(26, (round - 5) * 2.2);
    return { archetype: 'sprinter', speed: 142 + roundBoost + rng() * 18 };
  }
  if (roll < joggerChance) {
    return { archetype: 'jogger', speed: 106 + rng() * 16 };
  }
  return { archetype: 'walker', speed: 76 + rng() * 14 };
}
