import { createServer } from 'node:http';
import { WebSocketServer } from 'ws';
import { parseClientMessage } from "../shared/net/protocol.js";
import { RoomManager } from "./RoomManager.js";
const PORT = Number(process.env.PORT ?? 8080);
const HOST = process.env.HOST ?? '0.0.0.0';
const startedAt = Date.now();
const roomManager = new RoomManager();
function sendJson(ws, msg) {
    if (ws.readyState === 1) {
        ws.send(JSON.stringify(msg));
    }
}
const httpServer = createServer((req, res) => {
    const url = req.url ?? '/';
    if (url === '/health' || url.startsWith('/health?')) {
        const stats = roomManager.getStats();
        res.writeHead(200, {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*',
        });
        res.end(JSON.stringify({
            ok: true,
            service: 'dead-protocol-coop-server',
            rooms: stats.rooms,
            players: stats.players,
            uptimeSec: Math.floor((Date.now() - startedAt) / 1000),
        }));
        return;
    }
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('Dead Protocol WebSocket Server. Connect via WebSocket at /ws or check /health.');
});
const wss = new WebSocketServer({ noServer: true });
httpServer.on('upgrade', (request, socket, head) => {
    const url = request.url ?? '/';
    if (url === '/ws' || url.startsWith('/ws?') || url === '/') {
        wss.handleUpgrade(request, socket, head, (ws) => {
            wss.emit('connection', ws, request);
        });
    }
    else {
        socket.destroy();
    }
});
wss.on('connection', (ws) => {
    ws.on('message', (raw) => {
        const msg = parseClientMessage(raw.toString());
        if (!msg) {
            sendJson(ws, { type: 'error', message: 'Invalid message payload' });
            return;
        }
        if (msg.type === 'ping') {
            sendJson(ws, { type: 'pong', clientTime: msg.clientTime, serverTime: Date.now() });
            return;
        }
        if (msg.type === 'create_room') {
            const room = roomManager.createRoom(ws, msg.nickname, msg.mapId);
            if (!room) {
                sendJson(ws, { type: 'error', message: 'Failed to create room' });
            }
            return;
        }
        if (msg.type === 'join_room') {
            const res = roomManager.joinRoom(ws, msg.code, msg.nickname);
            if ('error' in res) {
                sendJson(ws, { type: 'error', message: res.error });
            }
            return;
        }
        if (msg.type === 'leave_room') {
            roomManager.leaveRoom(ws);
            return;
        }
        const membership = roomManager.getMembership(ws);
        if (!membership) {
            sendJson(ws, { type: 'error', message: 'Not connected to a room' });
            return;
        }
        const { room, playerId } = membership;
        switch (msg.type) {
            case 'set_ready':
                room.setReady(playerId, msg.ready);
                break;
            case 'set_map':
                room.setMap(playerId, msg.mapId);
                break;
            case 'start_match':
            case 'restart_match':
                room.startMatch(playerId);
                break;
            case 'return_to_lobby':
                room.returnToLobby(playerId);
                break;
            case 'input':
                room.handleInput(playerId, msg.input);
                break;
        }
    });
    ws.on('close', () => {
        roomManager.leaveRoom(ws);
    });
    ws.on('error', () => {
        roomManager.leaveRoom(ws);
    });
});
const gcTimer = setInterval(() => {
    roomManager.sweepIdleRooms();
}, 60_000);
httpServer.listen(PORT, HOST, () => {
    console.log(`[Dead Protocol Server] Listening on http://${HOST}:${PORT} (WS: /ws, Health: /health)`);
});
function shutdown() {
    clearInterval(gcTimer);
    roomManager.destroyAll();
    wss.close();
    httpServer.close(() => process.exit(0));
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
//# sourceMappingURL=index.js.map