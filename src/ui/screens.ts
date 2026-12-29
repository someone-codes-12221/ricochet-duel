import type { BotTier } from '../ai/bot';
import { audioManager } from '../audio/audioManager';
import { crazyGames } from '../platform/crazygames';
import type { PurchaseProvider } from '../platform/store';
import {
  createDeathMorphEffect,
  paintBulletHead,
  paintBulletTrail,
  paintDeathMorph,
  paintParryBurst,
  paintPuckSkin,
  spawnBounceStamp,
  triggerKillFx,
  triggerParryFx,
} from '../render/cosmetics';
import { FxManager } from '../render/fx';
import {
  COSMETIC_CATALOG,
  COSMETIC_MAP,
  type CosmeticCategory,
  type CosmeticDef,
  type CosmeticId,
  type KillFxId,
  type ParryFxId,
  type ShopStateManager,
  type SkinId,
  type TrailId,
} from './shopState';

export type GameMode = 'bot' | 'local2p' | 'online';

export interface TitleScreenCallbacks {
  onStartMatch: (mode: GameMode, botTier: BotTier) => void;
  onQuickplay: () => void;
  onCreateFriendRoom: (roomId: string) => void;
  onJoinFriendRoom: (roomId: string) => void;
  onCancelOnline: () => void;
  onTierChange?: (tier: BotTier) => void;
  onOpenShop: () => void;
}

export interface PauseScreenCallbacks {
  onResume: () => void;
  onRestart: () => void;
  onMainMenu: () => void;
}

const TIERS: readonly BotTier[] = ['ROOKIE', 'SHARP', 'TRICKSHOT'];

const CATEGORY_TABS: readonly { id: CosmeticCategory; label: string }[] = [
  { id: 'skin', label: 'SKINS' },
  { id: 'trail', label: 'TRAILS' },
  { id: 'killFx', label: 'KILL FX' },
  { id: 'parryFx', label: 'PARRY FX' },
];

