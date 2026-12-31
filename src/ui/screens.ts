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
  onOpenPacks?: () => void;
  onLaunchTransition?: () => void;
  onParallax?: (normX: number, normY: number) => void;
  onNameChange?: (name: string) => void;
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
      z-index: 40;
      display: flex;
      flex-direction: column;
      padding: max(10px, env(safe-area-inset-top)) max(16px, env(safe-area-inset-right))
        max(10px, env(safe-area-inset-bottom)) max(16px, env(safe-area-inset-left));
      background: radial-gradient(circle at 50% 40%, rgba(17, 19, 25, 0.84), rgba(6, 7, 10, 0.94));
      box-sizing: border-box;
      overflow: hidden;
    }
    .rd-overlay.rd-hidden { display: none; }

    /* Prestige Zero-Box Title Screen Overlay */
    .rd-title-overlay {
      position: fixed;
      inset: 0;
      width: 100dvw;
      height: 100dvh;
      z-index: 32;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      padding: max(12px, env(safe-area-inset-top)) max(22px, env(safe-area-inset-right))
        max(12px, env(safe-area-inset-bottom)) max(22px, env(safe-area-inset-left));
      background: transparent;
      box-sizing: border-box;
      overflow: hidden;
      animation: rd-boot-fade 450ms ease-out both;
    }
    .rd-title-overlay.rd-hidden { display: none; }
    .rd-title-overlay.rd-title-launching {
      pointer-events: none;
      transition: opacity 260ms ease-in;
      opacity: 0;
    }

    .rd-title-scanlines {
      position: fixed;
      inset: 0;
      pointer-events: none;
      z-index: 30;
      background: repeating-linear-gradient(
        0deg,
        rgba(255, 255, 255, 0.03) 0px,
        rgba(255, 255, 255, 0.03) 1px,
        transparent 1px,
        transparent 3px
      );
      opacity: 0.45;
    }
    .rd-title-grain {
      position: fixed;
      inset: 0;
      pointer-events: none;
      z-index: 31;
      opacity: 0.05;
      background-image: url("data:image/svg+xml,%3Csvg viewBox='0 0 160 160' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E");
    }

    /* Whisper-Minimal Top & Bottom Rails (Zero Boxes) */
    .rd-title-toprail {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      flex-shrink: 0;
      z-index: 2;
      font-family: ui-monospace, 'SFMono-Regular', Menlo, Consolas, monospace;
      font-size: clamp(11px, 1.4vw, 13px);
      font-weight: 700;
      letter-spacing: 0.12em;
      text-transform: uppercase;
      color: rgba(241, 245, 249, 0.62);
    }
    .rd-rail-group {
      display: flex;
      align-items: center;
      gap: 14px;
      min-width: 0;
    }
    .rd-status-dot {
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: #2EE59D;
      box-shadow: 0 0 8px rgba(46, 229, 157, 0.8);
      flex-shrink: 0;
    }
    .rd-rail-streak {
      color: #FFB800;
    }
    .rd-rail-btn {
      background: transparent;
      border: none;
      padding: 6px 4px;
      min-height: 36px;
      color: rgba(241, 245, 249, 0.58);
      font-family: inherit;
      font-size: inherit;
      font-weight: 700;
      letter-spacing: inherit;
      text-transform: uppercase;
      cursor: pointer;
      transition: color 120ms ease;
    }
    .rd-rail-btn:hover, .rd-rail-btn:focus-visible {
      color: #F8FAFC;
      outline: none;
    }

    /* Asymmetric Split Stage */
    .rd-title-stage {
      flex: 1;
      min-height: 0;
      display: grid;
      grid-template-columns: 0.96fr 1.04fr;
      align-items: center;
      gap: clamp(16px, 4vw, 64px);
      width: 100%;
      max-width: 1220px;
      margin: 0 auto;
      z-index: 2;
    }
    .rd-title-left {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      min-width: 0;
      will-change: transform;
    }
    .rd-title-logo-wrap {
      transform: perspective(950px) rotateY(9deg);
      animation: rd-logo-settle 650ms cubic-bezier(0.18, 1, 0.3, 1) both,
                 rd-logo-float 5s ease-in-out 650ms infinite;
    }
    .rd-title-logo {
      display: block;
      max-width: min(44vw, 520px);
      max-height: min(46dvh, 320px);
      width: auto;
      height: auto;
      object-fit: contain;
      filter: drop-shadow(0 12px 28px rgba(0, 0, 0, 0.92)) drop-shadow(0 0 1px rgba(248, 250, 252, 0.25));
      pointer-events: none;
    }

    .rd-title-right {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      justify-content: center;
      min-width: 0;
      will-change: transform;
    }
    .rd-bare-stack {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: clamp(2px, 0.8dvh, 8px);
      transform: perspective(850px) rotateY(-12deg);
      transform-origin: left center;
      width: 100%;
    }
    .rd-bare-row {
      display: flex;
      align-items: baseline;
      gap: 14px;
      flex-wrap: wrap;
      animation: rd-menu-cascade 360ms cubic-bezier(0.18, 1, 0.3, 1) both;
    }
    .rd-bare-item {
      position: relative;
      background: transparent;
      border: none;
      outline: none;
      box-shadow: none;
      padding: 4px 8px 4px 22px;
      font-family: var(--font-menu-solid), 'Barlow Condensed', 'Impact', 'Arial Narrow', sans-serif;
      font-weight: 700;
      font-size: clamp(26px, 4.8dvh, 48px);
      letter-spacing: 0.04em;
      line-height: 0.98;
      text-transform: uppercase;
      color: rgba(241, 245, 249, 0.58);
      cursor: pointer;
      display: inline-flex;
      align-items: baseline;
      gap: 12px;
      transform-origin: left center;
      transition: transform 150ms cubic-bezier(0.22, 1.35, 0.36, 1), color 120ms ease, text-shadow 120ms ease;
    }
    .rd-bare-item[data-dist="1"] { color: rgba(241, 245, 249, 0.68); font-size: clamp(24px, 4.4dvh, 44px); }
    .rd-bare-item[data-dist="2"] { color: rgba(241, 245, 249, 0.62); font-size: clamp(22px, 4.0dvh, 40px); }
    .rd-bare-item[data-dist="3"] { color: rgba(241, 245, 249, 0.56); font-size: clamp(20px, 3.7dvh, 36px); }
    .rd-bare-item[data-dist="4"] { color: rgba(241, 245, 249, 0.52); font-size: clamp(19px, 3.4dvh, 34px); }

    .rd-bare-arrow {
      position: absolute;
      left: 0;
      top: 50%;
      transform: translateY(-52%) translateX(-8px);
      opacity: 0;
      font-size: 0.52em;
      color: #00E5FF;
      transition: opacity 120ms ease, transform 150ms cubic-bezier(0.22, 1.35, 0.36, 1);
      pointer-events: none;
    }
    .rd-bare-item--active {
      color: #F8FAFC !important;
      font-size: clamp(26px, 4.8dvh, 48px) !important;
      transform: scale(1.16);
      text-shadow:
        -2px 0 rgba(0, 229, 255, 0.72),
        2px 0 rgba(255, 204, 64, 0.52),
        0 0 18px rgba(255, 255, 255, 0.14);
    }
    .rd-bare-item--active .rd-bare-arrow {
      opacity: 1;
      transform: translateY(-52%) translateX(0);
    }
    .rd-bare-item.rd-chromatic-snap {
      animation: rd-chromatic-snap 90ms steps(2) 1;
    }
    .rd-bare-item.rd-launching-item {
      color: #FFFFFF !important;
      text-shadow: -6px 0 #00E5FF, 6px 0 #FF2E93, 0 0 24px #FFFFFF;
      transform: scale(1.24) skewX(-8deg);
    }

    .rd-bare-meta {
      font-family: ui-monospace, 'SFMono-Regular', Menlo, Consolas, monospace;
      font-size: clamp(11px, 1.5vw, 14px);
      font-weight: 700;
      letter-spacing: 0.08em;
      color: rgba(255, 184, 0, 0.9);
      vertical-align: middle;
      margin-left: 8px;
      display: inline-block;
    }
    .rd-bare-meta--mint {
      color: rgba(46, 229, 157, 0.78);
    }

    .rd-inline-tiers {
      display: none;
      align-items: center;
      gap: 6px;
      font-family: ui-monospace, 'SFMono-Regular', Menlo, Consolas, monospace;
      font-size: clamp(11px, 1.5vw, 13px);
      font-weight: 700;
      letter-spacing: 0.1em;
    }
    .rd-inline-tiers--open {
      display: inline-flex;
    }
    .rd-inline-tier-btn {
      background: transparent;
      border: none;
      padding: 4px 3px;
      min-height: 32px;
      font-family: inherit;
      font-size: inherit;
      font-weight: 700;
      letter-spacing: inherit;
      color: rgba(241, 245, 249, 0.38);
      cursor: pointer;
    }
    .rd-inline-tier-btn--active {
      color: #FFB800;
      text-shadow: 0 0 10px rgba(255, 184, 0, 0.35);
    }

    /* Bare Searching Status Line */
    .rd-bare-status {
      margin-top: 10px;
      display: flex;
      align-items: center;
      gap: 14px;
      font-family: ui-monospace, 'SFMono-Regular', Menlo, Consolas, monospace;
      font-size: clamp(12px, 1.6vw, 14px);
      font-weight: 700;
      letter-spacing: 0.1em;
      color: #00E5FF;
    }
    .rd-bare-status.rd-hidden { display: none; }

    /* Bottom Legend */
    .rd-title-legend {
      text-align: center;
      flex-shrink: 0;
      z-index: 2;
      font-family: ui-monospace, 'SFMono-Regular', Menlo, Consolas, monospace;
      font-size: clamp(10px, 1.3vw, 12px);
      font-weight: 600;
      letter-spacing: 0.14em;
      text-transform: uppercase;
      color: rgba(241, 245, 249, 0.36);
      pointer-events: none;
    }

    /* Shared button/modal primitives used by PauseScreen, ShopModal & Modals */
    .rd-panel-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      font-family: var(--font-game);
      font-size: clamp(14px, 2vw, 18px);
      color: #FFB800;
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
    .rd-bounty-item {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      font-family: system-ui, sans-serif;
      font-size: 13px;
      font-weight: 700;
      color: #F3F4F8;
    }
    .rd-bounty-bar-wrap {
      height: 5px;
      background: #1B1F2A;
      margin-top: 3px;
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

    @keyframes rd-boot-fade {
      from { opacity: 0; }
      to { opacity: 1; }
    }
    @keyframes rd-logo-settle {
      from { opacity: 0; transform: perspective(950px) rotateY(9deg) scale(1.04); }
      to { opacity: 1; transform: perspective(950px) rotateY(9deg) scale(1); }
    }
    @keyframes rd-logo-float {
      0%, 100% { transform: perspective(950px) rotateY(9deg) translateY(-3px); }
      50% { transform: perspective(950px) rotateY(9deg) translateY(3px); }
    }
    @keyframes rd-menu-cascade {
      from { opacity: 0; transform: translateX(18px); }
      to { opacity: 1; transform: translateX(0); }
    }
    @keyframes rd-chromatic-snap {
      0% { transform: scale(1.16) translateX(-3px); }
      50% { transform: scale(1.16) translateX(3px); }
      100% { transform: scale(1.16) translateX(0); }
    }

    @media (pointer: coarse) {
      .rd-bare-item {
        min-height: 44px;
        padding-block: 8px;
      }
      .rd-rail-btn, .rd-tier-pill, .rd-mini-btn, .rd-menu-btn {
        min-height: 44px;
      }
      .rd-local2p-row {
        display: none !important;
      }
    }

    /* Mobile Portrait (< 560px portrait) */
    @media (max-width: 559px) and (orientation: portrait) {
      .rd-title-stage {
        grid-template-columns: 1fr;
        grid-template-rows: auto 1fr;
        align-content: center;
        gap: 14px;
      }
      .rd-title-logo-wrap {
        transform: none;
        animation: rd-boot-fade 500ms ease-out both;
      }
      .rd-title-logo {
        max-width: 82vw;
        max-height: 21dvh;
      }
      .rd-title-right {
        align-items: center;
      }
      .rd-bare-stack {
        align-items: center;
        transform: none;
        gap: 2px;
      }
      .rd-bare-row {
        justify-content: center;
      }
      .rd-bare-item {
        transform-origin: center center;
        padding: 8px 14px 8px 22px;
        font-size: clamp(24px, 3.8dvh, 34px);
      }
      .rd-bare-item[data-dist="1"] { font-size: clamp(22px, 3.4dvh, 31px); }
      .rd-bare-item[data-dist="2"] { font-size: clamp(20px, 3.1dvh, 28px); }
      .rd-bare-item[data-dist="3"] { font-size: clamp(19px, 2.8dvh, 26px); }
      .rd-bare-item[data-dist="4"] { font-size: clamp(18px, 2.6dvh, 24px); }
      .rd-bare-item--active {
        font-size: clamp(25px, 4dvh, 36px) !important;
      }
    }

    /* Short Landscape (800x450, 844x390) */
    @media (max-height: 500px) {
      .rd-title-overlay {
        padding: max(6px, env(safe-area-inset-top)) max(16px, env(safe-area-inset-right))
          max(6px, env(safe-area-inset-bottom)) max(16px, env(safe-area-inset-left));
      }
      .rd-title-logo {
        max-height: 36dvh;
        max-width: 40vw;
      }
      .rd-bare-stack {
        gap: 0px;
      }
      .rd-bare-item {
        font-size: clamp(20px, 6.2dvh, 32px);
        padding: 3px 6px 3px 20px;
      }
      .rd-bare-item[data-dist="1"] { font-size: clamp(19px, 5.7dvh, 29px); }
      .rd-bare-item[data-dist="2"] { font-size: clamp(18px, 5.2dvh, 27px); }
      .rd-bare-item[data-dist="3"] { font-size: clamp(17px, 4.8dvh, 25px); }
      .rd-bare-item[data-dist="4"] { font-size: clamp(16px, 4.5dvh, 23px); }
      .rd-bare-item--active {
        font-size: clamp(21px, 6.5dvh, 34px) !important;
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .rd-title-logo-wrap, .rd-bare-stack, .rd-bare-row, .rd-bare-item {
        animation: none !important;
        transition: none !important;
        transform: none !important;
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

    @media (max-height: 520px) and (orientation: landscape) {
      .rd-shop-box {
        width: 100vw;
        height: 100dvh;
        max-height: 100dvh;
        border-radius: 0;
        padding: 4px 10px;
      }
      .rd-shop-head {
        min-height: 40px;
        max-height: 44px;
        padding: 2px 0;
        flex-wrap: nowrap;
        gap: 6px;
      }
      .rd-shop-body {
        grid-template-columns: 40% 60%;
        gap: 10px;
        min-height: 0;
      }
      .rd-shop-preview-col {
        padding: 6px;
        gap: 6px;
        min-height: 0;
      }
      .rd-shop-grid {
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 8px;
        -webkit-overflow-scrolling: touch;
        overscroll-behavior: contain;
      }
    }

    @media (max-width: 680px) and (max-height: 520px) and (orientation: landscape) {
      .rd-shop-grid {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
    }
  `;
  document.head.appendChild(style);
}

interface BareMenuEntry {
  id: 'quickplay' | 'friend' | 'bot' | 'local2p' | 'shop' | 'packs' | 'bounties' | 'settings';
  label: string;
  button: HTMLButtonElement;
  row: HTMLDivElement;
  onActivate: () => void;
}

export class TitleScreen {
  private root: HTMLDivElement;
  private scanlinesEl: HTMLDivElement;
  private grainEl: HTMLDivElement;
  private leftCol!: HTMLDivElement;
  private rightCol!: HTMLDivElement;

  private shop: ShopStateManager;
  private store: PurchaseProvider;
  private callbacks: TitleScreenCallbacks;
  private selectedTier: BotTier = 'SHARP';
  private inlineTierRow!: HTMLDivElement;
  private tierButtons = new Map<BotTier, HTMLButtonElement>();

  private menuEntries: BareMenuEntry[] = [];
  private activeIndex = 0;
  private launching = false;
  private reducedMotion = false;
  private isTouchOnly = false;

  private shardsLabel!: HTMLSpanElement;
  private bountyCountLabel!: HTMLSpanElement;
  private streakLabel!: HTMLSpanElement;
  private usernameLabel!: HTMLSpanElement;
  private muteRailBtn!: HTMLButtonElement;

  private bountiesContainer!: HTMLDivElement;
  private bountiesModal!: HTMLDivElement;
  private settingsModal!: HTMLDivElement;
  private rulesModal!: HTMLDivElement;
  private statusPill!: HTMLDivElement;
  private statusText!: HTMLSpanElement;
  private friendModal!: HTMLDivElement;
  private friendCodeText!: HTMLDivElement;
  private friendWaitingBox!: HTMLDivElement;
  private friendSetupBox!: HTMLDivElement;
  private currentFriendRoomId = '';
  private currentDisplayName = 'PLAYER 1';
  private nameEditorModal!: HTMLDivElement;
  private settingsNameVal: HTMLSpanElement | null = null;
  private friendNameVal: HTMLSpanElement | null = null;

  constructor(
    shop: ShopStateManager,
    store: PurchaseProvider,
    callbacks: TitleScreenCallbacks,
  ) {
    injectSharedUiStyles();
    this.shop = shop;
    this.store = store;
    this.callbacks = callbacks;
    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.isTouchOnly = window.matchMedia('(pointer: coarse)').matches;

    this.scanlinesEl = document.createElement('div');
    this.scanlinesEl.className = 'rd-title-scanlines';
    this.grainEl = document.createElement('div');
    this.grainEl.className = 'rd-title-grain';
    document.body.appendChild(this.scanlinesEl);
    document.body.appendChild(this.grainEl);

    this.root = document.createElement('div');
    this.root.id = 'rd-title-screen';
    this.root.className = 'rd-title-overlay';

    // 1. Whisper-Minimal Top Edge Rail (Zero Boxes)
    const topbar = document.createElement('div');
    topbar.className = 'rd-title-toprail';

    const leftRail = document.createElement('div');
    leftRail.className = 'rd-rail-group';

    const dot = document.createElement('span');
    dot.className = 'rd-status-dot';

    this.usernameLabel = document.createElement('span');
    this.usernameLabel.textContent = 'PLAYER 1 ✎';
    this.usernameLabel.style.cssText =
      'cursor:pointer;display:inline-flex;align-items:center;gap:5px;padding:4px 6px;border-radius:4px;transition:background 0.15s ease;';
    this.usernameLabel.title = 'Edit Player Name';
    this.usernameLabel.addEventListener('click', () => {
      void audioManager.playSfx('ui_click');
      this.openNameEditor();
    });

    this.streakLabel = document.createElement('span');
    this.streakLabel.className = 'rd-rail-streak';
    this.streakLabel.style.display = 'none';

    leftRail.appendChild(dot);
    leftRail.appendChild(this.usernameLabel);
    leftRail.appendChild(this.streakLabel);

    const rightRail = document.createElement('div');
    rightRail.className = 'rd-rail-group';

    this.muteRailBtn = document.createElement('button');
    this.muteRailBtn.type = 'button';
    this.muteRailBtn.className = 'rd-rail-btn';
    this.syncMuteLabel();
    this.muteRailBtn.addEventListener('click', () => {
      audioManager.toggleMute();
      this.syncMuteLabel();
      void audioManager.playSfx('ui_click', { volume: 0.3 });
    });

    const rulesBtn = document.createElement('button');
    rulesBtn.type = 'button';
    rulesBtn.className = 'rd-rail-btn';
    rulesBtn.textContent = '? CONTROLS';
    rulesBtn.addEventListener('click', () => {
      void audioManager.playSfx('ui_click', { volume: 0.3 });
      this.rulesModal.classList.remove('rd-hidden');
    });

    rightRail.appendChild(this.muteRailBtn);
    rightRail.appendChild(rulesBtn);
    topbar.appendChild(leftRail);
    topbar.appendChild(rightRail);

    // 2. Asymmetric Split Stage
    const stage = document.createElement('div');
    stage.className = 'rd-title-stage';

    this.leftCol = document.createElement('div');
    this.leftCol.className = 'rd-title-left';

    const logoWrap = document.createElement('div');
    logoWrap.className = 'rd-title-logo-wrap';
    const logo = document.createElement('img');
    logo.src = './assets/title/ricochet-duel-title.png';
    logo.alt = 'RICOCHET DUEL';
    logo.className = 'rd-title-logo';
    logo.draggable = false;
    logoWrap.appendChild(logo);
    this.leftCol.appendChild(logoWrap);

    this.rightCol = document.createElement('div');
    this.rightCol.className = 'rd-title-right';

    const stack = document.createElement('div');
    stack.className = 'rd-bare-stack';

    this.shardsLabel = document.createElement('span');
    this.shardsLabel.className = 'rd-bare-meta rd-pill-shards';

    this.bountyCountLabel = document.createElement('span');
    this.bountyCountLabel.className = 'rd-bare-meta rd-bare-meta--mint';

    this.inlineTierRow = document.createElement('div');
    this.inlineTierRow.className = 'rd-inline-tiers';
    TIERS.forEach((tier, ti) => {
      if (ti > 0) {
        const sep = document.createElement('span');
        sep.style.color = 'rgba(241, 245, 249, 0.25)';
        sep.textContent = '·';
        this.inlineTierRow.appendChild(sep);
      }
      const tb = document.createElement('button');
      tb.type = 'button';
      tb.className = 'rd-inline-tier-btn';
      tb.textContent = tier;
      tb.addEventListener('click', (e) => {
        e.stopPropagation();
        this.selectedTier = tier;
        this.refreshTierPills();
        callbacks.onTierChange?.(tier);
      });
      this.tierButtons.set(tier, tb);
      this.inlineTierRow.appendChild(tb);
    });
    this.refreshTierPills();

    const defs: Array<{
      id: BareMenuEntry['id'];
      label: string;
      extraClass?: string;
      meta?: HTMLElement;
      onActivate: () => void;
    }> = [
      {
        id: 'quickplay',
        label: 'QUICKPLAY',
        onActivate: () => this.launchWithTransition(0, () => callbacks.onQuickplay()),
      },
      {
        id: 'friend',
        label: 'WITH FRIEND',
        onActivate: () => {
          void audioManager.playSfx('ui_click', { volume: 0.35 });
          this.openFriendSetup();
        },
      },
      {
        id: 'bot',
        label: 'VS BOT',
        meta: this.inlineTierRow,
        onActivate: () =>
          this.launchWithTransition(2, () => {
            this.hide();
            callbacks.onStartMatch('bot', this.selectedTier);
          }),
      },
      {
        id: 'local2p',
        label: 'LOCAL 2P',
        extraClass: 'rd-local2p-row',
        onActivate: () =>
          this.launchWithTransition(3, () => {
            this.hide();
            callbacks.onStartMatch('local2p', this.selectedTier);
          }),
      },
      {
        id: 'shop',
        label: 'SHOP',
        meta: this.shardsLabel,
        onActivate: () => {
          void audioManager.playSfx('ui_click', { volume: 0.35 });
          callbacks.onOpenShop();
        },
      },
      {
        id: 'packs',
        label: 'PACKS',
        onActivate: () => {
          void audioManager.playSfx('ui_click', { volume: 0.35 });
          callbacks.onOpenPacks?.();
        },
      },
      {
        id: 'bounties',
        label: 'BOUNTIES',
        meta: this.bountyCountLabel,
        onActivate: () => {
          void audioManager.playSfx('ui_click', { volume: 0.35 });
          this.refreshData();
          this.bountiesModal.classList.remove('rd-hidden');
        },
      },
      {
        id: 'settings',
        label: 'SETTINGS',
        onActivate: () => {
          void audioManager.playSfx('ui_click', { volume: 0.35 });
          this.settingsModal.classList.remove('rd-hidden');
        },
      },
    ];

    defs.forEach((def, idx) => {
      const row = document.createElement('div');
      row.className = `rd-bare-row ${def.extraClass ?? ''}`;
      row.style.animationDelay = `${140 + idx * 40}ms`;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'rd-bare-item';

      const arrow = document.createElement('span');
      arrow.className = 'rd-bare-arrow';
      arrow.textContent = '▸';

      const text = document.createElement('span');
      text.textContent = def.label;

      btn.appendChild(arrow);
      btn.appendChild(text);

      btn.addEventListener('mouseenter', () => this.setActiveIndex(idx, true));
      btn.addEventListener('focus', () => this.setActiveIndex(idx, false));
      btn.addEventListener('click', () => {
        this.setActiveIndex(idx, false);
        def.onActivate();
      });

      row.appendChild(btn);
      if (def.meta) {
        row.appendChild(def.meta);
      }

      this.menuEntries.push({
        id: def.id,
        label: def.label,
        button: btn,
        row,
        onActivate: def.onActivate,
      });
      stack.appendChild(row);
    });

    // Bare Searching / Room Status Line
    this.statusPill = document.createElement('div');
    this.statusPill.className = 'rd-bare-status rd-hidden';
    this.statusText = document.createElement('span');
    const cancelSearchBtn = document.createElement('button');
    cancelSearchBtn.type = 'button';
    cancelSearchBtn.className = 'rd-rail-btn';
    cancelSearchBtn.style.color = '#FF2E63';
    cancelSearchBtn.textContent = '[CANCEL]';
    cancelSearchBtn.addEventListener('click', () => {
      void audioManager.playSfx('ui_click', { volume: 0.3 });
      this.hideSearchingStatus();
      callbacks.onCancelOnline();
    });
    this.statusPill.appendChild(this.statusText);
    this.statusPill.appendChild(cancelSearchBtn);

    this.rightCol.appendChild(stack);
    this.rightCol.appendChild(this.statusPill);

    stage.appendChild(this.leftCol);
    stage.appendChild(this.rightCol);

    // 3. Bottom Center Minimal Legend
    const legend = document.createElement('div');
    legend.className = 'rd-title-legend';
    legend.textContent = this.isTouchOnly
      ? 'TAP TO SELECT · 1v1 RICOCHET'
      : '↑↓ NAVIGATE · ENTER SELECT · M MUTE';

    this.root.appendChild(topbar);
    this.root.appendChild(stage);
    this.root.appendChild(legend);
    document.body.appendChild(this.root);

    this.bountiesModal = this.buildMobileBountiesModal();
    this.settingsModal = this.buildSettingsModal();
    this.rulesModal = this.buildRulesModal();
    this.friendModal = this.buildFriendModal();

    document.body.appendChild(this.bountiesModal);
    document.body.appendChild(this.settingsModal);
    document.body.appendChild(this.rulesModal);

    this.applyActiveHierarchy(false);
    this.bindParallaxAndKeyboard();
    this.shop.subscribe(() => this.refreshData());
    this.refreshData();
  }

  private syncMuteLabel(): void {
    this.muteRailBtn.textContent = audioManager.isMuted() ? 'MUTED' : 'SOUND ON';
    this.muteRailBtn.style.color = audioManager.isMuted()
      ? '#FF2E63'
      : 'rgba(241, 245, 249, 0.58)';
  }

  private isEntryVisible(entry: BareMenuEntry): boolean {
    if (entry.id === 'local2p' && this.isTouchOnly) return false;
    return true;
  }

  private setActiveIndex(idx: number, playTick: boolean): void {
    if (idx < 0 || idx >= this.menuEntries.length) return;
    if (!this.isEntryVisible(this.menuEntries[idx])) return;
    if (this.activeIndex === idx) return;
    this.activeIndex = idx;
    this.applyActiveHierarchy(true);
    if (playTick) {
      void audioManager.playSfx('ui_click', { volume: 0.22, pitch: 1.25 });
    }
  }

  private applyActiveHierarchy(snapJitter: boolean): void {
    this.menuEntries.forEach((entry, idx) => {
      const isActive = idx === this.activeIndex;
      const dist = Math.min(4, Math.abs(idx - this.activeIndex));
      entry.button.classList.toggle('rd-bare-item--active', isActive);
      entry.button.setAttribute('data-dist', String(dist));
      if (isActive && snapJitter && !this.reducedMotion) {
        entry.button.classList.remove('rd-chromatic-snap');
        void entry.button.offsetWidth;
        entry.button.classList.add('rd-chromatic-snap');
      }
      if (entry.id === 'bot') {
        this.inlineTierRow.classList.toggle('rd-inline-tiers--open', isActive);
      }
    });
  }

  private launchWithTransition(idx: number, action: () => void): void {
    if (this.launching) return;
    this.launching = true;
    void audioManager.playSfx('ui_click', { volume: 0.45 });
    const entry = this.menuEntries[idx];
    if (entry && !this.reducedMotion) {
      entry.button.classList.add('rd-launching-item');
      this.root.classList.add('rd-title-launching');
      this.callbacks.onLaunchTransition?.();
      window.setTimeout(() => {
        this.launching = false;
        this.root.classList.remove('rd-title-launching');
        entry.button.classList.remove('rd-launching-item');
        action();
      }, 260);
    } else {
      this.launching = false;
      action();
    }
  }

  private hasSubModalOpen(): boolean {
    return (
      !this.bountiesModal.classList.contains('rd-hidden') ||
      !this.settingsModal.classList.contains('rd-hidden') ||
      !this.rulesModal.classList.contains('rd-hidden') ||
      !this.friendModal.classList.contains('rd-hidden')
    );
  }

  private bindParallaxAndKeyboard(): void {
    window.addEventListener('pointermove', (e) => {
      if (!this.isVisible() || this.reducedMotion || this.isTouchOnly) return;
      const nx = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
      const ny = (e.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
      this.leftCol.style.transform = `translate3d(${nx * 5}px, ${ny * 4}px, 0)`;
      this.rightCol.style.transform = `translate3d(${nx * 2}px, ${ny * 2}px, 0)`;
      this.callbacks.onParallax?.(nx, ny);
    });

    window.addEventListener('keydown', (e) => {
      if (!this.isVisible() || this.launching) return;
      if (this.hasSubModalOpen()) {
        if (e.code === 'Escape') {
          this.bountiesModal.classList.add('rd-hidden');
          this.settingsModal.classList.add('rd-hidden');
          this.rulesModal.classList.add('rd-hidden');
          this.friendModal.classList.add('rd-hidden');
        }
        return;
      }
      const shopEl = document.getElementById('rd-shop-modal');
      if (shopEl && !shopEl.classList.contains('rd-hidden')) return;

      if (e.code === 'ArrowDown' || e.code === 'KeyS') {
        e.preventDefault();
        let next = (this.activeIndex + 1) % this.menuEntries.length;
        while (!this.isEntryVisible(this.menuEntries[next])) {
          next = (next + 1) % this.menuEntries.length;
        }
        this.setActiveIndex(next, true);
      } else if (e.code === 'ArrowUp' || e.code === 'KeyW') {
        e.preventDefault();
        let prev = (this.activeIndex - 1 + this.menuEntries.length) % this.menuEntries.length;
        while (!this.isEntryVisible(this.menuEntries[prev])) {
          prev = (prev - 1 + this.menuEntries.length) % this.menuEntries.length;
        }
        this.setActiveIndex(prev, true);
      } else if (
        (e.code === 'ArrowLeft' || e.code === 'ArrowRight') &&
        this.menuEntries[this.activeIndex]?.id === 'bot'
      ) {
        e.preventDefault();
        const curIdx = TIERS.indexOf(this.selectedTier);
        const dir = e.code === 'ArrowRight' ? 1 : -1;
        this.selectedTier = TIERS[(curIdx + dir + TIERS.length) % TIERS.length];
        this.refreshTierPills();
        this.callbacks.onTierChange?.(this.selectedTier);
        void audioManager.playSfx('ui_click', { volume: 0.25, pitch: 1.15 });
      } else if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        this.menuEntries[this.activeIndex]?.onActivate();
      } else if (e.code === 'KeyM') {
        audioManager.toggleMute();
        this.syncMuteLabel();
      }
    });
  }

  private buildMobileBountiesModal(): HTMLDivElement {
    const modal = document.createElement('div');
    modal.className = 'rd-modal-backdrop rd-hidden';
    const box = document.createElement('div');
    box.className = 'rd-modal-box';
    box.style.height = 'auto';
    box.style.maxWidth = '440px';

    const head = document.createElement('div');
    head.className = 'rd-panel-head';
    head.innerHTML = '<span>ARCADE BOUNTIES</span>';
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'rd-mini-btn';
    closeBtn.textContent = 'CLOSE';
    closeBtn.addEventListener('click', () => modal.classList.add('rd-hidden'));
    head.appendChild(closeBtn);

    this.bountiesContainer = document.createElement('div');
    this.bountiesContainer.style.cssText = 'display:flex;flex-direction:column;gap:10px;';

    const freeAdPill = document.createElement('button');
    freeAdPill.type = 'button';
    freeAdPill.className = 'rd-mini-btn rd-mini-btn--claim';
    freeAdPill.textContent = '+100 ◆ FREE (AD)';
    freeAdPill.addEventListener('click', () => {
      this.store.requestRewardedAd('shards_100', () => {
        void audioManager.playSfx('shop_buy');
        this.refreshData();
      });
    });

    box.appendChild(head);
    box.appendChild(this.bountiesContainer);
    box.appendChild(freeAdPill);
    modal.appendChild(box);
    return modal;
  }

  private buildSettingsModal(): HTMLDivElement {
    const modal = document.createElement('div');
    modal.className = 'rd-modal-backdrop rd-hidden';

    const box = document.createElement('div');
    box.className = 'rd-modal-box';
    box.style.height = 'auto';
    box.style.maxWidth = '420px';

    const head = document.createElement('div');
    head.className = 'rd-panel-head';
    head.innerHTML = '<span>SETTINGS</span>';
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'rd-mini-btn';
    closeBtn.textContent = 'CLOSE';
    closeBtn.addEventListener('click', () => modal.classList.add('rd-hidden'));
    head.appendChild(closeBtn);

    const makeSlider = (label: string, initial: number, onChange: (v: number) => void) => {
      const wrap = document.createElement('label');
      wrap.style.cssText =
        'display:flex;flex-direction:column;gap:4px;font-family:system-ui,sans-serif;font-size:13px;font-weight:700;color:#F3F4F8;';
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
      this.syncMuteLabel();
    });

    const controlsLink = document.createElement('button');
    controlsLink.type = 'button';
    controlsLink.className = 'rd-mini-btn';
    controlsLink.style.borderColor = '#FFB800';
    controlsLink.style.color = '#FFB800';
    controlsLink.textContent = 'HOW TO PLAY / CONTROLS';
    controlsLink.addEventListener('click', () => {
      modal.classList.add('rd-hidden');
      this.rulesModal.classList.remove('rd-hidden');
    });

    const credits = document.createElement('div');
    credits.style.cssText =
      'font-family:ui-monospace,monospace;font-size:11px;color:#9BA4B8;line-height:1.4;border-top:1px solid #232838;padding-top:8px;';
    credits.textContent = 'RICOCHET DUEL · 60HZ DETERMINISTIC ENGINE · CLOUDFLARE PARTYSERVER';

    const nameRow = document.createElement('div');
    nameRow.style.cssText =
      'display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 10px;background:#111319;border:1px solid #232838;border-radius:8px;';
    const nameRowLabel = document.createElement('div');
    nameRowLabel.style.cssText = 'display:flex;flex-direction:column;gap:2px;';
    nameRowLabel.innerHTML =
      '<span style="font-family:system-ui,sans-serif;font-size:11px;font-weight:700;color:#9BA4B8;letter-spacing:0.06em;">PLAYER NAME</span>';
    const nameRowVal = document.createElement('span');
    nameRowVal.style.cssText =
      'font-family:system-ui,sans-serif;font-size:14px;font-weight:800;color:#F8FAFC;letter-spacing:0.04em;';
    nameRowVal.textContent = this.currentDisplayName;
    nameRowLabel.appendChild(nameRowVal);
    const editNameBtn = document.createElement('button');
    editNameBtn.type = 'button';
    editNameBtn.className = 'rd-mini-btn';
    editNameBtn.style.minHeight = '38px';
    editNameBtn.textContent = 'EDIT';
    editNameBtn.addEventListener('click', () => {
      void audioManager.playSfx('ui_click');
      modal.classList.add('rd-hidden');
      this.openNameEditor();
    });
    nameRow.appendChild(nameRowLabel);
    nameRow.appendChild(editNameBtn);

    box.appendChild(head);
    box.appendChild(nameRow);
    box.appendChild(makeSlider('SFX VOLUME', audioManager.getSfxVolume(), (v) => audioManager.setSfxVolume(v)));
    box.appendChild(makeSlider('BGM VOLUME', audioManager.getBgmVolume(), (v) => audioManager.setBgmVolume(v)));
    box.appendChild(muteBtn);
    box.appendChild(controlsLink);
    box.appendChild(credits);
    modal.appendChild(box);
    return modal;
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

  public setUsername(name: string): void {
    const clean = name.trim().slice(0, 16).toUpperCase();
    this.currentDisplayName = clean || 'PLAYER 1';
    this.usernameLabel.textContent = `${this.currentDisplayName} ✎`;
    if (this.settingsNameVal) this.settingsNameVal.textContent = this.currentDisplayName;
    if (this.friendNameVal) this.friendNameVal.textContent = this.currentDisplayName;
  }

  public openNameEditor(): void {
    if (!this.nameEditorModal) {
      this.nameEditorModal = this.buildNameEditorModal();
      document.body.appendChild(this.nameEditorModal);
    }
    const inputEl = this.nameEditorModal.querySelector('input') as HTMLInputElement | null;
    if (inputEl) {
      inputEl.value = this.currentDisplayName;
    }
    this.nameEditorModal.classList.remove('rd-hidden');
    window.setTimeout(() => {
      inputEl?.focus();
      inputEl?.select();
    }, 30);
  }

  private buildNameEditorModal(): HTMLDivElement {
    const modal = document.createElement('div');
    modal.className = 'rd-modal-backdrop rd-hidden';
    modal.style.zIndex = '60';

    const box = document.createElement('div');
    box.className = 'rd-modal-box';
    box.style.width = 'min(92vw, 380px)';
    box.style.height = 'auto';
    box.style.gap = '12px';

    const head = document.createElement('div');
    head.className = 'rd-panel-head';
    head.innerHTML = '<span>EDIT PLAYER NAME</span>';

    const inputEl = document.createElement('input');
    inputEl.type = 'text';
    inputEl.maxLength = 16;
    inputEl.placeholder = 'PLAYER 1';
    inputEl.style.cssText =
      'width:100%;box-sizing:border-box;min-height:46px;padding:10px 14px;background:#090A0E;border:2px solid #2A3142;border-radius:8px;color:#F8FAFC;font-family:"Barlow Condensed",system-ui,sans-serif;font-size:20px;font-weight:800;letter-spacing:0.06em;text-transform:uppercase;outline:none;';

    const hint = document.createElement('div');
    hint.style.cssText =
      'font-family:system-ui,sans-serif;font-size:11px;color:#9BA4B8;line-height:1.3;';
    hint.textContent = '2–16 chars (A-Z, 0-9, _ - . space). Synced to saves & online rooms.';

    const btnRow = document.createElement('div');
    btnRow.style.cssText = 'display:flex;gap:10px;';

    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'rd-mini-btn';
    cancelBtn.style.cssText = 'flex:1;min-height:46px;font-size:15px;font-weight:800;';
    cancelBtn.textContent = 'CANCEL';
    cancelBtn.addEventListener('click', () => {
      void audioManager.playSfx('ui_click');
      modal.classList.add('rd-hidden');
    });

    const saveBtn = document.createElement('button');
    saveBtn.type = 'button';
    saveBtn.className = 'rd-menu-btn rd-primary';
    saveBtn.style.cssText =
      'flex:1;min-height:46px;font-size:16px;font-weight:800;background:#00E5FF;color:#090A0E;border:none;border-radius:8px;';
    saveBtn.textContent = 'SAVE';

    const commitSave = (): void => {
      const sanitized = this.shop.setCustomPlayerName(inputEl.value);
      if (!sanitized) {
        showGlobalToast('NAME MUST BE AT LEAST 2 CHARACTERS');
        return;
      }
      void audioManager.playSfx('ui_click');
      this.setUsername(sanitized);
      this.callbacks.onNameChange?.(sanitized);
      modal.classList.add('rd-hidden');
      showGlobalToast(`NAME SAVED: ${sanitized}`);
    };

    saveBtn.addEventListener('click', commitSave);
    inputEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        commitSave();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        modal.classList.add('rd-hidden');
      }
    });

    btnRow.appendChild(cancelBtn);
    btnRow.appendChild(saveBtn);

    box.appendChild(head);
    box.appendChild(inputEl);
    box.appendChild(hint);
    box.appendChild(btnRow);
    modal.appendChild(box);
    return modal;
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

    const friendNameRow = document.createElement('div');
    friendNameRow.style.cssText =
      'display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 10px;background:#111319;border:1px solid #232838;border-radius:8px;';
    const friendNameLeft = document.createElement('div');
    friendNameLeft.style.cssText = 'display:flex;align-items:center;gap:6px;font-family:system-ui,sans-serif;font-size:12px;color:#9BA4B8;font-weight:700;';
    friendNameLeft.innerHTML = '<span>NAME:</span>';
    this.friendNameVal = document.createElement('span');
    this.friendNameVal.style.cssText = 'color:#F8FAFC;font-weight:800;font-size:13px;';
    this.friendNameVal.textContent = this.currentDisplayName;
    friendNameLeft.appendChild(this.friendNameVal);
    const friendEditBtn = document.createElement('button');
    friendEditBtn.type = 'button';
    friendEditBtn.className = 'rd-mini-btn';
    friendEditBtn.textContent = 'EDIT';
    friendEditBtn.addEventListener('click', () => {
      void audioManager.playSfx('ui_click');
      this.openNameEditor();
    });
    friendNameRow.appendChild(friendNameLeft);
    friendNameRow.appendChild(friendEditBtn);
    this.friendSetupBox.appendChild(friendNameRow);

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
    this.shardsLabel.textContent = `${this.shop.getShards()} ◆`;
    const streak = this.shop.getCurrentStreak();
    if (streak >= 1) {
      this.streakLabel.style.display = 'inline';
      this.streakLabel.textContent = `STREAK ${streak}`;
    } else {
      this.streakLabel.style.display = 'none';
    }

    const activeBounties = this.shop.getBounties().filter((b) => !b.claimed).length;
    this.bountyCountLabel.textContent = activeBounties > 0 ? `${activeBounties}/3` : '';

    this.syncMuteLabel();
    this.renderBountyRows(this.bountiesContainer);
  }

  private refreshTierPills(): void {
    for (const [tier, btn] of this.tierButtons) {
      btn.classList.toggle('rd-inline-tier-btn--active', tier === this.selectedTier);
    }
  }

  public getSelectedTier(): BotTier {
    return this.selectedTier;
  }

  public show(): void {
    this.launching = false;
    this.refreshData();
    this.scanlinesEl.style.display = 'block';
    this.grainEl.style.display = 'block';
    this.root.classList.remove('rd-hidden', 'rd-title-launching');
  }

  public hide(): void {
    this.bountiesModal.classList.add('rd-hidden');
    this.settingsModal.classList.add('rd-hidden');
    this.rulesModal.classList.add('rd-hidden');
    this.scanlinesEl.style.display = 'none';
    this.grainEl.style.display = 'none';
    this.root.classList.add('rd-hidden');
  }

  public isVisible(): boolean {
    return !this.root.classList.contains('rd-hidden');
  }

  public dispose(): void {
    // Cleanup handled by DOM lifecycle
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
    this.root.id = 'rd-shop-modal';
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
