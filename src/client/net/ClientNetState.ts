import {
  PLAYER_BASE_SPEED,
  PLAYER_DOWNED_SPEED_MULT,
  PLAYER_RADIUS,
  PLAYER_SPRINT_MULT,
  ZOMBIE_RADIUS,
} from '../../shared/config/constants.ts';
import { getWeaponConfig, getWeaponStats } from '../../shared/config/weapons.ts';
import { clamp, lerp, lerpAngle } from '../../shared/core/Math2D.ts';
import { moveCircleWithTileCollision } from '../../shared/map/Collision.ts';
import {
  type CompactPlayerSnapshot,
  type WorldSnapshotPayload,
  decodeZombieArchetype,
  decodeZombieState,
} from '../../shared/net/protocol.ts';
import type { GameWorld } from '../../shared/sim/GameWorld.ts';
import type { Player } from '../../shared/types/entities.ts';
import type { GameEvent } from '../../shared/types/events.ts';
import type { PlayerInput } from '../../shared/types/input.ts';

interface TimedSnapshot {
  receivedAt: number;
  snapshot: WorldSnapshotPayload;
}

interface PendingMoveInput {
  seq: number;
  dt: number;
  moveX: number;
  moveY: number;
  sprintHeld: boolean;
}

const INTERP_DELAY_MS = 82;

/**
 * Manages client-side prediction & reconciliation for the local player and
 * smooth entity interpolation for remote teammates & 50+ zombies in Co-op mode.
 */
export class ClientNetState {
  private buffer: TimedSnapshot[] = [];
  private pendingMoves: PendingMoveInput[] = [];
  private localSeq = 0;
  private localFireCooldown = 0;
  private predictedShotDedupeCount = 0;
  private lastKnownPowerOn = false;

  // Smooth visual reconciliation offset (decays quickly to 0)
  private corrOffsetX = 0;
  private corrOffsetY = 0;

  reset(): void {
    this.buffer.length = 0;
    this.pendingMoves.length = 0;
    this.localSeq = 0;
    this.localFireCooldown = 0;
    this.predictedShotDedupeCount = 0;
    this.lastKnownPowerOn = false;
    this.corrOffsetX = 0;
    this.corrOffsetY = 0;
  }

  nextInputSeq(): number {
    return ++this.localSeq;
  }

