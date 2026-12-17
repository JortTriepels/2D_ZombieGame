import { clamp, lerp } from '../../shared/core/Math2D.ts';

export class Camera {
  x = 0;
  y = 0;
  viewportW = 1280;
  viewportH = 720;

  private trauma = 0;
  shakeOffsetX = 0;
  shakeOffsetY = 0;

  snapTo(targetX: number, targetY: number, worldW: number, worldH: number): void {
    this.x = targetX;
    this.y = targetY;
    this.clampToWorld(worldW, worldH);
  }

  addTrauma(amount: number): void {
    this.trauma = Math.min(1, this.trauma + amount);
  }

  update(
    targetX: number,
    targetY: number,
    mouseScreenX: number,
    mouseScreenY: number,
    worldW: number,
    worldH: number,
    dt: number
  ): void {
    // Subtle cursor look-ahead so players can see farther in their aim direction
    const offsetFromCenterX = mouseScreenX - this.viewportW * 0.5;
    const offsetFromCenterY = mouseScreenY - this.viewportH * 0.5;
    const lookX = clamp(offsetFromCenterX * 0.14, -95, 95);
    const lookY = clamp(offsetFromCenterY * 0.14, -70, 70);

    const desiredX = targetX + lookX;
    const desiredY = targetY + lookY;
    const smooth = 1 - Math.exp(-9.5 * dt);
    this.x = lerp(this.x, desiredX, smooth);
    this.y = lerp(this.y, desiredY, smooth);
    this.clampToWorld(worldW, worldH);

    // Trauma-squared screen shake decay
    if (this.trauma > 0) {
      const shake = this.trauma * this.trauma * 15;
      this.shakeOffsetX = (Math.random() * 2 - 1) * shake;
      this.shakeOffsetY = (Math.random() * 2 - 1) * shake;
      this.trauma = Math.max(0, this.trauma - dt * 2.4);
    } else {
      this.shakeOffsetX = 0;
      this.shakeOffsetY = 0;
    }
  }

  private clampToWorld(worldW: number, worldH: number): void {
    const halfW = this.viewportW * 0.5;
    const halfH = this.viewportH * 0.5;
    if (worldW > this.viewportW) {
      this.x = clamp(this.x, halfW, worldW - halfW);
    } else {
      this.x = worldW * 0.5;
    }
    if (worldH > this.viewportH) {
      this.y = clamp(this.y, halfH, worldH - halfH);
    } else {
      this.y = worldH * 0.5;
    }
  }

  getLeft(): number {
    return this.x - this.viewportW * 0.5 + this.shakeOffsetX;
  }

  getTop(): number {
    return this.y - this.viewportH * 0.5 + this.shakeOffsetY;
  }

  screenToWorld(sx: number, sy: number): { x: number; y: number } {
    return {
      x: sx + (this.x - this.viewportW * 0.5),
      y: sy + (this.y - this.viewportH * 0.5),
    };
  }
}
