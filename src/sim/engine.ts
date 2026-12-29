import { ARENA_BOUNDS, getMapForRound } from './maps';
import {
  castCircleWalls,
  reflectVelocity,
  resolvePlayerWallCollisions,
  sweptCircleCircle,
} from './physics';
import type { Bullet, GameState, Player, PlayerInput } from './types';

export const FIXED_DT = 1 / 60;
export const MAX_ACCUMULATOR = 0.1;

export const BASE_HP = 100;
export const PLAYER_RADIUS = 20;
export const PLAYER_MOVE_SPEED = 320;
export const PLAYER_ACCEL = 2600;
export const PLAYER_FRICTION = 14;

export const DASH_COOLDOWN = 1.8;
export const DASH_DURATION = 0.14;
export const PARRY_WINDOW = 0.11;
export const DASH_SPEED = 940;

export const BASE_BULLET_RADIUS = 6;
export const BASE_BULLET_SPEED = 620;
export const BASE_RELOAD_TIME = 0.55;
export const BASE_MAX_BOUNCES = 3;
export const MAX_ACTIVE_BULLETS = 28;

export const ROUND_OVER_DELAY = 1.4;
export const ROUNDS_TO_WIN = 5;

function createPlayer(id: 0 | 1, x: number, y: number, aimAngle: number, score = 0): Player {
  return {
    id,
    x,
    y,
    vx: 0,
    vy: 0,
    radius: PLAYER_RADIUS,
    aimAngle,
    hp: BASE_HP,
    maxHp: BASE_HP,
    score,
    reloadTimer: 0,
    reloadDuration: BASE_RELOAD_TIME,
    dashCooldown: 0,
    dashCooldownDuration: DASH_COOLDOWN,
    dashTimer: 0,
    parryTimer: 0,
    dashDirX: Math.cos(aimAngle),
    dashDirY: Math.sin(aimAngle),
    alive: true,
  };
}

export function createMatchState(seed = 1337): GameState {
  const map = getMapForRound(1);
  const state: GameState = {
    tick: 0,
    round: 1,
    roundTime: 0,
    phase: 'PLAYING',
    phaseTimer: 0,
    roundWinner: null,
    matchWinner: null,
    roundsToWin: ROUNDS_TO_WIN,
    mapId: map.id,
    mapName: map.name,
    bounds: { ...ARENA_BOUNDS },
    walls: map.walls,
    players: [
      createPlayer(0, map.spawns[0].x, map.spawns[0].y, 0, 0),
      createPlayer(1, map.spawns[1].x, map.spawns[1].y, Math.PI, 0),
    ],
    bullets: [],
    nextBulletId: 1,
    rngState: seed | 0,
    events: [{ type: 'round_start', round: 1, mapName: map.name }],
    prevFire: [false, false],
    prevDash: [false, false],
  };
  return state;
}

function startNextRound(state: GameState): void {
  state.round += 1;
  state.roundTime = 0;
  state.phase = 'PLAYING';
  state.phaseTimer = 0;
  state.roundWinner = null;
  state.bullets = [];

  const map = getMapForRound(state.round);
  state.mapId = map.id;
  state.mapName = map.name;
  state.walls = map.walls;

  const s0 = state.players[0].score;
  const s1 = state.players[1].score;
  state.players[0] = createPlayer(0, map.spawns[0].x, map.spawns[0].y, 0, s0);
  state.players[1] = createPlayer(1, map.spawns[1].x, map.spawns[1].y, Math.PI, s1);
  state.prevFire = [false, false];
  state.prevDash = [false, false];

  state.events.push({ type: 'round_start', round: state.round, mapName: map.name });
}

export function getBulletDamage(bullet: Bullet): number {
  let base = 25;
  if (bullet.bounces === 1) {
    base = 40;
  } else if (bullet.bounces >= 2) {
    base = 60;
  }
  return Math.round(base * bullet.damageMultiplier);
}

function getSpeedMultiplierForBounces(bounces: number): number {
  if (bounces === 0) return 1.0;
  if (bounces === 1) return 1.2;
  return 1.35;
}

