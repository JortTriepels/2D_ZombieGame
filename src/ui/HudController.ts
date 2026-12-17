import { PERKS } from '../config/perks.ts';
import { POWERUPS } from '../config/powerups.ts';
import { getWeaponDisplayName, getWeaponStats } from '../config/weapons.ts';
import type { GameWorld } from '../sim/GameWorld.ts';
import type { ZoneId } from '../types/map.ts';

const ZONE_LABELS: Record<ZoneId, string> = {
  spawn: 'SPAWN LOBBY',
  hallway: 'WEST HALLWAY',
  power_room: 'GENERATOR BAY',
  courtyard: 'COURTYARD',
};

export interface HudActions {
  onStart: () => void;
  onResume: () => void;
  onRestart: () => void;
  onVolumeChange: (vol: number) => void;
  onToggleMute: () => boolean;
}

export class HudController {
  private hudEl = document.getElementById('hud')!;
  private vignetteEl = document.getElementById('damage-vignette')!;
  private menuEl = document.getElementById('menu-overlay')!;
  private pauseEl = document.getElementById('pause-overlay')!;
  private gameOverEl = document.getElementById('gameover-overlay')!;

  private zoneEl = document.getElementById('hud-zone')!;
  private powerEl = document.getElementById('hud-power')!;
  private powerUpsEl = document.getElementById('hud-powerups')!;
  private zombiesLeftEl = document.getElementById('hud-zombies-left')!;
  private fpsEl = document.getElementById('hud-fps')!;

  private announcementEl = document.getElementById('hud-announcement')!;
  private announcementTitleEl = document.getElementById('announcement-title')!;
  private announcementSubEl = document.getElementById('announcement-sub')!;

  private promptEl = document.getElementById('hud-prompt')!;
  private promptTextEl = document.getElementById('prompt-text')!;
  private promptSubEl = document.getElementById('prompt-sub')!;

  private roundEl = document.getElementById('hud-round')!;
  private perksEl = document.getElementById('hud-perks')!;
  private pointsEl = document.getElementById('hud-points')!;
  private hpFillEl = document.getElementById('hud-hp-fill')!;
  private hpTextEl = document.getElementById('hud-hp-text')!;
  private staminaFillEl = document.getElementById('hud-stamina-fill')!;
  private weaponNameEl = document.getElementById('hud-weapon-name')!;
  private weaponSecondaryEl = document.getElementById('hud-weapon-secondary')!;
  private ammoMagEl = document.getElementById('hud-ammo-mag')!;
  private ammoReserveEl = document.getElementById('hud-ammo-reserve')!;

  private gameOverRoundsEl = document.getElementById('gameover-rounds')!;
  private statKillsEl = document.getElementById('stat-kills')!;
  private statCritsEl = document.getElementById('stat-crits')!;
  private statMeleeEl = document.getElementById('stat-melee')!;
  private statAccuracyEl = document.getElementById('stat-accuracy')!;
  private statPointsEl = document.getElementById('stat-points')!;
  private statTimeEl = document.getElementById('stat-time')!;

  private lastStatus = '';
  private lastPerksKey = '';
  private lastPowerUpsKey = '';

  constructor(actions: HudActions) {
    document.getElementById('btn-start')!.addEventListener('click', actions.onStart);
    document.getElementById('btn-resume')!.addEventListener('click', actions.onResume);
    document.getElementById('btn-pause-restart')!.addEventListener('click', actions.onRestart);
    document.getElementById('btn-restart')!.addEventListener('click', actions.onRestart);

    const slider = document.getElementById('volume-slider') as HTMLInputElement;
    slider.addEventListener('input', () => {
      actions.onVolumeChange(Number(slider.value) / 100);
    });

    const muteBtn = document.getElementById('btn-mute')!;
    muteBtn.addEventListener('click', () => {
      const muted = actions.onToggleMute();
      muteBtn.textContent = muted ? 'Unmute' : 'Mute';
    });
  }

  setFps(fps: number): void {
    this.fpsEl.textContent = `${fps} FPS`;
  }