function injectSharedUiStyles(): void {
  const existing = document.getElementById('rd-ui-styles');
  if (existing) existing.remove();
  const style = document.createElement('style');
  style.id = 'rd-ui-styles';
  style.textContent = `
    .rd-overlay {
      position: fixed;
      inset: 0;
      width: 100dvw;
      height: 100dvh;
      z-index: 20;
      display: flex;
      flex-direction: column;
      padding: max(8px, env(safe-area-inset-top)) max(12px, env(safe-area-inset-right))
        max(8px, env(safe-area-inset-bottom)) max(12px, env(safe-area-inset-left));
      background: radial-gradient(circle at 50% 40%, rgba(17, 19, 25, 0.72), rgba(9, 10, 14, 0.88));
      box-sizing: border-box;
      overflow: hidden;
      overflow-x: hidden;
    }
    .rd-overlay.rd-hidden { display: none; }

    .rd-topbar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      flex-shrink: 0;
      z-index: 2;
    }
    .rd-topbar-group {
      display: flex;
      align-items: center;
      gap: 6px;
      position: relative;
      flex-wrap: wrap;
    }
    .rd-pill-btn {
      font-family: var(--font-game);
      font-size: clamp(13px, 2vw, 18px);
      padding: 6px 12px;
      min-height: 36px;
      color: #F3F4F8;
      background: rgba(17, 19, 25, 0.92);
      border: 2px solid #2D3448;
      box-shadow: 3px 3px 0 #090A0E;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      box-sizing: border-box;
    }
    .rd-pill-btn:hover { border-color: #00E5FF; }
    .rd-pill-shards { border-color: #FFB800; color: #FFB800; }
    .rd-pill-streak { border-color: #FF2E63; color: #F3F4F8; cursor: default; }

    .rd-hub-grid {
      flex: 1;
      min-height: 0;
      display: grid;
      grid-template-columns: 1.2fr 0.95fr;
      gap: clamp(8px, 2vw, 22px);
      align-items: center;
      max-width: 1080px;
      width: 100%;
      margin: 0 auto;
    }

    .rd-hero-col {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: clamp(6px, 1.4dvh, 14px);
      text-align: center;
      min-width: 0;
    }
    .rd-title-logo {
      display: block;
      max-width: min(84vw, 460px);
      max-height: min(30dvh, 200px);
      width: auto;
      height: auto;
      object-fit: contain;
      filter: drop-shadow(0 6px 14px rgba(0, 0, 0, 0.7));
      pointer-events: none;
    }
    .rd-tier-row {
      display: flex;
      gap: 6px;
      justify-content: center;
      flex-wrap: wrap;
    }
    .rd-tier-pill {
      font-family: var(--font-menu-solid);
      font-size: clamp(14px, 2vw, 19px);
      letter-spacing: 0.06em;
      padding: 5px 13px;
      min-height: 36px;
      color: #9BA4B8;
      background: #151924;
      border: 2px solid #2D3448;
      box-shadow: 3px 3px 0 #090A0E;
      cursor: pointer;
    }
    .rd-tier-pill--active {
      background: #FFB800;
      color: #090A0E;
      border-color: #FFFFFF;
    }
    .rd-btn-row {
      display: flex;
      flex-wrap: wrap;
      gap: clamp(8px, 1.5vw, 12px);
      justify-content: center;
    }
    .rd-menu-btn {
      position: relative;
      font-family: var(--font-menu);
      font-size: clamp(20px, 3vw, 30px);
      letter-spacing: 0.06em;
      line-height: 1;
      padding: clamp(8px, 1.4dvh, 11px) clamp(16px, 2.5vw, 24px);
      min-height: 44px;
      color: #F3F4F8;
      background: #111319;
      border: 3px solid #00E5FF;
      box-shadow: 4px 4px 0 #090A0E;
      cursor: pointer;
      transition: transform 80ms ease, background 80ms ease, color 80ms ease;
    }
    .rd-menu-btn--secondary { border-color: #FF2E63; }
    .rd-menu-btn--amber { border-color: #FFB800; color: #FFB800; }
    .rd-menu-btn:hover, .rd-menu-btn:active {
      font-family: var(--font-menu-solid);
      background: #00E5FF;
      color: #090A0E;
      transform: translate(-2px, -2px);
      box-shadow: 6px 6px 0 #090A0E;
    }
    .rd-menu-btn--secondary:hover, .rd-menu-btn--secondary:active {
      background: #FF2E63;
      color: #FFFFFF;
    }
    .rd-menu-btn--amber:hover, .rd-menu-btn--amber:active {
      background: #FFB800;
      color: #090A0E;
    }
    .rd-dot-badge {
      position: absolute;
      top: -6px;
      right: -6px;
      width: 12px;
      height: 12px;
      border-radius: 50%;
      background: #2EE59D;
      border: 2px solid #090A0E;
    }

    .rd-side-col {
      display: flex;
      flex-direction: column;
      gap: 10px;
      min-width: 0;
    }
    .rd-mobile-bounties-btn {
      display: none;
    }
    .rd-card-panel {
      background: rgba(17, 19, 25, 0.92);
      border: 2px solid #2D3448;
      box-shadow: 4px 4px 0 #090A0E;
      padding: 10px 12px;
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .rd-panel-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      font-family: var(--font-game);
      font-size: clamp(14px, 2vw, 18px);
      color: #FFB800;
    }
    .rd-loadout-row {
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .rd-loadout-meta {
      flex: 1;
      font-family: system-ui, sans-serif;
      font-size: 12px;
      font-weight: 700;
      color: #D5DCEB;
      line-height: 1.35;
    }
    .rd-bounty-item {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      font-family: system-ui, sans-serif;
      font-size: 12px;
      font-weight: 700;
      color: #F3F4F8;
    }
    .rd-bounty-bar-wrap {
      height: 5px;
      background: #1B1F2A;
      margin-top: 2px;
      width: 100%;
    }
    .rd-bounty-bar-fill {
      height: 100%;
      background: #00E5FF;
    }
    .rd-mini-btn {
      font-family: var(--font-menu-solid);
      font-size: clamp(14px, 2vw, 16px);
      padding: 5px 12px;
      min-height: 36px;
      background: #182230;
      color: #00E5FF;
      border: 2px solid #00E5FF;
      cursor: pointer;
      flex-shrink: 0;
    }
    .rd-mini-btn--claim {
      background: #2EE59D;
      color: #090A0E;
      border-color: #FFFFFF;
    }

    /* Touch device tap targets & Local 2P hiding */
    @media (pointer: coarse) {
      .rd-pill-btn, .rd-tier-pill, .rd-mini-btn, .rd-menu-btn {
        min-height: 44px;
        min-width: 44px;
      }
      .rd-local2p-btn {
        display: none !important;
      }
    }

    /* Mobile Portrait (360x740 .. 430x932) */
    @media (max-width: 720px) and (orientation: portrait) {
      .rd-hub-grid {
        grid-template-columns: 1fr;
        align-content: center;
        gap: 12px;
      }
      .rd-title-logo {
        max-height: 18dvh;
        max-width: 82vw;
      }
      .rd-side-col {
        display: none;
      }
      .rd-mobile-bounties-btn {
        display: inline-flex;
      }
    }

    /* Short Mobile Landscape (640x360 .. 932x430) */
    @media (max-height: 500px) {
      .rd-overlay {
        padding: max(4px, env(safe-area-inset-top)) max(10px, env(safe-area-inset-right))
          max(4px, env(safe-area-inset-bottom)) max(10px, env(safe-area-inset-left));
      }
      .rd-title-logo {
        max-height: 24dvh;
      }
      .rd-hub-grid {
        gap: 10px;
      }
      .rd-card-panel {
        padding: 6px 8px;
        gap: 4px;
      }
    }

    /* Popovers & Modals */
    .rd-popover {
      position: absolute;
      top: 46px;
      right: 0;
      width: 220px;
      background: #111319;
      border: 2px solid #00E5FF;
      box-shadow: 5px 5px 0 #090A0E;
      padding: 12px;
      display: flex;
      flex-direction: column;
      gap: 8px;
      font-family: system-ui, sans-serif;
      font-size: 13px;
      font-weight: 700;
      color: #F3F4F8;
      z-index: 30;
    }
    .rd-popover.rd-hidden { display: none; }

    .rd-modal-backdrop {
      position: fixed;
      inset: 0;
      width: 100dvw;
      height: 100dvh;
      z-index: 40;
      background: rgba(9, 10, 14, 0.94);
      display: flex;
      align-items: center;
      justify-content: center;
      padding: max(8px, env(safe-area-inset-top)) max(10px, env(safe-area-inset-right))
        max(8px, env(safe-area-inset-bottom)) max(10px, env(safe-area-inset-left));
      box-sizing: border-box;
      overflow: hidden;
    }
    .rd-modal-backdrop.rd-hidden { display: none; }
    .rd-modal-box {
      width: min(920px, 100%);
      height: min(620px, 94dvh);
      background: #111319;
      border: 3px solid #F3F4F8;
      box-shadow: 8px 8px 0 #090A0E;
      display: flex;
      flex-direction: column;
      padding: clamp(8px, 2vw, 14px);
      gap: 8px;
      box-sizing: border-box;
      overflow: hidden;
    }

    /* Shop 2-Column Landscape / Stacked Portrait */
    .rd-shop-body {
      flex: 1;
      min-height: 0;
      display: grid;
      grid-template-columns: 0.42fr 0.58fr;
      gap: 10px;
    }
    .rd-shop-preview-col {
      background: #151924;
      border: 2px solid #2D3448;
      padding: 10px;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      min-height: 0;
    }
    .rd-shop-right-col {
      display: flex;
      flex-direction: column;
      gap: 8px;
      min-height: 0;
      min-width: 0;
    }
    .rd-shop-grid {
      flex: 1;
      min-height: 0;
      overflow-y: auto;
      overflow-x: hidden;
      -webkit-overflow-scrolling: touch;
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
      gap: 8px;
      padding-right: 4px;
      align-content: start;
    }
    .rd-shop-card {
      background: #151924;
      border: 2px solid #2D3448;
      padding: 8px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      gap: 5px;
      cursor: pointer;
    }
    .rd-shop-card--equipped { border-color: #2EE59D; }
    .rd-shop-card--selected {
      border-color: #00E5FF;
      box-shadow: inset 0 0 0 1px #00E5FF;
    }
    .rd-shop-action-btn {
      width: 100%;
      font-family: var(--font-menu-solid);
      font-size: clamp(18px, 2.4vw, 22px);
      letter-spacing: 0.05em;
      min-height: 44px;
      padding: 8px 12px;
      border: 2px solid #FFFFFF;
      cursor: pointer;
      box-shadow: 3px 3px 0 #090A0E;
    }
    .rd-shop-action-btn--buy { background: #FFB800; color: #090A0E; }
    .rd-shop-action-btn--confirm { background: #FF3B30; color: #FFFFFF; }
    .rd-shop-action-btn--equip { background: #00E5FF; color: #090A0E; }
    .rd-shop-action-btn--equipped { background: #182C25; color: #2EE59D; border-color: #2EE59D; cursor: default; }
    .rd-shop-action-btn--locked { background: #1B1F2A; color: #7D879E; border-color: #3A4258; cursor: not-allowed; }
    .rd-mythic-badge {
      display: inline-block;
      font-family: var(--font-menu-solid);
      font-size: 11px;
      letter-spacing: 0.08em;
      padding: 1px 6px;
      background: linear-gradient(90deg, #FFB800, #FF2E93);
      color: #090A0E;
      border: 1px solid #FFFFFF;
      box-shadow: -1px 0 0 #00E5FF, 1px 0 0 #FF2E93;
      margin-left: 6px;
      vertical-align: middle;
    }
    .rd-toast {
      position: fixed;
      bottom: max(20px, env(safe-area-inset-bottom));
      left: 50%;
      transform: translateX(-50%);
      z-index: 90;
      background: #111319;
      color: #FFB800;
      border: 2px solid #FFB800;
      box-shadow: 4px 4px 0 #090A0E;
      padding: 8px 16px;
      font-family: var(--font-game);
      font-size: 15px;
      pointer-events: none;
    }

    @media (max-width: 680px) and (orientation: portrait) {
      .rd-shop-body {
        grid-template-columns: 1fr;
        grid-template-rows: auto 1fr;
      }
      .rd-shop-preview-col {
        padding: 8px;
        gap: 6px;
      }
      .rd-shop-grid {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
    }
  `;
  document.head.appendChild(style);
}

export class TitleScreen {
  private root: HTMLDivElement;
  private shop: ShopStateManager;
  private store: PurchaseProvider;
  private callbacks: TitleScreenCallbacks;
  private selectedTier: BotTier = 'SHARP';
  private tierButtons = new Map<BotTier, HTMLButtonElement>();

  private shardsLabel!: HTMLSpanElement;
  private streakLabel!: HTMLSpanElement;
  private usernameLabel!: HTMLSpanElement;
  private shopDot!: HTMLSpanElement;
  private loadoutText!: HTMLDivElement;
  private bountiesContainer!: HTMLDivElement;
  private drawerBountiesContainer!: HTMLDivElement;
  private bountiesModal!: HTMLDivElement;
  private mixerPopover!: HTMLDivElement;
  private rulesModal!: HTMLDivElement;
  private statusPill!: HTMLDivElement;
  private statusText!: HTMLSpanElement;
  private friendModal!: HTMLDivElement;
  private friendCodeText!: HTMLDivElement;
  private friendWaitingBox!: HTMLDivElement;
  private friendSetupBox!: HTMLDivElement;
  private currentFriendRoomId = '';

