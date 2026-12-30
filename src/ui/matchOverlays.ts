import type { GameState } from '../sim/types';

export interface MatchOverCallbacks {
  onRematch: () => void;
  onShop: () => void;
  onMainMenu: () => void;
  onFreeAd: () => void;
}

const SOLID_FONT = '"Barlow Condensed", "Arial Narrow", system-ui, -apple-system, sans-serif';

export class PortraitHudBar {
  private root: HTMLDivElement;
  private p1Name: HTMLSpanElement;
  private p1HpText: HTMLSpanElement;
  private p1HpFill: HTMLDivElement;
  private p1Pips: HTMLDivElement;
  private p2Name: HTMLSpanElement;
  private p2HpText: HTMLSpanElement;
  private p2HpFill: HTMLDivElement;
  private p2Pips: HTMLDivElement;
  private roundChip: HTMLDivElement;
  private pauseBtn: HTMLButtonElement;

  constructor(onPause: () => void) {
    this.root = document.createElement('div');
    this.root.id = 'rd-portrait-hud';
    this.root.style.cssText = `
      position: fixed;
      top: env(safe-area-inset-top, 0px);
      left: env(safe-area-inset-left, 0px);
      right: env(safe-area-inset-right, 0px);
      height: 58px;
      padding: 6px 8px;
      box-sizing: border-box;
      display: none;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      background: rgba(13, 15, 21, 0.94);
      border-bottom: 1px solid #232838;
      z-index: 25;
      pointer-events: auto;
      font-family: ${SOLID_FONT};
    `;

    // P1 side
    const left = document.createElement('div');
    left.style.cssText = 'flex:1;min-width:0;display:flex;flex-direction:column;gap:3px;';
    const p1Top = document.createElement('div');
    p1Top.style.cssText = 'display:flex;justify-content:space-between;align-items:baseline;gap:4px;';
    this.p1Name = document.createElement('span');
    this.p1Name.style.cssText =
      'font-size:13px;font-weight:800;color:#00E5FF;letter-spacing:0.04em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;';
    this.p1HpText = document.createElement('span');
    this.p1HpText.style.cssText = 'font-size:12px;font-weight:800;color:#F8FAFC;flex-shrink:0;';
    p1Top.appendChild(this.p1Name);
    p1Top.appendChild(this.p1HpText);

    const p1Track = document.createElement('div');
    p1Track.style.cssText =
      'height:8px;background:#1A1F2B;border-radius:3px;overflow:hidden;border:1px solid #2A3142;';
    this.p1HpFill = document.createElement('div');
    this.p1HpFill.style.cssText = 'height:100%;width:100%;background:#00E5FF;transition:width 0.1s linear;';
    p1Track.appendChild(this.p1HpFill);

    this.p1Pips = document.createElement('div');
    this.p1Pips.style.cssText = 'display:flex;gap:3px;';

    left.appendChild(p1Top);
    left.appendChild(p1Track);
    left.appendChild(this.p1Pips);

    // Center
    const center = document.createElement('div');
    center.style.cssText = 'display:flex;align-items:center;gap:6px;flex-shrink:0;';
    this.roundChip = document.createElement('div');
    this.roundChip.style.cssText =
      'padding:4px 7px;background:#161A24;border:1px solid #2A3142;border-radius:5px;font-size:12px;font-weight:800;color:#FFB800;letter-spacing:0.05em;white-space:nowrap;';
    this.pauseBtn = document.createElement('button');
    this.pauseBtn.type = 'button';
    this.pauseBtn.setAttribute('aria-label', 'Pause');
    this.pauseBtn.textContent = '⚙';
    this.pauseBtn.style.cssText = `
      width:42px;height:42px;border-radius:8px;border:1px solid #2A3142;
      background:#161A24;color:#F8FAFC;font-size:20px;font-weight:800;
      display:flex;align-items:center;justify-content:center;cursor:pointer;padding:0;
    `;
    this.pauseBtn.addEventListener('click', onPause);
    center.appendChild(this.roundChip);
    center.appendChild(this.pauseBtn);

    // P2 side
    const right = document.createElement('div');
    right.style.cssText = 'flex:1;min-width:0;display:flex;flex-direction:column;gap:3px;';
    const p2Top = document.createElement('div');
    p2Top.style.cssText = 'display:flex;justify-content:space-between;align-items:baseline;gap:4px;';
    this.p2HpText = document.createElement('span');
    this.p2HpText.style.cssText = 'font-size:12px;font-weight:800;color:#F8FAFC;flex-shrink:0;';
    this.p2Name = document.createElement('span');
    this.p2Name.style.cssText =
      'font-size:13px;font-weight:800;color:#FF2E63;letter-spacing:0.04em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-align:right;';
    p2Top.appendChild(this.p2HpText);
    p2Top.appendChild(this.p2Name);

    const p2Track = document.createElement('div');
    p2Track.style.cssText =
      'height:8px;background:#1A1F2B;border-radius:3px;overflow:hidden;border:1px solid #2A3142;';
    this.p2HpFill = document.createElement('div');
    this.p2HpFill.style.cssText =
      'height:100%;width:100%;background:#FF2E63;margin-left:auto;transition:width 0.1s linear;';
    p2Track.appendChild(this.p2HpFill);

    this.p2Pips = document.createElement('div');
    this.p2Pips.style.cssText = 'display:flex;gap:3px;justify-content:flex-end;';

    right.appendChild(p2Top);
    right.appendChild(p2Track);
    right.appendChild(this.p2Pips);

    this.root.appendChild(left);
    this.root.appendChild(center);
    this.root.appendChild(right);
    document.body.appendChild(this.root);
  }