  /**
   * Applies immediate local movement prediction & instant firing VFX/SFX feedback
   * so Co-op feels crisp at 60 FPS regardless of network RTT.
   */
  predictLocalStep(world: GameWorld, input: PlayerInput, dt: number): void {
    const local = world.getPlayer(world.state.localPlayerId);
    if (!local || local.lifeState === 'spectating') return;

    local.prevX = local.x;
    local.prevY = local.y;
    local.prevAngle = local.angle;
    local.angle = input.aimAngle;

    let mx = clamp(input.moveX, -1, 1);
    let my = clamp(input.moveY, -1, 1);
    const mag = Math.hypot(mx, my);
    if (mag > 1) {
      mx /= mag;
      my /= mag;
    }

    const speed = this.computePlayerSpeed(local, input.sprintHeld && mag > 0.01 && !input.fireHeld);
    const moved = moveCircleWithTileCollision(
      world.map,
      local.x,
      local.y,
      mx * speed * dt,
      my * speed * dt,
      local.radius,
      (tx, ty) => world.map.isSolidForPlayer(tx, ty)
    );
    local.x = moved.x;
    local.y = moved.y;
    local.vx = mx * speed;
    local.vy = my * speed;
    if (mag > 0.01) {
      local.walkPhase += dt * (input.sprintHeld ? 14 : 9.5);
    }

    // Smoothly decay reconciliation error
    const decay = Math.exp(-16 * dt);
    this.corrOffsetX *= decay;
    this.corrOffsetY *= decay;

    this.pendingMoves.push({
      seq: input.seq,
      dt,
      moveX: mx,
      moveY: my,
      sprintHeld: input.sprintHeld && mag > 0.01 && !input.fireHeld,
    });
    if (this.pendingMoves.length > 90) {
      this.pendingMoves.shift();
    }

    // Client-side immediate firing VFX/SFX prediction (deduplicated on server echo)
    if (this.localFireCooldown > 0) {
      this.localFireCooldown = Math.max(0, this.localFireCooldown - dt);
    }

    if (local.lifeState === 'alive' && local.reloadTimer <= 0 && this.localFireCooldown <= 0) {
      const weapon = local.weapons[local.activeSlot] ?? local.weapons[0];
      const cfg = getWeaponConfig(weapon.configId);
      const stats = getWeaponStats(weapon);
      const wantsFire = cfg.fireMode === 'auto' ? input.fireHeld : input.fireJustPressed;

      if (wantsFire && weapon.magAmmo > 0) {
        const hasTrigger = local.perks.has('trigger');
        const effectiveRpm = hasTrigger ? stats.rpm * 1.33 : stats.rpm;
        this.localFireCooldown = 60 / effectiveRpm;
        this.predictedShotDedupeCount = Math.min(8, this.predictedShotDedupeCount + 1);

        const muzzleDist = local.radius + stats.barrelLength;
        const mxPos = local.x + Math.cos(local.angle) * muzzleDist;
        const myPos = local.y + Math.sin(local.angle) * muzzleDist;

        world.events.emit({
          type: 'weapon_fired',
          playerId: local.id,
          x: mxPos,
          y: myPos,
          angle: local.angle,
          soundProfile: stats.soundProfile,
          upgraded: weapon.upgraded,
          muzzleColor: stats.muzzleColor,
          screenShake: stats.screenShake,
          pellets: stats.pellets,
          tracerColor: stats.tracerColor,
          isSniper: cfg.weaponClass === 'sniper',
          isWonder: cfg.weaponClass === 'wonder',
          isTesla: (stats.chainCount ?? 0) > 0,
        });
      }
    }
  }

  private computePlayerSpeed(player: Player, sprinting: boolean): number {
    if (player.lifeState === 'downed') {
      return PLAYER_BASE_SPEED * PLAYER_DOWNED_SPEED_MULT;
    }
    const weapon = player.weapons[player.activeSlot] ?? player.weapons[0];
    const weight = getWeaponStats(weapon).moveSpeedMult ?? 1.0;
    let speed = PLAYER_BASE_SPEED * weight;
    if (player.perks.has('stride')) speed *= 1.15;
    if (sprinting && player.stamina > 1) speed *= PLAYER_SPRINT_MULT;
    return speed;
  }