  private miniCanvas!: HTMLCanvasElement;
  private miniAnimId = 0;

  constructor(
    shop: ShopStateManager,
    store: PurchaseProvider,
    callbacks: TitleScreenCallbacks,
  ) {
    injectSharedUiStyles();
    this.shop = shop;
    this.store = store;
    this.callbacks = callbacks;

    this.root = document.createElement('div');
    this.root.id = 'rd-title-screen';
    this.root.className = 'rd-overlay';

    // 1. Top HUD Strip
    const topbar = document.createElement('div');
    topbar.className = 'rd-topbar';

    const leftTop = document.createElement('div');
    leftTop.className = 'rd-topbar-group';

    const userBadge = document.createElement('div');
    userBadge.className = 'rd-pill-btn';
    userBadge.style.cursor = 'default';
    userBadge.style.borderColor = '#2D3448';
    userBadge.style.color = '#00E5FF';
    this.usernameLabel = document.createElement('span');
    this.usernameLabel.textContent = 'PLAYER 1';
    userBadge.appendChild(this.usernameLabel);

    const shardsBtn = document.createElement('button');
    shardsBtn.type = 'button';
    shardsBtn.className = 'rd-pill-btn rd-pill-shards';
    this.shardsLabel = document.createElement('span');
    shardsBtn.appendChild(this.shardsLabel);
    shardsBtn.addEventListener('click', () => {
      void audioManager.playSfx('ui_click');
      callbacks.onOpenShop();
    });

    const streakBadge = document.createElement('div');
    streakBadge.className = 'rd-pill-btn rd-pill-streak';
    this.streakLabel = document.createElement('span');
    streakBadge.appendChild(this.streakLabel);

    leftTop.appendChild(userBadge);
    leftTop.appendChild(shardsBtn);
    leftTop.appendChild(streakBadge);

    const rightTop = document.createElement('div');
    rightTop.className = 'rd-topbar-group';

    const mixerBtn = document.createElement('button');
    mixerBtn.type = 'button';
    mixerBtn.className = 'rd-pill-btn';
    mixerBtn.textContent = 'AUDIO';
    mixerBtn.addEventListener('click', () => {
      void audioManager.playSfx('ui_click');
      this.mixerPopover.classList.toggle('rd-hidden');
    });

    const rulesBtn = document.createElement('button');
    rulesBtn.type = 'button';
    rulesBtn.className = 'rd-pill-btn';
    rulesBtn.textContent = '?';
    rulesBtn.addEventListener('click', () => {
      void audioManager.playSfx('ui_click');
      this.rulesModal.classList.remove('rd-hidden');
    });

    this.mixerPopover = this.buildMixerPopover();
    this.rulesModal = this.buildRulesModal();
    this.bountiesModal = this.buildMobileBountiesModal();

    rightTop.appendChild(mixerBtn);
    rightTop.appendChild(rulesBtn);
    rightTop.appendChild(this.mixerPopover);

    topbar.appendChild(leftTop);
    topbar.appendChild(rightTop);

    // 2. Main Hub Grid
    const hub = document.createElement('div');
    hub.className = 'rd-hub-grid';

    const heroCol = document.createElement('div');
    heroCol.className = 'rd-hero-col';

    const logo = document.createElement('img');
    logo.src = './assets/title/ricochet-duel-title.png';
    logo.alt = 'RICOCHET DUEL';
    logo.className = 'rd-title-logo';
    logo.draggable = false;

    const tierRow = document.createElement('div');
    tierRow.className = 'rd-tier-row';
    for (const tier of TIERS) {
      const pill = document.createElement('button');
      pill.type = 'button';
      pill.className = 'rd-tier-pill';
      pill.textContent = tier;
      pill.addEventListener('click', () => {
        this.selectedTier = tier;
        this.refreshTierPills();
        callbacks.onTierChange?.(tier);
      });
      this.tierButtons.set(tier, pill);
      tierRow.appendChild(pill);
    }
    this.refreshTierPills();

    const btnRow = document.createElement('div');
    btnRow.className = 'rd-btn-row';

    const quickplayBtn = document.createElement('button');
    quickplayBtn.type = 'button';
    quickplayBtn.className = 'rd-menu-btn';
    quickplayBtn.textContent = 'QUICKPLAY (1v1)';
    quickplayBtn.addEventListener('click', () => {
      void audioManager.playSfx('ui_click');
      callbacks.onQuickplay();
    });

    const friendBtn = document.createElement('button');
    friendBtn.type = 'button';
    friendBtn.className = 'rd-menu-btn rd-menu-btn--secondary';
    friendBtn.textContent = 'PLAY WITH FRIEND';
    friendBtn.addEventListener('click', () => {
      void audioManager.playSfx('ui_click');
      this.openFriendSetup();
    });

    const botBtn = document.createElement('button');
    botBtn.type = 'button';
    botBtn.className = 'rd-menu-btn';
    botBtn.textContent = 'VS BOT';
    botBtn.addEventListener('click', () => {
      this.hide();
      callbacks.onStartMatch('bot', this.selectedTier);
    });

    const localBtn = document.createElement('button');
    localBtn.type = 'button';
    localBtn.className = 'rd-menu-btn rd-menu-btn--secondary rd-local2p-btn';
    localBtn.textContent = 'LOCAL 2P';
    localBtn.addEventListener('click', () => {
      this.hide();
      callbacks.onStartMatch('local2p', this.selectedTier);
    });

    const shopBtn = document.createElement('button');
    shopBtn.type = 'button';
    shopBtn.className = 'rd-menu-btn rd-menu-btn--amber';
    shopBtn.textContent = 'SHOP';
    this.shopDot = document.createElement('span');
    this.shopDot.className = 'rd-dot-badge';
    shopBtn.appendChild(this.shopDot);
    shopBtn.addEventListener('click', () => {
      void audioManager.playSfx('ui_click');
      callbacks.onOpenShop();
    });

    const bountiesDrawerBtn = document.createElement('button');
    bountiesDrawerBtn.type = 'button';
    bountiesDrawerBtn.className = 'rd-menu-btn rd-mobile-bounties-btn';
    bountiesDrawerBtn.textContent = 'BOUNTIES';
    bountiesDrawerBtn.addEventListener('click', () => {
      void audioManager.playSfx('ui_click');
      this.refreshData();
      this.bountiesModal.classList.remove('rd-hidden');
    });

    btnRow.appendChild(quickplayBtn);
    btnRow.appendChild(friendBtn);
    btnRow.appendChild(botBtn);
    btnRow.appendChild(localBtn);
    btnRow.appendChild(shopBtn);
    btnRow.appendChild(bountiesDrawerBtn);

    // Searching / Room Status Pill
    this.statusPill = document.createElement('div');
    this.statusPill.className = 'rd-card-panel rd-hidden';
    this.statusPill.style.cssText =
      'flex-direction:row;align-items:center;gap:12px;border-color:#00E5FF;padding:8px 14px;';
    this.statusText = document.createElement('span');
    this.statusText.style.cssText = 'font-family:var(--font-game);font-size:15px;color:#00E5FF;';
    const cancelSearchBtn = document.createElement('button');
    cancelSearchBtn.type = 'button';
    cancelSearchBtn.className = 'rd-mini-btn';
    cancelSearchBtn.style.borderColor = '#FF2E63';
    cancelSearchBtn.style.color = '#FF2E63';
    cancelSearchBtn.textContent = 'CANCEL';
    cancelSearchBtn.addEventListener('click', () => {
      void audioManager.playSfx('ui_click');
      this.hideSearchingStatus();
      callbacks.onCancelOnline();
    });
    this.statusPill.appendChild(this.statusText);
    this.statusPill.appendChild(cancelSearchBtn);

    this.friendModal = this.buildFriendModal();

    heroCol.appendChild(logo);
    heroCol.appendChild(btnRow);
    heroCol.appendChild(tierRow);
    heroCol.appendChild(this.statusPill);

    // Side Column (Desktop / Landscape)
    const sideCol = document.createElement('div');
    sideCol.className = 'rd-side-col';

    const loadoutPanel = document.createElement('div');
    loadoutPanel.className = 'rd-card-panel';
    const loadoutHead = document.createElement('div');
    loadoutHead.className = 'rd-panel-head';
    loadoutHead.innerHTML = '<span>EQUIPPED LOADOUT</span>';
    const customizeBtn = document.createElement('button');
    customizeBtn.type = 'button';
    customizeBtn.className = 'rd-mini-btn';
    customizeBtn.textContent = 'CUSTOMIZE';
    customizeBtn.addEventListener('click', () => {
      void audioManager.playSfx('ui_click');
      callbacks.onOpenShop();
    });
    loadoutHead.appendChild(customizeBtn);

    const loadoutRow = document.createElement('div');
    loadoutRow.className = 'rd-loadout-row';
    this.miniCanvas = document.createElement('canvas');
    this.miniCanvas.width = 132;
    this.miniCanvas.height = 52;
    this.miniCanvas.style.cssText = 'background:#090A0E;border:1px solid #232838;flex-shrink:0;';
    this.loadoutText = document.createElement('div');
    this.loadoutText.className = 'rd-loadout-meta';
    loadoutRow.appendChild(this.miniCanvas);
    loadoutRow.appendChild(this.loadoutText);
    loadoutPanel.appendChild(loadoutHead);
    loadoutPanel.appendChild(loadoutRow);

    const bountiesPanel = document.createElement('div');
    bountiesPanel.className = 'rd-card-panel';
    const bountiesHead = document.createElement('div');
    bountiesHead.className = 'rd-panel-head';
    bountiesHead.innerHTML = '<span>ARCADE BOUNTIES</span>';
    const freeAdPill = document.createElement('button');
    freeAdPill.type = 'button';
    freeAdPill.className = 'rd-mini-btn rd-mini-btn--claim';
    freeAdPill.textContent = '+100 ◆ AD';
    freeAdPill.addEventListener('click', () => {
      this.store.requestRewardedAd('shards_100', () => {
        void audioManager.playSfx('shop_buy');
        this.refreshData();
      });
    });
    bountiesHead.appendChild(freeAdPill);

    this.bountiesContainer = document.createElement('div');
    this.bountiesContainer.style.cssText = 'display:flex;flex-direction:column;gap:6px;';
    bountiesPanel.appendChild(bountiesHead);
    bountiesPanel.appendChild(this.bountiesContainer);

    sideCol.appendChild(loadoutPanel);
    sideCol.appendChild(bountiesPanel);

    hub.appendChild(heroCol);
    hub.appendChild(sideCol);

    this.root.appendChild(topbar);
    this.root.appendChild(hub);
    document.body.appendChild(this.root);
    document.body.appendChild(this.rulesModal);
    document.body.appendChild(this.bountiesModal);

    this.shop.subscribe(() => this.refreshData());
    this.refreshData();
    this.startMiniPreviewLoop();
  }

