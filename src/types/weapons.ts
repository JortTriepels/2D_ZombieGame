export type WeaponClass = 'pistol' | 'smg' | 'shotgun' | 'rifle' | 'lmg' | 'wonder';
export type FireMode = 'semi' | 'auto';

export interface WeaponStats {
  damage: number;
  critMultiplier: number;
  rpm: number;
  magSize: number;
  maxReserve: number;
  reloadTime: number;
  pellets: number;
  spreadRad: number;
  moveSpreadPenalty: number;
  projectileSpeed: number;
  pierceCount: number;
  splashRadius: number;
  splashDamage: number;
  screenShake: number;
  tracerColor: string;
  muzzleColor: string;
  soundProfile: WeaponClass;
  barrelLength: number;
  weaponColor: string;
  accentColor: string;
}

export interface WeaponConfig {
  id: string;
  name: string;
  upgradedName: string;
  weaponClass: WeaponClass;
  fireMode: FireMode;
  inMysteryBox: boolean;
  boxWeight: number;
  base: WeaponStats;
  upgraded: WeaponStats;
}

export interface WeaponInstance {
  configId: string;
  upgraded: boolean;
  magAmmo: number;
  reserveAmmo: number;
}