function enforceBulletCap(state: GameState): void {
  while (state.bullets.length > MAX_ACTIVE_BULLETS) {
    const oldest = state.bullets.shift();
    if (oldest) {
      state.events.push({
        type: 'bullet_expire',
        x: oldest.x,
        y: oldest.y,
        bounces: oldest.bounces,
      });
    }
  }
}

function updatePlayer(
  state: GameState,
  player: Player,
  input: PlayerInput,
  dt: number,
  firePressed: boolean,
  dashPressed: boolean,
): void {
  if (!player.alive) return;

  player.aimAngle = input.aimAngle;

  if (player.reloadTimer > 0) {
    player.reloadTimer = Math.max(0, player.reloadTimer - dt);
  }
  if (player.dashCooldown > 0) {
    player.dashCooldown = Math.max(0, player.dashCooldown - dt);
  }

  // Normalize movement vector
  let mx = input.moveX;
  let my = input.moveY;
  const mLen = Math.hypot(mx, my);
  if (mLen > 1e-4) {
    mx /= Math.max(1, mLen);
    my /= Math.max(1, mLen);
  } else {
    mx = 0;
    my = 0;
  }

  // Trigger Dash / Parry
  if (dashPressed && player.dashCooldown <= 0 && player.dashTimer <= 0) {
    player.dashCooldown = player.dashCooldownDuration;
    player.dashTimer = DASH_DURATION;
    player.parryTimer = PARRY_WINDOW;
    if (mLen > 1e-4) {
      const nLen = Math.hypot(input.moveX, input.moveY) || 1;
      player.dashDirX = input.moveX / nLen;
      player.dashDirY = input.moveY / nLen;
    } else {
      player.dashDirX = Math.cos(player.aimAngle);
      player.dashDirY = Math.sin(player.aimAngle);
    }
    state.events.push({
      type: 'dash',
      playerId: player.id,
      x: player.x,
      y: player.y,
      angle: Math.atan2(player.dashDirY, player.dashDirX),
    });
  }

  // Movement physics
  if (player.dashTimer > 0) {
    player.dashTimer = Math.max(0, player.dashTimer - dt);
    player.vx = player.dashDirX * DASH_SPEED;
    player.vy = player.dashDirY * DASH_SPEED;
  } else {
    const targetVx = mx * PLAYER_MOVE_SPEED;
    const targetVy = my * PLAYER_MOVE_SPEED;
    const blend = Math.min(1, PLAYER_FRICTION * dt);
    player.vx += (targetVx - player.vx) * blend;
    player.vy += (targetVy - player.vy) * blend;
  }

  if (player.parryTimer > 0) {
    player.parryTimer = Math.max(0, player.parryTimer - dt);
  }

  const nextX = player.x + player.vx * dt;
  const nextY = player.y + player.vy * dt;
  const resolved = resolvePlayerWallCollisions(
    nextX,
    nextY,
    player.radius,
    state.bounds,
    state.walls,
  );
  player.x = resolved.x;
  player.y = resolved.y;

  // Fire weapon (1 active shot base, reloads 0.55s after firing or immediately on bullet expiry)
  const activeOwnedBullets = state.bullets.filter((b) => b.ownerId === player.id).length;
  if (firePressed && player.reloadTimer <= 0 && activeOwnedBullets === 0) {
    const dirX = Math.cos(player.aimAngle);
    const dirY = Math.sin(player.aimAngle);
    const spawnDist = player.radius + BASE_BULLET_RADIUS + 2;
    const spawnX = player.x + dirX * spawnDist;
    const spawnY = player.y + dirY * spawnDist;

    const bullet: Bullet = {
      id: state.nextBulletId++,
      ownerId: player.id,
      x: spawnX,
      y: spawnY,
      vx: dirX * BASE_BULLET_SPEED,
      vy: dirY * BASE_BULLET_SPEED,
      radius: BASE_BULLET_RADIUS,
      bounces: 0,
      maxBounces: BASE_MAX_BOUNCES,
      baseDamage: 25,
      damageMultiplier: 1,
      parried: false,
      age: 0,
    };

    state.bullets.push(bullet);
    enforceBulletCap(state);
    player.reloadTimer = player.reloadDuration;

    state.events.push({
      type: 'shoot',
      playerId: player.id,
      x: spawnX,
      y: spawnY,
      angle: player.aimAngle,
    });
  }
}

