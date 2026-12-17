/**
 * Flat, zero-GC spatial hash grid for O(N) zombie separation steering and combat broadphase.
 */
export class SpatialHash {
    cellSize;
    cols;
    rows;
    buckets;
    constructor(worldWidth, worldHeight, cellSize) {
        this.cellSize = cellSize;
        this.cols = Math.ceil(worldWidth / cellSize) + 1;
        this.rows = Math.ceil(worldHeight / cellSize) + 1;
        const total = this.cols * this.rows;
        this.buckets = new Array(total);
        for (let i = 0; i < total; i++) {
            this.buckets[i] = [];
        }
    }
    clear() {
        for (let i = 0; i < this.buckets.length; i++) {
            this.buckets[i].length = 0;
        }
    }
    insert(item) {
        const cx = Math.floor(item.x / this.cellSize);
        const cy = Math.floor(item.y / this.cellSize);
        if (cx < 0 || cy < 0 || cx >= this.cols || cy >= this.rows)
            return;
        this.buckets[cy * this.cols + cx].push(item);
    }
    queryRadius(x, y, radius, visitor) {
        const minX = Math.max(0, Math.floor((x - radius) / this.cellSize));
        const maxX = Math.min(this.cols - 1, Math.floor((x + radius) / this.cellSize));
        const minY = Math.max(0, Math.floor((y - radius) / this.cellSize));
        const maxY = Math.min(this.rows - 1, Math.floor((y + radius) / this.cellSize));
        for (let cy = minY; cy <= maxY; cy++) {
            const rowOffset = cy * this.cols;
            for (let cx = minX; cx <= maxX; cx++) {
                const bucket = this.buckets[rowOffset + cx];
                for (let i = 0; i < bucket.length; i++) {
                    visitor(bucket[i]);
                }
            }
        }
    }
}
//# sourceMappingURL=SpatialHash.js.map