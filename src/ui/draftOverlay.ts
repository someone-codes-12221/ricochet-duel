import { audioManager } from '../audio/audioManager';
import { CARD_MAP } from '../sim/cards';
import type { CardId, CardTag } from '../sim/types';

const TAG_COLORS: Record<CardTag, string> = {
  OFFENSE: '#FF2E63',
  PHYSICS: '#00E5FF',
  DEFENSE: '#2EE59D',
  MOBILITY: '#FFB800',
};

const GLITCH_CHARS = '#@%$!*&01X?/';

let draftStylesInjected = false;

function injectDraftStyles(): void {
  if (draftStylesInjected) return;
  draftStylesInjected = true;

  const style = document.createElement('style');
  style.textContent = `
    .rd-draft-root {
      position: fixed;
      inset: 0;
      z-index: 45;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      padding:
        max(12px, env(safe-area-inset-top))
        max(12px, env(safe-area-inset-right))
        max(12px, env(safe-area-inset-bottom))
        max(12px, env(safe-area-inset-left));
      box-sizing: border-box;
      background:
        repeating-linear-gradient(
          0deg,
          rgba(0, 229, 255, 0.045) 0px,
          rgba(0, 229, 255, 0.045) 1px,
          transparent 1px,
          transparent 4px
        ),
        rgba(9, 10, 14, 0.68);
      user-select: none;
      overflow: hidden;
    }
    .rd-draft-root.rd-draft-nonblocking {
      justify-content: flex-start;
      padding-top: max(68px, env(safe-area-inset-top));
      background: transparent;
      pointer-events: none;
    }
    .rd-draft-root.rd-hidden {
      display: none !important;
    }

    .rd-draft-header {
      width: min(92vw, 680px);
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 6px;
      margin-bottom: clamp(10px, 2dvh, 20px);
      padding: 10px 16px;
      background: rgba(17, 19, 25, 0.92);
      border: 2px solid #00E5FF;
      box-shadow: 4px 4px 0 #090A0E;
      transform-origin: center center;
      animation: rd-crt-aperture 120ms cubic-bezier(0.16, 1, 0.3, 1) both;
    }
    .rd-draft-title {
      font-family: var(--font-card);
      font-size: clamp(20px, 3.6vw, 34px);
      letter-spacing: 0.06em;
      color: #FFFFFF;
      text-shadow: -2px 0 0 #00E5FF, 2px 0 0 #FF2E93, 0 2px 0 #090A0E;
      text-align: center;
      line-height: 1.1;
    }
    .rd-draft-sub {
      font-family: system-ui, -apple-system, sans-serif;
      font-size: clamp(12px, 1.8vw, 15px);
      font-weight: 800;
      color: #D5DCEB;
      letter-spacing: 0.08em;
      text-align: center;
    }
    .rd-draft-timer-track {
      width: 100%;
      height: 8px;
      background: #1B1F2A;
      border: 1px solid #2D3448;
      overflow: hidden;
    }
    .rd-draft-timer-fill {
      width: 100%;
      height: 100%;
      background: #00E5FF;
      transform-origin: left center;
      will-change: transform;
    }
    .rd-draft-timer-fill--warn {
      background: #FFB800;
    }
    .rd-draft-timer-fill--crit {
      background: #FF3B30;
      animation: rd-crt-flicker 90ms steps(2) infinite;
    }

    .rd-draft-grid {
      width: min(94vw, 960px);
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: clamp(10px, 2vw, 22px);
      align-items: stretch;
    }
    .rd-draft-grid.rd-has-hover .rd-draft-card:not(:hover):not(:focus-visible):not(.rd-chosen) {
      opacity: 0.72;
    }

    .rd-draft-card {
      position: relative;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      gap: 8px;
      padding: clamp(12px, 2.2vh, 20px) clamp(12px, 1.8vw, 18px);
      background: #151822;
      border: 3px solid #2D3448;
      box-shadow: 5px 5px 0 #090A0E;
      cursor: pointer;
      text-align: left;
      color: #F3F4F8;
      overflow: hidden;
      will-change: transform, opacity, clip-path;
      transition: transform 110ms cubic-bezier(0.2, 1.4, 0.3, 1), opacity 120ms ease, border-color 90ms ease;
    }

    /* 3-Slice Chromatic Materialize on entrance */
    .rd-draft-card.rd-entering {
      animation: rd-card-enter 220ms cubic-bezier(0.18, 1.35, 0.32, 1) both;
    }
    .rd-draft-card.rd-entering::before,
    .rd-draft-card.rd-entering::after {
      content: '';
      position: absolute;
      inset: 0;
      pointer-events: none;
    }
    .rd-draft-card.rd-entering::before {
      background: rgba(0, 229, 255, 0.28);
      clip-path: inset(0 0 66% 0);
      animation: rd-slice-top 220ms cubic-bezier(0.18, 1.35, 0.32, 1) both;
    }
    .rd-draft-card.rd-entering::after {
      background: rgba(255, 46, 147, 0.28);
      clip-path: inset(66% 0 0 0);
      animation: rd-slice-bot 220ms cubic-bezier(0.18, 1.35, 0.32, 1) both;
    }

    /* Subtle CRT sheen sweep */
    .rd-draft-sheen {
      position: absolute;
      left: 0;
      right: 0;
      height: 2px;
      background: linear-gradient(90deg, transparent, rgba(0, 229, 255, 0.45), transparent);
      pointer-events: none;
      animation: rd-crt-sheen 2.6s linear infinite;
    }

    /* Corner brackets [ ] */
    .rd-draft-bracket {
      position: absolute;
      width: 10px;
      height: 10px;
      border-color: #00E5FF;
      border-style: solid;
      pointer-events: none;
      transition: transform 110ms ease, border-color 110ms ease;
    }
    .rd-draft-bracket--tl { top: 4px; left: 4px; border-width: 2px 0 0 2px; }
    .rd-draft-bracket--tr { top: 4px; right: 4px; border-width: 2px 2px 0 0; }
    .rd-draft-bracket--bl { bottom: 4px; left: 4px; border-width: 0 0 2px 2px; }
    .rd-draft-bracket--br { bottom: 4px; right: 4px; border-width: 0 2px 2px 0; }

    .rd-draft-card:hover,
    .rd-draft-card:focus-visible,
    .rd-draft-card:active {
      transform: translateY(-6px) scale(1.03);
      border-color: #FFFFFF;
      outline: none;
      animation: rd-hover-jitter 90ms steps(2) 1;
    }
    .rd-draft-card:hover .rd-draft-bracket--tl,
    .rd-draft-card:focus-visible .rd-draft-bracket--tl { transform: translate(3px, 3px); border-color: #FFFFFF; }
    .rd-draft-card:hover .rd-draft-bracket--tr,
    .rd-draft-card:focus-visible .rd-draft-bracket--tr { transform: translate(-3px, 3px); border-color: #FFFFFF; }
    .rd-draft-card:hover .rd-draft-bracket--bl,
    .rd-draft-card:focus-visible .rd-draft-bracket--bl { transform: translate(3px, -3px); border-color: #FFFFFF; }
    .rd-draft-card:hover .rd-draft-bracket--br,
    .rd-draft-card:focus-visible .rd-draft-bracket--br { transform: translate(-3px, -3px); border-color: #FFFFFF; }

    .rd-draft-tag {
      display: inline-block;
      align-self: flex-start;
      font-family: var(--font-menu-solid);
      font-size: clamp(13px, 1.8vw, 16px);
      letter-spacing: 0.08em;
      padding: 2px 8px;
      color: #090A0E;
    }
    .rd-draft-card-title {
      font-family: var(--font-card);
      font-size: clamp(18px, 2.5vw, 26px);
      line-height: 1.15;
      color: #FFFFFF;
      text-shadow: -2px 0 0 #00E5FF, 2px 0 0 #FF2E93, 0 2px 0 #090A0E;
      word-break: break-word;
    }
    .rd-draft-card-desc {
      font-family: system-ui, -apple-system, sans-serif;
      font-size: clamp(12px, 1.6vw, 15px);
      font-weight: 700;
      color: #D5DCEB;
      line-height: 1.35;
    }
    .rd-draft-card-key {
      font-family: var(--font-game);
      font-size: 13px;
      color: #9BA4B8;
      align-self: flex-end;
    }

    /* Exit animations */
    .rd-draft-card.rd-flash-white {
      background: #FFFFFF !important;
      color: #090A0E !important;
      border-color: #FFFFFF !important;
      filter: brightness(2.2);
    }
    .rd-draft-card.rd-unpicked-tear {
      pointer-events: none;
      animation: rd-unpicked-tear 180ms ease-out forwards;
    }

    /* Opponent picked glitch toast */
    .rd-enemy-pick-toast {
      position: fixed;
      top: max(88px, env(safe-area-inset-top));
      left: 50%;
      transform: translateX(-50%);
      z-index: 60;
      padding: 8px 18px;
      background: rgba(17, 19, 25, 0.94);
      border: 2px solid #FF2E63;
      box-shadow: -2px 0 0 #00E5FF, 2px 0 0 #FF2E93, 4px 4px 0 #090A0E;
      font-family: var(--font-card);
      font-size: clamp(15px, 2.2vw, 22px);
      color: #FFFFFF;
      pointer-events: none;
      animation: rd-crt-aperture 140ms ease-out both;
    }

    @keyframes rd-crt-aperture {
      0% { transform: scaleY(0.08) scaleX(1.18); opacity: 0; }
      100% { transform: scaleY(1) scaleX(1); opacity: 1; }
    }
    @keyframes rd-card-enter {
      0% {
        transform: translateX(-36px) scaleY(0.88);
        opacity: 0;
        filter: drop-shadow(-8px 0 0 #00E5FF) drop-shadow(8px 0 0 #FF2E93);
      }
      55% {
        transform: translateX(6px) scaleY(1.02);
        opacity: 1;
        filter: drop-shadow(-4px 0 0 #00E5FF) drop-shadow(4px 0 0 #FF2E93);
      }
      100% {
        transform: translateX(0) scaleY(1);
        opacity: 1;
        filter: none;
      }
    }
    @keyframes rd-slice-top {
      0% { transform: translateX(36px); opacity: 0.9; }
      100% { transform: translateX(0); opacity: 0; }
    }
    @keyframes rd-slice-bot {
      0% { transform: translateX(-36px); opacity: 0.9; }
      100% { transform: translateX(0); opacity: 0; }
    }
    @keyframes rd-hover-jitter {
      0% { text-shadow: -3px 0 0 #00E5FF, 3px 0 0 #FF2E93; transform: translateY(-6px) translateX(-3px) scale(1.03); }
      50% { text-shadow: 3px 0 0 #00E5FF, -3px 0 0 #FF2E93; transform: translateY(-6px) translateX(3px) scale(1.03); }
      100% { text-shadow: none; transform: translateY(-6px) scale(1.03); }
    }
    @keyframes rd-crt-sheen {
      0% { top: -8%; opacity: 0; }
      20% { opacity: 0.85; }
      80% { opacity: 0.85; }
      100% { top: 108%; opacity: 0; }
    }
    @keyframes rd-crt-flicker {
      0% { opacity: 1; }
      50% { opacity: 0.35; }
      100% { opacity: 1; }
    }
    @keyframes rd-unpicked-tear {
      0% { transform: translateX(0); opacity: 1; clip-path: inset(0 0 0 0); }
      45% { transform: translateX(28px); opacity: 0.65; clip-path: inset(18% 0 24% 0); }
      100% { transform: translateX(-48px); opacity: 0; clip-path: inset(48% 0 48% 0); }
    }

    @media (max-width: 680px) and (orientation: portrait) {
      .rd-draft-grid {
        grid-template-columns: 1fr;
        gap: 10px;
      }
      .rd-draft-card {
        min-height: 82px;
        padding: 10px 14px;
        gap: 4px;
      }
      .rd-draft-card-key {
        display: none;
      }
    }
  `;
  document.head.appendChild(style);
}

