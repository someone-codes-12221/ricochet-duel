import { castCircleWalls, reflectVelocity } from '../sim/physics';
import { mulberry32Next } from '../sim/rng';
import type { CardId, GameState, PlayerInput } from '../sim/types';

export type BotTier = 'ROOKIE' | 'SHARP' | 'TRICKSHOT';

interface TierConfig {
  reactionDelay: number;
  aimJitter: number;
  parryChance: number;
  bankSamples: number;
  preferBank: boolean;
}

const TIER_CONFIGS: Record<BotTier, TierConfig> = {
  ROOKIE: {
    reactionDelay: 0.25,
    aimJitter: 0.17,
    parryChance: 0.25,
    bankSamples: 10,
    preferBank: false,
  },
  SHARP: {
    reactionDelay: 0.18,
    aimJitter: 0.065,
    parryChance: 0.62,
    bankSamples: 16,
    preferBank: false,
  },
  TRICKSHOT: {
    reactionDelay: 0.14,
    aimJitter: 0.022,
    parryChance: 0.9,
    bankSamples: 24,
    preferBank: true,
  },
};

const CARD_PRIORITY: Record<CardId, number> = {
  mitosis: 10,
  overclock: 9.5,
  ricochet_plus: 9,
  parry_master: 8.5,
  vampiric: 8.2,
  aegis_plating: 8.0,
  scatter: 7.8,
  second_wind: 7.5,
  magnetic_arc: 7.2,
  heavy_slug: 6.8,
  phase_blink: 6.5,
  phantom_wall: 6.2,
  decoy_shell: 5.8,
  backfire: 5.5,
  glass_cannon: 5.0,
};

function pointToSegmentDist(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): { dist: number; t: number } {
  const abx = bx - ax;
  const aby = by - ay;
  const lenSq = abx * abx + aby * aby;
  if (lenSq <= 1e-6) {
    return { dist: Math.hypot(px - ax, py - ay), t: 0 };
  }
  const t = Math.max(0, Math.min(1, ((px - ax) * abx + (py - ay) * aby) / lenSq));
  const cx = ax + abx * t;
  const cy = ay + aby * t;
  return { dist: Math.hypot(px - cx, py - cy), t };
}

export class SmartBot {
  private tier: BotTier;
  private rngState: number;
  private reactionTimer = 0;
  private strafeTimer = 0;
  private strafeSign = 1;
  private draftWaitTimer = 0;

  private cachedAimAngle = Math.PI;
  private cachedWantsFire = false;

  constructor(tier: BotTier = 'SHARP', seed = 4242) {
    this.tier = tier;
    this.rngState = seed | 0;
  }

  public getTier(): BotTier {
    return this.tier;
  }

  public setTier(tier: BotTier): void {
    this.tier = tier;
  }

  public resetForRound(): void {
    this.reactionTimer = 0;
    this.strafeTimer = 0;
    this.draftWaitTimer = 0;
    this.cachedWantsFire = false;
  }

  private rand(): number {
    const res = mulberry32Next(this.rngState);
    this.rngState = res.nextState;
    return res.value;
  }

