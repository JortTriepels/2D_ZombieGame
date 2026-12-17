import { MAX_PLAYERS, PLAYER_COLORS, SERVER_DT, SERVER_SNAPSHOT_HZ, SERVER_TICK_HZ, } from "../shared/config/constants.js";
import { getMapById } from "../shared/config/maps/index.js";
import { serializeWorldSnapshot, } from "../shared/net/protocol.js";
import { GameWorld } from "../shared/sim/GameWorld.js";
import { createIdlePlayerInput } from "../shared/types/input.js";
const WS_OPEN = 1;
export class GameRoom {
    code;
    mapId;
    status = 'lobby';
    hostId = '';
    lastActivityAt = Date.now();
    clients = new Map();
    world = null;
    eventBuffer = [];
    tickTimer = null;
    snapshotAccum = 0;
    nextClientNum = 1;
    constructor(code, mapId) {
        this.code = code;
        this.mapId = getMapById(mapId).id;
    }
    get memberCount() {
        return this.clients.size;
    }
    isEmpty() {
        return this.clients.size === 0;
    }
    addClient(socket, nickname) {
        if (this.clients.size >= MAX_PLAYERS) {
            return { error: 'Room is full (4/4 players)' };
        }
        if (this.status !== 'lobby') {
            return { error: 'Match already in progress — wait for next lobby' };
        }
        const usedColors = new Set();
        for (const c of this.clients.values())
            usedColors.add(c.color);
        const color = PLAYER_COLORS.find((c) => !usedColors.has(c)) ?? PLAYER_COLORS[0];
        const id = `p${this.nextClientNum++}`;
        const isFirst = this.clients.size === 0;
        if (isFirst) {
            this.hostId = id;
        }
        const client = {
            id,
            name: nickname,
            color,
            ready: isFirst,
            socket,
            latestInput: createIdlePlayerInput(),
            pendingPresses: {
                fireJustPressed: false,
                reloadJustPressed: false,
                swapJustPressed: false,
                meleeJustPressed: false,
                interactJustPressed: false,
            },
        };
        this.clients.set(id, client);
        this.lastActivityAt = Date.now();
        this.sendTo(client, {
            type: 'welcome',
            playerId: id,
            room: this.getRoomState(),
        });
        this.broadcast({ type: 'room_state', room: this.getRoomState() }, id);
        return { playerId: id };
    }
    removeClient(playerId) {
        const client = this.clients.get(playerId);
        if (!client)
            return;
        this.clients.delete(playerId);
        this.lastActivityAt = Date.now();
        if (this.clients.size === 0) {
            this.stopLoop();
            this.world = null;
            return;
        }
        // Host migration to longest-connected remaining player
        let hostMigratedTo = null;
        if (this.hostId === playerId) {
            const nextHost = this.clients.values().next().value;
            if (nextHost) {
                this.hostId = nextHost.id;
                hostMigratedTo = nextHost.name;
            }
        }
        if (this.world && this.status === 'playing') {
            this.world.removePlayer(playerId);
            if (this.world.state.status === 'gameover') {
                this.handleMatchGameOver();
            }
        }
        this.broadcast({
            type: 'toast',
            text: hostMigratedTo
                ? `${client.name} left — ${hostMigratedTo} is now Host`
                : `${client.name} disconnected`,
            color: '#ffd32a',
        });
        this.broadcast({ type: 'room_state', room: this.getRoomState() });
    }
    setReady(playerId, ready) {
        const client = this.clients.get(playerId);
        if (!client || this.status !== 'lobby')
            return;
        client.ready = ready;
        this.lastActivityAt = Date.now();
        this.broadcast({ type: 'room_state', room: this.getRoomState() });
    }
    setMap(playerId, mapId) {
        if (playerId !== this.hostId || this.status !== 'lobby')
            return;
        this.mapId = getMapById(mapId).id;
        this.lastActivityAt = Date.now();
        this.broadcast({ type: 'room_state', room: this.getRoomState() });
    }
    startMatch(playerId) {
        if (playerId !== this.hostId)
            return;
        if (this.clients.size === 0)
            return;
        this.stopLoop();
        const mapDef = getMapById(this.mapId);
        const roster = Array.from(this.clients.values()).map((c) => ({
            id: c.id,
            name: c.name,
            color: c.color,
            isHost: c.id === this.hostId,
        }));
        this.world = new GameWorld(mapDef, undefined, 'coop', roster);
        this.eventBuffer.length = 0;
        this.world.events.subscribe((ev) => {
            this.eventBuffer.push(ev);
        });
        this.world.reset(true, 'coop', roster);
        this.status = 'playing';
        this.snapshotAccum = 0;
        this.lastActivityAt = Date.now();
        // Reset buffered client inputs
        for (const c of this.clients.values()) {
            c.latestInput = createIdlePlayerInput();
            c.pendingPresses = {
                fireJustPressed: false,
                reloadJustPressed: false,
                swapJustPressed: false,
                meleeJustPressed: false,
                interactJustPressed: false,
            };
        }
        const initialSnapshot = serializeWorldSnapshot(this.world, Date.now());
        for (const c of this.clients.values()) {
            this.sendTo(c, {
                type: 'match_started',
                mapId: this.mapId,
                playerId: c.id,
                snapshot: initialSnapshot,
            });
        }
        this.broadcast({ type: 'room_state', room: this.getRoomState() });
        this.startLoop();
    }
    returnToLobby(playerId) {
        if (playerId !== this.hostId)
            return;
        this.stopLoop();
        this.world = null;
        this.status = 'lobby';
        for (const c of this.clients.values()) {
            c.ready = c.id === this.hostId;
        }
        this.lastActivityAt = Date.now();
        this.broadcast({ type: 'room_state', room: this.getRoomState() });
    }
    handleInput(playerId, input) {
        const client = this.clients.get(playerId);
        if (!client || this.status !== 'playing')
            return;
        this.lastActivityAt = Date.now();
        // Latch discrete presses so clicks between 30Hz ticks are never missed
        if (input.fireJustPressed)
            client.pendingPresses.fireJustPressed = true;
        if (input.reloadJustPressed)
            client.pendingPresses.reloadJustPressed = true;
        if (input.swapJustPressed)
            client.pendingPresses.swapJustPressed = true;
        if (input.meleeJustPressed)
            client.pendingPresses.meleeJustPressed = true;
        if (input.interactJustPressed)
            client.pendingPresses.interactJustPressed = true;
        client.latestInput = input;
    }
    stepServerTick(dt = SERVER_DT) {
        if (!this.world || this.status !== 'playing')
            return;
        const inputsByPlayer = new Map();
        for (const c of this.clients.values()) {
            inputsByPlayer.set(c.id, {
                ...c.latestInput,
                fireJustPressed: c.pendingPresses.fireJustPressed,
                reloadJustPressed: c.pendingPresses.reloadJustPressed,
                swapJustPressed: c.pendingPresses.swapJustPressed,
                meleeJustPressed: c.pendingPresses.meleeJustPressed,
                interactJustPressed: c.pendingPresses.interactJustPressed,
            });
            c.pendingPresses.fireJustPressed = false;
            c.pendingPresses.reloadJustPressed = false;
            c.pendingPresses.swapJustPressed = false;
            c.pendingPresses.meleeJustPressed = false;
            c.pendingPresses.interactJustPressed = false;
        }
        this.world.fixedUpdate(dt, inputsByPlayer);
        if (this.world.state.status === 'gameover') {
            this.handleMatchGameOver();
            return;
        }
        this.snapshotAccum += dt;
        const snapInterval = 1 / SERVER_SNAPSHOT_HZ;
        if (this.snapshotAccum >= snapInterval || this.eventBuffer.length > 0) {
            if (this.snapshotAccum >= snapInterval) {
                this.snapshotAccum %= snapInterval;
            }
            const snapshot = serializeWorldSnapshot(this.world, Date.now());
            const events = this.eventBuffer.splice(0, this.eventBuffer.length);
            this.broadcast({ type: 'snapshot', snapshot, events });
        }
    }
    handleMatchGameOver() {
        this.stopLoop();
        this.status = 'gameover';
        if (!this.world)
            return;
        const snapshot = serializeWorldSnapshot(this.world, Date.now());
        this.broadcast({
            type: 'match_gameover',
            snapshot,
            finalStats: snapshot.players,
        });
        this.broadcast({ type: 'room_state', room: this.getRoomState() });
    }
    startLoop() {
        this.stopLoop();
        const intervalMs = Math.round(1000 / SERVER_TICK_HZ);
        this.tickTimer = setInterval(() => {
            this.stepServerTick(SERVER_DT);
        }, intervalMs);
    }
    stopLoop() {
        if (this.tickTimer !== null) {
            clearInterval(this.tickTimer);
            this.tickTimer = null;
        }
    }
    destroy() {
        this.stopLoop();
        this.world = null;
        this.clients.clear();
    }
    getRoomState() {
        const members = Array.from(this.clients.values()).map((c) => ({
            id: c.id,
            name: c.name,
            color: c.color,
            isHost: c.id === this.hostId,
            ready: c.ready,
        }));
        return {
            code: this.code,
            mapId: this.mapId,
            status: this.status,
            hostId: this.hostId,
            members,
        };
    }
    sendTo(client, msg) {
        if (client.socket.readyState !== WS_OPEN)
            return;
        try {
            client.socket.send(JSON.stringify(msg));
        }
        catch {
            // Socket error will trigger close cleanup
        }
    }
    broadcast(msg, excludePlayerId) {
        const serialized = JSON.stringify(msg);
        for (const c of this.clients.values()) {
            if (excludePlayerId && c.id === excludePlayerId)
                continue;
            if (c.socket.readyState !== WS_OPEN)
                continue;
            try {
                c.socket.send(serialized);
            }
            catch {
                // Ignore transient write errors
            }
        }
    }
}
//# sourceMappingURL=GameRoom.js.map