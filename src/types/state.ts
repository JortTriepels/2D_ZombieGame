import type { Player, PowerUpDrop, Zombie } from './entities.ts';
import type { ZoneId } from './map.ts';

export type GameStatus = 'menu' | 'playing' | 'paused' | 'gameover';
export type LightingMode = 'current' | 'full';

export interface InteractPrompt {
  kind:
    | 'door'
    | 'barricade'
    | 'wall_buy'
    | 'mystery_box'
    | 'perk_machine'
    | 'power_switch'
    | 'upgrade_station';
  text: string;
  subtext?: string;
  worldX: number;
  worldY: number;
  progress?: number;
  canAfford: boolean;
  holdRequired: boolean;
}

export interface RoundState {
  number: number;
  phase: 'intermission' | 'active';
  phaseTimer: number;
  totalForRound: number;
  remainingToSpawn: number;
  aliveCount: number;
  spawnTimer: number;
  powerUpsDroppedThisRound: number;
}

export interface GameStats {
  kills: number;
  critKills: number;
  meleeKills: number;
  shotsFired: number;
  shotsHit: number;
  totalPointsEarned: number;
  doorsOpened: number;
}

export interface GameState {
  status: GameStatus;
  tick: number;
  elapsedSeconds: number;
  powerOn: boolean;
  lightingUnlocked: boolean;
  lightingMode: LightingMode;
  powerFlickerTimer: number;
  unlockedZones: Set<ZoneId>;
  points: number;
  roundRepairPointsEarned: number;
  round: RoundState;
  activePowerUps: {
    insta_kill: number;
    double_points: number;
  };
  nukeFlashTimer: number;
  hitMarkerTimer: number;
  hitMarkerCrit: boolean;
  hitMarkerKill: boolean;
  announcement: {
    text: string;
    subtext: string;
    color: string;
    timer: number;
    duration: number;
  } | null;
  toast: {
    text: string;
    color: string;
    timer: number;
    duration: number;
  } | null;
  stats: GameStats;
  player: Player;
  zombies: Zombie[];
  powerUpDrops: PowerUpDrop[];
  activePrompt: InteractPrompt | null;
}
