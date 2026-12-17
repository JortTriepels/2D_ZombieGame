export const ZOMBIE_STATES = [
    'SPAWN_EXTERIOR',
    'APPROACH_WINDOW',
    'TEAR_BARRICADE',
    'ENTER_WINDOW',
    'CHASE_FLOW',
    'ATTACK_MELEE',
];
export const ZOMBIE_ARCHETYPES = ['walker', 'jogger', 'sprinter'];
export function encodeZombieState(state) {
    const idx = ZOMBIE_STATES.indexOf(state);
    return idx >= 0 ? idx : 4;
}
export function decodeZombieState(code) {
    return ZOMBIE_STATES[code] ?? 'CHASE_FLOW';
}
export function encodeZombieArchetype(arch) {
    const idx = ZOMBIE_ARCHETYPES.indexOf(arch);
    return idx >= 0 ? idx : 0;
}
export function decodeZombieArchetype(code) {
    return ZOMBIE_ARCHETYPES[code] ?? 'walker';
}
export function serializeWorldSnapshot(world, serverTime) {
    const s = world.state;
    const openDoorIds = [];
    for (const d of world.map.doors) {
        if (d.isOpen)
            openDoorIds.push(d.id);
    }
    const barricadePlanks = world.map.barricades.map((b) => b.planks);
    const players = s.players
        .filter((p) => p.connected)
        .map((p) => ({
        id: p.id,
        name: p.name,
        color: p.color,
        isHost: p.isHost,
        x: Math.round(p.x * 10) / 10,
        y: Math.round(p.y * 10) / 10,
        angle: Math.round(p.angle * 1000) / 1000,
        hp: Math.round(p.hp),
        maxHp: p.maxHp,
        stamina: Math.round(p.stamina),
        maxStamina: p.maxStamina,
        lifeState: p.lifeState,
        bleedOutTimer: Math.round(p.bleedOutTimer * 10) / 10,
        reviveProgress: Math.round(p.reviveProgress * 100) / 100,
        points: p.points,
        activeSlot: p.activeSlot,
        weapons: [
            { ...p.weapons[0] },
            p.weapons[1] ? { ...p.weapons[1] } : null,
        ],
        reloadRatio: p.reloadTimer > 0 && p.reloadDuration > 0
            ? Math.round((1 - p.reloadTimer / p.reloadDuration) * 100) / 100
            : 0,
        meleeAnimTimer: Math.round(p.meleeAnimTimer * 100) / 100,
        perks: Array.from(p.perks),
        lastAckSeq: p.lastAckSeq,
        prompt: p.activePrompt ? { ...p.activePrompt } : null,
        stats: { ...p.stats },
    }));
    const zombies = [];
    for (let i = 0; i < s.zombies.length; i++) {
        const z = s.zombies[i];
        if (!z.active)
            continue;
        zombies.push([
            z.id,
            Math.round(z.x),
            Math.round(z.y),
            Math.round((z.angle * 180) / Math.PI),
            Math.max(0, Math.round(z.hp)),
            Math.round(z.maxHp),
            encodeZombieState(z.state),
            encodeZombieArchetype(z.archetype),
            z.hitFlashTimer > 0 ? 1 : 0,
        ]);
    }
    return {
        tick: s.tick,
        serverTime,
        elapsedSeconds: Math.round(s.elapsedSeconds * 10) / 10,
        powerOn: s.powerOn,
        powerFlickerTimer: Math.round(s.powerFlickerTimer * 100) / 100,
        nukeFlashTimer: Math.round(s.nukeFlashTimer * 100) / 100,
        round: {
            number: s.round.number,
            phase: s.round.phase,
            remaining: s.round.remainingToSpawn + s.round.aliveCount,
        },
        activePowerUps: {
            insta_kill: Math.round(s.activePowerUps.insta_kill * 10) / 10,
            double_points: Math.round(s.activePowerUps.double_points * 10) / 10,
        },
        openDoorIds,
        barricadePlanks,
        mysteryBox: {
            phase: world.map.mysteryBox.phase,
            displayWeaponId: world.map.mysteryBox.displayWeaponId,
            timer: Math.round(world.map.mysteryBox.timer * 10) / 10,
            activeUserId: world.map.mysteryBox.activeUserId,
        },
        upgradeStation: {
            phase: world.map.upgradeStation.phase,
            timer: Math.round(world.map.upgradeStation.timer * 10) / 10,
            activeUserId: world.map.upgradeStation.activeUserId,
        },
        powerUpDrops: s.powerUpDrops.map((d) => ({
            id: d.id,
            type: d.type,
            x: Math.round(d.x),
            y: Math.round(d.y),
            life: Math.round(d.life * 10) / 10,
        })),
        players,
        zombies,
    };
}
export function sanitizeNickname(raw) {
    if (typeof raw !== 'string')
        return 'Survivor';
    const cleaned = raw.trim().replace(/[^\w\s-]/g, '').slice(0, 16);
    return cleaned.length > 0 ? cleaned : 'Survivor';
}
export function parseClientMessage(raw) {
    try {
        const data = JSON.parse(raw);
        if (!data || typeof data !== 'object' || typeof data.type !== 'string')
            return null;
        switch (data.type) {
            case 'create_room':
                return {
                    type: 'create_room',
                    nickname: sanitizeNickname(data.nickname),
                    mapId: typeof data.mapId === 'string' ? data.mapId : 'facility',
                };
            case 'join_room':
                return {
                    type: 'join_room',
                    code: typeof data.code === 'string' ? data.code.trim().toUpperCase().slice(0, 6) : '',
                    nickname: sanitizeNickname(data.nickname),
                };
            case 'leave_room':
            case 'start_match':
            case 'restart_match':
            case 'return_to_lobby':
                return { type: data.type };
            case 'set_ready':
                return { type: 'set_ready', ready: Boolean(data.ready) };
            case 'set_map':
                return { type: 'set_map', mapId: typeof data.mapId === 'string' ? data.mapId : 'facility' };
            case 'ping':
                return {
                    type: 'ping',
                    clientTime: typeof data.clientTime === 'number' ? data.clientTime : Date.now(),
                };
            case 'input': {
                const inp = data.input;
                if (!inp || typeof inp !== 'object')
                    return null;
                return {
                    type: 'input',
                    input: {
                        seq: Number(inp.seq) || 0,
                        moveX: Number(inp.moveX) || 0,
                        moveY: Number(inp.moveY) || 0,
                        aimAngle: Number(inp.aimAngle) || 0,
                        fireHeld: Boolean(inp.fireHeld),
                        fireJustPressed: Boolean(inp.fireJustPressed),
                        reloadJustPressed: Boolean(inp.reloadJustPressed),
                        swapJustPressed: Boolean(inp.swapJustPressed),
                        meleeJustPressed: Boolean(inp.meleeJustPressed),
                        sprintHeld: Boolean(inp.sprintHeld),
                        interactHeld: Boolean(inp.interactHeld),
                        interactJustPressed: Boolean(inp.interactJustPressed),
                    },
                };
            }
            default:
                return null;
        }
    }
    catch {
        return null;
    }
}
//# sourceMappingURL=protocol.js.map