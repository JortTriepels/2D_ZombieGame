import {
  BLEEDOUT_DURATION,
  MELEE_ANIM_TIME,
  MELEE_ARC_RAD,
  MELEE_RANGE,
  ZOMBIE_CRIT_CORE_RATIO,
} from '../../shared/config/constants.ts';
import { POWERUPS } from '../../shared/config/powerups.ts';
import { getWeaponStats } from '../../shared/config/weapons.ts';
import { lerp, lerpAngle } from '../../shared/core/Math2D.ts';
import type { Player, PowerUpDrop, Zombie } from '../../shared/types/entities.ts';
import type { GameState } from '../../shared/types/state.ts';

export class EntityRenderer {
  renderPowerUps(ctx: CanvasRenderingContext2D, drops: PowerUpDrop[], time: number): void {
    for (let i = 0; i < drops.length; i++) {
      const d = drops[i];
      const cfg = POWERUPS[d.type];

      if (d.life < 5 && Math.floor(d.life * 8) % 2 === 0) {
        continue;
      }

      const bob = Math.sin(d.bobPhase) * 3;
      const pulse = 0.78 + Math.sin(time * 6 + d.id) * 0.22;

      ctx.save();
      ctx.translate(d.x, d.y + bob);

      const grad = ctx.createRadialGradient(0, 0, 3, 0, 0, 24);
      grad.addColorStop(0, cfg.glowColor);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = 0.42 * pulse;
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, 24, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;

      ctx.strokeStyle = cfg.glowColor;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 13, time * 2, time * 2 + Math.PI * 1.5);
      ctx.stroke();

      ctx.fillStyle = '#151920';
      ctx.beginPath();
      ctx.arc(0, 0, 10.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = cfg.color;
      ctx.lineWidth = 1.8;
      ctx.stroke();

      ctx.fillStyle = cfg.glowColor;
      ctx.font = '800 8px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(cfg.shortLabel, 0, 0.5);

      ctx.restore();
    }
  }

