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
      x: number;
      y: number;
      angle: number;
      soundProfile: SoundProfile;
      upgraded: boolean;
      muzzleColor: string;
      screenShake: number;
      pellets: number;
    }
  | { type: 'weapon_empty' }
  | { type: 'weapon_reload_start'; duration: number; soundProfile: SoundProfile }
  | { type: 'weapon_reload_done'; soundProfile?: SoundProfile }
  | { type: 'weapon_swapped' }
  | { type: 'melee_swing'; x: number; y: number; angle: number }
  | {
      type: 'zombie_hit';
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
  | { type: 'player_damaged'; x: number; y: number; hp: number; maxHp: number }
  | { type: 'player_died' }
  | { type: 'points_gained'; amount: number; x: number; y: number; isCrit?: boolean }
  | { type: 'points_spent'; amount: number }
  | { type: 'plank_torn'; x: number; y: number }
  | { type: 'plank_repaired'; x: number; y: number; earnedPoints: boolean }
  | { type: 'door_opened'; x: number; y: number; label: string; zones: [ZoneId, ZoneId] }
  | { type: 'power_switched_on'; x: number; y: number }
  | { type: 'lighting_toggled'; mode: LightingMode }
  | { type: 'lighting_locked' }
  | { type: 'perk_purchased'; perkId: PerkId; x: number; y: number }
  | { type: 'mystery_box_rolled'; x: number; y: number }
  | { type: 'mystery_box_claimed'; x: number; y: number; weaponName: string }
  | { type: 'weapon_upgraded'; x: number; y: number; weaponName: string }
  | { type: 'powerup_spawned'; powerUpType: PowerUpType; x: number; y: number }
  | { type: 'powerup_collected'; powerUpType: PowerUpType; x: number; y: number }
  | { type: 'round_started'; round: number }
  | { type: 'round_cleared'; round: number }
  | { type: 'zombie_groan'; x: number; y: number };
