/**
 * Pure simulation types for RICOCHET DUEL.
 * Zero DOM, Canvas, Audio, or browser imports allowed in src/sim/.
 */

export interface Vec2 {
  x: number;
  y: number;
}

export interface PlayerInput {
  moveX: number;
  moveY: number;
  aimAngle: number;
  fire: boolean;
  dash: boolean;
  cardPickIndex: number;
}

export interface Wall {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  destructible?: boolean;
  hp?: number;
  maxHp?: number;
}

export interface ArenaBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export interface Player {
  id: 0 | 1;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  aimAngle: number;
  hp: number;
  maxHp: number;
  score: number;
  reloadTimer: number;
  reloadDuration: number;
  dashCooldown: number;
  dashCooldownDuration: number;
  dashTimer: number;
  parryTimer: number;
  dashDirX: number;
  dashDirY: number;
  alive: boolean;
}

export interface Bullet {
  id: number;
  ownerId: 0 | 1;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  bounces: number;
  maxBounces: number;
  baseDamage: number;
  damageMultiplier: number;
  parried: boolean;
  age: number;
}

export type GamePhase = 'PLAYING' | 'ROUND_OVER' | 'MATCH_OVER';

export type SimEvent =
  | { type: 'shoot'; playerId: 0 | 1; x: number; y: number; angle: number }
  | {
      type: 'bounce';
      x: number;
      y: number;
      bounces: number;
      becameOvercharged: boolean;
      becameSupercharged: boolean;
    }
  | {
      type: 'hit';
      targetId: 0 | 1;
      attackerId: 0 | 1;
      x: number;
      y: number;
      damage: number;
      bounces: number;
      parried: boolean;
      selfDamage: boolean;
    }
  | { type: 'dash'; playerId: 0 | 1; x: number; y: number; angle: number }
  | { type: 'parry'; playerId: 0 | 1; x: number; y: number; bulletId: number }
  | { type: 'ko'; victimId: 0 | 1; killerId: 0 | 1; x: number; y: number }
  | { type: 'bullet_expire'; x: number; y: number; bounces: number }
  | { type: 'round_start'; round: number; mapName: string }
  | { type: 'round_end'; winnerId: 0 | 1; round: number }
  | { type: 'match_end'; winnerId: 0 | 1 };

export interface GameState {
  tick: number;
  round: number;
  roundTime: number;
  phase: GamePhase;
  phaseTimer: number;
  roundWinner: 0 | 1 | null;
  matchWinner: 0 | 1 | null;
  roundsToWin: number;
  mapId: string;
  mapName: string;
  bounds: ArenaBounds;
  walls: Wall[];
  players: [Player, Player];
  bullets: Bullet[];
  nextBulletId: number;
  rngState: number;
  events: SimEvent[];
  prevFire: [boolean, boolean];
  prevDash: [boolean, boolean];
}

export interface AimPreview {
  p1: Vec2;
  p2: Vec2;
  hasBounce: boolean;
  p3: Vec2;
}