  private buildMobileBountiesModal(): HTMLDivElement {
    const modal = document.createElement('div');
    modal.className = 'rd-modal-backdrop rd-hidden';
    const box = document.createElement('div');
    box.className = 'rd-modal-box';
    box.style.height = 'auto';
    box.style.maxWidth = '420px';

    const head = document.createElement('div');
    head.className = 'rd-panel-head';
    head.innerHTML = '<span>ARCADE BOUNTIES</span>';
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'rd-mini-btn';
    closeBtn.textContent = 'CLOSE';
    closeBtn.addEventListener('click', () => modal.classList.add('rd-hidden'));
    head.appendChild(closeBtn);

    this.drawerBountiesContainer = document.createElement('div');
    this.drawerBountiesContainer.style.cssText = 'display:flex;flex-direction:column;gap:10px;';

    box.appendChild(head);
    box.appendChild(this.drawerBountiesContainer);
    modal.appendChild(box);
    return modal;
  }

  private buildMixerPopover(): HTMLDivElement {
    const pop = document.createElement('div');
    pop.className = 'rd-popover rd-hidden';

    const makeSlider = (label: string, initial: number, onChange: (v: number) => void) => {
      const wrap = document.createElement('label');
      wrap.style.cssText = 'display:flex;flex-direction:column;gap:3px;';
      wrap.textContent = label;
      const input = document.createElement('input');
      input.type = 'range';
      input.min = '0';
      input.max = '100';
      input.value = String(Math.round(initial * 100));
      input.addEventListener('input', () => onChange(Number(input.value) / 100));
      wrap.appendChild(input);
      return wrap;
    };

    const muteBtn = document.createElement('button');
    muteBtn.type = 'button';
    muteBtn.className = 'rd-mini-btn';
    muteBtn.textContent = audioManager.isMuted() ? 'UNMUTE ALL' : 'MUTE ALL';
    muteBtn.addEventListener('click', () => {
      const m = audioManager.toggleMute();
      muteBtn.textContent = m ? 'UNMUTE ALL' : 'MUTE ALL';
    });

    pop.appendChild(makeSlider('SFX VOLUME', audioManager.getSfxVolume(), (v) => audioManager.setSfxVolume(v)));
    pop.appendChild(makeSlider('BGM VOLUME', audioManager.getBgmVolume(), (v) => audioManager.setBgmVolume(v)));
    pop.appendChild(muteBtn);
    return pop;
  }

  private buildRulesModal(): HTMLDivElement {
    const modal = document.createElement('div');
    modal.className = 'rd-modal-backdrop rd-hidden';
    const box = document.createElement('div');
    box.className = 'rd-modal-box';
    box.style.height = 'auto';
    box.style.maxWidth = '540px';
    box.innerHTML = `
      <div class="rd-panel-head" style="font-size:22px;">
        <span>HOW TO PLAY RICOCHET DUEL</span>
        <button type="button" id="rd-rules-close" class="rd-mini-btn">CLOSE</button>
      </div>
      <div style="font-family:system-ui,sans-serif;font-size:14px;line-height:1.5;color:#D5DCEB;overflow-y:auto;">
        <p><strong style="color:#00E5FF;">MOVE & AIM:</strong> WASD + Hold LMB/F (or Dual-Stick on Mobile). Release to fire.</p>
        <p><strong style="color:#FFB800;">BANK = OVERCHARGE:</strong> Direct hits deal 25 DMG. 1-bounce shots turn Amber (40 DMG) and 2+ bounces deal 60 DMG!</p>
        <p><strong style="color:#FFFFFF;">DASH = PARRY:</strong> Space / G / RMB dashes. First 0.11s reflects incoming shots back at 1.45x speed & +50% DMG.</p>
        <p><strong style="color:#FF2E63;">SNAP DRAFT & SUDDEN DEATH:</strong> Round loser drafts 1 of 3 stacking cards. At 25s, red Sudden Death closes in.</p>
      </div>
    `;
    modal.appendChild(box);
    box.querySelector('#rd-rules-close')?.addEventListener('click', () => {
      modal.classList.add('rd-hidden');
    });
    return modal;
  }