  /**
   * Ingests an authoritative snapshot + event batch from the server.
   */
  ingestSnapshot(
    world: GameWorld,
    snapshot: WorldSnapshotPayload,
    events: GameEvent[]
  ): void {
    const now = performance.now();
    this.buffer.push({ receivedAt: now, snapshot });
    if (this.buffer.length > 6) {
      this.buffer.shift();
    }

    const s = world.state;
    s.tick = snapshot.tick;
    s.elapsedSeconds = snapshot.elapsedSeconds;
    s.nukeFlashTimer = snapshot.nukeFlashTimer;
    s.powerFlickerTimer = snapshot.powerFlickerTimer;
    s.round.number = snapshot.round.number;
    s.round.phase = snapshot.round.phase;
    s.round.remainingToSpawn = snapshot.round.remaining;
    s.round.aliveCount = 0;
    s.activePowerUps.insta_kill = snapshot.activePowerUps.insta_kill;
    s.activePowerUps.double_points = snapshot.activePowerUps.double_points;

    // Power-on transition -> unlock client's personal lighting toggle & switch to Full Lighting!
    if (snapshot.powerOn && !this.lastKnownPowerOn) {
      this.lastKnownPowerOn = true;
      s.powerOn = true;
      s.lightingUnlocked = true;
      s.lightingMode = 'full';
      world.setAnnouncement(
        'POWER RESTORED',
        'FULL LIGHTING UNLOCKED — PRESS [L] TO TOGGLE',
        '#7dffab',
        3.6
      );
    } else {
      s.powerOn = snapshot.powerOn;
      if (snapshot.powerOn) s.lightingUnlocked = true;
    }

    // Sync shared doors
    const openSet = new Set(snapshot.openDoorIds);
    for (const door of world.map.doors) {
      if (openSet.has(door.id) && !door.isOpen) {
        world.map.openDoor(door);
        s.unlockedZones.add(door.zoneA);
        s.unlockedZones.add(door.zoneB);
      }
    }

    // Sync shared barricade planks
    for (let i = 0; i < world.map.barricades.length; i++) {
      if (i < snapshot.barricadePlanks.length) {
        world.map.barricades[i].planks = snapshot.barricadePlanks[i];
      }
    }

    // Sync shared stations
    world.map.mysteryBox.phase = snapshot.mysteryBox.phase;
    world.map.mysteryBox.displayWeaponId = snapshot.mysteryBox.displayWeaponId;
    world.map.mysteryBox.timer = snapshot.mysteryBox.timer;
    world.map.mysteryBox.activeUserId = snapshot.mysteryBox.activeUserId;

    world.map.upgradeStation.phase = snapshot.upgradeStation.phase;
    world.map.upgradeStation.timer = snapshot.upgradeStation.timer;
    world.map.upgradeStation.activeUserId = snapshot.upgradeStation.activeUserId;

    // Sync power-up drops
    s.powerUpDrops = snapshot.powerUpDrops.map((d) => ({
      id: d.id,
      type: d.type,
      x: d.x,
      y: d.y,
      life: d.life,
      maxLife: 20,
      bobPhase: s.elapsedSeconds * 4.5 + d.id,
    }));

    // Sync player list & reconcile local player position
    this.syncPlayersFromSnapshot(world, snapshot.players);

    // Emit deduplicated one-off visual & audio events
    for (let i = 0; i < events.length; i++) {
      const ev = events[i];
      if (ev.type === 'weapon_fired' && ev.playerId === s.localPlayerId) {
        if (this.predictedShotDedupeCount > 0) {
          this.predictedShotDedupeCount--;
          continue; // Already played locally on trigger pull
        }
      }
      if (ev.type === 'zombie_hit' && ev.attackerId === s.localPlayerId) {
        s.hitMarkerTimer = ev.killed ? 0.18 : 0.12;
        s.hitMarkerCrit = ev.isCrit;
        s.hitMarkerKill = ev.killed;
      }
      if (ev.type === 'round_started') {
        world.setAnnouncement(`ROUND ${ev.round}`, world.map.name.toUpperCase(), '#ff4757', 2.6);
      } else if (ev.type === 'player_downed') {
        world.setToast(`${ev.playerName} IS DOWN! REVIVE THEM!`, '#ff4757', 3.5);
      } else if (ev.type === 'player_revived') {
        world.setToast(`${ev.playerName} REVIVED!`, '#7dffab', 2.4);
      } else if (ev.type === 'player_bled_out') {
        world.setToast(`${ev.playerName} BLED OUT — RESPAWNS NEXT ROUND`, '#ff9f43', 3.2);
      }
      world.events.emit(ev);
    }
  }

