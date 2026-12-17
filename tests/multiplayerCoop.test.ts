import { describe, expect, it } from 'vitest';
import type { SocketLike } from '../src/server/GameRoom.ts';
import { RoomManager } from '../src/server/RoomManager.ts';
import { FIXED_DT, SERVER_DT } from '../src/shared/config/constants.ts';
import { FACILITY_MAP } from '../src/shared/config/maps/facility.ts';
import { FlowField } from '../src/shared/map/FlowField.ts';
import { TileMap } from '../src/shared/map/TileMap.ts';
import type { ServerMessage } from '../src/shared/net/protocol.ts';
import { GameWorld } from '../src/shared/sim/GameWorld.ts';
import { damagePlayer } from '../src/shared/sim/PlayerSystem.ts';
import { createIdlePlayerInput, type PlayerInput } from '../src/shared/types/input.ts';

class MockSocket implements SocketLike {
  readyState = 1;
  sent: ServerMessage[] = [];
  send(data: string): void {
    this.sent.push(JSON.parse(data) as ServerMessage);
  }
  close(): void {
    this.readyState = 3;
  }
}

describe('Online Co-op Multiplayer: FlowField, Downed/Revive, Server Rooms & Snapshots', () => {
  it('Multi-Source FlowField splits zombies toward the nearest alive player simultaneously', () => {
    const map = new TileMap(FACILITY_MAP);
    for (const d of map.doors) map.openDoor(d);
    const ff = new FlowField(map.width, map.height);

    // Player 1 in Spawn Lobby (12, 22), Player 2 in Power Room (31, 9)
    ff.updateIfNeededMulti(map, [
      { x: map.tileCenterX(12), y: map.tileCenterY(22) },
      { x: map.tileCenterX(31), y: map.tileCenterY(9) },
    ]);

    expect(ff.getDistanceAt(12, 22)).toBe(0);
    expect(ff.getDistanceAt(31, 9)).toBe(0);

    // Tile near Spawn (10, 22) flows east toward P1 (12, 22)
    const s1 = { x: 0, y: 0 };
    expect(ff.sample(map, map.tileCenterX(10), map.tileCenterY(22), s1)).toBe(true);
    expect(s1.x).toBeGreaterThan(0.5);

    // Tile near Power Room (33, 9) flows west toward P2 (31, 9)
    const s2 = { x: 0, y: 0 };
    expect(ff.sample(map, map.tileCenterX(33), map.tileCenterY(9), s2)).toBe(true);
    expect(s2.x).toBeLessThan(-0.5);
  });

  it('handles Co-op Downed -> Hold [E] Revive -> Bleed-Out -> Next-Round Respawn -> All-Downed Game Over', () => {
    const world = new GameWorld(FACILITY_MAP, undefined, 'coop', [
      { id: 'p1', name: 'Alice' },
      { id: 'p2', name: 'Bob' },
    ]);
    world.reset(true, 'coop', [
      { id: 'p1', name: 'Alice' },
      { id: 'p2', name: 'Bob' },
    ]);
    world.state.round.phase = 'active';
    world.state.round.remainingToSpawn = 10;
    world.state.round.spawnTimer = 999;

    const p1 = world.getPlayer('p1')!;
    const p2 = world.getPlayer('p2')!;
    p2.x = p1.x + 28;
    p2.y = p1.y;

    // 1. Down Alice -> enters 'downed' (NOT Game Over because Bob is alive!)
    damagePlayer(world, p1, 200);
    expect(p1.lifeState).toBe('downed');
    expect(world.state.status).toBe('playing');

    // 2. Bob holds Interact near Alice for 3.3s -> Alice is revived!
    const bobPointsBefore = p2.points;
    const inputs = new Map<string, PlayerInput>();
    for (let i = 0; i < 60 * 3.4; i++) {
      inputs.set('p1', createIdlePlayerInput(0));
      inputs.set('p2', { ...createIdlePlayerInput(0), interactHeld: true });
      world.fixedUpdate(FIXED_DT, inputs);
    }
    expect(p1.lifeState).toBe('alive');
    expect(p1.hp).toBe(100);
    expect(p2.stats.revives).toBe(1);
    expect(p2.points).toBeGreaterThan(bobPointsBefore);

    // 3. Down Alice again (after invuln expires) and let her bleed out -> enters 'spectating'
    p1.invulnTimer = 0;
    damagePlayer(world, p1, 200);
    expect(p1.lifeState).toBe('downed');
    p1.bleedOutTimer = 0.05;
    inputs.set('p2', createIdlePlayerInput(0));
    for (let i = 0; i < 6; i++) {
      world.fixedUpdate(FIXED_DT, inputs);
    }
    expect(p1.lifeState).toBe('spectating');
    expect(world.state.status).toBe('playing');

    // 4. Advance round -> spectating Alice respawns automatically!
    world.triggerRoundIntermission(2);
    expect(p1.lifeState).toBe('alive');
    expect(p1.hp).toBe(100);

    // 5. Down both players -> triggers Game Over
    p1.invulnTimer = 0;
    damagePlayer(world, p1, 200);
    expect(world.state.status).toBe('playing');
    damagePlayer(world, p2, 200);
    expect(world.state.status).toBe('gameover');
  });

  it('RoomManager & GameRoom handle room creation, joining up to 4 players, host migration, and 30Hz authoritative snapshots', () => {
    const mgr = new RoomManager();
    const s1 = new MockSocket();
    const s2 = new MockSocket();

    const room = mgr.createRoom(s1, 'HostOne', 'school')!;
    expect(room.code.length).toBe(4);
    expect(room.mapId).toBe('school');
    expect(s1.sent[0].type).toBe('welcome');

    const joinRes = mgr.joinRoom(s2, room.code, 'BuddyTwo');
    expect('room' in joinRes).toBe(true);
    expect(room.memberCount).toBe(2);

    // Start match as host & step server ticks
    const hostId = room.hostId;
    room.startMatch(hostId);
    expect(room.status).toBe('playing');
    expect(s1.sent.some((m) => m.type === 'match_started')).toBe(true);
    expect(s2.sent.some((m) => m.type === 'match_started')).toBe(true);

    // Feed movement input from player 2 and step server ticks -> broadcasts snapshot
    const p2Id = 'room' in joinRes ? joinRes.playerId : '';
    room.handleInput(p2Id, { ...createIdlePlayerInput(0), seq: 1, moveX: 1 });
    for (let t = 0; t < 4; t++) {
      room.stepServerTick(SERVER_DT);
    }
    const snapMsg = s2.sent.find((m) => m.type === 'snapshot');
    expect(snapMsg).toBeDefined();
    if (snapMsg?.type === 'snapshot') {
      expect(snapMsg.snapshot.players.length).toBe(2);
      const p2Snap = snapMsg.snapshot.players.find((p) => p.id === p2Id)!;
      expect(p2Snap.lastAckSeq).toBe(1);
    }

    // Host disconnects -> migrates host to BuddyTwo
    mgr.leaveRoom(s1);
    expect(room.memberCount).toBe(1);
    expect(room.hostId).toBe(p2Id);

    // Final player leaves -> room destroyed & cleaned up
    mgr.leaveRoom(s2);
    expect(mgr.getStats().rooms).toBe(0);
  });
});
