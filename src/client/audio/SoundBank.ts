import type { GameEvent } from '../../shared/types/events.ts';
import type { SoundProfile } from '../../shared/types/weapons.ts';
import type { AudioEngine } from './AudioEngine.ts';

/**
 * Fully procedural Web Audio API sound effects synthesizer.
 * Zero external sound files required.
 */
export class SoundBank {
  private audio: AudioEngine;
  private heartbeatTimer = 0;
  private lastGroanTime = 0;

  constructor(audio: AudioEngine) {
    this.audio = audio;
  }

  handleEvent = (ev: GameEvent): void => {
    switch (ev.type) {
      case 'weapon_fired':
        this.playGunshot(ev.soundProfile, ev.upgraded);
        break;
      case 'weapon_empty':
        this.playClick(950, 0.04, 0.14);
        break;
      case 'weapon_reload_start':
        this.playReloadCue(ev.soundProfile, false);
        break;
      case 'weapon_reload_done':
        this.playReloadCue(ev.soundProfile ?? 'rifle', true);
        break;
      case 'weapon_swapped':
        this.playClick(420, 0.04, 0.12);
        break;
      case 'melee_swing':
        this.playMeleeSlash();
        break;
      case 'zombie_hit':
        this.playZombieHit(ev.isCrit, ev.killed);
        break;
      case 'explosion':
        this.playExplosion(0.45);
        break;
      case 'lightning_chain':
        this.playLightningChain(ev.segments.length, ev.upgraded);
        break;
      case 'player_damaged':
        this.playPlayerHit();
        break;
      case 'player_downed':
        this.playPlayerHit();
        break;
      case 'player_revived':
      case 'player_respawned':
        this.playPowerUpChime();
        break;
      case 'player_died':
        this.playGameOverChord();
        break;
      case 'points_spent':
        this.playCashRegister();
        break;
      case 'plank_torn':
        this.playWoodSound(false);
        break;
      case 'plank_repaired':
        this.playWoodSound(true);
        break;
      case 'door_opened':
        this.playDoorOpen();
        break;
      case 'power_switched_on':
        this.playPowerOn();
        break;
      case 'lighting_toggled':
        this.playClick(ev.mode === 'full' ? 1180 : 620, 0.055, 0.18);
        break;
      case 'lighting_locked':
        this.playClick(240, 0.06, 0.14);
        break;
      case 'perk_purchased':
        this.playPerkJingle();
        break;
      case 'mystery_box_rolled':
        this.playMysteryBoxJingle();
        break;
      case 'mystery_box_claimed':
      case 'weapon_upgraded':
        this.playUpgradeFanfare();
        break;
      case 'powerup_collected':
        if (ev.powerUpType === 'nuke') {
          this.playExplosion(0.95);
        } else {
          this.playPowerUpChime();
        }
        break;
      case 'round_started':
        this.playRoundStinger();
        break;
      case 'zombie_groan':
        this.playZombieGroan();
        break;
      default:
        break;
    }
  };

  updateHeartbeat(dt: number, hp: number, maxHp: number, playing: boolean): void {
    if (!playing || hp <= 0 || hp / maxHp > 0.48) {
      this.heartbeatTimer = 0;
      return;
    }
    this.heartbeatTimer -= dt;
    if (this.heartbeatTimer <= 0) {
      this.playHeartbeat();
      this.heartbeatTimer = hp / maxHp < 0.25 ? 0.55 : 0.85;
    }
  }

