import { MAX_FLOATING_TEXTS, MAX_PARTICLES } from '../../shared/config/constants.ts';
import { ObjectPool } from '../../shared/core/ObjectPool.ts';
import type { FloatingText, Particle, Projectile } from '../../shared/types/entities.ts';
import type { LightningSegment } from '../../shared/types/events.ts';
import type { GameState } from '../../shared/types/state.ts';
import type { DecalLayer } from './DecalLayer.ts';

export interface MuzzleFlash {
  x: number;
  y: number;
  angle: number;
  color: string;
  timer: number;
  maxTimer: number;
  size: number;
}

export interface LightningArcEffect {
  segments: LightningSegment[];
  color: string;
  upgraded: boolean;
  timer: number;
  maxTimer: number;
}

export interface VisualTracer {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
  width: number;
  timer: number;
  maxTimer: number;
}

export class EffectsRenderer {
  readonly particles: ObjectPool<Particle>;
  readonly floatingTexts: ObjectPool<FloatingText>;
  readonly muzzleFlashes: MuzzleFlash[] = [];
  readonly lightningArcs: LightningArcEffect[] = [];
  readonly visualTracers: VisualTracer[] = [];

  constructor() {
    this.particles = new ObjectPool<Particle>(MAX_PARTICLES, () => ({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      size: 2,
      color: '#fff',
      alpha: 1,
      life: 0,
      maxLife: 0.4,
      drag: 4,
      kind: 'spark',
      angle: 0,
      spin: 0,
    }));

    this.floatingTexts = new ObjectPool<FloatingText>(MAX_FLOATING_TEXTS, () => ({
      active: false,
      x: 0,
      y: 0,
      vy: -38,
      text: '',
      color: '#ffe066',
      scale: 1,
      life: 0,
      maxLife: 0.85,
    }));
  }

  reset(): void {
    this.particles.resetAll();
    this.floatingTexts.resetAll();
    this.muzzleFlashes.length = 0;
    this.lightningArcs.length = 0;
    this.visualTracers.length = 0;
  }

  spawnVisualTracer(
    x: number,
    y: number,
    angle: number,
    color: string,
    pellets: number,
    isSniper: boolean,
    upgraded: boolean
  ): void {
    const count = Math.min(8, Math.max(1, pellets));
    const len = isSniper ? 520 : pellets > 1 ? 260 : 340;
    for (let i = 0; i < count; i++) {
      const spread = pellets > 1 ? (Math.random() - 0.5) * 0.36 : (Math.random() - 0.5) * 0.03;
      const a = angle + spread;
      this.visualTracers.push({
        x1: x,
        y1: y,
        x2: x + Math.cos(a) * len,
        y2: y + Math.sin(a) * len,
        color,
        width: isSniper ? (upgraded ? 4 : 3.2) : upgraded ? 2.8 : 1.9,
        timer: isSniper ? 0.14 : 0.075,
        maxTimer: isSniper ? 0.14 : 0.075,
      });
    }
  }

  spawnLightningChain(segments: LightningSegment[], color: string, upgraded: boolean): void {
    if (segments.length > 0) {
      this.lightningArcs.push({
        segments,
        color,
        upgraded,
        timer: 0.24,
        maxTimer: 0.24,
      });
    }
    for (const seg of segments) {
      for (let i = 0; i < 6; i++) {
        const p = this.particles.acquire();
        const a = Math.random() * Math.PI * 2;
        const spd = 75 + Math.random() * 145;
        p.x = seg.x2;
        p.y = seg.y2;
        p.vx = Math.cos(a) * spd;
        p.vy = Math.sin(a) * spd;
        p.size = 2.4 + Math.random() * 1.8;
        p.color = i % 2 === 0 ? color : '#ffffff';
        p.alpha = 1;
        p.life = 0.22 + Math.random() * 0.14;
        p.maxLife = p.life;
        p.drag = 7;
        p.kind = 'spark';
        p.angle = a;
        p.spin = 0;
      }
    }
  }

