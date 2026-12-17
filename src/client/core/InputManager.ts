export type AimMode = 'mouse' | 'keyboard';

export interface InputSnapshot {
  moveX: number;
  moveY: number;
  mouseScreenX: number;
  mouseScreenY: number;
  mouseWorldX: number;
  mouseWorldY: number;
  aimMode?: AimMode;
  turnDir?: number; // -1 = O (left/CCW), +1 = P (right/CW)
  fireHeld: boolean;
  fireJustPressed: boolean;
  reloadJustPressed: boolean;
  swapJustPressed: boolean;
  meleeJustPressed: boolean;
  sprintHeld: boolean;
  interactHeld: boolean;
  interactJustPressed: boolean;
  pauseJustPressed: boolean;
  toggleLightingJustPressed: boolean;
}

export class InputManager {
  private keysDown = new Set<string>();
  private mouseFireHeld = false;
  private keyFireHeld = false;
  private fireQueued = false;
  private reloadQueued = false;
  private swapQueued = false;
  private meleeQueued = false;
  private interactQueued = false;
  private pauseQueued = false;
  private toggleLightingQueued = false;

  aimMode: AimMode = 'mouse';
  mouseScreenX = 0;
  mouseScreenY = 0;
  mouseWorldX = 0;
  mouseWorldY = 0;

  private canvas: HTMLCanvasElement;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.bind();
  }

  private bind(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    this.canvas.addEventListener('mousemove', this.onMouseMove);
    this.canvas.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    this.canvas.addEventListener('wheel', this.onWheel, { passive: false });
    this.canvas.addEventListener('contextmenu', this.onContextMenu);
  }

  destroy(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    this.canvas.removeEventListener('mousemove', this.onMouseMove);
    this.canvas.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mouseup', this.onMouseUp);
    this.canvas.removeEventListener('wheel', this.onWheel);
    this.canvas.removeEventListener('contextmenu', this.onContextMenu);
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
      return;
    }
    const code = e.code;
    const isRepeat = this.keysDown.has(code);
    this.keysDown.add(code);

    if (code === 'KeyO' || code === 'KeyP') {
      this.aimMode = 'keyboard';
    }

    if (code === 'Space') {
      this.keyFireHeld = true;
      if (!isRepeat) {
        this.fireQueued = true;
      }
    }

    if (!isRepeat) {
      if (code === 'KeyR') this.reloadQueued = true;
      if (code === 'KeyQ' || code === 'Digit1' || code === 'Digit2') this.swapQueued = true;
      if (code === 'KeyV') this.meleeQueued = true;
      if (code === 'KeyE' || code === 'KeyF') this.interactQueued = true;
      if (code === 'Escape') this.pauseQueued = true;
      if (code === 'KeyL') this.toggleLightingQueued = true;
    }

    if (
      code === 'Space' ||
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight'
    ) {
      e.preventDefault();
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keysDown.delete(e.code);
    if (e.code === 'Space') {
      this.keyFireHeld = false;
    }
  };

  private onBlur = (): void => {
    this.resetAllInputs();
  };

  private onMouseMove = (e: MouseEvent): void => {
    const rect = this.canvas.getBoundingClientRect();
    const nx = e.clientX - rect.left;
    const ny = e.clientY - rect.top;
    if (Math.hypot(nx - this.mouseScreenX, ny - this.mouseScreenY) > 3) {
      this.aimMode = 'mouse';
    }
    this.mouseScreenX = nx;
    this.mouseScreenY = ny;
  };

  private onMouseDown = (e: MouseEvent): void => {
    if (e.button === 0) {
      this.aimMode = 'mouse';
      this.mouseFireHeld = true;
      this.fireQueued = true;
    }
  };

  private onMouseUp = (e: MouseEvent): void => {
    if (e.button === 0) {
      this.mouseFireHeld = false;
    }
  };

  private onWheel = (e: WheelEvent): void => {
    if (Math.abs(e.deltaY) > 0) {
      this.swapQueued = true;
      e.preventDefault();
    }
  };

  private onContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  consumeSnapshot(): InputSnapshot {
    let moveX = 0;
    let moveY = 0;
    if (this.keysDown.has('KeyW') || this.keysDown.has('ArrowUp')) moveY -= 1;
    if (this.keysDown.has('KeyS') || this.keysDown.has('ArrowDown')) moveY += 1;
    if (this.keysDown.has('KeyA') || this.keysDown.has('ArrowLeft')) moveX -= 1;
    if (this.keysDown.has('KeyD') || this.keysDown.has('ArrowRight')) moveX += 1;

    if (moveX !== 0 && moveY !== 0) {
      const inv = 1 / Math.SQRT2;
      moveX *= inv;
      moveY *= inv;
    }

    let turnDir = 0;
    if (this.keysDown.has('KeyO')) turnDir -= 1;
    if (this.keysDown.has('KeyP')) turnDir += 1;

    const snap: InputSnapshot = {
      moveX,
      moveY,
      mouseScreenX: this.mouseScreenX,
      mouseScreenY: this.mouseScreenY,
      mouseWorldX: this.mouseWorldX,
      mouseWorldY: this.mouseWorldY,
      aimMode: this.aimMode,
      turnDir,
      fireHeld: this.mouseFireHeld || this.keyFireHeld,
      fireJustPressed: this.fireQueued,
      reloadJustPressed: this.reloadQueued,
      swapJustPressed: this.swapQueued,
      meleeJustPressed: this.meleeQueued,
      sprintHeld: this.keysDown.has('ShiftLeft') || this.keysDown.has('ShiftRight'),
      interactHeld: this.keysDown.has('KeyE') || this.keysDown.has('KeyF'),
      interactJustPressed: this.interactQueued,
      pauseJustPressed: this.pauseQueued,
      toggleLightingJustPressed: this.toggleLightingQueued,
    };

    this.clearQueued();
    return snap;
  }

  clearQueued(): void {
    this.fireQueued = false;
    this.reloadQueued = false;
    this.swapQueued = false;
    this.meleeQueued = false;
    this.interactQueued = false;
    this.pauseQueued = false;
    this.toggleLightingQueued = false;
  }

  resetAllInputs(): void {
    this.keysDown.clear();
    this.mouseFireHeld = false;
    this.keyFireHeld = false;
    this.clearQueued();
  }
}
