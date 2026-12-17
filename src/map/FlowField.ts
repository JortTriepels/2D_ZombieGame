import type { TileMap } from './TileMap.ts';

const UNREACHABLE = 0xffff;

// 8 directions: 4 cardinal first, then 4 diagonal
const DIRS: ReadonlyArray<readonly [number, number, number]> = [
  [1, 0, 10],
  [-1, 0, 10],
  [0, 1, 10],
  [0, -1, 10],
  [1, 1, 14],
  [-1, 1, 14],
  [1, -1, 14],
  [-1, -1, 14],
];

export class FlowField {
  readonly width: number;
  readonly height: number;
  readonly dist: Uint16Array;
  readonly dirX: Float32Array;
  readonly dirY: Float32Array;

  private queue: Int32Array;
  private inQueue: Uint8Array;
  private lastTargetTx = -1;
  private lastTargetTy = -1;
  private dirty = true;

  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
    const size = width * height;
    this.dist = new Uint16Array(size);
    this.dirX = new Float32Array(size);
    this.dirY = new Float32Array(size);
    this.queue = new Int32Array(size * 4);
    this.inQueue = new Uint8Array(size);
  }

  markDirty(): void {
    this.dirty = true;
  }

  updateIfNeeded(map: TileMap, targetWorldX: number, targetWorldY: number): boolean {
    const tx = Math.floor(targetWorldX / map.tileSize);
    const ty = Math.floor(targetWorldY / map.tileSize);
    if (!this.dirty && tx === this.lastTargetTx && ty === this.lastTargetTy) {
      return false;
    }
    this.compute(map, tx, ty);
    return true;
  }

  compute(map: TileMap, targetTx: number, targetTy: number): void {
    const w = this.width;
    const h = this.height;
    const size = w * h;

    this.dist.fill(UNREACHABLE);
    this.dirX.fill(0);
    this.dirY.fill(0);
    this.inQueue.fill(0);

    if (!map.inBounds(targetTx, targetTy)) {
      this.dirty = false;
      return;
    }

    // Ensure seed tile is walkable (fallback to nearest cardinal neighbor if hugging wall edge)
    let seedTx = targetTx;
    let seedTy = targetTy;
    if (!map.isInteriorWalkable(seedTx, seedTy)) {
      for (let i = 0; i < 4; i++) {
        const ntx = seedTx + DIRS[i][0];
        const nty = seedTy + DIRS[i][1];
        if (map.isInteriorWalkable(ntx, nty)) {
          seedTx = ntx;
          seedTy = nty;
          break;
        }
      }
    }

    const seedIdx = seedTy * w + seedTx;
    this.dist[seedIdx] = 0;

    let head = 0;
    let tail = 0;
    const qLen = this.queue.length;
    this.queue[tail] = seedIdx;
    tail = (tail + 1) % qLen;
    this.inQueue[seedIdx] = 1;

    // SPFA / Dijkstra relaxation on 8-connected grid with strict corner-cutting prevention
    while (head !== tail) {
      const idx = this.queue[head];
      head = (head + 1) % qLen;
      this.inQueue[idx] = 0;

      const cx = idx % w;
      const cy = (idx - cx) / w;
      const baseCost = this.dist[idx];

      for (let i = 0; i < 8; i++) {
        const [ox, oy, stepCost] = DIRS[i];
        const nx = cx + ox;
        const ny = cy + oy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        if (!map.isInteriorWalkable(nx, ny)) continue;

        // Prevent cutting corners diagonally across solid wall tiles
        if (ox !== 0 && oy !== 0) {
          if (!map.isInteriorWalkable(cx + ox, cy) || !map.isInteriorWalkable(cx, cy + oy)) {
            continue;
          }
        }

        const nIdx = ny * w + nx;
        const nextCost = baseCost + stepCost;
        if (nextCost < this.dist[nIdx]) {
          this.dist[nIdx] = nextCost;
          if (!this.inQueue[nIdx]) {
            this.queue[tail] = nIdx;
            tail = (tail + 1) % qLen;
            this.inQueue[nIdx] = 1;
          }
        }
      }
    }

    // Build normalized flow vector per reachable tile pointing to steepest descent neighbor
    for (let idx = 0; idx < size; idx++) {
      const curDist = this.dist[idx];
      if (curDist === 0 || curDist === UNREACHABLE) continue;

      const cx = idx % w;
      const cy = (idx - cx) / w;
      let bestCost = curDist;
      let bestDx = 0;
      let bestDy = 0;

      for (let i = 0; i < 8; i++) {
        const [ox, oy] = DIRS[i];
        const nx = cx + ox;
        const ny = cy + oy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;

        if (ox !== 0 && oy !== 0) {
          if (!map.isInteriorWalkable(cx + ox, cy) || !map.isInteriorWalkable(cx, cy + oy)) {
            continue;
          }
        }

        const nCost = this.dist[ny * w + nx];
        if (nCost < bestCost) {
          bestCost = nCost;
          bestDx = ox;
          bestDy = oy;
        }
      }

      if (bestDx !== 0 || bestDy !== 0) {
        const inv = 1 / Math.hypot(bestDx, bestDy);
        this.dirX[idx] = bestDx * inv;
        this.dirY[idx] = bestDy * inv;
      }
    }

    this.lastTargetTx = targetTx;
    this.lastTargetTy = targetTy;
    this.dirty = false;
  }

  sample(map: TileMap, worldX: number, worldY: number, out: { x: number; y: number }): boolean {
    const tx = Math.floor(worldX / map.tileSize);
    const ty = Math.floor(worldY / map.tileSize);
    if (tx < 0 || ty < 0 || tx >= this.width || ty >= this.height) {
      out.x = 0;
      out.y = 0;
      return false;
    }
    const idx = ty * this.width + tx;
    if (this.dist[idx] === UNREACHABLE) {
      out.x = 0;
      out.y = 0;
      return false;
    }
    out.x = this.dirX[idx];
    out.y = this.dirY[idx];
    return true;
  }

  getDistanceAt(tx: number, ty: number): number {
    if (tx < 0 || ty < 0 || tx >= this.width || ty >= this.height) return UNREACHABLE;
    return this.dist[ty * this.width + tx];
  }
}