  private playGunshot(profile: SoundProfile, upgraded: boolean): void {
    const ctx = this.audio.getContext();
    const master = this.audio.getMaster();
    const noiseBuf = this.audio.getNoiseBuffer();
    if (!ctx || !master || !noiseBuf) return;

    const now = ctx.currentTime;

    if (profile === 'wonder') {
      // Iconic sci-fi Ray Blaster zap sweep
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = upgraded ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(upgraded ? 1280 : 980, now);
      osc.frequency.exponentialRampToValueAtTime(160, now + 0.19);
      gain.gain.setValueAtTime(0.32, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.21);
      osc.connect(gain);
      gain.connect(master);
      osc.start(now);
      osc.stop(now + 0.22);
      return;
    }

    if (profile === 'tesla') {
      // High-voltage Tesla Arc Cannon discharge crack + downward electric buzz
      const noise = ctx.createBufferSource();
      noise.buffer = noiseBuf;
      const filter = ctx.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.setValueAtTime(1800, now);
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.38, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
      noise.connect(filter);
      filter.connect(nGain);
      nGain.connect(master);
      noise.start(now);
      noise.stop(now + 0.28);

      const zap = ctx.createOscillator();
      const zGain = ctx.createGain();
      zap.type = 'sawtooth';
      zap.frequency.setValueAtTime(upgraded ? 1680 : 1240, now);
      zap.frequency.exponentialRampToValueAtTime(140, now + 0.25);
      zGain.gain.setValueAtTime(0.28, now);
      zGain.gain.exponentialRampToValueAtTime(0.001, now + 0.27);
      zap.connect(zGain);
      zGain.connect(master);
      zap.start(now);
      zap.stop(now + 0.28);
      return;
    }

    // Filtered noise burst for ballistic crack
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';

    let freq = 1100;
    let duration = 0.12;
    let vol = 0.34;
    let bodyStart = 180;

    if (profile === 'sniper') {
      freq = 1650;
      duration = 0.28;
      vol = 0.56;
      bodyStart = 140;
    } else if (profile === 'shotgun') {
      freq = 680;
      duration = 0.22;
      vol = 0.52;
      bodyStart = 125;
    } else if (profile === 'auto_shotgun') {
      freq = 760;
      duration = 0.16;
      vol = 0.44;
      bodyStart = 145;
    } else if (profile === 'heavy_lmg') {
      freq = 820;
      duration = 0.11;
      vol = 0.36;
      bodyStart = 135;
    } else if (profile === 'burst_rifle') {
      freq = 1280;
      duration = 0.1;
      vol = 0.34;
      bodyStart = 185;
    } else if (profile === 'rifle' || profile === 'lmg') {
      freq = 920;
      duration = 0.15;
      vol = 0.38;
      bodyStart = 155;
    } else if (profile === 'smg') {
      freq = 1450;
      duration = 0.085;
      vol = 0.28;
      bodyStart = 210;
    }

    filter.frequency.setValueAtTime(freq, now);
    filter.Q.value = profile === 'sniper' ? 0.65 : 0.9;

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(vol, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(master);
    noise.start(now);
    noise.stop(now + duration);

    // Low-end punch thump
    const body = ctx.createOscillator();
    const bGain = ctx.createGain();
    body.type = 'triangle';
    body.frequency.setValueAtTime(bodyStart, now);
    body.frequency.exponentialRampToValueAtTime(36, now + duration * 0.85);
    bGain.gain.setValueAtTime(vol * 0.78, now);
    bGain.gain.exponentialRampToValueAtTime(0.001, now + duration * 0.9);
    body.connect(bGain);
    bGain.connect(master);
    body.start(now);
    body.stop(now + duration);

    // Pack-a-Punch signature sci-fi laser harmonic overtone!
    if (upgraded) {
      const laser = ctx.createOscillator();
      const lGain = ctx.createGain();
      laser.type = 'sine';
      laser.frequency.setValueAtTime(profile === 'sniper' ? 1820 : 1450, now);
      laser.frequency.exponentialRampToValueAtTime(340, now + 0.15);
      lGain.gain.setValueAtTime(0.16, now);
      lGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      laser.connect(lGain);
      lGain.connect(master);
      laser.start(now);
      laser.stop(now + 0.17);
    }
  }

  private playLightningChain(chainHops: number, upgraded: boolean): void {
    const ctx = this.audio.getContext();
    const master = this.audio.getMaster();
    if (!ctx || !master) return;
    const now = ctx.currentTime;
    const count = Math.max(1, Math.min(6, chainHops));
    for (let i = 0; i < count; i++) {
      const start = now + i * 0.035;
      const baseFreq = (upgraded ? 1600 : 1150) + (i % 2) * 320;
      this.playTone(ctx, master, baseFreq, start, 0.06, 0.14, 'sawtooth');
    }
  }

  private playReloadCue(profile: SoundProfile, finished: boolean): void {
    const ctx = this.audio.getContext();
    const master = this.audio.getMaster();
    if (!ctx || !master) return;
    const now = ctx.currentTime;

    if (profile === 'tesla' || profile === 'wonder') {
      this.playTone(ctx, master, finished ? 920 : 380, now, 0.11, 0.16, 'sine');
      if (finished) {
        this.playTone(ctx, master, 1380, now + 0.08, 0.14, 0.15, 'triangle');
      }
      return;
    }

    if (profile === 'heavy_lmg' || profile === 'lmg' || profile === 'sniper') {
      // Heavy metallic bolt/feed-tray clank
      this.playClick(finished ? 420 : 280, 0.07, 0.22);
      if (finished) {
        setTimeout(() => this.playClick(680, 0.06, 0.2), 95);
      }
      return;
    }

    if (!finished) {
      this.playClick(520, 0.05, 0.15);
    } else {
      this.playClick(760, 0.04, 0.18);
      setTimeout(() => this.playClick(1120, 0.05, 0.16), 70);
    }
  }

  private playClick(freq: number, dur: number, vol: number): void {
    const ctx = this.audio.getContext();
    const master = this.audio.getMaster();
    if (!ctx || !master) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.5, now + dur);
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(now);
    osc.stop(now + dur + 0.01);
  }

