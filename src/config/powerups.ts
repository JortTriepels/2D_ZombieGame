import type { PowerUpType } from '../types/map.ts';

export interface PowerUpConfig {
  type: PowerUpType;
  name: string;
  shortLabel: string;
  color: string;
  glowColor: string;
  weight: number;
  timed: boolean;
}

export const POWERUPS: Record<PowerUpType, PowerUpConfig> = {
  max_ammo: {
    type: 'max_ammo',
    name: 'MAX AMMO',
    shortLabel: 'AMMO',
    color: '#4de382',
    glowColor: '#7dffab',
    weight: 22,
    timed: false,
  },
  insta_kill: {
    type: 'insta_kill',
    name: 'INSTA-KILL',
    shortLabel: 'INSTA',
    color: '#ff4757',
    glowColor: '#ff7a85',
    weight: 22,
    timed: true,
  },
  double_points: {
    type: 'double_points',
    name: 'DOUBLE POINTS',
    shortLabel: '2X PTS',
    color: '#ffd32a',
    glowColor: '#ffe77a',
    weight: 24,
    timed: true,
  },
  nuke: {
    type: 'nuke',
    name: 'KABOOM!',
    shortLabel: 'NUKE',
    color: '#ff9f1a',
    glowColor: '#ffc866',
    weight: 16,
    timed: false,
  },
  carpenter: {
    type: 'carpenter',
    name: 'CARPENTER',
    shortLabel: 'REPAIR',
    color: '#54a0ff',
    glowColor: '#8ec5ff',
    weight: 16,
    timed: false,
  },
};

const POWERUP_LIST = Object.values(POWERUPS);

export function rollPowerUpType(): PowerUpType {
  const total = POWERUP_LIST.reduce((acc, p) => acc + p.weight, 0);
  let r = Math.random() * total;
  for (const item of POWERUP_LIST) {
    r -= item.weight;
    if (r <= 0) return item.type;
  }
  return 'max_ammo';
}
