import type { StorageAdapter } from '../ui/shopState';

export interface CrazyGamesUser {
  username: string;
  profilePictureUrl?: string;
}

export interface AdCallbacks {
  adStarted?: () => void;
  adFinished?: () => void;
  adError?: (error: unknown) => void;
}

interface CrazyGamesSdkV3 {
  environment?: 'crazygames' | 'local' | 'disabled';
  init(): Promise<void>;
  game: {
    loadingStart(): void;
    loadingStop(): void;
    gameplayStart(): void;
    gameplayStop(): void;
    happytime(): void;
    settings?: {
      muteAudio?: boolean;
    };
    addSettingsChangeListener?(cb: (settings: { muteAudio?: boolean }) => void): void;
    isInstantMultiplayer?: boolean;
    getInviteParam?(param: string): string | null;
    inviteLink?(params: Record<string, string>): string;
    updateRoom?(room: Record<string, unknown>): void;
    leftRoom?(): void;
    showInviteButton?(params: Record<string, string>): void;
    hideInviteButton?(): void;
    addJoinRoomListener?(cb: (inviteParams: Record<string, string>) => void): void;
  };
  ad: {
    requestAd(type: 'midgame' | 'rewarded', callbacks: AdCallbacks): void;
  };
  user: {
    isUserAccountAvailable: boolean;
    getUser(): Promise<CrazyGamesUser | null>;
    addAuthListener?(cb: (user: CrazyGamesUser | null) => void): void;
    systemInfo?: {
      device?: {
        type?: 'desktop' | 'tablet' | 'mobile';
      };
    };
  };
  data: {
    getItem(key: string): string | null;
    setItem(key: string, value: string): void;
    removeItem?(key: string): void;
  };
}

declare global {
  interface Window {
    CrazyGames?: {
      SDK?: CrazyGamesSdkV3;
    };
  }
}

const MIDGAME_COOLDOWN_MS = 180_000; // 3-minute minimum client cooldown

class CrazyGamesPlatform {
  private initialized = false;
  private available = false;
  private gameplayActive = false;
  private lastMidgameAdAt = -Infinity;

  private getSdk(): CrazyGamesSdkV3 | null {
    try {
      const sdk = window.CrazyGames?.SDK;
      if (!sdk) return null;
      if (sdk.environment === 'disabled') return null;
      return sdk;
    } catch {
      return null;
    }
  }

  public isAvailable(): boolean {
    return this.available && this.getSdk() !== null;
  }

  public async init(): Promise<void> {
    if (this.initialized) return;
    this.initialized = true;
    const sdk = this.getSdk();
    if (!sdk) {
      this.available = false;
      return;
    }
    try {
      let initCompleted = false;
      const initPromise = sdk
        .init()
        .then(() => {
          initCompleted = true;
        })
        .catch(() => {
          initCompleted = false;
        });
      await Promise.race([
        initPromise,
        new Promise<void>((resolve) => window.setTimeout(resolve, 1500)),
      ]);
      this.available = initCompleted && sdk.environment !== 'disabled';
    } catch {
      this.available = false;
    }
  }

  public isPortalMuted(): boolean {
    try {
      const urlMuted = new URLSearchParams(window.location.search).get('muteAudio');
      if (urlMuted === 'true') return true;
    } catch {
      // Ignore URL parse errors
    }
    const sdk = this.getSdk();
    if (!sdk || !this.available) return false;
    try {
      return Boolean(sdk.game.settings?.muteAudio);
    } catch {
      return false;
    }
  }

  public addSettingsChangeListener(cb: (settings: { muteAudio?: boolean }) => void): void {
    const sdk = this.getSdk();
    if (!sdk || !this.available || !sdk.game.addSettingsChangeListener) return;
    try {
      sdk.game.addSettingsChangeListener((settings) => {
        cb(settings ?? {});
      });
    } catch {
      // Ignore
    }
  }

  public loadingStart(): void {
    const sdk = this.getSdk();
    if (!sdk || !this.available) return;
    try {
      sdk.game.loadingStart();
    } catch {
      // Ignore in local/offline environments
    }
  }

  public loadingStop(): void {
    const sdk = this.getSdk();
    if (!sdk || !this.available) return;
    try {
      sdk.game.loadingStop();
    } catch {
      // Ignore in local/offline environments
    }
  }

  public gameplayStart(): void {
    if (this.gameplayActive) return;
    this.gameplayActive = true;
    const sdk = this.getSdk();
    if (!sdk || !this.available) return;
    try {
      sdk.game.gameplayStart();
    } catch {
      // Ignore
    }
  }

  public gameplayStop(): void {
    if (!this.gameplayActive) return;
    this.gameplayActive = false;
    const sdk = this.getSdk();
    if (!sdk || !this.available) return;
    try {
      sdk.game.gameplayStop();
    } catch {
      // Ignore
    }
  }

  public happytime(): void {
    const sdk = this.getSdk();
    if (!sdk || !this.available) return;
    try {
      sdk.game.happytime();
    } catch {
      // Ignore
    }
  }

  public requestMidgameAd(callbacks: AdCallbacks = {}): boolean {
    const now = Date.now();
    if (now - this.lastMidgameAdAt < MIDGAME_COOLDOWN_MS) {
      return false;
    }
    const sdk = this.getSdk();
    if (!sdk || !this.available) {
      return false;
    }
    this.lastMidgameAdAt = now;
    this.gameplayStop();
    try {
      sdk.ad.requestAd('midgame', {
        adStarted: () => callbacks.adStarted?.(),
        adFinished: () => callbacks.adFinished?.(),
        adError: (err) => callbacks.adError?.(err),
      });
      return true;
    } catch (err) {
      callbacks.adError?.(err);
      return false;
    }
  }