  public sync(visible: boolean, state: GameState, playerNames: [string, string]): void {
    this.root.style.display = visible ? 'flex' : 'none';
    if (!visible) return;

    const p0 = state.players[0];
    const p1 = state.players[1];

    this.p1Name.textContent = playerNames[0];
    this.p1HpText.textContent = `${Math.max(0, Math.ceil(p0.hp))}/${p0.maxHp}`;
    this.p1HpFill.style.width = `${Math.max(0, Math.min(100, (p0.hp / p0.maxHp) * 100))}%`;

    this.p2Name.textContent = playerNames[1];
    this.p2HpText.textContent = `${Math.max(0, Math.ceil(p1.hp))}/${p1.maxHp}`;
    this.p2HpFill.style.width = `${Math.max(0, Math.min(100, (p1.hp / p1.maxHp) * 100))}%`;

    this.roundChip.textContent = `R${state.round} · FT${state.roundsToWin}`;

    const renderPips = (el: HTMLDivElement, score: number, color: string) => {
      if (el.childElementCount !== state.roundsToWin) {
        el.innerHTML = '';
        for (let i = 0; i < state.roundsToWin; i++) {
          const pip = document.createElement('span');
          pip.style.cssText = 'width:8px;height:8px;border-radius:2px;border:1px solid #2A3142;';
          el.appendChild(pip);
        }
      }
      for (let i = 0; i < el.children.length; i++) {
        const pip = el.children[i] as HTMLSpanElement;
        pip.style.background = i < score ? color : '#141821';
      }
    };

    renderPips(this.p1Pips, p0.score, '#00E5FF');
    renderPips(this.p2Pips, p1.score, '#FF2E63');
  }
}

export class MatchOverOverlay {
  private root: HTMLDivElement;
  private titleEl: HTMLDivElement;
  private scoreEl: HTMLDivElement;
  private payoutEl: HTMLDivElement;
  private rematchBtn: HTMLButtonElement;
  private adBtn: HTMLButtonElement;

  constructor(callbacks: MatchOverCallbacks) {
    this.root = document.createElement('div');
    this.root.id = 'rd-match-over-overlay';
    this.root.style.cssText = `
      position: fixed;
      inset: 0;
      display: none;
      align-items: center;
      justify-content: center;
      padding: 16px;
      background: rgba(9, 10, 14, 0.78);
      backdrop-filter: blur(6px);
      -webkit-backdrop-filter: blur(6px);
      z-index: 45;
      font-family: ${SOLID_FONT};
    `;

    const card = document.createElement('div');
    card.style.cssText = `
      width: min(92vw, 420px);
      background: #12151E;
      border: 2px solid #2A3142;
      border-radius: 14px;
      padding: 20px 18px;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 12px;
      box-shadow: 0 20px 50px rgba(0, 0, 0, 0.75);
      text-align: center;
    `;

    this.titleEl = document.createElement('div');
    this.titleEl.style.cssText =
      'font-size:clamp(30px, 7vw, 42px);font-weight:900;letter-spacing:0.06em;line-height:1.05;';

    this.scoreEl = document.createElement('div');
    this.scoreEl.style.cssText =
      'font-size:20px;font-weight:800;color:#F8FAFC;letter-spacing:0.08em;';

    this.payoutEl = document.createElement('div');
    this.payoutEl.style.cssText =
      'font-size:15px;font-weight:700;color:#FFB800;letter-spacing:0.05em;';

    const isCoarse = window.matchMedia('(pointer: coarse)').matches;

    this.rematchBtn = document.createElement('button');
    this.rematchBtn.type = 'button';
    this.rematchBtn.textContent = isCoarse ? 'REMATCH' : 'REMATCH [R]';
    this.rematchBtn.style.cssText = `
      width:100%;min-height:48px;border:none;border-radius:10px;
      background:#00E5FF;color:#090A0E;font-family:${SOLID_FONT};
      font-size:20px;font-weight:900;letter-spacing:0.08em;cursor:pointer;
      transition:transform 0.1s ease;
    `;
    this.rematchBtn.addEventListener('pointerdown', () => {
      this.rematchBtn.style.transform = 'scale(0.97)';
    });
    this.rematchBtn.addEventListener('pointerup', () => {
      this.rematchBtn.style.transform = 'scale(1)';
    });
    this.rematchBtn.addEventListener('click', callbacks.onRematch);

    const row = document.createElement('div');
    row.style.cssText = 'width:100%;display:flex;gap:10px;';

    const makeSecondary = (label: string, onClick: () => void) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = label;
      btn.style.cssText = `
        flex:1;min-height:46px;border:2px solid #2A3142;border-radius:10px;
        background:#1A1F2B;color:#F8FAFC;font-family:${SOLID_FONT};
        font-size:17px;font-weight:800;letter-spacing:0.06em;cursor:pointer;
        transition:transform 0.1s ease;
      `;
      btn.addEventListener('pointerdown', () => {
        btn.style.transform = 'scale(0.97)';
      });
      btn.addEventListener('pointerup', () => {
        btn.style.transform = 'scale(1)';
      });
      btn.addEventListener('click', onClick);
      return btn;
    };

