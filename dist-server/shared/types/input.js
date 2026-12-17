export function createIdlePlayerInput(aimAngle = -Math.PI / 2) {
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
//# sourceMappingURL=input.js.map