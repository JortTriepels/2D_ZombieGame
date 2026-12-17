import { MAX_DECALS } from '../../shared/config/constants.ts';

/**
 * Offscreen persistent decal buffer for blood splatters, blast scorch marks,
 * and spent brass shell casings. Drawn in O(1) per frame and resizes cleanly
 * when switching between maps of different dimensions.
 */
export class DecalLayer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private decalCount = 0;

  constructor(width: number, height: number) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = width;
    this.canvas.height = height;
    const ctx = this.canvas.getContext('2d');
    if (!ctx) throw new Error('Could not create decal 2D context');
    this.ctx = ctx;
  }

  resize(width: number, height: number): void {
    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
    }
    this.clear();
  }

  clear(): void {
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    this.decalCount = 0;
  }

  private fadeOldIfNeeded(): void {
    this.decalCount++;
    if (this.decalCount > MAX_DECALS) {
      this.ctx.save();
      this.ctx.globalCompositeOperation = 'destination-out';
      this.ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
      this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
      this.ctx.restore();
      this.decalCount = Math.floor(MAX_DECALS * 0.65);
    }
  }

  stampBlood(x: number, y: number, angle: number, large: boolean): void {
    this.fadeOldIfNeeded();
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);

    const drops = large ? 7 : 3;
    for (let i = 0; i < drops; i++) {
      const dist = (large ? 6 : 2) + Math.random() * (large ? 20 : 10);
      const spread = (Math.random() - 0.5) * 0.9;
      const rx = Math.cos(spread) * dist;
      const ry = Math.sin(spread) * dist;
      const rad = (large ? 3.5 : 2) + Math.random() * (large ? 6.5 : 3.5);
      ctx.fillStyle = i % 2 === 0 ? 'rgba(112, 12, 18, 0.72)' : 'rgba(78, 8, 12, 0.62)';
      ctx.beginPath();
      ctx.ellipse(rx, ry, rad * 1.25, rad * 0.85, spread, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  stampScorch(x: number, y: number, radius: number): void {
    this.fadeOldIfNeeded();
    const ctx = this.ctx;
    const grad = ctx.createRadialGradient(x, y, radius * 0.1, x, y, radius * 0.85);
    grad.addColorStop(0, 'rgba(12, 14, 16, 0.65)');
    grad.addColorStop(0.55, 'rgba(20, 22, 26, 0.35)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, radius * 0.85, 0, Math.PI * 2);
    ctx.fill();
  }

  stampShellCasing(x: number, y: number, angle: number, upgraded: boolean): void {
    this.fadeOldIfNeeded();
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.fillStyle = upgraded ? 'rgba(218, 140, 255, 0.75)' : 'rgba(212, 178, 86, 0.72)';
    ctx.fillRect(-2.5, -1, 5, 2);
    ctx.restore();
  }

  drawTo(
    targetCtx: CanvasRenderingContext2D,
    camLeft: number,
    camTop: number,
    viewW: number,
    viewH: number
  ): void {
    const sx = Math.max(0, Math.floor(camLeft));
    const sy = Math.max(0, Math.floor(camTop));
    const sw = Math.min(this.canvas.width - sx, Math.ceil(viewW) + 2);
    const sh = Math.min(this.canvas.height - sy, Math.ceil(viewH) + 2);
    if (sw <= 0 || sh <= 0) return;
    targetCtx.drawImage(this.canvas, sx, sy, sw, sh, sx, sy, sw, sh);
  }
}
