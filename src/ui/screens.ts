import type { BotTier } from '../ai/bot';
import { audioManager } from '../audio/audioManager';
import type { PurchaseProvider } from '../platform/store';
import {
  paintBulletTrail,
  paintPuckSkin,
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

export type GameMode = 'bot' | 'local2p';

export interface TitleScreenCallbacks {
  onStartMatch: (mode: GameMode, botTier: BotTier) => void;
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
  if (document.getElementById('rd-ui-styles')) return;
  const style = document.createElement('style');
  style.id = 'rd-ui-styles';
  style.textContent = `
    .rd-overlay {
      position: fixed;
      inset: 0;
      z-index: 20;
      display: flex;
      flex-direction: column;
      padding: max(8px, env(safe-area-inset-top)) max(14px, env(safe-area-inset-right))
        max(8px, env(safe-area-inset-bottom)) max(14px, env(safe-area-inset-left));
      background: radial-gradient(circle at 50% 40%, rgba(17, 19, 25, 0.72), rgba(9, 10, 14, 0.88));
      box-sizing: border-box;
      overflow: hidden;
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
      gap: 8px;
      position: relative;
    }
    .rd-pill-btn {
      font-family: var(--font-game);
      font-size: clamp(14px, 2vw, 18px);
      padding: 5px 12px;
      color: #F3F4F8;
      background: rgba(17, 19, 25, 0.92);
      border: 2px solid #2D3448;
      box-shadow: 3px 3px 0 #090A0E;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }
    .rd-pill-btn:hover { border-color: #00E5FF; }
    .rd-pill-shards { border-color: #FFB800; color: #FFB800; }
    .rd-pill-streak { border-color: #FF2E63; color: #F3F4F8; cursor: default; }

    .rd-hub-grid {
      flex: 1;
      min-height: 0;
      display: grid;
      grid-template-columns: 1.25fr 0.95fr;
      gap: clamp(10px, 2.2vw, 24px);
      align-items: center;
      max-width: 1080px;
      width: 100%;
      margin: 0 auto;
    }
    @media (max-width: 680px) {
      .rd-hub-grid {
        grid-template-columns: 1fr;
        align-content: center;
        gap: 10px;
      }
    }

    .rd-hero-col {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: clamp(6px, 1.5vh, 14px);
      text-align: center;
    }
    .rd-title-logo {
      display: block;
      max-width: min(82vw, 480px);
      max-height: min(32dvh, 210px);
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
      padding: 4px 13px;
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
      gap: 10px;
      justify-content: center;
    }
    .rd-menu-btn {
      position: relative;
      font-family: var(--font-menu);
      font-size: clamp(20px, 3.2vw, 30px);
      letter-spacing: 0.06em;
      line-height: 1;
      padding: 9px 22px;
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
      font-family: var(--font-game);
      font-size: 16px;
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
      font-size: 15px;
      padding: 3px 10px;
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

    /* Popovers & Modals */
    .rd-popover {
      position: absolute;
      top: 40px;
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
      z-index: 40;
      background: rgba(9, 10, 14, 0.92);
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 12px;
    }
    .rd-modal-backdrop.rd-hidden { display: none; }
    .rd-modal-box {
      width: min(920px, 100%);
      max-height: min(640px, 94dvh);
      background: #111319;
      border: 3px solid #F3F4F8;
      box-shadow: 8px 8px 0 #090A0E;
      display: flex;
      flex-direction: column;
      padding: 14px;
      gap: 10px;
      box-sizing: border-box;
      overflow: hidden;
    }
    .rd-shop-body {
      flex: 1;
      min-height: 0;
      display: grid;
      grid-template-columns: 220px 1fr;
      gap: 12px;
    }
    @media (max-width: 640px) {
      .rd-shop-body { grid-template-columns: 1fr; }
    }
    .rd-shop-grid {
      overflow-y: auto;
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(175px, 1fr));
      gap: 8px;
      padding-right: 4px;
    }
    .rd-shop-card {
      background: #151924;
      border: 2px solid #2D3448;
      padding: 9px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      gap: 6px;
      cursor: pointer;
    }
    .rd-shop-card--equipped { border-color: #2EE59D; }
    .rd-shop-card--selected { box-shadow: 0 0 0 2px #00E5FF; }
  `;
  document.head.appendChild(style);
}

export class TitleScreen {
  private root: HTMLDivElement;
  private shop: ShopStateManager;
  private store: PurchaseProvider;
  private selectedTier: BotTier = 'SHARP';
  private tierButtons = new Map<BotTier, HTMLButtonElement>();

  private shardsLabel!: HTMLSpanElement;
  private streakLabel!: HTMLSpanElement;
  private shopDot!: HTMLSpanElement;
  private loadoutText!: HTMLDivElement;
  private bountiesContainer!: HTMLDivElement;
  private mixerPopover!: HTMLDivElement;
  private rulesModal!: HTMLDivElement;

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

    this.root = document.createElement('div');
    this.root.id = 'rd-title-screen';
    this.root.className = 'rd-overlay';

    // 1. Top HUD Strip
    const topbar = document.createElement('div');
    topbar.className = 'rd-topbar';

    const leftTop = document.createElement('div');
    leftTop.className = 'rd-topbar-group';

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

    rightTop.appendChild(mixerBtn);
    rightTop.appendChild(rulesBtn);
    rightTop.appendChild(this.mixerPopover);

    topbar.appendChild(leftTop);
    topbar.appendChild(rightTop);

    // 2. Main Hub Grid
    const hub = document.createElement('div');
    hub.className = 'rd-hub-grid';

    // Hero Left Column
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

    const botBtn = document.createElement('button');
    botBtn.type = 'button';
    botBtn.className = 'rd-menu-btn';
    botBtn.textContent = 'PLAY (vs BOT)';
    botBtn.addEventListener('click', () => {
      this.hide();
      callbacks.onStartMatch('bot', this.selectedTier);
    });

    const localBtn = document.createElement('button');
    localBtn.type = 'button';
    localBtn.className = 'rd-menu-btn rd-menu-btn--secondary';
    localBtn.textContent = 'LOCAL 2P';
    localBtn.addEventListener('click', () => {
      this.hide();
      callbacks.onStartMatch('local2p', this.selectedTier);
    });

    const shopBtn = document.createElement('button');
    shopBtn.type = 'button';
    shopBtn.className = 'rd-menu-btn rd-menu-btn--amber';
    shopBtn.textContent = 'SHOP / LOCKER';
    this.shopDot = document.createElement('span');
    this.shopDot.className = 'rd-dot-badge';
    shopBtn.appendChild(this.shopDot);
    shopBtn.addEventListener('click', () => {
      void audioManager.playSfx('ui_click');
      callbacks.onOpenShop();
    });

    btnRow.appendChild(botBtn);
    btnRow.appendChild(localBtn);
    btnRow.appendChild(shopBtn);

    heroCol.appendChild(logo);
    heroCol.appendChild(tierRow);
    heroCol.appendChild(btnRow);

    // Side Column (Loadout + Bounties)
    const sideCol = document.createElement('div');
    sideCol.className = 'rd-side-col';

    // Equipped Loadout Card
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
    this.miniCanvas.width = 140;
    this.miniCanvas.height = 56;
    this.miniCanvas.style.cssText = 'background:#090A0E;border:1px solid #232838;flex-shrink:0;';
    this.loadoutText = document.createElement('div');
    this.loadoutText.className = 'rd-loadout-meta';
    loadoutRow.appendChild(this.miniCanvas);
    loadoutRow.appendChild(this.loadoutText);
    loadoutPanel.appendChild(loadoutHead);
    loadoutPanel.appendChild(loadoutRow);

    // Bounties Card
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
    this.bountiesContainer.style.display = 'flex';
    this.bountiesContainer.style.flexDirection = 'column';
    this.bountiesContainer.style.gap = '6px';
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

    this.shop.subscribe(() => this.refreshData());
    this.refreshData();
    this.startMiniPreviewLoop();
  }

  private buildMixerPopover(): HTMLDivElement {
    const pop = document.createElement('div');
    pop.className = 'rd-popover rd-hidden';

    const makeSlider = (label: string, initial: number, onChange: (v: number) => void) => {
      const wrap = document.createElement('label');
      wrap.style.display = 'flex';
      wrap.style.flexDirection = 'column';
      wrap.style.gap = '3px';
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
    box.style.maxWidth = '540px';
    box.innerHTML = `
      <div class="rd-panel-head" style="font-size:24px;">
        <span>HOW TO PLAY RICOCHET DUEL</span>
        <button type="button" id="rd-rules-close" class="rd-mini-btn">CLOSE</button>
      </div>
      <div style="font-family:system-ui,sans-serif;font-size:14px;line-height:1.55;color:#D5DCEB;">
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
          ctx.clearRect(0, 0, 140, 56);
          ctx.fillStyle = '#090A0E';
          ctx.fillRect(0, 0, 140, 56);
          // Draw trail behind puck
          const trailPts = [];
          for (let i = 0; i < 6; i++) {
            trailPts.push({ x: 22 + i * 14, y: 28 + Math.sin(t * 4 + i * 0.5) * 3 });
          }
          paintBulletTrail(ctx, eq.trail, trailPts, '#FFB800', 5, true, t);
          ctx.save();
          ctx.translate(106, 28);
          paintPuckSkin(ctx, eq.skin, 16, '#00E5FF', false, t, 1);
          ctx.restore();
        }
      }
      this.miniAnimId = requestAnimationFrame(tick);
    };
    this.miniAnimId = requestAnimationFrame(tick);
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

    this.bountiesContainer.innerHTML = '';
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
      this.bountiesContainer.appendChild(row);
    }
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
  private previewId: CosmeticId = 'skin_default';

  private shardsLabel!: HTMLSpanElement;
  private tabsRow!: HTMLDivElement;
  private grid!: HTMLDivElement;
  private previewCanvas!: HTMLCanvasElement;
  private previewLabel!: HTMLDivElement;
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

    // Header
    const head = document.createElement('div');
    head.className = 'rd-panel-head';
    head.style.fontSize = '24px';
    const title = document.createElement('span');
    title.textContent = 'COSMETICS LOCKER & SHOP';
    this.shardsLabel = document.createElement('span');
    this.shardsLabel.style.color = '#FFB800';
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'rd-mini-btn';
    closeBtn.textContent = 'CLOSE';
    closeBtn.addEventListener('click', () => {
      void audioManager.playSfx('ui_click');
      this.hide();
      this.onCloseCallback?.();
    });
    head.appendChild(title);
    head.appendChild(this.shardsLabel);
    head.appendChild(closeBtn);

    // Category Tabs
    this.tabsRow = document.createElement('div');
    this.tabsRow.className = 'rd-tier-row';
    this.tabsRow.style.justifyContent = 'flex-start';

    // Body: Live Preview + Item Grid
    const body = document.createElement('div');
    body.className = 'rd-shop-body';

    const previewCol = document.createElement('div');
    previewCol.className = 'rd-card-panel';
    previewCol.style.alignItems = 'center';
    this.previewCanvas = document.createElement('canvas');
    this.previewCanvas.width = 200;
    this.previewCanvas.height = 170;
    this.previewCanvas.style.cssText = 'background:#090A0E;border:2px solid #232838;';
    this.previewLabel = document.createElement('div');
    this.previewLabel.style.cssText =
      'font-family:var(--font-game);font-size:16px;color:#F3F4F8;text-align:center;';
    previewCol.appendChild(this.previewCanvas);
    previewCol.appendChild(this.previewLabel);

    this.grid = document.createElement('div');
    this.grid.className = 'rd-shop-grid';

    body.appendChild(previewCol);
    body.appendChild(this.grid);

    // Footer: Rewarded Ad + Mythic Trial + Dev Shards shortcut
    const footer = document.createElement('div');
    footer.className = 'rd-btn-row';
    footer.style.justifyContent = 'space-between';

    const adBtn = document.createElement('button');
    adBtn.type = 'button';
    adBtn.className = 'rd-mini-btn rd-mini-btn--claim';
    adBtn.textContent = 'FREE +100 ◆ (WATCH AD)';
    adBtn.addEventListener('click', () => {
      this.store.requestRewardedAd('shards_100', () => {
        void audioManager.playSfx('shop_buy');
        this.render();
      });
    });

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

    footer.appendChild(adBtn);
    footer.appendChild(trialBtn);
    footer.appendChild(devBtn);

    box.appendChild(head);
    box.appendChild(this.tabsRow);
    box.appendChild(body);
    box.appendChild(footer);
    this.root.appendChild(box);
    document.body.appendChild(this.root);

    this.shop.subscribe(() => {
      if (this.isVisible()) this.render();
    });
    this.startPreviewLoop();
  }

  private render(): void {
    this.shardsLabel.textContent = `◆ ${this.shop.getShards()}${this.shop.isMythicTrialActive() ? ' · MYTHIC TRIAL' : ''}`;
    const eq = this.shop.getBaseEquipped();

    this.tabsRow.innerHTML = '';
    for (const tab of CATEGORY_TABS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `rd-tier-pill ${tab.id === this.activeCategory ? 'rd-tier-pill--active' : ''}`;
      btn.textContent = tab.label;
      btn.addEventListener('click', () => {
        void audioManager.playSfx('ui_click');
        this.activeCategory = tab.id;
        const first = COSMETIC_CATALOG.find((c) => c.category === tab.id);
        if (first) this.previewId = first.id;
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
      card.className = `rd-shop-card ${isEquipped ? 'rd-shop-card--equipped' : ''} ${this.previewId === item.id ? 'rd-shop-card--selected' : ''}`;
      card.addEventListener('mouseenter', () => {
        this.previewId = item.id;
        this.previewLabel.textContent = item.name;
      });
      card.addEventListener('click', () => {
        this.previewId = item.id;
        const res = this.shop.buyOrEquip(item.id);
        if (res === 'bought') {
          void audioManager.playSfx('shop_buy');
        } else if (res === 'equipped') {
          void audioManager.playSfx('ui_click');
        }
        this.render();
      });

      const statusText = isEquipped
        ? '<span style="color:#2EE59D;">EQUIPPED</span>'
        : unlocked
          ? '<span style="color:#00E5FF;">OWNED · EQUIP</span>'
          : `<span style="color:${this.shop.getShards() >= item.price ? '#FFB800' : '#FF3B30'};">${item.price} ◆</span>`;

      card.innerHTML = `
        <div style="font-family:var(--font-game);font-size:17px;color:#F3F4F8;">${item.name}</div>
        <div style="font-family:system-ui,sans-serif;font-size:12px;color:#9BA4B8;">${item.description}</div>
        <div style="font-family:var(--font-menu-solid);font-size:16px;">${statusText}</div>
      `;
      this.grid.appendChild(card);
    }

    this.previewLabel.textContent = COSMETIC_MAP[this.previewId].name;
  }

  private startPreviewLoop(): void {
    let last = performance.now();
    const tick = (now: number): void => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;

      if (this.isVisible()) {
        const ctx = this.previewCanvas.getContext('2d');
        if (ctx) {
          const t = now / 1000;
          this.fxLoopTimer += dt;
          ctx.clearRect(0, 0, 200, 170);
          ctx.fillStyle = '#090A0E';
          ctx.fillRect(0, 0, 200, 170);

          const eq = this.shop.getEquipped();
          const def: CosmeticDef = COSMETIC_MAP[this.previewId];

          if (def.category === 'skin') {
            ctx.save();
            ctx.translate(100 + Math.sin(t * 2) * 28, 85);
            paintPuckSkin(ctx, def.id as SkinId, 28, '#00E5FF', false, t, 1);
            ctx.restore();
          } else if (def.category === 'trail') {
            const bx = ((t * 140) % 200);
            const pts = [];
            for (let i = 0; i < 8; i++) {
              pts.push({ x: bx - (7 - i) * 12, y: 85 + Math.sin(t * 5 + i * 0.4) * 10 });
            }
            paintBulletTrail(ctx, def.id as TrailId, pts, '#FFB800', 7, true, t);
            ctx.fillStyle = '#FFB800';
            ctx.beginPath();
            ctx.arc(bx, 85 + Math.sin(t * 5 + 2.8) * 10, 7, 0, Math.PI * 2);
            ctx.fill();
          } else if (def.category === 'killFx') {
            if (this.fxLoopTimer >= 1.2) {
              this.fxLoopTimer = 0;
              triggerKillFx(this.previewFx, def.id as KillFxId, 100, 85, '#FF2E63');
            }
            ctx.save();
            ctx.translate(100, 85);
            paintPuckSkin(ctx, eq.skin, 18, '#FF2E63', false, t, -1);
            ctx.restore();
          } else if (def.category === 'parryFx') {
            if (this.fxLoopTimer >= 1.1) {
              this.fxLoopTimer = 0;
              triggerParryFx(this.previewFx, def.id as ParryFxId, 100, 85);
            }
            ctx.save();
            ctx.translate(100, 85);
            paintPuckSkin(ctx, eq.skin, 20, '#00E5FF', false, t, 1);
            ctx.restore();
          }

          this.previewFx.update(dt, [
            { id: 0, hp: 100, alive: true, dashTimer: 0, reloadTimer: 0, x: 100, y: 85, radius: 20 } as never,
            { id: 1, hp: 100, alive: true, dashTimer: 0, reloadTimer: 0, x: 100, y: 85, radius: 20 } as never,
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
    for (const r of this.previewFx.rings) {
      ctx.globalAlpha = Math.max(0, r.life / r.maxLife);
      ctx.strokeStyle = r.color;
      ctx.lineWidth = r.lineWidth;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.radius * 0.75, 0, Math.PI * 2);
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
    this.render();
    this.root.classList.remove('rd-hidden');
  }

  public hide(): void {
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
