import type { CardId, GamePhase, PlayerInput, SimEvent } from '../sim/types';

export interface NetCosmeticLoadout {
  skin: string;
  trail: string;
  killFx: string;
  parryFx: string;
}

export interface NetPlayerMeta {
  slot: 0 | 1;
  name: string;
  loadout: NetCosmeticLoadout;
  connected: boolean;
}

export interface NetPlayerSnapshot {
  id: 0 | 1;
  x: number;
  y: number;
  vx: number;
  vy: number;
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
  alive: boolean;
  cards: Partial<Record<CardId, number>>;
}

export interface NetBulletSnapshot {
  id: number;
  ownerId: 0 | 1;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  bounces: number;
  parried: boolean;
}

export interface NetWallHpSnapshot {
  id: string;
  hp: number;
}

export interface NetDecoySnapshot {
  id: number;
  ownerId: 0 | 1;
  x: number;
  y: number;
  radius: number;
  hp: number;
  maxHp: number;
}

export interface NetRoomSnapshot {
  tick: number;
  round: number;
  roundTime: number;
  phase: GamePhase;
  phaseTimer: number;
  roundWinner: 0 | 1 | null;
  matchWinner: 0 | 1 | null;
  mapId: string;
  suddenDeathInset: number;
  draftPlayerId: 0 | 1 | null;
  draftChoices: CardId[];
  draftTimer: number;
  players: [NetPlayerSnapshot, NetPlayerSnapshot];
  bullets: NetBulletSnapshot[];
  destructibleHps: NetWallHpSnapshot[];
  decoys: NetDecoySnapshot[];
  lastProcessedSeq?: [number, number];
}

export type ClientToDuelMessage =
  | { type: 'join'; name: string; loadout: NetCosmeticLoadout; unlockedCards?: CardId[] }
  | { type: 'update_name'; name: string }
  | { type: 'input'; input: PlayerInput; seq?: number }
  | { type: 'ping'; t: number }
  | { type: 'rematch' };

export type DuelToClientMessage =
  | {
      type: 'welcome';
      slot: 0 | 1;
      roomId: string;
      players: [NetPlayerMeta | null, NetPlayerMeta | null];
      waiting: boolean;
    }
  | {
      type: 'roster';
      players: [NetPlayerMeta | null, NetPlayerMeta | null];
      waiting: boolean;
    }
  | {
      type: 'match_start';
      seed: number;
      snapshot: NetRoomSnapshot;
      players: [NetPlayerMeta, NetPlayerMeta];
    }
  | {
      type: 'snapshot';
      snapshot: NetRoomSnapshot;
      events: SimEvent[];
    }
  | {
      type: 'pong';
      t: number;
    }
  | {
      type: 'opponent_disconnected';
      graceSeconds: number;
    }
  | {
      type: 'opponent_reconnected';
    }
  | {
      type: 'opponent_forfeit';
      winnerSlot: 0 | 1;
    }
  | {
      type: 'room_full';
    };

export type MatchmakerToClientMessage =
  | { type: 'queued' }
  | { type: 'matched'; roomId: string }
  | { type: 'backfill_bot' };