  private syncPlayersFromSnapshot(world: GameWorld, incoming: CompactPlayerSnapshot[]): void {
    const existingById = new Map<string, Player>();
    for (const p of world.state.players) {
      existingById.set(p.id, p);
    }

    const updatedPlayers: Player[] = [];
    for (const sp of incoming) {
      let p = existingById.get(sp.id);
      if (!p) {
        p = this.createClientPlayerMirror(sp);
      }

      const isLocal = sp.id === world.state.localPlayerId;
      p.name = sp.name;
      p.color = sp.color;
      p.isHost = sp.isHost;
      p.connected = true;
      p.hp = sp.hp;
      p.maxHp = sp.maxHp;
      p.stamina = sp.stamina;
      p.maxStamina = sp.maxStamina;
      p.lifeState = sp.lifeState;
      p.bleedOutTimer = sp.bleedOutTimer;
      p.reviveProgress = sp.reviveProgress;
      p.points = sp.points;
      p.activeSlot = sp.activeSlot;
      p.weapons = [
        { ...sp.weapons[0] },
        sp.weapons[1] ? { ...sp.weapons[1] } : null,
      ];
      p.reloadDuration = sp.reloadRatio > 0 ? 1 : 0;
      p.reloadTimer = sp.reloadRatio > 0 ? 1 - sp.reloadRatio : 0;
      p.meleeAnimTimer = sp.meleeAnimTimer;
      p.perks = new Set(sp.perks);
      p.lastAckSeq = sp.lastAckSeq;
      p.activePrompt = sp.prompt;
      p.stats = { ...sp.stats };

      if (isLocal) {
        // Reconcile local predicted position against server truth
        this.pendingMoves = this.pendingMoves.filter((m) => m.seq > sp.lastAckSeq);

        let rx = sp.x;
        let ry = sp.y;
        for (const m of this.pendingMoves) {
          const spd = this.computePlayerSpeed(p, m.sprintHeld);
          const step = moveCircleWithTileCollision(
            world.map,
            rx,
            ry,
            m.moveX * spd * m.dt,
            m.moveY * spd * m.dt,
            p.radius,
            (tx, ty) => world.map.isSolidForPlayer(tx, ty)
          );
          rx = step.x;
          ry = step.y;
        }

        const err = Math.hypot(rx - p.x, ry - p.y);
        if (err > 48) {
          p.x = rx;
          p.y = ry;
          p.prevX = rx;
          p.prevY = ry;
          this.corrOffsetX = 0;
          this.corrOffsetY = 0;
        } else if (err > 2) {
          this.corrOffsetX = p.x - rx;
          this.corrOffsetY = p.y - ry;
          p.x = rx;
          p.y = ry;
        }
      }

      updatedPlayers.push(p);
    }

    world.state.players = updatedPlayers;
  }