export interface DraftOverlayCallbacks {
  onPickCard: (index: number) => void;
  onMicroShake: (magnitude: number, duration: number) => void;
  getPuckClientPos: (playerId: 0 | 1) => { x: number; y: number };
  onAbsorptionPulse: (playerId: 0 | 1) => void;
}

export class DraftOverlay {
  private root: HTMLDivElement;
  private header: HTMLDivElement;
  private titleEl: HTMLDivElement;
  private subEl: HTMLDivElement;
  private timerFill: HTMLDivElement;
  private grid: HTMLDivElement;

  private callbacks: DraftOverlayCallbacks;
  private visible = false;
  private activeKey = '';
  private exiting = false;
  private scrambleTimers: number[] = [];
  private exitTimers: number[] = [];
  private cardElements: HTMLButtonElement[] = [];
  private activeDrafterId: 0 | 1 = 0;

  constructor(callbacks: DraftOverlayCallbacks) {
    injectDraftStyles();
    this.callbacks = callbacks;

    this.root = document.createElement('div');
    this.root.className = 'rd-draft-root rd-hidden';

    this.header = document.createElement('div');
    this.header.className = 'rd-draft-header';

    this.titleEl = document.createElement('div');
    this.titleEl.className = 'rd-draft-title';

    this.subEl = document.createElement('div');
    this.subEl.className = 'rd-draft-sub';

    const track = document.createElement('div');
    track.className = 'rd-draft-timer-track';
    this.timerFill = document.createElement('div');
    this.timerFill.className = 'rd-draft-timer-fill';
    track.appendChild(this.timerFill);

    this.header.appendChild(this.titleEl);
    this.header.appendChild(this.subEl);
    this.header.appendChild(track);

    this.grid = document.createElement('div');
    this.grid.className = 'rd-draft-grid';

    this.root.appendChild(this.header);
    this.root.appendChild(this.grid);
    document.body.appendChild(this.root);
  }

