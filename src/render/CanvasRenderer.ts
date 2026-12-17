import type { AimMode } from '../core/InputManager.ts';
import { lerp, lerpAngle } from '../core/Math2D.ts';
import type { GameWorld } from '../sim/GameWorld.ts';
import type { GameEvent } from '../types/events.ts';
import { Camera } from './Camera.ts';
import { DecalLayer } from './DecalLayer.ts';
import { EffectsRenderer } from './EffectsRenderer.ts';
import { EntityRenderer } from './EntityRenderer.ts';
import { LightingRenderer } from './LightingRenderer.ts';
import { MapRenderer } from './MapRenderer.ts';

export class CanvasRenderer {
  readonly canvas: HTMLCanvasElement;
  readonly ctx: CanvasRenderingContext2D;
  readonly camera: Camera;
  readonly decals: DecalLayer;
  readonly mapRenderer: MapRenderer;
  readonly entityRenderer: EntityRenderer;
  readonly effects: EffectsRenderer;
  readonly lighting: LightingRenderer;

  private dpr = 1;
  private cssWidth = 1280;
  private cssHeight = 720;

  constructor(canvas: HTMLCanvasElement, world: GameWorld) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable');
    this.ctx = ctx;

    this.camera = new Camera();
    this.decals = new DecalLayer(world.map.pixelWidth, world.map.pixelHeight);
    this.mapRenderer = new MapRenderer(world.map);
    this.entityRenderer = new EntityRenderer();
    this.effects = new EffectsRenderer();
    this.lighting = new LightingRenderer();

    this.resize();
    this.camera.snapTo(
      world.state.player.x,
      world.state.player.y,
      world.map.pixelWidth,
      world.map.pixelHeight
    );

