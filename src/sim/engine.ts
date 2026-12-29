import {
  applyCardToPlayer,
  computePlayerMaxHp,
  getCardStacks,
  rollDraftChoices,
  rollSingleBonusCard,
} from './cards';
import { createInitialChaosState, stepChaos } from './chaos';
import { ARENA_BOUNDS, getMapForRound } from './maps';
import {
  castCircleWalls,
  reflectVelocity,
  resolvePlayerWallCollisions,
  sweptCircleCircle,
} from './physics';
import type { Bullet, Decoy, GameState, Player, PlayerInput } from './types';

export const FIXED_DT = 1 / 60;
export const MAX_ACCUMULATOR = 0.1;

export const BASE_HP = 100;
export const PLAYER_RADIUS = 20;
export const PLAYER_MOVE_SPEED = 320;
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
export const DRAFT_DURATION = 6.0;
export const ROUNDS_TO_WIN = 5;

function createPlayer(
  id: 0 | 1,
  x: number,
  y: number,
  aimAngle: number,
  score = 0,
  cards: Player['cards'] = {},
): Player {
  const player: Player = {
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
    cards: { ...cards },
    secondWindUsed: false,
  };
  player.maxHp = computePlayerMaxHp(player);
  player.hp = player.maxHp;
  const heavyStacks = getCardStacks(player, 'heavy_slug');
  player.reloadDuration = BASE_RELOAD_TIME * Math.pow(1.25, heavyStacks);
  return player;
}

export function createMatchState(seed = 1337): GameState {
  const { map, nextRngState } = getMapForRound(1, null, seed | 0);
  return {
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
    bumpers: map.bumpers,
    boostGates: map.boostGates,
    decoys: [],
    players: [
      createPlayer(0, map.spawns[0].x, map.spawns[0].y, 0, 0),
      createPlayer(1, map.spawns[1].x, map.spawns[1].y, Math.PI, 0),
    ],
    bullets: [],
    nextBulletId: 1,
    nextDecoyId: 1,
    rngState: nextRngState,
    events: [{ type: 'round_start', round: 1, mapName: map.name }],
    prevFire: [false, false],
    prevDash: [false, false],
    chaos: createInitialChaosState(),
    draftPlayerId: null,
    draftChoices: [],
    draftTimer: 0,
    matchPointBonusGranted: false,
  };
}

function startNextRound(state: GameState): void {
  state.round += 1;
  state.roundTime = 0;
  state.phase = 'PLAYING';
  state.phaseTimer = 0;
  state.roundWinner = null;
  state.draftPlayerId = null;
  state.draftChoices = [];
  state.draftTimer = 0;
  state.bullets = [];
  state.decoys = [];
  state.chaos = createInitialChaosState();

  const { map, nextRngState } = getMapForRound(state.round, state.mapId, state.rngState);
  state.rngState = nextRngState;
  state.mapId = map.id;
  state.mapName = map.name;
  state.walls = map.walls;
  state.bumpers = map.bumpers;
  state.boostGates = map.boostGates;

  const p0 = state.players[0];
  const p1 = state.players[1];
  state.players[0] = createPlayer(0, map.spawns[0].x, map.spawns[0].y, 0, p0.score, p0.cards);
  state.players[1] = createPlayer(1, map.spawns[1].x, map.spawns[1].y, Math.PI, p1.score, p1.cards);
  state.prevFire = [false, false];
  state.prevDash = [false, false];

  state.events.push({ type: 'round_start', round: state.round, mapName: map.name });
}