  private startMiniPreviewLoop(): void {
    const tick = (now: number): void => {
      if (this.isVisible()) {
        const ctx = this.miniCanvas.getContext('2d');
        if (ctx) {
          const t = now / 1000;
          const eq = this.shop.getEquipped();
          ctx.clearRect(0, 0, 132, 52);
          ctx.fillStyle = '#090A0E';
          ctx.fillRect(0, 0, 132, 52);
          const trailPts = [];
          for (let i = 0; i < 6; i++) {
            trailPts.push({ x: 20 + i * 13, y: 26 + Math.sin(t * 4 + i * 0.5) * 3 });
          }
          paintBulletTrail(ctx, eq.trail, trailPts, '#FFB800', 5, 2, t);
          paintBulletHead(ctx, eq.trail, trailPts[5].x, trailPts[5].y, 0, 5, '#FFB800', 2);
          ctx.save();
          ctx.translate(100, 26);
          paintPuckSkin(ctx, eq.skin, 15, '#00E5FF', false, t, 1, {
            aimAngle: 0,
            hpFrac: 1,
          });
          ctx.restore();
        }
      }
      this.miniAnimId = requestAnimationFrame(tick);
    };
    this.miniAnimId = requestAnimationFrame(tick);
  }

  public setUsername(name: string): void {
    this.usernameLabel.textContent = name.trim() ? name.toUpperCase().slice(0, 16) : 'PLAYER 1';
  }

  public showSearchingStatus(text: string): void {
    this.statusText.textContent = text;
    this.statusPill.classList.remove('rd-hidden');
  }

  public hideSearchingStatus(): void {
    this.statusPill.classList.add('rd-hidden');
  }

  public openFriendSetup(): void {
    this.friendSetupBox.classList.remove('rd-hidden');
    this.friendWaitingBox.classList.add('rd-hidden');
    this.friendModal.classList.remove('rd-hidden');
  }

  public openFriendWaiting(roomId: string): void {
    this.currentFriendRoomId = roomId;
    this.friendCodeText.textContent = roomId;
    this.friendSetupBox.classList.add('rd-hidden');
    this.friendWaitingBox.classList.remove('rd-hidden');
    this.friendModal.classList.remove('rd-hidden');
  }

  public closeFriendModal(): void {
    this.friendModal.classList.add('rd-hidden');
  }

  private generateRoomCode(): string {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let out = '';
    for (let i = 0; i < 6; i++) {
      out += chars[Math.floor(Math.random() * chars.length)];
    }
    return out;
  }

  private buildFriendModal(): HTMLDivElement {
    const modal = document.createElement('div');
    modal.className = 'rd-modal-backdrop rd-hidden';

    const box = document.createElement('div');
    box.className = 'rd-modal-box';
    box.style.width = 'min(94vw, 440px)';

    const head = document.createElement('div');
    head.className = 'rd-panel-head';
    head.innerHTML = '<span>PLAY WITH FRIEND</span>';
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'rd-mini-btn';
    closeBtn.textContent = 'CLOSE';
    closeBtn.addEventListener('click', () => {
      void audioManager.playSfx('ui_click');
      modal.classList.add('rd-hidden');
      this.callbacks.onCancelOnline();
    });
    head.appendChild(closeBtn);

    // Setup view: Create Room OR Join Code
    this.friendSetupBox = document.createElement('div');
    this.friendSetupBox.style.cssText = 'display:flex;flex-direction:column;gap:12px;';

    const createBtn = document.createElement('button');
    createBtn.type = 'button';
    createBtn.className = 'rd-menu-btn';
    createBtn.textContent = 'CREATE ROOM';
    createBtn.addEventListener('click', () => {
      void audioManager.playSfx('ui_click');
      const code = this.generateRoomCode();
      this.openFriendWaiting(code);
      this.callbacks.onCreateFriendRoom(code);
    });

    const divider = document.createElement('div');
    divider.style.cssText =
      'text-align:center;font-family:var(--font-game);font-size:13px;color:#9BA4B8;';
    divider.textContent = '— OR JOIN BY CODE —';

    const joinRow = document.createElement('div');
    joinRow.style.cssText = 'display:flex;gap:8px;align-items:center;';

    const codeInput = document.createElement('input');
    codeInput.type = 'text';
    codeInput.maxLength = 6;
    codeInput.placeholder = '6-CHAR CODE';
    codeInput.style.cssText =
      'flex:1;min-height:44px;background:#090A0E;border:2px solid #2D3448;color:#FFFFFF;font-family:var(--font-game);font-size:18px;padding:0 12px;text-transform:uppercase;letter-spacing:0.15em;';
    codeInput.addEventListener('input', () => {
      codeInput.value = codeInput.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
    });

    const joinBtn = document.createElement('button');
    joinBtn.type = 'button';
    joinBtn.className = 'rd-menu-btn rd-menu-btn--secondary';
    joinBtn.style.padding = '8px 16px';
    joinBtn.textContent = 'JOIN';
    joinBtn.addEventListener('click', () => {
      const code = codeInput.value.trim().toUpperCase();
      if (code.length < 4) {
        showGlobalToast('ENTER A VALID ROOM CODE');
        return;
      }
      void audioManager.playSfx('ui_click');
      modal.classList.add('rd-hidden');
      this.showSearchingStatus(`JOINING ROOM ${code}...`);
      this.callbacks.onJoinFriendRoom(code);
    });

    joinRow.appendChild(codeInput);
    joinRow.appendChild(joinBtn);
    this.friendSetupBox.appendChild(createBtn);
    this.friendSetupBox.appendChild(divider);
    this.friendSetupBox.appendChild(joinRow);

    // Waiting view: Room Code + Copy Invite Link
    this.friendWaitingBox = document.createElement('div');
    this.friendWaitingBox.className = 'rd-hidden';
    this.friendWaitingBox.style.cssText =
      'display:flex;flex-direction:column;align-items:center;gap:10px;';

    const waitLabel = document.createElement('div');
    waitLabel.style.cssText = 'font-family:var(--font-game);font-size:14px;color:#00E5FF;';
    waitLabel.textContent = 'WAITING FOR FRIEND...';

    this.friendCodeText = document.createElement('div');
    this.friendCodeText.style.cssText =
      'font-family:var(--font-game);font-size:32px;letter-spacing:0.22em;color:#FFB800;background:#090A0E;border:2px solid #FFB800;padding:8px 18px;';

    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'rd-menu-btn rd-menu-btn--amber';
    copyBtn.style.width = '100%';
    copyBtn.textContent = 'COPY INVITE LINK';
    copyBtn.addEventListener('click', () => {
      void audioManager.playSfx('ui_click');
      const link = crazyGames.createInviteLink(this.currentFriendRoomId);
      if (navigator.clipboard?.writeText) {
        void navigator.clipboard.writeText(link).then(() => {
          showGlobalToast('INVITE LINK COPIED!');
        });
      } else {
        showGlobalToast(`CODE: ${this.currentFriendRoomId}`);
      }
    });

    const cancelWaitBtn = document.createElement('button');
    cancelWaitBtn.type = 'button';
    cancelWaitBtn.className = 'rd-mini-btn';
    cancelWaitBtn.style.borderColor = '#FF2E63';
    cancelWaitBtn.style.color = '#FF2E63';
    cancelWaitBtn.textContent = 'CANCEL ROOM';
    cancelWaitBtn.addEventListener('click', () => {
      void audioManager.playSfx('ui_click');
      modal.classList.add('rd-hidden');
      this.callbacks.onCancelOnline();
    });

    this.friendWaitingBox.appendChild(waitLabel);
    this.friendWaitingBox.appendChild(this.friendCodeText);
    this.friendWaitingBox.appendChild(copyBtn);
    this.friendWaitingBox.appendChild(cancelWaitBtn);

    box.appendChild(head);
    box.appendChild(this.friendSetupBox);
    box.appendChild(this.friendWaitingBox);
    modal.appendChild(box);
    document.body.appendChild(modal);
    return modal;
  }

