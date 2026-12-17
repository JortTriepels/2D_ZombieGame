import { AudioEngine } from './audio/AudioEngine.ts';
import { SoundBank } from './audio/SoundBank.ts';
import { FACILITY_MAP } from './config/maps/facility.ts';
import { GameEngine } from './core/GameEngine.ts';
import { InputManager } from './core/InputManager.ts';
import { CanvasRenderer } from './render/CanvasRenderer.ts';
import { GameWorld } from './sim/GameWorld.ts';
import { HudController } from './ui/HudController.ts';

function bootstrap(): void {
  const canvas = document.getElementById('game-canvas') as HTMLCanvasElement | null;
  if (!canvas) throw new Error('Missing #game-canvas');

  const world = new GameWorld(FACILITY_MAP);
  const renderer = new CanvasRenderer(canvas, world);
  const input = new InputManager(canvas);
  const audio = new AudioEngine();
  const sounds = new SoundBank(audio);

  world.events.subscribe(sounds.handleEvent);

  const startNewRun = (): void => {
    audio.unlock();
    world.reset(true);
    renderer.resetForWorld(world);
    input.clearQueued();
    hud.sync(world);
  };

  const hud = new HudController({
    onStart: startNewRun,
    onResume: () => {
      audio.unlock();
      if (world.state.status === 'paused') {
        world.state.status = 'playing';
        input.clearQueued();
      }
    },
    onRestart: startNewRun,
    onVolumeChange: (vol) => audio.setVolume(vol),
    onToggleMute: () => {
      const next = !audio.isMuted();
      audio.setMuted(next);
      return next;
    },
  });

  // Unlock Web Audio on any first user gesture
  const unlockOnce = (): void => {
    audio.unlock();
  };
  window.addEventListener('pointerdown', unlockOnce, { once: true });
  window.addEventListener('keydown', unlockOnce, { once: true });

  window.addEventListener('resize', () => {
    renderer.resize();
  });

  // Quick Enter shortcut on menu / gameover
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Enter' && (world.state.status === 'menu' || world.state.status === 'gameover')) {
      startNewRun();
    }
  });

  const engine = new GameEngine({
    fixedUpdate: (dt) => {
      const worldMouse = renderer.camera.screenToWorld(input.mouseScreenX, input.mouseScreenY);
      input.mouseWorldX = worldMouse.x;
      input.mouseWorldY = worldMouse.y;

      const snap = input.consumeSnapshot();
      world.fixedUpdate(dt, snap);

      sounds.updateHeartbeat(
        dt,
        world.state.player.hp,
        world.state.player.maxHp,
        world.state.status === 'playing'
      );
    },
    render: (alpha, frameDt) => {
      renderer.render(world, alpha, frameDt, input.mouseScreenX, input.mouseScreenY);
      hud.sync(world);
    },
    onFpsSample: (fps) => {
      hud.setFps(fps);
    },
  });

  hud.sync(world);
  engine.start();
}

bootstrap();
