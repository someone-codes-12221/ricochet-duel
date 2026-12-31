import { type Connection, Server } from 'partyserver';
import { CARD_MAP, STARTER_CARD_IDS } from '../../src/sim/cards';
import type { CardId } from '../../src/sim/types';
import type {
  ClientToDuelMessage,
  DuelToClientMessage,
  NetCosmeticLoadout,
  NetPlayerMeta,
  NetRoomSnapshot,
} from '../../src/net/protocol';
import { createMatchState, FIXED_DT, stepSimulation } from '../../src/sim/engine';
import type { GameState, PlayerInput, SimEvent } from '../../src/sim/types';

const DEFAULT_LOADOUT: NetCosmeticLoadout = {
  skin: 'skin_default',
  trail: 'trail_clean',
  killFx: 'kill_shard',
  parryFx: 'parry_white',
};

const EMPTY_INPUT: PlayerInput = {
  moveX: 0,
  moveY: 0,
  aimAngle: 0,
  fire: false,
  dash: false,
  cardPickIndex: -1,
};

const DISCONNECT_GRACE_MS = 4000;
const TICK_MS = 1000 / 60;
const SNAPSHOT_EVERY_N_TICKS = 2; // 60Hz / 2 = 30Hz snapshots

const r1 = (n: number): number => Math.round(n * 10) / 10;
const r2 = (n: number): number => Math.round(n * 100) / 100;

function sanitizeServerName(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw
    .replace(/[\u0000-\u001F\u007F<>]/g, '')
    .replace(/[^A-Za-z0-9 _\-.]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 16)
    .toUpperCase();
  return cleaned.length >= 2 ? cleaned : fallback;
}

interface SlotState {
  meta: NetPlayerMeta;
  connId: string | null;
  input: PlayerInput;
  pendingFire: boolean;
  pendingDash: boolean;
  pendingCardPick: number;
  lastSeq: number;
  unlockedCards: CardId[];
  rematchReady: boolean;
  disconnectTimer: ReturnType<typeof setTimeout> | null;
}

export class DuelRoom extends Server {
  private slots: [SlotState | null, SlotState | null] = [null, null];
  private connToSlot = new Map<string, 0 | 1>();
  private gameState: GameState | null = null;
  private matchSeed = 1337;
  private tickTimer: ReturnType<typeof setInterval> | null = null;
  private pendingEvents: SimEvent[] = [];
  private lastTickMs = 0;
  private accumulatorSec = 0;

  private sendTo(conn: Connection, msg: DuelToClientMessage): void {
    try {
      conn.send(JSON.stringify(msg));
    } catch {
      // Ignore closed sockets
    }
  }

  private broadcastMsg(msg: DuelToClientMessage): void {
    const raw = JSON.stringify(msg);
    for (const conn of this.getConnections()) {
      try {
        conn.send(raw);
      } catch {
        // Ignore closed sockets
      }
    }
  }

  private buildRoster(): [NetPlayerMeta | null, NetPlayerMeta | null] {
    return [this.slots[0]?.meta ?? null, this.slots[1]?.meta ?? null];
  }

