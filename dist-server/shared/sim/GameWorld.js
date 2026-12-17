import { MAX_PROJECTILES, MAX_ZOMBIE_POOL_SIZE, PLAYER_BASE_HP, PLAYER_BASE_STAMINA, PLAYER_COLORS, PLAYER_RADIUS, REVIVE_INVULN_DURATION, STARTING_POINTS, TILE_SIZE, ZOMBIE_RADIUS, } from "../config/constants.js";
import { FACILITY_MAP } from "../config/maps/facility.js";
import { INTERMISSION_DURATION, getZombiesForRound } from "../config/rounds.js";
import { createWeaponInstance } from "../config/weapons.js";
import { EventBus } from "../core/EventBus.js";
import { ObjectPool } from "../core/ObjectPool.js";
import { FlowField } from "../map/FlowField.js";
import { SpatialHash } from "../map/SpatialHash.js";
import { TileMap } from "../map/TileMap.js";
import { createIdlePlayerInput } from "../types/input.js";
import { updateCombatSystem } from "./CombatSystem.js";
import { updateInteractionSystem } from "./InteractionSystem.js";
import { updatePlayerSystem } from "./PlayerSystem.js";
import { updatePowerUpSystem } from "./PowerUpSystem.js";
import { updateWaveSystem } from "./WaveSystem.js";
import { updateWeaponSystem } from "./WeaponSystem.js";
import { updateZombieAISystem } from "./ZombieAISystem.js";
const DEFAULT_SOLO_ROSTER = [
    { id: 'p1', name: 'Survivor', color: PLAYER_COLORS[0], isHost: true },
];
const SPAWN_OFFSETS = [
    [0, 0],
    [-36, 0],
    [36, 0],
    [0, 36],
];
export class GameWorld {
    mapDef;
    map;
    flowField;
    zombieHash;
    events;
    projectiles;
    state;
    nextZombieId = 1;
    nextDropId = 1;
    constructor(mapDef = FACILITY_MAP, events = new EventBus(), mode = 'solo', roster = DEFAULT_SOLO_ROSTER) {
        this.mapDef = mapDef;
        this.events = events;
        this.map = new TileMap(mapDef);
        this.flowField = new FlowField(this.map.width, this.map.height);
        this.zombieHash = new SpatialHash(this.map.pixelWidth, this.map.pixelHeight, TILE_SIZE);
        this.projectiles = new ObjectPool(MAX_PROJECTILES, () => ({
            active: false,
            ownerId: 'p1',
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
            hitZombieIds: new Set(),
        }));
        this.state = this.createInitialState('menu', mode, roster);
        this.refreshFlowField();
    }
    createPlayer(spec, index) {
        const [ox, oy] = SPAWN_OFFSETS[index % SPAWN_OFFSETS.length];
        const sx = this.map.playerSpawnX + ox;
        const sy = this.map.playerSpawnY + oy;
        return {
            id: spec.id,
            name: spec.name,
            color: spec.color ?? PLAYER_COLORS[index % PLAYER_COLORS.length],
            isHost: spec.isHost ?? index === 0,
            connected: true,
            x: sx,
            y: sy,
            prevX: sx,
            prevY: sy,
            vx: 0,
            vy: 0,
            angle: -Math.PI / 2,
            prevAngle: -Math.PI / 2,
            radius: PLAYER_RADIUS,
            hp: PLAYER_BASE_HP,
            maxHp: PLAYER_BASE_HP,
            timeSinceDamaged: 10,
            invulnTimer: 0,
            lifeState: 'alive',
            bleedOutTimer: 0,
            reviveProgress: 0,
            revivedByPlayerId: null,
            stamina: PLAYER_BASE_STAMINA,
            maxStamina: PLAYER_BASE_STAMINA,
            staminaExhausted: false,
            isSprinting: false,
            points: STARTING_POINTS,
            roundRepairPointsEarned: 0,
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
            lastAckSeq: 0,
            activePrompt: null,
            stats: {
                kills: 0,
                critKills: 0,
                meleeKills: 0,
                shotsFired: 0,
                shotsHit: 0,
                totalPointsEarned: STARTING_POINTS,
                doorsOpened: 0,
                revives: 0,
                downs: 0,
            },
        };
    }
    createInitialState(status, mode, roster) {
        const safeRoster = roster.length > 0 ? roster : DEFAULT_SOLO_ROSTER;
        const players = safeRoster.map((spec, idx) => this.createPlayer(spec, idx));
        const zombies = Array.from({ length: MAX_ZOMBIE_POOL_SIZE }, () => ({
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
            targetPlayerId: null,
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
        const round1Count = getZombiesForRound(1, players.length);
        return {
            status,
            mode,
            tick: 0,
            elapsedSeconds: 0,
            powerOn: false,
            lightingUnlocked: false,
            lightingMode: 'current',
            powerFlickerTimer: 0,
            unlockedZones: new Set([this.map.startingZoneId]),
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
            localPlayerId: players[0].id,
            players,
            zombies,
            powerUpDrops: [],
        };
    }
    getPlayer(id) {
        for (let i = 0; i < this.state.players.length; i++) {
            if (this.state.players[i].id === id)
                return this.state.players[i];
        }
        return undefined;
    }
    getPrimaryPlayer() {
        return this.getPlayer(this.state.localPlayerId) ?? this.state.players[0];
    }
    getAlivePlayers() {
        return this.state.players.filter((p) => p.connected && p.lifeState === 'alive');
    }
    getConnectedPlayers() {
        return this.state.players.filter((p) => p.connected);
    }
    loadMap(mapDef, startImmediately = true, mode = 'solo', roster = DEFAULT_SOLO_ROSTER) {
        this.mapDef = mapDef;
        this.reset(startImmediately, mode, roster);
    }
    reset(startImmediately = true, mode = this.state?.mode ?? 'solo', roster = DEFAULT_SOLO_ROSTER) {
        this.map = new TileMap(this.mapDef);
        this.flowField = new FlowField(this.map.width, this.map.height);
        this.zombieHash = new SpatialHash(this.map.pixelWidth, this.map.pixelHeight, TILE_SIZE);
        this.projectiles.resetAll();
        this.nextZombieId = 1;
        this.nextDropId = 1;
        this.state = this.createInitialState(startImmediately ? 'playing' : 'menu', mode, roster);
        this.refreshFlowField();
        if (startImmediately) {
            this.events.emit({ type: 'round_started', round: 1 });
        }
    }
    removePlayer(playerId) {
        const idx = this.state.players.findIndex((p) => p.id === playerId);
        if (idx === -1)
            return;
        // Release any station claim held by disconnected player
        if (this.map.mysteryBox.activeUserId === playerId) {
            this.map.mysteryBox.activeUserId = null;
            this.map.mysteryBox.phase = 'idle';
            this.map.mysteryBox.displayWeaponId = null;
            this.map.mysteryBox.rolledWeaponId = null;
        }
        if (this.map.upgradeStation.activeUserId === playerId) {
            this.map.upgradeStation.activeUserId = null;
            this.map.upgradeStation.phase = 'idle';
            this.map.upgradeStation.storedWeapon = null;
        }
        this.state.players.splice(idx, 1);
        this.flowField.markDirty();
        this.checkAllDownedGameOver();
    }
    checkAllDownedGameOver() {
        if (this.state.status !== 'playing')
            return;
        const connected = this.getConnectedPlayers();
        if (connected.length === 0)
            return;
        const anyAlive = connected.some((p) => p.lifeState === 'alive');
        if (!anyAlive) {
            this.state.status = 'gameover';
            this.events.emit({ type: 'player_died' });
        }
    }
    respawnSpectatorsForNewRound() {
        for (let i = 0; i < this.state.players.length; i++) {
            const p = this.state.players[i];
            if (!p.connected || p.lifeState !== 'spectating')
                continue;
            const [ox, oy] = SPAWN_OFFSETS[i % SPAWN_OFFSETS.length];
            p.x = this.map.playerSpawnX + ox;
            p.y = this.map.playerSpawnY + oy;
            p.prevX = p.x;
            p.prevY = p.y;
            p.lifeState = 'alive';
            p.hp = PLAYER_BASE_HP;
            p.maxHp = PLAYER_BASE_HP;
            p.bleedOutTimer = 0;
            p.reviveProgress = 0;
            p.revivedByPlayerId = null;
            p.invulnTimer = REVIVE_INVULN_DURATION;
            p.perks.clear();
            p.weapons = [createWeaponInstance('m1911'), null];
            p.activeSlot = 0;
            p.reloadTimer = 0;
            p.burstRemaining = 0;
            p.points = Math.max(p.points, STARTING_POINTS);
            this.events.emit({
                type: 'player_respawned',
                playerId: p.id,
                playerName: p.name,
                x: p.x,
                y: p.y,
            });
        }
        this.flowField.markDirty();
    }
    toggleLightingMode() {
        if (!this.state.lightingUnlocked || !this.state.powerOn) {
            this.setToast(`Power required (${this.map.powerRoomLabel}) to unlock Full Lighting`, '#ff7a7a', 2.2);
            this.events.emit({ type: 'lighting_locked' });
            return false;
        }
        const nextMode = this.state.lightingMode === 'full' ? 'current' : 'full';
        this.state.lightingMode = nextMode;
        this.state.powerFlickerTimer = 0;
        this.setToast(nextMode === 'full' ? 'Lighting Mode: FULL LIGHTING' : 'Lighting Mode: CURRENT (FLASHLIGHT)', nextMode === 'full' ? '#7dffab' : '#ffd32a', 2.0);
        this.events.emit({ type: 'lighting_toggled', mode: nextMode });
        return true;
    }
    setToast(text, color, duration = 2.0) {
        this.state.toast = { text, color, timer: duration, duration };
    }
    awardPoints(playerId, baseAmount, worldX, worldY, isCrit = false) {
        const player = this.getPlayer(playerId);
        if (!player)
            return 0;
        const mult = this.state.activePowerUps.double_points > 0 ? 2 : 1;
        const total = Math.round(baseAmount * mult);
        player.points += total;
        player.stats.totalPointsEarned += total;
        this.events.emit({
            type: 'points_gained',
            playerId,
            amount: total,
            x: worldX,
            y: worldY,
            isCrit,
        });
        return total;
    }
    spendPoints(playerId, cost) {
        const player = this.getPlayer(playerId);
        if (!player || player.points < cost)
            return false;
        player.points -= cost;
        this.events.emit({ type: 'points_spent', playerId, amount: cost });
        return true;
    }
    setAnnouncement(text, subtext, color, duration = 2.8) {
        this.state.announcement = { text, subtext, color, timer: duration, duration };
    }
    triggerRoundIntermission(nextRound) {
        const playerCount = Math.max(1, this.getConnectedPlayers().length);
        const count = getZombiesForRound(nextRound, playerCount);
        this.state.round.number = nextRound;
        this.state.round.phase = 'intermission';
        this.state.round.phaseTimer = INTERMISSION_DURATION;
        this.state.round.totalForRound = count;
        this.state.round.remainingToSpawn = count;
        this.state.round.spawnTimer = 0.5;
        this.state.round.powerUpsDroppedThisRound = 0;
        for (const p of this.state.players) {
            p.roundRepairPointsEarned = 0;
        }
        this.respawnSpectatorsForNewRound();
        this.setAnnouncement(`ROUND ${nextRound}`, 'PREPARE DEFENSES', '#ff4757', 3.4);
    }
    acquireZombieSlot() {
        const list = this.state.zombies;
        for (let i = 0; i < list.length; i++) {
            if (!list[i].active) {
                return list[i];
            }
        }
        return null;
    }
    refreshFlowField() {
        const alive = this.getAlivePlayers();
        if (alive.length > 0) {
            this.flowField.updateIfNeededMulti(this.map, alive);
        }
        else if (this.state.players.length > 0) {
            this.flowField.updateIfNeededMulti(this.map, [this.state.players[0]]);
        }
    }
    /**
     * Convenience wrapper for single-player Solo stepping.
     */
    fixedUpdateSolo(dt, input) {
        const map = new Map();
        map.set(this.state.localPlayerId, input);
        this.fixedUpdate(dt, map);
    }
    fixedUpdate(dt, inputsByPlayer) {
        if (this.state.status !== 'playing')
            return;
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
        // Snapshot previous transforms for smooth client interpolation
        for (let i = 0; i < this.state.players.length; i++) {
            const p = this.state.players[i];
            p.prevX = p.x;
            p.prevY = p.y;
            p.prevAngle = p.angle;
        }
        for (let i = 0; i < this.state.zombies.length; i++) {
            const z = this.state.zombies[i];
            if (!z.active)
                continue;
            z.prevX = z.x;
            z.prevY = z.y;
            z.prevAngle = z.angle;
        }
        // 1. Update every player (movement, sprint, health regen, melee, downed crawl & bleed-out)
        for (let i = 0; i < this.state.players.length; i++) {
            const p = this.state.players[i];
            if (!p.connected)
                continue;
            const input = inputsByPlayer.get(p.id) ?? createIdlePlayerInput(p.angle);
            p.lastAckSeq = Math.max(p.lastAckSeq, input.seq);
            updatePlayerSystem(this, p, dt, input);
        }
        // 2. Refresh multi-source FlowField for all alive players
        this.refreshFlowField();
        // 3. Weapons per alive player
        for (let i = 0; i < this.state.players.length; i++) {
            const p = this.state.players[i];
            if (!p.connected || p.lifeState !== 'alive')
                continue;
            const input = inputsByPlayer.get(p.id) ?? createIdlePlayerInput(p.angle);
            updateWeaponSystem(this, p, dt, input);
        }
        // 4. Contextual world interactions & revives
        updateInteractionSystem(this, dt, inputsByPlayer);
        // 5. Wave spawner
        updateWaveSystem(this, dt);
        // 6. Rebuild spatial hash for active zombies
        this.zombieHash.clear();
        let aliveZombies = 0;
        for (let i = 0; i < this.state.zombies.length; i++) {
            const z = this.state.zombies[i];
            if (!z.active)
                continue;
            aliveZombies++;
            this.zombieHash.insert(z);
        }
        this.state.round.aliveCount = aliveZombies;
        // 7. Combat: projectiles, hits, crits, pierce, splash, chain lightning, kills
        updateCombatSystem(this, dt);
        // 8. Zombie AI targeting nearest alive player
        updateZombieAISystem(this, dt);
        // 9. Power-up drops & timed squad effects
        updatePowerUpSystem(this, dt);
    }
}
//# sourceMappingURL=GameWorld.js.map