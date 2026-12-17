import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, type WebSocket } from 'ws';
import { parseClientMessage, type ServerMessage } from '../shared/net/protocol.ts';
import { RoomManager } from './RoomManager.ts';

const PORT = Number(process.env.PORT ?? 8080);
const HOST = process.env.HOST ?? '0.0.0.0';
const WS_MAX_PAYLOAD_BYTES = 64 * 1024;
const WS_HEARTBEAT_MS = 25_000;
const startedAt = Date.now();

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = process.env.STATIC_DIR
  ? path.resolve(process.env.STATIC_DIR)
  : path.resolve(currentDir, '../../dist');
const INDEX_HTML_PATH = path.join(DIST_DIR, 'index.html');

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.wasm': 'application/wasm',
};

const roomManager = new RoomManager();

function sendJson(ws: WebSocket, msg: ServerMessage): void {
  if (ws.readyState === 1) {
    ws.send(JSON.stringify(msg));
  }
}

function sendStaticFile(
  req: IncomingMessage,
  res: ServerResponse,
  filePath: string,
  cacheControl: string
): void {
  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] ?? 'application/octet-stream';
  const stat = statSync(filePath);

  res.writeHead(200, {
    'Content-Type': contentType,
    'Content-Length': stat.size,
    'Cache-Control': cacheControl,
    'X-Content-Type-Options': 'nosniff',
  });

  if (req.method === 'HEAD') {
    res.end();
    return;
  }

  const stream = createReadStream(filePath);
  stream.on('error', () => {
    if (!res.headersSent) {
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
    }
    res.end('Internal Server Error');
  });
  stream.pipe(res);
}

function serveFrontendStatic(req: IncomingMessage, res: ServerResponse, rawUrl: string): void {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Method Not Allowed');
    return;
  }

  const pathnameRaw = rawUrl.split('?')[0] || '/';
  let pathname: string;
  try {
    pathname = decodeURIComponent(pathnameRaw);
  } catch {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Bad Request');
    return;
  }

  const relativePath = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
  const resolvedPath = path.resolve(DIST_DIR, relativePath);

  // Guard against directory traversal outside DIST_DIR
  if (resolvedPath !== DIST_DIR && !resolvedPath.startsWith(DIST_DIR + path.sep)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Forbidden');
    return;
  }

  if (existsSync(resolvedPath)) {
    try {
      const stat = statSync(resolvedPath);
      if (stat.isFile()) {
        const cacheControl = pathname.startsWith('/assets/')
          ? 'public, max-age=31536000, immutable'
          : 'no-cache';
        sendStaticFile(req, res, resolvedPath, cacheControl);
        return;
      }
    } catch {
      // Fall through to 404/SPA handling
    }
  }

  // SPA fallback for extensionless client routes when dist/index.html is built
  if (!path.extname(pathname) && existsSync(INDEX_HTML_PATH)) {
    sendStaticFile(req, res, INDEX_HTML_PATH, 'no-cache');
    return;
  }

  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end(
    existsSync(INDEX_HTML_PATH)
      ? 'Not Found'
      : 'Frontend bundle not built. Run "npm run build" for production or "npm run dev:mp" locally.'
  );
}

const httpServer = createServer((req, res) => {
  const url = req.url ?? '/';
  if (url === '/health' || url.startsWith('/health?')) {
    const stats = roomManager.getStats();
    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'Access-Control-Allow-Origin': '*',
    });
    res.end(
      JSON.stringify({
        ok: true,
        service: 'dead-protocol-coop-server',
        rooms: stats.rooms,
        players: stats.players,
        uptimeSec: Math.floor((Date.now() - startedAt) / 1000),
      })
    );
    return;
  }

  serveFrontendStatic(req, res, url);
});

const wss = new WebSocketServer({
  noServer: true,
  maxPayload: WS_MAX_PAYLOAD_BYTES,
});
const socketAlive = new Map<WebSocket, boolean>();

httpServer.on('upgrade', (request, socket, head) => {
  const url = request.url ?? '/';
  if (url === '/ws' || url.startsWith('/ws?') || url === '/') {
    wss.handleUpgrade(request, socket, head, (ws) => {
      wss.emit('connection', ws, request);
    });
  } else {
    socket.destroy();
  }
});

wss.on('connection', (ws: WebSocket) => {
  socketAlive.set(ws, true);

  ws.on('pong', () => {
    socketAlive.set(ws, true);
  });

  ws.on('message', (raw) => {
    socketAlive.set(ws, true);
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
    socketAlive.delete(ws);
    roomManager.leaveRoom(ws);
  });

  ws.on('error', () => {
    socketAlive.delete(ws);
    roomManager.leaveRoom(ws);
  });
});

const heartbeatTimer = setInterval(() => {
  for (const client of wss.clients) {
    if (socketAlive.get(client) === false) {
      socketAlive.delete(client);
      client.terminate();
      continue;
    }
    socketAlive.set(client, false);
    if (client.readyState === 1) {
      client.ping();
    }
  }
}, WS_HEARTBEAT_MS);

const gcTimer = setInterval(() => {
  roomManager.sweepIdleRooms();
}, 60_000);

httpServer.listen(PORT, HOST, () => {
  const staticStatus = existsSync(INDEX_HTML_PATH) ? `Static: ${DIST_DIR}` : 'Static: not built';
  console.log(
    `[Dead Protocol Server] Listening on http://${HOST}:${PORT} (WS: /ws, Health: /health, ${staticStatus})`
  );
});

function shutdown(): void {
  clearInterval(heartbeatTimer);
  clearInterval(gcTimer);
  socketAlive.clear();
  roomManager.destroyAll();
  wss.close();
  httpServer.close(() => process.exit(0));
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