  private playMeleeSlash(): void {
    const ctx = this.audio.getContext();
    const master = this.audio.getMaster();
    const noiseBuf = this.audio.getNoiseBuffer();
    if (!ctx || !master || !noiseBuf) return;
    const now = ctx.currentTime;

    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(2400, now);
    filter.frequency.exponentialRampToValueAtTime(520, now + 0.14);
    filter.Q.value = 1.6;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.28, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    src.start(now);
    src.stop(now + 0.16);
  }

  private playZombieHit(isCrit: boolean, killed: boolean): void {
    const ctx = this.audio.getContext();
    const master = this.audio.getMaster();
    if (!ctx || !master) return;
    const now = ctx.currentTime;

    // Fleshy thud
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(isCrit ? 320 : 190, now);
    osc.frequency.exponentialRampToValueAtTime(65, now + 0.07);
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    osc.connect(gain);
    gain.connect(master);
    osc.start(now);
    osc.stop(now + 0.09);

    // Crisp headshot / crit metallic crunch ping
    if (isCrit) {
      const ping = ctx.createOscillator();
      const pGain = ctx.createGain();
      ping.type = 'triangle';
      ping.frequency.setValueAtTime(killed ? 1560 : 1240, now);
      ping.frequency.exponentialRampToValueAtTime(640, now + 0.09);
      pGain.gain.setValueAtTime(0.24, now);
      pGain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      ping.connect(pGain);
      pGain.connect(master);
      ping.start(now);
      ping.stop(now + 0.11);
    }
  }

  private playExplosion(intensity: number): void {
    const ctx = this.audio.getContext();
    const master = this.audio.getMaster();
    const noiseBuf = this.audio.getNoiseBuffer();
    if (!ctx || !master || !noiseBuf) return;
    const now = ctx.currentTime;
    const dur = 0.4 + intensity * 0.55;

    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(900, now);
    filter.frequency.exponentialRampToValueAtTime(90, now + dur);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.55 * intensity, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    src.start(now);
    src.stop(now + dur);
  }

  private playPlayerHit(): void {
    const ctx = this.audio.getContext();
    const master = this.audio.getMaster();
    if (!ctx || !master) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.22);
    gain.gain.setValueAtTime(0.35, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(gain);
    gain.connect(master);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  private playWoodSound(isRepair: boolean): void {
    const ctx = this.audio.getContext();
    const master = this.audio.getMaster();
    if (!ctx || !master) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = isRepair ? 'triangle' : 'sawtooth';
    osc.frequency.setValueAtTime(isRepair ? 280 : 165, now);
    osc.frequency.exponentialRampToValueAtTime(isRepair ? 140 : 72, now + 0.11);
    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(gain);
    gain.connect(master);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  private playDoorOpen(): void {
    this.playExplosion(0.35);
    this.playCashRegister();
  }

  private playCashRegister(): void {
    const ctx = this.audio.getContext();
    const master = this.audio.getMaster();
    if (!ctx || !master) return;
    const now = ctx.currentTime;
    this.playTone(ctx, master, 1046.5, now, 0.08, 0.16, 'sine');
    this.playTone(ctx, master, 1568, now + 0.06, 0.16, 0.18, 'sine');
  }

  private playPowerOn(): void {
    const ctx = this.audio.getContext();
    const master = this.audio.getMaster();
    if (!ctx || !master) return;
    const now = ctx.currentTime;

    // Mechanical heavy breaker clunk
    this.playTone(ctx, master, 130, now, 0.09, 0.34, 'square');
    this.playTone(ctx, master, 75, now + 0.03, 0.12, 0.32, 'triangle');

    // Rising electrical generator + fluorescent ballast hum
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(55, now + 0.06);
    osc.frequency.exponentialRampToValueAtTime(240, now + 0.85);
    gain.gain.setValueAtTime(0.001, now + 0.06);
    gain.gain.linearRampToValueAtTime(0.24, now + 0.18);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.05);
    osc.connect(gain);
    gain.connect(master);
    osc.start(now + 0.06);
    osc.stop(now + 1.08);

    // Brief fluorescent startup crackle chimes
    this.playTone(ctx, master, 880, now + 0.38, 0.07, 0.1, 'sine');
    this.playTone(ctx, master, 1320, now + 0.62, 0.14, 0.12, 'sine');
  }

  private playMysteryBoxJingle(): void {
    const ctx = this.audio.getContext();
    const master = this.audio.getMaster();
    if (!ctx || !master) return;
    const now = ctx.currentTime;
    const notes = [523.25, 622.25, 783.99, 698.46, 932.33, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.playTone(ctx, master, n, now + idx * 0.16, 0.18, 0.14, 'triangle');
    });
  }

