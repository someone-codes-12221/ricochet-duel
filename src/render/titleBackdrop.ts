import { SmartBot } from '../ai/bot';
import { createMatchState, FIXED_DT, MAX_ACCUMULATOR, stepSimulation } from '../sim/engine';
import { LOGICAL_HEIGHT, LOGICAL_WIDTH } from '../sim/maps';
import type { GameState } from '../sim/types';
import {
  getBotCosmeticLoadout,
  paintBulletHead,
  paintBulletTrail,
  paintDeathMorph,
  paintParryBurst,
  paintPuckSkin,
} from './cosmetics';
import { FxManager } from './fx';
import type { EquippedLoadout } from '../ui/shopState';

interface DustMote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  ember: boolean;
}

export class TitleBackdrop {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private state: GameState;
  private fx = new FxManager();
  private bot0 = new SmartBot('SHARP', 10101);
  private bot1 = new SmartBot('SHARP', 20202);
  private loadouts: [EquippedLoadout, EquippedLoadout] = [
    getBotCosmeticLoadout('TRICKSHOT', 111),
    getBotCosmeticLoadout('TRICKSHOT', 222),
  ];

  private motes: DustMote[] = [];
  private accumulator = 0;
  private lastTime = 0;
  private slowMoTimer = 0;
  private running = false;
  private rafId = 0;
  private zoomBoost = 0;
  private targetZoom = 0;
  private parallaxX = 0;
  private parallaxY = 0;
  private isTouchOnly = false;
  private reducedMotion = false;

  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.id = 'rd-title-backdrop';
    this.canvas.style.cssText =
      'position:fixed;inset:0;width:100dvw;height:100dvh;z-index:29;pointer-events:none;display:none;background:#06070A;';
    const ctx = this.canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Could not acquire TitleBackdrop 2D context');
    this.ctx = ctx;

    this.state = createMatchState(0x41a7e1);
    this.fx.resetForRound(this.state.players[0].hp, this.state.players[1].hp);
    this.isTouchOnly = window.matchMedia('(pointer: coarse)').matches;
    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    for (let i = 0; i < 42; i++) {
      this.motes.push({
        x: ((i * 197) % LOGICAL_WIDTH),
        y: ((i * 131) % LOGICAL_HEIGHT),
        vx: ((i % 5) - 2) * 8 + 6,
        vy: -10 - (i % 7) * 4,
        size: 1.2 + (i % 3) * 0.8,
        alpha: 0.14 + (i % 4) * 0.08,
        ember: i % 5 === 0,
      });
    }

