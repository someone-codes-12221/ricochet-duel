import type { SimEvent } from '../sim/types';

export interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

export interface FloatingPopup {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  scale: number;
}

export interface RingEffect {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  color: string;
  life: number;
  maxLife: number;
  lineWidth: number;
}

export interface TrailPoint {
  x: number;
  y: number;
}

const MAX_PARTICLES = 240;

export class FxManager {
  public particles: Particle[] = [];
  public popups: FloatingPopup[] = [];
  public rings: RingEffect[] = [];
  public bulletTrails = new Map<number, TrailPoint[]>();

  // Delayed white damage-drain trail HP per player
  public drainHp: [number, number] = [100, 100];

  public shakeTimer = 0;
  public shakeMagnitude = 0;
  public hitstopTimer = 0;
  public invertFrames = 0;

  private visualRandState = 98765;

  constructor() {
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        life: 0,
        maxLife: 1,
        size: 3,
        color: '#FFFFFF',
      });
    }
  }

  private rand(): number {
    let t = (this.visualRandState + 0x6d2b79f5) | 0;
    this.visualRandState = t;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  public resetForRound(p0MaxHp: number, p1MaxHp: number): void {
    this.bulletTrails.clear();
    this.drainHp = [p0MaxHp, p1MaxHp];
    this.rings = [];
  }

  public addShake(magnitude: number, duration: number): void {
    this.shakeMagnitude = Math.min(18, Math.max(this.shakeMagnitude, magnitude));
    this.shakeTimer = Math.max(this.shakeTimer, duration);
  }

  public spawnParticles(
    x: number,
    y: number,
    count: number,
    color: string,
    speedMin: number,
    speedMax: number,
    sizeMin: number,
    sizeMax: number,
    lifeMax: number,
  ): void {
    let spawned = 0;
    for (let i = 0; i < this.particles.length && spawned < count; i++) {
      const p = this.particles[i];
      if (!p.active) {
        const angle = this.rand() * Math.PI * 2;
        const speed = speedMin + this.rand() * (speedMax - speedMin);
        p.active = true;
        p.x = x;
        p.y = y;
        p.vx = Math.cos(angle) * speed;
        p.vy = Math.sin(angle) * speed;
        p.maxLife = lifeMax * (0.65 + this.rand() * 0.35);
        p.life = p.maxLife;
        p.size = sizeMin + this.rand() * (sizeMax - sizeMin);
        p.color = color;
        spawned++;
      }
    }
  }

  public spawnPopup(
    x: number,
    y: number,
    text: string,
    color: string,
    scale = 1.0,
    maxLife = 0.75,
  ): void {
    this.popups.push({
      x,
      y,
      vy: -78,
      text,
      color,
      life: maxLife,
      maxLife,
      scale,
    });
  }

  public spawnRing(
    x: number,
    y: number,
    maxRadius: number,
    color: string,
    maxLife = 0.28,
    lineWidth = 4,
  ): void {
    this.rings.push({
      x,
      y,
      radius: 12,
      maxRadius,
      color,
      life: maxLife,
      maxLife,
      lineWidth,
    });
  }

  public handleSimEvents(events: SimEvent[], playerHps: [number, number]): void {
    for (const ev of events) {
      switch (ev.type) {
        case 'round_start': {
          this.resetForRound(playerHps[0], playerHps[1]);
          break;
        }
        case 'shoot': {
          const color = ev.playerId === 0 ? '#00E5FF' : '#FF2E63';
          this.spawnParticles(ev.x, ev.y, 6, color, 80, 220, 2, 4, 0.18);
          this.addShake(2.2, 0.08);
          break;
        }
        case 'bounce': {
          const color = ev.bounces >= 1 ? '#FFB800' : '#F3F4F8';
          this.spawnParticles(ev.x, ev.y, 8 + ev.bounces * 2, color, 100, 280, 2.5, 4.5, 0.22);
          if (ev.becameOvercharged) {
            this.spawnPopup(ev.x, ev.y - 18, 'OVERCHARGE!', '#FFB800', 0.9, 0.65);
            this.spawnRing(ev.x, ev.y, 38, '#FFB800', 0.22, 3);
          } else if (ev.becameSupercharged) {
            this.spawnPopup(ev.x, ev.y - 18, 'SUPERCHARGE!', '#FFE600', 1.0, 0.7);
            this.spawnRing(ev.x, ev.y, 48, '#FFE600', 0.24, 4);
          }
          break;
        }
        case 'hit': {
          const isHeavy = ev.bounces >= 1 || ev.parried;
          const color = isHeavy ? '#FFB800' : '#FFFFFF';
          this.spawnParticles(ev.x, ev.y, isHeavy ? 18 : 11, color, 140, 420, 3, 6, 0.32);

          const suffix = ev.bounces >= 2 ? '!!' : ev.bounces === 1 ? '!' : '';
          const label = `-${ev.damage}${suffix}`;
          const textColor = ev.selfDamage
            ? '#FF3B30'
            : ev.bounces >= 1
              ? '#FFB800'
              : '#FFFFFF';
          this.spawnPopup(ev.x, ev.y - 26, label, textColor, isHeavy ? 1.25 : 1.0, 0.8);

          // Screen shake proportional to damage dealt (capped)
          this.addShake(Math.min(14, 3 + ev.damage * 0.18), 0.16);

          // 40ms hitstop on Overcharged/Supercharged hit
          if (ev.bounces >= 1) {
            this.hitstopTimer = Math.max(this.hitstopTimer, 0.04);
          }
          break;
        }
        case 'dash': {
          const color = ev.playerId === 0 ? '#00E5FF' : '#FF2E63';
          this.spawnParticles(ev.x, ev.y, 8, color, 60, 180, 2, 4, 0.2);
          break;
        }
        case 'parry': {
          this.hitstopTimer = Math.max(this.hitstopTimer, 0.09);
          this.invertFrames = 2;
          this.addShake(11, 0.18);
          this.spawnRing(ev.x, ev.y, 76, '#FFFFFF', 0.25, 5);
          this.spawnParticles(ev.x, ev.y, 20, '#FFFFFF', 180, 480, 3, 6, 0.3);
          this.spawnPopup(ev.x, ev.y - 34, 'PARRY!', '#FFE600', 1.35, 0.85);
          break;
        }
        case 'ko': {
          const victimColor = ev.victimId === 0 ? '#00E5FF' : '#FF2E63';
          this.hitstopTimer = Math.max(this.hitstopTimer, 0.09);
          this.invertFrames = 2;
          this.addShake(16, 0.28);
          this.spawnRing(ev.x, ev.y, 120, victimColor, 0.38, 6);
          this.spawnParticles(ev.x, ev.y, 38, victimColor, 160, 560, 4, 8, 0.5);
          this.spawnParticles(ev.x, ev.y, 20, '#FFFFFF', 120, 440, 3, 6, 0.42);
          this.spawnPopup(ev.x, ev.y - 36, 'KO!', '#FFFFFF', 1.5, 1.0);
          break;
        }
        case 'bullet_expire': {
          const color = ev.bounces >= 1 ? '#FFB800' : '#F3F4F8';
          this.spawnParticles(ev.x, ev.y, 6, color, 60, 170, 2, 3.5, 0.18);
          break;
        }
        default:
          break;
      }
    }
  }

  public update(dt: number, playerHps: [number, number]): void {
    // Delayed white damage-drain trail
    for (let i = 0; i < 2; i++) {
      if (this.drainHp[i] > playerHps[i]) {
        this.drainHp[i] = Math.max(playerHps[i], this.drainHp[i] - 55 * dt);
      } else {
        this.drainHp[i] = playerHps[i];
      }
    }

    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      if (this.shakeTimer <= 0) {
        this.shakeMagnitude = 0;
      }
    }

    for (const p of this.particles) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 1 - 4 * dt;
      p.vy *= 1 - 4 * dt;
    }

    for (let i = this.popups.length - 1; i >= 0; i--) {
      const pop = this.popups[i];
      pop.life -= dt;
      if (pop.life <= 0) {
        this.popups.splice(i, 1);
        continue;
      }
      pop.y += pop.vy * dt;
      pop.vy *= 1 - 3.5 * dt;
    }

    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life -= dt;
      if (r.life <= 0) {
        this.rings.splice(i, 1);
        continue;
      }
      const progress = 1 - r.life / r.maxLife;
      r.radius = 12 + (r.maxRadius - 12) * (1 - (1 - progress) * (1 - progress));
    }
  }

  public getShakeOffset(): { x: number; y: number } {
    if (this.shakeTimer <= 0 || this.shakeMagnitude <= 0) {
      return { x: 0, y: 0 };
    }
    const angle = this.rand() * Math.PI * 2;
    const mag = this.shakeMagnitude * Math.min(1, this.shakeTimer / 0.12);
    return {
      x: Math.cos(angle) * mag,
      y: Math.sin(angle) * mag,
    };
  }
}
