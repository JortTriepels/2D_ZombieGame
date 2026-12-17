import { TileMap } from '../../shared/map/TileMap.ts';
import type { MapDefinition } from '../../shared/types/map.ts';
import { TileType } from '../../shared/types/map.ts';

/**
 * Renders a crisp procedural miniature preview thumbnail of any MapDefinition
 * directly from its tile & zone data (zero external image assets).
 */
export function renderMapThumbnail(canvas: HTMLCanvasElement, def: MapDefinition): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const map = new TileMap(def);
  const cw = canvas.width;
  const ch = canvas.height;

  ctx.fillStyle = '#0d1117';
  ctx.fillRect(0, 0, cw, ch);

  const pad = 10;
  const scale = Math.min((cw - pad * 2) / map.width, (ch - pad * 2) / map.height);
  const offX = (cw - map.width * scale) * 0.5;
  const offY = (ch - map.height * scale) * 0.5;

  // Draw tiles
  for (let ty = 0; ty < map.height; ty++) {
    for (let tx = 0; tx < map.width; tx++) {
      const tile = map.getTile(tx, ty);
      const zoneId = map.getZoneAtTile(tx, ty);
      const zoneDef = zoneId ? map.getZoneDefinition(zoneId) : undefined;
      const x = offX + tx * scale;
      const y = offY + ty * scale;

      if (tile === TileType.EXTERIOR_GROUND || tile === TileType.VOID) {
        ctx.fillStyle = map.theme === 'school' ? '#162018' : '#15191c';
      } else if (tile === TileType.WALL) {
        ctx.fillStyle = map.theme === 'school' ? '#63564f' : '#4a5360';
      } else if (tile === TileType.DOOR_CLOSED) {
        ctx.fillStyle = '#f5b942';
      } else if (tile === TileType.WINDOW) {
        ctx.fillStyle = '#9c6633';
      } else if (tile === TileType.LOW_COVER) {
        ctx.fillStyle = '#a67b4d';
      } else if (zoneDef) {
        const [r, g, b] = zoneDef.floorRgb;
        ctx.fillStyle = `rgb(${Math.min(255, r + 20)}, ${Math.min(255, g + 20)}, ${Math.min(255, b + 20)})`;
      } else {
        ctx.fillStyle = '#3b424c';
      }

      ctx.fillRect(x, y, Math.ceil(scale), Math.ceil(scale));
    }
  }

  // Highlight key landmarks (Spawn, Power, Mystery Box, Pack-a-Punch)
  const dot = (tx: number, ty: number, color: string, r: number): void => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(offX + (tx + 0.5) * scale, offY + (ty + 0.5) * scale, r, 0, Math.PI * 2);
    ctx.fill();
  };

  dot(def.playerSpawn.tx, def.playerSpawn.ty, '#55efc4', 3.4);
  dot(def.powerSwitch.tileX, def.powerSwitch.tileY, '#ff4d4d', 3.2);
  dot(def.mysteryBox.tileX, def.mysteryBox.tileY, '#ffd32a', 3.2);
  dot(def.upgradeStation.tileX, def.upgradeStation.tileY, '#e85cff', 3.5);

  // Subtle vignette border
  const grad = ctx.createRadialGradient(cw * 0.5, ch * 0.5, ch * 0.35, cw * 0.5, ch * 0.5, cw * 0.65);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0)');
  grad.addColorStop(1, 'rgba(6, 9, 14, 0.52)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, cw, ch);
}