  public requestRewardedAd(callbacks: AdCallbacks): boolean {
    const sdk = this.getSdk();
    if (!sdk || !this.available) {
      return false;
    }
    this.gameplayStop();
    try {
      sdk.ad.requestAd('rewarded', {
        adStarted: () => callbacks.adStarted?.(),
        adFinished: () => callbacks.adFinished?.(),
        adError: (err) => callbacks.adError?.(err),
      });
      return true;
    } catch (err) {
      callbacks.adError?.(err);
      return false;
    }
  }

  public async getUser(): Promise<CrazyGamesUser | null> {
    const sdk = this.getSdk();
    if (!sdk || !this.available) return null;
    try {
      if (!sdk.user.isUserAccountAvailable) return null;
      return await sdk.user.getUser();
    } catch {
      return null;
    }
  }

  public addAuthListener(cb: (user: CrazyGamesUser | null) => void): void {
    const sdk = this.getSdk();
    if (!sdk || !this.available || !sdk.user.addAuthListener) return;
    try {
      sdk.user.addAuthListener((user) => cb(user ?? null));
    } catch {
      // Ignore
    }
  }

  public createCloudStorageAdapter(): StorageAdapter {
    return {
      getItem: (key: string): string | null => {
        const sdk = this.getSdk();
        if (sdk && this.available) {
          try {
            const cloudVal = sdk.data.getItem(key);
            if (cloudVal !== null && cloudVal !== undefined) {
              return cloudVal;
            }
          } catch {
            // Fall through to localStorage
          }
        }
        try {
          return localStorage.getItem(key);
        } catch {
          return null;
        }
      },
      setItem: (key: string, value: string): void => {
        try {
          localStorage.setItem(key, value);
        } catch {
          // Ignore localStorage quota/restriction errors
        }
        const sdk = this.getSdk();
        if (sdk && this.available) {
          try {
            sdk.data.setItem(key, value);
          } catch {
            // Ignore cloud save errors
          }
        }
      },
    };
  }

  public isMobileOrTabletDevice(): boolean {
    if (this.available) {
      const sdk = this.getSdk();
      try {
        const deviceType = sdk?.user?.systemInfo?.device?.type;
        if (deviceType === 'mobile' || deviceType === 'tablet') {
          return true;
        }
        if (deviceType === 'desktop') {
          return false;
        }
      } catch {
        // Ignore SDK access errors on non-CrazyGames hosts
      }
    }
    return window.matchMedia('(pointer: coarse)').matches;
  }

  // CrazyGames "Play with Friends" / Multiplayer Hooks
  public isInstantMultiplayer(): boolean {
    const sdk = this.getSdk();
    if (!sdk || !this.available) return false;
    try {
      return Boolean(sdk.game.isInstantMultiplayer);
    } catch {
      return false;
    }
  }

  public getInviteRoomId(): string | null {
    const sdk = this.getSdk();
    if (sdk && this.available && sdk.game.getInviteParam) {
      try {
        const param = sdk.game.getInviteParam('roomId');
        if (param) return param.trim().toUpperCase();
      } catch {
        // Fall through to URL query param
      }
    }
    try {
      const urlParam = new URLSearchParams(window.location.search).get('roomId');
      return urlParam ? urlParam.trim().toUpperCase() : null;
    } catch {
      return null;
    }
  }

  public createInviteLink(roomId: string): string {
    const sdk = this.getSdk();
    if (sdk && this.available && sdk.game.inviteLink) {
      try {
        const link = sdk.game.inviteLink({ roomId });
        if (link) return link;
      } catch {
        // Fall through to URL query fallback
      }
    }
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('roomId', roomId);
      return url.toString();
    } catch {
      return `?roomId=${encodeURIComponent(roomId)}`;
    }
  }

  public setRoomState(room: Record<string, unknown>): void {
    const sdk = this.getSdk();
    if (!sdk || !this.available || !sdk.game.updateRoom) return;
    try {
      sdk.game.updateRoom(room);
    } catch {
      // Ignore
    }
  }

  public leftRoom(): void {
    const sdk = this.getSdk();
    if (!sdk || !this.available || !sdk.game.leftRoom) return;
    try {
      sdk.game.leftRoom();
    } catch {
      // Ignore
    }
  }

  public showInviteButton(roomId: string): void {
    const sdk = this.getSdk();
    if (!sdk || !this.available || !sdk.game.showInviteButton) return;
    try {
      sdk.game.showInviteButton({ roomId });
    } catch {
      // Ignore
    }
  }

  public hideInviteButton(): void {
    const sdk = this.getSdk();
    if (!sdk || !this.available || !sdk.game.hideInviteButton) return;
    try {
      sdk.game.hideInviteButton();
    } catch {
      // Ignore
    }
  }

  public addJoinRoomListener(cb: (roomId: string) => void): void {
    const sdk = this.getSdk();
    if (!sdk || !this.available || !sdk.game.addJoinRoomListener) return;
    try {
      sdk.game.addJoinRoomListener((params) => {
        const roomId = params?.roomId;
        if (roomId && typeof roomId === 'string') {
          cb(roomId.trim().toUpperCase());
        }
      });
    } catch {
      // Ignore
    }
  }
}

export const crazyGames = new CrazyGamesPlatform();