  private clearTimers(): void {
    for (const id of this.scrambleTimers) window.clearInterval(id);
    for (const id of this.exitTimers) window.clearTimeout(id);
    this.scrambleTimers = [];
    this.exitTimers = [];
  }

  public sync(
    isDraftPhase: boolean,
    drafterId: 0 | 1 | null,
    choices: CardId[],
    timerSeconds: number,
    isLocalDrafter: boolean,
    drafterLabel: string,
  ): void {
    if (!isDraftPhase || drafterId === null) {
      if (this.visible && !this.exiting) {
        this.hideImmediate();
      }
      return;
    }

    // Update countdown bar smoothly every frame
    const frac = Math.max(0, Math.min(1, timerSeconds / 6.0));
    this.timerFill.style.transform = `scaleX(${frac})`;
    this.timerFill.className =
      timerSeconds < 1.0
        ? 'rd-draft-timer-fill rd-draft-timer-fill--crit'
        : timerSeconds < 2.0
          ? 'rd-draft-timer-fill rd-draft-timer-fill--warn'
          : 'rd-draft-timer-fill';

    if (isLocalDrafter) {
      this.subEl.textContent = `TAP OR PRESS [1] [2] [3] · ${Math.ceil(timerSeconds)}s`;
    } else {
      this.subEl.textContent = `${drafterLabel} CHOOSING · ${Math.ceil(timerSeconds)}s`;
    }

    const key = `${drafterId}:${choices.join(',')}:${isLocalDrafter ? 'L' : 'R'}`;
    if (this.visible && this.activeKey === key) {
      return;
    }

    this.clearTimers();
    this.exiting = false;
    this.visible = true;
    this.activeKey = key;
    this.activeDrafterId = drafterId;

    this.root.classList.remove('rd-hidden');
    if (isLocalDrafter) {
      this.root.classList.remove('rd-draft-nonblocking');
      this.titleEl.textContent = 'PICK A MODIFIER';
      this.grid.style.display = 'grid';
      this.buildCards(choices);
    } else {
      this.root.classList.add('rd-draft-nonblocking');
      this.titleEl.textContent = `${drafterLabel} DRAFTING...`;
      this.grid.style.display = 'none';
      this.grid.innerHTML = '';
      this.cardElements = [];
    }

    // Re-trigger header aperture expand
    this.header.style.animation = 'none';
    void this.header.offsetWidth;
    this.header.style.animation = '';
  }

