export const FIXED_DT = 1 / 60;
export const MAX_FRAME_DT = 0.1;
export const TILE_SIZE = 48;

export const PLAYER_RADIUS = 14;
export const PLAYER_BASE_SPEED = 185;
export const PLAYER_KEYBOARD_TURN_SPEED = 3.6; // rad/s (~206 deg/s) for O/P keyboard aiming
export const PLAYER_SPRINT_MULT = 1.48;
export const PLAYER_BASE_HP = 100;
export const PLAYER_VITALITY_HP = 225;
export const PLAYER_HP_REGEN_DELAY = 4.0;
export const PLAYER_HP_REGEN_RATE = 42;
export const PLAYER_BASE_STAMINA = 100;
export const PLAYER_STAMINA_DRAIN = 34;
export const PLAYER_STAMINA_REGEN = 26;

export const MELEE_RANGE = 52;
export const MELEE_ARC_RAD = Math.PI * 0.65;
export const MELEE_DAMAGE = 155; // One-hit kill on Round 1
export const MELEE_COOLDOWN = 0.55;
export const MELEE_ANIM_TIME = 0.2;

export const ZOMBIE_RADIUS = 15;
export const ZOMBIE_CRIT_CORE_RATIO = 0.35; // Inner 35% radius = precision bullseye crit
export const ZOMBIE_ATTACK_RANGE = 34;
export const ZOMBIE_ATTACK_DAMAGE = 45; // 3 hits to down at 100 HP, 5 hits with Vitality (225 HP)
export const ZOMBIE_ATTACK_WINDUP = 0.26;
export const ZOMBIE_ATTACK_COOLDOWN = 0.85;
export const ZOMBIE_TEAR_TIME = 1.1;
export const ZOMBIE_VAULT_TIME = 0.65;

export const BARRICADE_MAX_PLANKS = 6;
export const BARRICADE_REPAIR_TIME = 0.8;
export const BARRICADE_REPAIR_POINTS = 10;
export const BARRICADE_REPAIR_ROUND_CAP = 60;

export const INTERACT_RANGE = 68;
export const POWERUP_PICKUP_RADIUS = 28;
export const POWERUP_LIFETIME = 20;
export const POWERUP_DURATION_TIMED = 30;
export const POWERUP_MAX_PER_ROUND = 4;

export const STARTING_POINTS = 500;
export const POINTS_BULLET_HIT = 10;
export const POINTS_KILL_BODY = 50;
export const POINTS_KILL_CRIT = 100;
export const POINTS_KILL_MELEE = 130;
export const POINTS_NUKE = 400;
export const POINTS_CARPENTER = 200;

export const MAX_ACTIVE_ZOMBIES = 56;
export const MAX_PROJECTILES = 160;
export const MAX_PARTICLES = 420;
export const MAX_FLOATING_TEXTS = 64;
export const MAX_DECALS = 320;
