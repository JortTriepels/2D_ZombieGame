import {
  MAX_ACTIVE_ZOMBIES,
  MAX_PROJECTILES,
  PLAYER_BASE_HP,
  PLAYER_BASE_STAMINA,
  PLAYER_RADIUS,
  STARTING_POINTS,
  TILE_SIZE,
  ZOMBIE_RADIUS,
} from '../config/constants.ts';
import { FACILITY_MAP } from '../config/maps/facility.ts';
import { INTERMISSION_DURATION, getZombiesForRound } from '../config/rounds.ts';
import { createWeaponInstance } from '../config/weapons.ts';
import { EventBus } from '../core/EventBus.ts';
import type { InputSnapshot } from '../core/InputManager.ts';
import { ObjectPool } from '../core/ObjectPool.ts';
import { FlowField } from '../map/FlowField.ts';
import { SpatialHash } from '../map/SpatialHash.ts';
import { TileMap } from '../map/TileMap.ts';
import type { Projectile, Zombie } from '../types/entities.ts';
import type { MapDefinition } from '../types/map.ts';
import type { GameState, LightingMode } from '../types/state.ts';
import { updateCombatSystem } from './CombatSystem.ts';
import { updateInteractionSystem } from './InteractionSystem.ts';
import { updatePlayerSystem } from './PlayerSystem.ts';
import { updatePowerUpSystem } from './PowerUpSystem.ts';
import { updateWaveSystem } from './WaveSystem.ts';
import { updateWeaponSystem } from './WeaponSystem.ts';
import { updateZombieAISystem } from './ZombieAISystem.ts';

export class GameWorld {
  mapDef: MapDefinition;
  map: TileMap;
  flowField: FlowField;
  zombieHash: SpatialHash<Zombie>;
  readonly events: EventBus;
  readonly projectiles: ObjectPool<Projectile>;
  state: GameState;

  nextZombieId = 1;
  nextDropId = 1;

  constructor(mapDef: MapDefinition = FACILITY_MAP, events: EventBus = new EventBus()) {
    this.mapDef = mapDef;
    this.events = events;
    this.map = new TileMap(mapDef);
    this.flowField = new FlowField(this.map.width, this.map.height);
    this.zombieHash = new SpatialHash<Zombie>(
      this.map.pixelWidth,
      this.map.pixelHeight,
      TILE_SIZE
    );
    this.projectiles = new ObjectPool<Projectile>(MAX_PROJECTILES, () => ({
      active: false,
      x: 0,
      y: 0,
      prevX: 0,
      prevY: 0,
      vx: 0,
      vy: 0,
      damage: 0,
      critMultiplier: 2,
      pierceLeft: 0,
      pierceFalloff: 1,
      distanceTraveled: 0,
      maxRange: 0,
      falloffStart: 0,
      minRangeDamageRatio: 1,
      splashRadius: 0,
      splashDamage: 0,
      chainCount: 0,
      chainRange: 0,
      chainDamageRatio: 0.9,
      life: 0,
      maxLife: 1,
      color: '#fff',
      isWonder: false,
      isTesla: false,
      isSniper: false,
      isUpgraded: false,
      hitZombieIds: new Set<number>(),
    }));
    this.state = this.createInitialState('menu');
    this.flowField.updateIfNeeded(this.map, this.state.player.x, this.state.player.y);
  }