  spawnMuzzleFlash(x: number, y: number, angle: number, color: string, upgraded: boolean): void {
    this.muzzleFlashes.push({
      x,
      y,
      angle,
      color,
      timer: 0.065,
      maxTimer: 0.065,
      size: upgraded ? 22 : 16,
    });

    for (let i = 0; i < 3; i++) {
      const p = this.particles.acquire();
      const spread = angle + (Math.random() - 0.5) * 0.7;
      const spd = 40 + Math.random() * 85;
      p.x = x;
      p.y = y;
      p.vx = Math.cos(spread) * spd;
      p.vy = Math.sin(spread) * spd;
      p.size = 3 + Math.random() * 3;
      p.color = 'rgba(210, 215, 225, 0.5)';
      p.alpha = 0.5;
      p.life = 0.25 + Math.random() * 0.15;
      p.maxLife = p.life;
      p.drag = 6;
      p.kind = 'smoke';
      p.angle = 0;
      p.spin = 0;
    }

    const ejectAngle = angle + Math.PI * 0.5 + (Math.random() - 0.5) * 0.4;
    const casing = this.particles.acquire();
    const spd = 65 + Math.random() * 45;
    casing.x = x - Math.cos(angle) * 12;
    casing.y = y - Math.sin(angle) * 12;
    casing.vx = Math.cos(ejectAngle) * spd;
    casing.vy = Math.sin(ejectAngle) * spd;
    casing.size = 2.5;
    casing.color = upgraded ? '#d88cff' : '#e0bd5e';
    casing.alpha = 1;
    casing.life = 0.28 + Math.random() * 0.12;
    casing.maxLife = casing.life;
    casing.drag = 7;
    casing.kind = 'casing';
    casing.angle = Math.random() * Math.PI * 2;
    casing.spin = (Math.random() - 0.5) * 24;
  }

  spawnBloodBurst(x: number, y: number, angle: number, isCrit: boolean, killed: boolean): void {
    const count = killed ? 14 : isCrit ? 9 : 6;
    for (let i = 0; i < count; i++) {
      const p = this.particles.acquire();
      const spread = angle + (Math.random() - 0.5) * (killed ? 2.4 : 1.1);
      const spd = 70 + Math.random() * (killed ? 190 : 130);
      p.x = x;
      p.y = y;
      p.vx = Math.cos(spread) * spd;
      p.vy = Math.sin(spread) * spd;
      p.size = (killed ? 2.5 : 2) + Math.random() * 3;
      p.color = i % 3 === 0 ? '#6e0d12' : '#b8141e';
      p.alpha = 0.95;
      p.life = 0.25 + Math.random() * 0.22;
      p.maxLife = p.life;
      p.drag = 6.5;
      p.kind = 'blood';
      p.angle = 0;
      p.spin = 0;
    }

    if (isCrit) {
      for (let i = 0; i < 6; i++) {
        const p = this.particles.acquire();
        const a = Math.random() * Math.PI * 2;
        const spd = 90 + Math.random() * 140;
        p.x = x;
        p.y = y;
        p.vx = Math.cos(a) * spd;
        p.vy = Math.sin(a) * spd;
        p.size = 2.4;
        p.color = '#ffd84d';
        p.alpha = 1;
        p.life = 0.22 + Math.random() * 0.14;
        p.maxLife = p.life;
        p.drag = 8;
        p.kind = 'spark';
        p.angle = a;
        p.spin = 0;
      }
    }
  }

  spawnWoodSplinters(x: number, y: number, count = 8): void {
    for (let i = 0; i < count; i++) {
      const p = this.particles.acquire();
      const a = Math.random() * Math.PI * 2;
      const spd = 55 + Math.random() * 120;
      p.x = x;
      p.y = y;
      p.vx = Math.cos(a) * spd;
      p.vy = Math.sin(a) * spd;
      p.size = 4 + Math.random() * 4;
      p.color = i % 2 === 0 ? '#9c6838' : '#734922';
      p.alpha = 1;
      p.life = 0.35 + Math.random() * 0.25;
      p.maxLife = p.life;
      p.drag = 5.5;
      p.kind = 'wood';
      p.angle = Math.random() * Math.PI;
      p.spin = (Math.random() - 0.5) * 16;
    }
  }

  spawnExplosion(x: number, y: number, radius: number, color: string): void {
    const ring = this.particles.acquire();
    ring.x = x;
    ring.y = y;
    ring.vx = 0;
    ring.vy = 0;
    ring.size = radius;
    ring.color = color;
    ring.alpha = 0.95;
    ring.life = 0.28;
    ring.maxLife = 0.28;
    ring.drag = 0;
    ring.kind = 'ring';
    ring.angle = 0;
    ring.spin = 0;

    for (let i = 0; i < 18; i++) {
      const p = this.particles.acquire();
      const a = Math.random() * Math.PI * 2;
      const spd = 90 + Math.random() * 210;
      p.x = x;
      p.y = y;
      p.vx = Math.cos(a) * spd;
      p.vy = Math.sin(a) * spd;
      p.size = 3 + Math.random() * 3.5;
      p.color = i % 2 === 0 ? color : '#ffffff';
      p.alpha = 1;
      p.life = 0.26 + Math.random() * 0.2;
      p.maxLife = p.life;
      p.drag = 6;
      p.kind = 'spark';
      p.angle = a;
      p.spin = 0;
    }
  }