  private renderBountyRows(container: HTMLDivElement): void {
    container.innerHTML = '';
    for (const b of this.shop.getBounties()) {
      const row = document.createElement('div');
      row.className = 'rd-bounty-item';
      const left = document.createElement('div');
      left.style.flex = '1';
      left.innerHTML = `
        <div>${b.label} (${b.progress}/${b.target})</div>
        <div class="rd-bounty-bar-wrap"><div class="rd-bounty-bar-fill" style="width:${Math.round((b.progress / b.target) * 100)}%"></div></div>
      `;
      row.appendChild(left);

      if (b.claimed) {
        const done = document.createElement('span');
        done.style.color = '#2EE59D';
        done.textContent = 'DONE';
        row.appendChild(done);
      } else if (b.progress >= b.target) {
        const claim = document.createElement('button');
        claim.type = 'button';
        claim.className = 'rd-mini-btn rd-mini-btn--claim';
        claim.textContent = `CLAIM +${b.reward}`;
        claim.addEventListener('click', () => {
          this.shop.claimBounty(b.id);
          void audioManager.playSfx('shop_buy');
        });
        row.appendChild(claim);
      } else {
        const rew = document.createElement('span');
        rew.style.color = '#FFB800';
        rew.textContent = `+${b.reward}◆`;
        row.appendChild(rew);
      }
      container.appendChild(row);
    }
  }

  public refreshData(): void {
    this.shardsLabel.textContent = `◆ ${this.shop.getShards()}`;
    this.streakLabel.textContent = `STREAK: ${this.shop.getCurrentStreak()} · BEST: ${this.shop.getBestStreak()}`;
    this.shopDot.style.display = this.shop.canAffordAnyLocked() ? 'block' : 'none';

    const eq = this.shop.getEquipped();
    const trialTag = this.shop.isMythicTrialActive() ? ' (MYTHIC TRIAL)' : '';
    this.loadoutText.innerHTML = `
      <div>SKIN: <span style="color:#00E5FF;">${COSMETIC_MAP[eq.skin].name}${trialTag}</span></div>
      <div>TRAIL: <span style="color:#FFB800;">${COSMETIC_MAP[eq.trail].name}</span></div>
      <div>FX: <span style="color:#FF2E63;">${COSMETIC_MAP[eq.killFx].name} / ${COSMETIC_MAP[eq.parryFx].name}</span></div>
    `;

    this.renderBountyRows(this.bountiesContainer);
    this.renderBountyRows(this.drawerBountiesContainer);
  }

  private refreshTierPills(): void {
    for (const [tier, btn] of this.tierButtons) {
      btn.classList.toggle('rd-tier-pill--active', tier === this.selectedTier);
    }
  }

  public getSelectedTier(): BotTier {
    return this.selectedTier;
  }

  public show(): void {
    this.refreshData();
    this.root.classList.remove('rd-hidden');
  }

  public hide(): void {
    this.mixerPopover.classList.add('rd-hidden');
    this.bountiesModal.classList.add('rd-hidden');
    this.root.classList.add('rd-hidden');
  }

  public isVisible(): boolean {
    return !this.root.classList.contains('rd-hidden');
  }

  public dispose(): void {
    cancelAnimationFrame(this.miniAnimId);
  }
}

export class ShopModal {
  private root: HTMLDivElement;
  private shop: ShopStateManager;
  private store: PurchaseProvider;
  private activeCategory: CosmeticCategory = 'skin';
  private selectedItemId: CosmeticId = 'skin_default';
  private confirmBuyId: CosmeticId | null = null;
  private confirmTimer: number | null = null;

  private shardsLabel!: HTMLSpanElement;
  private tabsRow!: HTMLDivElement;
  private grid!: HTMLDivElement;
  private previewCanvas!: HTMLCanvasElement;
  private previewLabel!: HTMLDivElement;
  private actionBtn!: HTMLButtonElement;
  private secondaryAdBtn!: HTMLButtonElement;

  private previewFx = new FxManager();
  private animId = 0;
  private fxLoopTimer = 0;
  private onCloseCallback?: () => void;

  constructor(
    shop: ShopStateManager,
    store: PurchaseProvider,
    onClose?: () => void,
  ) {
    injectSharedUiStyles();
    this.shop = shop;
    this.store = store;
    this.onCloseCallback = onClose;

    this.root = document.createElement('div');
    this.root.className = 'rd-modal-backdrop rd-hidden';

    const box = document.createElement('div');
    box.className = 'rd-modal-box';

    const head = document.createElement('div');
    head.className = 'rd-panel-head';
    head.style.fontSize = 'clamp(18px, 3vw, 24px)';
    const title = document.createElement('span');
    title.textContent = 'COSMETICS SHOP';
    this.shardsLabel = document.createElement('span');
    this.shardsLabel.style.color = '#FFB800';
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'rd-mini-btn';
    closeBtn.textContent = 'CLOSE';
    closeBtn.addEventListener('click', () => {
      void audioManager.playSfx('ui_click');
      this.resetConfirm();
      this.hide();
      this.onCloseCallback?.();
    });
    head.appendChild(title);
    head.appendChild(this.shardsLabel);
    head.appendChild(closeBtn);

    const body = document.createElement('div');
    body.className = 'rd-shop-body';

    // Left / Top Preview + Dedicated Action Button
    const previewCol = document.createElement('div');
    previewCol.className = 'rd-shop-preview-col';

    this.previewCanvas = document.createElement('canvas');
    this.previewCanvas.width = 180;
    this.previewCanvas.height = 132;
    this.previewCanvas.title = 'Tap to replay';
    this.previewCanvas.style.cssText =
      'background:#090A0E;border:2px solid #232838;max-width:100%;height:auto;cursor:pointer;';
    this.previewCanvas.addEventListener('click', () => {
      this.fxLoopTimer = 2.0;
    });

    this.previewLabel = document.createElement('div');
    this.previewLabel.style.cssText =
      'font-family:var(--font-game);font-size:clamp(15px,2.2vw,19px);color:#F3F4F8;text-align:center;';

    this.actionBtn = document.createElement('button');
    this.actionBtn.type = 'button';
    this.actionBtn.className = 'rd-shop-action-btn';
    this.actionBtn.addEventListener('click', () => this.handleActionClick());

    this.secondaryAdBtn = document.createElement('button');
    this.secondaryAdBtn.type = 'button';
    this.secondaryAdBtn.className = 'rd-mini-btn rd-mini-btn--claim';
    this.secondaryAdBtn.style.width = '100%';
    this.secondaryAdBtn.textContent = '+100 ◆ FREE (AD)';
    this.secondaryAdBtn.addEventListener('click', () => {
      this.store.requestRewardedAd('shards_100', () => {
        void audioManager.playSfx('shop_buy');
        this.render();
      });
    });

    previewCol.appendChild(this.previewCanvas);
    previewCol.appendChild(this.previewLabel);
    previewCol.appendChild(this.actionBtn);
    previewCol.appendChild(this.secondaryAdBtn);

    // Right / Bottom Tabs + Scrollable Grid
    const rightCol = document.createElement('div');
    rightCol.className = 'rd-shop-right-col';

    this.tabsRow = document.createElement('div');
    this.tabsRow.className = 'rd-tier-row';
    this.tabsRow.style.justifyContent = 'flex-start';

    this.grid = document.createElement('div');
    this.grid.className = 'rd-shop-grid';

    rightCol.appendChild(this.tabsRow);
    rightCol.appendChild(this.grid);

    body.appendChild(previewCol);
    body.appendChild(rightCol);

    // Footer: Mythic Trial + Dev Shards shortcut (DEV only)
    const footer = document.createElement('div');
    footer.className = 'rd-btn-row';
    footer.style.justifyContent = 'space-between';

    const trialBtn = document.createElement('button');
    trialBtn.type = 'button';
    trialBtn.className = 'rd-mini-btn';
    trialBtn.style.borderColor = '#FFB800';
    trialBtn.style.color = '#FFB800';
    trialBtn.textContent = '1-MATCH MYTHIC TRIAL (AD)';
    trialBtn.addEventListener('click', () => {
      this.store.requestRewardedAd('mythic_trial', () => {
        void audioManager.playSfx('shop_buy');
        this.render();
      });
    });

    footer.appendChild(trialBtn);

    if (import.meta.env.DEV) {
      const devBtn = document.createElement('button');
      devBtn.type = 'button';
      devBtn.className = 'rd-mini-btn';
      devBtn.style.borderColor = '#525B70';
      devBtn.style.color = '#9BA4B8';
      devBtn.textContent = '+500 ◆ (DEV)';
      devBtn.addEventListener('click', () => {
        this.shop.addShards(500);
        void audioManager.playSfx('shop_buy');
        this.render();
      });
      footer.appendChild(devBtn);
    }

    box.appendChild(head);
    box.appendChild(body);
    box.appendChild(footer);
    this.root.appendChild(box);
    document.body.appendChild(this.root);

    this.shop.subscribe(() => {
      if (this.isVisible()) this.render();
    });
    this.startPreviewLoop();
  }