  private playPerkJingle(): void {
    const ctx = this.audio.getContext();
    const master = this.audio.getMaster();
    if (!ctx || !master) return;
    const now = ctx.currentTime;
    const notes = [440, 554.37, 659.25, 880];
    notes.forEach((n, idx) => {
      this.playTone(ctx, master, n, now + idx * 0.1, 0.2, 0.18, 'triangle');
    });
  }

  private playUpgradeFanfare(): void {
    const ctx = this.audio.getContext();
    const master = this.audio.getMaster();
    if (!ctx || !master) return;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((n, idx) => {
      this.playTone(ctx, master, n, now + idx * 0.08, 0.24, 0.17, 'sawtooth');
    });
  }

  private playPowerUpChime(): void {
    const ctx = this.audio.getContext();
    const master = this.audio.getMaster();
    if (!ctx || !master) return;
    const now = ctx.currentTime;
    this.playTone(ctx, master, 587.33, now, 0.15, 0.2, 'sine');
    this.playTone(ctx, master, 880, now + 0.09, 0.25, 0.22, 'sine');
  }

  private playRoundStinger(): void {
    const ctx = this.audio.getContext();
    const master = this.audio.getMaster();
    if (!ctx || !master) return;
    const now = ctx.currentTime;
    // Eerie minor second / tritone zombies chord swell
    [110, 155.56, 164.81].forEach((freq) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.12, now + 0.35);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 1.6);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(master);
      osc.start(now);
      osc.stop(now + 1.65);
    });
  }

  private playGameOverChord(): void {
    const ctx = this.audio.getContext();
    const master = this.audio.getMaster();
    if (!ctx || !master) return;
    const now = ctx.currentTime;
    [220, 207.65, 164.81, 110].forEach((freq, i) => {
      this.playTone(ctx, master, freq, now + i * 0.22, 0.55, 0.18, 'sawtooth');
    });
  }

  private playHeartbeat(): void {
    const ctx = this.audio.getContext();
    const master = this.audio.getMaster();
    if (!ctx || !master) return;
    const now = ctx.currentTime;
    this.playTone(ctx, master, 62, now, 0.12, 0.35, 'sine');
    this.playTone(ctx, master, 52, now + 0.16, 0.14, 0.25, 'sine');
  }

  private playZombieGroan(): void {
    const ctx = this.audio.getContext();
    const master = this.audio.getMaster();
    if (!ctx || !master) return;
    const now = ctx.currentTime;
    if (now - this.lastGroanTime < 1.8) return;
    this.lastGroanTime = now;

    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    const base = 78 + Math.random() * 34;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.linearRampToValueAtTime(base * 0.78, now + 0.42);
    filter.type = 'bandpass';
    filter.frequency.value = 310;
    filter.Q.value = 3.2;

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    osc.start(now);
    osc.stop(now + 0.48);
  }

  private playTone(
    ctx: AudioContext,
    dest: AudioNode,
    freq: number,
    startTime: number,
    duration: number,
    vol: number,
    type: OscillatorType
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);
    gain.gain.setValueAtTime(vol, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);
    osc.connect(gain);
    gain.connect(dest);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }
}
