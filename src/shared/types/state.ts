import type { Player, PlayerStats, PowerUpDrop, Zombie } from './entities.ts';
import type { ZoneId } from './map.ts';

export type GameStatus = 'menu' | 'lobby' | 'playing' | 'paused' | 'gameover';
export type GameMode = 'solo' | 'coop';
export type LightingMode = 'current' | 'full';

export interface InteractPrompt {
  kind:
    | 'revive'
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

export type GameStats = PlayerStats;

export interface GameState {
  status: GameStatus;
  mode: GameMode;
  tick: number;
  elapsedSeconds: number;
  powerOn: boolean;
  lightingUnlocked: boolean;
  lightingMode: LightingMode;
  powerFlickerTimer: number;
  unlockedZones: Set<ZoneId>;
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
  localPlayerId: string;
  players: Player[];
  zombies: Zombie[];
  powerUpDrops: PowerUpDrop[];
}
