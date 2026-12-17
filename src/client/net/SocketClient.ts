import type { ClientMessage, ServerMessage } from '../../shared/net/protocol.ts';

export function resolveWsUrl(): string {
  const envUrl = import.meta.env.VITE_WS_URL as string | undefined;
  if (envUrl && envUrl.trim().length > 0) {
    return envUrl.trim();
  }
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}/ws`;
}

export interface SocketClientHooks {
  onMessage: (msg: ServerMessage) => void;
  onStatusChange?: (status: 'disconnected' | 'connecting' | 'connected') => void;
  onPingUpdate?: (pingMs: number) => void;
}

export class SocketClient {
  private ws: WebSocket | null = null;
  private hooks: SocketClientHooks;
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  private pendingQueue: ClientMessage[] = [];
  pingMs = 0;
  status: 'disconnected' | 'connecting' | 'connected' = 'disconnected';

  constructor(hooks: SocketClientHooks) {
    this.hooks = hooks;
  }

  connect(): Promise<void> {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      return Promise.resolve();
    }

    this.disconnect();
    this.setStatus('connecting');

    return new Promise<void>((resolve, reject) => {
      const url = resolveWsUrl();
      let settled = false;

      try {
        const ws = new WebSocket(url);
        this.ws = ws;

        ws.addEventListener('open', () => {
          this.setStatus('connected');
          this.startPingLoop();
          this.flushQueue();
          if (!settled) {
            settled = true;
            resolve();
          }
        });

        ws.addEventListener('message', (ev) => {
          if (typeof ev.data !== 'string') return;
          try {
            const parsed = JSON.parse(ev.data) as ServerMessage;
            if (parsed.type === 'pong') {
              this.pingMs = Math.max(1, Math.round(Date.now() - parsed.clientTime));
              this.hooks.onPingUpdate?.(this.pingMs);
              return;
            }
            this.hooks.onMessage(parsed);
          } catch {
            // Ignore malformed server payload
          }
        });

        ws.addEventListener('close', () => {
          this.stopPingLoop();
          this.ws = null;
          this.setStatus('disconnected');
          if (!settled) {
            settled = true;
            reject(new Error('Could not connect to multiplayer server'));
          }
        });

        ws.addEventListener('error', () => {
          if (!settled) {
            settled = true;
            reject(new Error('Multiplayer server unreachable. Please try again in a moment.'));
          }
        });
      } catch (err) {
        this.setStatus('disconnected');
        reject(err);
      }
    });
  }

  send(msg: ClientMessage): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    } else if (this.status === 'connecting') {
      this.pendingQueue.push(msg);
    }
  }

  disconnect(): void {
    this.stopPingLoop();
    this.pendingQueue.length = 0;
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // Ignore
      }
      this.ws = null;
    }
    this.pingMs = 0;
    this.setStatus('disconnected');
  }

  private flushQueue(): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    while (this.pendingQueue.length > 0) {
      const m = this.pendingQueue.shift()!;
      this.ws.send(JSON.stringify(m));
    }
  }

  private startPingLoop(): void {
    this.stopPingLoop();
    this.send({ type: 'ping', clientTime: Date.now() });
    this.pingTimer = setInterval(() => {
      this.send({ type: 'ping', clientTime: Date.now() });
    }, 2000);
  }

  private stopPingLoop(): void {
    if (this.pingTimer !== null) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  private setStatus(next: 'disconnected' | 'connecting' | 'connected'): void {
    if (this.status === next) return;
    this.status = next;
    this.hooks.onStatusChange?.(next);
  }
}
