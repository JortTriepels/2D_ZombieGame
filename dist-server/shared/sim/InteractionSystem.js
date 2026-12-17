import { BARRICADE_REPAIR_POINTS, BARRICADE_REPAIR_ROUND_CAP, BARRICADE_REPAIR_TIME, INTERACT_RANGE, PLAYER_BASE_HP, PLAYER_BASE_STAMINA, PLAYER_VITALITY_HP, REVIVE_BONUS_POINTS, REVIVE_DURATION, REVIVE_INVULN_DURATION, } from "../config/constants.js";
import { PERKS } from "../config/perks.js";
import { MYSTERY_BOX_POOL, createWeaponInstance, getWeaponConfig, getWeaponDisplayName, getWeaponStats, rollMysteryBoxWeapon, } from "../config/weapons.js";
import { dist } from "../core/Math2D.js";
import { createIdlePlayerInput } from "../types/input.js";
import { getActiveWeapon } from "./WeaponSystem.js";
export function updateInteractionSystem(world, dt, inputsByPlayer) {
    // Always tick timed machines once per tick
    updateMysteryBoxTimers(world, dt);
    updateUpgradeStationTimers(world, dt);
    const activeBarricadesBeingRepaired = new Set();
    const activeRevives = new Set();
    // Clear stale reviver links before checking current holds
    for (const p of world.state.players) {
        p.revivedByPlayerId = null;
    }
    for (let i = 0; i < world.state.players.length; i++) {
        const player = world.state.players[i];
        if (!player.connected || player.lifeState !== 'alive') {
            player.activePrompt = null;
            continue;
        }
        const input = inputsByPlayer.get(player.id) ?? createIdlePlayerInput(player.angle);
        const result = evaluatePlayerInteractions(world, player, dt, input);
        if (result.repairedBarricadeId) {
            activeBarricadesBeingRepaired.add(result.repairedBarricadeId);
        }
        if (result.revivedPlayerId) {
            activeRevives.add(result.revivedPlayerId);
        }
    }
    // Decay progress on untouched barricades & downed revives
    for (const b of world.map.barricades) {
        if (!activeBarricadesBeingRepaired.has(b.id) && b.repairProgress > 0) {
            b.repairProgress = Math.max(0, b.repairProgress - dt * 2.2);
        }
    }
    for (const p of world.state.players) {
        if (p.lifeState === 'downed' && !activeRevives.has(p.id) && p.reviveProgress > 0) {
            p.reviveProgress = Math.max(0, p.reviveProgress - dt * 1.5);
        }
    }
}
function evaluatePlayerInteractions(world, player, dt, input) {
    const candidates = [];
    // 0. Revive Downed Teammate (Highest Priority!)
    for (const other of world.state.players) {
        if (other.id === player.id || !other.connected || other.lifeState !== 'downed')
            continue;
        const d = dist(player.x, player.y, other.x, other.y);
        if (d <= INTERACT_RANGE + 6) {
            candidates.push({
                priority: 0,
                distance: d,
                reviveTargetId: other.id,
                prompt: {
                    kind: 'revive',
                    text: `Hold [E] to REVIVE ${other.name}`,
                    subtext: `Bleed out: ${Math.ceil(other.bleedOutTimer)}s (+${REVIVE_BONUS_POINTS} pts)`,
                    worldX: other.x,
                    worldY: other.y - 22,
                    progress: other.reviveProgress,
                    canAfford: true,
                    holdRequired: true,
                },
                onHold: (stepDt) => {
                    other.revivedByPlayerId = player.id;
                    other.reviveProgress += stepDt / REVIVE_DURATION;
                    if (other.reviveProgress >= 1) {
                        other.reviveProgress = 0;
                        other.revivedByPlayerId = null;
                        other.lifeState = 'alive';
                        other.hp = PLAYER_BASE_HP;
                        other.maxHp = PLAYER_BASE_HP;
                        other.bleedOutTimer = 0;
                        other.invulnTimer = REVIVE_INVULN_DURATION;
                        player.stats.revives++;
                        world.flowField.markDirty();
                        world.awardPoints(player.id, REVIVE_BONUS_POINTS, other.x, other.y - 18, true);
                        world.events.emit({
                            type: 'player_revived',
                            playerId: other.id,
                            reviverId: player.id,
                            playerName: other.name,
                            x: other.x,
                            y: other.y,
                        });
                    }
                },
            });
        }
    }
    // 1. Barricades (repair hold)
    for (let i = 0; i < world.map.barricades.length; i++) {
        const b = world.map.barricades[i];
        if (b.planks >= b.maxPlanks) {
            b.repairProgress = 0;
            continue;
        }
        const bx = world.map.tileCenterX(b.tileX);
        const by = world.map.tileCenterY(b.tileY);
        const d = dist(player.x, player.y, bx, by);
        if (d <= INTERACT_RANGE + 14) {
            const canEarn = player.roundRepairPointsEarned < BARRICADE_REPAIR_ROUND_CAP;
            candidates.push({
                priority: 1,
                distance: d,
                barricadeId: b.id,
                prompt: {
                    kind: 'barricade',
                    text: `Hold [E] to repair barricade (${b.planks}/${b.maxPlanks})`,
                    subtext: canEarn ? `+${BARRICADE_REPAIR_POINTS} pts` : 'Defense only (round cap)',
                    worldX: bx,
                    worldY: by - 16,
                    progress: b.repairProgress,
                    canAfford: true,
                    holdRequired: true,
                },
                onHold: (stepDt) => {
                    b.repairProgress += stepDt / BARRICADE_REPAIR_TIME;
                    if (b.repairProgress >= 1) {
                        b.repairProgress = 0;
                        b.planks = Math.min(b.maxPlanks, b.planks + 1);
                        let earned = false;
                        if (player.roundRepairPointsEarned < BARRICADE_REPAIR_ROUND_CAP) {
                            player.roundRepairPointsEarned += BARRICADE_REPAIR_POINTS;
                            world.awardPoints(player.id, BARRICADE_REPAIR_POINTS, bx, by - 12, false);
                            earned = true;
                        }
                        world.events.emit({
                            type: 'plank_repaired',
                            playerId: player.id,
                            x: bx,
                            y: by,
                            earnedPoints: earned,
                        });
                    }
                },
            });
        }
    }
    // 2. Closed Doors
    for (let i = 0; i < world.map.doors.length; i++) {
        const door = world.map.doors[i];
        if (door.isOpen)
            continue;
        const d = dist(player.x, player.y, door.promptX, door.promptY);
        if (d <= INTERACT_RANGE + 18) {
            const canAfford = player.points >= door.cost;
            candidates.push({
                priority: 1,
                distance: d,
                prompt: {
                    kind: 'door',
                    text: `Press [E] to open ${door.label}`,
                    subtext: `Cost: ${door.cost} pts`,
                    worldX: door.promptX,
                    worldY: door.promptY - 16,
                    canAfford,
                    holdRequired: false,
                },
                onPress: () => {
                    if (door.isOpen)
                        return;
                    if (!world.spendPoints(player.id, door.cost))
                        return;
                    world.map.openDoor(door);
                    world.state.unlockedZones.add(door.zoneA);
                    world.state.unlockedZones.add(door.zoneB);
                    player.stats.doorsOpened++;
                    world.flowField.markDirty();
                    world.events.emit({
                        type: 'door_opened',
                        playerId: player.id,
                        x: door.promptX,
                        y: door.promptY,
                        label: door.label,
                        zones: [door.zoneA, door.zoneB],
                    });
                },
            });
        }
    }
    // 3. Power Switch
    const ps = world.map.powerSwitch;
    if (!world.state.powerOn) {
        const d = dist(player.x, player.y, ps.x, ps.y);
        if (d <= INTERACT_RANGE) {
            candidates.push({
                priority: 1,
                distance: d,
                prompt: {
                    kind: 'power_switch',
                    text: 'Press [E] to activate MAIN POWER',
                    subtext: 'Unlocks Full Lighting, Perks & Upgrade Station',
                    worldX: ps.x,
                    worldY: ps.y - 20,
                    canAfford: true,
                    holdRequired: false,
                },
                onPress: () => {
                    if (world.state.powerOn)
                        return;
                    world.state.powerOn = true;
                    world.state.lightingUnlocked = true;
                    world.state.lightingMode = 'full';
                    world.state.powerFlickerTimer = 1.05;
                    world.setAnnouncement('POWER RESTORED', 'FULL LIGHTING UNLOCKED — PRESS [L] TO TOGGLE', '#7dffab', 3.6);
                    world.events.emit({
                        type: 'power_switched_on',
                        playerId: player.id,
                        x: ps.x,
                        y: ps.y,
                    });
                },
            });
        }
    }
    // 4. Wall Buys
    for (let i = 0; i < world.map.wallBuys.length; i++) {
        const wb = world.map.wallBuys[i];
        const d = dist(player.x, player.y, wb.x, wb.y);
        if (d <= INTERACT_RANGE) {
            const cfg = getWeaponConfig(wb.weaponId);
            const owned = findOwnedWeapon(player, wb.weaponId);
            if (owned) {
                const stats = getWeaponStats(owned);
                const ammoCost = owned.upgraded ? wb.upgradedAmmoCost : wb.ammoCost;
                const needsAmmo = owned.reserveAmmo < stats.maxReserve || owned.magAmmo < stats.magSize;
                candidates.push({
                    priority: 1,
                    distance: d,
                    prompt: {
                        kind: 'wall_buy',
                        text: needsAmmo
                            ? `Press [E] to refill ${getWeaponDisplayName(owned)} Ammo`
                            : `${getWeaponDisplayName(owned)} Ammo Full`,
                        subtext: needsAmmo ? `Cost: ${ammoCost} pts` : undefined,
                        worldX: wb.x,
                        worldY: wb.y - 20,
                        canAfford: needsAmmo && player.points >= ammoCost,
                        holdRequired: false,
                    },
                    onPress: () => {
                        if (!needsAmmo)
                            return;
                        if (!world.spendPoints(player.id, ammoCost))
                            return;
                        owned.magAmmo = stats.magSize;
                        owned.reserveAmmo = stats.maxReserve;
                        world.events.emit({ type: 'weapon_reload_done', playerId: player.id });
                    },
                });
            }
            else {
                const canAfford = player.points >= wb.cost;
                candidates.push({
                    priority: 1,
                    distance: d,
                    prompt: {
                        kind: 'wall_buy',
                        text: `Press [E] to buy ${cfg.name}`,
                        subtext: `Cost: ${wb.cost} pts`,
                        worldX: wb.x,
                        worldY: wb.y - 20,
                        canAfford,
                        holdRequired: false,
                    },
                    onPress: () => {
                        if (!world.spendPoints(player.id, wb.cost))
                            return;
                        equipOrGiveWeapon(world, player, createWeaponInstance(wb.weaponId, false));
                    },
                });
            }
        }
    }
    // 5. Mystery Box (guarded by activeUserId so teammates can't steal rolls)
    const mb = world.map.mysteryBox;
    const mbDist = dist(player.x, player.y, mb.x, mb.y);
    if (mbDist <= INTERACT_RANGE + 10) {
        if (mb.phase === 'idle') {
            const canAfford = player.points >= mb.cost;
            candidates.push({
                priority: 1,
                distance: mbDist,
                prompt: {
                    kind: 'mystery_box',
                    text: 'Press [E] to roll MYSTERY BOX',
                    subtext: `Cost: ${mb.cost} pts`,
                    worldX: mb.x,
                    worldY: mb.y - 26,
                    canAfford,
                    holdRequired: false,
                },
                onPress: () => {
                    if (mb.phase !== 'idle')
                        return;
                    if (!world.spendPoints(player.id, mb.cost))
                        return;
                    const ownedIds = new Set();
                    for (const w of player.weapons) {
                        if (w)
                            ownedIds.add(w.configId);
                    }
                    const rolled = rollMysteryBoxWeapon(ownedIds);
                    mb.phase = 'rolling';
                    mb.activeUserId = player.id;
                    mb.timer = 2.6;
                    mb.cycleAccum = 0;
                    mb.rolledWeaponId = rolled.id;
                    mb.displayWeaponId = MYSTERY_BOX_POOL[0].id;
                    world.events.emit({
                        type: 'mystery_box_rolled',
                        playerId: player.id,
                        x: mb.x,
                        y: mb.y,
                    });
                },
            });
        }
        else if (mb.phase === 'rolling') {
            const ownerName = mb.activeUserId ? (world.getPlayer(mb.activeUserId)?.name ?? 'Teammate') : '';
            candidates.push({
                priority: 1,
                distance: mbDist,
                prompt: {
                    kind: 'mystery_box',
                    text: mb.activeUserId === player.id
                        ? 'Mystery Box rolling...'
                        : `Mystery Box in use by ${ownerName}...`,
                    worldX: mb.x,
                    worldY: mb.y - 26,
                    canAfford: true,
                    holdRequired: false,
                },
            });
        }
        else if (mb.phase === 'ready' && mb.rolledWeaponId) {
            const cfg = getWeaponConfig(mb.rolledWeaponId);
            const isOwner = mb.activeUserId === null || mb.activeUserId === player.id;
            const ownerName = mb.activeUserId ? (world.getPlayer(mb.activeUserId)?.name ?? 'Teammate') : '';
            candidates.push({
                priority: 1,
                distance: mbDist,
                prompt: {
                    kind: 'mystery_box',
                    text: isOwner
                        ? `Press [E] to take ${cfg.name}`
                        : `Reserved for ${ownerName} (${cfg.name})`,
                    subtext: `Expires in ${Math.ceil(mb.timer)}s`,
                    worldX: mb.x,
                    worldY: mb.y - 26,
                    canAfford: isOwner,
                    holdRequired: false,
                },
                onPress: () => {
                    if (!isOwner || !mb.rolledWeaponId)
                        return;
                    const wCfg = getWeaponConfig(mb.rolledWeaponId);
                    equipOrGiveWeapon(world, player, createWeaponInstance(mb.rolledWeaponId, false));
                    mb.phase = 'idle';
                    mb.activeUserId = null;
                    mb.rolledWeaponId = null;
                    mb.displayWeaponId = null;
                    mb.timer = 0;
                    world.events.emit({
                        type: 'mystery_box_claimed',
                        playerId: player.id,
                        x: mb.x,
                        y: mb.y,
                        weaponName: wCfg.name,
                    });
                },
            });
        }
    }
    // 6. Perk Machines
    for (let i = 0; i < world.map.perkMachines.length; i++) {
        const pm = world.map.perkMachines[i];
        const d = dist(player.x, player.y, pm.x, pm.y);
        if (d <= INTERACT_RANGE) {
            const perk = PERKS[pm.perkId];
            const alreadyOwned = player.perks.has(pm.perkId);
            const powerMissing = pm.requiresPower && !world.state.powerOn;
            let text = `Press [E] to buy ${perk.name}`;
            let subtext = `Cost: ${pm.cost} pts — ${perk.description}`;
            let canAfford = player.points >= pm.cost;
            if (powerMissing) {
                text = `${perk.name} (NO POWER)`;
                subtext = `Activate Power Switch in ${world.map.powerRoomLabel} first`;
                canAfford = false;
            }
            else if (alreadyOwned) {
                text = `${perk.name} Active`;
                subtext = perk.description;
                canAfford = false;
            }
            candidates.push({
                priority: 1,
                distance: d,
                prompt: {
                    kind: 'perk_machine',
                    text,
                    subtext,
                    worldX: pm.x,
                    worldY: pm.y - 22,
                    canAfford,
                    holdRequired: false,
                },
                onPress: () => {
                    if (powerMissing || alreadyOwned)
                        return;
                    if (!world.spendPoints(player.id, pm.cost))
                        return;
                    player.perks.add(pm.perkId);
                    if (pm.perkId === 'vitality') {
                        player.maxHp = PLAYER_VITALITY_HP;
                        player.hp = PLAYER_VITALITY_HP;
                    }
                    else if (pm.perkId === 'stride') {
                        player.maxStamina = PLAYER_BASE_STAMINA * 2;
                        player.stamina = player.maxStamina;
                    }
                    if (player.id === world.state.localPlayerId) {
                        world.setAnnouncement(perk.name.toUpperCase(), perk.description.toUpperCase(), perk.glowColor, 2.2);
                    }
                    world.events.emit({
                        type: 'perk_purchased',
                        playerId: player.id,
                        perkId: pm.perkId,
                        x: pm.x,
                        y: pm.y,
                    });
                },
            });
        }
    }
    // 7. Upgrade Station (Pack-a-Punch, guarded by activeUserId)
    const us = world.map.upgradeStation;
    const usDist = dist(player.x, player.y, us.x, us.y);
    if (usDist <= INTERACT_RANGE + 10) {
        const powerMissing = us.requiresPower && !world.state.powerOn;
        const activeWeapon = getActiveWeapon(player);
        if (powerMissing) {
            candidates.push({
                priority: 1,
                distance: usDist,
                prompt: {
                    kind: 'upgrade_station',
                    text: 'UPGRADE STATION (NO POWER)',
                    subtext: `Activate Power Switch in ${world.map.powerRoomLabel} first`,
                    worldX: us.x,
                    worldY: us.y - 26,
                    canAfford: false,
                    holdRequired: false,
                },
            });
        }
        else if (us.phase === 'idle') {
            const alreadyUpgraded = activeWeapon.upgraded;
            const canAfford = !alreadyUpgraded && player.points >= us.cost;
            const cfg = getWeaponConfig(activeWeapon.configId);
            candidates.push({
                priority: 1,
                distance: usDist,
                prompt: {
                    kind: 'upgrade_station',
                    text: alreadyUpgraded
                        ? `${cfg.upgradedName} Already Upgraded`
                        : `Press [E] to UPGRADE ${cfg.name}`,
                    subtext: alreadyUpgraded
                        ? 'Swap weapons to upgrade another gun'
                        : `Cost: ${us.cost} pts -> ${cfg.upgradedName}`,
                    worldX: us.x,
                    worldY: us.y - 26,
                    canAfford,
                    holdRequired: false,
                },
                onPress: () => {
                    if (alreadyUpgraded || us.phase !== 'idle')
                        return;
                    if (!world.spendPoints(player.id, us.cost))
                        return;
                    const upgradedInst = createWeaponInstance(activeWeapon.configId, true);
                    us.storedWeapon = upgradedInst;
                    us.activeUserId = player.id;
                    us.phase = 'upgrading';
                    us.timer = 2.0;
                    if (player.weapons[1] !== null) {
                        player.weapons[player.activeSlot] = null;
                        if (player.activeSlot === 0) {
                            player.weapons[0] = player.weapons[1];
                            player.weapons[1] = null;
                        }
                        player.activeSlot = 0;
                        player.reloadTimer = 0;
                        player.burstRemaining = 0;
                    }
                },
            });
        }
        else if (us.phase === 'upgrading') {
            const ownerName = us.activeUserId ? (world.getPlayer(us.activeUserId)?.name ?? 'Teammate') : '';
            candidates.push({
                priority: 1,
                distance: usDist,
                prompt: {
                    kind: 'upgrade_station',
                    text: us.activeUserId === player.id
                        ? 'Upgrading weapon...'
                        : `In use by ${ownerName}...`,
                    worldX: us.x,
                    worldY: us.y - 26,
                    progress: 1 - us.timer / 2.0,
                    canAfford: true,
                    holdRequired: false,
                },
            });
        }
        else if (us.phase === 'ready' && us.storedWeapon) {
            const isOwner = us.activeUserId === null || us.activeUserId === player.id;
            const ownerName = us.activeUserId ? (world.getPlayer(us.activeUserId)?.name ?? 'Teammate') : '';
            const name = getWeaponDisplayName(us.storedWeapon);
            candidates.push({
                priority: 1,
                distance: usDist,
                prompt: {
                    kind: 'upgrade_station',
                    text: isOwner ? `Press [E] to claim ${name}` : `Reserved for ${ownerName} (${name})`,
                    subtext: `Auto-returns in ${Math.ceil(us.timer)}s`,
                    worldX: us.x,
                    worldY: us.y - 26,
                    canAfford: isOwner,
                    holdRequired: false,
                },
                onPress: () => {
                    if (!isOwner)
                        return;
                    claimUpgradedWeapon(world, player);
                },
            });
        }
    }
    if (candidates.length === 0) {
        player.activePrompt = null;
        return {};
    }
    candidates.sort((a, b) => a.priority - b.priority || a.distance - b.distance);
    const best = candidates[0];
    player.activePrompt = best.prompt;
    if (best.onHold) {
        if (input.interactHeld) {
            best.onHold(dt);
            return {
                repairedBarricadeId: best.barricadeId,
                revivedPlayerId: best.reviveTargetId,
            };
        }
    }
    else if (best.onPress && input.interactJustPressed) {
        best.onPress();
    }
    return {};
}
function updateMysteryBoxTimers(world, dt) {
    const mb = world.map.mysteryBox;
    if (mb.phase === 'rolling') {
        mb.timer -= dt;
        mb.cycleAccum += dt;
        if (mb.cycleAccum >= 0.11) {
            mb.cycleAccum = 0;
            const idx = Math.floor(Math.random() * MYSTERY_BOX_POOL.length);
            mb.displayWeaponId = MYSTERY_BOX_POOL[idx].id;
        }
        if (mb.timer <= 0) {
            mb.phase = 'ready';
            mb.timer = 9.0;
            mb.displayWeaponId = mb.rolledWeaponId;
        }
    }
    else if (mb.phase === 'ready') {
        mb.timer -= dt;
        if (mb.timer <= 0) {
            mb.phase = 'idle';
            mb.activeUserId = null;
            mb.rolledWeaponId = null;
            mb.displayWeaponId = null;
            mb.timer = 0;
        }
    }
}
function updateUpgradeStationTimers(world, dt) {
    const us = world.map.upgradeStation;
    if (us.phase === 'upgrading') {
        us.timer -= dt;
        if (us.timer <= 0) {
            us.phase = 'ready';
            us.timer = 12.0;
        }
    }
    else if (us.phase === 'ready') {
        us.timer -= dt;
        if (us.timer <= 0) {
            const owner = us.activeUserId ? world.getPlayer(us.activeUserId) : world.getPrimaryPlayer();
            if (owner) {
                claimUpgradedWeapon(world, owner);
            }
            else {
                us.storedWeapon = null;
                us.activeUserId = null;
                us.phase = 'idle';
                us.timer = 0;
            }
        }
    }
}
function claimUpgradedWeapon(world, player) {
    const us = world.map.upgradeStation;
    if (!us.storedWeapon)
        return;
    const upgraded = us.storedWeapon;
    const name = getWeaponDisplayName(upgraded);
    equipOrGiveWeapon(world, player, upgraded);
    us.storedWeapon = null;
    us.activeUserId = null;
    us.phase = 'idle';
    us.timer = 0;
    if (player.id === world.state.localPlayerId) {
        world.setAnnouncement('WEAPON UPGRADED', name.toUpperCase(), '#e85cff', 2.4);
    }
    world.events.emit({
        type: 'weapon_upgraded',
        playerId: player.id,
        x: us.x,
        y: us.y,
        weaponName: name,
    });
}
function findOwnedWeapon(player, weaponId) {
    for (const w of player.weapons) {
        if (w && w.configId === weaponId)
            return w;
    }
    return null;
}
function equipOrGiveWeapon(world, player, weapon) {
    for (let i = 0; i < 2; i++) {
        if (player.weapons[i]?.configId === weapon.configId) {
            player.weapons[i] = weapon;
            player.activeSlot = i;
            player.reloadTimer = 0;
            player.burstRemaining = 0;
            world.events.emit({ type: 'weapon_swapped', playerId: player.id });
            return;
        }
    }
    if (player.weapons[1] === null) {
        player.weapons[1] = weapon;
        player.activeSlot = 1;
    }
    else {
        player.weapons[player.activeSlot] = weapon;
    }
    player.reloadTimer = 0;
    player.burstRemaining = 0;
    world.events.emit({ type: 'weapon_swapped', playerId: player.id });
}
//# sourceMappingURL=InteractionSystem.js.map