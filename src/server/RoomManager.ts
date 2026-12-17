import { GameRoom, type SocketLike } from './GameRoom.ts';

const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const IDLE_ROOM_TTL_MS = 30 * 60 * 1000; // 30 minutes

export class RoomManager {
  private rooms = new Map<string, GameRoom>();
  private socketMembership = new Map<SocketLike, { room: GameRoom; playerId: string }>();

  createRoom(socket: SocketLike, nickname: string, mapId: string): GameRoom | null {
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

  joinRoom(
    socket: SocketLike,
    code: string,
    nickname: string
  ): { room: GameRoom; playerId: string } | { error: string } {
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

  leaveRoom(socket: SocketLike): void {
    const membership = this.socketMembership.get(socket);
    if (!membership) return;

    this.socketMembership.delete(socket);
    membership.room.removeClient(membership.playerId);
    if (membership.room.isEmpty()) {
      membership.room.destroy();
      this.rooms.delete(membership.room.code);
    }
  }

  getMembership(socket: SocketLike): { room: GameRoom; playerId: string } | undefined {
    return this.socketMembership.get(socket);
  }

  getRoom(code: string): GameRoom | undefined {
    return this.rooms.get(code.toUpperCase());
  }

  sweepIdleRooms(now = Date.now()): number {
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

  getStats(): { rooms: number; players: number } {
    let players = 0;
    for (const r of this.rooms.values()) {
      players += r.memberCount;
    }
    return { rooms: this.rooms.size, players };
  }

  destroyAll(): void {
    for (const r of this.rooms.values()) {
      r.destroy();
    }
    this.rooms.clear();
    this.socketMembership.clear();
  }

  private generateUniqueCode(): string {
    for (let attempt = 0; attempt < 100; attempt++) {
      let code = '';
      for (let i = 0; i < 4; i++) {
        code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
      }
      if (!this.rooms.has(code)) return code;
    }
    return `R${Date.now().toString(36).slice(-3).toUpperCase()}`;
  }
}
