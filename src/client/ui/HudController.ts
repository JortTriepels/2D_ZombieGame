import { MAP_REGISTRY, getMapById } from '../../shared/config/maps/index.ts';
import { PERKS } from '../../shared/config/perks.ts';
import { POWERUPS } from '../../shared/config/powerups.ts';
import { getWeaponDisplayName, getWeaponStats } from '../../shared/config/weapons.ts';
import type { CompactPlayerSnapshot, RoomStatePayload } from '../../shared/net/protocol.ts';
import type { GameWorld } from '../../shared/sim/GameWorld.ts';
import { renderMapThumbnail } from '../render/MapThumbnailRenderer.ts';
import type { HighScoreStore, RecordUpdateResult } from '../storage/HighScoreStore.ts';

export interface HudActions {
  onSelectMap: (mapId: string) => void;
  onStartSolo: () => void;
  onCreateRoom: (nickname: string, mapId: string) => void;
  onJoinRoom: (code: string, nickname: string) => void;
  onLobbySetReady: (ready: boolean) => void;
  onLobbySetMap: (mapId: string) => void;
  onLobbyStart: () => void;
  onLobbyLeave: () => void;
  onResume: () => void;
  onRestart: () => void;
  onReturnToLobby: () => void;
  onReturnToMenu: () => void;
  onToggleLighting: () => void;
  onVolumeChange: (vol: number) => void;
  onToggleMute: () => boolean;
}

export class HudController {
  private highScores: HighScoreStore;
  private selectedMapId: string;
  private activeMenuTab: 'solo' | 'coop' = 'solo';
  private actions: HudActions;

  private hudEl = document.getElementById('hud')!;
  private vignetteEl = document.getElementById('damage-vignette')!;
  private menuEl = document.getElementById('menu-overlay')!;
  private lobbyEl = document.getElementById('lobby-overlay')!;
  private pauseEl = document.getElementById('pause-overlay')!;
  private gameOverEl = document.getElementById('gameover-overlay')!;

  private tabSoloEl = document.getElementById('tab-solo')!;
  private tabCoopEl = document.getElementById('tab-coop')!;
  private coopEntryPanelEl = document.getElementById('coop-entry-panel')!;
  private nicknameInputEl = document.getElementById('input-nickname') as HTMLInputElement;
  private roomCodeInputEl = document.getElementById('input-room-code') as HTMLInputElement;
  private coopStatusEl = document.getElementById('coop-status-msg')!;
  private mapCardsGridEl = document.getElementById('map-cards-grid')!;
  private startBtnEl = document.getElementById('btn-start')!;

  private lobbyRoomCodeEl = document.getElementById('lobby-room-code')!;
  private lobbyPingEl = document.getElementById('lobby-ping')!;
  private lobbyCountEl = document.getElementById('lobby-player-count')!;
  private lobbyMembersEl = document.getElementById('lobby-members')!;
  private lobbyMapSelectorEl = document.getElementById('lobby-map-selector')!;
  private lobbyHintEl = document.getElementById('lobby-hint')!;
  private lobbyReadyBtnEl = document.getElementById('btn-lobby-ready') as HTMLButtonElement;
  private lobbyStartBtnEl = document.getElementById('btn-lobby-start') as HTMLButtonElement;

  private zoneEl = document.getElementById('hud-zone')!;
  private powerEl = document.getElementById('hud-power')!;
  private lightingEl = document.getElementById('hud-lighting')!;
  private squadEl = document.getElementById('hud-squad')!;
  private powerUpsEl = document.getElementById('hud-powerups')!;
  private zombiesLeftEl = document.getElementById('hud-zombies-left')!;
  private pingEl = document.getElementById('hud-ping')!;
  private fpsEl = document.getElementById('hud-fps')!;
  private toastEl = document.getElementById('hud-toast')!;
  private spectateBannerEl = document.getElementById('hud-spectate-banner')!;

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

  private pauseKickerEl = document.getElementById('pause-kicker')!;
  private pauseRestartBtnEl = document.getElementById('btn-pause-restart')!;
  private pauseMenuBtnEl = document.getElementById('btn-pause-menu')!;
  private pauseLightingLabelEl = document.getElementById('pause-lighting-label')!;
  private pauseLightingHintEl = document.getElementById('pause-lighting-hint')!;
  private pauseLightingBtnEl = document.getElementById('btn-pause-lighting') as HTMLButtonElement;