  private createInitialState(status: GameState['status']): GameState {
    const zombies: Zombie[] = Array.from({ length: MAX_ACTIVE_ZOMBIES }, () => ({
      id: 0,
      active: false,
      x: 0,
      y: 0,
      prevX: 0,
      prevY: 0,
      vx: 0,
      vy: 0,
      angle: 0,
      prevAngle: 0,
      radius: ZOMBIE_RADIUS,
      hp: 150,
      maxHp: 150,
      baseSpeed: 65,
      archetype: 'walker',
      state: 'SPAWN_EXTERIOR',
      targetBarricadeId: null,
      stateTimer: 0,
      attackCooldown: 0,
      hitFlashTimer: 0,
      walkPhase: 0,
      enteredPlayableArea: false,
      vaultStartX: 0,
      vaultStartY: 0,
      vaultEndX: 0,
      vaultEndY: 0,
      groanTimer: 2 + Math.random() * 5,
    }));

    const round1Count = getZombiesForRound(1);

    return {
      status,
      tick: 0,
      elapsedSeconds: 0,
      powerOn: false,
      lightingUnlocked: false,
      lightingMode: 'current',
      powerFlickerTimer: 0,
      unlockedZones: new Set([this.map.startingZoneId]),
      points: STARTING_POINTS,
      roundRepairPointsEarned: 0,
      round: {
        number: 1,
        phase: 'intermission',
        phaseTimer: 2.2,
        totalForRound: round1Count,
        remainingToSpawn: round1Count,
        aliveCount: 0,
        spawnTimer: 0.4,
        powerUpsDroppedThisRound: 0,
      },
      activePowerUps: {
        insta_kill: 0,
        double_points: 0,
      },
      nukeFlashTimer: 0,
      hitMarkerTimer: 0,
      hitMarkerCrit: false,
      hitMarkerKill: false,
      announcement: {
        text: 'ROUND 1',
        subtext: this.map.name.toUpperCase(),
        color: '#ff4757',
        timer: 2.4,
        duration: 2.4,
      },
      toast: null,
      stats: {
        kills: 0,
        critKills: 0,
        meleeKills: 0,
        shotsFired: 0,
        shotsHit: 0,
        totalPointsEarned: STARTING_POINTS,
        doorsOpened: 0,
      },
      player: {
        x: this.map.playerSpawnX,
        y: this.map.playerSpawnY,
        prevX: this.map.playerSpawnX,
        prevY: this.map.playerSpawnY,
        vx: 0,
        vy: 0,
        angle: -Math.PI / 2,
        prevAngle: -Math.PI / 2,
        radius: PLAYER_RADIUS,
        hp: PLAYER_BASE_HP,
        maxHp: PLAYER_BASE_HP,
        timeSinceDamaged: 10,
        stamina: PLAYER_BASE_STAMINA,
        maxStamina: PLAYER_BASE_STAMINA,
        staminaExhausted: false,
        isSprinting: false,
        weapons: [createWeaponInstance('m1911'), null],
        activeSlot: 0,
        fireCooldown: 0,
        burstRemaining: 0,
        burstTimer: 0,
        reloadTimer: 0,
        reloadDuration: 0,
        meleeCooldown: 0,
        meleeAnimTimer: 0,
        perks: new Set(),
        recoilBloom: 0,
        walkPhase: 0,
        hitFlashTimer: 0,
      },
      zombies,
      powerUpDrops: [],
      activePrompt: null,
    };
  }

  loadMap(mapDef: MapDefinition, startImmediately = true): void {
    this.mapDef = mapDef;
    this.reset(startImmediately);
  }

  reset(startImmediately = true): void {
    this.map = new TileMap(this.mapDef);
    this.flowField = new FlowField(this.map.width, this.map.height);
    this.zombieHash = new SpatialHash<Zombie>(
      this.map.pixelWidth,
      this.map.pixelHeight,
      TILE_SIZE
    );
    this.projectiles.resetAll();
    this.nextZombieId = 1;
    this.nextDropId = 1;
    this.state = this.createInitialState(startImmediately ? 'playing' : 'menu');
    this.flowField.updateIfNeeded(this.map, this.state.player.x, this.state.player.y);
    if (startImmediately) {
      this.events.emit({ type: 'round_started', round: 1 });
    }
  }

  toggleLightingMode(): boolean {
    if (!this.state.lightingUnlocked || !this.state.powerOn) {
      this.setToast(
        `Power required (${this.map.powerRoomLabel}) to unlock Full Lighting`,
        '#ff7a7a',
        2.2
      );
      this.events.emit({ type: 'lighting_locked' });
      return false;
    }

    const nextMode: LightingMode = this.state.lightingMode === 'full' ? 'current' : 'full';
    this.state.lightingMode = nextMode;
    this.state.powerFlickerTimer = 0;
    this.setToast(
      nextMode === 'full' ? 'Lighting Mode: FULL LIGHTING' : 'Lighting Mode: CURRENT (FLASHLIGHT)',
      nextMode === 'full' ? '#7dffab' : '#ffd32a',
      2.0
    );
    this.events.emit({ type: 'lighting_toggled', mode: nextMode });
    return true;
  }

  setToast(text: string, color: string, duration = 2.0): void {
    this.state.toast = { text, color, timer: duration, duration };
  }

  awardPoints(baseAmount: number, worldX: number, worldY: number, isCrit = false): number {
    const mult = this.state.activePowerUps.double_points > 0 ? 2 : 1;
    const total = Math.round(baseAmount * mult);
    this.state.points += total;
    this.state.stats.totalPointsEarned += total;
    this.events.emit({ type: 'points_gained', amount: total, x: worldX, y: worldY, isCrit });
    return total;
  }