  private buildSnapshot(state: GameState): NetRoomSnapshot {
    return {
      tick: state.tick,
      round: state.round,
      roundTime: r2(state.roundTime),
      phase: state.phase,
      phaseTimer: r2(state.phaseTimer),
      roundWinner: state.roundWinner,
      matchWinner: state.matchWinner,
      mapId: state.mapId,
      suddenDeathInset: r1(state.suddenDeathInset),
      draftPlayerId: state.draftPlayerId,
      draftChoices: state.draftChoices,
      draftTimer: r2(state.draftTimer),
      lastProcessedSeq: [this.slots[0]?.lastSeq ?? 0, this.slots[1]?.lastSeq ?? 0],
      players: [
        {
          id: 0,
          x: r1(state.players[0].x),
          y: r1(state.players[0].y),
          vx: r1(state.players[0].vx),
          vy: r1(state.players[0].vy),
          aimAngle: r2(state.players[0].aimAngle),
          hp: state.players[0].hp,
          maxHp: state.players[0].maxHp,
          score: state.players[0].score,
          reloadTimer: r2(state.players[0].reloadTimer),
          reloadDuration: r2(state.players[0].reloadDuration),
          dashCooldown: r2(state.players[0].dashCooldown),
          dashCooldownDuration: r2(state.players[0].dashCooldownDuration),
          dashTimer: r2(state.players[0].dashTimer),
          parryTimer: r2(state.players[0].parryTimer),
          alive: state.players[0].alive,
          cards: state.players[0].cards,
        },
        {
          id: 1,
          x: r1(state.players[1].x),
          y: r1(state.players[1].y),
          vx: r1(state.players[1].vx),
          vy: r1(state.players[1].vy),
          aimAngle: r2(state.players[1].aimAngle),
          hp: state.players[1].hp,
          maxHp: state.players[1].maxHp,
          score: state.players[1].score,
          reloadTimer: r2(state.players[1].reloadTimer),
          reloadDuration: r2(state.players[1].reloadDuration),
          dashCooldown: r2(state.players[1].dashCooldown),
          dashCooldownDuration: r2(state.players[1].dashCooldownDuration),
          dashTimer: r2(state.players[1].dashTimer),
          parryTimer: r2(state.players[1].parryTimer),
          alive: state.players[1].alive,
          cards: state.players[1].cards,
        },
      ],
      bullets: state.bullets.map((b) => ({
        id: b.id,
        ownerId: b.ownerId,
        x: r1(b.x),
        y: r1(b.y),
        vx: r1(b.vx),
        vy: r1(b.vy),
        radius: r1(b.radius),
        bounces: b.bounces,
        parried: b.parried,
      })),
      destructibleHps: state.walls
        .filter((w) => w.destructible)
        .map((w) => ({ id: w.id, hp: w.hp ?? 0 })),
      decoys: state.decoys.map((d) => ({
        id: d.id,
        ownerId: d.ownerId,
        x: r1(d.x),
        y: r1(d.y),
        radius: r1(d.radius),
        hp: d.hp,
        maxHp: d.maxHp,
      })),
    };
  }

  private stopLoop(): void {
    if (this.tickTimer !== null) {
      clearInterval(this.tickTimer);
      this.tickTimer = null;
    }
  }

  private startMatch(): void {
    const s0 = this.slots[0];
    const s1 = this.slots[1];
    if (!s0 || !s1) return;

    s0.rematchReady = false;
    s1.rematchReady = false;
    s0.input = { ...EMPTY_INPUT, aimAngle: 0 };
    s1.input = { ...EMPTY_INPUT, aimAngle: Math.PI };
    s0.pendingFire = false;
    s1.pendingFire = false;
    s0.pendingDash = false;
    s1.pendingDash = false;
    s0.pendingCardPick = -1;
    s1.pendingCardPick = -1;

    this.matchSeed = (Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) | 0;
    this.gameState = createMatchState(this.matchSeed);
    this.gameState.unlockedPools = [s0.unlockedCards, s1.unlockedCards];
    this.pendingEvents = [];

    this.broadcastMsg({
      type: 'match_start',
      seed: this.matchSeed,
      snapshot: this.buildSnapshot(this.gameState),
      players: [s0.meta, s1.meta],
    });

    this.stopLoop();
    this.lastTickMs = Date.now();
    this.accumulatorSec = 0;
    this.tickTimer = setInterval(() => this.stepTick(), TICK_MS);
  }