  private buildCards(choices: CardId[]): void {
    this.grid.innerHTML = '';
    this.grid.classList.remove('rd-has-hover');
    this.cardElements = [];

    choices.forEach((cardId, idx) => {
      const def = CARD_MAP[cardId];
      const tagColor = TAG_COLORS[def.tag];

      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'rd-draft-card rd-entering';
      card.style.animationDelay = `${idx * 75}ms`;
      card.style.borderColor = tagColor;

      const sheen = document.createElement('div');
      sheen.className = 'rd-draft-sheen';
      sheen.style.animationDelay = `${idx * 0.6}s`;
      card.appendChild(sheen);

      for (const pos of ['tl', 'tr', 'bl', 'br']) {
        const b = document.createElement('span');
        b.className = `rd-draft-bracket rd-draft-bracket--${pos}`;
        b.style.borderColor = tagColor;
        card.appendChild(b);
      }

      const tag = document.createElement('div');
      tag.className = 'rd-draft-tag';
      tag.style.background = tagColor;
      tag.textContent = def.tag;

      const title = document.createElement('div');
      title.className = 'rd-draft-card-title';
      title.textContent = def.name;

      const desc = document.createElement('div');
      desc.className = 'rd-draft-card-desc';
      desc.textContent = def.description;

      const keyHint = document.createElement('div');
      keyHint.className = 'rd-draft-card-key';
      keyHint.textContent = `[${idx + 1}]`;

      card.appendChild(tag);
      card.appendChild(title);
      card.appendChild(desc);
      card.appendChild(keyHint);

      card.addEventListener('mouseenter', () => this.grid.classList.add('rd-has-hover'));
      card.addEventListener('mouseleave', () => this.grid.classList.remove('rd-has-hover'));
      card.addEventListener('focus', () => this.grid.classList.add('rd-has-hover'));
      card.addEventListener('blur', () => this.grid.classList.remove('rd-has-hover'));

      card.addEventListener('click', () => {
        if (this.exiting) return;
        this.triggerPickAnimation(idx);
      });

      this.cardElements.push(card);
      this.grid.appendChild(card);

      // Staggered lock-in micro-shake + 200ms Symbol-Scramble Decode (30ms steps)
      const lockDelay = idx * 75;
      const startTimer = window.setTimeout(() => {
        this.callbacks.onMicroShake(1.5, 0.05);
        void audioManager.playSfx('ui_click', { volume: 0.3, pitch: 1.15 + idx * 0.08 });

        let step = 0;
        const totalSteps = 7; // ~210ms at 30ms steps
        const target = def.name;
        const scrambleId = window.setInterval(() => {
          step += 1;
          if (step >= totalSteps) {
            title.textContent = target;
            window.clearInterval(scrambleId);
            return;
          }
          const revealCount = Math.floor((step / totalSteps) * target.length);
          let out = '';
          for (let c = 0; c < target.length; c++) {
            if (target[c] === ' ' || c < revealCount) {
              out += target[c];
            } else {
              out += GLITCH_CHARS[(c * 7 + step * 3) % GLITCH_CHARS.length];
            }
          }
          title.textContent = out;
        }, 30);
        this.scrambleTimers.push(scrambleId);
      }, lockDelay);
      this.exitTimers.push(startTimer);
    });
  }

