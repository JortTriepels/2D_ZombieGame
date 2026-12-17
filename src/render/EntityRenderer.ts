import { MELEE_ANIM_TIME, MELEE_ARC_RAD, MELEE_RANGE, ZOMBIE_CRIT_CORE_RATIO } from '../config/constants.ts';
import { POWERUPS } from '../config/powerups.ts';
import { getWeaponStats } from '../config/weapons.ts';
import { lerp, lerpAngle } from '../core/Math2D.ts';
import type { Player, PowerUpDrop, Zombie } from '../types/entities.ts';
import type { GameState } from '../types/state.ts';

export class EntityRenderer {
  renderPowerUps(ctx: CanvasRenderingContext2D, drops: PowerUpDrop[], time: number): void {
    for (let i = 0; i < drops.length; i++) {
      const d = drops[i];
      const cfg = POWERUPS[d.type];

      // Blink warning in final 5 seconds
      if (d.life < 5 && Math.floor(d.life * 8) % 2 === 0) {
        continue;
      }

      const bob = Math.sin(d.bobPhase) * 3;
      const pulse = 0.78 + Math.sin(time * 6 + d.id) * 0.22;

      ctx.save();
      ctx.translate(d.x, d.y + bob);

      // Soft ground glow
      const grad = ctx.createRadialGradient(0, 0, 3, 0, 0, 24);
      grad.addColorStop(0, cfg.glowColor);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = 0.42 * pulse;
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, 24, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;

      // Rotating emblem ring
      ctx.strokeStyle = cfg.glowColor;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 13, time * 2, time * 2 + Math.PI * 1.5);
      ctx.stroke();

      // Solid badge core
      ctx.fillStyle = '#151920';
      ctx.beginPath();
      ctx.arc(0, 0, 10.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = cfg.color;
      ctx.lineWidth = 1.8;
      ctx.stroke();

      // Icon label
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

      // Contact shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
      ctx.beginPath();
      ctx.ellipse(2, 4, z.radius * 0.95, z.radius * 0.85, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.rotate(ang);

      // Archetype palette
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

      // Reaching zombie arms
      ctx.strokeStyle = bodyColor;
      ctx.lineWidth = 4.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(2, -9);
      ctx.lineTo(14 + armSwing + attackLunge, -7);
      ctx.moveTo(2, 9);
      ctx.lineTo(14 - armSwing + attackLunge, 7);
      ctx.stroke();

      // Shoulders / torso
      ctx.fillStyle = coatColor;
      ctx.strokeStyle = '#181c19';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(-2, 0, z.radius * 0.62, z.radius * 0.92, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Head (matches precision bullseye crit core visually!)
      const headRad = z.radius * (ZOMBIE_CRIT_CORE_RATIO + 0.16);
      ctx.fillStyle = bodyColor;
      ctx.beginPath();
      ctx.arc(2, 0, headRad, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Glowing undead eyes
      if (z.hitFlashTimer <= 0) {
        ctx.fillStyle = eyeColor;
        ctx.fillRect(5.5, -3.2, 2.5, 2);
        ctx.fillRect(5.5, 1.2, 2.5, 2);
      }

      ctx.restore();

      // Subtle HP bar if damaged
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

  renderPlayer(ctx: CanvasRenderingContext2D, state: GameState, alpha: number): void {
    const p: Player = state.player;
    const rx = lerp(p.prevX, p.x, alpha);
    const ry = lerp(p.prevY, p.y, alpha);
    const ang = lerpAngle(p.prevAngle, p.angle, alpha);
    const activeWeapon = p.weapons[p.activeSlot] ?? p.weapons[0];
    const stats = getWeaponStats(activeWeapon);

    ctx.save();
    ctx.translate(rx, ry);

    // Contact shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
    ctx.beginPath();
    ctx.ellipse(2, 4, p.radius * 1.05, p.radius * 0.9, 0, 0, Math.PI * 2);
    ctx.fill();

    // Melee knife slash arc effect
    if (p.meleeAnimTimer > 0) {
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

    const strideBob = Math.sin(p.walkPhase) * 1.8;

    // Tactical boots / subtle step indicator
    ctx.fillStyle = '#1f2329';
    ctx.beginPath();
    ctx.arc(-4 + strideBob, -6, 3.8, 0, Math.PI * 2);
    ctx.arc(-4 - strideBob, 6, 3.8, 0, Math.PI * 2);
    ctx.fill();

    // Shoulders & tactical vest
    ctx.fillStyle = p.hitFlashTimer > 0 ? '#ff6b6b' : '#3a4b5c';
    ctx.strokeStyle = '#12161c';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.ellipse(-1, 0, p.radius * 0.65, p.radius * 0.98, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Arms holding weapon
    ctx.strokeStyle = '#53687d';
    ctx.lineWidth = 4.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(1, 8);
    ctx.lineTo(13, 4);
    ctx.moveTo(1, -8);
    ctx.lineTo(10 + Math.min(8, stats.barrelLength * 0.35), 2);
    ctx.stroke();

    // Equipped weapon silhouette (class-distinct procedural shapes)
    const style = stats.silhouetteStyle ?? 'assault_rifle';
    ctx.fillStyle = stats.weaponColor;
    ctx.strokeStyle = activeWeapon.upgraded ? stats.accentColor : '#15181e';
    ctx.lineWidth = activeWeapon.upgraded ? 1.6 : 1.2;

    if (style === 'sniper') {
      // Long precision rifle body + muzzle brake + mounted optic scope
      ctx.fillRect(5, 0.5, stats.barrelLength - 4, 4.8);
      ctx.strokeRect(5, 0.5, stats.barrelLength - 4, 4.8);
      ctx.fillStyle = stats.accentColor;
      ctx.fillRect(stats.barrelLength - 1, 0, 5, 5.8); // Muzzle brake
      ctx.fillRect(10, -2, 11, 3); // Scope
    } else if (style === 'drum_shotgun') {
      // Chunky auto-shotgun receiver + circular drum magazine underbarrel
      ctx.fillRect(6, 0, stats.barrelLength, 6.2);
      ctx.strokeRect(6, 0, stats.barrelLength, 6.2);
      ctx.fillStyle = stats.accentColor;
      ctx.beginPath();
      ctx.arc(14, 6.5, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (style === 'heavy_lmg' || style === 'lmg') {
      // Heavy ventilated barrel shroud + side belt/box magazine
      ctx.fillRect(5, -0.2, stats.barrelLength, 6.4);
      ctx.strokeRect(5, -0.2, stats.barrelLength, 6.4);
      ctx.fillStyle = stats.accentColor;
      ctx.fillRect(11, 5.8, style === 'heavy_lmg' ? 9 : 7, 4.6); // Ammo box/drum
      ctx.strokeRect(11, 5.8, style === 'heavy_lmg' ? 9 : 7, 4.6);
    } else if (style === 'tesla') {
      // Twin-coil Tesla Arc Cannon with glowing electric capacitor rings
      ctx.fillRect(6, -0.5, stats.barrelLength - 4, 7);
      ctx.strokeRect(6, -0.5, stats.barrelLength - 4, 7);
      ctx.fillStyle = stats.accentColor;
      ctx.fillRect(14, -2, 3, 10);
      ctx.fillRect(21, -2, 3, 10);
      ctx.beginPath();
      ctx.arc(6 + stats.barrelLength - 1, 3, 3.2, 0, Math.PI * 2);
      ctx.fill();
    } else if (style === 'raygun') {
      // Retro sci-fi Ray Blaster with glowing core fins
      ctx.fillRect(6, 0, stats.barrelLength, 6);
      ctx.strokeRect(6, 0, stats.barrelLength, 6);
      ctx.fillStyle = stats.accentColor;
      ctx.fillRect(10, -1.5, 8, 2);
      ctx.beginPath();
      ctx.arc(6 + stats.barrelLength, 3, 2.8, 0, Math.PI * 2);
      ctx.fill();
    } else if (style === 'burst_rifle') {
      // Crisp tactical M16A4 profile with carry-rail accent
      ctx.fillRect(6, 0.4, stats.barrelLength, 5.2);
      ctx.strokeRect(6, 0.4, stats.barrelLength, 5.2);
      ctx.fillStyle = stats.accentColor;
      ctx.fillRect(11, -1.2, 10, 2.2);
    } else {
      ctx.fillRect(6, 0.5, stats.barrelLength, 5);
      ctx.strokeRect(6, 0.5, stats.barrelLength, 5);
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

    // Radial reload progress indicator around player
    if (p.reloadTimer > 0 && p.reloadDuration > 0) {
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
  }
}
