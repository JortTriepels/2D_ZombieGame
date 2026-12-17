import { MAP_REGISTRY, getMapById } from '../config/maps/index.ts';
import { PERKS } from '../config/perks.ts';
import { POWERUPS } from '../config/powerups.ts';
import { getWeaponDisplayName, getWeaponStats } from '../config/weapons.ts';
import { renderMapThumbnail } from '../render/MapThumbnailRenderer.ts';
import type { GameWorld } from '../sim/GameWorld.ts';
import type { HighScoreStore, RecordUpdateResult } from '../storage/HighScoreStore.ts';

export interface HudActions {
  onSelectMap: (mapId: string) => void;
  onStart: () => void;
  onResume: () => void;
  onRestart: () => void;
  onReturnToMenu: () => void;
  onToggleLighting: () => void;
  onVolumeChange: (vol: number) => void;
  onToggleMute: () => boolean;
}

export class HudController {
  private highScores: HighScoreStore;
  private selectedMapId: string;

  private hudEl = document.getElementById('hud')!;
  private vignetteEl = document.getElementById('damage-vignette')!;
  private menuEl = document.getElementById('menu-overlay')!;
  private pauseEl = document.getElementById('pause-overlay')!;
  private gameOverEl = document.getElementById('gameover-overlay')!;

  private mapCardsGridEl = document.getElementById('map-cards-grid')!;
  private startBtnEl = document.getElementById('btn-start')!;

  private zoneEl = document.getElementById('hud-zone')!;
  private powerEl = document.getElementById('hud-power')!;
  private lightingEl = document.getElementById('hud-lighting')!;
  private powerUpsEl = document.getElementById('hud-powerups')!;
  private zombiesLeftEl = document.getElementById('hud-zombies-left')!;
  private fpsEl = document.getElementById('hud-fps')!;
  private toastEl = document.getElementById('hud-toast')!;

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

  private pauseLightingLabelEl = document.getElementById('pause-lighting-label')!;
  private pauseLightingHintEl = document.getElementById('pause-lighting-hint')!;
  private pauseLightingBtnEl = document.getElementById('btn-pause-lighting') as HTMLButtonElement;

  private gameOverMapNameEl = document.getElementById('gameover-map-name')!;
  private gameOverRoundsEl = document.getElementById('gameover-rounds')!;
  private badgeNewRoundEl = document.getElementById('badge-new-round')!;
  private badgeNewKillsEl = document.getElementById('badge-new-kills')!;
  private badgeNewPointsEl = document.getElementById('badge-new-points')!;
  private statKillsEl = document.getElementById('stat-kills')!;
  private statCritsEl = document.getElementById('stat-crits')!;
  private statMeleeEl = document.getElementById('stat-melee')!;
  private statAccuracyEl = document.getElementById('stat-accuracy')!;
  private statPointsEl = document.getElementById('stat-points')!;
  private statTimeEl = document.getElementById('stat-time')!;

  private mapCardEls = new Map<string, HTMLElement>();
  private mapScoreEls = new Map<string, HTMLElement>();

  private lastStatus = '';
  private lastPerksKey = '';
  private lastPowerUpsKey = '';
  private lastLightingKey = '';

  constructor(highScores: HighScoreStore, initialMapId: string, actions: HudActions) {
    this.highScores = highScores;
    this.selectedMapId = initialMapId;

    this.startBtnEl.addEventListener('click', actions.onStart);
    document.getElementById('btn-resume')!.addEventListener('click', actions.onResume);
    document.getElementById('btn-pause-restart')!.addEventListener('click', actions.onRestart);
    document.getElementById('btn-pause-menu')!.addEventListener('click', actions.onReturnToMenu);
    document.getElementById('btn-restart')!.addEventListener('click', actions.onRestart);
    document.getElementById('btn-gameover-menu')!.addEventListener('click', actions.onReturnToMenu);
    this.pauseLightingBtnEl.addEventListener('click', actions.onToggleLighting);

    const slider = document.getElementById('volume-slider') as HTMLInputElement;
    slider.addEventListener('input', () => {
      actions.onVolumeChange(Number(slider.value) / 100);
    });

    const muteBtn = document.getElementById('btn-mute')!;
    muteBtn.addEventListener('click', () => {
      const muted = actions.onToggleMute();
      muteBtn.textContent = muted ? 'Unmute' : 'Mute';
    });

    this.buildHomescreenMapCards(actions.onSelectMap);
    this.setSelectedMap(initialMapId);
  }

