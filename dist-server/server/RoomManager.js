import { GameRoom } from "./GameRoom.js";
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const IDLE_ROOM_TTL_MS = 30 * 60 * 1000; // 30 minutes
export class RoomManager {
    rooms = new Map();
    socketMembership = new Map();
    createRoom(socket, nickname, mapId) {
        this.leaveRoom(socket);
        const code = this.generateUniqueCode();
        const room = new GameRoom(code, mapId);
        const res = room.addClient(socket, nickname);
        if ('error' in res) {
            room.destroy();
            return null;
        }
        this.rooms.set(code, room);
        this.socketMembership.set(socket, { room, playerId: res.playerId });
        return room;
    }
    joinRoom(socket, code, nickname) {
        const normalized = code.trim().toUpperCase();
        const room = this.rooms.get(normalized);
        if (!room) {
            return { error: `Room "${normalized}" not found` };
        }
        this.leaveRoom(socket);
        const res = room.addClient(socket, nickname);
        if ('error' in res) {
            return res;
        }
        this.socketMembership.set(socket, { room, playerId: res.playerId });
        return { room, playerId: res.playerId };
    }
    leaveRoom(socket) {
        const membership = this.socketMembership.get(socket);
        if (!membership)
            return;
        this.socketMembership.delete(socket);
        membership.room.removeClient(membership.playerId);
        if (membership.room.isEmpty()) {
            membership.room.destroy();
            this.rooms.delete(membership.room.code);
        }
    }
    getMembership(socket) {
        return this.socketMembership.get(socket);
    }
    getRoom(code) {
        return this.rooms.get(code.toUpperCase());
    }
    sweepIdleRooms(now = Date.now()) {
        let removed = 0;
        for (const [code, room] of this.rooms.entries()) {
            if (room.isEmpty() || now - room.lastActivityAt > IDLE_ROOM_TTL_MS) {
                room.destroy();
                this.rooms.delete(code);
                removed++;
            }
        }
        return removed;
    }
    getStats() {
        let players = 0;
        for (const r of this.rooms.values()) {
            players += r.memberCount;
        }
        return { rooms: this.rooms.size, players };
    }
    destroyAll() {
        for (const r of this.rooms.values()) {
            r.destroy();
        }
        this.rooms.clear();
        this.socketMembership.clear();
    }
    generateUniqueCode() {
        for (let attempt = 0; attempt < 100; attempt++) {
            let code = '';
            for (let i = 0; i < 4; i++) {
                code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
            }
            if (!this.rooms.has(code))
                return code;
        }
        return `R${Date.now().toString(36).slice(-3).toUpperCase()}`;
    }
}
//# sourceMappingURL=RoomManager.js.map