import type { PerkId, PowerUpType, ZoneId } from './map.ts';
import type { LightingMode } from './state.ts';
import type { SoundProfile } from './weapons.ts';

export interface LightningSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export type GameEvent =
  | {
      type: 'weapon_fired';
      playerId: string;
      x: number;
      y: number;
      angle: number;
      soundProfile: SoundProfile;
      upgraded: boolean;
      muzzleColor: string;
      screenShake: number;
      pellets: number;
      tracerColor?: string;
      isSniper?: boolean;
      isWonder?: boolean;
      isTesla?: boolean;
    }
  | { type: 'weapon_empty'; playerId: string }
  | { type: 'weapon_reload_start'; playerId: string; duration: number; soundProfile: SoundProfile }
  | { type: 'weapon_reload_done'; playerId: string; soundProfile?: SoundProfile }
  | { type: 'weapon_swapped'; playerId: string }
  | { type: 'melee_swing'; playerId: string; x: number; y: number; angle: number }
  | {
      type: 'zombie_hit';
      attackerId: string;
      x: number;
      y: number;
      angle: number;
      isCrit: boolean;
      isMelee: boolean;
      killed: boolean;
    }
  | { type: 'explosion'; x: number; y: number; radius: number; color: string }
  | {
      type: 'lightning_chain';
      segments: LightningSegment[];
      color: string;
      upgraded: boolean;
    }
  | { type: 'player_damaged'; playerId: string; x: number; y: number; hp: number; maxHp: number }
  | { type: 'player_downed'; playerId: string; playerName: string; x: number; y: number }
  | { type: 'player_revived'; playerId: string; reviverId: string; playerName: string; x: number; y: number }
  | { type: 'player_bled_out'; playerId: string; playerName: string }
  | { type: 'player_respawned'; playerId: string; playerName: string; x: number; y: number }
  | { type: 'player_died' }
  | { type: 'points_gained'; playerId: string; amount: number; x: number; y: number; isCrit?: boolean }
  | { type: 'points_spent'; playerId: string; amount: number }
  | { type: 'plank_torn'; x: number; y: number }
  | { type: 'plank_repaired'; playerId: string; x: number; y: number; earnedPoints: boolean }
  | { type: 'door_opened'; playerId: string; x: number; y: number; label: string; zones: [ZoneId, ZoneId] }
  | { type: 'power_switched_on'; playerId: string; x: number; y: number }
  | { type: 'lighting_toggled'; mode: LightingMode }
  | { type: 'lighting_locked' }
  | { type: 'perk_purchased'; playerId: string; perkId: PerkId; x: number; y: number }
  | { type: 'mystery_box_rolled'; playerId: string; x: number; y: number }
  | { type: 'mystery_box_claimed'; playerId: string; x: number; y: number; weaponName: string }
  | { type: 'weapon_upgraded'; playerId: string; x: number; y: number; weaponName: string }
  | { type: 'powerup_spawned'; powerUpType: PowerUpType; x: number; y: number }
  | { type: 'powerup_collected'; playerId: string; powerUpType: PowerUpType; x: number; y: number }
  | { type: 'round_started'; round: number }
  | { type: 'round_cleared'; round: number }
  | { type: 'zombie_groan'; x: number; y: number };