    this.resize();
    window.addEventListener('resize', () => {
      if (this.running) this.resize();
    });
  }

  public getElement(): HTMLCanvasElement {
    return this.canvas;
  }

  public setParallax(normX: number, normY: number): void {
    if (this.reducedMotion) {
      this.parallaxX = 0;
      this.parallaxY = 0;
      return;
    }
    this.parallaxX = Math.max(-1, Math.min(1, normX)) * 10;
    this.parallaxY = Math.max(-1, Math.min(1, normY)) * 10;
  }

  public triggerLaunchZoom(): void {
    if (this.reducedMotion) return;
    this.targetZoom = 0.08;
  }

  public resetZoom(): void {
    this.zoomBoost = 0;
    this.targetZoom = 0;
  }

  public start(): void {
    if (this.running) return;
    this.running = true;
    this.resetZoom();
    this.canvas.style.display = 'block';
    this.resize();
    this.lastTime = performance.now();
    const loop = (now: number): void => {
      if (!this.running) return;
      this.tick(now);
      this.rafId = requestAnimationFrame(loop);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  public stop(): void {
    if (!this.running) return;
    this.running = false;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
    this.canvas.style.display = 'none';
  }

  private resize(): void {
    const cssW = Math.max(1, window.innerWidth);
    const cssH = Math.max(1, window.innerHeight);
    const dpr = this.isTouchOnly ? 1 : Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(cssW * dpr);
    this.canvas.height = Math.round(cssH * dpr);
  }

  private tick(now: number): void {
    const rawDt = Math.min(MAX_ACCUMULATOR, Math.max(0, (now - this.lastTime) / 1000));
    this.lastTime = now;

    if (this.slowMoTimer > 0) {
      this.slowMoTimer = Math.max(0, this.slowMoTimer - rawDt);
    }
    const timeScale = this.slowMoTimer > 0 ? 0.28 : 0.62;
    const simDt = rawDt * timeScale;

    this.zoomBoost += (this.targetZoom - this.zoomBoost) * Math.min(1, rawDt * 12);

    this.accumulator += simDt;
    while (this.accumulator >= FIXED_DT) {
      if (this.state.phase === 'MATCH_OVER') {
        this.state = createMatchState((Date.now() ^ this.state.tick) | 0);
        this.fx.resetForRound(this.state.players[0].hp, this.state.players[1].hp);
        this.bot0.resetForRound();
        this.bot1.resetForRound();
      }
      const i0 = this.bot0.decideInput(this.state, 0, FIXED_DT);
      const i1 = this.bot1.decideInput(this.state, 1, FIXED_DT);
      stepSimulation(this.state, [i0, i1], FIXED_DT);
      if (this.state.events.length > 0) {
        for (const ev of this.state.events) {
          if (ev.type === 'parry' || ev.type === 'ko') {
            this.slowMoTimer = 0.42;
          }
        }
        this.fx.handleSimEvents(
          this.state.events,
          [this.state.players[0].hp, this.state.players[1].hp],
          this.loadouts,
        );
      }
      this.accumulator -= FIXED_DT;
    }

    this.fx.update(simDt, this.state.players);
    for (const m of this.motes) {
      m.x = (m.x + m.vx * rawDt + LOGICAL_WIDTH) % LOGICAL_WIDTH;
      m.y = (m.y + m.vy * rawDt + LOGICAL_HEIGHT) % LOGICAL_HEIGHT;
    }

    this.render(now / 1000);
  }

  private render(timeSec: number): void {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#06070A';
    ctx.fillRect(0, 0, w, h);

    // Cover-fit the 1280x720 arena so there are zero black bars, shifted slightly left for asymmetric composition
    const baseScale = Math.max(w / LOGICAL_WIDTH, h / LOGICAL_HEIGHT) * (1.03 + this.zoomBoost);
    const driftX = this.isTouchOnly && !this.reducedMotion ? Math.sin(timeSec * 0.45) * 6 : this.parallaxX;
    const driftY = this.isTouchOnly && !this.reducedMotion ? Math.cos(timeSec * 0.35) * 5 : this.parallaxY;
    const offsetX = (w - LOGICAL_WIDTH * baseScale) / 2 - w * 0.06 + driftX;
    const offsetY = (h - LOGICAL_HEIGHT * baseScale) / 2 + driftY;

    ctx.save();
    ctx.setTransform(baseScale, 0, 0, baseScale, offsetX, offsetY);

    // Subtle desaturated matte floor grid
    ctx.strokeStyle = 'rgba(38, 45, 61, 0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 60; x <= 1220; x += 64) {
      ctx.moveTo(x, 90);
      ctx.lineTo(x, 680);
    }
    for (let y = 90; y <= 680; y += 64) {
      ctx.moveTo(60, y);
      ctx.lineTo(1220, y);
    }
    ctx.stroke();

    // Desaturated matte slate/charcoal walls
    for (const wall of this.state.walls) {
      if (wall.destructible && (wall.hp ?? 0) <= 0) continue;
      ctx.fillStyle = wall.destructible ? '#1F2533' : '#252C3B';
      ctx.strokeStyle = '#384257';
      ctx.lineWidth = 2;
      if (wall.polygon && wall.polygon.length >= 3) {
        ctx.beginPath();
        ctx.moveTo(wall.polygon[0].x, wall.polygon[0].y);
        for (let i = 1; i < wall.polygon.length; i++) {
          ctx.lineTo(wall.polygon[i].x, wall.polygon[i].y);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.fillRect(wall.x, wall.y, wall.w, wall.h);
        ctx.strokeRect(wall.x, wall.y, wall.w, wall.h);
      }
    }

    // Desaturated bumpers
    for (const b of this.state.bumpers) {
      ctx.fillStyle = '#202636';
      ctx.strokeStyle = '#47536B';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Tapered ricochet bullet trails & heads (high-contrast pop)
    const activeIds = new Set<number>();
    for (const b of this.state.bullets) {
      activeIds.add(b.id);
      let trail = this.fx.bulletTrails.get(b.id);
      if (!trail) {
        trail = [];
        this.fx.bulletTrails.set(b.id, trail);
      }
      trail.push({ x: b.x, y: b.y });
      const maxLen = b.bounces >= 2 ? 15 : b.bounces === 1 ? 11 : 7;
      if (trail.length > maxLen) trail.shift();

      const color =
        b.bounces >= 2
          ? '#FFE600'
          : b.bounces === 1
            ? '#FFB800'
            : b.ownerId === 0
              ? '#00E5FF'
              : '#FF2E63';
      const trailId = this.loadouts[b.ownerId].trail;
      if (trail.length >= 2) {
        paintBulletTrail(ctx, trailId, trail, color, b.radius, b.bounces, this.fx.renderTime);
      }
      paintBulletHead(ctx, trailId, b.x, b.y, Math.atan2(b.vy, b.vx), b.radius, color, b.bounces);
    }
    for (const id of this.fx.bulletTrails.keys()) {
      if (!activeIds.has(id)) this.fx.bulletTrails.delete(id);
    }

    // Players (shadow-duel silhouettes with accent trim)
    for (const p of this.state.players) {
      if (!p.alive) continue;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.globalAlpha = 0.88;
      paintPuckSkin(
        ctx,
        this.loadouts[p.id].skin,
        p.radius,
        p.id === 0 ? '#00E5FF' : '#FF2E63',
        p.dashTimer > 0,
        this.fx.renderTime,
        p.id === 0 ? 1 : -1,
        { aimAngle: p.aimAngle, hpFrac: p.hp / p.maxHp },
      );
      ctx.restore();
    }

    // Death morphs & parry bursts & crisp sparks
    for (const dm of this.fx.deathMorphs) paintDeathMorph(ctx, dm);
    for (const pb of this.fx.parryBursts) paintParryBurst(ctx, pb);

    for (const r of this.fx.rings) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, r.life / r.maxLife) * 0.85;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = r.lineWidth;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    for (const pt of this.fx.particles) {
      if (!pt.active) continue;
      ctx.save();
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = pt.color;
      ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
      ctx.restore();
    }

    // Drifting ambient dust / ember motes
    for (const m of this.motes) {
      ctx.save();
      ctx.globalAlpha = m.alpha;
      ctx.fillStyle = m.ember ? '#FFB800' : '#94A3B8';
      ctx.fillRect(m.x, m.y, m.size, m.size);
      ctx.restore();
    }

    ctx.restore();

    // Directional obsidian vignette: ~38% left focal side -> ~84% right menu side
    const vig = ctx.createLinearGradient(0, 0, w, 0);
    vig.addColorStop(0, 'rgba(6, 7, 10, 0.42)');
    vig.addColorStop(0.45, 'rgba(6, 7, 10, 0.56)');
    vig.addColorStop(1, 'rgba(6, 7, 10, 0.86)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);

    // Subtle top/bottom vertical vignette
    const vVig = ctx.createLinearGradient(0, 0, 0, h);
    vVig.addColorStop(0, 'rgba(6, 7, 10, 0.52)');
    vVig.addColorStop(0.25, 'rgba(6, 7, 10, 0)');
    vVig.addColorStop(0.75, 'rgba(6, 7, 10, 0)');
    vVig.addColorStop(1, 'rgba(6, 7, 10, 0.65)');
    ctx.fillStyle = vVig;
    ctx.fillRect(0, 0, w, h);
  }
}