    const shopBtn = makeSecondary('SHOP', callbacks.onShop);
    const menuBtn = makeSecondary('MAIN MENU', callbacks.onMainMenu);
    row.appendChild(shopBtn);
    row.appendChild(menuBtn);

    this.adBtn = document.createElement('button');
    this.adBtn.type = 'button';
    this.adBtn.textContent = '+100 ◆ FREE AD';
    this.adBtn.style.cssText = `
      width:100%;min-height:46px;border:2px solid #2EE59D;border-radius:10px;
      background:#0D1A16;color:#2EE59D;font-family:${SOLID_FONT};
      font-size:17px;font-weight:900;letter-spacing:0.06em;cursor:pointer;
      transition:transform 0.1s ease;
    `;
    this.adBtn.addEventListener('click', callbacks.onFreeAd);

    card.appendChild(this.titleEl);
    card.appendChild(this.scoreEl);
    card.appendChild(this.payoutEl);
    card.appendChild(this.rematchBtn);
    card.appendChild(row);
    card.appendChild(this.adBtn);
    this.root.appendChild(card);
    document.body.appendChild(this.root);
  }

  public sync(
    visible: boolean,
    state: GameState,
    playerNames: [string, string],
    payoutSummary: string | null,
    showAdButton: boolean,
  ): void {
    this.root.style.display = visible ? 'flex' : 'none';
    if (!visible || state.matchWinner === null) return;

    const winnerName = playerNames[state.matchWinner];
    this.titleEl.textContent = `${winnerName} VICTORY!`;
    this.titleEl.style.color = state.matchWinner === 0 ? '#00E5FF' : '#FF2E63';
    this.scoreEl.textContent = `FINAL SCORE  ${state.players[0].score} – ${state.players[1].score}`;
    this.payoutEl.textContent = payoutSummary ?? '';
    this.payoutEl.style.display = payoutSummary ? 'block' : 'none';
    this.adBtn.style.display = showAdButton ? 'block' : 'none';
  }
}

export class NetDiagBadge {
  private root: HTMLDivElement;

  constructor() {
    this.root = document.createElement('div');
    this.root.id = 'rd-net-diag';
    this.root.style.cssText = `
      position: fixed;
      bottom: max(6px, env(safe-area-inset-bottom, 6px));
      right: max(8px, env(safe-area-inset-right, 8px));
      padding: 3px 7px;
      border-radius: 5px;
      background: rgba(9, 10, 14, 0.72);
      border: 1px solid rgba(255, 255, 255, 0.12);
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.04em;
      pointer-events: none;
      z-index: 35;
      display: none;
    `;
    document.body.appendChild(this.root);
  }

  public sync(visible: boolean, fps: number, pingMs: number): void {
    this.root.style.display = visible ? 'block' : 'none';
    if (!visible) return;
    const f = Math.round(fps);
    const p = Math.round(pingMs);
    let color = '#2EE59D';
    if (p > 150 || f < 35) color = '#FF3B30';
    else if (p >= 80 || f < 45) color = '#FFB800';
    this.root.style.color = color;
    this.root.textContent = `${f} FPS · ${p}ms`;
  }
}