  renderZombies(ctx: CanvasRenderingContext2D, zombies: Zombie[], alpha: number): void {
    for (let i = 0; i < zombies.length; i++) {
      const z = zombies[i];
      if (!z.active) continue;

      const rx = lerp(z.prevX, z.x, alpha);
      const ry = lerp(z.prevY, z.y, alpha);
      const ang = lerpAngle(z.prevAngle, z.angle, alpha);

      ctx.save();
      ctx.translate(rx, ry);

      ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
      ctx.beginPath();
      ctx.ellipse(2, 4, z.radius * 0.95, z.radius * 0.85, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.rotate(ang);

      let bodyColor = '#4f6448';
      let coatColor = '#343c36';
      let eyeColor = '#ffbb33';
      if (z.archetype === 'jogger') {
        bodyColor = '#666b4c';
        coatColor = '#4a3d33';
        eyeColor = '#ff8822';
      } else if (z.archetype === 'sprinter') {
        bodyColor = '#7d524c';
        coatColor = '#402626';
        eyeColor = '#ff3838';
      }

      if (z.hitFlashTimer > 0) {
        bodyColor = '#ffffff';
        coatColor = '#ffd2d2';
      }

      const armSwing = Math.sin(z.walkPhase) * 3.5;
      const attackLunge = z.state === 'ATTACK_MELEE' ? 5 : 0;

      ctx.strokeStyle = bodyColor;
      ctx.lineWidth = 4.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(2, -9);
      ctx.lineTo(14 + armSwing + attackLunge, -7);
      ctx.moveTo(2, 9);
      ctx.lineTo(14 - armSwing + attackLunge, 7);
      ctx.stroke();

      ctx.fillStyle = coatColor;
      ctx.strokeStyle = '#181c19';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(-2, 0, z.radius * 0.62, z.radius * 0.92, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      const headRad = z.radius * (ZOMBIE_CRIT_CORE_RATIO + 0.16);
      ctx.fillStyle = bodyColor;
      ctx.beginPath();
      ctx.arc(2, 0, headRad, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      if (z.hitFlashTimer <= 0) {
        ctx.fillStyle = eyeColor;
        ctx.fillRect(5.5, -3.2, 2.5, 2);
        ctx.fillRect(5.5, 1.2, 2.5, 2);
      }

      ctx.restore();

      if (z.hp < z.maxHp) {
        const barW = 24;
        const hpRatio = Math.max(0, z.hp / z.maxHp);
        ctx.fillStyle = 'rgba(0, 0, 0, 0.65)';
        ctx.fillRect(rx - barW * 0.5, ry - z.radius - 9, barW, 3.5);
        ctx.fillStyle = hpRatio > 0.4 ? '#e04f4f' : '#ff2e44';
        ctx.fillRect(rx - barW * 0.5, ry - z.radius - 9, barW * hpRatio, 3.5);
      }
    }
  }

  renderPlayers(
    ctx: CanvasRenderingContext2D,
    state: GameState,
    alpha: number,
    localOffsetX = 0,
    localOffsetY = 0
  ): void {
    const isCoop = state.mode === 'coop' || state.players.length > 1;
    for (let i = 0; i < state.players.length; i++) {
      const p = state.players[i];
      if (!p.connected || p.lifeState === 'spectating') continue;
      const isLocal = p.id === state.localPlayerId;
      this.renderSinglePlayer(
        ctx,
        p,
        alpha,
        state.elapsedSeconds,
        isCoop,
        isLocal,
        isLocal ? localOffsetX : 0,
        isLocal ? localOffsetY : 0
      );
    }
  }

  private renderSinglePlayer(
    ctx: CanvasRenderingContext2D,
    p: Player,
    alpha: number,
    time: number,
    isCoop: boolean,
    isLocal: boolean,
    offsetX: number,
    offsetY: number
  ): void {
    const rx = lerp(p.prevX, p.x, alpha) + offsetX;
    const ry = lerp(p.prevY, p.y, alpha) + offsetY;
    const ang = lerpAngle(p.prevAngle, p.angle, alpha);
    const activeWeapon = p.weapons[p.activeSlot] ?? p.weapons[0];
    const stats = getWeaponStats(activeWeapon);

    ctx.save();
    ctx.translate(rx, ry);

    // Subtle colored squad identification ring beneath feet in Co-op
    if (isCoop) {
      ctx.strokeStyle = p.lifeState === 'downed' ? '#ff3838' : p.color;
      ctx.globalAlpha = p.lifeState === 'downed' ? 0.85 : 0.55;
      ctx.lineWidth = p.lifeState === 'downed' ? 2.5 : 2;
      ctx.beginPath();
      ctx.arc(0, 0, p.radius + 4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // Contact shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
    ctx.beginPath();
    ctx.ellipse(2, 4, p.radius * 1.05, p.radius * 0.9, 0, 0, Math.PI * 2);
    ctx.fill();

    // Downed bleed-out pulsing beacon & progress ring
    if (p.lifeState === 'downed') {
      const pulse = 0.45 + Math.abs(Math.sin(time * 6)) * 0.55;
      ctx.strokeStyle = `rgba(255, 56, 56, ${pulse})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, p.radius + 11, 0, Math.PI * 2);
      ctx.stroke();

      // Bleed-out radial arc
      const bleedFrac = Math.max(0, Math.min(1, p.bleedOutTimer / BLEEDOUT_DURATION));
      ctx.strokeStyle = '#ff4757';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, p.radius + 16, -Math.PI * 0.5, -Math.PI * 0.5 + bleedFrac * Math.PI * 2);
      ctx.stroke();

      // Revive progress ring overlaid in bright emerald
      if (p.reviveProgress > 0.01) {
        ctx.strokeStyle = '#5eff96';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc(0, 0, p.radius + 16, -Math.PI * 0.5, -Math.PI * 0.5 + p.reviveProgress * Math.PI * 2);
        ctx.stroke();
      }
    }

    // Melee knife slash arc effect
    if (p.meleeAnimTimer > 0 && p.lifeState === 'alive') {
      const progress = 1 - p.meleeAnimTimer / MELEE_ANIM_TIME;
      ctx.save();
      ctx.rotate(ang);
      ctx.strokeStyle = `rgba(225, 245, 255, ${(1 - progress) * 0.85})`;
      ctx.lineWidth = 6 * (1 - progress) + 1.5;
      ctx.beginPath();
      ctx.arc(0, 0, MELEE_RANGE * 0.72, -MELEE_ARC_RAD * 0.48, MELEE_ARC_RAD * 0.48);
      ctx.stroke();
      ctx.restore();
    }

    ctx.rotate(ang);
    if (p.lifeState === 'downed') {
      ctx.scale(0.88, 0.88);
    }

    const strideBob = Math.sin(p.walkPhase) * 1.8;

    ctx.fillStyle = '#1f2329';
    ctx.beginPath();
    ctx.arc(-4 + strideBob, -6, 3.8, 0, Math.PI * 2);
    ctx.arc(-4 - strideBob, 6, 3.8, 0, Math.PI * 2);
    ctx.fill();

    // Shoulders & tactical vest tinted with player's squad color
    ctx.fillStyle =
      p.hitFlashTimer > 0
        ? '#ff6b6b'
        : p.lifeState === 'downed'
          ? '#6b2830'
          : isCoop
            ? p.color
            : '#3a4b5c';
    ctx.strokeStyle = '#12161c';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.ellipse(-1, 0, p.radius * 0.65, p.radius * 0.98, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Arms holding weapon (hidden when downed crawl)
    ctx.strokeStyle = '#53687d';
    ctx.lineWidth = 4.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    if (p.lifeState === 'downed') {
      ctx.moveTo(1, 8);
      ctx.lineTo(10, 6);
      ctx.moveTo(1, -8);
      ctx.lineTo(10, -6);
    } else {
      ctx.moveTo(1, 8);
      ctx.lineTo(13, 4);
      ctx.moveTo(1, -8);
      ctx.lineTo(10 + Math.min(8, stats.barrelLength * 0.35), 2);
    }
    ctx.stroke();

    if (p.lifeState === 'alive') {
      const style = stats.silhouetteStyle ?? 'assault_rifle';
      ctx.fillStyle = stats.weaponColor;
      ctx.strokeStyle = activeWeapon.upgraded ? stats.accentColor : '#15181e';
      ctx.lineWidth = activeWeapon.upgraded ? 1.6 : 1.2;

      if (style === 'sniper') {
        ctx.fillRect(5, 0.5, stats.barrelLength - 4, 4.8);
        ctx.strokeRect(5, 0.5, stats.barrelLength - 4, 4.8);
        ctx.fillStyle = stats.accentColor;
        ctx.fillRect(stats.barrelLength - 1, 0, 5, 5.8);
        ctx.fillRect(10, -2, 11, 3);
      } else if (style === 'drum_shotgun') {
        ctx.fillRect(6, 0, stats.barrelLength, 6.2);
        ctx.strokeRect(6, 0, stats.barrelLength, 6.2);
        ctx.fillStyle = stats.accentColor;
        ctx.beginPath();
        ctx.arc(14, 6.5, 4.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (style === 'heavy_lmg' || style === 'lmg') {
        ctx.fillRect(5, -0.2, stats.barrelLength, 6.4);
        ctx.strokeRect(5, -0.2, stats.barrelLength, 6.4);
        ctx.fillStyle = stats.accentColor;
        ctx.fillRect(11, 5.8, style === 'heavy_lmg' ? 9 : 7, 4.6);
        ctx.strokeRect(11, 5.8, style === 'heavy_lmg' ? 9 : 7, 4.6);
      } else if (style === 'tesla') {
        ctx.fillRect(6, -0.5, stats.barrelLength - 4, 7);
        ctx.strokeRect(6, -0.5, stats.barrelLength - 4, 7);
        ctx.fillStyle = stats.accentColor;
        ctx.fillRect(14, -2, 3, 10);
        ctx.fillRect(21, -2, 3, 10);
        ctx.beginPath();
        ctx.arc(6 + stats.barrelLength - 1, 3, 3.2, 0, Math.PI * 2);
        ctx.fill();
      } else if (style === 'raygun') {
        ctx.fillRect(6, 0, stats.barrelLength, 6);
        ctx.strokeRect(6, 0, stats.barrelLength, 6);
        ctx.fillStyle = stats.accentColor;
        ctx.fillRect(10, -1.5, 8, 2);
        ctx.beginPath();
        ctx.arc(6 + stats.barrelLength, 3, 2.8, 0, Math.PI * 2);
        ctx.fill();
      } else if (style === 'burst_rifle') {
        ctx.fillRect(6, 0.4, stats.barrelLength, 5.2);
        ctx.strokeRect(6, 0.4, stats.barrelLength, 5.2);
        ctx.fillStyle = stats.accentColor;
        ctx.fillRect(11, -1.2, 10, 2.2);
      } else {
        ctx.fillRect(6, 0.5, stats.barrelLength, 5);
        ctx.strokeRect(6, 0.5, stats.barrelLength, 5);
      }
    }

    // Head / helmet
    ctx.fillStyle = '#d7b598';
    ctx.beginPath();
    ctx.arc(1, 0, 6.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2c3642';
    ctx.beginPath();
    ctx.arc(-0.5, 0, 6.6, Math.PI * 0.55, Math.PI * 1.45);
    ctx.fill();
    ctx.strokeStyle = '#12161c';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(1, 0, 6.8, 0, Math.PI * 2);
    ctx.stroke();

    ctx.restore();

    // Radial reload progress indicator around alive player
    if (p.lifeState === 'alive' && p.reloadTimer > 0 && p.reloadDuration > 0) {
      const frac = 1 - p.reloadTimer / p.reloadDuration;
      ctx.save();
      ctx.translate(rx, ry);
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.55)';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(0, 0, p.radius + 9, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = '#ffe066';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, p.radius + 9, -Math.PI * 0.5, -Math.PI * 0.5 + frac * Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Floating player nameplate / revive alert in Co-op
    if (isCoop) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      if (p.lifeState === 'downed') {
        ctx.font = '900 11px monospace';
        const label =
          p.reviveProgress > 0.01
            ? `REVIVING ${Math.round(p.reviveProgress * 100)}%`
            : `REVIVE ${p.name.toUpperCase()} (${Math.ceil(p.bleedOutTimer)}s)`;
        ctx.fillStyle = 'rgba(0, 0, 0, 0.8)';
        ctx.fillText(label, rx + 1, ry - p.radius - 23);
        ctx.fillStyle = p.reviveProgress > 0.01 ? '#7dffab' : '#ff5252';
        ctx.fillText(label, rx, ry - p.radius - 24);
      } else if (!isLocal) {
        ctx.font = '700 10px "Segoe UI", system-ui, sans-serif';
        ctx.fillStyle = 'rgba(0, 0, 0, 0.8)';
        ctx.fillText(p.name, rx + 1, ry - p.radius - 13);
        ctx.fillStyle = p.color;
        ctx.fillText(p.name, rx, ry - p.radius - 14);
      }
      ctx.restore();
    }
  }
}
