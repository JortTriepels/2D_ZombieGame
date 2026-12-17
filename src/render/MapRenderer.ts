import { PERKS } from '../config/perks.ts';
import { getWeaponConfig } from '../config/weapons.ts';
import type { TileMap } from '../map/TileMap.ts';
import { TileType } from '../types/map.ts';
import type { GameState } from '../types/state.ts';

export class MapRenderer {
  private staticCanvas: HTMLCanvasElement;
  private mapId = '';

  constructor(map: TileMap) {
    this.staticCanvas = document.createElement('canvas');
    this.bakeStaticMap(map);
  }

  bakeStaticMap(map: TileMap): void {
    this.mapId = map.id;
    this.staticCanvas.width = map.pixelWidth;
    this.staticCanvas.height = map.pixelHeight;
    const ctx = this.staticCanvas.getContext('2d');
    if (!ctx) return;

    const ts = map.tileSize;

    // 1. Base exterior ground & floors
    for (let ty = 0; ty < map.height; ty++) {
      for (let tx = 0; tx < map.width; tx++) {
        const tile = map.getTile(tx, ty);
        const zone = map.getZoneAtTile(tx, ty);
        const px = tx * ts;
        const py = ty * ts;

        if (tile === TileType.EXTERIOR_GROUND || tile === TileType.VOID) {
          // Dark exterior soil / concrete yard outside the perimeter
          const noise = ((tx * 37 + ty * 17) % 11) - 5;
          ctx.fillStyle = `rgb(${24 + noise}, ${28 + noise}, ${25 + noise})`;
          ctx.fillRect(px, py, ts, ts);
          // Subtle gravel speckles
          ctx.fillStyle = 'rgba(255,255,255,0.03)';
          ctx.fillRect(px + ((tx * 13) % 30), py + ((ty * 19) % 30), 4, 4);
          continue;
        }

        // Draw floor beneath floors, doors, and windows
        let r = 46;
        let g = 49;
        let b = 54;
        if (zone === 'spawn') {
          r = 54;
          g = 52;
          b = 48;
        } else if (zone === 'hallway') {
          r = 44;
          g = 51;
          b = 56;
        } else if (zone === 'power_room') {
          r = 45;
          g = 48;
          b = 54;
        } else if (zone === 'courtyard') {
          r = 42;
          g = 46;
          b = 44;
        }

        const checker = (tx + ty) % 2 === 0 ? 3 : -3;
        ctx.fillStyle = `rgb(${r + checker}, ${g + checker}, ${b + checker})`;
        ctx.fillRect(px, py, ts, ts);

        // Tile grout seams
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.22)';
        ctx.lineWidth = 1;
        ctx.strokeRect(px + 0.5, py + 0.5, ts - 1, ts - 1);

        // Power room industrial floor grate accents
        if (zone === 'power_room' && tile === TileType.FLOOR && (tx + ty) % 4 === 0) {
          ctx.fillStyle = 'rgba(255, 255, 255, 0.035)';
          ctx.fillRect(px + 6, py + 6, ts - 12, ts - 12);
        }
      }
    }

    // 2. Subtle painted zone floor stencils
    ctx.save();
    ctx.font = '700 22px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.fillText('SPAWN LOBBY', 12 * ts, 24.5 * ts);
    ctx.fillText('WEST HALLWAY', 12 * ts, 13.5 * ts);
    ctx.fillText('GENERATOR BAY', 31 * ts, 13.5 * ts);
    ctx.fillText('COURTYARD', 31 * ts, 24.5 * ts);
    ctx.restore();

    // 3. Soft wall drop shadows on floor tiles south/east of walls
    ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
    for (let ty = 0; ty < map.height; ty++) {
      for (let tx = 0; tx < map.width; tx++) {
        if (map.getTile(tx, ty) === TileType.WALL) continue;
        const px = tx * ts;
        const py = ty * ts;
        if (map.getTile(tx, ty - 1) === TileType.WALL) {
          ctx.fillRect(px, py, ts, 9);
        }
        if (map.getTile(tx - 1, ty) === TileType.WALL) {
          ctx.fillRect(px, py, 8, ts);
        }
      }
    }