  /**
   * Smoothly interpolates remote players and all zombies for the current render frame.
   */
  applyInterpolation(world: GameWorld, frameDt: number): void {
    if (this.buffer.length === 0) return;

    const renderTime = performance.now() - INTERP_DELAY_MS;
    let older = this.buffer[0];
    let newer = this.buffer[this.buffer.length - 1];

    for (let i = 0; i < this.buffer.length - 1; i++) {
      if (this.buffer[i].receivedAt <= renderTime && this.buffer[i + 1].receivedAt >= renderTime) {
        older = this.buffer[i];
        newer = this.buffer[i + 1];
        break;
      }
    }

    const span = Math.max(1, newer.receivedAt - older.receivedAt);
    const t = clamp((renderTime - older.receivedAt) / span, 0, 1);

    // 1. Interpolate remote players
    const olderPlayers = new Map<string, CompactPlayerSnapshot>();
    for (const p of older.snapshot.players) olderPlayers.set(p.id, p);

    for (const np of newer.snapshot.players) {
      if (np.id === world.state.localPlayerId) continue;
      const p = world.getPlayer(np.id);
      if (!p) continue;
      const op = olderPlayers.get(np.id) ?? np;
      const ix = lerp(op.x, np.x, t);
      const iy = lerp(op.y, np.y, t);
      const movedDist = Math.hypot(ix - p.x, iy - p.y);
      p.prevX = ix;
      p.prevY = iy;
      p.x = ix;
      p.y = iy;
      p.prevAngle = lerpAngle(op.angle, np.angle, t);
      p.angle = p.prevAngle;
      if (movedDist > 0.3) {
        p.walkPhase += frameDt * 10;
      }
    }

    // 2. Interpolate all active zombies
    const olderZombies = new Map<number, (typeof older.snapshot.zombies)[number]>();
    for (const oz of older.snapshot.zombies) olderZombies.set(oz[0], oz);

    const pool = world.state.zombies;
    const count = Math.min(pool.length, newer.snapshot.zombies.length);

    for (let i = 0; i < count; i++) {
      const nz = newer.snapshot.zombies[i];
      const oz = olderZombies.get(nz[0]) ?? nz;
      const z = pool[i];

      const ix = lerp(oz[1], nz[1], t);
      const iy = lerp(oz[2], nz[2], t);
      const oa = (oz[3] * Math.PI) / 180;
      const na = (nz[3] * Math.PI) / 180;
      const ia = lerpAngle(oa, na, t);

      z.id = nz[0];
      z.active = true;
      z.prevX = ix;
      z.prevY = iy;
      z.x = ix;
      z.y = iy;
      z.prevAngle = ia;
      z.angle = ia;
      z.radius = ZOMBIE_RADIUS;
      z.hp = nz[4];
      z.maxHp = nz[5];
      z.state = decodeZombieState(nz[6]);
      z.archetype = decodeZombieArchetype(nz[7]);
      z.hitFlashTimer = nz[8] ? 0.08 : 0;
      z.walkPhase += frameDt * (z.archetype === 'sprinter' ? 14 : 9);
    }

    for (let i = count; i < pool.length; i++) {
      pool[i].active = false;
    }

    // Tick local toast / announcement timers visually
    if (world.state.announcement) {
      world.state.announcement.timer -= frameDt;
      if (world.state.announcement.timer <= 0) world.state.announcement = null;
    }
    if (world.state.toast) {
      world.state.toast.timer -= frameDt;
      if (world.state.toast.timer <= 0) world.state.toast = null;
    }
    if (world.state.hitMarkerTimer > 0) {
      world.state.hitMarkerTimer = Math.max(0, world.state.hitMarkerTimer - frameDt);
    }
  }

  getLocalVisualOffset(): { x: number; y: number } {
    return { x: this.corrOffsetX, y: this.corrOffsetY };
  }

  private createClientPlayerMirror(sp: CompactPlayerSnapshot): Player {
    return {
      id: sp.id,
      name: sp.name,
      color: sp.color,
      isHost: sp.isHost,
      connected: true,
      x: sp.x,
      y: sp.y,
      prevX: sp.x,
      prevY: sp.y,
      vx: 0,
      vy: 0,
      angle: sp.angle,
      prevAngle: sp.angle,
      radius: PLAYER_RADIUS,
      hp: sp.hp,
      maxHp: sp.maxHp,
      timeSinceDamaged: 10,
      invulnTimer: 0,
      lifeState: sp.lifeState,
      bleedOutTimer: sp.bleedOutTimer,
      reviveProgress: sp.reviveProgress,
      revivedByPlayerId: null,
      stamina: sp.stamina,
      maxStamina: sp.maxStamina,
      staminaExhausted: false,
      isSprinting: false,
      points: sp.points,
      roundRepairPointsEarned: 0,
      weapons: [{ ...sp.weapons[0] }, sp.weapons[1] ? { ...sp.weapons[1] } : null],
      activeSlot: sp.activeSlot,
      fireCooldown: 0,
      burstRemaining: 0,
      burstTimer: 0,
      reloadTimer: 0,
      reloadDuration: 0,
      meleeCooldown: 0,
      meleeAnimTimer: sp.meleeAnimTimer,
      perks: new Set(sp.perks),
      recoilBloom: 0,
      walkPhase: 0,
      hitFlashTimer: 0,
      lastAckSeq: sp.lastAckSeq,
      activePrompt: sp.prompt,
      stats: { ...sp.stats },
    };
  }
}
