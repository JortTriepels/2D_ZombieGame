export function clamp(val: number, min: number, max: number): number {
  return val < min ? min : val > max ? max : val;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function normalizeAngle(angle: number): number {
  while (angle > Math.PI) angle -= Math.PI * 2;
  while (angle < -Math.PI) angle += Math.PI * 2;
  return angle;
}

export function lerpAngle(a: number, b: number, t: number): number {
  const diff = normalizeAngle(b - a);
  return a + diff * t;
}

export function distSq(ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  return dx * dx + dy * dy;
}

export function dist(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(bx - ax, by - ay);
}

/**
 * Computes closest point parameter t in [0, 1] and perpendicular squared distance
 * from circle center (cx, cy) to line segment (x1, y1)-(x2, y2).
 */
export function segmentCircleDistance(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  cx: number,
  cy: number
): { distSq: number; t: number; hitX: number; hitY: number } {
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
