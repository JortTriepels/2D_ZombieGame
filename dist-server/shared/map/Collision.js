import { clamp } from "../core/Math2D.js";
/**
 * Resolves a circle moving from (x, y) by (dx, dy) against solid tiles
 * using iterative closest-point push-out for smooth wall & corner sliding.
 */
export function moveCircleWithTileCollision(map, x, y, dx, dy, radius, isSolid) {
    let nx = x + dx;
    let ny = y + dy;
    let collided = false;
    const ts = map.tileSize;
    const rSq = radius * radius;
    // Two passes cleanly resolve corner seams between adjacent solid tiles
    for (let pass = 0; pass < 2; pass++) {
        const minTx = Math.floor((nx - radius) / ts);
        const maxTx = Math.floor((nx + radius) / ts);
        const minTy = Math.floor((ny - radius) / ts);
        const maxTy = Math.floor((ny + radius) / ts);
        for (let ty = minTy; ty <= maxTy; ty++) {
            for (let tx = minTx; tx <= maxTx; tx++) {
                if (!isSolid(tx, ty))
                    continue;
                const rectMinX = tx * ts;
                const rectMaxX = rectMinX + ts;
                const rectMinY = ty * ts;
                const rectMaxY = rectMinY + ts;
                const closestX = clamp(nx, rectMinX, rectMaxX);
                const closestY = clamp(ny, rectMinY, rectMaxY);
                const diffX = nx - closestX;
                const diffY = ny - closestY;
                const distSq = diffX * diffX + diffY * diffY;
                if (distSq < rSq) {
                    collided = true;
                    if (distSq > 1e-8) {
                        const d = Math.sqrt(distSq);
                        const overlap = radius - d;
                        nx += (diffX / d) * overlap;
                        ny += (diffY / d) * overlap;
                    }
                    else {
                        // Center somehow inside tile: push out along shallowest axis
                        const leftPen = nx - rectMinX;
                        const rightPen = rectMaxX - nx;
                        const topPen = ny - rectMinY;
                        const bottomPen = rectMaxY - ny;
                        const minPen = Math.min(leftPen, rightPen, topPen, bottomPen);
                        if (minPen === leftPen)
                            nx = rectMinX - radius;
                        else if (minPen === rightPen)
                            nx = rectMaxX + radius;
                        else if (minPen === topPen)
                            ny = rectMinY - radius;
                        else
                            ny = rectMaxY + radius;
                    }
                }
            }
        }
    }
    return { x: nx, y: ny, collided };
}
/**
 * Steps a fast projectile segment against bullet-solid tiles.
 * Returns null if clear, or impact coordinates if blocked.
 */
export function raycastBulletWall(map, x1, y1, x2, y2) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const dist = Math.hypot(dx, dy);
    if (dist < 1e-4)
        return null;
    const stepSize = 8;
    const steps = Math.max(1, Math.ceil(dist / stepSize));
    const inv = 1 / steps;
    for (let i = 1; i <= steps; i++) {
        const t = i * inv;
        const px = x1 + dx * t;
        const py = y1 + dy * t;
        const tx = Math.floor(px / map.tileSize);
        const ty = Math.floor(py / map.tileSize);
        if (map.isSolidForBullet(tx, ty)) {
            return { x: px, y: py, t };
        }
    }
    return null;
}
//# sourceMappingURL=Collision.js.map