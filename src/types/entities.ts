import type { PerkId, PowerUpType } from './map.ts';
import type { WeaponInstance } from './weapons.ts';

export type ZombieState =
  | 'SPAWN_EXTERIOR'
  | 'APPROACH_WINDOW'
  | 'TEAR_BARRICADE'
  | 'ENTER_WINDOW'
  | 'CHASE_FLOW'
  | 'ATTACK_MELEE';

export type ZombieArchetype = 'walker' | 'jogger' | 'sprinter';

export interface Player {
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  angle: number;
  prevAngle: number;
  radius: number;
  hp: number;
  maxHp: number;
  timeSinceDamaged: number;
  stamina: number;
  maxStamina: number;
  staminaExhausted: boolean;
  isSprinting: boolean;
  weapons: [WeaponInstance, WeaponInstance | null];
  activeSlot: 0 | 1;
  fireCooldown: number;
  burstRemaining: number;
  burstTimer: number;
  reloadTimer: number;
  reloadDuration: number;
  meleeCooldown: number;
  meleeAnimTimer: number;
  perks: Set<PerkId>;
  recoilBloom: number;
  walkPhase: number;
  hitFlashTimer: number;
}

export interface Zombie {
  id: number;
  active: boolean;
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  angle: number;
  prevAngle: number;
  radius: number;
  hp: number;
  maxHp: number;
  baseSpeed: number;
  archetype: ZombieArchetype;
  state: ZombieState;
  targetBarricadeId: string | null;
  stateTimer: number;
  attackCooldown: number;
  hitFlashTimer: number;
  walkPhase: number;
  enteredPlayableArea: boolean;
  vaultStartX: number;
  vaultStartY: number;
  vaultEndX: number;
  vaultEndY: number;
  groanTimer: number;
}

export interface Projectile {
  active: boolean;
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  damage: number;
  critMultiplier: number;
  pierceLeft: number;
  pierceFalloff: number;
  distanceTraveled: number;
  maxRange: number;
  falloffStart: number;
  minRangeDamageRatio: number;
  splashRadius: number;
  splashDamage: number;
  chainCount: number;
  chainRange: number;
  chainDamageRatio: number;
  life: number;
  maxLife: number;
  color: string;
  isWonder: boolean;
  isTesla: boolean;
  isSniper: boolean;
  isUpgraded: boolean;
  hitZombieIds: Set<number>;
}

export interface PowerUpDrop {
  id: number;
  type: PowerUpType;
  x: number;
  y: number;
  life: number;
  maxLife: number;
  bobPhase: number;
}

export interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  drag: number;
  kind: 'spark' | 'blood' | 'wood' | 'smoke' | 'ring' | 'casing';
  angle: number;
  spin: number;
}

export interface FloatingText {
  active: boolean;
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  scale: number;
  life: number;
  maxLife: number;
}