  public decideInput(state: GameState, botId: 0 | 1, dt: number): PlayerInput {
    const bot = state.players[botId];
    const opp = state.players[botId === 0 ? 1 : 0];
    const cfg = TIER_CONFIGS[this.tier];

    // 1. Handle Bot Card Draft after a 1.2s beat
    if (state.phase === 'DRAFT' && state.draftPlayerId === botId) {
      this.draftWaitTimer += dt;
      if (this.draftWaitTimer >= 1.2 && state.draftChoices.length > 0) {
        let bestIdx = 0;
        let bestScore = -1;
        for (let i = 0; i < state.draftChoices.length; i++) {
          const score = CARD_PRIORITY[state.draftChoices[i]] ?? 5;
          if (score > bestScore) {
            bestScore = score;
            bestIdx = i;
          }
        }
        this.draftWaitTimer = 0;
        return {
          moveX: 0,
          moveY: 0,
          aimAngle: this.cachedAimAngle,
          fire: false,
          dash: false,
          cardPickIndex: bestIdx,
        };
      }
      return {
        moveX: 0,
        moveY: 0,
        aimAngle: this.cachedAimAngle,
        fire: false,
        dash: false,
        cardPickIndex: -1,
      };
    }

    this.draftWaitTimer = 0;

    if (state.phase !== 'PLAYING' || !bot.alive) {
      return {
        moveX: 0,
        moveY: 0,
        aimAngle: this.cachedAimAngle,
        fire: false,
        dash: false,
        cardPickIndex: -1,
      };
    }

    // 2. Bullet Threat Dodge & Dash-Parry (0.45s projection)
    let dodgeX = 0;
    let dodgeY = 0;
    let wantsDash = false;
    let parryAimAngle: number | null = null;
    let closestThreatTime = Infinity;

    for (const b of state.bullets) {
      if (b.ownerId === botId && b.bounces === 0) continue;

      const projDistX = b.vx * 0.45;
      const projDistY = b.vy * 0.45;
      const hit1 = castCircleWalls(
        b.x,
        b.y,
        projDistX,
        projDistY,
        b.radius,
        state.bounds,
        state.walls,
      );

      let seg1EndX = b.x + projDistX;
      let seg1EndY = b.y + projDistY;
      if (hit1) {
        seg1EndX = hit1.x;
        seg1EndY = hit1.y;
      }

      const d1 = pointToSegmentDist(bot.x, bot.y, b.x, b.y, seg1EndX, seg1EndY);
      let threatDist = d1.dist;
      let threatTime = d1.t * (hit1 ? hit1.t * 0.45 : 0.45);

      if (hit1 && hit1.t < 0.95 && b.bounces < b.maxBounces) {
        const remT = 0.45 * (1 - hit1.t);
        const ref = reflectVelocity(b.vx, b.vy, hit1.nx, hit1.ny);
        const d2 = pointToSegmentDist(
          bot.x,
          bot.y,
          hit1.x,
          hit1.y,
          hit1.x + ref.x * remT,
          hit1.y + ref.y * remT,
        );
        if (d2.dist < threatDist) {
          threatDist = d2.dist;
          threatTime = hit1.t * 0.45 + d2.t * remT;
        }
      }

      const dangerRadius = bot.radius + b.radius + 22;
      if (threatDist <= dangerRadius && threatTime < closestThreatTime) {
        closestThreatTime = threatTime;
        const speed = Math.hypot(b.vx, b.vy) || 1;
        const bxDir = b.vx / speed;
        const byDir = b.vy / speed;
        // Perpendicular strafe direction away from bullet line
        const perpX = -byDir;
        const perpY = bxDir;
        const side = (bot.x - b.x) * perpX + (bot.y - b.y) * perpY >= 0 ? 1 : -1;
        dodgeX = perpX * side;
        dodgeY = perpY * side;

        if (threatTime <= 0.15 && bot.dashCooldown <= 0 && this.rand() < cfg.parryChance) {
          wantsDash = true;
          parryAimAngle = Math.atan2(opp.y - bot.y, opp.x - bot.x);
        }
      }
    }

    // 3. Movement: Sudden Death awareness + combat positioning + wall avoidance
    this.strafeTimer -= dt;
    if (this.strafeTimer <= 0) {
      this.strafeTimer = 1.4 + this.rand() * 1.1;
      this.strafeSign = this.rand() < 0.5 ? -1 : 1;
    }

    let moveX = 0;
    let moveY = 0;

    if (dodgeX !== 0 || dodgeY !== 0) {
      moveX = dodgeX;
      moveY = dodgeY;
    } else {
      const toOppX = opp.x - bot.x;
      const toOppY = opp.y - bot.y;
      const oppDist = Math.hypot(toOppX, toOppY) || 1;
      const nx = toOppX / oppDist;
      const ny = toOppY / oppDist;

      // Maintain optimal mid-range (240..420px) + perpendicular strafe
      let radial = 0;
      if (oppDist > 420) radial = 0.85;
      else if (oppDist < 220) radial = -0.85;

      moveX = nx * radial + -ny * this.strafeSign * 0.75;
      moveY = ny * radial + nx * this.strafeSign * 0.75;
    }

    // Sudden Death inward pull
    if (state.suddenDeathInset > 0) {
      const pad = state.suddenDeathInset + 40;
      const safeMinX = state.bounds.minX + pad;
      const safeMaxX = state.bounds.maxX - pad;
      const safeMinY = state.bounds.minY + pad;
      const safeMaxY = state.bounds.maxY - pad;
      if (bot.x < safeMinX || bot.x > safeMaxX || bot.y < safeMinY || bot.y > safeMaxY) {
        const cx = (state.bounds.minX + state.bounds.maxX) / 2;
        const cy = (state.bounds.minY + state.bounds.maxY) / 2;
        const toCenterAngle = Math.atan2(cy - bot.y, cx - bot.x);
        moveX = Math.cos(toCenterAngle);
        moveY = Math.sin(toCenterAngle);
      }
    }

    // Smooth wall & bumper feeler avoidance
    const mLen = Math.hypot(moveX, moveY);
    if (mLen > 1e-3) {
      const moveAngle = Math.atan2(moveY, moveX);
      const feelerHit = castCircleWalls(
        bot.x,
        bot.y,
        Math.cos(moveAngle) * 44,
        Math.sin(moveAngle) * 44,
        bot.radius + 4,
        state.bounds,
        state.walls,
      );
      if (feelerHit && feelerHit.t < 0.9) {
        // Slide along wall normal
        moveX += feelerHit.nx * 1.3;
        moveY += feelerHit.ny * 1.3;
      }

      for (const bmp of state.bumpers) {
        const bdx = bot.x - bmp.x;
        const bdy = bot.y - bmp.y;
        const bDist = Math.hypot(bdx, bdy);
        if (bDist < bot.radius + bmp.radius + 26 && bDist > 1e-3) {
          moveX += (bdx / bDist) * 1.2;
          moveY += (bdy / bDist) * 1.2;
        }
      }
    }

    const finalLen = Math.hypot(moveX, moveY);
    if (finalLen > 1e-3) {
      moveX /= finalLen;
      moveY /= finalLen;
    }

    // 4. Direct + 1-Bounce Bank Shot Solver (updated on humanized reaction cadence)
    this.reactionTimer -= dt;
    if (this.reactionTimer <= 0) {
      this.reactionTimer = cfg.reactionDelay * (0.85 + this.rand() * 0.3);
      const shot = this.solveBestShot(state, botId, cfg);
      const jitter = (this.rand() * 2 - 1) * cfg.aimJitter;
      this.cachedAimAngle = shot.angle + jitter;
      this.cachedWantsFire = shot.shouldFire;
    }

    const activeBotBullets = state.bullets.filter((b) => b.ownerId === botId).length;
    const canFire = bot.reloadTimer <= 0 && activeBotBullets === 0;
    const fire = canFire && this.cachedWantsFire;

    return {
      moveX,
      moveY,
      aimAngle: parryAimAngle ?? this.cachedAimAngle,
      fire,
      dash: wantsDash,
      cardPickIndex: -1,
    };
  }

