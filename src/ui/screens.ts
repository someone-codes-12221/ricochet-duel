import type { BotTier } from '../ai/bot';

export type GameMode = 'bot' | 'local2p';

export interface TitleScreenCallbacks {
  onStartMatch: (mode: GameMode, botTier: BotTier) => void;
  onTierChange?: (tier: BotTier) => void;
}

export interface PauseScreenCallbacks {
  onResume: () => void;
  onRestart: () => void;
  onMainMenu: () => void;
}

const TIERS: readonly BotTier[] = ['ROOKIE', 'SHARP', 'TRICKSHOT'];

export class TitleScreen {
  private root: HTMLDivElement;
  private selectedTier: BotTier = 'SHARP';
  private tierButtons = new Map<BotTier, HTMLButtonElement>();

  constructor(callbacks: TitleScreenCallbacks) {
    this.injectStyles();

    this.root = document.createElement('div');
    this.root.id = 'rd-title-screen';
    this.root.className = 'rd-title-overlay';

    const inner = document.createElement('div');
    inner.className = 'rd-title-inner';

    const logo = document.createElement('img');
    logo.src = './assets/title/ricochet-duel-title.png';
    logo.alt = 'RICOCHET DUEL';
    logo.className = 'rd-title-logo';
    logo.draggable = false;

    // Bot difficulty pill toggle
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

    // Primary & Secondary Play Buttons
    const btnRow = document.createElement('div');
    btnRow.className = 'rd-btn-row';

    const botBtn = document.createElement('button');
    botBtn.type = 'button';
    botBtn.className = 'rd-menu-btn rd-menu-btn--primary';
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

    const controlsHint = document.createElement('div');
    controlsHint.className = 'rd-controls-hint';
    controlsHint.textContent =
      '1P: WASD + HOLD LMB/F · SPACE/G DASH   |   2P: ARROWS + HOLD K · L DASH';

    btnRow.appendChild(botBtn);
    btnRow.appendChild(localBtn);
    inner.appendChild(logo);
    inner.appendChild(tierRow);
    inner.appendChild(btnRow);
    inner.appendChild(controlsHint);
    this.root.appendChild(inner);
    document.body.appendChild(this.root);
  }

  private refreshTierPills(): void {
    for (const [tier, btn] of this.tierButtons) {
      btn.classList.toggle('rd-tier-pill--active', tier === this.selectedTier);
    }
  }

  private injectStyles(): void {
    if (document.getElementById('rd-title-styles')) return;
    const style = document.createElement('style');
    style.id = 'rd-title-styles';
    style.textContent = `
      .rd-title-overlay {
        position: fixed;
        inset: 0;
        z-index: 20;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: max(10px, env(safe-area-inset-top)) max(16px, env(safe-area-inset-right))
          max(10px, env(safe-area-inset-bottom)) max(16px, env(safe-area-inset-left));
        background: radial-gradient(circle at 50% 35%, rgba(27, 31, 42, 0.88), rgba(9, 10, 14, 0.96));
        backdrop-filter: blur(3px);
      }
      .rd-title-overlay.rd-hidden {
        display: none;
      }
      .rd-title-inner {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: clamp(8px, 2.2vh, 18px);
        max-width: 100%;
        max-height: 100%;
        text-align: center;
      }
      .rd-title-logo {
        display: block;
        max-width: min(84vw, 620px);
        max-height: min(40dvh, 270px);
        width: auto;
        height: auto;
        object-fit: contain;
        filter: drop-shadow(0 6px 14px rgba(0, 0, 0, 0.65));
        pointer-events: none;
      }
      .rd-tier-row {
        display: flex;
        gap: 8px;
        justify-content: center;
        flex-wrap: wrap;
      }
      .rd-tier-pill {
        font-family: var(--font-menu-solid);
        font-size: clamp(16px, 2.4vw, 22px);
        letter-spacing: 0.06em;
        padding: 5px 16px;
        color: #9BA4B8;
        background: #151924;
        border: 2px solid #2D3448;
        box-shadow: 3px 3px 0 #090A0E;
        cursor: pointer;
        transition: all 80ms ease;
      }
      .rd-tier-pill:hover {
        border-color: #FFB800;
        color: #F3F4F8;
      }
      .rd-tier-pill--active {
        background: #FFB800;
        color: #090A0E;
        border-color: #FFFFFF;
      }
      .rd-btn-row {
        display: flex;
        flex-wrap: wrap;
        gap: 14px;
        justify-content: center;
      }
      .rd-menu-btn {
        font-family: var(--font-menu);
        font-size: clamp(24px, 4vw, 36px);
        letter-spacing: 0.06em;
        line-height: 1;
        padding: 11px 28px;
        color: #F3F4F8;
        background: #111319;
        border: 3px solid #00E5FF;
        box-shadow: 5px 5px 0 #090A0E;
        cursor: pointer;
        transition: transform 80ms ease, background 80ms ease, color 80ms ease;
      }
      .rd-menu-btn--secondary {
        border-color: #FF2E63;
      }
      .rd-menu-btn:hover,
      .rd-menu-btn:active {
        font-family: var(--font-menu-solid);
        background: #00E5FF;
        color: #090A0E;
        transform: translate(-2px, -2px);
        box-shadow: 7px 7px 0 #090A0E;
      }
      .rd-menu-btn--secondary:hover,
      .rd-menu-btn--secondary:active {
        background: #FF2E63;
        color: #FFFFFF;
      }
      .rd-controls-hint {
        font-family: system-ui, sans-serif;
        font-weight: 700;
        font-size: clamp(11px, 1.6vw, 13px);
        letter-spacing: 0.04em;
        color: #9BA4B8;
        max-width: 92vw;
      }
    `;
    document.head.appendChild(style);
  }

  public getSelectedTier(): BotTier {
    return this.selectedTier;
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

export class PauseScreen {
  private root: HTMLDivElement;

  constructor(callbacks: PauseScreenCallbacks) {
    this.root = document.createElement('div');
    this.root.id = 'rd-pause-screen';
    this.root.className = 'rd-title-overlay rd-hidden';

    const inner = document.createElement('div');
    inner.className = 'rd-title-inner';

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
    restartBtn.className = 'rd-menu-btn';
    restartBtn.style.borderColor = '#FFB800';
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
    inner.appendChild(heading);
    inner.appendChild(btnCol);
    this.root.appendChild(inner);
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