  private gameOverMapNameEl = document.getElementById('gameover-map-name')!;
  private gameOverRoundsEl = document.getElementById('gameover-rounds')!;
  private badgeNewRoundEl = document.getElementById('badge-new-round')!;
  private badgeNewKillsEl = document.getElementById('badge-new-kills')!;
  private badgeNewPointsEl = document.getElementById('badge-new-points')!;
  private soloStatsEl = document.getElementById('gameover-solo-stats')!;
  private coopBoardEl = document.getElementById('gameover-coop-board')!;
  private gameOverRestartBtnEl = document.getElementById('btn-restart') as HTMLButtonElement;
  private gameOverLobbyBtnEl = document.getElementById('btn-gameover-lobby') as HTMLButtonElement;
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
  private lastSquadKey = '';
  private currentRoom: RoomStatePayload | null = null;
  private localRoomPlayerId = '';
  private localReady = false;

  constructor(highScores: HighScoreStore, initialMapId: string, actions: HudActions) {
    this.highScores = highScores;
    this.selectedMapId = initialMapId;
    this.actions = actions;

    // Load saved nickname if present
    try {
      const savedName = localStorage.getItem('dead_protocol_nickname');
      if (savedName) this.nicknameInputEl.value = savedName;
    } catch {
      // Ignore
    }

    this.tabSoloEl.addEventListener('click', () => this.setMenuTab('solo'));
    this.tabCoopEl.addEventListener('click', () => this.setMenuTab('coop'));

    this.startBtnEl.addEventListener('click', actions.onStartSolo);
    document.getElementById('btn-create-room')!.addEventListener('click', () => {
      const nick = this.readNickname();
      actions.onCreateRoom(nick, this.selectedMapId);
    });
    document.getElementById('btn-join-room')!.addEventListener('click', () => {
      const nick = this.readNickname();
      const code = this.roomCodeInputEl.value.trim().toUpperCase();
      if (code.length < 4) {
        this.setCoopStatus('Enter a 4-character Room Code to join', false);
        return;
      }
      actions.onJoinRoom(code, nick);
    });

    document.getElementById('btn-copy-code')!.addEventListener('click', () => {
      const code = this.lobbyRoomCodeEl.textContent ?? '';
      if (code && navigator.clipboard) {
        void navigator.clipboard.writeText(code);
        this.lobbyHintEl.textContent = `Copied room code "${code}" to clipboard!`;
      }
    });

    this.lobbyReadyBtnEl.addEventListener('click', () => {
      this.localReady = !this.localReady;
      actions.onLobbySetReady(this.localReady);
    });
    this.lobbyStartBtnEl.addEventListener('click', actions.onLobbyStart);
    document.getElementById('btn-lobby-leave')!.addEventListener('click', actions.onLobbyLeave);

    document.getElementById('btn-resume')!.addEventListener('click', actions.onResume);
    this.pauseRestartBtnEl.addEventListener('click', actions.onRestart);
    this.pauseMenuBtnEl.addEventListener('click', actions.onReturnToMenu);
    this.gameOverRestartBtnEl.addEventListener('click', actions.onRestart);
    this.gameOverLobbyBtnEl.addEventListener('click', actions.onReturnToLobby);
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
    this.setMenuTab('solo');
  }

  private readNickname(): string {
    const val = this.nicknameInputEl.value.trim().slice(0, 16) || 'Survivor';
    try {
      localStorage.setItem('dead_protocol_nickname', val);
    } catch {
      // Ignore
    }
    return val;
  }

  setMenuTab(tab: 'solo' | 'coop'): void {
    this.activeMenuTab = tab;
    this.tabSoloEl.classList.toggle('active', tab === 'solo');
    this.tabCoopEl.classList.toggle('active', tab === 'coop');
    this.coopEntryPanelEl.classList.toggle('hidden', tab !== 'coop');
    this.startBtnEl.classList.toggle('hidden', tab !== 'solo');
    this.refreshHomescreenHighScores();
  }

