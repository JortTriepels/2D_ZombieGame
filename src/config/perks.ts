import type { PerkId } from '../types/map.ts';

export interface PerkConfig {
  id: PerkId;
  name: string;
  shortLabel: string;
  description: string;
  cost: number;
  color: string;
  glowColor: string;
  badgeText: string;
}

export const PERKS: Record<PerkId, PerkConfig> = {
  vitality: {
    id: 'vitality',
    name: 'Vitality Brew',
    shortLabel: 'VITALITY',
    description: 'Increases max health from 100 to 225',
    cost: 2500,
    color: '#d93232',
    glowColor: '#ff5959',
    badgeText: '+HP',
  },
  sleight: {
    id: 'sleight',
    name: 'Sleight Soda',
    shortLabel: 'SLEIGHT',
    description: 'Reload weapons 2x faster',
    cost: 3000,
    color: '#2eb85c',
    glowColor: '#5eff96',
    badgeText: 'RLD',
  },
  trigger: {
    id: 'trigger',
    name: 'Trigger Tonic',
    shortLabel: 'TRIGGER',
    description: '+33% fire rate & +25% bullet damage',
    cost: 2000,
    color: '#e59f24',
    glowColor: '#ffd15c',
    badgeText: '2X',
  },
  stride: {
    id: 'stride',
    name: 'Stride Spritz',
    shortLabel: 'STRIDE',
    description: '+15% move speed & 2x sprint stamina',
    cost: 2000,
    color: '#3498db',
    glowColor: '#69c9ff',
    badgeText: 'SPD',
  },
};

export const PERK_LIST: PerkConfig[] = Object.values(PERKS);
