import { PERKS } from '../config/perks.ts';
import { POWERUPS } from '../config/powerups.ts';
import { lerp, lerpAngle } from '../core/Math2D.ts';
import type { TileMap } from '../map/TileMap.ts';
import type { Projectile } from '../types/entities.ts';
import type { GameState } from '../types/state.ts';
import type { MuzzleFlash } from './EffectsRenderer.ts';

/**
 * Dynamic 2D lighting overlay rendered at half-resolution for fast 60 FPS compositing.
 * Supports:
 *  - Locked pre-power Current Lighting (darkness + directional flashlight cone)
 *  - Brief electrical power-on surge flicker animation
 *  - Post-power Full Lighting (skips darkness mask completely for crisp full-map visibility & max FPS)
 *  - Post-power Current Lighting toggle (restores moody darkness + flashlight challenge)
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
    const powerOn = state.powerOn;
    const isFullLighting = powerOn && state.lightingMode === 'full';
    const flickerTimer = state.powerFlickerTimer;

    // Determine ambient darkness alpha:
    //  - Full Lighting (settled): 0 (skip darkness mask pass entirely!)
    //  - Power-on flicker surge: rapid ballast stutter fading to 0
    //  - Current Lighting: 0.76 pre-power, 0.72 post-power (preserves moody flashlight atmosphere)
    let darknessAlpha = 0;
    if (isFullLighting) {
      if (flickerTimer > 0) {
        const progress = 1 - flickerTimer / 1.05;
        if (progress < 0.62) {
          // Rapid fluorescent starter stutter
          const pulse = Math.sin(progress * 44) > 0 ? 0.14 : 0.64;
          darknessAlpha = pulse * (1 - progress * 0.45);
        } else {
          // Smooth final fade into bright full lighting
          const tail = (progress - 0.62) / 0.38;
          darknessAlpha = 0.25 * (1 - tail);
        }
      } else {
        darknessAlpha = 0;
      }
    } else {
      darknessAlpha = powerOn ? 0.72 : 0.76;
    }

    const px = lerp(state.player.prevX, state.player.x, alpha);
    const py = lerp(state.player.prevY, state.player.y, alpha);
    const pAng = lerpAngle(state.player.prevAngle, state.player.angle, alpha);

    // Darkness & flashlight cutout pass (skipped in settled Full Lighting for zero FPS cost)
    if (darknessAlpha > 0.005) {
      this.resize(viewW, viewH);
      const lctx = this.lctx;
      const lw = this.lightCanvas.width;
      const lh = this.lightCanvas.height;
      const time = state.elapsedSeconds;

      lctx.save();
      lctx.globalCompositeOperation = 'source-over';
      lctx.fillStyle = `rgba(6, 9, 15, ${darknessAlpha.toFixed(3)})`;
      lctx.fillRect(0, 0, lw, lh);

      lctx.scale(this.scale, this.scale);
      lctx.translate(-camLeft, -camTop);
      lctx.globalCompositeOperation = 'destination-out';

      // 1. Player personal awareness halo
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
        const flicker = powerOn ? 1 : 0.92 + Math.sin(time * 9 + i * 2.1) * 0.08;
        const intensity = (powerOn ? light.intensityOff * 1.15 : light.intensityOff) * flicker;
        this.cutRadialLight(lctx, light.x, light.y, light.radius, Math.min(0.85, intensity));
      }

      // 4. Key station & combat lights
      this.cutRadialLight(lctx, map.mysteryBox.x, map.mysteryBox.y, 130, 0.8);
      this.cutRadialLight(lctx, map.powerSwitch.x, map.powerSwitch.y, 85, 0.72);
      if (powerOn) {
        for (const pm of map.perkMachines) {
          this.cutRadialLight(lctx, pm.x, pm.y, 115, 0.85);
        }
        this.cutRadialLight(lctx, map.upgradeStation.x, map.upgradeStation.y, 155, 0.92);
      }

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
      mainCtx.drawImage(
        this.lightCanvas,
        0,
        0,
        lw,
        lh,
        0,
        0,
        mainCtx.canvas.width,
        mainCtx.canvas.height
      );
      mainCtx.restore();
    }

    // Crisp colored additive glows (kept active in both modes so stations & combat pop)
    mainCtx.save();
    mainCtx.globalCompositeOperation = 'lighter';

    // Flashlight beam haze only when in Current Lighting
    if (!isFullLighting) {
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
    }

    // Muzzle flash localized bloom in both lighting modes
    for (const mf of muzzleFlashes) {
      this.drawColoredGlow(mainCtx, mf.x, mf.y, 68, hexToRgba(mf.color, 0.2));
    }

    // Mystery box golden aura
    this.drawColoredGlow(mainCtx, map.mysteryBox.x, map.mysteryBox.y, 85, 'rgba(255, 206, 72, 0.15)');

    // Powered Perk & Pack-a-Punch colored glows
    if (powerOn) {
      for (const pm of map.perkMachines) {
        const perk = PERKS[pm.perkId];
        this.drawColoredGlow(mainCtx, pm.x, pm.y, 75, hexToRgba(perk.glowColor, 0.15));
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
