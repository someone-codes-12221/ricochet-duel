import { audioManager } from '../audio/audioManager';
import { CARD_MAP, CARD_REGISTRY } from '../sim/cards';
import type { CardId, CardRarity, CardTag } from '../sim/types';
import { showGlobalToast } from './screens';
import { type PackPullResult, type PackTier, type ShopStateManager } from './shopState';

const SOLID_FONT = '"Barlow Condensed", "Arial Narrow", system-ui, -apple-system, sans-serif';

const RARITY_COLORS: Record<CardRarity, string> = {
  COMMON: '#94A3B8',
  UNCOMMON: '#00E5FF',
  RARE: '#FFB800',
  MYTHIC: '#FF2E63',
};

const PACK_META: Record<
  PackTier,
  {
    title: string;
    price: number;
    accent: string;
    glow: string;
    chips: string[];
    emblem: 'bolt' | 'prism' | 'skull';
  }
> = {
  STANDARD: {
    title: 'STANDARD PACK',
    price: 100,
    accent: '#00E5FF',
    glow: 'rgba(0,229,255,0.28)',
    chips: ['1+ UNC', '15% RARE', '4% MYTHIC'],
    emblem: 'bolt',
  },
  OVERCLOCK: {
    title: 'OVERCLOCK PACK',
    price: 220,
    accent: '#FFB800',
    glow: 'rgba(255,184,0,0.28)',
    chips: ['1+ RARE', '14% MYTHIC'],
    emblem: 'prism',
  },
  CHAOS: {
    title: 'CHAOS CRATE',
    price: 400,
    accent: '#FF2E63',
    glow: 'rgba(255,46,99,0.34)',
    chips: ['1 MYTHIC', '2 RARE+'],
    emblem: 'skull',
  },
};

function injectPackStyles(): void {
  if (document.getElementById('rd-pack-styles')) return;
  const style = document.createElement('style');
  style.id = 'rd-pack-styles';
  style.textContent = `
    @keyframes rdFoilSweep {
      0% { transform: translateX(-140%) skewX(-22deg); }
      100% { transform: translateX(240%) skewX(-22deg); }
    }
    @keyframes rdPackFloat {
      0%, 100% { transform: translateY(0px); }
      50% { transform: translateY(-4px); }
    }
    @keyframes rdArcadeSpin {
      0% { transform: perspective(1000px) rotateY(0deg) scale(0.95); }
      25% { transform: perspective(1000px) rotateY(360deg) scale(1.06); }
      65% { transform: perspective(1000px) rotateY(1080deg) scale(1.1); }
      88% { transform: perspective(1000px) rotateY(1420deg) scale(1.14); }
      100% { transform: perspective(1000px) rotateY(1440deg) scale(1.04); }
    }
    @keyframes rdSunburst {
      from { transform: rotate(0deg); }
      to { transform: rotate(360deg); }
    }
    @keyframes rdCardDeal {
      0% { opacity: 0; transform: translateY(28px) scale(0.7) rotateY(180deg); }
      100% { opacity: 1; transform: translateY(0) scale(1) rotateY(0deg); }
    }
    @keyframes rdCardWobble {
      0%, 100% { transform: rotateY(0deg) scale(1); }
      35% { transform: rotateY(-12deg) rotateZ(-2deg) scale(1.05); }
      70% { transform: rotateY(10deg) rotateZ(2deg) scale(1.03); }
    }
    @keyframes rdLockShake {
      0%, 100% { transform: translateX(0); }
      25% { transform: translateX(-5px); }
      50% { transform: translateX(5px); }
      75% { transform: translateX(-3px); }
    }
    @keyframes rdPityPulse {
      0%, 100% { opacity: 0.85; }
      50% { opacity: 1; box-shadow: 0 0 8px #FF2E63; }
    }
    .rd-foil-pack {
      position: relative;
      width: 68px;
      height: 92px;
      border-radius: 6px;
      overflow: hidden;
      flex-shrink: 0;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      background: linear-gradient(145deg, #1E2538 0%, #0D111A 60%, #1B2234 100%);
      box-shadow: 0 8px 20px rgba(0,0,0,0.65);
      animation: rdPackFloat 3.2s ease-in-out infinite;
    }
    .rd-foil-pack::before, .rd-foil-pack::after {
      content: '';
      position: absolute;
      left: 0; right: 0;
      height: 8px;
      background: repeating-linear-gradient(90deg, rgba(255,255,255,0.22) 0 3px, rgba(0,0,0,0.45) 3px 6px);
    }
    .rd-foil-pack::before { top: 0; }
    .rd-foil-pack::after { bottom: 0; }
    .rd-foil-sheen {
      position: absolute;
      inset: 0;
      width: 45%;
      background: linear-gradient(90deg, transparent, rgba(255,255,255,0.26), transparent);
      animation: rdFoilSweep 3.4s ease-in-out infinite;
      pointer-events: none;
    }
    .rd-pack-row {
      background: linear-gradient(135deg, #181D2B 0%, #11141E 100%);
      border-radius: 10px;
      padding: 10px 12px;
      display: flex;
      align-items: center;
      gap: 12px;
      transition: transform 0.12s ease, border-color 0.15s ease;
    }
    .rd-pack-open-btn {
      min-height: 40px;
      padding: 6px 12px;
      border: none;
      border-radius: 7px;
      font-family: ${SOLID_FONT};
      font-size: 16px;
      font-weight: 900;
      letter-spacing: 0.06em;
      cursor: pointer;
      color: #090A0E;
      box-shadow: inset 0 -2px 0 rgba(0,0,0,0.35), 0 3px 10px rgba(0,0,0,0.4);
      transition: transform 0.1s ease;
    }
    .rd-pack-open-btn:active {
      transform: scale(0.95);
    }
    .rd-codex-card {
      position: relative;
      background: linear-gradient(155deg, #1A2030 0%, #0E1119 100%);
      border-radius: 9px;
      padding: 10px 9px 9px;
      display: flex;
      flex-direction: column;
      gap: 5px;
      cursor: pointer;
      transition: transform 0.12s ease, border-color 0.15s ease, box-shadow 0.15s ease;
      overflow: hidden;
      text-align: left;
    }
    .rd-codex-card:active {
      transform: scale(0.97);
    }
    .rd-codex-locked {
      background: linear-gradient(155deg, #131620 0%, #0B0D13 100%);
      background-image: repeating-linear-gradient(0deg, rgba(255,255,255,0.018) 0 1px, transparent 1px 3px);
    }
    @media (prefers-reduced-motion: reduce) {
      .rd-foil-pack, .rd-foil-sheen { animation: none !important; }
    }
  `;
  document.head.appendChild(style);
}

