import { CARD_MAP, getCardStacks } from '../sim/cards';
import { LOGICAL_HEIGHT, LOGICAL_WIDTH } from '../sim/maps';
import { computeAimPreview } from '../sim/physics';
import type { Bullet, CardTag, GameState, Player } from '../sim/types';
import type { FxManager } from './fx';
import { renderTouchOverlay, type TouchOverlayState } from './touchOverlay';

const PALETTE = {
  bgOuter: '#090A0E',
  floor: '#111319',
  grid: '#1B1F2A',
  iceFloor: '#0F1722',
  iceGrid: '#1D2F45',
  wallFill: '#F3F4F8',
  wallShadow: '#090A0E',
  destructibleFill: '#525B70',
  p1: '#00E5FF',
  p2: '#FF2E63',
  white: '#FFFFFF',
  amber: '#FFB800',
  superAmber: '#FFE600',
  hazardRed: '#FF3B30',
  green: '#2EE59D',
  hudBg: '#0D0F15',
  hudBorder: '#232838',
} as const;

const TAG_COLORS: Record<CardTag, string> = {
  OFFENSE: '#FF2E63',
  PHYSICS: '#FFB800',
  DEFENSE: '#2EE59D',
  MOBILITY: '#00E5FF',
};

const FONT_FAMILY = 'system-ui, "Space Grotesk", -apple-system, BlinkMacSystemFont, sans-serif';

export interface SafeAreaInsets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface ViewportTransform {
  scale: number;
  offsetX: number;
  offsetY: number;
  backingScale: number;
  backingOffsetX: number;
  backingOffsetY: number;
  dpr: number;
  cssW: number;
  cssH: number;
  isPortrait: boolean;
  safeArea: SafeAreaInsets;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export class GameRenderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private resizeObserver: ResizeObserver | null = null;

  public transform: ViewportTransform = {
    scale: 1,
    offsetX: 0,
    offsetY: 0,
    backingScale: 1,
    backingOffsetX: 0,
    backingOffsetY: 0,
    dpr: 1,
    cssW: 1280,
    cssH: 720,
    isPortrait: false,
    safeArea: { top: 0, right: 0, bottom: 0, left: 0 },
  };

