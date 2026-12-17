export type WeaponClass =
  | 'pistol'
  | 'smg'
  | 'shotgun'
  | 'rifle'
  | 'sniper'
  | 'lmg'
  | 'wonder';

export type FireMode = 'semi' | 'auto' | 'burst';

export type SoundProfile =
  | 'pistol'
  | 'smg'
  | 'shotgun'
  | 'auto_shotgun'
  | 'rifle'
  | 'burst_rifle'
  | 'sniper'
  | 'lmg'
  | 'heavy_lmg'
  | 'wonder'
  | 'tesla';

export type SilhouetteStyle =
  | 'pistol'
  | 'smg'
  | 'pump_shotgun'
  | 'drum_shotgun'
  | 'carbine'
  | 'assault_rifle'
  | 'burst_rifle'
  | 'sniper'
  | 'lmg'
  | 'heavy_lmg'
  | 'raygun'
  | 'tesla';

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
  pierceFalloff?: number;
  maxRange?: number;
  falloffStart?: number;
  minRangeDamageRatio?: number;
  moveSpeedMult?: number;
  burstCount?: number;
  burstInterval?: number;
  splashRadius: number;
  splashDamage: number;
  chainCount?: number;
  chainRange?: number;
  chainDamageRatio?: number;
  screenShake: number;
  tracerColor: string;
  muzzleColor: string;
  soundProfile: SoundProfile;
  silhouetteStyle?: SilhouetteStyle;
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