function applyDamageToPlayer(
  state: GameState,
  target: Player,
  attackerId: 0 | 1,
  damage: number,
  bullet: Bullet,
  selfDamage: boolean,
): void {
  target.hp = Math.max(0, target.hp - damage);
  state.events.push({
    type: 'hit',
    targetId: target.id,
    attackerId,
    x: bullet.x,
    y: bullet.y,
    damage,
    bounces: bullet.bounces,
    parried: bullet.parried,
    selfDamage,
  });

  if (target.hp <= 0 && target.alive) {
    target.alive = false;
    const winnerId: 0 | 1 = target.id === 0 ? 1 : 0;
    state.events.push({
      type: 'ko',
      victimId: target.id,
      killerId: winnerId,
      x: target.x,
      y: target.y,
    });

    if (state.phase === 'PLAYING') {
      state.players[winnerId].score += 1;
      state.roundWinner = winnerId;
      state.events.push({
        type: 'round_end',
        winnerId,
        round: state.round,
      });

      if (state.players[winnerId].score >= state.roundsToWin) {
        state.phase = 'MATCH_OVER';
        state.matchWinner = winnerId;
        state.events.push({ type: 'match_end', winnerId });
      } else {
        state.phase = 'ROUND_OVER';
        state.phaseTimer = ROUND_OVER_DELAY;
      }
    }
  }
}

