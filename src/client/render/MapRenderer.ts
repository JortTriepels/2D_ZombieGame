import { PERKS } from '../../shared/config/perks.ts';
import { getWeaponConfig } from '../../shared/config/weapons.ts';
import type { TileMap } from '../../shared/map/TileMap.ts';
import type { MapProp } from '../../shared/types/map.ts';
import { TileType } from '../../shared/types/map.ts';
import type { GameState } from '../../shared/types/state.ts';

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
    const isSchool = map.theme === 'school';

    // 1. Base exterior ground & data-driven zone floor patterns
    for (let ty = 0; ty < map.height; ty++) {
      for (let tx = 0; tx < map.width; tx++) {
        const tile = map.getTile(tx, ty);
        const zoneId = map.getZoneAtTile(tx, ty);
        const zoneDef = zoneId ? map.getZoneDefinition(zoneId) : undefined;
        const px = tx * ts;
        const py = ty * ts;

        if (tile === TileType.EXTERIOR_GROUND || tile === TileType.VOID) {
          const noise = ((tx * 37 + ty * 17) % 11) - 5;
          if (isSchool) {
            // Overgrown campus lawn & cracked asphalt perimeter
            ctx.fillStyle = `rgb(${26 + noise}, ${36 + noise}, ${26 + noise})`;
          } else {
            ctx.fillStyle = `rgb(${24 + noise}, ${28 + noise}, ${25 + noise})`;
          }
          ctx.fillRect(px, py, ts, ts);
          ctx.fillStyle = 'rgba(255,255,255,0.03)';
          ctx.fillRect(px + ((tx * 13) % 30), py + ((ty * 19) % 30), 4, 4);
          continue;
        }

        const [r, g, b] = zoneDef?.floorRgb ?? [48, 51, 56];
        const pattern = zoneDef?.pattern ?? 'concrete';

        if (pattern === 'gym_hardwood') {
          // Warm polished hardwood gymnasium parquet planks
          const plankShift = ((tx * 7 + ty * 3) % 9) - 4;
          ctx.fillStyle = `rgb(${r + plankShift}, ${g + plankShift}, ${b + plankShift})`;
          ctx.fillRect(px, py, ts, ts);
          ctx.strokeStyle = 'rgba(65, 38, 16, 0.28)';
          ctx.lineWidth = 1;
          for (let strip = 12; strip < ts; strip += 12) {
            ctx.beginPath();
            ctx.moveTo(px, py + strip + 0.5);
            ctx.lineTo(px + ts, py + strip + 0.5);
            ctx.stroke();
          }
          // Vertical plank seam staggered per row
          const seamX = px + (((ty * 19 + tx * 11) % 3) + 1) * 12;
          ctx.beginPath();
          ctx.moveTo(seamX + 0.5, py);
          ctx.lineTo(seamX + 0.5, py + ts);
          ctx.stroke();
        } else if (pattern === 'linoleum_checker') {
          const isLight = (tx + ty) % 2 === 0;
          const delta = isLight ? 11 : -9;
          ctx.fillStyle = `rgb(${r + delta}, ${g + delta}, ${b + delta})`;
          ctx.fillRect(px, py, ts, ts);
          ctx.strokeStyle = 'rgba(0, 0, 0, 0.18)';
          ctx.lineWidth = 1;
          ctx.strokeRect(px + 0.5, py + 0.5, ts - 1, ts - 1);
        } else if (pattern === 'terrazzo') {
          const delta = (tx + ty) % 2 === 0 ? 4 : -4;
          ctx.fillStyle = `rgb(${r + delta}, ${g + delta}, ${b + delta})`;
          ctx.fillRect(px, py, ts, ts);
          // Subtle terrazzo stone flecks
          ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
          ctx.fillRect(px + ((tx * 11) % 34) + 5, py + ((ty * 17) % 34) + 5, 3, 3);
          ctx.fillStyle = 'rgba(30, 26, 22, 0.14)';
          ctx.fillRect(px + ((tx * 23) % 32) + 6, py + ((ty * 13) % 32) + 6, 3, 3);
          ctx.strokeStyle = 'rgba(0, 0, 0, 0.16)';
          ctx.lineWidth = 1;
          ctx.strokeRect(px + 0.5, py + 0.5, ts - 1, ts - 1);
        } else {
          const checker = (tx + ty) % 2 === 0 ? 3 : -3;
          ctx.fillStyle = `rgb(${r + checker}, ${g + checker}, ${b + checker})`;
          ctx.fillRect(px, py, ts, ts);
          ctx.strokeStyle = 'rgba(0, 0, 0, 0.22)';
          ctx.lineWidth = 1;
          ctx.strokeRect(px + 0.5, py + 0.5, ts - 1, ts - 1);

          if (pattern === 'grate' && tile === TileType.FLOOR && (tx + ty) % 4 === 0) {
            ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
            ctx.fillRect(px + 6, py + 6, ts - 12, ts - 12);
          } else if (pattern === 'boiler_concrete' && (tx + ty) % 5 === 0) {
            ctx.fillStyle = 'rgba(20, 22, 26, 0.18)';
            ctx.fillRect(px + 8, py + 8, ts - 16, ts - 16);
          }
        }
      }
    }

    // 2. Floor-level architectural props (e.g., Gymnasium basketball court lines)
    for (const prop of map.props) {
      if (prop.kind === 'gym_court') {
        this.drawGymCourt(ctx, prop, ts);
      }
    }

    // 3. Subtle painted zone floor stencils (data-driven)
    ctx.save();
    ctx.font = '700 21px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = isSchool ? 'rgba(255, 255, 255, 0.12)' : 'rgba(255, 255, 255, 0.08)';
    for (const zDef of map.zoneDefs.values()) {
      if (!zDef.stencil) continue;
      ctx.fillText(
        zDef.stencil.text ?? zDef.label,
        zDef.stencil.tx * ts,
        zDef.stencil.ty * ts
      );
    }
    ctx.restore();

    // 4. Soft wall drop shadows on floor tiles south/east of solid walls
    ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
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

    // 5. Low-cover furniture tiles (desks, lab benches, cafeteria lunch tables)
    for (let ty = 0; ty < map.height; ty++) {
      for (let tx = 0; tx < map.width; tx++) {
        if (map.getTile(tx, ty) !== TileType.LOW_COVER) continue;
        const px = tx * ts;
        const py = ty * ts;
        const zoneId = map.getZoneAtTile(tx, ty);

        // Soft furniture shadow
        ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
        ctx.fillRect(px + 7, py + 9, ts - 10, ts - 10);

        if (zoneId === 'classrooms' && tx >= 24) {
          // Dark slate chemistry lab bench with faint burner circles
          ctx.fillStyle = '#2d353d';
          ctx.strokeStyle = '#181d22';
          ctx.lineWidth = 1.6;
          ctx.fillRect(px + 4, py + 6, ts - 8, ts - 12);
          ctx.strokeRect(px + 4, py + 6, ts - 8, ts - 12);
          ctx.strokeStyle = 'rgba(130, 195, 220, 0.3)';
          ctx.beginPath();
          ctx.arc(px + ts * 0.5, py + ts * 0.5, 6, 0, Math.PI * 2);
          ctx.stroke();
        } else if (zoneId === 'cafeteria') {
          // Cafeteria long lunch table with side benches
          ctx.fillStyle = '#5c4b3c';
          ctx.fillRect(px + 2, py + 4, ts - 4, 6);
          ctx.fillRect(px + 2, py + ts - 10, ts - 4, 6);
          ctx.fillStyle = '#9e8870';
          ctx.strokeStyle = '#382e24';
          ctx.lineWidth = 1.5;
          ctx.fillRect(px + 2, py + 12, ts - 4, ts - 24);
          ctx.strokeRect(px + 2, py + 12, ts - 4, ts - 24);
        } else {
          // Warm wooden school desk / counter
          ctx.fillStyle = '#8b633c';
          ctx.strokeStyle = '#402c18';
          ctx.lineWidth = 1.8;
          ctx.fillRect(px + 6, py + 7, ts - 12, ts - 14);
          ctx.strokeRect(px + 6, py + 7, ts - 12, ts - 14);
          // Subtle chair tucked beneath desk
          ctx.fillStyle = '#454e59';
          ctx.fillRect(px + 15, py + ts - 7, ts - 30, 4);
        }
      }
    }

    // 6. Decorative props (lockers, chalkboards, bleachers, reception counter, boilers)
    for (const prop of map.props) {
      if (prop.kind !== 'gym_court') {
        this.drawStaticProp(ctx, prop, ts);
      }
    }

    // 7. Full-height structural walls (theme-aware masonry/concrete)
    const wallBase = isSchool ? '#3b3330' : '#252930';
    const wallCap = isSchool ? '#4d433e' : '#333942';
    for (let ty = 0; ty < map.height; ty++) {
      for (let tx = 0; tx < map.width; tx++) {
        if (map.getTile(tx, ty) !== TileType.WALL) continue;
        const px = tx * ts;
        const py = ty * ts;

        ctx.fillStyle = wallBase;
        ctx.fillRect(px, py, ts, ts);

        ctx.fillStyle = wallCap;
        ctx.fillRect(px + 3, py + 3, ts - 6, ts - 6);

        ctx.strokeStyle = 'rgba(255, 255, 255, 0.09)';
        ctx.lineWidth = 1;
        ctx.strokeRect(px + 3.5, py + 3.5, ts - 7, ts - 7);
      }
    }

    // Re-draw boiler tanks on top of boiler wall block
    for (const prop of map.props) {
      if (prop.kind === 'boiler_unit') {
        this.drawStaticProp(ctx, prop, ts);
      }
    }
  }

  private drawGymCourt(ctx: CanvasRenderingContext2D, prop: MapProp, ts: number): void {
    const x = prop.tx * ts;
    const y = prop.ty * ts;
    const w = prop.wTiles * ts;
    const h = prop.hTiles * ts;
    const cx = x + w * 0.5;
    const cy = y + h * 0.5;

    ctx.save();
    // Outer painted boundary rectangle
    ctx.strokeStyle = 'rgba(232, 224, 200, 0.52)';
    ctx.lineWidth = 3;
    ctx.strokeRect(x + 8, y + 8, w - 16, h - 16);

    // Painted key zones (top & bottom basketball keys)
    ctx.fillStyle = 'rgba(166, 46, 46, 0.28)';
    const keyW = w * 0.34;
    const keyH = h * 0.19;
    ctx.fillRect(cx - keyW * 0.5, y + 8, keyW, keyH);
    ctx.fillRect(cx - keyW * 0.5, y + h - 8 - keyH, keyW, keyH);
    ctx.strokeRect(cx - keyW * 0.5, y + 8, keyW, keyH);
    ctx.strokeRect(cx - keyW * 0.5, y + h - 8 - keyH, keyW, keyH);

    // Center court line & center jump circle
    ctx.beginPath();
    ctx.moveTo(x + 8, cy);
    ctx.lineTo(x + w - 8, cy);
    ctx.stroke();

    ctx.fillStyle = 'rgba(166, 46, 46, 0.25)';
    ctx.beginPath();
    ctx.arc(cx, cy, ts * 1.45, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Free-throw arcs
    ctx.beginPath();
    ctx.arc(cx, y + 8 + keyH, keyW * 0.32, 0, Math.PI);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, y + h - 8 - keyH, keyW * 0.32, Math.PI, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  private drawStaticProp(ctx: CanvasRenderingContext2D, prop: MapProp, ts: number): void {
    const x = prop.tx * ts;
    const y = prop.ty * ts;
    const w = prop.wTiles * ts;
    const h = prop.hTiles * ts;

    ctx.save();
    switch (prop.kind) {
      case 'locker_row': {
        // Slim blue steel school locker banks mounted flush against corridor wall
        const againstBottom = prop.ty >= 19;
        const ly = againstBottom ? y + ts - 12 : y + 1;
        const lh = 11;
        ctx.fillStyle = '#314f6e';
        ctx.strokeStyle = '#192a3d';
        ctx.lineWidth = 1.4;
        ctx.fillRect(x + 2, ly, w - 4, lh);
        ctx.strokeRect(x + 2, ly, w - 4, lh);
        // Individual locker doors
        ctx.strokeStyle = 'rgba(200, 225, 250, 0.28)';
        ctx.lineWidth = 1;
        for (let lx = x + 18; lx < x + w - 6; lx += 16) {
          ctx.beginPath();
          ctx.moveTo(lx, ly);
          ctx.lineTo(lx, ly + lh);
          ctx.stroke();
        }
        break;
      }
      case 'chalkboard': {
        ctx.fillStyle = '#203b2c';
        ctx.strokeStyle = '#755333';
        ctx.lineWidth = 2.5;
        ctx.fillRect(x + 6, y + 1, w - 12, 9);
        ctx.strokeRect(x + 6, y + 1, w - 12, 9);
        break;
      }
      case 'bleachers': {
        for (let tier = 0; tier < 3; tier++) {
          ctx.fillStyle = tier % 2 === 0 ? '#8c663f' : '#735230';
          ctx.fillRect(x + 4, y + 2 + tier * 7, w - 8, 6);
          ctx.strokeStyle = '#3b2816';
          ctx.lineWidth = 1;
          ctx.strokeRect(x + 4, y + 2 + tier * 7, w - 8, 6);
        }
        break;
      }
      case 'reception_counter': {
        ctx.fillStyle = '#6e4c2e';
        ctx.strokeStyle = '#2e1d10';
        ctx.lineWidth = 2;
        ctx.fillRect(x + 3, y + 8, w - 6, h - 16);
        ctx.strokeRect(x + 3, y + 8, w - 6, h - 16);
        ctx.fillStyle = 'rgba(255, 240, 210, 0.14)';
        ctx.fillRect(x + 12, y + 14, w - 24, 5);
        break;
      }
      case 'boiler_unit': {
        ctx.fillStyle = '#2c3238';
        ctx.strokeStyle = '#14171a';
        ctx.lineWidth = 2;
        ctx.fillRect(x + 6, y + 6, w - 12, h - 12);
        ctx.strokeRect(x + 6, y + 6, w - 12, h - 12);
        // Twin steel pressure drums + amber gauge
        ctx.fillStyle = '#47505a';
        ctx.beginPath();
        ctx.arc(x + w * 0.3, y + h * 0.5, 16, 0, Math.PI * 2);
        ctx.arc(x + w * 0.7, y + h * 0.5, 16, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ff922b';
        ctx.beginPath();
        ctx.arc(x + w * 0.5, y + h * 0.5, 4, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      default:
        break;
    }
    ctx.restore();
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

    const sx = Math.max(0, Math.floor(camLeft));
    const sy = Math.max(0, Math.floor(camTop));
    const sw = Math.min(this.staticCanvas.width - sx, Math.ceil(viewW) + 2);
    const sh = Math.min(this.staticCanvas.height - sy, Math.ceil(viewH) + 2);
    if (sw > 0 && sh > 0) {
      ctx.drawImage(this.staticCanvas, sx, sy, sw, sh, sx, sy, sw, sh);
    }

    this.renderDoors(ctx, map);
    this.renderBarricades(ctx, map);
    this.renderWallBuys(ctx, map, state.elapsedSeconds);
    this.renderPowerSwitch(ctx, map, state.powerOn, state.elapsedSeconds);
    this.renderPerkMachines(ctx, map, state.powerOn, state.elapsedSeconds);
    this.renderMysteryBox(ctx, map, state.elapsedSeconds);
    this.renderUpgradeStation(ctx, map, state.powerOn, state.elapsedSeconds);
  }

  private renderDoors(ctx: CanvasRenderingContext2D, map: TileMap): void {
    const ts = map.tileSize;
    const isSchool = map.theme === 'school';
    for (const door of map.doors) {
      if (door.isOpen) {
        ctx.fillStyle = isSchool
          ? 'rgba(180, 155, 118, 0.24)'
          : 'rgba(130, 145, 160, 0.25)';
        for (const t of door.tiles) {
          ctx.fillRect(t.tx * ts + 4, t.ty * ts + 4, ts - 8, ts - 8);
        }
        continue;
      }

      for (const t of door.tiles) {
        const px = t.tx * ts;
        const py = t.ty * ts;
        ctx.fillStyle = isSchool ? '#523828' : '#3e3328';
        ctx.fillRect(px + 2, py + 2, ts - 4, ts - 4);

        ctx.save();
        ctx.beginPath();
        ctx.rect(px + 4, py + 4, ts - 8, ts - 8);
        ctx.clip();
        ctx.strokeStyle = isSchool ? '#e0a82e' : '#d99a26';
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

      ctx.fillStyle = '#181b20';
      ctx.fillRect(px + 3, py + 3, ts - 6, ts - 6);
      ctx.strokeStyle = '#4c5460';
      ctx.lineWidth = 2;
      ctx.strokeRect(px + 3, py + 3, ts - 6, ts - 6);

      for (let p = 0; p < b.planks; p++) {
        ctx.save();
        const cx = px + ts * 0.5;
        const cy = py + ts * 0.5;
        ctx.translate(cx, cy);
        if (b.orientation === 'vertical') {
          ctx.rotate(Math.PI * 0.5);
        }
        const yOff = -14 + p * 5.6;
        const tilt = (p % 2 === 0 ? 1 : -1) * 0.04;
        ctx.rotate(tilt);

        ctx.fillStyle = p % 2 === 0 ? '#8c5c32' : '#754b27';
        ctx.fillRect(-ts * 0.44, yOff - 2.3, ts * 0.88, 4.6);
        ctx.strokeStyle = '#3b2411';
        ctx.lineWidth = 1;
        ctx.strokeRect(-ts * 0.44, yOff - 2.3, ts * 0.88, 4.6);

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

      ctx.fillStyle = 'rgba(20, 26, 36, 0.76)';
      ctx.strokeStyle = `rgba(120, 225, 255, ${pulse})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(-20, -14, 40, 28, 4);
      ctx.fill();
      ctx.stroke();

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

    ctx.fillStyle = '#2c323b';
    ctx.strokeStyle = powerOn ? '#4dff88' : '#ff4d4d';
    ctx.lineWidth = 2;
    ctx.fillRect(-16, -16, 32, 32);
    ctx.strokeRect(-16, -16, 32, 32);

    const blink = powerOn ? 1 : 0.4 + Math.abs(Math.sin(time * 5)) * 0.6;
    ctx.fillStyle = powerOn
      ? `rgba(77, 255, 136, ${blink})`
      : `rgba(255, 70, 70, ${blink})`;
    ctx.beginPath();
    ctx.arc(0, -6, 5, 0, Math.PI * 2);
    ctx.fill();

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

      ctx.fillStyle = active ? '#22262e' : '#1b1d21';
      ctx.strokeStyle = active ? perk.glowColor : '#454a54';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-16, -16, 32, 32, 5);
      ctx.fill();
      ctx.stroke();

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

    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.fillRect(-28, -14, 56, 32);

    ctx.fillStyle = mb.phase === 'idle' ? '#5c4128' : '#7a5632';
    ctx.strokeStyle = `rgba(255, 212, 82, ${glow})`;
    ctx.lineWidth = 2.2;
    ctx.fillRect(-26, -16, 52, 28);
    ctx.strokeRect(-26, -16, 52, 28);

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

    ctx.fillStyle = active ? '#281f38' : '#1e1f24';
    ctx.strokeStyle = active ? `rgba(224, 92, 255, ${pulse})` : '#4b505c';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.roundRect(-24, -18, 48, 36, 6);
    ctx.fill();
    ctx.stroke();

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
