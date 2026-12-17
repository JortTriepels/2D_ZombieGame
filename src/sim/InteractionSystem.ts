import {
  BARRICADE_REPAIR_POINTS,
  BARRICADE_REPAIR_ROUND_CAP,
  BARRICADE_REPAIR_TIME,
  INTERACT_RANGE,
  PLAYER_BASE_STAMINA,
  PLAYER_VITALITY_HP,
} from '../config/constants.ts';
import { PERKS } from '../config/perks.ts';
import {
  MYSTERY_BOX_POOL,
  createWeaponInstance,
  getWeaponConfig,
  getWeaponDisplayName,
  getWeaponStats,
  rollMysteryBoxWeapon,
} from '../config/weapons.ts';
import type { InputSnapshot } from '../core/InputManager.ts';
import { dist } from '../core/Math2D.ts';
import type { InteractPrompt } from '../types/state.ts';
import type { WeaponInstance } from '../types/weapons.ts';
import type { GameWorld } from './GameWorld.ts';
import { getActiveWeapon } from './WeaponSystem.ts';

interface CandidateInteractable {
  distance: number;
  prompt: InteractPrompt;
  onPress?: () => void;
  onHold?: (dt: number) => void;
  barricadeId?: string;
}

export function updateInteractionSystem(
  world: GameWorld,
  dt: number,
  input: InputSnapshot
): void {
  // Always tick timed machines (Mystery Box roulette, Pack-a-Punch charge)
  updateMysteryBoxTimers(world, dt);
  updateUpgradeStationTimers(world, dt);

  const player = world.state.player;
  const candidates: CandidateInteractable[] = [];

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
      const canEarn = world.state.roundRepairPointsEarned < BARRICADE_REPAIR_ROUND_CAP;
      candidates.push({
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
        onHold: (stepDt: number) => {
          b.repairProgress += stepDt / BARRICADE_REPAIR_TIME;
          if (b.repairProgress >= 1) {
            b.repairProgress = 0;
            b.planks = Math.min(b.maxPlanks, b.planks + 1);
            let earned = false;
            if (world.state.roundRepairPointsEarned < BARRICADE_REPAIR_ROUND_CAP) {
              world.state.roundRepairPointsEarned += BARRICADE_REPAIR_POINTS;
              world.awardPoints(BARRICADE_REPAIR_POINTS, bx, by - 12, false);
              earned = true;
            }
            world.events.emit({ type: 'plank_repaired', x: bx, y: by, earnedPoints: earned });
          }
        },
      });
    } else if (b.repairProgress > 0) {
      b.repairProgress = Math.max(0, b.repairProgress - dt * 2.2);
    }
  }

  // 2. Closed Doors
  for (let i = 0; i < world.map.doors.length; i++) {
    const door = world.map.doors[i];
    if (door.isOpen) continue;
    const d = dist(player.x, player.y, door.promptX, door.promptY);
    if (d <= INTERACT_RANGE + 18) {
      const canAfford = world.state.points >= door.cost;
      candidates.push({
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
          if (!world.spendPoints(door.cost)) return;
          world.map.openDoor(door);
          world.state.unlockedZones.add(door.zoneA);
          world.state.unlockedZones.add(door.zoneB);
          world.state.stats.doorsOpened++;
          world.flowField.markDirty();
          world.events.emit({
            type: 'door_opened',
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
          world.state.powerOn = true;
          world.state.lightingUnlocked = true;
          world.state.lightingMode = 'full';
          world.state.powerFlickerTimer = 1.05;
          world.setAnnouncement(
            'POWER RESTORED',
            'FULL LIGHTING UNLOCKED — PRESS [L] TO TOGGLE',
            '#7dffab',
            3.6
          );
          world.events.emit({ type: 'power_switched_on', x: ps.x, y: ps.y });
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
      const owned = findOwnedWeapon(world, wb.weaponId);
      if (owned) {
        const stats = getWeaponStats(owned);
        const ammoCost = owned.upgraded ? wb.upgradedAmmoCost : wb.ammoCost;
        const needsAmmo = owned.reserveAmmo < stats.maxReserve || owned.magAmmo < stats.magSize;
        candidates.push({
          distance: d,
          prompt: {
            kind: 'wall_buy',
            text: needsAmmo
              ? `Press [E] to refill ${getWeaponDisplayName(owned)} Ammo`
              : `${getWeaponDisplayName(owned)} Ammo Full`,
            subtext: needsAmmo ? `Cost: ${ammoCost} pts` : undefined,
            worldX: wb.x,
            worldY: wb.y - 20,
            canAfford: needsAmmo && world.state.points >= ammoCost,
            holdRequired: false,
          },
          onPress: () => {
            if (!needsAmmo) return;
            if (!world.spendPoints(ammoCost)) return;
            owned.magAmmo = stats.magSize;
            owned.reserveAmmo = stats.maxReserve;
            world.events.emit({ type: 'weapon_reload_done' });
          },
        });
      } else {
        const canAfford = world.state.points >= wb.cost;
        candidates.push({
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
            if (!world.spendPoints(wb.cost)) return;
            equipOrGiveWeapon(world, createWeaponInstance(wb.weaponId, false));
          },
        });
      }
    }
  }

  // 5. Mystery Box
  const mb = world.map.mysteryBox;
  const mbDist = dist(player.x, player.y, mb.x, mb.y);
  if (mbDist <= INTERACT_RANGE + 10) {
    if (mb.phase === 'idle') {
      const canAfford = world.state.points >= mb.cost;
      candidates.push({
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
          if (!world.spendPoints(mb.cost)) return;
          const ownedIds = new Set<string>();
          for (const w of player.weapons) {
            if (w) ownedIds.add(w.configId);
          }
          const rolled = rollMysteryBoxWeapon(ownedIds);
          mb.phase = 'rolling';
          mb.timer = 2.6;
          mb.cycleAccum = 0;
          mb.rolledWeaponId = rolled.id;
          mb.displayWeaponId = MYSTERY_BOX_POOL[0].id;
          world.events.emit({ type: 'mystery_box_rolled', x: mb.x, y: mb.y });
        },
      });
    } else if (mb.phase === 'rolling') {
      candidates.push({
        distance: mbDist,
        prompt: {
          kind: 'mystery_box',
          text: 'Mystery Box rolling...',
          worldX: mb.x,
          worldY: mb.y - 26,
          canAfford: true,
          holdRequired: false,
        },
      });
    } else if (mb.phase === 'ready' && mb.rolledWeaponId) {
      const cfg = getWeaponConfig(mb.rolledWeaponId);
      candidates.push({
        distance: mbDist,
        prompt: {
          kind: 'mystery_box',
          text: `Press [E] to take ${cfg.name}`,
          subtext: `Expires in ${Math.ceil(mb.timer)}s`,
          worldX: mb.x,
          worldY: mb.y - 26,
          canAfford: true,
          holdRequired: false,
        },
        onPress: () => {
          if (!mb.rolledWeaponId) return;
          const wCfg = getWeaponConfig(mb.rolledWeaponId);
          equipOrGiveWeapon(world, createWeaponInstance(mb.rolledWeaponId, false));
          mb.phase = 'idle';
          mb.rolledWeaponId = null;
          mb.displayWeaponId = null;
          mb.timer = 0;
          world.events.emit({
            type: 'mystery_box_claimed',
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
      let subtext: string | undefined = `Cost: ${pm.cost} pts — ${perk.description}`;
      let canAfford = world.state.points >= pm.cost;

      if (powerMissing) {
        text = `${perk.name} (NO POWER)`;
        subtext = `Activate Power Switch in ${world.map.powerRoomLabel} first`;
        canAfford = false;
      } else if (alreadyOwned) {
        text = `${perk.name} Active`;
        subtext = perk.description;
        canAfford = false;
      }

      candidates.push({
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
          if (powerMissing || alreadyOwned) return;
          if (!world.spendPoints(pm.cost)) return;
          player.perks.add(pm.perkId);
          if (pm.perkId === 'vitality') {
            player.maxHp = PLAYER_VITALITY_HP;
            player.hp = PLAYER_VITALITY_HP;
          } else if (pm.perkId === 'stride') {
            player.maxStamina = PLAYER_BASE_STAMINA * 2;
            player.stamina = player.maxStamina;
          }
          world.setAnnouncement(perk.name.toUpperCase(), perk.description.toUpperCase(), perk.glowColor, 2.2);
          world.events.emit({ type: 'perk_purchased', perkId: pm.perkId, x: pm.x, y: pm.y });
        },
      });
    }
  }

  // 7. Upgrade Station (Pack-a-Punch)
  const us = world.map.upgradeStation;
  const usDist = dist(player.x, player.y, us.x, us.y);
  if (usDist <= INTERACT_RANGE + 10) {
    const powerMissing = us.requiresPower && !world.state.powerOn;
    const activeWeapon = getActiveWeapon(world);

    if (powerMissing) {
      candidates.push({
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
    } else if (us.phase === 'idle') {
      const alreadyUpgraded = activeWeapon.upgraded;
      const canAfford = !alreadyUpgraded && world.state.points >= us.cost;
      const cfg = getWeaponConfig(activeWeapon.configId);
      candidates.push({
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
          if (alreadyUpgraded) return;
          if (!world.spendPoints(us.cost)) return;

          const upgradedInst = createWeaponInstance(activeWeapon.configId, true);
          us.storedWeapon = upgradedInst;
          us.phase = 'upgrading';
          us.timer = 2.0;

          // Replace active weapon cleanly once claimed (and swap to other slot if held while charging)
          if (player.weapons[1] !== null) {
            player.weapons[player.activeSlot] = null as unknown as WeaponInstance;
            // Compact slot 0 if slot 0 was put in machine
            if (player.activeSlot === 0) {
              player.weapons[0] = player.weapons[1];
              player.weapons[1] = null;
            }
            player.activeSlot = 0;
            player.reloadTimer = 0;
          }
        },
      });
    } else if (us.phase === 'upgrading') {
      candidates.push({
        distance: usDist,
        prompt: {
          kind: 'upgrade_station',
          text: 'Upgrading weapon...',
          worldX: us.x,
          worldY: us.y - 26,
          progress: 1 - us.timer / 2.0,
          canAfford: true,
          holdRequired: false,
        },
      });
    } else if (us.phase === 'ready' && us.storedWeapon) {
      const name = getWeaponDisplayName(us.storedWeapon);
      candidates.push({
        distance: usDist,
        prompt: {
          kind: 'upgrade_station',
          text: `Press [E] to claim ${name}`,
          subtext: `Auto-returns in ${Math.ceil(us.timer)}s`,
          worldX: us.x,
          worldY: us.y - 26,
          canAfford: true,
          holdRequired: false,
        },
        onPress: () => {
          claimUpgradedWeapon(world);
        },
      });
    }
  }

  // Pick closest candidate
  if (candidates.length === 0) {
    world.state.activePrompt = null;
    return;
  }

  candidates.sort((a, b) => a.distance - b.distance);
  const best = candidates[0];
  world.state.activePrompt = best.prompt;

  // Decay repair progress on non-active barricades
  for (let i = 0; i < world.map.barricades.length; i++) {
    const b = world.map.barricades[i];
    if (b.id !== best.barricadeId && b.repairProgress > 0) {
      b.repairProgress = Math.max(0, b.repairProgress - dt * 2.2);
    }
  }

  if (best.onHold) {
    if (input.interactHeld) {
      best.onHold(dt);
    } else if (best.barricadeId) {
      const b = world.map.barricadeById.get(best.barricadeId);
      if (b && b.repairProgress > 0) {
        b.repairProgress = Math.max(0, b.repairProgress - dt * 2.2);
      }
    }
  } else if (best.onPress && input.interactJustPressed) {
    best.onPress();
  }
}

function updateMysteryBoxTimers(world: GameWorld, dt: number): void {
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
  } else if (mb.phase === 'ready') {
    mb.timer -= dt;
    if (mb.timer <= 0) {
      mb.phase = 'idle';
      mb.rolledWeaponId = null;
      mb.displayWeaponId = null;
      mb.timer = 0;
    }
  }
}

function updateUpgradeStationTimers(world: GameWorld, dt: number): void {
  const us = world.map.upgradeStation;
  if (us.phase === 'upgrading') {
    us.timer -= dt;
    if (us.timer <= 0) {
      us.phase = 'ready';
      us.timer = 12.0;
    }
  } else if (us.phase === 'ready') {
    us.timer -= dt;
    if (us.timer <= 0) {
      // Safe auto-return so player never loses their upgraded weapon
      claimUpgradedWeapon(world);
    }
  }
}

function claimUpgradedWeapon(world: GameWorld): void {
  const us = world.map.upgradeStation;
  if (!us.storedWeapon) return;
  const upgraded = us.storedWeapon;
  const name = getWeaponDisplayName(upgraded);
  equipOrGiveWeapon(world, upgraded);
  us.storedWeapon = null;
  us.phase = 'idle';
  us.timer = 0;
  world.setAnnouncement('WEAPON UPGRADED', name.toUpperCase(), '#e85cff', 2.4);
  world.events.emit({ type: 'weapon_upgraded', x: us.x, y: us.y, weaponName: name });
}

function findOwnedWeapon(world: GameWorld, weaponId: string): WeaponInstance | null {
  for (const w of world.state.player.weapons) {
    if (w && w.configId === weaponId) return w;
  }
  return null;
}

function equipOrGiveWeapon(world: GameWorld, weapon: WeaponInstance): void {
  const player = world.state.player;
  // If already holding same configId (e.g., single weapon during PaP), replace in-place
  for (let i = 0; i < 2; i++) {
    if (player.weapons[i]?.configId === weapon.configId) {
      player.weapons[i] = weapon;
      player.activeSlot = i as 0 | 1;
      player.reloadTimer = 0;
      world.events.emit({ type: 'weapon_swapped' });
      return;
    }
  }

  if (player.weapons[1] === null) {
    player.weapons[1] = weapon;
    player.activeSlot = 1;
  } else {
    player.weapons[player.activeSlot] = weapon;
  }
  player.reloadTimer = 0;
  world.events.emit({ type: 'weapon_swapped' });
}