function stepBullets(state: GameState, dt: number): void {
  const survivingBullets: Bullet[] = [];
  const ownerExpired = new Set<0 | 1>();

  for (const b of state.bullets) {
    b.age += dt;
    let remainingDt = dt;
    let alive = true;

    // Up to 4 sub-steps per tick for exact corner/multi-wall ricochets
    for (let sub = 0; sub < 4 && remainingDt > 1e-6 && alive; sub++) {
      const dx = b.vx * remainingDt;
      const dy = b.vy * remainingDt;

      // 1. Check earliest wall hit
      const wallHit = castCircleWalls(
        b.x,
        b.y,
        dx,
        dy,
        b.radius,
        state.bounds,
        state.walls,
      );

      // 2. Check earliest player hit
      let bestPlayerT: number | null = null;
      let hitPlayer: Player | null = null;
      for (const p of state.players) {
        if (!p.alive) continue;
        // Self-damage rule: own bullet cannot hurt self before 1st bounce
        if (p.id === b.ownerId && b.bounces === 0) continue;

        const t = sweptCircleCircle(
          b.x,
          b.y,
          dx,
          dy,
          b.radius,
          p.x,
          p.y,
          p.vx * remainingDt,
          p.vy * remainingDt,
          p.radius,
        );
        if (t !== null && (bestPlayerT === null || t < bestPlayerT)) {
          bestPlayerT = t;
          hitPlayer = p;
        }
      }

      // Compare wall hit vs player hit
      const wallT = wallHit ? wallHit.t : Infinity;
      const playerT = bestPlayerT !== null ? bestPlayerT : Infinity;

      if (playerT <= wallT && hitPlayer !== null && bestPlayerT !== null) {
        b.x += dx * bestPlayerT;
        b.y += dy * bestPlayerT;

        // Check if target is in Parry window (enemy bullets only)
        if (hitPlayer.parryTimer > 0 && hitPlayer.id !== b.ownerId) {
          // Parry-Reflected Shot: resets bounce count to 1, boosts speed by 1.45x, +50% DMG
          b.ownerId = hitPlayer.id;
          b.bounces = 1;
          b.parried = true;
          b.damageMultiplier *= 1.5;

          const currentSpeed = Math.hypot(b.vx, b.vy) || BASE_BULLET_SPEED;
          const newSpeed = Math.max(currentSpeed, BASE_BULLET_SPEED) * 1.45;
          const rdx = Math.cos(hitPlayer.aimAngle);
          const rdy = Math.sin(hitPlayer.aimAngle);
          b.vx = rdx * newSpeed;
          b.vy = rdy * newSpeed;

          // Push outside parrier radius along aim vector
          const safeDist = hitPlayer.radius + b.radius + 4;
          b.x = hitPlayer.x + rdx * safeDist;
          b.y = hitPlayer.y + rdy * safeDist;

          state.events.push({
            type: 'parry',
            playerId: hitPlayer.id,
            x: hitPlayer.x,
            y: hitPlayer.y,
            bulletId: b.id,
          });

          remainingDt *= 1 - bestPlayerT;
          continue;
        }

        // Deal damage
        const selfDamage = hitPlayer.id === b.ownerId;
        let dmg = getBulletDamage(b);
        if (selfDamage) {
          dmg = Math.round(dmg * 0.75);
        }
        applyDamageToPlayer(state, hitPlayer, b.ownerId, dmg, b, selfDamage);
        ownerExpired.add(b.ownerId);
        alive = false;
        break;
      } else if (wallHit) {
        b.x = wallHit.x + wallHit.nx * 0.5;
        b.y = wallHit.y + wallHit.ny * 0.5;

        if (b.bounces >= b.maxBounces) {
          state.events.push({
            type: 'bullet_expire',
            x: b.x,
            y: b.y,
            bounces: b.bounces,
          });
          ownerExpired.add(b.ownerId);
          alive = false;
          break;
        }

        const prevBounces = b.bounces;
        b.bounces += 1;

        const reflected = reflectVelocity(b.vx, b.vy, wallHit.nx, wallHit.ny);
        const oldSpeed = Math.hypot(reflected.x, reflected.y) || BASE_BULLET_SPEED;
        const targetBaseSpeed = BASE_BULLET_SPEED * getSpeedMultiplierForBounces(b.bounces);
        const newSpeed = Math.max(oldSpeed, targetBaseSpeed);
        const dirX = reflected.x / oldSpeed;
        const dirY = reflected.y / oldSpeed;
        b.vx = dirX * newSpeed;
        b.vy = dirY * newSpeed;

        state.events.push({
          type: 'bounce',
          x: b.x,
          y: b.y,
          bounces: b.bounces,
          becameOvercharged: prevBounces === 0 && b.bounces === 1,
          becameSupercharged: prevBounces === 1 && b.bounces === 2,
        });

        remainingDt *= 1 - wallHit.t;
      } else {
        // No collision in remainingDt
        b.x += dx;
        b.y += dy;
        remainingDt = 0;
      }
    }

    if (alive) {
      survivingBullets.push(b);
    }
  }

  state.bullets = survivingBullets;

  // Immediate reload on bullet expiry if player has no other active bullets
  for (const ownerId of ownerExpired) {
    const hasRemaining = state.bullets.some((b) => b.ownerId === ownerId);
    if (!hasRemaining) {
      state.players[ownerId].reloadTimer = 0;
    }
  }
}

export function stepSimulation(
  state: GameState,
  inputs: [PlayerInput, PlayerInput],
  dt: number = FIXED_DT,
): void {
  state.events = [];
  state.tick += 1;

  if (state.phase === 'MATCH_OVER') {
    return;
  }

  if (state.phase === 'ROUND_OVER') {
    state.phaseTimer -= dt;
    if (state.phaseTimer <= 0) {
      startNextRound(state);
    }
    return;
  }

  state.roundTime += dt;

  // Edge-triggered fire/dash or held fire/dash (support both crisp press & hold-to-fire)
  for (let i = 0; i < 2; i++) {
    const idx = i as 0 | 1;
    const firePressed = inputs[idx].fire;
    const dashPressed = inputs[idx].dash && !state.prevDash[idx];
    updatePlayer(state, state.players[idx], inputs[idx], dt, firePressed, dashPressed);
    state.prevFire[idx] = inputs[idx].fire;
    state.prevDash[idx] = inputs[idx].dash;
  }

  stepBullets(state, dt);
}
