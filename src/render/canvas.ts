import { LOGICAL_HEIGHT, LOGICAL_WIDTH } from '../sim/maps';
import { computeAimPreview } from '../sim/physics';
import type { Bullet, GameState, Player } from '../sim/types';
import type { FxManager } from './fx';
import { renderTouchOverlay, type TouchOverlayState } from './touchOverlay';

const PALETTE = {
  bgOuter: '#090A0E',
  floor: '#111319',
  grid: '#1B1F2A',
  wallFill: '#F3F4F8',
  wallShadow: '#090A0E',
  p1: '#00E5FF',
  p2: '#FF2E63',
  white: '#FFFFFF',
  amber: '#FFB800',
  superAmber: '#FFE600',
  hudBg: '#0D0F15',
  hudBorder: '#232838',
} as const;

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

  // Hitboxes in logical coordinates for HUD buttons
  public muteButtonRect = { x: 572, y: 16, w: 62, h: 48 };
  public touchToggleRect = { x: 644, y: 16, w: 74, h: 48 };
  public rematchButtonRect = { x: 490, y: 420, w: 300, h: 64 };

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
      // Delay slightly so mobile browsers finalize innerWidth/innerHeight after rotation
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
    // In portrait mode, anchor arena toward top-upper third so bottom space stays open for dual-stick controls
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

    // Clear full backing canvas
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = PALETTE.bgOuter;
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

    // Apply uniform logical 1280x720 -> backing buffer transform + screen shake
    const shake = fx.getShakeOffset();
    ctx.setTransform(
      backingScale,
      0,
      0,
      backingScale,
      backingOffsetX + shake.x * backingScale,
      backingOffsetY + shake.y * backingScale,
    );

    // Clip to logical 1280x720
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
    ctx.clip();

    this.drawArenaFloor(ctx, state);
    this.drawAimPreviews(ctx, state);
    this.drawWalls(ctx, state);
    this.drawBulletTrails(ctx, state, fx);
    this.drawBullets(ctx, state);
    this.drawPlayers(ctx, state, fx);
    this.drawFx(ctx, fx);
    this.drawHud(ctx, state, fx, isMuted, touchState?.enabled ?? false);
    this.drawOverlayBanners(ctx, state);

    // 2-frame monochrome invert flash on Parry / KO
    if (fx.invertFrames > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'difference';
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
      ctx.restore();
      fx.invertFrames -= 1;
    }

    ctx.restore();

    // Portrait orientation non-blocking banner (in CSS screen space)
    if (isPortrait) {
      this.drawPortraitBanner(ctx, cssW, cssH, dpr, offsetY + LOGICAL_HEIGHT * scale);
    }

    // Dual-stick mobile touch controls (in CSS screen space)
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

  private drawArenaFloor(ctx: CanvasRenderingContext2D, state: GameState): void {
    const { bounds } = state;
    ctx.fillStyle = PALETTE.floor;
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    // 40px crisp geometric grid inside playable bounds
    ctx.strokeStyle = PALETTE.grid;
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

    // Arena outer border frame
    ctx.strokeStyle = PALETTE.wallFill;
    ctx.lineWidth = 4;
    ctx.strokeRect(
      bounds.minX - 2,
      bounds.minY - 2,
      bounds.maxX - bounds.minX + 4,
      bounds.maxY - bounds.minY + 4,
    );
  }

  private drawWalls(ctx: CanvasRenderingContext2D, state: GameState): void {
    for (const w of state.walls) {
      // 4px hard offset shadow
      ctx.fillStyle = PALETTE.wallShadow;
      ctx.fillRect(w.x + 4, w.y + 4, w.w, w.h);

      // Solid wall fill
      ctx.fillStyle = PALETTE.wallFill;
      ctx.fillRect(w.x, w.y, w.w, w.h);

      // Crisp dark border
      ctx.strokeStyle = PALETTE.wallShadow;
      ctx.lineWidth = 2;
      ctx.strokeRect(w.x, w.y, w.w, w.h);
    }
  }

  private drawAimPreviews(ctx: CanvasRenderingContext2D, state: GameState): void {
    if (state.phase !== 'PLAYING') return;

    for (const p of state.players) {
      if (!p.alive) continue;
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
      ctx.lineWidth = 2;
      ctx.globalAlpha = 0.45;
      ctx.setLineDash([6, 8]);
      ctx.beginPath();
      ctx.moveTo(preview.p1.x, preview.p1.y);
      ctx.lineTo(preview.p2.x, preview.p2.y);
      ctx.stroke();

      if (preview.hasBounce) {
        ctx.strokeStyle = PALETTE.amber;
        ctx.globalAlpha = 0.6;
        ctx.setLineDash([4, 7]);
        ctx.beginPath();
        ctx.moveTo(preview.p2.x, preview.p2.y);
        ctx.lineTo(preview.p3.x, preview.p3.y);
        ctx.stroke();

        // Bounce node dot
        ctx.setLineDash([]);
        ctx.fillStyle = PALETTE.amber;
        ctx.beginPath();
        ctx.arc(preview.p2.x, preview.p2.y, 4, 0, Math.PI * 2);
        ctx.fill();
      }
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

    // Bullet outer ring
    ctx.fillStyle = baseColor;
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
    ctx.fill();

    // Crisp white core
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
      this.drawPlayer(ctx, p, fx.drainHp[p.id]);
    }
  }

  private drawPlayer(
    ctx: CanvasRenderingContext2D,
    p: Player,
    drainHp: number,
  ): void {
    const color = p.id === 0 ? PALETTE.p1 : PALETTE.p2;
    const isParrying = p.parryTimer > 0;
    const isDashing = p.dashTimer > 0;

    ctx.save();

    // Parry active aura ring
    if (isParrying) {
      ctx.strokeStyle = PALETTE.white;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius + 9, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Hard offset shadow
    ctx.fillStyle = PALETTE.wallShadow;
    ctx.beginPath();
    ctx.arc(p.x + 3, p.y + 3, p.radius, 0, Math.PI * 2);
    ctx.fill();

    // Outer puck body
    ctx.fillStyle = isDashing ? PALETTE.white : color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
    ctx.fill();

    // Crisp white core ring
    ctx.strokeStyle = PALETTE.white;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.radius * 0.58, 0, Math.PI * 2);
    ctx.stroke();

    // Aim barrel / direction pointer
    const bx = p.x + Math.cos(p.aimAngle) * (p.radius + 6);
    const by = p.y + Math.sin(p.aimAngle) * (p.radius + 6);
    ctx.strokeStyle = PALETTE.white;
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(
      p.x + Math.cos(p.aimAngle) * (p.radius * 0.6),
      p.y + Math.sin(p.aimAngle) * (p.radius * 0.6),
    );
    ctx.lineTo(bx, by);
    ctx.stroke();

    // Dash cooldown arc around puck when recharging
    if (p.dashCooldown > 0) {
      const readyFrac = 1 - p.dashCooldown / p.dashCooldownDuration;
      ctx.strokeStyle = PALETTE.amber;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(
        p.x,
        p.y,
        p.radius + 5,
        -Math.PI / 2,
        -Math.PI / 2 + readyFrac * Math.PI * 2,
      );
      ctx.stroke();
    }

    // Floating numeric HP bar above puck
    const barW = 64;
    const barH = 10;
    const barX = p.x - barW / 2;
    const barY = p.y - p.radius - 26;

    // Bar background
    ctx.fillStyle = PALETTE.wallShadow;
    ctx.fillRect(barX - 2, barY - 2, barW + 4, barH + 4);

    // Delayed white damage-drain trail
    const drainFrac = Math.max(0, Math.min(1, drainHp / p.maxHp));
    ctx.fillStyle = PALETTE.white;
    ctx.fillRect(barX, barY, barW * drainFrac, barH);

    // Actual HP fill
    const hpFrac = Math.max(0, Math.min(1, p.hp / p.maxHp));
    ctx.fillStyle = color;
    ctx.fillRect(barX, barY, barW * hpFrac, barH);

    // Bold integer HP text (>= 18px logical font size)
    ctx.font = `900 18px ${FONT_FAMILY}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.strokeStyle = PALETTE.wallShadow;
    ctx.lineWidth = 4;
    const hpText = `${Math.ceil(p.hp)}`;
    ctx.strokeText(hpText, p.x, barY - 3);
    ctx.fillStyle = PALETTE.white;
    ctx.fillText(hpText, p.x, barY - 3);

    ctx.restore();
  }

  private drawFx(ctx: CanvasRenderingContext2D, fx: FxManager): void {
    ctx.save();

    // Expanding rings
    for (const r of fx.rings) {
      const alpha = Math.max(0, r.life / r.maxLife);
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = r.lineWidth;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Particles
    for (const p of fx.particles) {
      if (!p.active) continue;
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }

    // Floating damage / parry popups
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

    // 80px HUD Header Bar
    ctx.fillStyle = PALETTE.hudBg;
    ctx.fillRect(0, 0, LOGICAL_WIDTH, 80);
    ctx.fillStyle = PALETTE.hudBorder;
    ctx.fillRect(0, 78, LOGICAL_WIDTH, 2);

    const p1 = state.players[0];
    const p2 = state.players[1];

    // P1 Mirrored HP Bar (Left)
    this.drawHudPlayerPanel(ctx, p1, fx.drainHp[0], 60, false, state.roundsToWin);
    // P2 Mirrored HP Bar (Right)
    this.drawHudPlayerPanel(ctx, p2, fx.drainHp[1], 1220, true, state.roundsToWin);

    // Center Round + Map Badge
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `900 18px ${FONT_FAMILY}`;
    ctx.fillStyle = PALETTE.white;
    ctx.fillText(`R${state.round} · ${state.mapName}`, 488, 28);

    ctx.font = `700 18px ${FONT_FAMILY}`;
    ctx.fillStyle = PALETTE.amber;
    ctx.fillText(`FT${state.roundsToWin}`, 488, 54);

    // Mute Toggle Button in HUD
    const m = this.muteButtonRect;
    ctx.fillStyle = isMuted ? '#2A1822' : '#182230';
    ctx.fillRect(m.x, m.y, m.w, m.h);
    ctx.strokeStyle = isMuted ? PALETTE.p2 : PALETTE.p1;
    ctx.lineWidth = 2;
    ctx.strokeRect(m.x, m.y, m.w, m.h);

    ctx.font = `900 18px ${FONT_FAMILY}`;
    ctx.fillStyle = PALETTE.white;
    ctx.fillText(isMuted ? 'MUTE' : 'SFX', m.x + m.w / 2, m.y + m.h / 2);

    // TOUCH UI Toggle Button in HUD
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
    const barW = 310;
    const barH = 22;
    const barX = alignRight ? anchorX - barW : anchorX;
    const barY = 16;

    // Bar frame
    ctx.fillStyle = '#181C26';
    ctx.fillRect(barX, barY, barW, barH);

    // Drain trail
    const drainFrac = Math.max(0, Math.min(1, drainHp / p.maxHp));
    ctx.fillStyle = PALETTE.white;
    if (alignRight) {
      ctx.fillRect(barX + barW * (1 - drainFrac), barY, barW * drainFrac, barH);
    } else {
      ctx.fillRect(barX, barY, barW * drainFrac, barH);
    }

    // Actual HP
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

    // Player label + numeric HP
    ctx.font = `900 18px ${FONT_FAMILY}`;
    ctx.textBaseline = 'middle';
    ctx.fillStyle = PALETTE.white;
    if (alignRight) {
      ctx.textAlign = 'right';
      ctx.fillText(`${Math.ceil(p.hp)} HP · ${label}`, anchorX, 56);
    } else {
      ctx.textAlign = 'left';
      ctx.fillText(`${label} · ${Math.ceil(p.hp)} HP`, anchorX, 56);
    }

    // Round score pips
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

  private drawOverlayBanners(ctx: CanvasRenderingContext2D, state: GameState): void {
    if (state.phase === 'ROUND_OVER' && state.roundWinner !== null) {
      const winnerColor = state.roundWinner === 0 ? PALETTE.p1 : PALETTE.p2;
      const label = state.roundWinner === 0 ? 'P1 WINS ROUND' : 'P2 WINS ROUND';

      ctx.save();
      ctx.fillStyle = 'rgba(9, 10, 14, 0.68)';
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

      // REMATCH button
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
}
