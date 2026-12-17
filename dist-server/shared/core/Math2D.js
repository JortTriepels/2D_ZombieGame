export function clamp(val, min, max) {
    return val < min ? min : val > max ? max : val;
}
export function lerp(a, b, t) {
    return a + (b - a) * t;
}
export function normalizeAngle(angle) {
    while (angle > Math.PI)
        angle -= Math.PI * 2;
    while (angle < -Math.PI)
        angle += Math.PI * 2;
    return angle;
}
export function lerpAngle(a, b, t) {
    const diff = normalizeAngle(b - a);
    return a + diff * t;
}
export function distSq(ax, ay, bx, by) {
    const dx = bx - ax;
    const dy = by - ay;
    return dx * dx + dy * dy;
}
export function dist(ax, ay, bx, by) {
    return Math.hypot(bx - ax, by - ay);
}
/**
 * Computes closest point parameter t in [0, 1] and perpendicular squared distance
 * from circle center (cx, cy) to line segment (x1, y1)-(x2, y2).
 */
export function segmentCircleDistance(x1, y1, x2, y2, cx, cy) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const lenSq = dx * dx + dy * dy;
    let t = 0;
    if (lenSq > 1e-8) {
        t = clamp(((cx - x1) * dx + (cy - y1) * dy) / lenSq, 0, 1);
    }
    const hitX = x1 + t * dx;
    const hitY = y1 + t * dy;
    const ex = cx - hitX;
    const ey = cy - hitY;
    return { distSq: ex * ex + ey * ey, t, hitX, hitY };
}
//# sourceMappingURL=Math2D.js.map