  private buildHomescreenMapCards(onSelectMap: (mapId: string) => void): void {
    this.mapCardsGridEl.innerHTML = '';
    this.mapCardEls.clear();
    this.mapScoreEls.clear();

    for (const def of MAP_REGISTRY) {
      const card = document.createElement('div');
      card.className = 'map-card';
      card.setAttribute('role', 'button');
      card.setAttribute('tabindex', '0');

      const thumbWrap = document.createElement('div');
      thumbWrap.className = 'map-thumb-wrap';

      const thumbCanvas = document.createElement('canvas');
      thumbCanvas.className = 'map-thumb-canvas';
      thumbCanvas.width = 300;
      thumbCanvas.height = 170;
      renderMapThumbnail(thumbCanvas, def);
      thumbWrap.appendChild(thumbCanvas);

      const tags = document.createElement('div');
      tags.className = 'map-tags';
      const sizeTag = document.createElement('span');
      sizeTag.className = 'map-tag';
      sizeTag.textContent = def.sizeTag;
      const diffTag = document.createElement('span');
      diffTag.className = 'map-tag accent';
      diffTag.textContent = def.difficultyTag;
      tags.appendChild(sizeTag);
      tags.appendChild(diffTag);
      thumbWrap.appendChild(tags);

      const titleRow = document.createElement('div');
      titleRow.className = 'map-card-title-row';
      const nameEl = document.createElement('div');
      nameEl.className = 'map-card-name';
      nameEl.textContent = def.name;
      const subEl = document.createElement('div');
      subEl.className = 'map-card-sub';
      subEl.textContent = def.subtitle;
      titleRow.appendChild(nameEl);
      titleRow.appendChild(subEl);

      const descEl = document.createElement('p');
      descEl.className = 'map-card-desc';
      descEl.textContent = def.description;

      const scoreStrip = document.createElement('div');
      scoreStrip.className = 'map-highscore-strip';

      card.appendChild(thumbWrap);
      card.appendChild(titleRow);
      card.appendChild(descEl);
      card.appendChild(scoreStrip);

      const choose = (): void => {
        this.setSelectedMap(def.id);
        onSelectMap(def.id);
      };
      card.addEventListener('click', choose);
      card.addEventListener('keydown', (e) => {
        if (e.code === 'Space' || e.code === 'Enter') {
          e.preventDefault();
          choose();
        }
      });

      this.mapCardsGridEl.appendChild(card);
      this.mapCardEls.set(def.id, card);
      this.mapScoreEls.set(def.id, scoreStrip);
    }

    this.refreshHomescreenHighScores();
  }

  setSelectedMap(mapId: string): void {
    this.selectedMapId = mapId;
    for (const [id, el] of this.mapCardEls.entries()) {
      el.classList.toggle('selected', id === mapId);
    }
    const mapDef = getMapById(mapId);
    this.startBtnEl.textContent = `DEPLOY TO ${mapDef.name.toUpperCase()}`;
  }

  refreshHomescreenHighScores(): void {
    for (const def of MAP_REGISTRY) {
      const strip = this.mapScoreEls.get(def.id);
      if (!strip) continue;
      const record = this.highScores.get(def.id);
      strip.innerHTML = '';

      if (!record) {
        const empty = document.createElement('span');
        empty.className = 'hs-empty';
        empty.textContent = 'No personal record yet — deploy to set a high score';
        strip.appendChild(empty);
        continue;
      }

      const items: Array<[string, string]> = [
        ['BEST ROUND', `R${record.bestRound}`],
        ['MOST KILLS', record.bestKills.toLocaleString()],
        ['BEST POINTS', record.bestPoints.toLocaleString()],
      ];

      for (const [label, val] of items) {
        const box = document.createElement('div');
        box.className = 'hs-item';
        const lEl = document.createElement('span');
        lEl.className = 'hs-label';
        lEl.textContent = label;
        const vEl = document.createElement('span');
        vEl.className = 'hs-val';
        vEl.textContent = val;
        box.appendChild(lEl);
        box.appendChild(vEl);
        strip.appendChild(box);
      }
    }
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

      if (s.status === 'menu') {
        this.vignetteEl.style.opacity = '0';
        this.toastEl.classList.add('hidden');
        this.refreshHomescreenHighScores();
      } else if (s.status === 'gameover') {
        const result = this.highScores.recordRun(world.map.id, {
          round: s.round.number,
          kills: s.stats.kills,
          points: s.stats.totalPointsEarned,
        });
        this.populateGameOverStats(world, result);
        this.refreshHomescreenHighScores();
      } else if (s.status === 'paused') {
        this.syncLightingControls(world);
      }
    }

    if (s.status === 'menu') return;