  // Hitboxes in logical coordinates for HUD & overlays
  public muteButtonRect: Rect = { x: 572, y: 16, w: 62, h: 48 };
  public touchToggleRect: Rect = { x: 644, y: 16, w: 74, h: 48 };
  public rematchButtonRect: Rect = { x: 490, y: 420, w: 300, h: 64 };
  public draftCardRects: Rect[] = [
    { x: 145, y: 245, w: 305, h: 310 },
    { x: 487, y: 245, w: 305, h: 310 },
    { x: 829, y: 245, w: 305, h: 310 },
  ];

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) {
      throw new Error('Could not initialize 2D canvas context');
    }
    this.ctx = context;
    this.resize();

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.resize());
      this.resizeObserver.observe(document.documentElement);
    }
    window.addEventListener('resize', () => this.resize());
    window.addEventListener('orientationchange', () => {
      setTimeout(() => this.resize(), 60);
    });
  }

  private readSafeAreaInsets(): SafeAreaInsets {
    const styles = getComputedStyle(document.documentElement);
    const parsePx = (prop: string): number => {
      const val = parseFloat(styles.getPropertyValue(prop));
      return Number.isFinite(val) ? val : 0;
    };
    return {
      top: parsePx('--sat'),
      right: parsePx('--sar'),
      bottom: parsePx('--sab'),
      left: parsePx('--sal'),
    };
  }

  public resize(): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const rect = this.canvas.getBoundingClientRect();
    const cssW = Math.max(1, rect.width > 0 ? rect.width : window.innerWidth);
    const cssH = Math.max(1, rect.height > 0 ? rect.height : window.innerHeight);
    const safeArea = this.readSafeAreaInsets();
    const isPortrait = cssH > cssW;

    this.canvas.width = Math.max(1, Math.round(cssW * dpr));
    this.canvas.height = Math.max(1, Math.round(cssH * dpr));

    const availBufW = Math.max(1, this.canvas.width - (safeArea.left + safeArea.right) * dpr);
    const availBufH = Math.max(1, this.canvas.height - (safeArea.top + safeArea.bottom) * dpr);

    const backingScale = Math.min(availBufW / LOGICAL_WIDTH, availBufH / LOGICAL_HEIGHT);
    const renderedBufW = LOGICAL_WIDTH * backingScale;
    const renderedBufH = LOGICAL_HEIGHT * backingScale;

    const backingOffsetX = safeArea.left * dpr + (availBufW - renderedBufW) / 2;
    const backingOffsetY = isPortrait
      ? safeArea.top * dpr + Math.min(28 * dpr, Math.max(0, (availBufH - renderedBufH) * 0.14))
      : safeArea.top * dpr + (availBufH - renderedBufH) / 2;

    this.transform = {
      scale: backingScale / dpr,
      offsetX: backingOffsetX / dpr,
      offsetY: backingOffsetY / dpr,
      backingScale,
      backingOffsetX,
      backingOffsetY,
      dpr,
      cssW,
      cssH,
      isPortrait,
      safeArea,
    };
  }

  public clientToLogical(clientX: number, clientY: number): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    const bufX = (clientX - rect.left) * this.transform.dpr;
    const bufY = (clientY - rect.top) * this.transform.dpr;
    const x = (bufX - this.transform.backingOffsetX) / this.transform.backingScale;
    const y = (bufY - this.transform.backingOffsetY) / this.transform.backingScale;
    return { x, y };
  }

  public render(
    state: GameState,
    fx: FxManager,
    isMuted: boolean,
    touchState?: TouchOverlayState,
    aimingFlags: [boolean, boolean] = [false, false],
  ): void {
    const ctx = this.ctx;
    const {
      dpr,
      scale,
      offsetY,
      backingScale,
      backingOffsetX,
      backingOffsetY,
      cssW,
      cssH,
      isPortrait,
    } = this.transform;

    ctx.imageSmoothingEnabled = true;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = PALETTE.bgOuter;
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

    const shake = fx.getShakeOffset();
    ctx.setTransform(
      backingScale,
      0,
      0,
      backingScale,
      backingOffsetX + shake.x * backingScale,
      backingOffsetY + shake.y * backingScale,
    );

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
    ctx.clip();

    this.drawArenaFloor(ctx, state, fx);
    this.drawBoostGates(ctx, state, fx);
    this.drawChaosArenaEffects(ctx, state, fx);
    this.drawAimPreviews(ctx, state, aimingFlags);
    this.drawWalls(ctx, state);
    this.drawBumpers(ctx, state);
    this.drawDecoys(ctx, state);
    this.drawDashAfterimages(ctx, fx);
    this.drawBulletTrails(ctx, state, fx);
    this.drawBullets(ctx, state);
    this.drawPlayers(ctx, state, fx);
    this.drawMuzzleFlashes(ctx, fx);
    this.drawFx(ctx, fx);
    this.drawShrinkingRingHazard(ctx, state);
    this.drawHud(ctx, state, fx, isMuted, touchState?.enabled ?? false);
    this.drawChaosTelegraph(ctx, state);
    this.drawOverlayBanners(ctx, state);

    if (fx.invertFrames > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'difference';
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
      ctx.restore();
      fx.invertFrames -= 1;
    }

    ctx.restore();

    if (isPortrait) {
      this.drawPortraitBanner(ctx, cssW, cssH, dpr, offsetY + LOGICAL_HEIGHT * scale);
    }

    if (touchState && touchState.enabled) {
      renderTouchOverlay(ctx, cssW, cssH, dpr, touchState, state.players[0]);
    }
  }

  private drawPortraitBanner(
    ctx: CanvasRenderingContext2D,
    cssW: number,
    cssH: number,
    dpr: number,
    arenaBottomCssY: number,
  ): void {
    const spaceBelow = cssH - arenaBottomCssY;
    if (spaceBelow < 48) return;

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const bannerW = Math.min(260, cssW - 32);
    const bannerH = 30;
    const bx = (cssW - bannerW) / 2;
    const by = arenaBottomCssY + Math.min(18, Math.max(8, spaceBelow * 0.08));

    ctx.fillStyle = 'rgba(255, 184, 0, 0.14)';
    ctx.fillRect(bx, by, bannerW, bannerH);
    ctx.strokeStyle = PALETTE.amber;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(bx, by, bannerW, bannerH);

    ctx.font = `900 12px ${FONT_FAMILY}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = PALETTE.amber;
    ctx.fillText('ROTATE FOR BEST VIEW', cssW / 2, by + bannerH / 2);

    ctx.restore();
  }

  private drawArenaFloor(ctx: CanvasRenderingContext2D, state: GameState, fx: FxManager): void {
    const { bounds, chaos } = state;
    const isIce = chaos.activeEvent === 'black_ice';

    ctx.fillStyle = isIce ? PALETTE.iceFloor : PALETTE.floor;
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    ctx.strokeStyle = isIce ? PALETTE.iceGrid : PALETTE.grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = bounds.minX; x <= bounds.maxX; x += 40) {
      ctx.moveTo(x, bounds.minY);
      ctx.lineTo(x, bounds.maxY);
    }
    for (let y = bounds.minY; y <= bounds.maxY; y += 40) {
      ctx.moveTo(bounds.minX, y);
      ctx.lineTo(bounds.maxX, y);
    }
    ctx.stroke();

    if (isIce) {
      ctx.save();
      ctx.globalAlpha = 0.08 + 0.03 * Math.sin(fx.renderTime * 4);
      ctx.fillStyle = PALETTE.p1;
      ctx.fillRect(bounds.minX, bounds.minY, bounds.maxX - bounds.minX, bounds.maxY - bounds.minY);
      ctx.restore();
    }

    ctx.strokeStyle = PALETTE.wallFill;
    ctx.lineWidth = 4;
    ctx.strokeRect(
      bounds.minX - 2,
      bounds.minY - 2,
      bounds.maxX - bounds.minX + 4,
      bounds.maxY - bounds.minY + 4,
    );
  }

  private drawBoostGates(ctx: CanvasRenderingContext2D, state: GameState, fx: FxManager): void {
    for (const gate of state.boostGates) {
      ctx.save();
      ctx.fillStyle = 'rgba(255, 184, 0, 0.18)';
      ctx.fillRect(gate.x, gate.y, gate.w, gate.h);
      ctx.strokeStyle = PALETTE.amber;
      ctx.lineWidth = 2;
      ctx.strokeRect(gate.x, gate.y, gate.w, gate.h);

      // Animated chevrons inside gate
      ctx.fillStyle = PALETTE.superAmber;
      ctx.font = `900 18px ${FONT_FAMILY}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const pulse = 0.65 + 0.35 * Math.sin(fx.renderTime * 8);
      ctx.globalAlpha = pulse;
      for (let y = gate.y + 24; y < gate.y + gate.h - 12; y += 34) {
        ctx.fillText('⚡', gate.x + gate.w / 2, y);
      }
      ctx.restore();
    }
  }

  private drawChaosArenaEffects(
    ctx: CanvasRenderingContext2D,
    state: GameState,
    fx: FxManager,
  ): void {
    if (state.chaos.activeEvent === 'black_hole') {
      const cx = (state.bounds.minX + state.bounds.maxX) / 2;
      const cy = (state.bounds.minY + state.bounds.maxY) / 2;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(fx.renderTime * 2.4);

      for (let r = 82; r >= 26; r -= 18) {
        ctx.strokeStyle = r === 26 ? '#FFFFFF' : '#9B5DE5';
        ctx.lineWidth = 3;
        ctx.globalAlpha = 0.35 + (82 - r) * 0.008;
        ctx.setLineDash([14, 10]);
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#090A0E';
      ctx.beginPath();
      ctx.arc(0, 0, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawShrinkingRingHazard(ctx: CanvasRenderingContext2D, state: GameState): void {
    const { chaos, bounds } = state;
    if (chaos.activeEvent !== 'shrinking_ring' || chaos.ringInset <= 0) return;

    const inset = chaos.ringInset;
    const sx = bounds.minX + inset;
    const sy = bounds.minY + inset;
    const sw = Math.max(20, bounds.maxX - bounds.minX - inset * 2);
    const sh = Math.max(20, bounds.maxY - bounds.minY - inset * 2);

    ctx.save();
    ctx.fillStyle = 'rgba(255, 59, 48, 0.22)';
    // Top, Bottom, Left, Right hazard strips
    ctx.fillRect(bounds.minX, bounds.minY, bounds.maxX - bounds.minX, inset);
    ctx.fillRect(bounds.minX, sy + sh, bounds.maxX - bounds.minX, inset);
    ctx.fillRect(bounds.minX, sy, inset, sh);
    ctx.fillRect(sx + sw, sy, inset, sh);

    ctx.strokeStyle = PALETTE.hazardRed;
    ctx.lineWidth = 4;
    ctx.setLineDash([12, 8]);
    ctx.strokeRect(sx, sy, sw, sh);
    ctx.restore();
  }

  private drawWalls(ctx: CanvasRenderingContext2D, state: GameState): void {
    for (const w of state.walls) {
      if (w.polygon && w.polygon.length >= 3) {
        // Hard 4px offset shadow
        ctx.fillStyle = PALETTE.wallShadow;
        ctx.beginPath();
        ctx.moveTo(w.polygon[0].x + 4, w.polygon[0].y + 4);
        for (let i = 1; i < w.polygon.length; i++) {
          ctx.lineTo(w.polygon[i].x + 4, w.polygon[i].y + 4);
        }
        ctx.closePath();
        ctx.fill();

        // Polygon fill
        ctx.fillStyle = PALETTE.wallFill;
        ctx.beginPath();
        ctx.moveTo(w.polygon[0].x, w.polygon[0].y);
        for (let i = 1; i < w.polygon.length; i++) {
          ctx.lineTo(w.polygon[i].x, w.polygon[i].y);
        }
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = PALETTE.wallShadow;
        ctx.lineWidth = 2;
        ctx.stroke();
        continue;
      }

      // 4px hard offset shadow
      ctx.fillStyle = PALETTE.wallShadow;
      ctx.fillRect(w.x + 4, w.y + 4, w.w, w.h);

      const isDestructible = Boolean(w.destructible);
      ctx.fillStyle = isDestructible ? PALETTE.destructibleFill : PALETTE.wallFill;
      ctx.fillRect(w.x, w.y, w.w, w.h);

      ctx.strokeStyle = PALETTE.wallShadow;
      ctx.lineWidth = 2;
      ctx.strokeRect(w.x, w.y, w.w, w.h);

      // Visible crack lines as destructible pillar HP drops
      if (isDestructible && w.hp !== undefined && w.maxHp) {
        const dmgFrac = 1 - w.hp / w.maxHp;
        ctx.strokeStyle = PALETTE.wallShadow;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(w.x + 12, w.y + 10);
        ctx.lineTo(w.x + w.w * 0.52, w.y + w.h * 0.48);
        ctx.lineTo(w.x + w.w - 10, w.y + w.h * 0.36);
        if (dmgFrac > 0.25) {
          ctx.moveTo(w.x + w.w * 0.52, w.y + w.h * 0.48);
          ctx.lineTo(w.x + w.w * 0.32, w.y + w.h - 10);
          ctx.moveTo(w.x + w.w * 0.52, w.y + w.h * 0.48);
          ctx.lineTo(w.x + w.w - 14, w.y + w.h - 12);
        }
        ctx.stroke();

        // Crisp HP tag on damaged pillar
        if (w.hp < w.maxHp) {
          ctx.font = `900 18px ${FONT_FAMILY}`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = PALETTE.white;
          ctx.fillText(`${w.hp}`, w.x + w.w / 2, w.y + w.h / 2);
        }
      }
    }
  }

  private drawBumpers(ctx: CanvasRenderingContext2D, state: GameState): void {
    for (const b of state.bumpers) {
      const flashed = (b.hitFlashTimer ?? 0) > 0;
      ctx.save();
      ctx.fillStyle = PALETTE.wallShadow;
      ctx.beginPath();
      ctx.arc(b.x + 3, b.y + 3, b.radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = flashed ? PALETTE.white : PALETTE.amber;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = PALETTE.white;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.radius * 0.62, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawDecoys(ctx: CanvasRenderingContext2D, state: GameState): void {
    for (const d of state.decoys) {
      const color = d.ownerId === 0 ? PALETTE.p1 : PALETTE.p2;
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = 3;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
      ctx.fill();

      // Tiny HP bar
      const bw = 34;
      ctx.fillStyle = PALETTE.wallShadow;
      ctx.fillRect(d.x - bw / 2, d.y - d.radius - 10, bw, 5);
      ctx.fillStyle = color;
      ctx.fillRect(d.x - bw / 2, d.y - d.radius - 10, bw * (d.hp / d.maxHp), 5);
      ctx.restore();
    }
  }

  private drawAimPreviews(
    ctx: CanvasRenderingContext2D,
    state: GameState,
    aimingFlags: [boolean, boolean],
  ): void {
    if (state.phase !== 'PLAYING') return;

    for (const p of state.players) {
      if (!p.alive || !aimingFlags[p.id]) continue;
      const color = p.id === 0 ? PALETTE.p1 : PALETTE.p2;
      const preview = computeAimPreview(
        p.x,
        p.y,
        p.radius,
        p.aimAngle,
        6,
        state.bounds,
        state.walls,
        220,
      );

      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.5;
      ctx.globalAlpha = 0.65;
      ctx.setLineDash([6, 7]);
      ctx.beginPath();
      ctx.moveTo(preview.p1.x, preview.p1.y);
      ctx.lineTo(preview.p2.x, preview.p2.y);
      ctx.stroke();

      if (preview.hasBounce) {
        ctx.strokeStyle = PALETTE.amber;
        ctx.globalAlpha = 0.8;
        ctx.setLineDash([4, 6]);
        ctx.beginPath();
        ctx.moveTo(preview.p2.x, preview.p2.y);
        ctx.lineTo(preview.p3.x, preview.p3.y);
        ctx.stroke();

        ctx.setLineDash([]);
        ctx.fillStyle = PALETTE.amber;
        ctx.beginPath();
        ctx.arc(preview.p2.x, preview.p2.y, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  private drawDashAfterimages(ctx: CanvasRenderingContext2D, fx: FxManager): void {
    for (const img of fx.dashAfterimages) {
      const alpha = Math.max(0, (img.life / img.maxLife) * 0.45);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = img.color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(img.x, img.y, img.radius * (0.85 + 0.15 * (img.life / img.maxLife)), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawMuzzleFlashes(ctx: CanvasRenderingContext2D, fx: FxManager): void {
    for (const mf of fx.muzzleFlashes) {
      const t = mf.life / mf.maxLife;
      ctx.save();
      ctx.translate(mf.x, mf.y);
      ctx.rotate(mf.angle);
      ctx.globalAlpha = Math.max(0, t);
      ctx.fillStyle = mf.color;

      // Crisp flat-geometry wedge muzzle flash
      const len = 20 * t + 8;
      const spread = 10 * t + 4;
      ctx.beginPath();
      ctx.moveTo(-2, -spread * 0.45);
      ctx.lineTo(len, 0);
      ctx.lineTo(-2, spread * 0.45);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  private drawBulletTrails(
    ctx: CanvasRenderingContext2D,
    state: GameState,
    fx: FxManager,
  ): void {
    const activeIds = new Set<number>();
    for (const b of state.bullets) {
      activeIds.add(b.id);
      let trail = fx.bulletTrails.get(b.id);
      if (!trail) {
        trail = [];
        fx.bulletTrails.set(b.id, trail);
      }
      trail.push({ x: b.x, y: b.y });
      const maxLen = b.bounces >= 2 ? 14 : b.bounces === 1 ? 10 : 6;
      if (trail.length > maxLen) {
        trail.shift();
      }

      if (trail.length >= 2) {
        ctx.save();
        ctx.lineCap = 'round';
        ctx.strokeStyle =
          b.bounces >= 2
            ? PALETTE.superAmber
            : b.bounces === 1
              ? PALETTE.amber
              : b.ownerId === 0
                ? PALETTE.p1
                : PALETTE.p2;
        ctx.lineWidth = b.bounces >= 2 ? b.radius * 1.6 : b.radius * 1.1;
        ctx.globalAlpha = b.bounces >= 2 ? 0.6 : 0.4;
        ctx.beginPath();
        ctx.moveTo(trail[0].x, trail[0].y);
        for (let i = 1; i < trail.length; i++) {
          ctx.lineTo(trail[i].x, trail[i].y);
        }
        ctx.stroke();
        ctx.restore();
      }
    }

    for (const id of fx.bulletTrails.keys()) {
      if (!activeIds.has(id)) {
        fx.bulletTrails.delete(id);
      }
    }
  }

  private drawBullets(ctx: CanvasRenderingContext2D, state: GameState): void {
    for (const b of state.bullets) {
      this.drawSingleBullet(ctx, b);
    }
  }

  private drawSingleBullet(ctx: CanvasRenderingContext2D, b: Bullet): void {
    const isOvercharged = b.bounces === 1;
    const isSupercharged = b.bounces >= 2;
    const baseColor =
      b.bounces >= 1
        ? isSupercharged
          ? PALETTE.superAmber
          : PALETTE.amber
        : b.ownerId === 0
          ? PALETTE.p1
          : PALETTE.p2;

    ctx.save();

    if (isOvercharged || isSupercharged) {
      ctx.fillStyle = baseColor;
      ctx.globalAlpha = isSupercharged ? 0.35 : 0.25;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.radius * (isSupercharged ? 2.3 : 1.8), 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    ctx.fillStyle = baseColor;
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = PALETTE.white;
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.radius * 0.45, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  private drawPlayers(
    ctx: CanvasRenderingContext2D,
    state: GameState,
    fx: FxManager,
  ): void {
    for (const p of state.players) {
      if (!p.alive) continue;
      this.drawPlayer(ctx, p, fx.drainHp[p.id], fx);
    }
  }

  private drawPlayer(
    ctx: CanvasRenderingContext2D,
    p: Player,
    drainHp: number,
    fx: FxManager,
  ): void {
    const color = p.id === 0 ? PALETTE.p1 : PALETTE.p2;
    const isParrying = p.parryTimer > 0;
    const isDashing = p.dashTimer > 0;

    // Recoil kickback offset (~5px opposite shot angle, decaying over 110ms)
    const recoilT = fx.recoilTimer[p.id] / 0.11;
    const recoilOffset = recoilT > 0 ? 5 * recoilT : 0;
    const rx = p.x - Math.cos(fx.recoilAngle[p.id]) * recoilOffset;
    const ry = p.y - Math.sin(fx.recoilAngle[p.id]) * recoilOffset;

    // Idle breathing pulse (±2.5%)
    const breath = 1 + 0.025 * Math.sin(fx.renderTime * 3.8 + p.id * 1.5);

    // Velocity-aligned lean/stretch
    const speed = Math.hypot(p.vx, p.vy);
    const moveStretch = speed > 20 ? Math.min(0.07, (speed / 320) * 0.05) : 0;
    const moveAngle = speed > 20 ? Math.atan2(p.vy, p.vx) : p.aimAngle;

    // Shoot squash-and-stretch
    const shootSquash = recoilT > 0 ? 0.09 * recoilT : 0;

    ctx.save();

    // Parry active aura ring
    if (isParrying) {
      ctx.strokeStyle = PALETTE.white;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(rx, ry, p.radius + 9, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Hard offset shadow
    ctx.fillStyle = PALETTE.wallShadow;
    ctx.beginPath();
    ctx.arc(rx + 3, ry + 3, p.radius * breath, 0, Math.PI * 2);
    ctx.fill();

    // Transformed puck body (breathing + velocity stretch + recoil squash)
    ctx.save();
    ctx.translate(rx, ry);
    if (shootSquash > 0) {
      ctx.rotate(fx.recoilAngle[p.id]);
      ctx.scale(1 - shootSquash, 1 + shootSquash);
      ctx.rotate(-fx.recoilAngle[p.id]);
    }
    if (moveStretch > 0) {
      ctx.rotate(moveAngle);
      ctx.scale(1 + moveStretch, 1 - moveStretch * 0.7);
      ctx.rotate(-moveAngle);
    }
    ctx.scale(breath, breath);

    // Outer puck body
    ctx.fillStyle = isDashing ? PALETTE.white : color;
    ctx.beginPath();
    ctx.arc(0, 0, p.radius, 0, Math.PI * 2);
    ctx.fill();

    // Counter-rotating inner geometric segmented ring
    ctx.save();
    ctx.rotate(fx.renderTime * (p.id === 0 ? 0.9 : -0.9));
    ctx.strokeStyle = PALETTE.white;
    ctx.lineWidth = 3;
    for (let seg = 0; seg < 3; seg++) {
      const a0 = seg * ((Math.PI * 2) / 3);
      ctx.beginPath();
      ctx.arc(0, 0, p.radius * 0.56, a0, a0 + 1.35);
      ctx.stroke();
    }
    ctx.restore();

    ctx.restore(); // end body transform

    // Crisp directional aim chevron on rim
    const cx = rx + Math.cos(p.aimAngle) * (p.radius + 5);
    const cy = ry + Math.sin(p.aimAngle) * (p.radius + 5);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(p.aimAngle);
    ctx.fillStyle = PALETTE.white;
    ctx.beginPath();
    ctx.moveTo(6, 0);
    ctx.lineTo(-4, -5);
    ctx.lineTo(-2, 0);
    ctx.lineTo(-4, 5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Reload progress arc around puck edge + ready flash pulse
    if (p.reloadTimer > 0 && p.reloadDuration > 0) {
      const reloadFrac = 1 - p.reloadTimer / p.reloadDuration;
      ctx.strokeStyle = PALETTE.white;
      ctx.globalAlpha = 0.75;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(
        rx,
        ry,
        p.radius + 4,
        -Math.PI / 2,
        -Math.PI / 2 + reloadFrac * Math.PI * 2,
      );
      ctx.stroke();
      ctx.globalAlpha = 1;
    } else if (fx.reloadReadyPulse[p.id] > 0) {
      const pulseT = fx.reloadReadyPulse[p.id] / 0.22;
      ctx.strokeStyle = PALETTE.white;
      ctx.globalAlpha = pulseT * 0.85;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(rx, ry, p.radius + 4 + (1 - pulseT) * 8, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // Dash cooldown arc (amber) when recharging
    if (p.dashCooldown > 0) {
      const readyFrac = 1 - p.dashCooldown / p.dashCooldownDuration;
      ctx.strokeStyle = PALETTE.amber;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(
        rx,
        ry,
        p.radius + 7,
        -Math.PI / 2,
        -Math.PI / 2 + readyFrac * Math.PI * 2,
      );
      ctx.stroke();
    }

    // Floating numeric HP bar above puck
    const barW = 64;
    const barH = 10;
    const barX = rx - barW / 2;
    const barY = ry - p.radius - 28;

    ctx.fillStyle = PALETTE.wallShadow;
    ctx.fillRect(barX - 2, barY - 2, barW + 4, barH + 4);

    const drainFrac = Math.max(0, Math.min(1, drainHp / p.maxHp));
    ctx.fillStyle = PALETTE.white;
    ctx.fillRect(barX, barY, barW * drainFrac, barH);

    const hpFrac = Math.max(0, Math.min(1, p.hp / p.maxHp));
    ctx.fillStyle = color;
    ctx.fillRect(barX, barY, barW * hpFrac, barH);

    ctx.font = `900 18px ${FONT_FAMILY}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.strokeStyle = PALETTE.wallShadow;
    ctx.lineWidth = 4;
    const hpText = `${Math.ceil(p.hp)}`;
    ctx.strokeText(hpText, rx, barY - 3);
    ctx.fillStyle = PALETTE.white;
    ctx.fillText(hpText, rx, barY - 3);

    ctx.restore();
  }

  private drawFx(ctx: CanvasRenderingContext2D, fx: FxManager): void {
    ctx.save();

    for (const r of fx.rings) {
      const alpha = Math.max(0, r.life / r.maxLife);
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = r.lineWidth;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
      ctx.stroke();
    }

    for (const p of fx.particles) {
      if (!p.active) continue;
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const pop of fx.popups) {
      const alpha = Math.max(0, Math.min(1, pop.life / (pop.maxLife * 0.45)));
      ctx.globalAlpha = alpha;
      const fontSize = Math.round(22 * pop.scale);
      ctx.font = `900 ${fontSize}px ${FONT_FAMILY}`;
      ctx.strokeStyle = PALETTE.wallShadow;
      ctx.lineWidth = 5;
      ctx.strokeText(pop.text, pop.x, pop.y);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, pop.x, pop.y);
    }

    ctx.restore();
  }

  private drawHud(
    ctx: CanvasRenderingContext2D,
    state: GameState,
    fx: FxManager,
    isMuted: boolean,
    touchUiEnabled: boolean,
  ): void {
    ctx.save();

    ctx.fillStyle = PALETTE.hudBg;
    ctx.fillRect(0, 0, LOGICAL_WIDTH, 80);
    ctx.fillStyle = PALETTE.hudBorder;
    ctx.fillRect(0, 78, LOGICAL_WIDTH, 2);

    const p1 = state.players[0];
    const p2 = state.players[1];

    this.drawHudPlayerPanel(ctx, p1, fx.drainHp[0], 60, false, state.roundsToWin);
    this.drawHudPlayerPanel(ctx, p2, fx.drainHp[1], 1220, true, state.roundsToWin);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `900 18px ${FONT_FAMILY}`;
    ctx.fillStyle = PALETTE.white;
    ctx.fillText(`R${state.round} · ${state.mapName}`, 470, 26);

    if (state.chaos.activeEvent) {
      ctx.font = `900 18px ${FONT_FAMILY}`;
      ctx.fillStyle = PALETTE.hazardRed;
      ctx.fillText(`CHAOS: ${state.chaos.activeLabel}`, 470, 54);
    } else {
      ctx.font = `700 18px ${FONT_FAMILY}`;
      ctx.fillStyle = PALETTE.amber;
      ctx.fillText(`FT${state.roundsToWin}`, 470, 54);
    }

    // Mute Toggle Button
    const m = this.muteButtonRect;
    ctx.fillStyle = isMuted ? '#2A1822' : '#182230';
    ctx.fillRect(m.x, m.y, m.w, m.h);
    ctx.strokeStyle = isMuted ? PALETTE.p2 : PALETTE.p1;
    ctx.lineWidth = 2;
    ctx.strokeRect(m.x, m.y, m.w, m.h);

    ctx.font = `900 18px ${FONT_FAMILY}`;
    ctx.fillStyle = PALETTE.white;
    ctx.fillText(isMuted ? 'MUTE' : 'SFX', m.x + m.w / 2, m.y + m.h / 2);

    // TOUCH UI Toggle Button
    const t = this.touchToggleRect;
    ctx.fillStyle = touchUiEnabled ? '#132A34' : '#181C26';
    ctx.fillRect(t.x, t.y, t.w, t.h);
    ctx.strokeStyle = touchUiEnabled ? PALETTE.p1 : '#3A4258';
    ctx.lineWidth = 2;
    ctx.strokeRect(t.x, t.y, t.w, t.h);

    ctx.font = `900 18px ${FONT_FAMILY}`;
    ctx.fillStyle = touchUiEnabled ? PALETTE.p1 : '#9BA4B8';
    ctx.fillText('TOUCH', t.x + t.w / 2, t.y + t.h / 2);

    ctx.restore();
  }

  private drawHudPlayerPanel(
    ctx: CanvasRenderingContext2D,
    p: Player,
    drainHp: number,
    anchorX: number,
    alignRight: boolean,
    roundsToWin: number,
  ): void {
    const color = p.id === 0 ? PALETTE.p1 : PALETTE.p2;
    const label = p.id === 0 ? 'P1' : 'P2';
    const barW = 290;
    const barH = 22;
    const barX = alignRight ? anchorX - barW : anchorX;
    const barY = 16;

    ctx.fillStyle = '#181C26';
    ctx.fillRect(barX, barY, barW, barH);

    const drainFrac = Math.max(0, Math.min(1, drainHp / p.maxHp));
    ctx.fillStyle = PALETTE.white;
    if (alignRight) {
      ctx.fillRect(barX + barW * (1 - drainFrac), barY, barW * drainFrac, barH);
    } else {
      ctx.fillRect(barX, barY, barW * drainFrac, barH);
    }

    const hpFrac = Math.max(0, Math.min(1, p.hp / p.maxHp));
    ctx.fillStyle = color;
    if (alignRight) {
      ctx.fillRect(barX + barW * (1 - hpFrac), barY, barW * hpFrac, barH);
    } else {
      ctx.fillRect(barX, barY, barW * hpFrac, barH);
    }

    ctx.strokeStyle = PALETTE.white;
    ctx.lineWidth = 2;
    ctx.strokeRect(barX, barY, barW, barH);

    ctx.font = `900 18px ${FONT_FAMILY}`;
    ctx.textBaseline = 'middle';
    ctx.fillStyle = PALETTE.white;
    if (alignRight) {
      ctx.textAlign = 'right';
      ctx.fillText(`${Math.ceil(p.hp)}/${p.maxHp} · ${label}`, anchorX, 56);
    } else {
      ctx.textAlign = 'left';
      ctx.fillText(`${label} · ${Math.ceil(p.hp)}/${p.maxHp}`, anchorX, 56);
    }

    const pipSize = 14;
    const pipGap = 8;
    for (let i = 0; i < roundsToWin; i++) {
      const pipX = alignRight
        ? barX + i * (pipSize + pipGap)
        : barX + barW - (roundsToWin - i) * (pipSize + pipGap) + pipGap;
      const pipY = 48;
      const won = i < p.score;
      ctx.fillStyle = won ? color : '#1D2230';
      ctx.fillRect(pipX, pipY, pipSize, pipSize);
      ctx.strokeStyle = won ? PALETTE.white : '#3A4258';
      ctx.lineWidth = 2;
      ctx.strokeRect(pipX, pipY, pipSize, pipSize);
    }
  }

  private drawChaosTelegraph(ctx: CanvasRenderingContext2D, state: GameState): void {
    if (state.phase !== 'PLAYING' || !state.chaos.warningEvent) return;

    ctx.save();
    ctx.fillStyle = 'rgba(255, 59, 48, 0.92)';
    ctx.fillRect(320, 96, 640, 48);
    ctx.strokeStyle = PALETTE.superAmber;
    ctx.lineWidth = 3;
    ctx.strokeRect(320, 96, 640, 48);

    ctx.font = `900 22px ${FONT_FAMILY}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = PALETTE.superAmber;
    ctx.fillText(`[ ! ] CHAOS EVENT: ${state.chaos.warningLabel}`, LOGICAL_WIDTH / 2, 120);
    ctx.restore();
  }

  private drawOverlayBanners(ctx: CanvasRenderingContext2D, state: GameState): void {
    if (state.phase === 'ROUND_OVER' && state.roundWinner !== null) {
      const winnerColor = state.roundWinner === 0 ? PALETTE.p1 : PALETTE.p2;
      const label = state.roundWinner === 0 ? 'P1 WINS ROUND' : 'P2 WINS ROUND';

      ctx.save();
      ctx.fillStyle = 'rgba(9, 10, 14, 0.72)';
      ctx.fillRect(340, 295, 600, 120);
      ctx.strokeStyle = winnerColor;
      ctx.lineWidth = 4;
      ctx.strokeRect(340, 295, 600, 120);

      ctx.font = `900 44px ${FONT_FAMILY}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = winnerColor;
      ctx.fillText(label, LOGICAL_WIDTH / 2, 355);
      ctx.restore();
    }

    if (state.phase === 'DRAFT' && state.draftPlayerId !== null) {
      this.drawDraftOverlay(ctx, state);
    }

    if (state.phase === 'MATCH_OVER' && state.matchWinner !== null) {
      const winnerColor = state.matchWinner === 0 ? PALETTE.p1 : PALETTE.p2;
      const label = state.matchWinner === 0 ? 'PLAYER 1 VICTORY!' : 'PLAYER 2 VICTORY!';

      ctx.save();
      ctx.fillStyle = 'rgba(9, 10, 14, 0.84)';
      ctx.fillRect(0, 80, LOGICAL_WIDTH, LOGICAL_HEIGHT - 80);

      ctx.font = `900 56px ${FONT_FAMILY}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = winnerColor;
      ctx.fillText(label, LOGICAL_WIDTH / 2, 290);

      ctx.font = `900 26px ${FONT_FAMILY}`;
      ctx.fillStyle = PALETTE.white;
      ctx.fillText(
        `FINAL SCORE: ${state.players[0].score} - ${state.players[1].score}`,
        LOGICAL_WIDTH / 2,
        355,
      );

      const r = this.rematchButtonRect;
      ctx.fillStyle = winnerColor;
      ctx.fillRect(r.x, r.y, r.w, r.h);
      ctx.strokeStyle = PALETTE.white;
      ctx.lineWidth = 3;
      ctx.strokeRect(r.x, r.y, r.w, r.h);

      ctx.font = `900 26px ${FONT_FAMILY}`;
      ctx.fillStyle = PALETTE.bgOuter;
      ctx.fillText('REMATCH [R]', r.x + r.w / 2, r.y + r.h / 2);
      ctx.restore();
    }
  }

  private drawDraftOverlay(ctx: CanvasRenderingContext2D, state: GameState): void {
    const drafter = state.players[state.draftPlayerId!];
    const pColor = drafter.id === 0 ? PALETTE.p1 : PALETTE.p2;
    const pName = drafter.id === 0 ? 'PLAYER 1' : 'PLAYER 2';

    ctx.save();
    ctx.fillStyle = 'rgba(9, 10, 14, 0.86)';
    ctx.fillRect(0, 80, LOGICAL_WIDTH, LOGICAL_HEIGHT - 80);

    // Header
    ctx.font = `900 34px ${FONT_FAMILY}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = pColor;
    ctx.fillText(`${pName} — SNAP DRAFT`, LOGICAL_WIDTH / 2, 138);

    ctx.font = `700 20px ${FONT_FAMILY}`;
    ctx.fillStyle = PALETTE.white;
    ctx.fillText(
      `TAP OR PRESS [1] [2] [3] · ${Math.ceil(state.draftTimer)}s`,
      LOGICAL_WIDTH / 2,
      178,
    );

    // 6s countdown bar
    const barW = 540;
    const barX = (LOGICAL_WIDTH - barW) / 2;
    ctx.fillStyle = '#1B1F2A';
    ctx.fillRect(barX, 204, barW, 10);
    ctx.fillStyle = PALETTE.amber;
    ctx.fillRect(barX, 204, barW * Math.max(0, Math.min(1, state.draftTimer / 6.0)), 10);

    // 3 Large High-Contrast Cards
    for (let i = 0; i < state.draftChoices.length && i < this.draftCardRects.length; i++) {
      const cardId = state.draftChoices[i];
      const def = CARD_MAP[cardId];
      const rect = this.draftCardRects[i];
      const tagColor = TAG_COLORS[def.tag];
      const stacks = getCardStacks(drafter, cardId);

      // Card shadow
      ctx.fillStyle = '#050608';
      ctx.fillRect(rect.x + 6, rect.y + 6, rect.w, rect.h);

      // Card body
      ctx.fillStyle = '#151924';
      ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
      ctx.strokeStyle = tagColor;
      ctx.lineWidth = 3;
      ctx.strokeRect(rect.x, rect.y, rect.w, rect.h);

      // Tag pill
      ctx.fillStyle = tagColor;
      ctx.fillRect(rect.x + 18, rect.y + 18, 128, 30);
      ctx.font = `900 18px ${FONT_FAMILY}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = PALETTE.bgOuter;
      ctx.fillText(def.tag, rect.x + 82, rect.y + 33);

      // Keybind badge [1] [2] [3]
      ctx.fillStyle = '#232838';
      ctx.fillRect(rect.x + rect.w - 54, rect.y + 18, 36, 30);
      ctx.fillStyle = PALETTE.white;
      ctx.fillText(`${i + 1}`, rect.x + rect.w - 36, rect.y + 33);

      // Card Name
      ctx.font = `900 26px ${FONT_FAMILY}`;
      ctx.textAlign = 'left';
      ctx.fillStyle = PALETTE.white;
      ctx.fillText(def.name, rect.x + 20, rect.y + 92);

      // Stack indicator
      ctx.font = `700 18px ${FONT_FAMILY}`;
      ctx.fillStyle = PALETTE.amber;
      ctx.fillText(`STACK ${stacks + 1} / ${def.maxStacks}`, rect.x + 20, rect.y + 126);

      // Wrapped description (>= 18px font)
      ctx.font = `700 20px ${FONT_FAMILY}`;
      ctx.fillStyle = '#D5DCEB';
      this.drawWrappedText(ctx, def.description, rect.x + 20, rect.y + 172, rect.w - 40, 28);
    }

    ctx.restore();
  }

  private drawWrappedText(
    ctx: CanvasRenderingContext2D,
    text: string,
    x: number,
    y: number,
    maxWidth: number,
    lineHeight: number,
  ): void {
    const words = text.split(' ');
    let line = '';
    let curY = y;

    for (const word of words) {
      const testLine = line ? `${line} ${word}` : word;
      if (ctx.measureText(testLine).width > maxWidth && line) {
        ctx.fillText(line, x, curY);
        line = word;
        curY += lineHeight;
      } else {
        line = testLine;
      }
    }
    if (line) {
      ctx.fillText(line, x, curY);
    }
  }
}