  private solveBestShot(
    state: GameState,
    botId: 0 | 1,
    cfg: TierConfig,
  ): { angle: number; shouldFire: boolean } {
    const bot = state.players[botId];
    const opp = state.players[botId === 0 ? 1 : 0];

    const directAngle = Math.atan2(opp.y - bot.y, opp.x - bot.x);
    const directDx = opp.x - bot.x;
    const directDy = opp.y - bot.y;

    const directHit = castCircleWalls(
      bot.x,
      bot.y,
      directDx,
      directDy,
      6,
      state.bounds,
      state.walls,
    );

    const hasDirectLos = !directHit || directHit.t >= 0.96;
    const hitDestructible = Boolean(
      directHit?.wallId && state.walls.find((w) => w.id === directHit.wallId)?.destructible,
    );

    // Sample 1-bounce bank shots
    let bestBankAngle: number | null = null;
    for (let i = 0; i < cfg.bankSamples; i++) {
      const candidate = (i / cfg.bankSamples) * Math.PI * 2;
      const cdx = Math.cos(candidate);
      const cdy = Math.sin(candidate);

      const wall1 = castCircleWalls(
        bot.x,
        bot.y,
        cdx * 1300,
        cdy * 1300,
        6,
        state.bounds,
        state.walls,
      );
      if (!wall1 || wall1.t < 0.04) continue;

      const ref = reflectVelocity(cdx, cdy, wall1.nx, wall1.ny);
      const refLen = Math.hypot(ref.x, ref.y) || 1;
      const rdx = ref.x / refLen;
      const rdy = ref.y / refLen;

      const wall2 = castCircleWalls(
        wall1.x + wall1.nx * 0.5,
        wall1.y + wall1.ny * 0.5,
        rdx * 950,
        rdy * 950,
        6,
        state.bounds,
        state.walls,
      );
      const seg2Len = wall2 ? wall2.t * 950 : 950;
      const d = pointToSegmentDist(
        opp.x,
        opp.y,
        wall1.x,
        wall1.y,
        wall1.x + rdx * seg2Len,
        wall1.y + rdy * seg2Len,
      );

      if (d.dist <= opp.radius + 8) {
        bestBankAngle = candidate;
        break;
      }
    }

    if (cfg.preferBank && bestBankAngle !== null) {
      return { angle: bestBankAngle, shouldFire: true };
    }
    if (hasDirectLos) {
      return { angle: directAngle, shouldFire: true };
    }
    if (bestBankAngle !== null) {
      return { angle: bestBankAngle, shouldFire: true };
    }
    if (hitDestructible) {
      return { angle: directAngle, shouldFire: true };
    }

    return { angle: directAngle, shouldFire: false };
  }
}