  sync(world: GameWorld): void {
    const s = world.state;

    // Modal visibility transitions
    if (s.status !== this.lastStatus) {
      this.lastStatus = s.status;
      document.body.classList.toggle('playing', s.status === 'playing');
      this.menuEl.classList.toggle('hidden', s.status !== 'menu');
      this.pauseEl.classList.toggle('hidden', s.status !== 'paused');
      this.gameOverEl.classList.toggle('hidden', s.status !== 'gameover');
      this.hudEl.classList.toggle('hidden', s.status === 'menu');

      if (s.status === 'gameover') {
        this.populateGameOverStats(world);
      }
    }

    if (s.status === 'menu') return;

    // Low-health pulsing crimson vignette
    const hpRatio = s.player.hp / Math.max(1, s.player.maxHp);
    if (hpRatio < 0.72) {
      const severity = Math.min(1, (0.72 - hpRatio) / 0.55);
      const pulse = 0.85 + Math.sin(s.elapsedSeconds * (hpRatio < 0.35 ? 11 : 6)) * 0.15;
      this.vignetteEl.style.opacity = `${(severity * pulse).toFixed(2)}`;
    } else if (s.player.hitFlashTimer > 0) {
      this.vignetteEl.style.opacity = `${(s.player.hitFlashTimer * 1.4).toFixed(2)}`;
    } else {
      this.vignetteEl.style.opacity = '0';
    }

    // Current zone indicator
    const tile = world.map.worldToTile(s.player.x, s.player.y);
    const zone = world.map.getZoneAtTile(tile.tx, tile.ty);
    if (zone) {
      this.zoneEl.textContent = ZONE_LABELS[zone];
    }

    // Power badge
    this.powerEl.textContent = s.powerOn ? 'POWER: ONLINE' : 'POWER: OFF';
    this.powerEl.classList.toggle('power-on', s.powerOn);
    this.powerEl.classList.toggle('power-off', !s.powerOn);

    // Remaining undead for round
    const remaining = s.round.remainingToSpawn + s.round.aliveCount;
    this.zombiesLeftEl.textContent =
      s.round.phase === 'intermission' ? 'NEXT WAVE...' : `UNDEAD: ${remaining}`;

    // Round & Points
    this.roundEl.textContent = String(s.round.number);
    this.pointsEl.textContent = s.points.toLocaleString();

    // HP & Stamina bars
    const hpPct = Math.max(0, Math.min(100, hpRatio * 100));
    this.hpFillEl.style.width = `${hpPct}%`;
    this.hpFillEl.classList.toggle('low', hpRatio < 0.35);
    this.hpTextEl.textContent = String(Math.ceil(s.player.hp));

    const stamPct = Math.max(0, Math.min(100, (s.player.stamina / s.player.maxStamina) * 100));
    this.staminaFillEl.style.width = `${stamPct}%`;

    // Active Weapon & Ammo
    const activeW = s.player.weapons[s.player.activeSlot] ?? s.player.weapons[0];
    const otherSlot = s.player.activeSlot === 0 ? 1 : 0;
    const otherW = s.player.weapons[otherSlot];
    const stats = getWeaponStats(activeW);

    this.weaponNameEl.textContent = getWeaponDisplayName(activeW).toUpperCase();
    this.weaponNameEl.classList.toggle('upgraded', activeW.upgraded);
    this.weaponSecondaryEl.textContent = otherW
      ? `[Q] ${getWeaponDisplayName(otherW)}`
      : '';

    this.ammoMagEl.textContent = String(activeW.magAmmo);
    this.ammoMagEl.classList.toggle('low', activeW.magAmmo <= Math.ceil(stats.magSize * 0.25));
    this.ammoReserveEl.textContent = String(activeW.reserveAmmo);

    // Perks list (only rebuild DOM when changed)
    const perksKey = Array.from(s.player.perks).sort().join(',');
    if (perksKey !== this.lastPerksKey) {
      this.lastPerksKey = perksKey;
      this.perksEl.innerHTML = '';
      for (const perkId of s.player.perks) {
        const cfg = PERKS[perkId];
        const badge = document.createElement('div');
        badge.className = 'perk-badge';
        badge.style.background = cfg.color;
        badge.style.borderColor = cfg.glowColor;
        badge.textContent = cfg.badgeText;
        badge.title = `${cfg.name}: ${cfg.description}`;
        this.perksEl.appendChild(badge);
      }
    }

    // Active timed Power-Ups
    const ik = Math.ceil(s.activePowerUps.insta_kill);
    const dp = Math.ceil(s.activePowerUps.double_points);
    const puKey = `${ik}|${dp}`;
    if (puKey !== this.lastPowerUpsKey) {
      this.lastPowerUpsKey = puKey;
      this.powerUpsEl.innerHTML = '';
      if (ik > 0) {
        const cfg = POWERUPS.insta_kill;
        const el = document.createElement('div');
        el.className = 'powerup-pill';
        el.style.borderColor = cfg.glowColor;
        el.style.color = cfg.glowColor;
        el.textContent = `${cfg.name} ${ik}s`;
        this.powerUpsEl.appendChild(el);
      }
      if (dp > 0) {
        const cfg = POWERUPS.double_points;
        const el = document.createElement('div');
        el.className = 'powerup-pill';
        el.style.borderColor = cfg.glowColor;
        el.style.color = cfg.glowColor;
        el.textContent = `${cfg.name} ${dp}s`;
        this.powerUpsEl.appendChild(el);
      }
    }

    // Center announcement banner
    if (s.announcement) {
      this.announcementEl.classList.remove('hidden');
      this.announcementTitleEl.textContent = s.announcement.text;
      this.announcementTitleEl.style.color = s.announcement.color;
      this.announcementSubEl.textContent = s.announcement.subtext;
      const fade = Math.min(1, s.announcement.timer * 1.4);
      this.announcementEl.style.opacity = `${fade.toFixed(2)}`;
    } else {
      this.announcementEl.classList.add('hidden');
    }

    // Contextual interaction prompt
    if (s.activePrompt) {
      this.promptEl.classList.remove('hidden');
      this.promptEl.classList.toggle('unaffordable', !s.activePrompt.canAfford);
      this.promptTextEl.textContent = s.activePrompt.text;
      this.promptSubEl.textContent = s.activePrompt.subtext ?? '';
      this.promptSubEl.classList.toggle('hidden', !s.activePrompt.subtext);
    } else {
      this.promptEl.classList.add('hidden');
    }
  }

  private populateGameOverStats(world: GameWorld): void {
    const s = world.state;
    const acc =
      s.stats.shotsFired > 0
        ? Math.round((s.stats.shotsHit / s.stats.shotsFired) * 100)
        : 0;
    const mins = Math.floor(s.elapsedSeconds / 60);
    const secs = Math.floor(s.elapsedSeconds % 60);

    this.gameOverRoundsEl.textContent = `SURVIVED TO ROUND ${s.round.number}`;
    this.statKillsEl.textContent = String(s.stats.kills);
    this.statCritsEl.textContent = String(s.stats.critKills);
    this.statMeleeEl.textContent = String(s.stats.meleeKills);
    this.statAccuracyEl.textContent = `${acc}%`;
    this.statPointsEl.textContent = s.stats.totalPointsEarned.toLocaleString();
    this.statTimeEl.textContent = `${mins}:${secs.toString().padStart(2, '0')}`;
  }
}