  public triggerPickAnimation(chosenIndex: number): void {
    if (this.exiting || !this.visible) return;
    const chosen = this.cardElements[chosenIndex];
    if (!chosen) {
      this.callbacks.onPickCard(chosenIndex);
      return;
    }

    this.exiting = true;
    this.clearTimers();

    // 1. Instant 60ms stark-white negative flash + 2.5px micro-shake
    void audioManager.playSfx('card_pick');
    this.callbacks.onMicroShake(2.5, 0.1);
    chosen.classList.remove('rd-entering');
    chosen.classList.add('rd-chosen', 'rd-flash-white');

    // Unpicked cards tear apart in 180ms
    this.cardElements.forEach((c, i) => {
      if (i !== chosenIndex) {
        c.classList.remove('rd-entering');
        c.classList.add('rd-unpicked-tear');
      }
    });

    // 2. At 60ms: compress into blazing CRT light beam & streak straight to picking puck
    const rect = chosen.getBoundingClientRect();
    const puckClient = this.callbacks.getPuckClientPos(this.activeDrafterId);
    const dx = puckClient.x - (rect.left + rect.width / 2);
    const dy = puckClient.y - (rect.top + rect.height / 2);

    const beamTimer = window.setTimeout(() => {
      chosen.classList.remove('rd-flash-white');
      chosen.style.background = '#FFFFFF';
      chosen.style.boxShadow = '0 0 24px #00E5FF, 0 0 12px #FFFFFF';
      chosen.style.transition = 'transform 110ms ease-out';
      chosen.style.transform = 'scaleY(0.04) scaleX(1.35)';

      const streakTimer = window.setTimeout(() => {
        chosen.style.transition = 'transform 190ms cubic-bezier(0.4, 0, 1, 1), opacity 190ms ease-in';
        chosen.style.transform = `translate(${dx}px, ${dy}px) scale(0.08)`;
        chosen.style.opacity = '0';
      }, 100);
      this.exitTimers.push(streakTimer);
    }, 60);
    this.exitTimers.push(beamTimer);

    const finishTimer = window.setTimeout(() => {
      this.callbacks.onAbsorptionPulse(this.activeDrafterId);
      this.hideImmediate();
      this.callbacks.onPickCard(chosenIndex);
    }, 360);
    this.exitTimers.push(finishTimer);
  }