    world.events.subscribe(this.handleEvent);
  }

  resize(): void {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.cssWidth = window.innerWidth;
    this.cssHeight = window.innerHeight;
    this.canvas.width = Math.floor(this.cssWidth * this.dpr);
    this.canvas.height = Math.floor(this.cssHeight * this.dpr);
    this.camera.viewportW = this.cssWidth;
    this.camera.viewportH = this.cssHeight;
  }

  resetForWorld(world: GameWorld): void {
    this.decals.resize(world.map.pixelWidth, world.map.pixelHeight);
    this.effects.reset();
    this.mapRenderer.bakeStaticMap(world.map);
    this.camera.snapTo(
      world.state.player.x,
      world.state.player.y,
      world.map.pixelWidth,
      world.map.pixelHeight
    );
  }

  private handleEvent = (ev: GameEvent): void => {
    switch (ev.type) {
      case 'weapon_fired':
        this.camera.addTrauma(ev.screenShake);
        this.effects.spawnMuzzleFlash(ev.x, ev.y, ev.angle, ev.muzzleColor, ev.upgraded);
        break;
      case 'zombie_hit':
        this.effects.spawnBloodBurst(ev.x, ev.y, ev.angle, ev.isCrit, ev.killed);
        this.decals.stampBlood(ev.x, ev.y, ev.angle, ev.killed);
        if (ev.isMelee) {
          this.camera.addTrauma(0.2);
        }
        break;
      case 'explosion':
        this.camera.addTrauma(0.55);
        this.effects.spawnExplosion(ev.x, ev.y, ev.radius, ev.color);
        this.decals.stampScorch(ev.x, ev.y, ev.radius);
        break;
      case 'lightning_chain':
        this.camera.addTrauma(0.32);
        this.effects.spawnLightningChain(ev.segments, ev.color, ev.upgraded);
        break;
      case 'player_damaged':
        this.camera.addTrauma(0.65);
        break;
      case 'points_gained':
        this.effects.spawnFloatingText(
          ev.x,
          ev.y,
          `+${ev.amount}`,
          ev.isCrit ? '#ffd32a' : '#ffeaa7',
          ev.isCrit ? 1.2 : 0.95
        );
        break;
      case 'plank_torn':
        this.effects.spawnWoodSplinters(ev.x, ev.y, 10);
        break;
      case 'plank_repaired':
        this.effects.spawnWoodSplinters(ev.x, ev.y, 5);
        break;
      case 'door_opened':
        this.camera.addTrauma(0.35);
        this.effects.spawnWoodSplinters(ev.x, ev.y, 18);
        break;
      case 'powerup_collected':
        if (ev.powerUpType === 'nuke') {
          this.camera.addTrauma(0.95);
        }
        break;
      case 'power_switched_on':
        this.camera.addTrauma(0.3);
        break;
      default:
        break;
    }
  };

  render(
    world: GameWorld,
    alpha: number,
    frameDt: number,
    mouseScreenX: number,
    mouseScreenY: number,
    aimMode: AimMode = 'mouse'
  ): void {
    const state = world.state;
    const p = state.player;
    const px = lerp(p.prevX, p.x, alpha);
    const py = lerp(p.prevY, p.y, alpha);
    const pAng = lerpAngle(p.prevAngle, p.angle, alpha);

    // Project look-ahead along keyboard facing direction when using O/P aiming
    const lookTargetX =
      aimMode === 'keyboard'
        ? this.camera.viewportW * 0.5 + Math.cos(pAng) * 320
        : mouseScreenX;
    const lookTargetY =
      aimMode === 'keyboard'
        ? this.camera.viewportH * 0.5 + Math.sin(pAng) * 240
        : mouseScreenY;

    this.camera.update(
      px,
      py,
      lookTargetX,
      lookTargetY,
      world.map.pixelWidth,
      world.map.pixelHeight,
      frameDt
    );

    if (state.status === 'playing') {
      this.effects.update(frameDt, this.decals);
    }

    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.fillStyle = '#0e1114';
    ctx.fillRect(0, 0, this.cssWidth, this.cssHeight);

    const camLeft = this.camera.getLeft();
    const camTop = this.camera.getTop();

    ctx.save();
    ctx.translate(-camLeft, -camTop);

    // Layer 1: Baked architectural map + dynamic doors/barricades/stations
    this.mapRenderer.render(ctx, world.map, state, camLeft, camTop, this.cssWidth, this.cssHeight);

    // Layer 2: Persistent blood splatters, scorch marks, brass shell casings
    this.decals.drawTo(ctx, camLeft, camTop, this.cssWidth, this.cssHeight);

    // Layer 3: Power-up drops
    this.entityRenderer.renderPowerUps(ctx, state.powerUpDrops, state.elapsedSeconds);

    // Layer 4: Zombies & Player (interpolated)
    this.entityRenderer.renderZombies(ctx, state.zombies, alpha);
    this.entityRenderer.renderPlayer(ctx, state, alpha);

    // Layer 5: Tracers, muzzle flashes, pooled particles
    this.effects.renderWorldEffects(ctx, world.projectiles.items);

    // Layer 6: Dynamic lighting & player flashlight cone
    this.lighting.render(
      ctx,
      world.map,
      state,
      world.projectiles.items,
      this.effects.muzzleFlashes,
      camLeft,
      camTop,
      this.cssWidth,
      this.cssHeight,
      alpha
    );

    // Layer 7: Unlit crisp world floating point popups & repair rings
    this.effects.renderWorldOverlays(ctx, state);

    ctx.restore();

    // Screen-space subtle overhead fluorescent surge flash when Power Switch is flipped
    if (state.powerFlickerTimer > 0.35) {
      const surge = Math.abs(Math.sin(state.powerFlickerTimer * 28)) * 0.14;
      ctx.fillStyle = `rgba(215, 240, 255, ${surge.toFixed(3)})`;
      ctx.fillRect(0, 0, this.cssWidth, this.cssHeight);
    }

    // Screen-space Nuke white flash
    if (state.nukeFlashTimer > 0) {
      ctx.fillStyle = `rgba(255, 248, 224, ${Math.min(0.85, state.nukeFlashTimer)})`;
      ctx.fillRect(0, 0, this.cssWidth, this.cssHeight);
    }

    // Screen-space tactical reticle during active play (tracks mouse or keyboard aim vector)
    if (state.status === 'playing') {
      const reticleX =
        aimMode === 'keyboard' ? px + Math.cos(pAng) * 165 - camLeft : mouseScreenX;
      const reticleY =
        aimMode === 'keyboard' ? py + Math.sin(pAng) * 165 - camTop : mouseScreenY;
      this.effects.renderCrosshair(ctx, reticleX, reticleY, state);
    }
  }
}
