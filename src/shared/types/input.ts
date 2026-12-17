export interface PlayerInput {
  seq: number;
  moveX: number;
  moveY: number;
  aimAngle: number;
  fireHeld: boolean;
  fireJustPressed: boolean;
  reloadJustPressed: boolean;
  swapJustPressed: boolean;
  meleeJustPressed: boolean;
  sprintHeld: boolean;
  interactHeld: boolean;
  interactJustPressed: boolean;
}

export function createIdlePlayerInput(aimAngle = -Math.PI / 2): PlayerInput {
  return {
    seq: 0,
    moveX: 0,
    moveY: 0,
    aimAngle,
    fireHeld: false,
    fireJustPressed: false,
    reloadJustPressed: false,
    swapJustPressed: false,
    meleeJustPressed: false,
    sprintHeld: false,
    interactHeld: false,
    interactJustPressed: false,
  };
}
