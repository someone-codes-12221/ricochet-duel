/**
 * Title & Menu Screen overlay using extracted wrought-iron title PNG
 * and bundled @fontsource/londrina-outline + @fontsource/londrina-solid.
 */

export interface TitleScreenCallbacks {
  onStartLocal2P: () => void;
}

export class TitleScreen {
  private root: HTMLDivElement;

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

    const btnRow = document.createElement('div');
    btnRow.className = 'rd-btn-row';

    const playBtn = document.createElement('button');
    playBtn.type = 'button';
    playBtn.className = 'rd-menu-btn rd-menu-btn--primary';
    playBtn.textContent = 'PLAY LOCAL 2P';
    playBtn.addEventListener('click', () => {
      this.hide();
      callbacks.onStartLocal2P();
    });

    const controlsHint = document.createElement('div');
    controlsHint.className = 'rd-controls-hint';
    controlsHint.textContent =
      'P1: WASD + HOLD F / LMB · G / SPACE DASH   |   P2: ARROWS + HOLD K · L DASH';

    btnRow.appendChild(playBtn);
    inner.appendChild(logo);
    inner.appendChild(btnRow);
    inner.appendChild(controlsHint);
    this.root.appendChild(inner);
    document.body.appendChild(this.root);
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
        padding: max(12px, env(safe-area-inset-top)) max(16px, env(safe-area-inset-right))
          max(12px, env(safe-area-inset-bottom)) max(16px, env(safe-area-inset-left));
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
        gap: clamp(12px, 3vh, 26px);
        max-width: 100%;
        max-height: 100%;
        text-align: center;
      }
      .rd-title-logo {
        display: block;
        max-width: min(86vw, 680px);
        max-height: min(48dvh, 320px);
        width: auto;
        height: auto;
        object-fit: contain;
        filter: drop-shadow(0 6px 14px rgba(0, 0, 0, 0.65));
        pointer-events: none;
      }
      .rd-btn-row {
        display: flex;
        flex-wrap: wrap;
        gap: 14px;
        justify-content: center;
      }
      .rd-menu-btn {
        font-family: var(--font-menu);
        font-size: clamp(26px, 4.5vw, 40px);
        letter-spacing: 0.06em;
        line-height: 1;
        padding: 12px 34px;
        color: #F3F4F8;
        background: #111319;
        border: 3px solid #00E5FF;
        box-shadow: 5px 5px 0 #090A0E;
        cursor: pointer;
        transition: transform 80ms ease, background 80ms ease, color 80ms ease;
      }
      .rd-menu-btn:hover,
      .rd-menu-btn:active {
        font-family: var(--font-menu-solid);
        background: #00E5FF;
        color: #090A0E;
        transform: translate(-2px, -2px);
        box-shadow: 7px 7px 0 #090A0E;
      }
      .rd-controls-hint {
        font-family: system-ui, sans-serif;
        font-weight: 700;
        font-size: clamp(11px, 1.8vw, 14px);
        letter-spacing: 0.04em;
        color: #9BA4B8;
        max-width: 92vw;
      }
    `;
    document.head.appendChild(style);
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