  private stepTick(): void {
    const state = this.gameState;
    const s0 = this.slots[0];
    const s1 = this.slots[1];
    if (!state || !s0 || !s1) {
      this.stopLoop();
      return;
    }

    if (state.phase === 'MATCH_OVER') {
      this.stopLoop();
      return;
    }

    const nowMs = Date.now();
    const elapsedSec = Math.min(0.1, Math.max(0, (nowMs - this.lastTickMs) / 1000));
    this.lastTickMs = nowMs;
    this.accumulatorSec += elapsedSec;

    if (this.accumulatorSec < FIXED_DT) {
      return;
    }

    let stepped = false;
    while (this.accumulatorSec >= FIXED_DT) {
      const i0: PlayerInput = {
        moveX: s0.input.moveX,
        moveY: s0.input.moveY,
        aimAngle: s0.input.aimAngle,
        fire: s0.pendingFire || s0.input.fire,
        dash: s0.pendingDash || s0.input.dash,
        cardPickIndex: s0.pendingCardPick >= 0 ? s0.pendingCardPick : s0.input.cardPickIndex,
      };
      const i1: PlayerInput = {
        moveX: s1.input.moveX,
        moveY: s1.input.moveY,
        aimAngle: s1.input.aimAngle,
        fire: s1.pendingFire || s1.input.fire,
        dash: s1.pendingDash || s1.input.dash,
        cardPickIndex: s1.pendingCardPick >= 0 ? s1.pendingCardPick : s1.input.cardPickIndex,
      };

      s0.pendingFire = false;
      s0.pendingDash = false;
      s0.pendingCardPick = -1;
      s1.pendingFire = false;
      s1.pendingDash = false;
      s1.pendingCardPick = -1;

      stepSimulation(state, [i0, i1], FIXED_DT);
      if (state.events.length > 0) {
        this.pendingEvents.push(...state.events);
      }
      this.accumulatorSec -= FIXED_DT;
      stepped = true;
    }

    if (!stepped) return;

    const hasInstantEvent = this.pendingEvents.some(
      (ev) =>
        ev.type === 'shoot' ||
        ev.type === 'bounce' ||
        ev.type === 'parry' ||
        ev.type === 'hit' ||
        ev.type === 'ko' ||
        ev.type === 'card_pick' ||
        ev.type === 'round_start' ||
        ev.type === 'round_end' ||
        ev.type === 'match_end',
    );

    if (hasInstantEvent || state.tick % SNAPSHOT_EVERY_N_TICKS === 0) {
      const events = this.pendingEvents;
      this.pendingEvents = [];
      this.broadcastMsg({
        type: 'snapshot',
        snapshot: this.buildSnapshot(state),
        events,
      });
    }
  }

  override onConnect(conn: Connection): void {
    // Reconnect check if a slot is disconnected
    let assignedSlot: 0 | 1 | null = null;
    for (const idx of [0, 1] as const) {
      const slot = this.slots[idx];
      if (slot && !slot.meta.connected) {
        assignedSlot = idx;
        slot.connId = conn.id;
        slot.meta.connected = true;
        if (slot.disconnectTimer) {
          clearTimeout(slot.disconnectTimer);
          slot.disconnectTimer = null;
        }
        this.broadcastMsg({ type: 'opponent_reconnected' });
        break;
      }
    }

    if (assignedSlot === null) {
      if (!this.slots[0]) assignedSlot = 0;
      else if (!this.slots[1]) assignedSlot = 1;
    }

    if (assignedSlot === null) {
      this.sendTo(conn, { type: 'room_full' });
      conn.close(4000, 'Room full');
      return;
    }

    this.connToSlot.set(conn.id, assignedSlot);
    if (!this.slots[assignedSlot]) {
      this.slots[assignedSlot] = {
        meta: {
          slot: assignedSlot,
          name: assignedSlot === 0 ? 'PLAYER 1' : 'PLAYER 2',
          loadout: { ...DEFAULT_LOADOUT },
          connected: true,
        },
        connId: conn.id,
        input: { ...EMPTY_INPUT, aimAngle: assignedSlot === 0 ? 0 : Math.PI },
        pendingFire: false,
        pendingDash: false,
        pendingCardPick: -1,
        lastSeq: 0,
        unlockedCards: [...STARTER_CARD_IDS],
        rematchReady: false,
        disconnectTimer: null,
      };
    }

    this.sendTo(conn, {
      type: 'welcome',
      slot: assignedSlot,
      roomId: this.name,
      players: this.buildRoster(),
      waiting: !(this.slots[0] && this.slots[1]),
    });

    this.broadcastMsg({
      type: 'roster',
      players: this.buildRoster(),
      waiting: !(this.slots[0] && this.slots[1]),
    });

    if (this.slots[0] && this.slots[1] && !this.gameState) {
      this.startMatch();
    } else if (this.gameState && this.slots[0] && this.slots[1]) {
      this.sendTo(conn, {
        type: 'match_start',
        seed: this.matchSeed,
        snapshot: this.buildSnapshot(this.gameState),
        players: [this.slots[0].meta, this.slots[1].meta],
      });
    }
  }