  public showOpponentPickToast(cardName: string, playerId: 0 | 1): void {
    this.callbacks.onAbsorptionPulse(playerId);
    const toast = document.createElement('div');
    toast.className = 'rd-enemy-pick-toast';
    toast.textContent = `ENEMY EQUIPPED: ${cardName}`;
    document.body.appendChild(toast);

    let step = 0;
    const full = `ENEMY EQUIPPED: ${cardName}`;
    const iv = window.setInterval(() => {
      step += 1;
      if (step >= 6) {
        toast.textContent = full;
        window.clearInterval(iv);
        return;
      }
      let s = 'ENEMY EQUIPPED: ';
      for (let i = 0; i < cardName.length; i++) {
        s += i < (step / 6) * cardName.length || cardName[i] === ' '
          ? cardName[i]
          : GLITCH_CHARS[(i * 5 + step) % GLITCH_CHARS.length];
      }
      toast.textContent = s;
    }, 30);

    window.setTimeout(() => {
      window.clearInterval(iv);
      toast.remove();
    }, 2400);
  }

  public hideImmediate(): void {
    this.clearTimers();
    this.exiting = false;
    this.visible = false;
    this.activeKey = '';
    this.root.classList.add('rd-hidden');
    this.grid.innerHTML = '';
    this.cardElements = [];
  }

  public isVisible(): boolean {
    return this.visible;
  }
}
