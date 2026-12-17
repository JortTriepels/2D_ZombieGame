import {
  PLAYER_KEYBOARD_TURN_SPEED,
  SERVER_TICK_HZ,
} from '../shared/config/constants.ts';
import { DEFAULT_MAP_ID, MAP_REGISTRY, getMapById } from '../shared/config/maps/index.ts';
import { normalizeAngle } from '../shared/core/Math2D.ts';
import type { RoomStatePayload, ServerMessage } from '../shared/net/protocol.ts';
import { GameWorld } from '../shared/sim/GameWorld.ts';
import type { PlayerInput } from '../shared/types/input.ts';
import { AudioEngine } from './audio/AudioEngine.ts';
import { SoundBank } from './audio/SoundBank.ts';
import { GameEngine } from './core/GameEngine.ts';
import { InputManager } from './core/InputManager.ts';
import { ClientNetState } from './net/ClientNetState.ts';
import { SocketClient } from './net/SocketClient.ts';
import { CanvasRenderer } from './render/CanvasRenderer.ts';
import { HighScoreStore } from './storage/HighScoreStore.ts';
import { HudController } from './ui/HudController.ts';

function bootstrap(): void {
  const canvas = document.getElementById('game-canvas') as HTMLCanvasElement | null;
  if (!canvas) throw new Error('Missing #game-canvas');

  let selectedMapId = DEFAULT_MAP_ID;
  let activeMode: 'solo' | 'coop' = 'solo';
  let localCoopPlayerId = 'p1';
  let currentRoom: RoomStatePayload | null = null;
  let spectateTargetId: string | null = null;
  let netInputSendAccum = 0;

  const highScores = new HighScoreStore();
  const world = new GameWorld(getMapById(selectedMapId));
  const renderer = new CanvasRenderer(canvas, world);
  const input = new InputManager(canvas);
  const audio = new AudioEngine();
  const sounds = new SoundBank(audio);
  const netState = new ClientNetState();

  world.events.subscribe(sounds.handleEvent);

  const blurActiveElement = (): void => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  };

  const handleServerMessage = (msg: ServerMessage): void => {
    switch (msg.type) {
      case 'welcome':
        localCoopPlayerId = msg.playerId;
        currentRoom = msg.room;
        selectedMapId = msg.room.mapId;
        world.loadMap(getMapById(selectedMapId), false, 'coop');
        world.state.status = 'lobby';
        renderer.resetForWorld(world);
        hud.setCoopStatus(null);
        hud.updateLobby(msg.room, localCoopPlayerId);
        hud.sync(world);
        break;

      case 'room_state':
        currentRoom = msg.room;
        if (msg.room.status === 'lobby' && world.state.status !== 'lobby') {
          world.loadMap(getMapById(msg.room.mapId), false, 'coop');
          world.state.status = 'lobby';
          renderer.resetForWorld(world);
          netState.reset();
        } else if (msg.room.status === 'lobby' && world.map.id !== msg.room.mapId) {
          world.loadMap(getMapById(msg.room.mapId), false, 'coop');
          world.state.status = 'lobby';
          renderer.resetForWorld(world);
        }
        hud.updateLobby(msg.room, localCoopPlayerId);
        hud.sync(world);
        break;

      case 'match_started':
        activeMode = 'coop';
        localCoopPlayerId = msg.playerId;
        selectedMapId = msg.mapId;
        spectateTargetId = null;
        blurActiveElement();
        audio.unlock();
        netState.reset();
        world.loadMap(getMapById(msg.mapId), true, 'coop');
        world.state.localPlayerId = localCoopPlayerId;
        netState.ingestSnapshot(world, msg.snapshot, []);
        renderer.resetForWorld(world);
        input.resetAllInputs();
        hud.sync(world);
        break;

      case 'snapshot':
        if (activeMode === 'coop' && (world.state.status === 'playing' || world.state.status === 'paused')) {
          netState.ingestSnapshot(world, msg.snapshot, msg.events);
        }
        break;

      case 'match_gameover':
        if (activeMode === 'coop') {
          netState.ingestSnapshot(world, msg.snapshot, []);
          world.state.status = 'gameover';
          input.resetAllInputs();
          hud.sync(world);
          hud.showCoopGameOver(world, msg.finalStats);
        }
        break;

      case 'toast':
        world.setToast(msg.text, msg.color, 3.0);
        break;

      case 'error':
        hud.setCoopStatus(msg.message, false);
        world.setToast(msg.message, '#ff7a7a', 3.0);
        break;
    }
  };

  const socket = new SocketClient({
    onMessage: handleServerMessage,
    onPingUpdate: (ms) => hud.setPing(ms),
    onStatusChange: (status) => {
      if (status === 'disconnected' && activeMode === 'coop' && world.state.status !== 'menu') {
        activeMode = 'solo';
        currentRoom = null;
        world.loadMap(getMapById(selectedMapId), false, 'solo');
        renderer.resetForWorld(world);
        input.resetAllInputs();
        hud.setMenuTab('coop');
        hud.setCoopStatus('Disconnected from multiplayer server', false);
        hud.sync(world);
      }
    },
  });

  const selectMapOnMenu = (mapId: string): void => {
    selectedMapId = mapId;
    if (world.state.status === 'menu') {
      world.loadMap(getMapById(selectedMapId), false, 'solo');
      renderer.resetForWorld(world);
    }
  };

  const startSoloRun = (mapId: string = selectedMapId): void => {
    socket.disconnect();
    activeMode = 'solo';
    currentRoom = null;
    selectedMapId = mapId;
    spectateTargetId = null;
    blurActiveElement();
    audio.unlock();
    world.loadMap(getMapById(selectedMapId), true, 'solo');
    renderer.resetForWorld(world);
    input.resetAllInputs();
    hud.sync(world);
  };

  const returnToMenu = (): void => {
    if (activeMode === 'coop') {
      socket.send({ type: 'leave_room' });
      socket.disconnect();
    }
    activeMode = 'solo';
    currentRoom = null;
    spectateTargetId = null;
    netState.reset();
    world.loadMap(getMapById(selectedMapId), false, 'solo');
    renderer.resetForWorld(world);
    input.resetAllInputs();
    hud.setSelectedMap(selectedMapId);
    hud.sync(world);
  };

  const hud = new HudController(highScores, selectedMapId, {
    onSelectMap: selectMapOnMenu,
    onStartSolo: () => startSoloRun(selectedMapId),
    onCreateRoom: (nickname, mapId) => {
      audio.unlock();
      activeMode = 'coop';
      hud.setCoopStatus('Connecting to multiplayer server...', true);
      void socket
        .connect()
        .then(() => {
          socket.send({ type: 'create_room', nickname, mapId });
        })
        .catch((err: unknown) => {
          activeMode = 'solo';
          hud.setCoopStatus(err instanceof Error ? err.message : 'Connection failed', false);
        });
    },
    onJoinRoom: (code, nickname) => {
      audio.unlock();
      activeMode = 'coop';
      hud.setCoopStatus(`Joining room ${code}...`, true);
      void socket
        .connect()
        .then(() => {
          socket.send({ type: 'join_room', code, nickname });
        })
        .catch((err: unknown) => {
          activeMode = 'solo';
          hud.setCoopStatus(err instanceof Error ? err.message : 'Connection failed', false);
        });
    },
    onLobbySetReady: (ready) => socket.send({ type: 'set_ready', ready }),
    onLobbySetMap: (mapId) => socket.send({ type: 'set_map', mapId }),
    onLobbyStart: () => {
      audio.unlock();
      socket.send({ type: 'start_match' });
    },
    onLobbyLeave: returnToMenu,
    onResume: () => {
      blurActiveElement();
      audio.unlock();
      if (world.state.status === 'paused') {
        world.state.status = 'playing';
        input.resetAllInputs();
      }
    },
    onRestart: () => {
      if (activeMode === 'coop') {
        socket.send({ type: 'restart_match' });
      } else {
        startSoloRun(world.map.id);
      }
    },
    onReturnToLobby: () => {
      if (activeMode === 'coop') {
        socket.send({ type: 'return_to_lobby' });
      }
    },
    onReturnToMenu: returnToMenu,
    onToggleLighting: () => {
      audio.unlock();
      world.toggleLightingMode();
      hud.sync(world, spectateTargetId);
    },
    onVolumeChange: (vol) => audio.setVolume(vol),
    onToggleMute: () => {
      const next = !audio.isMuted();
      audio.setMuted(next);
      return next;
    },
  });

  const unlockOnce = (): void => {
    audio.unlock();
  };
  window.addEventListener('pointerdown', unlockOnce, { once: true });
  window.addEventListener('keydown', unlockOnce, { once: true });

  window.addEventListener('resize', () => {
    renderer.resize();
  });

  window.addEventListener('keydown', (e) => {
    if (document.activeElement instanceof HTMLInputElement) return;
    if (world.state.status === 'menu') {
      if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
        const idx = MAP_REGISTRY.findIndex((m) => m.id === selectedMapId);
        const dir = e.code === 'ArrowRight' ? 1 : -1;
        const nextIdx = (idx + dir + MAP_REGISTRY.length) % MAP_REGISTRY.length;
        const nextId = MAP_REGISTRY[nextIdx].id;
        hud.setSelectedMap(nextId);
        selectMapOnMenu(nextId);
      } else if (e.code === 'Enter' && activeMode === 'solo') {
        startSoloRun(selectedMapId);
      }
    } else if (e.code === 'Enter' && world.state.status === 'gameover' && activeMode === 'solo') {
      startSoloRun(world.map.id);
    }
  });

  let prevStatus = world.state.status;

  function cycleSpectateTarget(): void {
    const alive = world.getAlivePlayers();
    if (alive.length === 0) {
      spectateTargetId = null;
      return;
    }
    const idx = alive.findIndex((p) => p.id === spectateTargetId);
    spectateTargetId = alive[(idx + 1) % alive.length].id;
  }

  function resolveSpectateTarget(): string | null {
    const local = world.getPrimaryPlayer();
    if (local.lifeState !== 'spectating') {
      spectateTargetId = null;
      return null;
    }
    const alive = world.getAlivePlayers();
    if (alive.length === 0) return null;
    if (!spectateTargetId || !alive.some((p) => p.id === spectateTargetId)) {
      spectateTargetId = alive[0].id;
    }
    return spectateTargetId;
  }

  const engine = new GameEngine({
    fixedUpdate: (dt) => {
      const worldMouse = renderer.camera.screenToWorld(input.mouseScreenX, input.mouseScreenY);
      input.mouseWorldX = worldMouse.x;
      input.mouseWorldY = worldMouse.y;

      const snap = input.consumeSnapshot();

      // Pause / Tactical Menu toggle (Esc)
      if (snap.pauseJustPressed) {
        if (world.state.status === 'playing') {
          world.state.status = 'paused';
          input.resetAllInputs();
          return;
        } else if (world.state.status === 'paused') {
          world.state.status = 'playing';
          input.resetAllInputs();
          return;
        }
      }

      if (world.state.status !== 'playing') {
        if (world.state.status !== prevStatus) {
          input.resetAllInputs();
          prevStatus = world.state.status;
        }
        return;
      }

      prevStatus = world.state.status;

      // Personal Lighting Mode toggle [L] works identically in Solo & Co-op!
      if (snap.toggleLightingJustPressed) {
        world.toggleLightingMode();
      }

      const local = world.getPrimaryPlayer();
      if (local.lifeState === 'spectating') {
        if (snap.swapJustPressed || snap.fireJustPressed) {
          cycleSpectateTarget();
        }
      }

      // Compute clean aimAngle (supports both Mouse AND O/P full keyboard!)
      let aimAngle = local.angle;
      const turnDir = snap.turnDir ?? 0;
      if (snap.aimMode === 'keyboard' || turnDir !== 0) {
        if (turnDir !== 0) {
          aimAngle = normalizeAngle(local.angle + turnDir * PLAYER_KEYBOARD_TURN_SPEED * dt);
        }
      } else {
        aimAngle = Math.atan2(snap.mouseWorldY - local.y, snap.mouseWorldX - local.x);
      }

      const playerInput: PlayerInput = {
        seq: activeMode === 'coop' ? netState.nextInputSeq() : 0,
        moveX: snap.moveX,
        moveY: snap.moveY,
        aimAngle,
        fireHeld: snap.fireHeld,
        fireJustPressed: snap.fireJustPressed,
        reloadJustPressed: snap.reloadJustPressed,
        swapJustPressed: snap.swapJustPressed,
        meleeJustPressed: snap.meleeJustPressed,
        sprintHeld: snap.sprintHeld,
        interactHeld: snap.interactHeld,
        interactJustPressed: snap.interactJustPressed,
      };

      if (activeMode === 'solo') {
        world.fixedUpdateSolo(dt, playerInput);
      } else {
        // Co-op: local prediction + send inputs at 30Hz (or immediately on discrete press!)
        netState.predictLocalStep(world, playerInput, dt);
        netInputSendAccum += dt;
        const hasDiscrete =
          playerInput.fireJustPressed ||
          playerInput.reloadJustPressed ||
          playerInput.swapJustPressed ||
          playerInput.meleeJustPressed ||
          playerInput.interactJustPressed;

        if (hasDiscrete || netInputSendAccum >= 1 / SERVER_TICK_HZ) {
          netInputSendAccum = 0;
          socket.send({ type: 'input', input: playerInput });
        }
      }

      sounds.updateHeartbeat(
        dt,
        local.hp,
        local.maxHp,
        world.state.status === 'playing' && local.lifeState !== 'spectating'
      );
    },
    render: (alpha, frameDt) => {
      if (activeMode === 'coop' && (world.state.status === 'playing' || world.state.status === 'paused')) {
        netState.applyInterpolation(world, frameDt);
      }

      const specTarget = resolveSpectateTarget();
      const offset = activeMode === 'coop' ? netState.getLocalVisualOffset() : { x: 0, y: 0 };

      renderer.render(
        world,
        activeMode === 'coop' ? 1 : alpha,
        frameDt,
        input.mouseScreenX,
        input.mouseScreenY,
        input.aimMode,
        specTarget,
        offset.x,
        offset.y
      );
      hud.sync(world, specTarget);
    },
    onFpsSample: (fps) => {
      hud.setFps(fps);
    },
  });

  // Suppress unused warning while keeping room ref accessible for debugging
  void currentRoom;

  hud.sync(world);
  engine.start();
}

bootstrap();