  private resetConfirm(): void {
    this.confirmBuyId = null;
    if (this.confirmTimer !== null) {
      window.clearTimeout(this.confirmTimer);
      this.confirmTimer = null;
    }
  }

  private handleActionClick(): void {
    const def = COSMETIC_MAP[this.selectedItemId];
    const unlocked = this.shop.isUnlocked(def.id);
    const eq = this.shop.getBaseEquipped();
    const isEquipped =
      eq.skin === def.id ||
      eq.trail === def.id ||
      eq.killFx === def.id ||
      eq.parryFx === def.id;

    if (isEquipped) return;

    if (unlocked) {
      this.shop.buyOrEquip(def.id);
      void audioManager.playSfx('ui_click');
      this.render();
      return;
    }

    if (this.shop.getShards() < def.price) {
      return;
    }

    // Two-step Buy Confirmation (3-second window)
    if (this.confirmBuyId !== def.id) {
      this.resetConfirm();
      this.confirmBuyId = def.id;
      void audioManager.playSfx('ui_click');
      this.confirmTimer = window.setTimeout(() => {
        this.confirmBuyId = null;
        this.confirmTimer = null;
        if (this.isVisible()) this.render();
      }, 3000);
      this.render();
      return;
    }

    this.resetConfirm();
    const res = this.shop.buyOrEquip(def.id);
    if (res === 'bought') {
      void audioManager.playSfx('shop_buy');
    }
    this.render();
  }

  private renderActionButton(): void {
    const def = COSMETIC_MAP[this.selectedItemId];
    const unlocked = this.shop.isUnlocked(def.id);
    const shards = this.shop.getShards();
    const eq = this.shop.getBaseEquipped();
    const isEquipped =
      eq.skin === def.id ||
      eq.trail === def.id ||
      eq.killFx === def.id ||
      eq.parryFx === def.id;

    this.actionBtn.disabled = false;
    this.secondaryAdBtn.style.display = 'none';

    if (isEquipped) {
      this.actionBtn.className = 'rd-shop-action-btn rd-shop-action-btn--equipped';
      this.actionBtn.textContent = 'EQUIPPED ✓';
      this.actionBtn.disabled = true;
    } else if (unlocked) {
      this.actionBtn.className = 'rd-shop-action-btn rd-shop-action-btn--equip';
      this.actionBtn.textContent = 'EQUIP';
    } else if (shards >= def.price) {
      if (this.confirmBuyId === def.id) {
        this.actionBtn.className = 'rd-shop-action-btn rd-shop-action-btn--confirm';
        this.actionBtn.textContent = `CONFIRM BUY? ${def.price} ◆`;
      } else {
        this.actionBtn.className = 'rd-shop-action-btn rd-shop-action-btn--buy';
        this.actionBtn.textContent = `BUY — ${def.price} ◆`;
      }
    } else {
      this.actionBtn.className = 'rd-shop-action-btn rd-shop-action-btn--locked';
      this.actionBtn.textContent = `NEED ${def.price} ◆ (HAVE ${shards} ◆)`;
      this.actionBtn.disabled = true;
      this.secondaryAdBtn.style.display = 'block';
    }
  }

  private render(): void {
    this.shardsLabel.textContent = `◆ ${this.shop.getShards()}${this.shop.isMythicTrialActive() ? ' · TRIAL' : ''}`;
    const eq = this.shop.getBaseEquipped();

    this.tabsRow.innerHTML = '';
    for (const tab of CATEGORY_TABS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `rd-tier-pill ${tab.id === this.activeCategory ? 'rd-tier-pill--active' : ''}`;
      btn.textContent = tab.label;
      btn.addEventListener('click', () => {
        void audioManager.playSfx('ui_click');
        this.resetConfirm();
        this.activeCategory = tab.id;
        const first = COSMETIC_CATALOG.find((c) => c.category === tab.id);
        if (first) this.selectedItemId = first.id;
        this.fxLoopTimer = 2.0; // Trigger preview animation right away
        this.render();
      });
      this.tabsRow.appendChild(btn);
    }

    this.grid.innerHTML = '';
    const items = COSMETIC_CATALOG.filter((c) => c.category === this.activeCategory);
    for (const item of items) {
      const unlocked = this.shop.isUnlocked(item.id);
      const isEquipped =
        eq.skin === item.id ||
        eq.trail === item.id ||
        eq.killFx === item.id ||
        eq.parryFx === item.id;

      const card = document.createElement('div');
      card.className = `rd-shop-card ${isEquipped ? 'rd-shop-card--equipped' : ''} ${this.selectedItemId === item.id ? 'rd-shop-card--selected' : ''}`;
      card.addEventListener('click', () => {
        // SELECT & PREVIEW ONLY — never deducts Shards
        if (this.selectedItemId !== item.id) {
          this.resetConfirm();
          this.selectedItemId = item.id;
          this.fxLoopTimer = 2.0;
          void audioManager.playSfx('ui_click');
          this.render();
        }
      });

      const statusText = isEquipped
        ? '<span style="color:#2EE59D;">EQUIPPED</span>'
        : unlocked
          ? '<span style="color:#00E5FF;">OWNED</span>'
          : `<span style="color:${this.shop.getShards() >= item.price ? '#FFB800' : '#FF3B30'};">${item.price} ◆</span>`;

      const mythicBadge =
        item.rarity === 'MYTHIC' ? '<span class="rd-mythic-badge">MYTHIC</span>' : '';

      card.innerHTML = `
        <div style="font-family:var(--font-game);font-size:15px;color:#F3F4F8;">${item.name}${mythicBadge}</div>
        <div style="font-family:system-ui,sans-serif;font-size:11px;color:#9BA4B8;">${item.description}</div>
        <div style="font-family:var(--font-menu-solid);font-size:15px;">${statusText}</div>
      `;
      this.grid.appendChild(card);
    }

    this.previewLabel.textContent = COSMETIC_MAP[this.selectedItemId].name;
    this.renderActionButton();
  }