export function getBulletDamage(bullet: Bullet): number {
  let bounceBonus = 0;
  if (bullet.bounces === 1) {
    bounceBonus = 15; // 25 -> 40
  } else if (bullet.bounces >= 2) {
    bounceBonus = 35; // 25 -> 60
  }
  const raw = (bullet.baseDamage + bounceBonus + bullet.bonusDamage) * bullet.damageMultiplier;
  return Math.max(1, Math.round(raw));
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

function spawnBullet(
  state: GameState,
  player: Player,
  angle: number,
  damageScale = 1.0,
): void {
  const heavyStacks = getCardStacks(player, 'heavy_slug');
  const ricochetStacks = getCardStacks(player, 'ricochet_plus');
  const glassStacks = getCardStacks(player, 'glass_cannon');
  const phantomStacks = getCardStacks(player, 'phantom_wall');

  const baseRadius = BASE_BULLET_RADIUS * (1 + 0.35 * heavyStacks);
  const radius = state.chaos.activeEvent === 'mega_calibre' ? baseRadius * 2.2 : baseRadius;
  const speed = BASE_BULLET_SPEED * (1 + 0.15 * ricochetStacks);
  const baseDamage = 25 + 15 * heavyStacks;
  const damageMultiplier = damageScale * (1 + 0.5 * glassStacks);

  const dirX = Math.cos(angle);
  const dirY = Math.sin(angle);
  const spawnDist = player.radius + radius + 2;
  const spawnX = player.x + dirX * spawnDist;
  const spawnY = player.y + dirY * spawnDist;

  const bullet: Bullet = {
    id: state.nextBulletId++,
    ownerId: player.id,
    x: spawnX,
    y: spawnY,
    vx: dirX * speed,
    vy: dirY * speed,
    radius,
    baseRadius,
    bounces: 0,
    maxBounces: BASE_MAX_BOUNCES + ricochetStacks * 3,
    baseDamage,
    bonusDamage: 0,
    damageMultiplier,
    parried: false,
    age: 0,
    phantomWallPending: phantomStacks > 0,
    hasSplit: false,
    boostedGateIds: [],
  };

  state.bullets.push(bullet);
  enforceBulletCap(state);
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

  const overdriveMult = state.chaos.activeEvent === 'overdrive' ? 2.0 : 1.0;
  if (player.reloadTimer > 0) {
    player.reloadTimer = Math.max(0, player.reloadTimer - dt * overdriveMult);
  }
  if (player.dashCooldown > 0) {
    player.dashCooldown = Math.max(0, player.dashCooldown - dt * overdriveMult);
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
    const parryStacks = getCardStacks(player, 'parry_master');
    const decoyStacks = getCardStacks(player, 'decoy_shell');
    const phaseBlink = getCardStacks(player, 'phase_blink') > 0;

    player.dashCooldown = player.dashCooldownDuration;
    player.dashTimer = DASH_DURATION;
    player.parryTimer = PARRY_WINDOW * (1 + parryStacks);

    if (mLen > 1e-4) {
      const nLen = Math.hypot(input.moveX, input.moveY) || 1;
      player.dashDirX = input.moveX / nLen;
      player.dashDirY = input.moveY / nLen;
    } else {
      player.dashDirX = Math.cos(player.aimAngle);
      player.dashDirY = Math.sin(player.aimAngle);
    }

    // DECOY SHELL: drop a 30-HP decoy at dash origin
    if (decoyStacks > 0) {
      const decoy: Decoy = {
        id: state.nextDecoyId++,
        ownerId: player.id,
        x: player.x,
        y: player.y,
        radius: 16,
        hp: 30,
        maxHp: 30,
        age: 0,
      };
      state.decoys.push(decoy);
      const ownedDecoys = state.decoys.filter((d) => d.ownerId === player.id);
      if (ownedDecoys.length > decoyStacks * 2) {
        const oldest = ownedDecoys[0];
        state.decoys = state.decoys.filter((d) => d.id !== oldest.id);
      }
    }

    // PHASE BLINK: instant teleport through interior walls
    if (phaseBlink) {
      const blinkDist = DASH_SPEED * DASH_DURATION;
      const targetX = player.x + player.dashDirX * blinkDist;
      const targetY = player.y + player.dashDirY * blinkDist;
      const resolved = resolvePlayerWallCollisions(
        targetX,
        targetY,
        player.radius,
        state.bounds,
        state.walls,
      );
      player.x = resolved.x;
      player.y = resolved.y;
      player.dashTimer = 0.04;
    }

    state.events.push({
      type: 'dash',
      playerId: player.id,
      x: player.x,
      y: player.y,
      angle: Math.atan2(player.dashDirY, player.dashDirX),
    });
  }

  // Movement physics (BLACK ICE drops friction by 80%)
  const friction =
    state.chaos.activeEvent === 'black_ice' ? PLAYER_FRICTION * 0.2 : PLAYER_FRICTION;

  if (player.dashTimer > 0) {
    player.dashTimer = Math.max(0, player.dashTimer - dt);
    player.vx = player.dashDirX * DASH_SPEED;
    player.vy = player.dashDirY * DASH_SPEED;
  } else {
    const targetVx = mx * PLAYER_MOVE_SPEED;
    const targetVy = my * PLAYER_MOVE_SPEED;
    const blend = Math.min(1, friction * dt);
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

  // Fire weapon (1 active shot base, reloads 0.55s*heavy after firing or immediately on bullet expiry)
  const activeOwnedBullets = state.bullets.filter((b) => b.ownerId === player.id).length;
  if (firePressed && player.reloadTimer <= 0 && activeOwnedBullets === 0) {
    const scatterStacks = getCardStacks(player, 'scatter');
    const backfireStacks = getCardStacks(player, 'backfire');
    const scatterDamageScale = Math.pow(0.75, scatterStacks);

    // Primary + SCATTER fan (+2 bullets per stack at ±12°)
    spawnBullet(state, player, player.aimAngle, scatterDamageScale);
    for (let s = 1; s <= scatterStacks; s++) {
      const offset = 12 * s * (Math.PI / 180);
      spawnBullet(state, player, player.aimAngle - offset, scatterDamageScale);
      spawnBullet(state, player, player.aimAngle + offset, scatterDamageScale);
    }

    // BACKFIRE: extra shot(s) directly behind
    if (backfireStacks >= 1) {
      spawnBullet(state, player, player.aimAngle + Math.PI, scatterDamageScale);
    }
    if (backfireStacks >= 2) {
      spawnBullet(state, player, player.aimAngle + Math.PI + 0.14, scatterDamageScale);
    }

    player.reloadTimer = player.reloadDuration;

    const dirX = Math.cos(player.aimAngle);
    const dirY = Math.sin(player.aimAngle);
    state.events.push({
      type: 'shoot',
      playerId: player.id,
      x: player.x + dirX * (player.radius + 8),
      y: player.y + dirY * (player.radius + 8),
      angle: player.aimAngle,
    });
  }
}

function applyDamageToPlayer(
  state: GameState,
  target: Player,
  attackerId: 0 | 1,
  damage: number,
  hitX: number,
  hitY: number,
  bounces: number,
  parried: boolean,
  selfDamage: boolean,
): void {
  const prevHp = target.hp;
  let newHp = prevHp - damage;

  // SECOND WIND: once per round, survive fatal hit at 15 HP + shockwave
  if (newHp <= 0 && getCardStacks(target, 'second_wind') > 0 && !target.secondWindUsed) {
    target.secondWindUsed = true;
    target.hp = 15;
    state.events.push({
      type: 'second_wind',
      playerId: target.id,
      x: target.x,
      y: target.y,
    });
    // Shockwave pushes nearby bullets outward
    for (const b of state.bullets) {
      const dx = b.x - target.x;
      const dy = b.y - target.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 180 && dist > 1e-3) {
        const speed = Math.hypot(b.vx, b.vy) || BASE_BULLET_SPEED;
        b.vx = (dx / dist) * speed;
        b.vy = (dy / dist) * speed;
      }
    }
    return;
  }

  target.hp = Math.max(0, newHp);
  state.events.push({
    type: 'hit',
    targetId: target.id,
    attackerId,
    x: hitX,
    y: hitY,
    damage,
    bounces,
    parried,
    selfDamage,
  });

  // VAMPIRIC: heal attacker for 30% * stacks of bullet damage dealt (not on self-damage)
  if (!selfDamage && attackerId !== target.id && damage > 0) {
    const attacker = state.players[attackerId];
    const vampStacks = getCardStacks(attacker, 'vampiric');
    if (vampStacks > 0 && attacker.alive) {
      const heal = Math.max(1, Math.round(damage * 0.3 * vampStacks));
      attacker.hp = Math.min(attacker.maxHp, attacker.hp + heal);
      state.events.push({
        type: 'heal',
        playerId: attacker.id,
        x: attacker.x,
        y: attacker.y,
        amount: heal,
      });
    }
  }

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
  const newlySpawnedBullets: Bullet[] = [];
  const ownerExpired = new Set<0 | 1>();

  const megaActive = state.chaos.activeEvent === 'mega_calibre';

  for (const b of state.bullets) {
    b.age += dt;
    b.radius = megaActive ? b.baseRadius * 2.2 : b.baseRadius;

    // MAGNETIC ARC: gently home toward opponent after 1st bounce
    if (b.bounces >= 1) {
      const owner = state.players[b.ownerId];
      const magStacks = getCardStacks(owner, 'magnetic_arc');
      if (magStacks > 0) {
        const opponent = state.players[b.ownerId === 0 ? 1 : 0];
        if (opponent.alive) {
          const desiredAngle = Math.atan2(opponent.y - b.y, opponent.x - b.x);
          const curAngle = Math.atan2(b.vy, b.vx);
          let diff = desiredAngle - curAngle;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          const maxTurn = 1.9 * magStacks * dt;
          const turn = Math.max(-maxTurn, Math.min(maxTurn, diff));
          const speed = Math.hypot(b.vx, b.vy);
          const nextAngle = curAngle + turn;
          b.vx = Math.cos(nextAngle) * speed;
          b.vy = Math.sin(nextAngle) * speed;
        }
      }
    }

    let remainingDt = dt;
    let alive = true;
    let skipWallId: string | null = null;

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
        skipWallId,
      );

      // 2. Check earliest bumper hit
      let bestBumperT: number | null = null;
      let hitBumperIdx = -1;
      for (let i = 0; i < state.bumpers.length; i++) {
        const bmp = state.bumpers[i];
        const t = sweptCircleCircle(b.x, b.y, dx, dy, b.radius, bmp.x, bmp.y, 0, 0, bmp.radius);
        if (t !== null && (bestBumperT === null || t < bestBumperT)) {
          bestBumperT = t;
          hitBumperIdx = i;
        }
      }

      // 3. Check earliest decoy hit
      let bestDecoyT: number | null = null;
      let hitDecoyIdx = -1;
      for (let i = 0; i < state.decoys.length; i++) {
        const dec = state.decoys[i];
        if (dec.ownerId === b.ownerId && b.age < 0.12) continue;
        const t = sweptCircleCircle(b.x, b.y, dx, dy, b.radius, dec.x, dec.y, 0, 0, dec.radius);
        if (t !== null && (bestDecoyT === null || t < bestDecoyT)) {
          bestDecoyT = t;
          hitDecoyIdx = i;
        }
      }

      // 4. Check earliest player hit
      let bestPlayerT: number | null = null;
      let hitPlayer: Player | null = null;
      for (const p of state.players) {
        if (!p.alive) continue;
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

      const wallT = wallHit ? wallHit.t : Infinity;
      const bumperT = bestBumperT !== null ? bestBumperT : Infinity;
      const decoyT = bestDecoyT !== null ? bestDecoyT : Infinity;
      const playerT = bestPlayerT !== null ? bestPlayerT : Infinity;
      const minT = Math.min(wallT, bumperT, decoyT, playerT);

      if (minT === Infinity) {
        b.x += dx;
        b.y += dy;
        remainingDt = 0;
        break;
      }

      if (playerT === minT && hitPlayer !== null && bestPlayerT !== null) {
        b.x += dx * bestPlayerT;
        b.y += dy * bestPlayerT;

        if (hitPlayer.parryTimer > 0 && hitPlayer.id !== b.ownerId) {
          const parryStacks = getCardStacks(hitPlayer, 'parry_master');
          b.ownerId = hitPlayer.id;
          b.bounces = 1;
          b.parried = true;
          b.damageMultiplier *= parryStacks > 0 ? 1 + parryStacks : 1.5;

          const currentSpeed = Math.hypot(b.vx, b.vy) || BASE_BULLET_SPEED;
          const newSpeed = Math.max(currentSpeed, BASE_BULLET_SPEED) * 1.45;
          const rdx = Math.cos(hitPlayer.aimAngle);
          const rdy = Math.sin(hitPlayer.aimAngle);
          b.vx = rdx * newSpeed;
          b.vy = rdy * newSpeed;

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

        const selfDamage = hitPlayer.id === b.ownerId;
        let dmg = getBulletDamage(b);
        if (selfDamage) {
          dmg = Math.round(dmg * 0.75);
        }
        applyDamageToPlayer(state, hitPlayer, b.ownerId, dmg, b.x, b.y, b.bounces, b.parried, selfDamage);
        ownerExpired.add(b.ownerId);
        alive = false;
        break;
      } else if (decoyT === minT && hitDecoyIdx >= 0 && bestDecoyT !== null) {
        b.x += dx * bestDecoyT;
        b.y += dy * bestDecoyT;
        const decoy = state.decoys[hitDecoyIdx];
        const dmg = getBulletDamage(b);
        decoy.hp -= dmg;
        ownerExpired.add(b.ownerId);
        alive = false;

        if (decoy.hp <= 0) {
          state.decoys.splice(hitDecoyIdx, 1);
          state.events.push({
            type: 'decoy_explode',
            x: decoy.x,
            y: decoy.y,
            ownerId: decoy.ownerId,
          });
          // Explodes for 20 DMG to opponent within 115px
          const opp = state.players[decoy.ownerId === 0 ? 1 : 0];
          if (opp.alive && Math.hypot(opp.x - decoy.x, opp.y - decoy.y) <= 115 + opp.radius) {
            applyDamageToPlayer(state, opp, decoy.ownerId, 20, opp.x, opp.y, 1, false, false);
          }
        }
        break;
      } else if (bumperT === minT && hitBumperIdx >= 0 && bestBumperT !== null) {
        b.x += dx * bestBumperT;
        b.y += dy * bestBumperT;
        const bmp = state.bumpers[hitBumperIdx];
        bmp.hitFlashTimer = 0.16;

        let nx = b.x - bmp.x;
        let ny = b.y - bmp.y;
        const nLen = Math.hypot(nx, ny) || 1;
        nx /= nLen;
        ny /= nLen;

        const reflected = reflectVelocity(b.vx, b.vy, nx, ny);
        const oldSpeed = Math.hypot(reflected.x, reflected.y) || BASE_BULLET_SPEED;
        const newSpeed = Math.min(1800, oldSpeed * 1.35);
        b.vx = (reflected.x / oldSpeed) * newSpeed;
        b.vy = (reflected.y / oldSpeed) * newSpeed;
        b.bonusDamage += 10;
        b.x = bmp.x + nx * (bmp.radius + b.radius + 1);
        b.y = bmp.y + ny * (bmp.radius + b.radius + 1);

        state.events.push({ type: 'bumper_hit', x: b.x, y: b.y });
        remainingDt *= 1 - bestBumperT;
        continue;
      } else if (wallHit) {
        // PHANTOM WALL: pass straight through the 1st interior wall touched
        const isInteriorWall = wallHit.wallId !== null && !wallHit.wallId.startsWith('bound_');
        if (b.phantomWallPending && isInteriorWall) {
          b.phantomWallPending = false;
          skipWallId = wallHit.wallId;
          b.x = wallHit.x + (dx * 0.01);
          b.y = wallHit.y + (dy * 0.01);
          remainingDt *= 1 - wallHit.t;
          continue;
        }

        b.x = wallHit.x + wallHit.nx * 0.5;
        b.y = wallHit.y + wallHit.ny * 0.5;

        // Check destructible walls (CRACKED PILLARS)
        if (wallHit.wallId) {
          const wIdx = state.walls.findIndex((w) => w.id === wallHit.wallId);
          if (wIdx >= 0 && state.walls[wIdx].destructible && state.walls[wIdx].hp !== undefined) {
            const pillar = state.walls[wIdx];
            const pillarDmg = b.bounces >= 1 ? 50 : 25;
            pillar.hp = Math.max(0, (pillar.hp ?? 50) - pillarDmg);
            if (pillar.hp <= 0) {
              const cx = pillar.x + pillar.w / 2;
              const cy = pillar.y + pillar.h / 2;
              state.walls.splice(wIdx, 1);
              state.events.push({ type: 'pillar_break', x: cx, y: cy, wallId: pillar.id });
            }
          }
        }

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

        const owner = state.players[b.ownerId];
        const overclockStacks = getCardStacks(owner, 'overclock');
        const ricochetStacks = getCardStacks(owner, 'ricochet_plus');

        const reflected = reflectVelocity(b.vx, b.vy, wallHit.nx, wallHit.ny);
        const oldSpeed = Math.hypot(reflected.x, reflected.y) || BASE_BULLET_SPEED;
        const baseTarget =
          BASE_BULLET_SPEED *
          (1 + 0.15 * ricochetStacks) *
          getSpeedMultiplierForBounces(b.bounces);
        const overclockSpeed = oldSpeed * (1 + 0.25 * overclockStacks);
        const newSpeed = Math.min(1800, Math.max(baseTarget, overclockSpeed));

        const dirX = reflected.x / oldSpeed;
        const dirY = reflected.y / oldSpeed;
        b.vx = dirX * newSpeed;
        b.vy = dirY * newSpeed;

        if (overclockStacks > 0) {
          b.bonusDamage += 10 * overclockStacks;
        }

        state.events.push({
          type: 'bounce',
          x: b.x,
          y: b.y,
          bounces: b.bounces,
          becameOvercharged: prevBounces === 0 && b.bounces === 1,
          becameSupercharged: prevBounces === 1 && b.bounces === 2,
        });

        // MITOSIS: split into 2 shots (±18°) on 1st bounce (70% dmg each)
        const mitosisStacks = getCardStacks(owner, 'mitosis');
        if (mitosisStacks > 0 && !b.hasSplit && (b.bounces === 1 || (mitosisStacks >= 2 && b.bounces === 2))) {
          b.hasSplit = true;
          const baseAngle = Math.atan2(b.vy, b.vx);
          const splitOffset = 18 * (Math.PI / 180);

          b.damageMultiplier *= 0.7;
          b.vx = Math.cos(baseAngle - splitOffset) * newSpeed;
          b.vy = Math.sin(baseAngle - splitOffset) * newSpeed;

          const clone: Bullet = {
            ...b,
            id: state.nextBulletId++,
            vx: Math.cos(baseAngle + splitOffset) * newSpeed,
            vy: Math.sin(baseAngle + splitOffset) * newSpeed,
            boostedGateIds: [...b.boostedGateIds],
          };
          newlySpawnedBullets.push(clone);
        }

        remainingDt *= 1 - wallHit.t;
      }
    }

    // Check BOOST GATES pass-through
    if (alive && state.boostGates.length > 0) {
      for (const gate of state.boostGates) {
        if (b.boostedGateIds.includes(gate.id)) continue;
        if (
          b.x + b.radius >= gate.x &&
          b.x - b.radius <= gate.x + gate.w &&
          b.y + b.radius >= gate.y &&
          b.y - b.radius <= gate.y + gate.h
        ) {
          b.boostedGateIds.push(gate.id);
          b.bounces = Math.max(1, b.bounces);
          b.vx *= 1.4;
          b.vy *= 1.4;
          state.events.push({ type: 'boost_gate', x: b.x, y: b.y });
        }
      }
    }

    if (alive) {
      survivingBullets.push(b);
    }
  }

  for (const nb of newlySpawnedBullets) {
    survivingBullets.push(nb);
  }
  state.bullets = survivingBullets;
  enforceBulletCap(state);

  for (const ownerId of ownerExpired) {
    const hasRemaining = state.bullets.some((b) => b.ownerId === ownerId);
    if (!hasRemaining) {
      state.players[ownerId].reloadTimer = 0;
    }
  }
}

function stepRoundOverTransition(state: GameState, dt: number): void {
  state.phaseTimer -= dt;
  if (state.phaseTimer > 0) return;

  // Match Point Twist (4-4 tie): grant both players 1 random bonus card
  if (
    state.players[0].score === 4 &&
    state.players[1].score === 4 &&
    !state.matchPointBonusGranted
  ) {
    state.matchPointBonusGranted = true;
    for (const p of state.players) {
      const { cardId, nextRngState } = rollSingleBonusCard(p, state.rngState);
      state.rngState = nextRngState;
      if (cardId) {
        applyCardToPlayer(p, cardId);
        state.events.push({ type: 'card_pick', playerId: p.id, cardId });
      }
    }
  }

  // Enter 6-second Snap Draft for the round loser
  const loserId: 0 | 1 = state.roundWinner === 0 ? 1 : 0;
  const { choices, nextRngState } = rollDraftChoices(state.players[loserId], state.rngState, 3);
  state.rngState = nextRngState;

  if (choices.length === 0) {
    startNextRound(state);
    return;
  }

  state.phase = 'DRAFT';
  state.draftPlayerId = loserId;
  state.draftChoices = choices;
  state.draftTimer = DRAFT_DURATION;
}

function stepDraftPhase(
  state: GameState,
  inputs: [PlayerInput, PlayerInput],
  dt: number,
): void {
  if (state.draftPlayerId === null) {
    startNextRound(state);
    return;
  }

  state.draftTimer -= dt;
  const pickIdx = inputs[state.draftPlayerId].cardPickIndex;

  let chosenIndex = -1;
  if (pickIdx >= 0 && pickIdx < state.draftChoices.length) {
    chosenIndex = pickIdx;
  } else if (state.draftTimer <= 0) {
    // Auto-pick card #1 on timeout
    chosenIndex = 0;
  }

  if (chosenIndex >= 0) {
    const cardId = state.draftChoices[chosenIndex];
    applyCardToPlayer(state.players[state.draftPlayerId], cardId);
    state.events.push({
      type: 'card_pick',
      playerId: state.draftPlayerId,
      cardId,
    });
    startNextRound(state);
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
    stepRoundOverTransition(state, dt);
    return;
  }

  if (state.phase === 'DRAFT') {
    stepDraftPhase(state, inputs, dt);
    return;
  }

  state.roundTime += dt;

  // Update bumper flash timers
  for (const bmp of state.bumpers) {
    if (bmp.hitFlashTimer && bmp.hitFlashTimer > 0) {
      bmp.hitFlashTimer = Math.max(0, bmp.hitFlashTimer - dt);
    }
  }

  // Age decoys
  for (const d of state.decoys) {
    d.age += dt;
  }

  for (let i = 0; i < 2; i++) {
    const idx = i as 0 | 1;
    const firePressed = inputs[idx].fire;
    const dashPressed = inputs[idx].dash && !state.prevDash[idx];
    updatePlayer(state, state.players[idx], inputs[idx], dt, firePressed, dashPressed);
    state.prevFire[idx] = inputs[idx].fire;
    state.prevDash[idx] = inputs[idx].dash;
  }

  stepChaos(state, dt);

  // SHRINKING RING hazard damage (15 DMG/sec outside safe zone)
  if (state.chaos.activeEvent === 'shrinking_ring' && state.chaos.ringInset > 0) {
    const inset = state.chaos.ringInset;
    const minX = state.bounds.minX + inset;
    const maxX = state.bounds.maxX - inset;
    const minY = state.bounds.minY + inset;
    const maxY = state.bounds.maxY - inset;

    for (const p of state.players) {
      if (!p.alive) continue;
      const outside = p.x < minX || p.x > maxX || p.y < minY || p.y > maxY;
      if (outside) {
        state.chaos.ringDamageTick[p.id] += dt;
        if (state.chaos.ringDamageTick[p.id] >= 0.2) {
          state.chaos.ringDamageTick[p.id] -= 0.2;
          const oppId: 0 | 1 = p.id === 0 ? 1 : 0;
          applyDamageToPlayer(state, p, oppId, 3, p.x, p.y, 0, false, false);
        }
      } else {
        state.chaos.ringDamageTick[p.id] = 0;
      }
    }
  }

  stepBullets(state, dt);
}