  spawnFloatingText(x: number, y: number, text: string, color: string, scale = 1): void {
    const ft = this.floatingTexts.acquire();
    ft.x = x + (Math.random() - 0.5) * 14;
    ft.y = y;
    ft.vy = -44;
    ft.text = text;
    ft.color = color;
    ft.scale = scale;
    ft.life = 0.85;
    ft.maxLife = 0.85;
  }

  update(dt: number, decals: DecalLayer): void {
    for (let i = this.muzzleFlashes.length - 1; i >= 0; i--) {
      this.muzzleFlashes[i].timer -= dt;
      if (this.muzzleFlashes[i].timer <= 0) {
        this.muzzleFlashes.splice(i, 1);
      }
    }

    for (let i = this.lightningArcs.length - 1; i >= 0; i--) {
      this.lightningArcs[i].timer -= dt;
      if (this.lightningArcs[i].timer <= 0) {
        this.lightningArcs.splice(i, 1);
      }
    }

    for (let i = this.visualTracers.length - 1; i >= 0; i--) {
      this.visualTracers[i].timer -= dt;
      if (this.visualTracers[i].timer <= 0) {
        this.visualTracers.splice(i, 1);
      }
    }

    const parts = this.particles.items;
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        if (p.kind === 'casing') {
          decals.stampShellCasing(p.x, p.y, p.angle, p.color === '#d88cff');
        }
        p.active = false;
        continue;
      }
      const damp = Math.exp(-p.drag * dt);
      p.vx *= damp;
      p.vy *= damp;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.angle += p.spin * dt;
    }

    const texts = this.floatingTexts.items;
    for (let i = 0; i < texts.length; i++) {
      const ft = texts[i];
      if (!ft.active) continue;
      ft.life -= dt;
      if (ft.life <= 0) {
        ft.active = false;
        continue;
      }
      ft.y += ft.vy * dt;
      ft.vy *= Math.exp(-2.2 * dt);
    }
  }

  renderWorldEffects(ctx: CanvasRenderingContext2D, projectiles: Projectile[]): void {
    // 1a. Simulated Solo projectiles
    for (let i = 0; i < projectiles.length; i++) {
      const p = projectiles[i];
      if (!p.active) continue;

      if (p.isTesla) {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, 7, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(0, 0, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else if (p.isWonder) {
        ctx.save();
        ctx.translate(p.x, p.y);
        const ang = Math.atan2(p.vy, p.vx);
        ctx.rotate(ang);
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.ellipse(0, 0, 4.5, 9, 0, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(0, 0, 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else {
        ctx.save();
        ctx.strokeStyle = p.color;
        ctx.lineWidth = p.isSniper ? (p.isUpgraded ? 4 : 3.2) : p.isUpgraded ? 3 : 2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(p.prevX, p.prevY);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
        ctx.restore();
      }
    }

    // 1b. Co-op event visual tracers
    for (let i = 0; i < this.visualTracers.length; i++) {
      const tr = this.visualTracers[i];
      const frac = tr.timer / tr.maxTimer;
      ctx.save();
      ctx.globalAlpha = frac * 0.9;
      ctx.strokeStyle = tr.color;
      ctx.lineWidth = tr.width;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(tr.x1, tr.y1);
      ctx.lineTo(tr.x2, tr.y2);
      ctx.stroke();
      ctx.restore();
    }

    // 1c. Procedural jagged Chain-Lightning arcs
    for (let i = 0; i < this.lightningArcs.length; i++) {
      const arc = this.lightningArcs[i];
      const frac = arc.timer / arc.maxTimer;
      for (const seg of arc.segments) {
        const dx = seg.x2 - seg.x1;
        const dy = seg.y2 - seg.y1;
        const len = Math.max(1, Math.hypot(dx, dy));
        const nx = -dy / len;
        const ny = dx / len;
        const steps = 6;

        const pts: Array<{ x: number; y: number }> = [{ x: seg.x1, y: seg.y1 }];
        for (let s = 1; s < steps; s++) {
          const t = s / steps;
          const jitter = (Math.random() - 0.5) * 20;
          pts.push({
            x: seg.x1 + dx * t + nx * jitter,
            y: seg.y1 + dy * t + ny * jitter,
          });
        }
        pts.push({ x: seg.x2, y: seg.y2 });

        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.globalAlpha = frac * 0.85;
        ctx.strokeStyle = arc.color;
        ctx.lineWidth = arc.upgraded ? 7 : 5.5;
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let k = 1; k < pts.length; k++) ctx.lineTo(pts[k].x, pts[k].y);
        ctx.stroke();

        ctx.globalAlpha = frac;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.restore();
      }
    }

    // 2. Muzzle flashes
    for (let i = 0; i < this.muzzleFlashes.length; i++) {
      const mf = this.muzzleFlashes[i];
      const frac = mf.timer / mf.maxTimer;
      ctx.save();
      ctx.translate(mf.x, mf.y);
      ctx.rotate(mf.angle);
      ctx.globalAlpha = frac;

      ctx.fillStyle = mf.color;
      ctx.beginPath();
      ctx.moveTo(0, -mf.size * 0.35);
      ctx.lineTo(mf.size * 1.15, 0);
      ctx.lineTo(0, mf.size * 0.35);
      ctx.lineTo(-mf.size * 0.2, 0);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(3, 0, mf.size * 0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 3. Particles
    const parts = this.particles.items;
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i];
      if (!p.active) continue;
      const frac = p.life / p.maxLife;

      if (p.kind === 'ring') {
        const curRadius = p.size * (1 - frac * 0.72);
        ctx.save();
        ctx.strokeStyle = p.color;
        ctx.globalAlpha = frac * 0.9;
        ctx.lineWidth = 4 * frac + 1;
        ctx.beginPath();
        ctx.arc(p.x, p.y, curRadius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
        continue;
      }

      ctx.save();
      ctx.globalAlpha = p.alpha * frac;
      ctx.fillStyle = p.color;
      if (p.kind === 'wood' || p.kind === 'casing') {
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);
        ctx.fillRect(-p.size * 0.5, -1.2, p.size, 2.4);
      } else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (p.kind === 'smoke' ? 1.5 - frac * 0.5 : 1), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  renderWorldOverlays(ctx: CanvasRenderingContext2D, state: GameState): void {
    const texts = this.floatingTexts.items;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < texts.length; i++) {
      const ft = texts[i];
      if (!ft.active) continue;
      const frac = ft.life / ft.maxLife;
      ctx.globalAlpha = Math.min(1, frac * 1.6);
      ctx.font = `800 ${Math.round(13 * ft.scale)}px monospace`;
      ctx.fillStyle = 'rgba(0, 0, 0, 0.75)';
      ctx.fillText(ft.text, ft.x + 1, ft.y + 1);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
    }
    ctx.restore();

    const localPlayer =
      state.players.find((p) => p.id === state.localPlayerId) ?? state.players[0];
    const prompt = localPlayer?.activePrompt;
    if (prompt && prompt.progress !== undefined && prompt.progress > 0.01) {
      ctx.save();
      ctx.translate(prompt.worldX, prompt.worldY + 14);
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.65)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(0, 0, 16, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = '#6bff95';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(0, 0, 16, -Math.PI * 0.5, -Math.PI * 0.5 + prompt.progress * Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  renderCrosshair(
    ctx: CanvasRenderingContext2D,
    mouseX: number,
    mouseY: number,
    state: GameState
  ): void {
    const localPlayer =
      state.players.find((p) => p.id === state.localPlayerId) ?? state.players[0];
    const gap = 6 + (localPlayer?.recoilBloom ?? 0) * 95;
    const arm = 7;

    ctx.save();
    ctx.translate(mouseX, mouseY);

    ctx.strokeStyle = 'rgba(235, 245, 255, 0.9)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-gap - arm, 0);
    ctx.lineTo(-gap, 0);
    ctx.moveTo(gap, 0);
    ctx.lineTo(gap + arm, 0);
    ctx.moveTo(0, -gap - arm);
    ctx.lineTo(0, -gap);
    ctx.moveTo(0, gap);
    ctx.lineTo(0, gap + arm);
    ctx.stroke();

    ctx.fillStyle = state.activePowerUps.insta_kill > 0 ? '#ff4757' : '#ffe066';
    ctx.beginPath();
    ctx.arc(0, 0, 1.8, 0, Math.PI * 2);
    ctx.fill();

    if (state.hitMarkerTimer > 0) {
      const hm = 6;
      const hmOut = 13;
      ctx.strokeStyle = state.hitMarkerCrit
        ? '#ffd32a'
        : state.hitMarkerKill
          ? '#ff4757'
          : '#ffffff';
      ctx.lineWidth = state.hitMarkerCrit || state.hitMarkerKill ? 2.4 : 1.8;
      ctx.beginPath();
      ctx.moveTo(-hmOut, -hmOut);
      ctx.lineTo(-hm, -hm);
      ctx.moveTo(hmOut, -hmOut);
      ctx.lineTo(hm, -hm);
      ctx.moveTo(-hmOut, hmOut);
      ctx.lineTo(-hm, hm);
      ctx.moveTo(hmOut, hmOut);
      ctx.lineTo(hm, hm);
      ctx.stroke();
    }

    ctx.restore();
  }
}
