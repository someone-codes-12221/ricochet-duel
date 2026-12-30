import { audioManager } from '../audio/audioManager';
import { CARD_MAP, CARD_REGISTRY } from '../sim/cards';
import type { CardRarity } from '../sim/types';
import { type PackPullResult, type PackTier, type ShopStateManager } from './shopState';

const SOLID_FONT = '"Barlow Condensed", "Arial Narrow", system-ui, -apple-system, sans-serif';

const RARITY_COLORS: Record<CardRarity, string> = {
  COMMON: '#94A3B8',
  UNCOMMON: '#00E5FF',
  RARE: '#FFB800',
  MYTHIC: '#FF2E63',
};

export class PackModal {
  private root: HTMLDivElement;
  private shop: ShopStateManager;
  private onCloseCallback: () => void;

  private shardsLabel!: HTMLSpanElement;
  private pityBarFill!: HTMLDivElement;
  private pityLabel!: HTMLSpanElement;
  private tabPacksBtn!: HTMLButtonElement;
  private tabCodexBtn!: HTMLButtonElement;
  private packsView!: HTMLDivElement;
  private codexView!: HTMLDivElement;
  private ripOverlay!: HTMLDivElement;
  private standardBtn!: HTMLButtonElement;

  private activeTab: 'packs' | 'codex' = 'packs';