    // Sync lighting indicators & pause menu control whenever state changes
    const lightingKey = `${s.powerOn}|${s.lightingUnlocked}|${s.lightingMode}|${world.map.powerRoomLabel}`;
    if (lightingKey !== this.lastLightingKey) {
      this.lastLightingKey = lightingKey;
      this.syncLightingControls(world);
    }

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

    // Current zone indicator (data-driven from active map)
    const tile = world.map.worldToTile(s.player.x, s.player.y);
    const zone = world.map.getZoneAtTile(tile.tx, tile.ty);
    this.zoneEl.textContent = world.map.getZoneLabel(zone);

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
    this.weaponSecondaryEl.textContent = otherW ? `[Q] ${getWeaponDisplayName(otherW)}` : '';

    this.ammoMagEl.textContent = String(activeW.magAmmo);
    this.ammoMagEl.classList.toggle('low', activeW.magAmmo <= Math.ceil(stats.magSize * 0.25));
    this.ammoReserveEl.textContent = String(activeW.reserveAmmo);

    // Perks list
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

    // HUD Toast notification
    if (s.toast) {
      this.toastEl.classList.remove('hidden');
      this.toastEl.textContent = s.toast.text;
      this.toastEl.style.color = s.toast.color;
      this.toastEl.style.borderColor = s.toast.color;
      this.toastEl.style.opacity = `${Math.min(1, s.toast.timer * 1.8).toFixed(2)}`;
    } else {
      this.toastEl.classList.add('hidden');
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

  private syncLightingControls(world: GameWorld): void {
    const s = world.state;
    const unlocked = s.lightingUnlocked && s.powerOn;

    // Top-left HUD badge
    this.lightingEl.classList.remove('lighting-locked', 'lighting-full', 'lighting-current');
    if (!unlocked) {
      this.lightingEl.textContent = 'LIGHT: DARK (LOCKED)';
      this.lightingEl.classList.add('lighting-locked');
    } else if (s.lightingMode === 'full') {
      this.lightingEl.textContent = 'LIGHT: FULL [L]';
      this.lightingEl.classList.add('lighting-full');
    } else {
      this.lightingEl.textContent = 'LIGHT: CURRENT [L]';
      this.lightingEl.classList.add('lighting-current');
    }

    // Pause menu toggle panel
    if (!unlocked) {
      this.pauseLightingLabelEl.textContent = 'Lighting Mode: Current';
      this.pauseLightingHintEl.textContent = `Turn on Power (${world.map.powerRoomLabel}) to unlock Full Lighting`;
      this.pauseLightingBtnEl.textContent = 'Locked';
      this.pauseLightingBtnEl.disabled = true;
    } else if (s.lightingMode === 'full') {
      this.pauseLightingLabelEl.textContent = 'Lighting Mode: Full Lighting';
      this.pauseLightingHintEl.textContent = 'Entire map brightly lit · Press [L] in-game to switch';
      this.pauseLightingBtnEl.textContent = 'Use Current';
      this.pauseLightingBtnEl.disabled = false;
    } else {
      this.pauseLightingLabelEl.textContent = 'Lighting Mode: Current Lighting';
      this.pauseLightingHintEl.textContent = 'Atmospheric dark/flashlight · Press [L] in-game to switch';
      this.pauseLightingBtnEl.textContent = 'Use Full';
      this.pauseLightingBtnEl.disabled = false;
    }
  }

  private populateGameOverStats(world: GameWorld, result: RecordUpdateResult): void {
    const s = world.state;
    const acc =
      s.stats.shotsFired > 0 ? Math.round((s.stats.shotsHit / s.stats.shotsFired) * 100) : 0;
    const mins = Math.floor(s.elapsedSeconds / 60);
    const secs = Math.floor(s.elapsedSeconds % 60);

    this.gameOverMapNameEl.textContent = `${world.map.name.toUpperCase()} · OVERRUN`;
    this.gameOverRoundsEl.textContent = `SURVIVED TO ROUND ${s.round.number}`;

    this.badgeNewRoundEl.classList.toggle('hidden', !result.isNewBestRound);
    this.badgeNewKillsEl.classList.toggle('hidden', !result.isNewBestKills);
    this.badgeNewPointsEl.classList.toggle('hidden', !result.isNewBestPoints);

    this.statKillsEl.textContent = String(s.stats.kills);
    this.statCritsEl.textContent = String(s.stats.critKills);
    this.statMeleeEl.textContent = String(s.stats.meleeKills);
    this.statAccuracyEl.textContent = `${acc}%`;
    this.statPointsEl.textContent = s.stats.totalPointsEarned.toLocaleString();
    this.statTimeEl.textContent = `${mins}:${secs.toString().padStart(2, '0')}`;
  }

  getSelectedMapId(): string {
    return this.selectedMapId;
  }
}
