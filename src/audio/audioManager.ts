export type BgmId = 'menu' | 'duel';

export type SfxId =
  | 'shoot'
  | 'bounce'
  | 'overcharge'
  | 'hit'
  | 'hit_heavy'
  | 'dash'
  | 'parry'
  | 'ko'
  | 'pillar_break'
  | 'card_pick'
  | 'ui_click'
  | 'shop_buy'
  | 'victory';

export const BOUNCE_PITCH_SCALE = [1.0, 1.18, 1.36, 1.55] as const;

const BGM_PATHS: Record<BgmId, string> = {
  menu: './audio/bgm/menu.mp3',
  duel: './audio/bgm/duel.mp3',
};

const SFX_PATHS: Record<SfxId, string> = {
  shoot: './audio/sfx/shoot.mp3',
  bounce: './audio/sfx/bounce.mp3',
  overcharge: './audio/sfx/overcharge.mp3',
  hit: './audio/sfx/hit.mp3',
  hit_heavy: './audio/sfx/hit_heavy.mp3',
  dash: './audio/sfx/dash.mp3',
  parry: './audio/sfx/parry.mp3',
  ko: './audio/sfx/ko.mp3',
  pillar_break: './audio/sfx/pillar_break.mp3',
  card_pick: './audio/sfx/card_pick.mp3',
  ui_click: './audio/sfx/ui_click.mp3',
  shop_buy: './audio/sfx/shop_buy.mp3',
  victory: './audio/sfx/victory.mp3',
};

const STORAGE_KEY = 'ricochet_duel_audio_prefs';

interface AudioPrefs {
  muted: boolean;
  sfxVolume: number;
  bgmVolume: number;
}

export interface PlaySfxOptions {
  pitch?: number;
  volume?: number;
}

class AudioManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private bgmGain: GainNode | null = null;

  private buffers = new Map<string, AudioBuffer | null>();
  private loading = new Map<string, Promise<AudioBuffer | null>>();
  private warnedMissing = new Set<string>();

  private currentBgmId: BgmId | null = null;
  private currentBgmSource: AudioBufferSourceNode | null = null;
  private desiredBgmId: BgmId | null = null;

  private userMuted = false;
  private portalMuted = false;
  private adPaused = false;
  private tabHidden = false;
  private sfxVolume = 0.85;
  private bgmVolume = 0.45;
  private unlocked = false;

  constructor() {
    this.loadPrefs();
    this.setupAutoplayUnlock();
    this.setupVisibilityHandler();
  }

  private loadPrefs(): void {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<AudioPrefs>;
      if (typeof parsed.muted === 'boolean') this.userMuted = parsed.muted;
      if (typeof parsed.sfxVolume === 'number' && Number.isFinite(parsed.sfxVolume)) {
        this.sfxVolume = Math.max(0, Math.min(1, parsed.sfxVolume));
      }
      if (typeof parsed.bgmVolume === 'number' && Number.isFinite(parsed.bgmVolume)) {
        this.bgmVolume = Math.max(0, Math.min(1, parsed.bgmVolume));
      }
    } catch {
      // Ignore storage errors in restricted environments
    }
  }

  private savePrefs(): void {
    try {
      const prefs: AudioPrefs = {
        muted: this.userMuted,
        sfxVolume: this.sfxVolume,
        bgmVolume: this.bgmVolume,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
    } catch {
      // Ignore storage errors
    }
  }

  private ensureContext(): AudioContext | null {
    if (this.ctx) return this.ctx;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.sfxGain = this.ctx.createGain();
    this.bgmGain = this.ctx.createGain();

    this.sfxGain.connect(this.masterGain);
    this.bgmGain.connect(this.masterGain);
    this.masterGain.connect(this.ctx.destination);

    this.applyGains();
    return this.ctx;
  }

  public isEffectivelyMuted(): boolean {
    return this.userMuted || this.portalMuted || this.adPaused || this.tabHidden;
  }

  private applyGains(): void {
    if (!this.ctx || !this.masterGain || !this.sfxGain || !this.bgmGain) return;
    const now = this.ctx.currentTime;
    const master = this.isEffectivelyMuted() ? 0 : 1;
    this.masterGain.gain.setValueAtTime(master, now);
    this.sfxGain.gain.setValueAtTime(this.sfxVolume, now);
    this.bgmGain.gain.setValueAtTime(this.bgmVolume, now);
  }

  private setupAutoplayUnlock(): void {
    const unlock = (): void => {
      const ctx = this.ensureContext();
      if (!ctx) return;
      if (ctx.state === 'suspended') {
        void ctx.resume().then(() => {
          this.unlocked = true;
          if (this.desiredBgmId && !this.currentBgmSource) {
            void this.playBgm(this.desiredBgmId);
          }
        }).catch(() => {
          // Ignore resume errors
        });
      } else {
        this.unlocked = true;
        if (this.desiredBgmId && !this.currentBgmSource) {
          void this.playBgm(this.desiredBgmId);
        }
      }
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };

    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
  }

  private setupVisibilityHandler(): void {
    document.addEventListener('visibilitychange', () => {
      this.tabHidden = document.hidden;
      this.syncContextPlayback();
    });
  }

  private syncContextPlayback(): void {
    this.applyGains();
    if (!this.ctx) return;
    if (this.adPaused || this.tabHidden) {
      if (this.ctx.state === 'running') {
        void this.ctx.suspend().catch(() => {});
      }
    } else if (this.unlocked && this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
  }

  private async loadBuffer(path: string): Promise<AudioBuffer | null> {
    if (this.buffers.has(path)) {
      return this.buffers.get(path) ?? null;
    }
    const existing = this.loading.get(path);
    if (existing) return existing;

    const promise = (async (): Promise<AudioBuffer | null> => {
      const ctx = this.ensureContext();
      if (!ctx) return null;
      try {
        const res = await fetch(path);
        if (!res.ok) {
          this.warnMissing(path, `HTTP ${res.status}`);
          this.buffers.set(path, null);
          return null;
        }
        const arrayBuffer = await res.arrayBuffer();
        const decoded = await ctx.decodeAudioData(arrayBuffer);
        this.buffers.set(path, decoded);
        return decoded;
      } catch (err) {
        this.warnMissing(path, err instanceof Error ? err.message : 'load failed');
        this.buffers.set(path, null);
        return null;
      } finally {
        this.loading.delete(path);
      }
    })();

    this.loading.set(path, promise);
    return promise;
  }

  private warnMissing(path: string, reason: string): void {
    if (this.warnedMissing.has(path)) return;
    this.warnedMissing.add(path);
    console.warn(`[AudioManager] Missing or unreadable audio "${path}" (${reason}); continuing silently.`);
  }

  public preloadAll(): void {
    for (const path of Object.values(SFX_PATHS)) {
      void this.loadBuffer(path);
    }
    for (const path of Object.values(BGM_PATHS)) {
      void this.loadBuffer(path);
    }
  }

  public async playSfx(id: SfxId, opts: PlaySfxOptions = {}): Promise<void> {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain || !this.unlocked || this.isEffectivelyMuted()) {
      return;
    }
    const path = SFX_PATHS[id];
    const buffer = await this.loadBuffer(path);
    if (!buffer) return;

    try {
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      if (opts.pitch !== undefined) {
        source.playbackRate.value = Math.max(0.25, Math.min(4.0, opts.pitch));
      }

      if (opts.volume !== undefined && opts.volume !== 1) {
        const gain = ctx.createGain();
        gain.gain.value = Math.max(0, Math.min(2, opts.volume));
        source.connect(gain);
        gain.connect(this.sfxGain);
      } else {
        source.connect(this.sfxGain);
      }

      source.start(0);
    } catch {
      // Never throw from SFX playback
    }
  }

  public playBounceSfx(bounceCount: number): void {
    const idx = Math.max(0, Math.min(BOUNCE_PITCH_SCALE.length - 1, bounceCount - 1));
    void this.playSfx('bounce', { pitch: BOUNCE_PITCH_SCALE[idx] });
  }

  public async playSfxOverride(
    sfxOverride: string | undefined,
    fallbackId: SfxId,
    opts: PlaySfxOptions = {},
  ): Promise<void> {
    if (!sfxOverride) {
      return this.playSfx(fallbackId, opts);
    }
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain || !this.unlocked || this.isEffectivelyMuted()) {
      return;
    }
    const cleanName = sfxOverride.endsWith('.mp3') ? sfxOverride : `${sfxOverride}.mp3`;
    const buffer = await this.loadBuffer(`./audio/sfx/${cleanName}`);
    if (!buffer) {
      return this.playSfx(fallbackId, opts);
    }
    try {
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      if (opts.pitch !== undefined) {
        source.playbackRate.value = Math.max(0.25, Math.min(4.0, opts.pitch));
      }
      source.connect(this.sfxGain);
      source.start(0);
    } catch {
      // Never throw
    }
  }

  public async playBgm(id: BgmId): Promise<void> {
    this.desiredBgmId = id;
    const ctx = this.ensureContext();
    if (!ctx || !this.bgmGain || !this.unlocked) return;

    if (this.currentBgmId === id && this.currentBgmSource) return;

    const buffer = await this.loadBuffer(BGM_PATHS[id]);
    if (!buffer) return;

    // Ensure desiredBgmId did not change while awaiting
    if (this.desiredBgmId !== id) return;

    this.stopBgm();

    try {
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      source.connect(this.bgmGain);
      source.start(0);
      this.currentBgmId = id;
      this.currentBgmSource = source;
    } catch {
      // Never throw from BGM playback
    }
  }

  public stopBgm(): void {
    if (this.currentBgmSource) {
      try {
        this.currentBgmSource.stop();
        this.currentBgmSource.disconnect();
      } catch {
        // Ignore already-stopped source
      }
      this.currentBgmSource = null;
      this.currentBgmId = null;
    }
  }

  public isMuted(): boolean {
    return this.userMuted || this.portalMuted;
  }

  public isUserMuted(): boolean {
    return this.userMuted;
  }

  public isPortalMuted(): boolean {
    return this.portalMuted;
  }

  public setMuted(muted: boolean): void {
    this.userMuted = muted;
    this.applyGains();
    this.savePrefs();
  }

  public toggleMute(): boolean {
    this.setMuted(!this.userMuted);
    return this.isMuted();
  }

  public setPortalMuted(muted: boolean): void {
    this.portalMuted = muted;
    this.applyGains();
  }

  public setAdPaused(paused: boolean): void {
    this.adPaused = paused;
    this.syncContextPlayback();
  }

  public getSfxVolume(): number {
    return this.sfxVolume;
  }

  public setSfxVolume(vol: number): void {
    this.sfxVolume = Math.max(0, Math.min(1, vol));
    this.applyGains();
    this.savePrefs();
  }

  public getBgmVolume(): number {
    return this.bgmVolume;
  }

  public setBgmVolume(vol: number): void {
    this.bgmVolume = Math.max(0, Math.min(1, vol));
    this.applyGains();
    this.savePrefs();
  }

  public pauseAll(): void {
    this.setAdPaused(true);
  }

  public resumeAll(): void {
    this.setAdPaused(false);
  }
}

export const audioManager = new AudioManager();
