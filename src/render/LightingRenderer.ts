import { PERKS } from '../config/perks.ts';
import { POWERUPS } from '../config/powerups.ts';
import { lerp, lerpAngle } from '../core/Math2D.ts';
import type { TileMap } from '../map/TileMap.ts';
import type { Projectile } from '../types/entities.ts';
import type { GameState } from '../types/state.ts';
import type { MuzzleFlash } from './EffectsRenderer.ts';

/**
 * Dynamic 2D lighting overlay rendered at half-resolution for fast 60 FPS compositing.
 * Combines ambient darkness, room ceiling lights (responding to Power Switch),
 * directional player flashlight cone, machine glows, and muzzle/plasma flashes.
 */
export class LightingRenderer {
  private lightCanvas: HTMLCanvasElement;
  private lctx: CanvasRenderingContext2D;
  private scale = 0.5;

  constructor() {
    this.lightCanvas = document.createElement('canvas');
    const ctx = this.lightCanvas.getContext('2d');
    if (!ctx) throw new Error('Could not create lighting 2D context');
    this.lctx = ctx;
  }

  resize(viewW: number, viewH: number): void {
    const w = Math.max(1, Math.ceil(viewW * this.scale));
    const h = Math.max(1, Math.ceil(viewH * this.scale));
    if (this.lightCanvas.width !== w || this.lightCanvas.height !== h) {
      this.lightCanvas.width = w;
      this.lightCanvas.height = h;
    }
  }

