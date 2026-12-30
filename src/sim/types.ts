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
  /** Optional convex polygon vertices for angled walls / diamonds */
  polygon?: Vec2[];
  /** Outer arena boundary or corner wedge that PHANTOM WALL cannot pass through */
  isOuterBoundary?: boolean;
  destructible?: boolean;
  hp?: number;
  maxHp?: number;
}

export interface Bumper {
  id: string;
  x: number;
  y: number;
  radius: number;
  hitFlashTimer?: number;
}

export interface Decoy {
  id: number;
  ownerId: 0 | 1;
  x: number;
  y: number;
  radius: number;
  hp: number;
  maxHp: number;
  age: number;
}

export interface ArenaBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export type CardTag = 'OFFENSE' | 'PHYSICS' | 'DEFENSE' | 'MOBILITY';
export type CardRarity = 'COMMON' | 'UNCOMMON' | 'RARE' | 'MYTHIC';

export type CardId =
  | 'mitosis'
  | 'backfire'
  | 'scatter'
  | 'heavy_slug'
  | 'overclock'
  | 'phantom_wall'
  | 'magnetic_arc'
  | 'ricochet_plus'
  | 'vampiric'
  | 'aegis_plating'
  | 'glass_cannon'
  | 'second_wind'
  | 'parry_master'
  | 'phase_blink'
  | 'decoy_shell'
  | 'needle_rail'
  | 'pinball_fever'
  | 'boomerang'
  | 'ghost_round'
  | 'gravity_well'
  | 'sniper_rig'
  | 'cluster_bomb'
  | 'overdrive'
  | 'anchor_hull'
  | 'magnet_parry'
  | 'phase_shift'
  | 'mirror_decoy'
  | 'blink_parry'
  | 'shock_mine'
  | 'bumper_pulse'
  | 'plasma_wake'
  | 'portal_wall'
  | 'gamblers_chamber'
  | 'vampiric_ricochet'
  | 'twin_barrel'
  | 'blood_oath'
  | 'chrono_parry';

export interface CardDef {
  id: CardId;
  name: string;
  tag: CardTag;
  rarity: CardRarity;
  starterUnlocked: boolean;
  description: string;
  maxStacks: number;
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
  cards: Partial<Record<CardId, number>>;
  secondWindUsed: boolean;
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
  bonusDamage: number;
  damageMultiplier: number;
  parried: boolean;
  age: number;
  phantomWallPending: boolean;
  hasSplit: boolean;
  isBackfire?: boolean;
}

export type GamePhase = 'PLAYING' | 'ROUND_KO' | 'ROUND_OVER' | 'DRAFT' | 'MATCH_OVER';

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
  | { type: 'heal'; playerId: 0 | 1; x: number; y: number; amount: number }
  | { type: 'second_wind'; playerId: 0 | 1; x: number; y: number }
  | { type: 'dash'; playerId: 0 | 1; x: number; y: number; angle: number }
  | { type: 'parry'; playerId: 0 | 1; x: number; y: number; bulletId: number }
  | { type: 'pillar_break'; x: number; y: number; wallId: string }
  | { type: 'bumper_hit'; x: number; y: number }
  | { type: 'decoy_explode'; x: number; y: number; ownerId: 0 | 1 }
  | { type: 'ko'; victimId: 0 | 1; killerId: 0 | 1; x: number; y: number; impactAngle: number }
  | { type: 'bullet_expire'; x: number; y: number; bounces: number }
  | { type: 'card_pick'; playerId: 0 | 1; cardId: CardId }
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
  bumpers: Bumper[];
  decoys: Decoy[];
  players: [Player, Player];
  bullets: Bullet[];
  nextBulletId: number;
  nextDecoyId: number;
  rngState: number;
  events: SimEvent[];
  prevFire: [boolean, boolean];
  prevDash: [boolean, boolean];
  suddenDeathInset: number;
  suddenDeathDamageTick: [number, number];
  draftPlayerId: 0 | 1 | null;
  draftChoices: CardId[];
  draftTimer: number;
  matchPointBonusGranted: boolean;
  unlockedPools?: [CardId[], CardId[]];
}

export interface AimPreview {
  p1: Vec2;
  p2: Vec2;
  hasBounce: boolean;
  p3: Vec2;
}