function getEmblemSvg(kind: 'bolt' | 'prism' | 'skull', color: string): string {
  if (kind === 'bolt') {
    return `<svg width="28" height="28" viewBox="0 0 24 24" fill="${color}"><path d="M13 2L4 14h6l-1 8 11-12h-6l-1-8z"/></svg>`;
  }
  if (kind === 'prism') {
    return `<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2.2"><polygon points="12,3 21,19 3,19"/><line x1="12" y1="3" x2="12" y2="19"/></svg>`;
  }
  return `<svg width="28" height="28" viewBox="0 0 24 24" fill="${color}"><path d="M12 2l2.4 5.2L20 8l-4 4 1 5.6L12 15l-5 2.6 1-5.6-4-4 5.6-.8z"/></svg>`;
}

function getCardIconSvg(tag: CardTag, color: string): string {
  if (tag === 'OFFENSE') {
    return `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2.3"><circle cx="12" cy="12" r="7"/><line x1="12" y1="2" x2="12" y2="6"/><line x1="12" y1="18" x2="12" y2="22"/><line x1="2" y1="12" x2="6" y2="12"/><line x1="18" y1="12" x2="22" y2="12"/></svg>`;
  }
  if (tag === 'PHYSICS') {
    return `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2.3"><polyline points="3,17 10,6 15,15 21,5"/></svg>`;
  }
  if (tag === 'DEFENSE') {
    return `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2.3"><path d="M12 3l8 3v6c0 5-3.5 8.5-8 10-4.5-1.5-8-5-8-10V6l8-3z"/></svg>`;
  }
  return `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2.3"><path d="M13 2L4 14h6l-1 8 11-12h-6z"/></svg>`;
}

export class PackModal {
  private root: HTMLDivElement;
  private shop: ShopStateManager;
  private onCloseCallback: () => void;

  private shardsLabel!: HTMLSpanElement;
  private pityTicks: HTMLSpanElement[] = [];
  private pityLabel!: HTMLSpanElement;
  private tabPacksBtn!: HTMLButtonElement;
  private tabCodexBtn!: HTMLButtonElement;
  private packsView!: HTMLDivElement;
  private codexWrap!: HTMLDivElement;
  private deckCountLabel!: HTMLSpanElement;
  private codexOwnedTitle!: HTMLDivElement;
  private codexOwnedGrid!: HTMLDivElement;
  private codexLockedTitle!: HTMLDivElement;
  private codexLockedGrid!: HTMLDivElement;
  private ripOverlay!: HTMLDivElement;
  private packButtons = new Map<PackTier, HTMLButtonElement>();

