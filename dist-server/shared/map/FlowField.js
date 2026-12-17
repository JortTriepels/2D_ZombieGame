const UNREACHABLE = 0xffff;
// 8 directions: 4 cardinal first, then 4 diagonal
const DIRS = [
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
    width;
    height;
    dist;
    dirX;
    dirY;
    queue;
    inQueue;
    lastTargetsKey = '';
    dirty = true;
    constructor(width, height) {
        this.width = width;
        this.height = height;
        const size = width * height;
        this.dist = new Uint16Array(size);
        this.dirX = new Float32Array(size);
        this.dirY = new Float32Array(size);
        this.queue = new Int32Array(size * 4);
        this.inQueue = new Uint8Array(size);
    }
    markDirty() {
        this.dirty = true;
    }
    updateIfNeeded(map, targetWorldX, targetWorldY) {
        return this.updateIfNeededMulti(map, [{ x: targetWorldX, y: targetWorldY }]);
    }
    /**
     * Multi-source Dijkstra flow-field update: seeds all alive players simultaneously
     * at distance 0 so 50+ zombies naturally split toward the nearest reachable player
     * with zero extra pathfinding cost.
     */
    updateIfNeededMulti(map, targets) {
        if (targets.length === 0)
            return false;
        let key = '';
        const tileCoords = [];
        for (let i = 0; i < targets.length; i++) {
            const tx = Math.floor(targets[i].x / map.tileSize);
            const ty = Math.floor(targets[i].y / map.tileSize);
            tileCoords.push({ tx, ty });
            key += `${tx},${ty};`;
        }
        if (!this.dirty && key === this.lastTargetsKey) {
            return false;
        }
        this.computeMulti(map, tileCoords);
        this.lastTargetsKey = key;
        return true;
    }
    compute(map, targetTx, targetTy) {
        this.computeMulti(map, [{ tx: targetTx, ty: targetTy }]);
        this.lastTargetsKey = `${targetTx},${targetTy};`;
    }
    computeMulti(map, targetTiles) {
        const w = this.width;
        const h = this.height;
        const size = w * h;
        this.dist.fill(UNREACHABLE);
        this.dirX.fill(0);
        this.dirY.fill(0);
        this.inQueue.fill(0);
        let head = 0;
        let tail = 0;
        const qLen = this.queue.length;
        let seededAny = false;
        for (let t = 0; t < targetTiles.length; t++) {
            let seedTx = targetTiles[t].tx;
            let seedTy = targetTiles[t].ty;
            if (!map.inBounds(seedTx, seedTy))
                continue;
            if (!map.isInteriorWalkable(seedTx, seedTy)) {
                let found = false;
                for (let i = 0; i < 4; i++) {
                    const ntx = seedTx + DIRS[i][0];
                    const nty = seedTy + DIRS[i][1];
                    if (map.isInteriorWalkable(ntx, nty)) {
                        seedTx = ntx;
                        seedTy = nty;
                        found = true;
                        break;
                    }
                }
                if (!found)
                    continue;
            }
            const seedIdx = seedTy * w + seedTx;
            if (this.dist[seedIdx] !== 0) {
                this.dist[seedIdx] = 0;
                this.queue[tail] = seedIdx;
                tail = (tail + 1) % qLen;
                this.inQueue[seedIdx] = 1;
                seededAny = true;
            }
        }
        if (!seededAny) {
            this.dirty = false;
            return;
        }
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
                if (nx < 0 || ny < 0 || nx >= w || ny >= h)
                    continue;
                if (!map.isInteriorWalkable(nx, ny))
                    continue;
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
            if (curDist === 0 || curDist === UNREACHABLE)
                continue;
            const cx = idx % w;
            const cy = (idx - cx) / w;
            let bestCost = curDist;
            let bestDx = 0;
            let bestDy = 0;
            for (let i = 0; i < 8; i++) {
                const [ox, oy] = DIRS[i];
                const nx = cx + ox;
                const ny = cy + oy;
                if (nx < 0 || ny < 0 || nx >= w || ny >= h)
                    continue;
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
        this.dirty = false;
    }
    sample(map, worldX, worldY, out) {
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
    getDistanceAt(tx, ty) {
        if (tx < 0 || ty < 0 || tx >= this.width || ty >= this.height)
            return UNREACHABLE;
        return this.dist[ty * this.width + tx];
    }
}
//# sourceMappingURL=FlowField.js.map