  spendPoints(cost: number): boolean {
    if (this.state.points < cost) return false;
    this.state.points -= cost;
    this.events.emit({ type: 'points_spent', amount: cost });
    return true;
  }

  setAnnouncement(text: string, subtext: string, color: string, duration = 2.8): void {
    this.state.announcement = { text, subtext, color, timer: duration, duration };
  }

  triggerRoundIntermission(nextRound: number): void {
    const count = getZombiesForRound(nextRound);
    this.state.round.number = nextRound;
    this.state.round.phase = 'intermission';
    this.state.round.phaseTimer = INTERMISSION_DURATION;
    this.state.round.totalForRound = count;
    this.state.round.remainingToSpawn = count;
    this.state.round.spawnTimer = 0.5;
    this.state.round.powerUpsDroppedThisRound = 0;
    this.state.roundRepairPointsEarned = 0;
    this.setAnnouncement(`ROUND ${nextRound}`, 'PREPARE DEFENSES', '#ff4757', 3.4);
  }

  acquireZombieSlot(): Zombie | null {
    const list = this.state.zombies;
    for (let i = 0; i < list.length; i++) {
      if (!list[i].active) {
        return list[i];
      }
    }
    return null;
  }

  fixedUpdate(dt: number, input: InputSnapshot): void {
    if (input.pauseJustPressed) {
      if (this.state.status === 'playing') {
        this.state.status = 'paused';
        return;
      } else if (this.state.status === 'paused') {
        this.state.status = 'playing';
        return;
      }
    }

    if (this.state.status !== 'playing') return;

    // Handle lighting toggle hotkey [L]
    if (input.toggleLightingJustPressed) {
      this.toggleLightingMode();
    }

    this.state.tick++;
    this.state.elapsedSeconds += dt;

    if (this.state.nukeFlashTimer > 0) {
      this.state.nukeFlashTimer = Math.max(0, this.state.nukeFlashTimer - dt);
    }
    if (this.state.powerFlickerTimer > 0) {
      this.state.powerFlickerTimer = Math.max(0, this.state.powerFlickerTimer - dt);
    }
    if (this.state.hitMarkerTimer > 0) {
      this.state.hitMarkerTimer = Math.max(0, this.state.hitMarkerTimer - dt);
    }
    if (this.state.announcement) {
      this.state.announcement.timer -= dt;
      if (this.state.announcement.timer <= 0) {
        this.state.announcement = null;
      }
    }
    if (this.state.toast) {
      this.state.toast.timer -= dt;
      if (this.state.toast.timer <= 0) {
        this.state.toast = null;
      }
    }

    // Snapshot previous transforms for render interpolation
    const p = this.state.player;
    p.prevX = p.x;
    p.prevY = p.y;
    p.prevAngle = p.angle;
    for (let i = 0; i < this.state.zombies.length; i++) {
      const z = this.state.zombies[i];
      if (!z.active) continue;
      z.prevX = z.x;
      z.prevY = z.y;
      z.prevAngle = z.angle;
    }

    // 1. Player movement, sprint, health regen, melee
    updatePlayerSystem(this, dt, input);

    // 2. Refresh FlowField if player crossed a tile boundary or a door opened
    this.flowField.updateIfNeeded(this.map, p.x, p.y);

    // 3. Weapons: firing, reloading, swapping
    updateWeaponSystem(this, dt, input);

    // 4. Contextual world interactions (barricades, doors, machines, box, PaP)
    updateInteractionSystem(this, dt, input);

    // 5. Wave spawner
    updateWaveSystem(this, dt);

    // 6. Rebuild spatial hash for active zombies
    this.zombieHash.clear();
    let alive = 0;
    for (let i = 0; i < this.state.zombies.length; i++) {
      const z = this.state.zombies[i];
      if (!z.active) continue;
      alive++;
      this.zombieHash.insert(z);
    }
    this.state.round.aliveCount = alive;

    // 7. Combat: projectiles, hits, crits, splash, kills
    updateCombatSystem(this, dt);

    // 8. Zombie AI: exterior -> tear barricade -> vault -> flow chase -> melee
    updateZombieAISystem(this, dt);

    // 9. Power-up drops & timed effects
    updatePowerUpSystem(this, dt);
  }
}