  private activeTab: 'packs' | 'codex' = 'packs';
  private codexFilter: 'ALL' | 'IN_DECK' | 'MYTHIC' = 'ALL';
  private filterBtns = new Map<'ALL' | 'IN_DECK' | 'MYTHIC', HTMLButtonElement>();
  private isOpening = false;

  constructor(shop: ShopStateManager, onClose: () => void) {
    injectPackStyles();
    this.shop = shop;
    this.onCloseCallback = onClose;

    this.root = document.createElement('div');
    this.root.id = 'rd-pack-modal';
    this.root.style.cssText = `
      position: fixed;
      inset: 0;
      display: none;
      align-items: center;
      justify-content: center;
      padding: env(safe-area-inset-top, 4px) env(safe-area-inset-right, 4px) env(safe-area-inset-bottom, 4px) env(safe-area-inset-left, 4px);
      background: rgba(9, 10, 14, 0.88);
      backdrop-filter: blur(6px);
      -webkit-backdrop-filter: blur(6px);
      z-index: 65;
      font-family: ${SOLID_FONT};
    `;

    const box = document.createElement('div');
    box.style.cssText = `
      position: relative;
      width: min(97vw, 880px);
      height: min(95dvh, 660px);
      background: #12151E;
      border: 2px solid #2A3142;
      border-radius: 12px;
      display: flex;
      flex-direction: column;
      overflow: hidden;
      box-shadow: 0 24px 60px rgba(0, 0, 0, 0.85);
    `;

    // Header
    const head = document.createElement('div');
    head.style.cssText = `
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 6px 12px;
      background: #0D0F15;
      border-bottom: 1px solid #232838;
      min-height: 44px;
      flex-shrink: 0;
    `;

    const tabs = document.createElement('div');
    tabs.style.cssText = 'display:flex;gap:6px;';
    this.tabPacksBtn = this.makeTabBtn('PACKS', () => this.switchTab('packs'));
    this.tabCodexBtn = this.makeTabBtn('CODEX', () => this.switchTab('codex'));
    tabs.appendChild(this.tabPacksBtn);
    tabs.appendChild(this.tabCodexBtn);

    const rightHead = document.createElement('div');
    rightHead.style.cssText = 'display:flex;align-items:center;gap:8px;';
    this.shardsLabel = document.createElement('span');
    this.shardsLabel.style.cssText =
      'padding:4px 10px;background:#1A1F2B;border:1px solid #FFB800;border-radius:6px;color:#FFB800;font-size:15px;font-weight:800;';

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.textContent = '✕';
    closeBtn.style.cssText = `
      width:38px;height:38px;border-radius:6px;border:1px solid #2A3142;
      background:#1A1F2B;color:#F8FAFC;font-size:18px;font-weight:900;cursor:pointer;
    `;
    closeBtn.addEventListener('click', () => {
      if (this.isOpening) return;
      void audioManager.playSfx('ui_click');
      this.hide();
    });

    rightHead.appendChild(this.shardsLabel);
    rightHead.appendChild(closeBtn);
    head.appendChild(tabs);
    head.appendChild(rightHead);

    // Segmented Arcade Pity Gauge
    const pityWrap = document.createElement('div');
    pityWrap.style.cssText = `
      display:flex;align-items:center;gap:10px;padding:6px 12px;
      background:#0F1219;border-bottom:1px solid #1E2433;flex-shrink:0;
    `;
    this.pityLabel = document.createElement('span');
    this.pityLabel.style.cssText =
      'font-size:13px;font-weight:800;color:#FF2E63;letter-spacing:0.06em;white-space:nowrap;';
    const pityTicksWrap = document.createElement('div');
    pityTicksWrap.style.cssText = 'flex:1;display:grid;grid-template-columns:repeat(10,1fr);gap:3px;';
    for (let i = 0; i < 10; i++) {
      const tick = document.createElement('span');
      tick.style.cssText =
        'height:8px;border-radius:2px;background:#1A1F2B;border:1px solid #2A3142;transition:background 0.2s ease;';
      this.pityTicks.push(tick);
      pityTicksWrap.appendChild(tick);
    }
    pityWrap.appendChild(this.pityLabel);
    pityWrap.appendChild(pityTicksWrap);

    // Packs View
    this.packsView = document.createElement('div');
    this.packsView.style.cssText = `
      flex:1;min-height:0;overflow-y:auto;padding:10px 12px;
      display:flex;flex-direction:column;gap:10px;-webkit-overflow-scrolling:touch;
    `;
    for (const tier of ['STANDARD', 'OVERCLOCK', 'CHAOS'] as const) {
      const row = this.buildPackRow(tier);
      this.packsView.appendChild(row);
    }

    // Codex View (Sticky Loadout Bar + Scrollable Two-Section Body)
    this.codexWrap = document.createElement('div');
    this.codexWrap.style.cssText = 'flex:1;min-height:0;display:none;flex-direction:column;';

    const deckBar = document.createElement('div');
    deckBar.style.cssText = `
      display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:6px;
      padding:7px 12px;background:#10141E;border-bottom:1px solid #232838;flex-shrink:0;
    `;
    const deckLeft = document.createElement('div');
    deckLeft.style.cssText = 'display:flex;align-items:center;gap:8px;';
    this.deckCountLabel = document.createElement('span');
    this.deckCountLabel.style.cssText =
      'font-size:15px;font-weight:900;color:#00E5FF;letter-spacing:0.05em;';
    const autoFillBtn = this.makeSmallBtn('AUTO-FILL', '#00E5FF', () => {
      void audioManager.playSfx('ui_click');
      this.shop.autoFillDeck();
      this.renderCodex();
      showGlobalToast('DECK AUTO-FILLED TO 20/20');
    });
    const resetBtn = this.makeSmallBtn('RESET', '#94A3B8', () => {
      void audioManager.playSfx('ui_click');
      this.shop.resetDeckToStarter();
      this.renderCodex();
      showGlobalToast('DECK RESET TO STARTER 20');
    });
    deckLeft.appendChild(this.deckCountLabel);
    deckLeft.appendChild(autoFillBtn);
    deckLeft.appendChild(resetBtn);

    const filterGroup = document.createElement('div');
    filterGroup.style.cssText = 'display:flex;gap:4px;';
    for (const f of ['ALL', 'IN_DECK', 'MYTHIC'] as const) {
      const btn = this.makeSmallBtn(f === 'IN_DECK' ? 'IN DECK' : f, '#F8FAFC', () => {
        void audioManager.playSfx('ui_click');
        this.codexFilter = f;
        this.renderCodex();
      });
      this.filterBtns.set(f, btn);
      filterGroup.appendChild(btn);
    }

    deckBar.appendChild(deckLeft);
    deckBar.appendChild(filterGroup);

    const codexScroll = document.createElement('div');
    codexScroll.style.cssText =
      'flex:1;min-height:0;overflow-y:auto;padding:10px 12px;-webkit-overflow-scrolling:touch;display:flex;flex-direction:column;gap:12px;';

    this.codexOwnedTitle = document.createElement('div');
    this.codexOwnedTitle.style.cssText =
      'font-size:14px;font-weight:900;color:#00E5FF;letter-spacing:0.08em;';

    this.codexOwnedGrid = document.createElement('div');
    this.codexOwnedGrid.style.cssText =
      'display:grid;grid-template-columns:repeat(auto-fill,minmax(168px,1fr));gap:8px;';

    this.codexLockedTitle = document.createElement('div');
    this.codexLockedTitle.style.cssText =
      'font-size:14px;font-weight:900;color:#94A3B8;letter-spacing:0.08em;padding-top:6px;border-top:1px solid #232838;';

    this.codexLockedGrid = document.createElement('div');
    this.codexLockedGrid.style.cssText =
      'display:grid;grid-template-columns:repeat(auto-fill,minmax(168px,1fr));gap:8px;';

    codexScroll.appendChild(this.codexOwnedTitle);
    codexScroll.appendChild(this.codexOwnedGrid);
    codexScroll.appendChild(this.codexLockedTitle);
    codexScroll.appendChild(this.codexLockedGrid);

    this.codexWrap.appendChild(deckBar);
    this.codexWrap.appendChild(codexScroll);

    // Pack-Rip Spotlight Stage
    this.ripOverlay = document.createElement('div');
    this.ripOverlay.style.cssText = `
      position:absolute;inset:0;background:rgba(6,7,10,0.96);
      display:none;flex-direction:column;align-items:center;justify-content:center;
      gap:14px;padding:14px;z-index:70;overflow:hidden;
    `;

    box.appendChild(head);
    box.appendChild(pityWrap);
    box.appendChild(this.packsView);
    box.appendChild(this.codexWrap);
    box.appendChild(this.ripOverlay);
    this.root.appendChild(box);
    document.body.appendChild(this.root);

    this.shop.subscribe(() => this.refresh());
  }