    // 4. Walls with top bevel and crisp edge highlights
    for (let ty = 0; ty < map.height; ty++) {
      for (let tx = 0; tx < map.width; tx++) {
        if (map.getTile(tx, ty) !== TileType.WALL) continue;
        const px = tx * ts;
        const py = ty * ts;

        ctx.fillStyle = '#252930';
        ctx.fillRect(px, py, ts, ts);

        // Top concrete cap
        ctx.fillStyle = '#333942';
        ctx.fillRect(px + 3, py + 3, ts - 6, ts - 6);

        // Edge highlight
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.09)';
        ctx.lineWidth = 1;
        ctx.strokeRect(px + 3.5, py + 3.5, ts - 7, ts - 7);
      }
    }
  }

  render(
    ctx: CanvasRenderingContext2D,
    map: TileMap,
    state: GameState,
    camLeft: number,
    camTop: number,
    viewW: number,
    viewH: number
  ): void {
    if (this.mapId !== map.id) {
      this.bakeStaticMap(map);
    }

    // 1. Blit visible portion of baked static map
    const sx = Math.max(0, Math.floor(camLeft));
    const sy = Math.max(0, Math.floor(camTop));
    const sw = Math.min(this.staticCanvas.width - sx, Math.ceil(viewW) + 2);
    const sh = Math.min(this.staticCanvas.height - sy, Math.ceil(viewH) + 2);
    if (sw > 0 && sh > 0) {
      ctx.drawImage(this.staticCanvas, sx, sy, sw, sh, sx, sy, sw, sh);
    }

    // 2. Doors (closed barriers vs open thresholds)
    this.renderDoors(ctx, map);

    // 3. Barricaded windows
    this.renderBarricades(ctx, map);

    // 4. Wall Buys, Power Switch, Perk Machines, Mystery Box, Upgrade Station
    this.renderWallBuys(ctx, map, state.elapsedSeconds);
    this.renderPowerSwitch(ctx, map, state.powerOn, state.elapsedSeconds);
    this.renderPerkMachines(ctx, map, state.powerOn, state.elapsedSeconds);
    this.renderMysteryBox(ctx, map, state.elapsedSeconds);
    this.renderUpgradeStation(ctx, map, state.powerOn, state.elapsedSeconds);
  }

  private renderDoors(ctx: CanvasRenderingContext2D, map: TileMap): void {
    const ts = map.tileSize;
    for (const door of map.doors) {
      if (door.isOpen) {
        // Subtle open metal threshold plates
        ctx.fillStyle = 'rgba(130, 145, 160, 0.25)';
        for (const t of door.tiles) {
          ctx.fillRect(t.tx * ts + 4, t.ty * ts + 4, ts - 8, ts - 8);
        }
        continue;
      }

      for (const t of door.tiles) {
        const px = t.tx * ts;
        const py = t.ty * ts;
        ctx.fillStyle = '#3e3328';
        ctx.fillRect(px + 2, py + 2, ts - 4, ts - 4);

        // Hazard diagonal stripes
        ctx.save();
        ctx.beginPath();
        ctx.rect(px + 4, py + 4, ts - 8, ts - 8);
        ctx.clip();
        ctx.strokeStyle = '#d99a26';
        ctx.lineWidth = 6;
        for (let k = -ts; k < ts * 2; k += 14) {
          ctx.beginPath();
          ctx.moveTo(px + k, py);
          ctx.lineTo(px + k + ts, py + ts);
          ctx.stroke();
        }
        ctx.restore();

        ctx.strokeStyle = '#141414';
        ctx.lineWidth = 2;
        ctx.strokeRect(px + 3, py + 3, ts - 6, ts - 6);
      }

      // Cost stencil plate
      ctx.save();
      ctx.fillStyle = 'rgba(12, 14, 18, 0.85)';
      ctx.fillRect(door.promptX - 28, door.promptY - 10, 56, 20);
      ctx.strokeStyle = '#f5b942';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(door.promptX - 28, door.promptY - 10, 56, 20);
      ctx.fillStyle = '#ffd670';
      ctx.font = '700 11px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${door.cost}`, door.promptX, door.promptY);
      ctx.restore();
    }
  }

  private renderBarricades(ctx: CanvasRenderingContext2D, map: TileMap): void {
    const ts = map.tileSize;
    for (const b of map.barricades) {
      const px = b.tileX * ts;
      const py = b.tileY * ts;

      // Dark window frame cavity
      ctx.fillStyle = '#181b20';
      ctx.fillRect(px + 3, py + 3, ts - 6, ts - 6);
      ctx.strokeStyle = '#4c5460';
      ctx.lineWidth = 2;
      ctx.strokeRect(px + 3, py + 3, ts - 6, ts - 6);

      // Draw remaining wooden planks (1..6)
      for (let p = 0; p < b.planks; p++) {
        ctx.save();
        const cx = px + ts * 0.5;
        const cy = py + ts * 0.5;
        ctx.translate(cx, cy);
        if (b.orientation === 'vertical') {
          ctx.rotate(Math.PI * 0.5);
        }
        const yOff = -14 + p * 5.6;
        const tilt = ((p % 2 === 0 ? 1 : -1) * 0.04);
        ctx.rotate(tilt);

        ctx.fillStyle = p % 2 === 0 ? '#8c5c32' : '#754b27';
        ctx.fillRect(-ts * 0.44, yOff - 2.3, ts * 0.88, 4.6);
        ctx.strokeStyle = '#3b2411';
        ctx.lineWidth = 1;
        ctx.strokeRect(-ts * 0.44, yOff - 2.3, ts * 0.88, 4.6);

        // Nail heads
        ctx.fillStyle = '#c4ccd6';
        ctx.fillRect(-ts * 0.36, yOff - 0.8, 2, 2);
        ctx.fillRect(ts * 0.33, yOff - 0.8, 2, 2);
        ctx.restore();
      }
    }
  }

  private renderWallBuys(ctx: CanvasRenderingContext2D, map: TileMap, time: number): void {
    const pulse = 0.72 + Math.sin(time * 3.5) * 0.2;
    for (const wb of map.wallBuys) {
      const cfg = getWeaponConfig(wb.weaponId);
      ctx.save();
      ctx.translate(wb.x, wb.y);

      // Glowing chalk pad
      ctx.fillStyle = 'rgba(20, 26, 36, 0.72)';
      ctx.strokeStyle = `rgba(120, 225, 255, ${pulse})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(-20, -14, 40, 28, 4);
      ctx.fill();
      ctx.stroke();

      // Simplified glowing weapon chalk silhouette
      ctx.strokeStyle = `rgba(185, 245, 255, ${pulse})`;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-12, -2);
      ctx.lineTo(13, -2);
      ctx.moveTo(-5, -2);
      ctx.lineTo(-8, 6);
      ctx.moveTo(2, -2);
      ctx.lineTo(2, 4);
      ctx.stroke();

      ctx.fillStyle = '#a8f0ff';
      ctx.font = '700 8px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(cfg.name.split(' ')[0].toUpperCase(), 0, -17);
      ctx.fillStyle = '#ffe082';
      ctx.fillText(`${wb.cost}`, 0, 22);
      ctx.restore();
    }
  }

  private renderPowerSwitch(
    ctx: CanvasRenderingContext2D,
    map: TileMap,
    powerOn: boolean,
    time: number
  ): void {
    const ps = map.powerSwitch;
    ctx.save();
    ctx.translate(ps.x, ps.y);

    // Steel breaker housing
    ctx.fillStyle = '#2c323b';
    ctx.strokeStyle = powerOn ? '#4dff88' : '#ff4d4d';
    ctx.lineWidth = 2;
    ctx.fillRect(-16, -16, 32, 32);
    ctx.strokeRect(-16, -16, 32, 32);

    // Indicator light
    const blink = powerOn ? 1 : 0.4 + Math.abs(Math.sin(time * 5)) * 0.6;
    ctx.fillStyle = powerOn
      ? `rgba(77, 255, 136, ${blink})`
      : `rgba(255, 70, 70, ${blink})`;
    ctx.beginPath();
    ctx.arc(0, -6, 5, 0, Math.PI * 2);
    ctx.fill();

    // Lever arm
    ctx.fillStyle = '#d0d7e2';
    ctx.fillRect(-3, powerOn ? -1 : 4, 6, 10);

    ctx.fillStyle = powerOn ? '#7dffab' : '#ff8a8a';
    ctx.font = '700 9px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(powerOn ? 'PWR ON' : 'POWER', 0, 25);
    ctx.restore();
  }

  private renderPerkMachines(
    ctx: CanvasRenderingContext2D,
    map: TileMap,
    powerOn: boolean,
    time: number
  ): void {
    for (const pm of map.perkMachines) {
      const perk = PERKS[pm.perkId];
      const active = !pm.requiresPower || powerOn;
      const pulse = active ? 0.75 + Math.sin(time * 4 + pm.x) * 0.25 : 0.25;

      ctx.save();
      ctx.translate(pm.x, pm.y);

      // Machine cabinet
      ctx.fillStyle = active ? '#22262e' : '#1b1d21';
      ctx.strokeStyle = active ? perk.glowColor : '#454a54';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-16, -16, 32, 32, 5);
      ctx.fill();
      ctx.stroke();

      // Colored emblem front
      ctx.fillStyle = active ? perk.color : '#33373f';
      ctx.globalAlpha = pulse;
      ctx.fillRect(-11, -11, 22, 16);
      ctx.globalAlpha = 1;

      ctx.fillStyle = active ? '#ffffff' : '#777e8a';
      ctx.font = '800 9px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(perk.badgeText, 0, -3);

      ctx.fillStyle = active ? perk.glowColor : '#757d8a';
      ctx.font = '700 8px monospace';
      ctx.fillText(perk.shortLabel, 0, 23);
      ctx.restore();
    }
  }

  private renderMysteryBox(ctx: CanvasRenderingContext2D, map: TileMap, time: number): void {
    const mb = map.mysteryBox;
    const glow = 0.65 + Math.sin(time * 4.2) * 0.3;

    ctx.save();
    ctx.translate(mb.x, mb.y);

    // Crate shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.fillRect(-28, -14, 56, 32);

    // Ornate wooden crate
    ctx.fillStyle = mb.phase === 'idle' ? '#5c4128' : '#7a5632';
    ctx.strokeStyle = `rgba(255, 212, 82, ${glow})`;
    ctx.lineWidth = 2.2;
    ctx.fillRect(-26, -16, 52, 28);
    ctx.strokeRect(-26, -16, 52, 28);

    // Iron straps
    ctx.fillStyle = '#2d3138';
    ctx.fillRect(-20, -16, 5, 28);
    ctx.fillRect(15, -16, 5, 28);

    if (mb.phase === 'idle') {
      ctx.fillStyle = `rgba(255, 225, 102, ${glow})`;
      ctx.font = '900 18px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('?', 0, -2);
    } else if (mb.displayWeaponId) {
      // Floating glowing weapon reveal!
      const cfg = getWeaponConfig(mb.displayWeaponId);
      const lift = mb.phase === 'rolling' ? Math.sin(time * 24) * 3 : Math.sin(time * 5) * 3;

      ctx.fillStyle = 'rgba(255, 225, 115, 0.25)';
      ctx.beginPath();
      ctx.ellipse(0, -12 + lift, 22, 10, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = cfg.base.weaponColor;
      ctx.strokeStyle = '#fff1a8';
      ctx.lineWidth = 1.6;
      ctx.fillRect(-15, -16 + lift, 30, 8);
      ctx.strokeRect(-15, -16 + lift, 30, 8);

      ctx.fillStyle = '#fff3b0';
      ctx.font = '700 9px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(cfg.name.toUpperCase(), 0, -24 + lift);
    }

    ctx.fillStyle = '#ffd670';
    ctx.font = '700 8px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`MYSTERY BOX [${mb.cost}]`, 0, 22);
    ctx.restore();
  }

  private renderUpgradeStation(
    ctx: CanvasRenderingContext2D,
    map: TileMap,
    powerOn: boolean,
    time: number
  ): void {
    const us = map.upgradeStation;
    const active = !us.requiresPower || powerOn;
    const pulse = 0.65 + Math.sin(time * 5.5) * 0.35;

    ctx.save();
    ctx.translate(us.x, us.y);

    // Heavy forge chassis
    ctx.fillStyle = active ? '#281f38' : '#1e1f24';
    ctx.strokeStyle = active ? `rgba(224, 92, 255, ${pulse})` : '#4b505c';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.roundRect(-24, -18, 48, 36, 6);
    ctx.fill();
    ctx.stroke();

    // Energy core
    ctx.fillStyle = active
      ? us.phase === 'upgrading'
        ? '#66f7ff'
        : `rgba(216, 77, 255, ${pulse})`
      : '#343840';
    ctx.beginPath();
    ctx.arc(0, 0, us.phase === 'upgrading' ? 10 : 7, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = active ? '#f0a6ff' : '#7b8290';
    ctx.font = '800 8px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('PACK-A-PUNCH', 0, -23);
    ctx.fillStyle = active ? '#73f2ff' : '#656c78';
    ctx.fillText(active ? `${us.cost} PTS` : 'NO POWER', 0, 27);
    ctx.restore();
  }
}