  override onMessage(conn: Connection, message: string | ArrayBuffer): void {
    const slotIdx = this.connToSlot.get(conn.id);
    if (slotIdx === undefined) return;
    const slot = this.slots[slotIdx];
    if (!slot) return;

    let parsed: ClientToDuelMessage;
    try {
      const text = typeof message === 'string' ? message : new TextDecoder().decode(message);
      parsed = JSON.parse(text) as ClientToDuelMessage;
    } catch {
      return;
    }

    if (parsed.type === 'join') {
      slot.meta.name = sanitizeServerName(parsed.name, `PLAYER ${slotIdx + 1}`);
      slot.meta.loadout = parsed.loadout ?? { ...DEFAULT_LOADOUT };
      if (Array.isArray(parsed.unlockedCards)) {
        const valid = Array.from(
          new Set(parsed.unlockedCards.filter((id): id is CardId => Boolean(CARD_MAP[id]))),
        );
        slot.unlockedCards =
          valid.length === 20 ? valid : STARTER_CARD_IDS.slice(0, 20);
      } else {
        slot.unlockedCards = STARTER_CARD_IDS.slice(0, 20);
      }
      this.broadcastMsg({
        type: 'roster',
        players: this.buildRoster(),
        waiting: !(this.slots[0] && this.slots[1]),
      });
      return;
    }

    if (parsed.type === 'update_name') {
      slot.meta.name = sanitizeServerName(parsed.name, `PLAYER ${slotIdx + 1}`);
      this.broadcastMsg({
        type: 'roster',
        players: this.buildRoster(),
        waiting: !(this.slots[0] && this.slots[1]),
      });
      return;
    }

    if (parsed.type === 'ping') {
      this.sendTo(conn, { type: 'pong', t: parsed.t });
      return;
    }

    if (parsed.type === 'input') {
      const inp = parsed.input;
      slot.input = inp;
      if (typeof parsed.seq === 'number') {
        slot.lastSeq = parsed.seq;
      }
      if (inp.fire) slot.pendingFire = true;
      if (inp.dash) slot.pendingDash = true;
      if (inp.cardPickIndex >= 0) slot.pendingCardPick = inp.cardPickIndex;
      return;
    }

    if (parsed.type === 'rematch') {
      slot.rematchReady = true;
      if (this.slots[0]?.rematchReady && this.slots[1]?.rematchReady) {
        this.startMatch();
      }
    }
  }

  override onClose(conn: Connection): void {
    const slotIdx = this.connToSlot.get(conn.id);
    this.connToSlot.delete(conn.id);
    if (slotIdx === undefined) return;

    const slot = this.slots[slotIdx];
    if (!slot || slot.connId !== conn.id) return;

    slot.meta.connected = false;
    slot.connId = null;

    const otherIdx: 0 | 1 = slotIdx === 0 ? 1 : 0;
    const other = this.slots[otherIdx];

    if (!other || !other.meta.connected) {
      // Zero players remain — stop timers and reset room cleanly
      this.stopLoop();
      if (slot.disconnectTimer) clearTimeout(slot.disconnectTimer);
      if (other?.disconnectTimer) clearTimeout(other.disconnectTimer);
      this.slots = [null, null];
      this.gameState = null;
      this.pendingEvents = [];
      return;
    }

    if (!this.gameState) {
      this.slots[slotIdx] = null;
      this.broadcastMsg({
        type: 'roster',
        players: this.buildRoster(),
        waiting: true,
      });
      return;
    }

    this.broadcastMsg({
      type: 'opponent_disconnected',
      graceSeconds: DISCONNECT_GRACE_MS / 1000,
    });

    slot.disconnectTimer = setTimeout(() => {
      if (!slot.meta.connected && this.slots[otherIdx]?.meta.connected) {
        this.stopLoop();
        this.broadcastMsg({
          type: 'opponent_forfeit',
          winnerSlot: otherIdx,
        });
        this.slots[slotIdx] = null;
        this.gameState = null;
      }
    }, DISCONNECT_GRACE_MS);
  }

  override onError(conn: Connection): void {
    this.onClose(conn);
  }
}
