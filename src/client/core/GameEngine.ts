import { FIXED_DT, MAX_FRAME_DT } from '../../shared/config/constants.ts';

export interface EngineHooks {
  fixedUpdate: (dt: number) => void;
  render: (alpha: number, frameDt: number) => void;
  onFpsSample?: (fps: number) => void;
}

export class GameEngine {
  private hooks: EngineHooks;
  private rafId: number | null = null;
  private lastTimestamp = 0;
  private accumulator = 0;
  private running = false;

  private fpsFrames = 0;
  private fpsTimer = 0;

  constructor(hooks: EngineHooks) {
    this.hooks = hooks;
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.lastTimestamp = performance.now();
    this.accumulator = 0;
    this.rafId = requestAnimationFrame(this.loop);
  }

  stop(): void {
    this.running = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private loop = (timestamp: number): void => {
    if (!this.running) return;

    let frameDt = (timestamp - this.lastTimestamp) / 1000;
    this.lastTimestamp = timestamp;
    if (frameDt < 0) frameDt = 0;
    if (frameDt > MAX_FRAME_DT) frameDt = MAX_FRAME_DT;

    this.accumulator += frameDt;
    while (this.accumulator >= FIXED_DT) {
      this.hooks.fixedUpdate(FIXED_DT);
      this.accumulator -= FIXED_DT;
    }

    const alpha = this.accumulator / FIXED_DT;
    this.hooks.render(alpha, frameDt);

    this.fpsFrames++;
    this.fpsTimer += frameDt;
    if (this.fpsTimer >= 0.5) {
      const fps = Math.round(this.fpsFrames / this.fpsTimer);
      this.hooks.onFpsSample?.(fps);
      this.fpsFrames = 0;
      this.fpsTimer = 0;
    }

    this.rafId = requestAnimationFrame(this.loop);
  };
}