  render(
    mainCtx: CanvasRenderingContext2D,
    map: TileMap,
    state: GameState,
    projectiles: Projectile[],
    muzzleFlashes: MuzzleFlash[],
    camLeft: number,
    camTop: number,
    viewW: number,
    viewH: number,
    alpha: number
  ): void {
    this.resize(viewW, viewH);
    const lctx = this.lctx;
    const lw = this.lightCanvas.width;
    const lh = this.lightCanvas.height;

    const powerOn = state.powerOn;
    const time = state.elapsedSeconds;

    lctx.save();
    lctx.globalCompositeOperation = 'source-over';
    // Base darkness layer (dimmer emergency ambiance before power is restored)
    lctx.fillStyle = powerOn ? 'rgba(8, 12, 20, 0.44)' : 'rgba(6, 9, 15, 0.76)';
    lctx.fillRect(0, 0, lw, lh);

    // Cut out light sources
    lctx.scale(this.scale, this.scale);
    lctx.translate(-camLeft, -camTop);
    lctx.globalCompositeOperation = 'destination-out';

    const px = lerp(state.player.prevX, state.player.x, alpha);
    const py = lerp(state.player.prevY, state.player.y, alpha);
    const pAng = lerpAngle(state.player.prevAngle, state.player.angle, alpha);

    // 1. Player personal awareness halo (so zombies behind you are still visible)
    this.cutRadialLight(lctx, px, py, 135, 0.92);

    // 2. Player directional tactical flashlight cone
    lctx.save();
    lctx.translate(px, py);
    lctx.rotate(pAng);
    const coneLen = 430;
    const coneSpread = 0.46;
    const coneGrad = lctx.createRadialGradient(14, 0, 12, 14, 0, coneLen);
    coneGrad.addColorStop(0, 'rgba(0, 0, 0, 1)');
    coneGrad.addColorStop(0.55, 'rgba(0, 0, 0, 0.88)');
    coneGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    lctx.fillStyle = coneGrad;
    lctx.beginPath();
    lctx.moveTo(8, 0);
    lctx.arc(8, 0, coneLen, -coneSpread, coneSpread);
    lctx.closePath();
    lctx.fill();
    lctx.restore();

    // 3. Ceiling room lights
    for (let i = 0; i < map.lights.length; i++) {
      const light = map.lights[i];
      const flicker = powerOn
        ? 1
        : 0.92 + Math.sin(time * 9 + i * 2.1) * 0.08;
      const intensity = (powerOn ? light.intensityOn : light.intensityOff) * flicker;
      this.cutRadialLight(lctx, light.x, light.y, light.radius, intensity);
    }

    // 4. Mystery Box, Power Switch, Powered Perk Machines & Upgrade Station glows
    this.cutRadialLight(lctx, map.mysteryBox.x, map.mysteryBox.y, 130, 0.8);
    this.cutRadialLight(lctx, map.powerSwitch.x, map.powerSwitch.y, 85, 0.72);
    if (powerOn) {
      for (const pm of map.perkMachines) {
        this.cutRadialLight(lctx, pm.x, pm.y, 115, 0.8);
      }
      this.cutRadialLight(lctx, map.upgradeStation.x, map.upgradeStation.y, 155, 0.92);
    }

    // 5. Power-up drops & muzzle flashes & Ray Blaster shots
    for (const drop of state.powerUpDrops) {
      this.cutRadialLight(lctx, drop.x, drop.y, 80, 0.85);
    }
    for (const mf of muzzleFlashes) {
      this.cutRadialLight(lctx, mf.x, mf.y, 180, 0.95);
    }
    for (let i = 0; i < projectiles.length; i++) {
      const p = projectiles[i];
      if (!p.active) continue;
      if (p.isWonder || p.isUpgraded) {
        this.cutRadialLight(lctx, p.x, p.y, p.isWonder ? 95 : 55, 0.75);
      }
    }

    lctx.restore();

    // Composite darkness mask onto main viewport
    mainCtx.save();
    mainCtx.setTransform(1, 0, 0, 1, 0, 0);
    mainCtx.drawImage(this.lightCanvas, 0, 0, lw, lh, 0, 0, mainCtx.canvas.width, mainCtx.canvas.height);
    mainCtx.restore();

    // Subtle colored additive glow passes for atmosphere (flashlight tint + station glows)
    mainCtx.save();
    mainCtx.globalCompositeOperation = 'lighter';

    // Warm flashlight beam haze
    mainCtx.save();
    mainCtx.translate(px, py);
    mainCtx.rotate(pAng);
    const tintGrad = mainCtx.createRadialGradient(14, 0, 10, 14, 0, 390);
    tintGrad.addColorStop(0, 'rgba(255, 244, 214, 0.13)');
    tintGrad.addColorStop(0.6, 'rgba(215, 232, 255, 0.05)');
    tintGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    mainCtx.fillStyle = tintGrad;
    mainCtx.beginPath();
    mainCtx.moveTo(8, 0);
    mainCtx.arc(8, 0, 390, -0.42, 0.42);
    mainCtx.closePath();
    mainCtx.fill();
    mainCtx.restore();

    // Mystery box golden aura
    this.drawColoredGlow(mainCtx, map.mysteryBox.x, map.mysteryBox.y, 85, 'rgba(255, 206, 72, 0.15)');

    // Powered Perk & Pack-a-Punch colored glows
    if (powerOn) {
      for (const pm of map.perkMachines) {
        const perk = PERKS[pm.perkId];
        this.drawColoredGlow(mainCtx, pm.x, pm.y, 75, hexToRgba(perk.glowColor, 0.14));
      }
      this.drawColoredGlow(
        mainCtx,
        map.upgradeStation.x,
        map.upgradeStation.y,
        115,
        'rgba(212, 82, 255, 0.18)'
      );
    }

    // Power-up drop colored aura
    for (const drop of state.powerUpDrops) {
      const cfg = POWERUPS[drop.type];
      this.drawColoredGlow(mainCtx, drop.x, drop.y, 54, hexToRgba(cfg.glowColor, 0.18));
    }

    mainCtx.restore();
  }

  private cutRadialLight(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    radius: number,
    intensity: number
  ): void {
    const g = ctx.createRadialGradient(x, y, radius * 0.08, x, y, radius);
    g.addColorStop(0, `rgba(0, 0, 0, ${intensity})`);
    g.addColorStop(0.6, `rgba(0, 0, 0, ${intensity * 0.55})`);
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  }

  private drawColoredGlow(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    radius: number,
    rgba: string
  ): void {
    const g = ctx.createRadialGradient(x, y, 4, x, y, radius);
    g.addColorStop(0, rgba);
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  }
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16) || 255;
  const g = parseInt(clean.slice(2, 4), 16) || 255;
  const b = parseInt(clean.slice(4, 6), 16) || 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