  constructor(shop: ShopStateManager, onClose: () => void) {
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
      background: rgba(9, 10, 14, 0.88);
      backdrop-filter: blur(6px);
      -webkit-backdrop-filter: blur(6px);
      z-index: 65;
      font-family: ${SOLID_FONT};
    `;

    const box = document.createElement('div');
    box.style.cssText = `
      width: min(96vw, 860px);
      height: min(94dvh, 620px);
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
      padding: 8px 12px;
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
    rightHead.style.cssText = 'display:flex;align-items:center;gap:10px;';
    this.shardsLabel = document.createElement('span');
    this.shardsLabel.style.cssText =
      'padding:4px 10px;background:#1A1F2B;border:1px solid #FFB800;border-radius:6px;color:#FFB800;font-size:15px;font-weight:800;';

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.textContent = '✕';
    closeBtn.style.cssText = `
      width:36px;height:36px;border-radius:6px;border:1px solid #2A3142;
      background:#1A1F2B;color:#F8FAFC;font-size:18px;font-weight:900;cursor:pointer;
    `;
    closeBtn.addEventListener('click', () => {
      void audioManager.playSfx('ui_click');
      this.hide();
    });

    rightHead.appendChild(this.shardsLabel);
    rightHead.appendChild(closeBtn);
    head.appendChild(tabs);
    head.appendChild(rightHead);

    // Pity bar
    const pityWrap = document.createElement('div');
    pityWrap.style.cssText = `
      display:flex;align-items:center;gap:10px;padding:6px 12px;
      background:#0F1219;border-bottom:1px solid #1E2433;flex-shrink:0;
    `;
    this.pityLabel = document.createElement('span');
    this.pityLabel.style.cssText = 'font-size:13px;font-weight:800;color:#FF2E63;letter-spacing:0.06em;white-space:nowrap;';
    const pityTrack = document.createElement('div');
    pityTrack.style.cssText =
      'flex:1;height:8px;background:#1A1F2B;border-radius:4px;overflow:hidden;border:1px solid #2A3142;';
    this.pityBarFill = document.createElement('div');
    this.pityBarFill.style.cssText =
      'height:100%;width:0%;background:linear-gradient(90deg,#FFB800,#FF2E63);transition:width 0.25s ease;';
    pityTrack.appendChild(this.pityBarFill);
    pityWrap.appendChild(this.pityLabel);
    pityWrap.appendChild(pityTrack);

    // Packs View
    this.packsView = document.createElement('div');
    this.packsView.style.cssText = `
      flex:1;min-height:0;overflow-y:auto;padding:12px;
      display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:12px;
      align-content:start;
    `;

    this.standardBtn = this.buildPackCard(
      'STANDARD PACK',
      'STANDARD',
      '100 ◆',
      '3 Cards · 1+ Uncommon · 15% Rare · 4% Mythic',
      '#00E5FF',
    );
    const overclockBtn = this.buildPackCard(
      'OVERCLOCK PACK',
      'OVERCLOCK',
      '220 ◆',
      '3 Cards · 1+ Rare · 14% Mythic',
      '#FFB800',
    );
    const chaosBtn = this.buildPackCard(
      'CHAOS CRATE',
      'CHAOS',
      '400 ◆',
      '3 Cards · 1 Guaranteed Mythic + 2 Rare+',
      '#FF2E63',
    );
    this.packsView.appendChild(this.standardBtn);
    this.packsView.appendChild(overclockBtn);
    this.packsView.appendChild(chaosBtn);

    // Codex View
    this.codexView = document.createElement('div');
    this.codexView.style.cssText = `
      flex:1;min-height:0;overflow-y:auto;padding:12px;
      display:none;grid-template-columns:repeat(auto-fill,minmax(175px,1fr));gap:8px;
      align-content:start;-webkit-overflow-scrolling:touch;
    `;

    // Pack-Rip Overlay
    this.ripOverlay = document.createElement('div');
    this.ripOverlay.style.cssText = `
      position:absolute;inset:0;background:rgba(6,7,10,0.95);
      display:none;flex-direction:column;align-items:center;justify-content:center;
      gap:14px;padding:16px;z-index:70;
    `;

    box.style.position = 'relative';
    box.appendChild(head);
    box.appendChild(pityWrap);
    box.appendChild(this.packsView);
    box.appendChild(this.codexView);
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
      min-height:34px;padding:4px 14px;border-radius:6px;border:1px solid #2A3142;
      background:#1A1F2B;color:#F8FAFC;font-family:${SOLID_FONT};
      font-size:15px;font-weight:800;letter-spacing:0.06em;cursor:pointer;
    `;
    btn.addEventListener('click', () => {
      void audioManager.playSfx('ui_click');
      onClick();
    });
    return btn;
  }

  private buildPackCard(
    title: string,
    tier: PackTier,
    priceLabel: string,
    odds: string,
    accent: string,
  ): HTMLButtonElement {
    const card = document.createElement('button');
    card.type = 'button';
    card.style.cssText = `
      background:#161A24;border:2px solid ${accent};border-radius:10px;
      padding:14px 12px;display:flex;flex-direction:column;align-items:center;
      justify-content:space-between;gap:10px;text-align:center;cursor:pointer;
      min-height:170px;font-family:${SOLID_FONT};color:#F8FAFC;
      transition:transform 0.1s ease;
    `;
    card.innerHTML = `
      <div style="font-size:20px;font-weight:900;color:${accent};letter-spacing:0.06em;">${title}</div>
      <div style="font-family:system-ui,sans-serif;font-size:12px;color:#CBD5E1;line-height:1.35;">${odds}</div>
      <div data-price style="width:100%;padding:8px 0;border-radius:6px;background:${accent};color:#090A0E;font-size:18px;font-weight:900;letter-spacing:0.06em;">OPEN · ${priceLabel}</div>
    `;
    card.addEventListener('click', () => this.handleOpenPack(tier));
    return card;
  }

  private handleOpenPack(tier: PackTier): void {
    const useFree = tier === 'STANDARD' && this.shop.hasFreeWelcomePack();
    const res = this.shop.openCardPack(tier, useFree);
    if (!res.ok) {
      void audioManager.playSfx('ui_click');
      return;
    }
    void audioManager.playSfx('card_pick');
    try {
      navigator.vibrate?.(20);
    } catch {
      // Ignore
    }
    this.showPackRipSequence(res.pulls, res.totalRefund);
    this.refresh();
  }

  private showPackRipSequence(pulls: PackPullResult[], totalRefund: number): void {
    this.ripOverlay.innerHTML = '';
    this.ripOverlay.style.display = 'flex';

    const title = document.createElement('div');
    title.style.cssText = 'font-size:24px;font-weight:900;color:#F8FAFC;letter-spacing:0.08em;';
    title.textContent = 'TAP CARDS TO REVEAL';

    const row = document.createElement('div');
    row.style.cssText =
      'display:flex;flex-wrap:wrap;justify-content:center;gap:12px;width:100%;max-width:720px;';

    let revealedCount = 0;
    const footer = document.createElement('div');
    footer.style.cssText = 'display:flex;gap:10px;';

    const revealAllBtn = document.createElement('button');
    revealAllBtn.type = 'button';
    revealAllBtn.textContent = 'REVEAL ALL';
    revealAllBtn.style.cssText = `
      min-height:44px;padding:8px 20px;border:none;border-radius:8px;
      background:#00E5FF;color:#090A0E;font-family:${SOLID_FONT};
      font-size:17px;font-weight:900;letter-spacing:0.06em;cursor:pointer;
    `;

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
      this.ripOverlay.style.display = 'none';
    });

    const cardEls: { el: HTMLButtonElement; reveal: () => void; done: boolean }[] = [];

    for (const pull of pulls) {
      const def = CARD_MAP[pull.cardId];
      const color = RARITY_COLORS[pull.rarity];
      const cardBtn = document.createElement('button');
      cardBtn.type = 'button';
      cardBtn.style.cssText = `
        width:min(28vw, 200px);min-width:145px;min-height:175px;
        background:#161A24;border:2px solid ${color};border-radius:10px;
        padding:12px;display:flex;flex-direction:column;align-items:center;
        justify-content:center;gap:8px;text-align:center;cursor:pointer;
        font-family:${SOLID_FONT};color:#F8FAFC;box-shadow:0 0 18px ${color}33;
      `;
      cardBtn.innerHTML = `
        <div style="font-size:13px;font-weight:800;color:${color};letter-spacing:0.08em;">${pull.rarity}</div>
        <div style="font-size:22px;font-weight:900;color:#F8FAFC;">?</div>
        <div style="font-size:12px;font-weight:700;color:#9BA4B8;">TAP TO REVEAL</div>
      `;

      const entry = {
        el: cardBtn,
        done: false,
        reveal: () => {
          if (entry.done) return;
          entry.done = true;
          revealedCount += 1;
          void audioManager.playSfx(pull.rarity === 'MYTHIC' ? 'overcharge' : 'card_pick');
          const badge = pull.isNew
            ? '<span style="padding:2px 8px;border-radius:4px;background:#2EE59D;color:#090A0E;font-size:12px;font-weight:900;">NEW!</span>'
            : `<span style="padding:2px 8px;border-radius:4px;background:#FFB800;color:#090A0E;font-size:12px;font-weight:900;">DUPLICATE · +${pull.refundShards} ◆</span>`;
          cardBtn.innerHTML = `
            <div style="font-size:12px;font-weight:800;color:${color};letter-spacing:0.08em;">${pull.rarity}</div>
            <div style="font-size:18px;font-weight:900;color:#F8FAFC;line-height:1.1;">${def.name}</div>
            <div style="font-family:system-ui,sans-serif;font-size:11px;color:#CBD5E1;line-height:1.3;">${def.description}</div>
            ${badge}
          `;
          if (revealedCount >= pulls.length) {
            revealAllBtn.style.display = 'none';
            doneBtn.style.display = 'block';
          }
        },
      };
      cardBtn.addEventListener('click', entry.reveal);
      cardEls.push(entry);
      row.appendChild(cardBtn);
    }

    revealAllBtn.addEventListener('click', () => {
      for (const c of cardEls) c.reveal();
    });

    footer.appendChild(revealAllBtn);
    footer.appendChild(doneBtn);
    this.ripOverlay.appendChild(title);
    this.ripOverlay.appendChild(row);
    this.ripOverlay.appendChild(footer);
  }

  private switchTab(tab: 'packs' | 'codex'): void {
    this.activeTab = tab;
    this.packsView.style.display = tab === 'packs' ? 'grid' : 'none';
    this.codexView.style.display = tab === 'codex' ? 'grid' : 'none';
    this.refresh();
  }

  private renderCodex(): void {
    const unlocked = new Set(this.shop.getUnlockedCardIds());
    this.codexView.innerHTML = '';
    for (const def of CARD_REGISTRY) {
      const isUnlocked = unlocked.has(def.id);
      const color = RARITY_COLORS[def.rarity];
      const cell = document.createElement('div');
      cell.style.cssText = `
        background:${isUnlocked ? '#161A24' : '#0F1118'};
        border:1px solid ${isUnlocked ? color : '#232838'};
        border-radius:8px;padding:10px;display:flex;flex-direction:column;gap:4px;
        opacity:${isUnlocked ? '1' : '0.6'};
      `;
      cell.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <span style="font-size:11px;font-weight:800;color:${color};">${def.rarity}</span>
          <span style="font-size:10px;font-weight:800;color:${isUnlocked ? '#2EE59D' : '#64748B'};">${isUnlocked ? 'UNLOCKED' : 'LOCKED'}</span>
        </div>
        <div style="font-size:15px;font-weight:900;color:#F8FAFC;">${def.name}</div>
        <div style="font-family:system-ui,sans-serif;font-size:11px;color:#9BA4B8;line-height:1.3;">${def.description}</div>
      `;
      this.codexView.appendChild(cell);
    }
  }

  public refresh(): void {
    this.shardsLabel.textContent = `${this.shop.getShards()} ◆`;
    const pity = this.shop.getMythicPityCount();
    this.pityLabel.textContent = `MYTHIC PITY: ${pity} / 10`;
    this.pityBarFill.style.width = `${(pity / 10) * 100}%`;

    this.tabPacksBtn.style.borderColor = this.activeTab === 'packs' ? '#00E5FF' : '#2A3142';
    this.tabPacksBtn.style.color = this.activeTab === 'packs' ? '#00E5FF' : '#F8FAFC';
    this.tabCodexBtn.style.borderColor = this.activeTab === 'codex' ? '#00E5FF' : '#2A3142';
    this.tabCodexBtn.style.color = this.activeTab === 'codex' ? '#00E5FF' : '#F8FAFC';

    const priceEl = this.standardBtn.querySelector('[data-price]') as HTMLDivElement | null;
    if (priceEl) {
      priceEl.textContent = this.shop.hasFreeWelcomePack()
        ? 'CLAIM FREE WELCOME PACK!'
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
    this.root.style.display = 'none';
    this.ripOverlay.style.display = 'none';
    this.onCloseCallback();
  }

  public isVisible(): boolean {
    return this.root.style.display === 'flex';
  }
}
