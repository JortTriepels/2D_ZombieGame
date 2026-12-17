import { AudioEngine } from './audio/AudioEngine.ts';
import { SoundBank } from './audio/SoundBank.ts';
import { DEFAULT_MAP_ID, getMapById } from './config/maps/index.ts';
import { GameEngine } from './core/GameEngine.ts';
import { InputManager } from './core/InputManager.ts';
import { CanvasRenderer } from './render/CanvasRenderer.ts';
import { GameWorld } from './sim/GameWorld.ts';
import { HighScoreStore } from './storage/HighScoreStore.ts';
import { HudController } from './ui/HudController.ts';

function bootstrap(): void {
  const canvas = document.getElementById('game-canvas') as HTMLCanvasElement | null;
  if (!canvas) throw new Error('Missing #game-canvas');

  let selectedMapId = DEFAULT_MAP_ID;
  const highScores = new HighScoreStore();
  const world = new GameWorld(getMapById(selectedMapId));
  const renderer = new CanvasRenderer(canvas, world);
  const input = new InputManager(canvas);
  const audio = new AudioEngine();
  const sounds = new SoundBank(audio);

  world.events.subscribe(sounds.handleEvent);

  const selectMapOnMenu = (mapId: string): void => {
    selectedMapId = mapId;
    if (world.state.status === 'menu') {
      world.loadMap(getMapById(selectedMapId), false);
      renderer.resetForWorld(world);
    }
  };

  const startRun = (mapId: string = selectedMapId): void => {
    selectedMapId = mapId;
    audio.unlock();
    world.loadMap(getMapById(selectedMapId), true);
    renderer.resetForWorld(world);
    input.resetAllInputs();
    hud.sync(world);
  };

  const returnToMenu = (): void => {
    world.loadMap(getMapById(selectedMapId), false);
    renderer.resetForWorld(world);
    input.resetAllInputs();
    hud.setSelectedMap(selectedMapId);
    hud.sync(world);
  };

  const hud = new HudController(highScores, selectedMapId, {
    onSelectMap: selectMapOnMenu,
    onStart: () => startRun(selectedMapId),
    onResume: () => {
      audio.unlock();
      if (world.state.status === 'paused') {
        world.state.status = 'playing';
        input.resetAllInputs();
      }
    },
    onRestart: () => startRun(world.map.id),
    onReturnToMenu: returnToMenu,
    onToggleLighting: () => {
      audio.unlock();
      world.toggleLightingMode();
      hud.sync(world);
    },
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

  // Quick Enter shortcut on Game Over to jump right back into the same map
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Enter' && world.state.status === 'gameover') {
      startRun(world.map.id);
    }
  });

  let prevStatus = world.state.status;

  const engine = new GameEngine({
    fixedUpdate: (dt) => {
      const worldMouse = renderer.camera.screenToWorld(input.mouseScreenX, input.mouseScreenY);
      input.mouseWorldX = worldMouse.x;
      input.mouseWorldY = worldMouse.y;

      const snap = input.consumeSnapshot();
      world.fixedUpdate(dt, snap);

      // Clear any held keys/mouse buttons when leaving active play
      if (world.state.status !== prevStatus) {
        if (world.state.status !== 'playing') {
          input.resetAllInputs();
        }
        prevStatus = world.state.status;
      }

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
