import type { Player, SimEvent } from '../sim/types';
import type { EquippedLoadout } from '../ui/shopState';
import {
  createDeathMorphEffect,
  type DeathMorphEffect,
  type ParryBurstEffect,
  spawnBounceStamp,
  triggerKillFx,
  triggerParryFx,
} from './cosmetics';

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

export interface MuzzleFlash {
  x: number;
  y: number;
  angle: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface DashAfterimage {
  x: number;
  y: number;
  radius: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface TrailPoint {
  x: number;
  y: number;
}

const MAX_PARTICLES = 260;

export class FxManager {
  public particles: Particle[] = [];
  public popups: FloatingPopup[] = [];
  public rings: RingEffect[] = [];
  public muzzleFlashes: MuzzleFlash[] = [];
  public dashAfterimages: DashAfterimage[] = [];
  public deathMorphs: DeathMorphEffect[] = [];
  public parryBursts: ParryBurstEffect[] = [];
  public bulletTrails = new Map<number, TrailPoint[]>();

  // Delayed white damage-drain trail HP per player
  public drainHp: [number, number] = [100, 100];

  // Procedural visual-only animation timers
  public renderTime = 0;
  public recoilTimer: [number, number] = [0, 0];
  public recoilAngle: [number, number] = [0, 0];
  public reloadReadyPulse: [number, number] = [0, 0];
  private prevReloadTimer: [number, number] = [0, 0];
  private afterimageAccum: [number, number] = [0, 0];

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
    this.muzzleFlashes = [];
    this.dashAfterimages = [];
    this.deathMorphs = [];
    this.parryBursts = [];
    this.recoilTimer = [0, 0];
    this.reloadReadyPulse = [0, 0];
    this.prevReloadTimer = [0, 0];
  }

  public addShake(magnitude: number, duration: number): void {
    this.shakeMagnitude = Math.min(5, Math.max(this.shakeMagnitude, magnitude));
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
    baseAngle?: number,
    spread?: number,
  ): void {
    let spawned = 0;
    for (let i = 0; i < this.particles.length && spawned < count; i++) {
      const p = this.particles[i];
      if (!p.active) {
        const angle =
          baseAngle !== undefined && spread !== undefined
            ? baseAngle + (this.rand() - 0.5) * spread
            : this.rand() * Math.PI * 2;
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

  public handleSimEvents(
    events: SimEvent[],
    playerHps: [number, number],
    loadouts?: [EquippedLoadout, EquippedLoadout],
  ): void {
    for (const ev of events) {
      switch (ev.type) {
        case 'round_start': {
          this.resetForRound(playerHps[0], playerHps[1]);
          break;
        }
        case 'shoot': {
          const color = ev.playerId === 0 ? '#00E5FF' : '#FF2E63';
          // Recoil kickback (~110ms) + flat muzzle flash (60ms) + 3-4 directional sparks
          this.recoilTimer[ev.playerId] = 0.11;
          this.recoilAngle[ev.playerId] = ev.angle;
          this.muzzleFlashes.push({
            x: ev.x,
            y: ev.y,
            angle: ev.angle,
            color: '#FFFFFF',
            life: 0.06,
            maxLife: 0.06,
          });
          this.spawnParticles(ev.x, ev.y, 4, color, 140, 290, 2.5, 4.5, 0.16, ev.angle, 0.7);
          this.addShake(1.6, 0.07);
          break;
        }
        case 'bounce': {
          const color = ev.bounces >= 1 ? '#FFB800' : '#F3F4F8';
          this.spawnParticles(ev.x, ev.y, 8 + ev.bounces * 2, color, 100, 280, 2.5, 4.5, 0.22);
          spawnBounceStamp(this, loadouts?.[0].trail ?? 'trail_clean', ev.x, ev.y, ev.bounces, color);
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
          this.spawnParticles(ev.x, ev.y, isHeavy ? 16 : 10, color, 140, 400, 3, 5.5, 0.3);

          const suffix = ev.bounces >= 2 ? '!!' : ev.bounces === 1 ? '!' : '';
          const label = `-${ev.damage}${suffix}`;
          const textColor = ev.selfDamage
            ? '#FF3B30'
            : ev.bounces >= 1
              ? '#FFB800'
              : '#FFFFFF';
          this.spawnPopup(ev.x, ev.y - 26, label, textColor, isHeavy ? 1.25 : 1.0, 0.8);

          // Very slight, crisp screen shake
          this.addShake(isHeavy ? 3.5 : 1.8, isHeavy ? 0.11 : 0.08);

          if (ev.bounces >= 1) {
            this.hitstopTimer = Math.max(this.hitstopTimer, 0.04);
          }
          break;
        }
        case 'heal': {
          this.spawnPopup(ev.x, ev.y - 30, `+${ev.amount}`, '#2EE59D', 0.95, 0.7);
          break;
        }
        case 'second_wind': {
          this.spawnRing(ev.x, ev.y, 140, '#2EE59D', 0.35, 5);
          this.spawnPopup(ev.x, ev.y - 36, 'SECOND WIND!', '#2EE59D', 1.2, 0.95);
          this.addShake(3.5, 0.12);
          break;
        }
        case 'dash': {
          const color = ev.playerId === 0 ? '#00E5FF' : '#FF2E63';
          this.spawnParticles(ev.x, ev.y, 6, color, 60, 170, 2, 4, 0.18);
          break;
        }
        case 'parry': {
          this.hitstopTimer = Math.max(this.hitstopTimer, 0.09);
          this.invertFrames = 2;
          this.addShake(3.8, 0.12);
          triggerParryFx(this, loadouts?.[ev.playerId].parryFx ?? 'parry_white', ev.x, ev.y);
          this.spawnPopup(ev.x, ev.y - 34, 'PARRY!', '#FFE600', 1.35, 0.85);
          break;
        }
        case 'pillar_break': {
          this.spawnParticles(ev.x, ev.y, 20, '#8C96AC', 110, 340, 4, 7, 0.38);
          this.spawnRing(ev.x, ev.y, 56, '#F3F4F8', 0.22, 3);
          this.addShake(2.5, 0.1);
          break;
        }
        case 'bumper_hit': {
          this.spawnParticles(ev.x, ev.y, 10, '#FFE600', 130, 320, 2.5, 4.5, 0.22);
          this.spawnRing(ev.x, ev.y, 44, '#FFE600', 0.2, 3);
          break;
        }
        case 'decoy_explode': {
          this.spawnRing(ev.x, ev.y, 115, '#FF3B30', 0.28, 4);
          this.spawnParticles(ev.x, ev.y, 22, '#FFB800', 150, 420, 3, 6, 0.34);
          this.addShake(3.2, 0.11);
          break;
        }
        case 'ko': {
          const victimColor = ev.victimId === 0 ? '#00E5FF' : '#FF2E63';
          this.hitstopTimer = Math.max(this.hitstopTimer, 0.09);
          this.invertFrames = 2;
          this.addShake(4.8, 0.18);
          const killerLoadout = loadouts?.[ev.killerId];
          const victimLoadout = loadouts?.[ev.victimId];
          const killFxId = killerLoadout?.killFx ?? 'kill_shard';
          const victimSkinId = victimLoadout?.skin ?? 'skin_default';
          this.deathMorphs.push(
            createDeathMorphEffect(
              ev.x,
              ev.y,
              20,
              victimColor,
              victimSkinId,
              killFxId,
              ev.impactAngle,
            ),
          );
          triggerKillFx(this, killFxId, ev.x, ev.y, victimColor);
          this.spawnPopup(ev.x, ev.y - 36, 'KO!', '#FFFFFF', 1.5, 1.0);
          break;
        }
        case 'bullet_expire': {
          const color = ev.bounces >= 1 ? '#FFB800' : '#F3F4F8';
          this.spawnParticles(ev.x, ev.y, 5, color, 60, 160, 2, 3.5, 0.16);
          break;
        }
        default:
          break;
      }
    }
  }

  public update(dt: number, players: [Player, Player]): void {
    this.renderTime += dt;

    for (let i = 0; i < 2; i++) {
      const p = players[i];
      // Delayed white damage-drain trail
      if (this.drainHp[i] > p.hp) {
        this.drainHp[i] = Math.max(p.hp, this.drainHp[i] - 55 * dt);
      } else {
        this.drainHp[i] = p.hp;
      }

      if (this.recoilTimer[i] > 0) {
        this.recoilTimer[i] = Math.max(0, this.recoilTimer[i] - dt);
      }
      if (this.reloadReadyPulse[i] > 0) {
        this.reloadReadyPulse[i] = Math.max(0, this.reloadReadyPulse[i] - dt);
      }
      if (this.prevReloadTimer[i] > 0 && p.reloadTimer <= 0) {
        this.reloadReadyPulse[i] = 0.22;
      }
      this.prevReloadTimer[i] = p.reloadTimer;

      // Dash afterimages
      if (p.alive && p.dashTimer > 0) {
        this.afterimageAccum[i] += dt;
        if (this.afterimageAccum[i] >= 0.032) {
          this.afterimageAccum[i] = 0;
          this.dashAfterimages.push({
            x: p.x,
            y: p.y,
            radius: p.radius,
            color: p.id === 0 ? '#00E5FF' : '#FF2E63',
            life: 0.16,
            maxLife: 0.16,
          });
        }
      } else {
        this.afterimageAccum[i] = 0.032;
      }
    }

    // Tight exponential decay on screen shake
    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      this.shakeMagnitude *= Math.exp(-18 * dt);
      if (this.shakeTimer <= 0) {
        this.shakeMagnitude = 0;
      }
    }

    for (let i = this.muzzleFlashes.length - 1; i >= 0; i--) {
      this.muzzleFlashes[i].life -= dt;
      if (this.muzzleFlashes[i].life <= 0) {
        this.muzzleFlashes.splice(i, 1);
      }
    }

    for (let i = this.dashAfterimages.length - 1; i >= 0; i--) {
      this.dashAfterimages[i].life -= dt;
      if (this.dashAfterimages[i].life <= 0) {
        this.dashAfterimages.splice(i, 1);
      }
    }

    for (let i = this.deathMorphs.length - 1; i >= 0; i--) {
      this.deathMorphs[i].age += dt;
      if (this.deathMorphs[i].age >= this.deathMorphs[i].duration) {
        this.deathMorphs.splice(i, 1);
      }
    }

    for (let i = this.parryBursts.length - 1; i >= 0; i--) {
      this.parryBursts[i].age += dt;
      if (this.parryBursts[i].age >= this.parryBursts[i].duration) {
        this.parryBursts.splice(i, 1);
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
    if (this.shakeTimer <= 0 || this.shakeMagnitude <= 0.05) {
      return { x: 0, y: 0 };
    }
    const angle = this.rand() * Math.PI * 2;
    return {
      x: Math.cos(angle) * this.shakeMagnitude,
      y: Math.sin(angle) * this.shakeMagnitude,
    };
  }
}