  private makeTabBtn(label: string, onClick: () => void): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = label;
    btn.style.cssText = `
      min-height:36px;padding:4px 14px;border-radius:6px;border:1px solid #2A3142;
      background:#1A1F2B;color:#F8FAFC;font-family:${SOLID_FONT};
      font-size:15px;font-weight:800;letter-spacing:0.06em;cursor:pointer;
    `;
    btn.addEventListener('click', () => {
      if (this.isOpening) return;
      void audioManager.playSfx('ui_click');
      onClick();
    });
    return btn;
  }

  private makeSmallBtn(label: string, color: string, onClick: () => void): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = label;
    btn.style.cssText = `
      min-height:30px;padding:3px 9px;border-radius:5px;border:1px solid #2A3142;
      background:#181D2B;color:${color};font-family:${SOLID_FONT};
      font-size:12px;font-weight:800;letter-spacing:0.06em;cursor:pointer;
    `;
    btn.addEventListener('click', onClick);
    return btn;
  }

  private buildPackRow(tier: PackTier): HTMLDivElement {
    const meta = PACK_META[tier];
    const row = document.createElement('div');
    row.className = 'rd-pack-row';
    row.style.border = `2px solid ${meta.accent}55`;
    row.style.boxShadow = `inset 0 0 24px ${meta.glow}`;

    // Foil pack art
    const packArt = document.createElement('div');
    packArt.className = 'rd-foil-pack';
    packArt.style.border = `2px solid ${meta.accent}`;
    packArt.innerHTML = `
      <div class="rd-foil-sheen"></div>
      ${getEmblemSvg(meta.emblem, meta.accent)}
      <span style="font-size:10px;font-weight:900;color:${meta.accent};letter-spacing:0.08em;margin-top:4px;">3X</span>
    `;

    // Middle info
    const info = document.createElement('div');
    info.style.cssText = 'flex:1;min-width:0;display:flex;flex-direction:column;gap:5px;';
    const titleEl = document.createElement('div');
    titleEl.style.cssText = `font-size:20px;font-weight:900;color:${meta.accent};letter-spacing:0.06em;line-height:1;`;
    titleEl.textContent = meta.title;

    const chipsRow = document.createElement('div');
    chipsRow.style.cssText = 'display:flex;flex-wrap:wrap;gap:4px;';
    for (const c of meta.chips) {
      const chip = document.createElement('span');
      chip.style.cssText =
        'padding:2px 6px;border-radius:4px;background:#0D1017;border:1px solid #2A3142;color:#E2E8F0;font-size:11px;font-weight:800;letter-spacing:0.04em;';
      chip.textContent = c;
      chipsRow.appendChild(chip);
    }
    info.appendChild(titleEl);
    info.appendChild(chipsRow);

    // Open button
    const openBtn = document.createElement('button');
    openBtn.type = 'button';
    openBtn.className = 'rd-pack-open-btn';
    openBtn.style.background = meta.accent;
    openBtn.textContent = `OPEN · ${meta.price} ◆`;
    openBtn.addEventListener('click', () => this.handleOpenPack(tier));
    this.packButtons.set(tier, openBtn);

    row.appendChild(packArt);
    row.appendChild(info);
    row.appendChild(openBtn);
    return row;
  }

  private handleOpenPack(tier: PackTier): void {
    if (this.isOpening) return;
    const useFree = tier === 'STANDARD' && this.shop.hasFreeWelcomePack();
    const res = this.shop.openCardPack(tier, useFree);
    if (!res.ok) {
      void audioManager.playSfx('ui_click');
      showGlobalToast('NOT ENOUGH SHARDS');
      return;
    }

    this.isOpening = true;
    void audioManager.playSfx('overcharge');
    try {
      navigator.vibrate?.(20);
    } catch {
      // Ignore
    }

    this.runArcadeSpinAndDeal(tier, res.pulls, res.totalRefund);
    this.refresh();
  }

  private runArcadeSpinAndDeal(
    tier: PackTier,
    pulls: PackPullResult[],
    totalRefund: number,
  ): void {
    const meta = PACK_META[tier];
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.ripOverlay.innerHTML = '';
    this.ripOverlay.style.display = 'flex';

    // Radial sunburst backdrop
    const sunburst = document.createElement('div');
    sunburst.style.cssText = `
      position:absolute;width:480px;height:480px;border-radius:50%;
      background:repeating-conic-gradient(from 0deg, ${meta.accent}18 0deg 14deg, transparent 14deg 28deg);
      animation:${reducedMotion ? 'none' : 'rdSunburst 12s linear infinite'};
      pointer-events:none;
    `;
    this.ripOverlay.appendChild(sunburst);

    // 3D Spinning Foil Pack Stage
    const spinPack = document.createElement('div');
    spinPack.className = 'rd-foil-pack';
    spinPack.style.cssText = `
      width:118px;height:160px;border:3px solid ${meta.accent};
      box-shadow:0 0 36px ${meta.accent}88;z-index:2;
      animation:${reducedMotion ? 'none' : 'rdArcadeSpin 1.15s cubic-bezier(0.22,1,0.36,1) forwards'};
    `;
    spinPack.innerHTML = `
      <div class="rd-foil-sheen"></div>
      ${getEmblemSvg(meta.emblem, meta.accent)}
      <span style="font-size:13px;font-weight:900;color:${meta.accent};letter-spacing:0.08em;margin-top:6px;">${meta.title.split(' ')[0]}</span>
    `;
    this.ripOverlay.appendChild(spinPack);

    const spinMs = reducedMotion ? 160 : 1200;
    window.setTimeout(() => {
      void audioManager.playSfx('parry');
      this.showDealStage(tier, pulls, totalRefund);
    }, spinMs);
  }

  private showDealStage(
    tier: PackTier,
    pulls: PackPullResult[],
    totalRefund: number,
  ): void {
    const meta = PACK_META[tier];
    this.ripOverlay.innerHTML = '';

    const title = document.createElement('div');
    title.style.cssText = 'font-size:22px;font-weight:900;color:#F8FAFC;letter-spacing:0.08em;';
    title.textContent = 'TAP CARDS TO REVEAL';

    const row = document.createElement('div');
    row.style.cssText =
      'display:flex;flex-wrap:wrap;justify-content:center;gap:10px;width:100%;max-width:740px;';

    let revealedCount = 0;
    const footer = document.createElement('div');
    footer.style.cssText = 'display:flex;gap:10px;flex-wrap:wrap;justify-content:center;';

    const revealAllBtn = document.createElement('button');
    revealAllBtn.type = 'button';
    revealAllBtn.textContent = 'REVEAL ALL';
    revealAllBtn.style.cssText = `
      min-height:44px;padding:8px 20px;border:none;border-radius:8px;
      background:#00E5FF;color:#090A0E;font-family:${SOLID_FONT};
      font-size:17px;font-weight:900;letter-spacing:0.06em;cursor:pointer;
    `;

    const openAnotherBtn = document.createElement('button');
    openAnotherBtn.type = 'button';
    openAnotherBtn.textContent = `OPEN ANOTHER · ${meta.price} ◆`;
    openAnotherBtn.style.cssText = `
      display:none;min-height:44px;padding:8px 18px;border:2px solid ${meta.accent};border-radius:8px;
      background:#161A24;color:${meta.accent};font-family:${SOLID_FONT};
      font-size:16px;font-weight:900;letter-spacing:0.06em;cursor:pointer;
    `;
    openAnotherBtn.addEventListener('click', () => {
      this.isOpening = false;
      this.handleOpenPack(tier);
    });

    const doneBtn = document.createElement('button');
    doneBtn.type = 'button';
    doneBtn.textContent = totalRefund > 0 ? `DONE (+${totalRefund} ◆)` : 'DONE';
    doneBtn.style.cssText = `
      display:none;min-height:44px;padding:8px 24px;border:none;border-radius:8px;
      background:#2EE59D;color:#090A0E;font-family:${SOLID_FONT};
      font-size:17px;font-weight:900;letter-spacing:0.06em;cursor:pointer;
    `;
    doneBtn.addEventListener('click', () => {
      void audioManager.playSfx('ui_click');
      this.isOpening = false;
      this.ripOverlay.style.display = 'none';
    });

    const cardEntries: { reveal: () => void; done: boolean }[] = [];

    pulls.forEach((pull, idx) => {
      const def = CARD_MAP[pull.cardId];
      const color = RARITY_COLORS[pull.rarity];
      const cardBtn = document.createElement('button');
      cardBtn.type = 'button';
      cardBtn.style.cssText = `
        width:min(28vw, 195px);min-width:136px;min-height:172px;
        background:linear-gradient(155deg, #1B2133 0%, #0E111A 100%);
        border:2px solid ${color};border-radius:10px;padding:10px;
        display:flex;flex-direction:column;align-items:center;justify-content:center;
        gap:7px;text-align:center;cursor:pointer;font-family:${SOLID_FONT};color:#F8FAFC;
        box-shadow:0 0 20px ${color}44;
        animation:rdCardDeal 0.34s ease-out ${idx * 70}ms both;
      `;
      cardBtn.innerHTML = `
        <div style="font-size:12px;font-weight:800;color:${color};letter-spacing:0.08em;">${pull.rarity}</div>
        <div style="font-size:28px;font-weight:900;color:#F8FAFC;">?</div>
        <div style="font-size:11px;font-weight:800;color:#9BA4B8;">TAP TO FLIP</div>
      `;

      const entry = {
        done: false,
        reveal: () => {
          if (entry.done) {
            cardBtn.style.animation = 'rdCardWobble 0.28s ease';
            void audioManager.playSfx('ui_click', { volume: 0.28, pitch: 1.2 });
            window.setTimeout(() => {
              cardBtn.style.animation = '';
            }, 280);
            return;
          }
          entry.done = true;
          revealedCount += 1;
          void audioManager.playSfx(
            pull.rarity === 'MYTHIC' || pull.rarity === 'RARE' ? 'overcharge' : 'card_pick',
          );
          const badge = pull.isNew
            ? '<span style="padding:2px 8px;border-radius:4px;background:#2EE59D;color:#090A0E;font-size:12px;font-weight:900;">NEW!</span>'
            : `<span style="padding:2px 8px;border-radius:4px;background:#FFB800;color:#090A0E;font-size:12px;font-weight:900;">DUPLICATE · +${pull.refundShards} ◆</span>`;
          cardBtn.innerHTML = `
            <div style="display:flex;align-items:center;gap:5px;font-size:11px;font-weight:800;color:${color};letter-spacing:0.08em;">
              ${getCardIconSvg(def.tag, color)}<span>${pull.rarity}</span>
            </div>
            <div style="font-size:17px;font-weight:900;color:#F8FAFC;line-height:1.1;">${def.name}</div>
            <div style="font-family:system-ui,sans-serif;font-size:11px;color:#CBD5E1;line-height:1.3;">${def.description}</div>
            ${badge}
          `;
          if (revealedCount >= pulls.length) {
            this.isOpening = false;
            revealAllBtn.style.display = 'none';
            doneBtn.style.display = 'block';
            if (this.shop.getShards() >= meta.price) {
              openAnotherBtn.style.display = 'block';
            }
          }
        },
      };
      cardBtn.addEventListener('click', entry.reveal);
      cardEntries.push(entry);
      row.appendChild(cardBtn);
    });

    revealAllBtn.addEventListener('click', () => {
      cardEntries.forEach((c, i) => {
        window.setTimeout(() => c.reveal(), i * 160);
      });
    });

    footer.appendChild(revealAllBtn);
    footer.appendChild(openAnotherBtn);
    footer.appendChild(doneBtn);
    this.ripOverlay.appendChild(title);
    this.ripOverlay.appendChild(row);
    this.ripOverlay.appendChild(footer);
  }

  private switchTab(tab: 'packs' | 'codex'): void {
    this.activeTab = tab;
    this.packsView.style.display = tab === 'packs' ? 'flex' : 'none';
    this.codexWrap.style.display = tab === 'codex' ? 'flex' : 'none';
    this.refresh();
  }

  private renderCodex(): void {
    const unlockedIds = this.shop.getUnlockedCardIds();
    const unlockedSet = new Set<CardId>(unlockedIds);
    const deckSet = new Set<CardId>(this.shop.getRawMatchDeckIds());

    this.deckCountLabel.textContent = `DECK: ${deckSet.size} / 20`;
    this.deckCountLabel.style.color = deckSet.size === 20 ? '#2EE59D' : '#FFB800';

    for (const [f, btn] of this.filterBtns) {
      const active = this.codexFilter === f;
      btn.style.borderColor = active ? '#00E5FF' : '#2A3142';
      btn.style.background = active ? '#122634' : '#181D2B';
      btn.style.color = active ? '#00E5FF' : '#CBD5E1';
    }

    const ownedDefs = CARD_REGISTRY.filter((def) => {
      if (!unlockedSet.has(def.id)) return false;
      if (this.codexFilter === 'IN_DECK') return deckSet.has(def.id);
      if (this.codexFilter === 'MYTHIC') return def.rarity === 'MYTHIC';
      return true;
    });
    const lockedDefs = CARD_REGISTRY.filter((def) => !unlockedSet.has(def.id));

    this.codexOwnedTitle.textContent = `COLLECTION & DECK (${unlockedSet.size} UNLOCKED · ${deckSet.size}/20 IN DECK)`;
    this.codexOwnedGrid.innerHTML = '';

    for (const def of ownedDefs) {
      const inDeck = deckSet.has(def.id);
      const color = RARITY_COLORS[def.rarity];
      const cell = document.createElement('button');
      cell.type = 'button';
      cell.className = 'rd-codex-card';
      cell.style.border = inDeck ? `2px solid ${color}` : '1px solid #2A3142';
      cell.style.boxShadow = inDeck ? `0 0 14px ${color}33` : 'none';
      cell.style.opacity = inDeck ? '1' : '0.72';

      cell.innerHTML = `
        <div style="position:absolute;top:0;left:0;right:0;height:3px;background:${color};"></div>
        <div style="display:flex;justify-content:space-between;align-items:center;gap:4px;">
          <span style="display:inline-flex;align-items:center;gap:4px;font-size:11px;font-weight:800;color:${color};">
            ${getCardIconSvg(def.tag, color)} ${def.rarity}
          </span>
          <span style="padding:1px 6px;border-radius:4px;font-size:10px;font-weight:900;background:${inDeck ? '#2EE59D' : '#1E2433'};color:${inDeck ? '#090A0E' : '#94A3B8'};">
            ${inDeck ? 'IN DECK' : 'BENCH'}
          </span>
        </div>
        <div style="font-size:15px;font-weight:900;color:#F8FAFC;letter-spacing:0.03em;">${def.name}</div>
        <div style="font-family:system-ui,sans-serif;font-size:11px;color:#CBD5E1;line-height:1.3;">${def.description}</div>
      `;

      cell.addEventListener('click', () => {
        const res = this.shop.toggleDeckCard(def.id);
        if (!res.ok && res.full) {
          void audioManager.playSfx('ui_click', { volume: 0.25, pitch: 0.75 });
          cell.style.animation = 'rdLockShake 0.25s ease';
          showGlobalToast('DECK FULL — REMOVE 1 CARD');
          window.setTimeout(() => {
            cell.style.animation = '';
          }, 260);
          return;
        }
        void audioManager.playSfx('ui_click');
        try {
          navigator.vibrate?.(8);
        } catch {
          // Ignore
        }
        this.renderCodex();
      });

      this.codexOwnedGrid.appendChild(cell);
    }

    // Separate Redacted Unobtained Section (ZERO real name, ID, or description in DOM)
    this.codexLockedTitle.textContent = `UNOBTAINED · LOCKED (${lockedDefs.length} REMAINING)`;
    this.codexLockedGrid.innerHTML = '';

    for (const def of lockedDefs) {
      const color = RARITY_COLORS[def.rarity];
      const cell = document.createElement('button');
      cell.type = 'button';
      cell.className = 'rd-codex-card rd-codex-locked';
      cell.style.border = `1px solid ${color}55`;
      cell.innerHTML = `
        <div style="position:absolute;top:0;left:0;right:0;height:3px;background:${color}66;"></div>
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <span style="font-size:11px;font-weight:800;color:${color};">${def.rarity}</span>
          <span style="font-size:11px;font-weight:900;color:#64748B;">LOCKED</span>
        </div>
        <div style="display:flex;align-items:center;gap:6px;margin:2px 0;">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2.2"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>
          <span style="font-size:17px;font-weight:900;color:#E2E8F0;letter-spacing:0.12em;">???</span>
        </div>
        <div style="font-family:system-ui,sans-serif;font-size:10px;font-weight:700;color:#64748B;letter-spacing:0.04em;">PULL FROM PACKS</div>
      `;
      cell.addEventListener('click', () => {
        void audioManager.playSfx('ui_click', { volume: 0.25, pitch: 0.7 });
        cell.style.animation = 'rdLockShake 0.25s ease';
        showGlobalToast('LOCKED — OPEN PACKS TO DISCOVER');
        window.setTimeout(() => {
          cell.style.animation = '';
        }, 260);
      });
      this.codexLockedGrid.appendChild(cell);
    }
  }

  public refresh(): void {
    this.shardsLabel.textContent = `${this.shop.getShards()} ◆`;
    const pity = this.shop.getMythicPityCount();
    this.pityLabel.textContent = `MYTHIC PITY: ${pity} / 10`;

    for (let i = 0; i < 10; i++) {
      const tick = this.pityTicks[i]!;
      const lit = i < pity;
      tick.style.background = lit ? (pity >= 8 ? '#FF2E63' : '#FFB800') : '#1A1F2B';
      tick.style.animation = lit && pity >= 8 ? 'rdPityPulse 1s ease-in-out infinite' : 'none';
    }

    this.tabPacksBtn.style.borderColor = this.activeTab === 'packs' ? '#00E5FF' : '#2A3142';
    this.tabPacksBtn.style.color = this.activeTab === 'packs' ? '#00E5FF' : '#F8FAFC';
    this.tabCodexBtn.style.borderColor = this.activeTab === 'codex' ? '#00E5FF' : '#2A3142';
    this.tabCodexBtn.style.color = this.activeTab === 'codex' ? '#00E5FF' : '#F8FAFC';

    const stdBtn = this.packButtons.get('STANDARD');
    if (stdBtn) {
      stdBtn.textContent = this.shop.hasFreeWelcomePack()
        ? 'CLAIM FREE!'
        : 'OPEN · 100 ◆';
    }

    if (this.activeTab === 'codex') {
      this.renderCodex();
    }
  }

  public show(): void {
    this.refresh();
    this.root.style.display = 'flex';
  }

  public hide(): void {
    this.isOpening = false;
    this.root.style.display = 'none';
    this.ripOverlay.style.display = 'none';
    this.onCloseCallback();
  }

  public isVisible(): boolean {
    return this.root.style.display === 'flex';
  }
}