  private startPreviewLoop(): void {
    let last = performance.now();
    let prevTrailBounce = false;
    const tick = (now: number): void => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;

      if (this.isVisible()) {
        const ctx = this.previewCanvas.getContext('2d');
        if (ctx) {
          const t = now / 1000;
          this.fxLoopTimer += dt;
          ctx.clearRect(0, 0, 180, 132);
          ctx.fillStyle = '#090A0E';
          ctx.fillRect(0, 0, 180, 132);

          const eq = this.shop.getEquipped();
          const def: CosmeticDef = COSMETIC_MAP[this.selectedItemId];

          if (def.category === 'skin') {
            const cycle = t % 1.3;
            const recoilT = cycle < 0.14 ? 1 - cycle / 0.14 : 0;
            const px = 90 + Math.cos(t * 1.6) * 26;
            const py = 66 + Math.sin(t * 2.2) * 14;
            const aimAngle = Math.sin(t * 1.2) * 0.6;
            ctx.save();
            ctx.translate(px - Math.cos(aimAngle) * recoilT * 4, py - Math.sin(aimAngle) * recoilT * 4);
            paintPuckSkin(ctx, def.id as SkinId, 22, '#00E5FF', false, t, 1, {
              recoilT,
              isAiming: true,
              isReloading: cycle > 0.05 && cycle < 0.45,
              hpFrac: 0.72,
              aimAngle,
              speedFrac: 0.6,
            });
            ctx.restore();
          } else if (def.category === 'trail') {
            ctx.fillStyle = '#F3F4F8';
            ctx.fillRect(154, 16, 10, 100);
            const cycle = (t * 0.9) % 1;
            const bounced = cycle >= 0.5;
            if (bounced && !prevTrailBounce) {
              spawnBounceStamp(this.previewFx, def.id as TrailId, 154, 66, 1, '#FFB800');
            }
            prevTrailBounce = bounced;

            const bx = bounced ? 154 - (cycle - 0.5) * 2 * 130 : 24 + cycle * 2 * 130;
            const by = bounced ? 66 + (cycle - 0.5) * 2 * 24 : 66 - cycle * 2 * 16;
            const dir = bounced ? Math.PI - 0.18 : -0.12;
            const bounces = bounced ? 1 : 0;
            const color = bounced ? '#FFB800' : '#00E5FF';
            const pts = [];
            for (let i = 0; i < 8; i++) {
              const back = (7 - i) * 10;
              pts.push({
                x: bx - Math.cos(dir) * back,
                y: by - Math.sin(dir) * back,
              });
            }
            paintBulletTrail(ctx, def.id as TrailId, pts, color, 6, bounces, t);
            paintBulletHead(ctx, def.id as TrailId, bx, by, dir, 6, color, bounces);
          } else if (def.category === 'killFx') {
            if (this.fxLoopTimer >= 1.8) {
              this.fxLoopTimer = 0;
              this.previewFx.deathMorphs = [
                createDeathMorphEffect(90, 66, 20, '#FF2E63', eq.skin, def.id as KillFxId, 0),
              ];
              triggerKillFx(this.previewFx, def.id as KillFxId, 90, 66, '#FF2E63');
            }
            if (this.previewFx.deathMorphs.length === 0) {
              ctx.save();
              ctx.translate(90, 66);
              paintPuckSkin(ctx, eq.skin, 18, '#FF2E63', false, t, -1, { hpFrac: 0.3 });
              ctx.restore();
            } else {
              for (const dm of this.previewFx.deathMorphs) {
                paintDeathMorph(ctx, dm);
              }
            }
          } else if (def.category === 'parryFx') {
            if (this.fxLoopTimer >= 1.6) {
              this.fxLoopTimer = 0;
              triggerParryFx(this.previewFx, def.id as ParryFxId, 90, 66, 0);
            }
            ctx.save();
            ctx.translate(90, 66);
            paintPuckSkin(ctx, eq.skin, 18, '#00E5FF', false, t, 1, { hpFrac: 1 });
            ctx.restore();
          }

          this.previewFx.update(dt, [
            { id: 0, hp: 100, alive: true, dashTimer: 0, reloadTimer: 0, x: 90, y: 66, radius: 18 } as never,
            { id: 1, hp: 100, alive: true, dashTimer: 0, reloadTimer: 0, x: 90, y: 66, radius: 18 } as never,
          ]);
          this.drawPreviewFx(ctx);
        }
      }
      this.animId = requestAnimationFrame(tick);
    };
    this.animId = requestAnimationFrame(tick);
  }

  private drawPreviewFx(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    for (const pb of this.previewFx.parryBursts) {
      paintParryBurst(ctx, pb);
    }
    for (const r of this.previewFx.rings) {
      ctx.globalAlpha = Math.max(0, r.life / r.maxLife);
      ctx.strokeStyle = r.color;
      ctx.lineWidth = r.lineWidth;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.radius * 0.7, 0, Math.PI * 2);
      ctx.stroke();
    }
    for (const p of this.previewFx.particles) {
      if (!p.active) continue;
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    ctx.restore();
  }

  public show(): void {
    this.resetConfirm();
    this.fxLoopTimer = 2.0;
    this.render();
    this.root.classList.remove('rd-hidden');
  }

  public hide(): void {
    this.resetConfirm();
    this.root.classList.add('rd-hidden');
  }

  public isVisible(): boolean {
    return !this.root.classList.contains('rd-hidden');
  }

  public dispose(): void {
    cancelAnimationFrame(this.animId);
  }
}

export class PauseScreen {
  private root: HTMLDivElement;

  constructor(callbacks: PauseScreenCallbacks) {
    injectSharedUiStyles();
    this.root = document.createElement('div');
    this.root.id = 'rd-pause-screen';
    this.root.className = 'rd-overlay rd-hidden';
    this.root.style.alignItems = 'center';
    this.root.style.justifyContent = 'center';
    this.root.style.gap = '20px';

    const heading = document.createElement('div');
    heading.style.fontFamily = 'var(--font-game)';
    heading.style.fontSize = 'clamp(34px, 6vw, 54px)';
    heading.style.color = '#F3F4F8';
    heading.style.textShadow = '4px 4px 0 #090A0E';
    heading.textContent = 'PAUSED';

    const btnCol = document.createElement('div');
    btnCol.className = 'rd-btn-row';

    const resumeBtn = document.createElement('button');
    resumeBtn.type = 'button';
    resumeBtn.className = 'rd-menu-btn';
    resumeBtn.textContent = 'RESUME';
    resumeBtn.addEventListener('click', () => {
      this.hide();
      callbacks.onResume();
    });

    const restartBtn = document.createElement('button');
    restartBtn.type = 'button';
    restartBtn.className = 'rd-menu-btn rd-menu-btn--amber';
    restartBtn.textContent = 'RESTART';
    restartBtn.addEventListener('click', () => {
      this.hide();
      callbacks.onRestart();
    });

    const menuBtn = document.createElement('button');
    menuBtn.type = 'button';
    menuBtn.className = 'rd-menu-btn rd-menu-btn--secondary';
    menuBtn.textContent = 'MAIN MENU';
    menuBtn.addEventListener('click', () => {
      this.hide();
      callbacks.onMainMenu();
    });

    btnCol.appendChild(resumeBtn);
    btnCol.appendChild(restartBtn);
    btnCol.appendChild(menuBtn);
    this.root.appendChild(heading);
    this.root.appendChild(btnCol);
    document.body.appendChild(this.root);
  }

  public show(): void {
    this.root.classList.remove('rd-hidden');
  }

  public hide(): void {
    this.root.classList.add('rd-hidden');
  }

  public isVisible(): boolean {
    return !this.root.classList.contains('rd-hidden');
  }
}

let activeToastEl: HTMLDivElement | null = null;
let activeToastTimer: number | null = null;

export function showGlobalToast(msg: string, durationMs = 2600): void {
  if (activeToastTimer !== null) {
    window.clearTimeout(activeToastTimer);
    activeToastTimer = null;
  }
  if (activeToastEl) {
    activeToastEl.remove();
    activeToastEl = null;
  }
  const el = document.createElement('div');
  el.className = 'rd-toast';
  el.textContent = msg;
  document.body.appendChild(el);
  activeToastEl = el;
  activeToastTimer = window.setTimeout(() => {
    el.remove();
    if (activeToastEl === el) activeToastEl = null;
    activeToastTimer = null;
  }, durationMs);
}