  setCoopStatus(message: string | null, isInfo = false): void {
    if (!message) {
      this.coopStatusEl.classList.add('hidden');
      return;
    }
    this.coopStatusEl.classList.remove('hidden');
    this.coopStatusEl.classList.toggle('info', isInfo);
    this.coopStatusEl.textContent = message;
  }

  setPing(pingMs: number): void {
    const text = pingMs > 0 ? `${pingMs} ms` : '-- ms';
    this.pingEl.textContent = text;
    this.lobbyPingEl.textContent = text;
  }

  updateLobby(room: RoomStatePayload | null, localPlayerId: string): void {
    this.currentRoom = room;
    this.localRoomPlayerId = localPlayerId;
    if (!room) return;

    this.lobbyRoomCodeEl.textContent = room.code;
    this.lobbyCountEl.textContent = String(room.members.length);

    const isHost = room.hostId === localPlayerId;
    const me = room.members.find((m) => m.id === localPlayerId);
    this.localReady = me?.ready ?? false;
    this.lobbyReadyBtnEl.textContent = this.localReady ? 'UNREADY' : 'READY UP';

    this.lobbyStartBtnEl.classList.toggle('hidden', !isHost);
    this.lobbyHintEl.textContent = isHost
      ? 'Share the 4-letter Join Code so teammates can join, then press START MATCH.'
      : 'Waiting for Host to choose map and start the match...';

    // Members list
    this.lobbyMembersEl.innerHTML = '';
    for (const m of room.members) {
      const row = document.createElement('div');
      row.className = 'lobby-member';
      row.style.borderLeftColor = m.color;
      const left = document.createElement('span');
      left.textContent = m.id === localPlayerId ? `${m.name} (You)` : m.name;
      const right = document.createElement('div');
      right.className = 'lobby-member-badges';
      if (m.isHost) {
        const h = document.createElement('span');
        h.className = 'badge-host';
        h.textContent = 'HOST';
        right.appendChild(h);
      }
      if (m.ready) {
        const r = document.createElement('span');
        r.className = 'badge-ready';
        r.textContent = 'READY';
        right.appendChild(r);
      }
      row.appendChild(left);
      row.appendChild(right);
      this.lobbyMembersEl.appendChild(row);
    }

    // Lobby map selector
    this.lobbyMapSelectorEl.innerHTML = '';
    for (const def of MAP_REGISTRY) {
      const opt = document.createElement('div');
      opt.className = `lobby-map-option${def.id === room.mapId ? ' selected' : ''}${isHost ? '' : ' locked'}`;
      const thumb = document.createElement('canvas');
      thumb.className = 'lobby-map-thumb';
      thumb.width = 144;
      thumb.height = 92;
      renderMapThumbnail(thumb, def);

      const info = document.createElement('div');
      info.innerHTML = `<div style="font-weight:800;font-size:13px">${def.name}</div><div style="font-size:11px;color:#8f9db2">${def.sizeTag} · ${def.difficultyTag}</div>`;
      opt.appendChild(thumb);
      opt.appendChild(info);

      if (isHost) {
        opt.addEventListener('click', () => {
          this.actions.onLobbySetMap(def.id);
        });
      }
      this.lobbyMapSelectorEl.appendChild(opt);
    }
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
    const mode = this.activeMenuTab;
    for (const def of MAP_REGISTRY) {
      const strip = this.mapScoreEls.get(def.id);
      if (!strip) continue;
      const record = this.highScores.get(def.id, mode);
      strip.innerHTML = '';

      if (!record) {
        const empty = document.createElement('span');
        empty.className = 'hs-empty';
        empty.textContent =
          mode === 'coop'
            ? 'No Co-op record yet — create or join a squad'
            : 'No Solo record yet — deploy to set a high score';
        strip.appendChild(empty);
        continue;
      }

      const prefix = mode === 'coop' ? 'CO-OP ' : '';
      const items: Array<[string, string]> = [
        [`${prefix}BEST ROUND`, `R${record.bestRound}`],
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

  showCoopGameOver(world: GameWorld, finalStats: CompactPlayerSnapshot[]): void {
    const local = finalStats.find((p) => p.id === world.state.localPlayerId) ?? finalStats[0];
    const result = this.highScores.recordRun(
      world.map.id,
      {
        round: world.state.round.number,
        kills: local?.stats.kills ?? 0,
        points: local?.stats.totalPointsEarned ?? 0,
      },
      'coop'
    );

    this.gameOverMapNameEl.textContent = `${world.map.name.toUpperCase()} · CO-OP OVERRUN`;
    this.gameOverRoundsEl.textContent = `SQUAD SURVIVED TO ROUND ${world.state.round.number}`;
    this.badgeNewRoundEl.classList.toggle('hidden', !result.isNewBestRound);

    this.soloStatsEl.classList.add('hidden');
    this.coopBoardEl.classList.remove('hidden');

    const sorted = [...finalStats].sort((a, b) => b.stats.kills - a.stats.kills);
    const rows = sorted
      .map(
        (p) => `<tr>
          <td style="color:${p.color}">${p.name}${p.id === world.state.localPlayerId ? ' (You)' : ''}</td>
          <td>${p.stats.kills}</td>
          <td>${p.stats.critKills}</td>
          <td>${p.stats.revives}</td>
          <td>${p.stats.downs}</td>
          <td style="color:#ffd32a">${p.stats.totalPointsEarned.toLocaleString()}</td>
        </tr>`
      )
      .join('');

    this.coopBoardEl.innerHTML = `<table class="coop-score-table">
      <thead><tr><th>PLAYER</th><th>KILLS</th><th>CRITS</th><th>REVIVES</th><th>DOWNS</th><th>POINTS</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>`;

    const isHost = this.currentRoom?.hostId === this.localRoomPlayerId;
    this.gameOverRestartBtnEl.classList.toggle('hidden', !isHost);
    this.gameOverLobbyBtnEl.classList.toggle('hidden', !isHost);
    this.refreshHomescreenHighScores();
  }

  sync(world: GameWorld, spectateTargetId: string | null = null): void {
    const s = world.state;
    const isCoop = s.mode === 'coop';
    const localPlayer = world.getPrimaryPlayer();

    if (s.status !== this.lastStatus) {
      this.lastStatus = s.status;
      document.body.classList.toggle('playing', s.status === 'playing');
      this.menuEl.classList.toggle('hidden', s.status !== 'menu');
      this.lobbyEl.classList.toggle('hidden', s.status !== 'lobby');
      this.pauseEl.classList.toggle('hidden', s.status !== 'paused');
      this.gameOverEl.classList.toggle('hidden', s.status !== 'gameover');
      this.hudEl.classList.toggle('hidden', s.status === 'menu' || s.status === 'lobby');

      if (s.status === 'menu' || s.status === 'lobby') {
        this.vignetteEl.style.opacity = '0';
        this.toastEl.classList.add('hidden');
        this.spectateBannerEl.classList.add('hidden');
        this.refreshHomescreenHighScores();
      } else if (s.status === 'gameover' && !isCoop) {
        const result = this.highScores.recordRun(
          world.map.id,
          {
            round: s.round.number,
            kills: localPlayer.stats.kills,
            points: localPlayer.stats.totalPointsEarned,
          },
          'solo'
        );
        this.populateSoloGameOverStats(world, result);
        this.refreshHomescreenHighScores();
      } else if (s.status === 'paused') {
        this.pauseKickerEl.textContent = isCoop ? 'CO-OP MENU (MATCH LIVE)' : 'PAUSED';
        this.pauseRestartBtnEl.classList.toggle('hidden', isCoop);
        this.pauseMenuBtnEl.textContent = isCoop ? 'LEAVE ROOM' : 'MAIN MENU';
        this.syncLightingControls(world);
      }
    }

    if (s.status === 'menu' || s.status === 'lobby') return;

    this.pingEl.classList.toggle('hidden', !isCoop);
    this.squadEl.classList.toggle('hidden', !isCoop);

    // Downed / Spectator banner
    if (localPlayer.lifeState === 'downed') {
      this.spectateBannerEl.classList.remove('hidden');
      this.spectateBannerEl.textContent =
        localPlayer.reviveProgress > 0.01
          ? `BEING REVIVED (${Math.round(localPlayer.reviveProgress * 100)}%)`
          : `YOU ARE DOWN — CRAWL TO COVER · BLEED OUT: ${Math.ceil(localPlayer.bleedOutTimer)}s`;
    } else if (localPlayer.lifeState === 'spectating') {
      const target = spectateTargetId ? world.getPlayer(spectateTargetId) : undefined;
      this.spectateBannerEl.classList.remove('hidden');
      this.spectateBannerEl.textContent = `SPECTATING ${target?.name.toUpperCase() ?? 'SQUAD'} · [Q] SWITCH · RESPAWNING NEXT ROUND`;
    } else {
      this.spectateBannerEl.classList.add('hidden');
    }

    // Sync Co-op Squad cards
    if (isCoop) {
      const squadKey = s.players
        .map((p) => `${p.id}:${p.lifeState}:${Math.ceil(p.hp)}:${p.points}`)
        .join('|');
      if (squadKey !== this.lastSquadKey) {
        this.lastSquadKey = squadKey;
        this.squadEl.innerHTML = '';
        for (const p of s.players) {
          const card = document.createElement('div');
          card.className = `squad-card${p.lifeState === 'downed' ? ' downed' : ''}${p.lifeState === 'spectating' ? ' spectating' : ''}`;
          card.style.borderLeftColor = p.color;
          const statusTag =
            p.lifeState === 'downed'
              ? `<span class="squad-status-tag">DOWN ${Math.ceil(p.bleedOutTimer)}s</span>`
              : p.lifeState === 'spectating'
                ? `<span class="squad-status-tag" style="background:#57606f">DEAD</span>`
                : '';
          card.innerHTML = `<span class="squad-name">${p.name}</span>${statusTag}<span class="squad-meta">${p.points.toLocaleString()}</span>`;
          this.squadEl.appendChild(card);
        }
      }
    }

    // Lighting indicators & pause control
    const lightingKey = `${s.powerOn}|${s.lightingUnlocked}|${s.lightingMode}|${world.map.powerRoomLabel}`;
    if (lightingKey !== this.lastLightingKey) {
      this.lastLightingKey = lightingKey;
      this.syncLightingControls(world);
    }

    // Low-health pulsing crimson vignette
    const hpRatio = localPlayer.hp / Math.max(1, localPlayer.maxHp);
    if (localPlayer.lifeState === 'downed') {
      const pulse = 0.72 + Math.sin(s.elapsedSeconds * 9) * 0.2;
      this.vignetteEl.style.opacity = `${pulse.toFixed(2)}`;
    } else if (localPlayer.lifeState === 'alive' && hpRatio < 0.72) {
      const severity = Math.min(1, (0.72 - hpRatio) / 0.55);
      const pulse = 0.85 + Math.sin(s.elapsedSeconds * (hpRatio < 0.35 ? 11 : 6)) * 0.15;
      this.vignetteEl.style.opacity = `${(severity * pulse).toFixed(2)}`;
    } else if (localPlayer.hitFlashTimer > 0) {
      this.vignetteEl.style.opacity = `${(localPlayer.hitFlashTimer * 1.4).toFixed(2)}`;
    } else {
      this.vignetteEl.style.opacity = '0';
    }

    // Current zone indicator
    const tile = world.map.worldToTile(localPlayer.x, localPlayer.y);
    const zone = world.map.getZoneAtTile(tile.tx, tile.ty);
    this.zoneEl.textContent = world.map.getZoneLabel(zone);

    // Power badge
    this.powerEl.textContent = s.powerOn ? 'POWER: ONLINE' : 'POWER: OFF';
    this.powerEl.classList.toggle('power-on', s.powerOn);
    this.powerEl.classList.toggle('power-off', !s.powerOn);

    // Remaining undead
    const remaining = s.round.remainingToSpawn + s.round.aliveCount;
    this.zombiesLeftEl.textContent =
      s.round.phase === 'intermission' ? 'NEXT WAVE...' : `UNDEAD: ${remaining}`;

    this.roundEl.textContent = String(s.round.number);
    this.pointsEl.textContent = localPlayer.points.toLocaleString();

    const hpPct = Math.max(0, Math.min(100, hpRatio * 100));
    this.hpFillEl.style.width = `${hpPct}%`;
    this.hpFillEl.classList.toggle('low', hpRatio < 0.35);
    this.hpTextEl.textContent = String(Math.ceil(localPlayer.hp));

    const stamPct = Math.max(
      0,
      Math.min(100, (localPlayer.stamina / Math.max(1, localPlayer.maxStamina)) * 100)
    );
    this.staminaFillEl.style.width = `${stamPct}%`;

    const activeW = localPlayer.weapons[localPlayer.activeSlot] ?? localPlayer.weapons[0];
    const otherSlot = localPlayer.activeSlot === 0 ? 1 : 0;
    const otherW = localPlayer.weapons[otherSlot];
    const stats = getWeaponStats(activeW);

    this.weaponNameEl.textContent = getWeaponDisplayName(activeW).toUpperCase();
    this.weaponNameEl.classList.toggle('upgraded', activeW.upgraded);
    this.weaponSecondaryEl.textContent = otherW ? `[Q] ${getWeaponDisplayName(otherW)}` : '';

    this.ammoMagEl.textContent = String(activeW.magAmmo);
    this.ammoMagEl.classList.toggle('low', activeW.magAmmo <= Math.ceil(stats.magSize * 0.25));
    this.ammoReserveEl.textContent = String(activeW.reserveAmmo);

    const perksKey = Array.from(localPlayer.perks).sort().join(',');
    if (perksKey !== this.lastPerksKey) {
      this.lastPerksKey = perksKey;
      this.perksEl.innerHTML = '';
      for (const perkId of localPlayer.perks) {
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

    if (s.toast) {
      this.toastEl.classList.remove('hidden');
      this.toastEl.textContent = s.toast.text;
      this.toastEl.style.color = s.toast.color;
      this.toastEl.style.borderColor = s.toast.color;
      this.toastEl.style.opacity = `${Math.min(1, s.toast.timer * 1.8).toFixed(2)}`;
    } else {
      this.toastEl.classList.add('hidden');
    }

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

    const prompt = localPlayer.activePrompt;
    if (prompt && localPlayer.lifeState === 'alive') {
      this.promptEl.classList.remove('hidden');
      this.promptEl.classList.toggle('unaffordable', !prompt.canAfford);
      this.promptTextEl.textContent = prompt.text;
      this.promptSubEl.textContent = prompt.subtext ?? '';
      this.promptSubEl.classList.toggle('hidden', !prompt.subtext);
    } else {
      this.promptEl.classList.add('hidden');
    }
  }

  private syncLightingControls(world: GameWorld): void {
    const s = world.state;
    const unlocked = s.lightingUnlocked && s.powerOn;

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

  private populateSoloGameOverStats(world: GameWorld, result: RecordUpdateResult): void {
    const s = world.state;
    const stats = world.getPrimaryPlayer().stats;
    const acc = stats.shotsFired > 0 ? Math.round((stats.shotsHit / stats.shotsFired) * 100) : 0;
    const mins = Math.floor(s.elapsedSeconds / 60);
    const secs = Math.floor(s.elapsedSeconds % 60);

    this.soloStatsEl.classList.remove('hidden');
    this.coopBoardEl.classList.add('hidden');
    this.gameOverRestartBtnEl.classList.remove('hidden');
    this.gameOverLobbyBtnEl.classList.add('hidden');

    this.gameOverMapNameEl.textContent = `${world.map.name.toUpperCase()} · OVERRUN`;
    this.gameOverRoundsEl.textContent = `SURVIVED TO ROUND ${s.round.number}`;

    this.badgeNewRoundEl.classList.toggle('hidden', !result.isNewBestRound);
    this.badgeNewKillsEl.classList.toggle('hidden', !result.isNewBestKills);
    this.badgeNewPointsEl.classList.toggle('hidden', !result.isNewBestPoints);

    this.statKillsEl.textContent = String(stats.kills);
    this.statCritsEl.textContent = String(stats.critKills);
    this.statMeleeEl.textContent = String(stats.meleeKills);
    this.statAccuracyEl.textContent = `${acc}%`;
    this.statPointsEl.textContent = stats.totalPointsEarned.toLocaleString();
    this.statTimeEl.textContent = `${mins}:${secs.toString().padStart(2, '0')}`;
  }
}
