import PartySocket from 'partysocket';
import { createMatchState, PLAYER_FRICTION, PLAYER_MOVE_SPEED } from '../sim/engine';
import { ALL_MAPS } from '../sim/maps';
import { resolvePlayerWallCollisions } from '../sim/physics';
import type { GameState, PlayerInput, SimEvent } from '../sim/types';
import type {
  ClientToDuelMessage,
  DuelToClientMessage,
  MatchmakerToClientMessage,
  NetCosmeticLoadout,
  NetPlayerMeta,
  NetRoomSnapshot,
} from './protocol';
import type { Transport, TransportCallbacks } from './transport';

const INPUT_THROTTLE_MS = 50; // 20 Hz max for continuous move/aim
const CONNECT_TIMEOUT_MS = 2500;

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpAngle(a: number, b: number, t: number): number {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

export function getConfiguredPartyHost(): string {
  return (import.meta.env.VITE_PARTY_HOST ?? '').trim();
}

export class PartyTransport implements Transport {
  private host: string;
  private callbacks: TransportCallbacks;
  private socket: PartySocket | null = null;
  private connectTimer: number | null = null;
  private connected = false;
  private matchActive = false;
  private localSlot: 0 | 1 = 0;
  private roomId = '';
  private roster: [NetPlayerMeta | null, NetPlayerMeta | null] = [null, null];

  private baseState: GameState | null = null;
  private prevSnap: NetRoomSnapshot | null = null;
  private currSnap: NetRoomSnapshot | null = null;
  private prevSnapMs = 0;
  private currSnapMs = 0;

  private lastInputSendMs = 0;
  private lastSentMoveX = 0;
  private lastSentMoveY = 0;
  private lastSentAim = 0;

  private inputSeq = 0;
  private rttMs = 45;
  private jitterMs = 8;
  private pingTimer: number | null = null;
  private predX = 0;
  private predY = 0;
  private predVx = 0;
  private predVy = 0;
  private predInitialized = false;
  private lastPredMs = 0;
  private lastLocalInput: PlayerInput = {
    moveX: 0,
    moveY: 0,
    aimAngle: 0,
    fire: false,
    dash: false,
    cardPickIndex: -1,
  };

  constructor(host: string, callbacks: TransportCallbacks) {
    this.host = host;
    this.callbacks = callbacks;
  }

  public getPingMs(): number {
    return Math.round(this.rttMs);
  }

  public connect(
    roomId: string,
    playerName: string,
    loadout: NetCosmeticLoadout,
    unlockedCards?: import('../sim/types').CardId[],
  ): void {
    this.disconnect();
    this.roomId = roomId;

    if (!this.host) {
      this.callbacks.onFallbackToBot?.('OFFLINE — PLAYING VS BOT');
      return;
    }

    const protocol =
      this.host.startsWith('localhost') || this.host.startsWith('127.0.0.1') ? 'ws' : 'wss';

    this.connectTimer = window.setTimeout(() => {
      if (!this.connected) {
        this.disconnect();
        this.callbacks.onFallbackToBot?.('OFFLINE — PLAYING VS BOT');
      }
    }, CONNECT_TIMEOUT_MS);

    try {
      this.socket = new PartySocket({
        host: this.host,
        party: 'duel-room',
        room: roomId,
        protocol,
      });
    } catch {
      if (this.connectTimer !== null) window.clearTimeout(this.connectTimer);
      this.callbacks.onFallbackToBot?.('OFFLINE — PLAYING VS BOT');
      return;
    }

    this.socket.addEventListener('open', () => {
      this.connected = true;
      if (this.connectTimer !== null) {
        window.clearTimeout(this.connectTimer);
        this.connectTimer = null;
      }
      const joinMsg: ClientToDuelMessage = { type: 'join', name: playerName, loadout, unlockedCards };
      this.socket?.send(JSON.stringify(joinMsg));
      if (this.pingTimer !== null) window.clearInterval(this.pingTimer);
      this.pingTimer = window.setInterval(() => {
        if (this.socket && this.connected) {
          try {
            this.socket.send(JSON.stringify({ type: 'ping', t: performance.now() }));
          } catch {
            // Ignore
          }
        }
      }, 2000);
    });

    this.socket.addEventListener('message', (ev) => {
      let msg: DuelToClientMessage;
      try {
        msg = JSON.parse(String(ev.data)) as DuelToClientMessage;
      } catch {
        return;
      }
      this.handleMessage(msg);
    });

    this.socket.addEventListener('error', () => {
      if (!this.connected) {
        this.disconnect();
        this.callbacks.onFallbackToBot?.('OFFLINE — PLAYING VS BOT');
      }
    });

    this.socket.addEventListener('close', () => {
      this.connected = false;
    });
  }

  private handleMessage(msg: DuelToClientMessage): void {
    switch (msg.type) {
      case 'welcome':
        this.localSlot = msg.slot;
        this.roomId = msg.roomId;
        this.roster = msg.players;
        this.callbacks.onWelcome?.(msg.slot, msg.roomId, msg.waiting, msg.players);
        break;
      case 'roster':
        this.roster = msg.players;
        this.callbacks.onRoster?.(msg.waiting, msg.players);
        break;
      case 'match_start':
        this.matchActive = true;
        this.roster = [msg.players[0], msg.players[1]];
        this.baseState = createMatchState(msg.seed);
        this.applySnapshotMetadata(msg.snapshot);
        this.prevSnap = msg.snapshot;
        this.currSnap = msg.snapshot;
        this.prevSnapMs = performance.now();
        this.currSnapMs = this.prevSnapMs;
        this.callbacks.onMatchStart?.(msg.players);
        break;
      case 'snapshot':
        this.pushSnapshot(msg.snapshot);
        if (msg.events.length > 0) {
          this.callbacks.onEvents?.(msg.events as SimEvent[]);
        }
        break;
      case 'pong': {
        const sampleRtt = Math.max(0, performance.now() - msg.t);
        const diff = Math.abs(sampleRtt - this.rttMs);
        this.jitterMs = this.jitterMs * 0.8 + diff * 0.2;
        this.rttMs = this.rttMs * 0.75 + sampleRtt * 0.25;
        break;
      }
      case 'opponent_disconnected':
        this.callbacks.onOpponentDisconnected?.(msg.graceSeconds);
        break;
      case 'opponent_reconnected':
        this.callbacks.onOpponentReconnected?.();
        break;
      case 'opponent_forfeit':
        this.matchActive = false;
        this.callbacks.onOpponentForfeit?.(msg.winnerSlot);
        break;
      case 'room_full':
        this.disconnect();
        this.callbacks.onRoomFull?.();
        break;
    }
  }

  private applySnapshotMetadata(snap: NetRoomSnapshot): void {
    if (!this.baseState) return;
    if (this.baseState.mapId !== snap.mapId) {
      const map = ALL_MAPS.find((m) => m.id === snap.mapId) ?? ALL_MAPS[0];
      this.baseState.mapId = map.id;
      this.baseState.mapName = map.name;
      this.baseState.walls = map.walls.map((w) => ({ ...w }));
      this.baseState.bumpers = map.bumpers.map((b) => ({ ...b }));
    }
    for (const wh of snap.destructibleHps) {
      const wall = this.baseState.walls.find((w) => w.id === wh.id);
      if (wall) wall.hp = wh.hp;
    }
  }

  private pushSnapshot(snap: NetRoomSnapshot): void {
    const now = performance.now();
    this.prevSnap = this.currSnap ?? snap;
    this.prevSnapMs = this.currSnap ? this.currSnapMs : now;
    this.currSnap = snap;
    this.currSnapMs = now;
    this.applySnapshotMetadata(snap);
  }

  public sendInput(input: PlayerInput): void {
    this.lastLocalInput = input;
    if (!this.socket || !this.connected) return;
    const now = performance.now();
    const isDiscrete = input.fire || input.dash || input.cardPickIndex >= 0;
    const movedSignificantly =
      Math.abs(input.moveX - this.lastSentMoveX) > 0.04 ||
      Math.abs(input.moveY - this.lastSentMoveY) > 0.04 ||
      Math.abs(input.aimAngle - this.lastSentAim) > 0.03;

    if (!isDiscrete && (!movedSignificantly || now - this.lastInputSendMs < INPUT_THROTTLE_MS)) {
      return;
    }

    this.lastInputSendMs = now;
    this.lastSentMoveX = input.moveX;
    this.lastSentMoveY = input.moveY;
    this.lastSentAim = input.aimAngle;

    const msg: ClientToDuelMessage = { type: 'input', input, seq: ++this.inputSeq };
    try {
      this.socket.send(JSON.stringify(msg));
    } catch {
      // Ignore send errors
    }
  }

  public sendNameUpdate(name: string): void {
    if (!this.socket || !this.connected) return;
    const msg: ClientToDuelMessage = { type: 'update_name', name };
    this.socket.send(JSON.stringify(msg));
  }

  public requestRematch(): void {
    if (!this.socket || !this.connected) return;
    const msg: ClientToDuelMessage = { type: 'rematch' };
    try {
      this.socket.send(JSON.stringify(msg));
    } catch {
      // Ignore
    }
  }

  public disconnect(): void {
    if (this.connectTimer !== null) {
      window.clearTimeout(this.connectTimer);
      this.connectTimer = null;
    }
    if (this.socket) {
      try {
        this.socket.close();
      } catch {
        // Ignore
      }
      this.socket = null;
    }
    if (this.pingTimer !== null) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
    this.predInitialized = false;
    this.connected = false;
    this.matchActive = false;
    this.baseState = null;
    this.prevSnap = null;
    this.currSnap = null;
  }

  public getLocalSlot(): 0 | 1 {
    return this.localSlot;
  }

  public getRoomId(): string {
    return this.roomId;
  }

  public getRoster(): [NetPlayerMeta | null, NetPlayerMeta | null] {
    return this.roster;
  }

  public isConnected(): boolean {
    return this.connected;
  }

  public isMatchActive(): boolean {
    return this.matchActive;
  }

  public getInterpolatedGameState(localAimAngle: number, nowMs: number): GameState | null {
    if (!this.baseState || !this.currSnap) return null;

    const prev = this.prevSnap ?? this.currSnap;
    const curr = this.currSnap;
    const span = Math.max(16, this.currSnapMs - this.prevSnapMs);
    const adaptiveDelayMs = Math.max(55, Math.min(130, 45 + this.rttMs * 0.35 + this.jitterMs * 1.5));
    const renderAt = nowMs - adaptiveDelayMs;
    const rawT = (renderAt - this.prevSnapMs) / span;
    const t = Math.max(0, Math.min(1, rawT));

    const roundReset = prev.round !== curr.round || prev.mapId !== curr.mapId;
    const s = this.baseState;
    s.tick = curr.tick;
    s.round = curr.round;
    s.roundTime = curr.roundTime;
    s.phase = curr.phase;
    s.phaseTimer = curr.phaseTimer;
    s.roundWinner = curr.roundWinner;
    s.matchWinner = curr.matchWinner;
    s.suddenDeathInset = curr.suddenDeathInset;
    s.draftPlayerId = curr.draftPlayerId;
    s.draftChoices = curr.draftChoices;
    s.draftTimer = curr.draftTimer;

    const predDt = this.lastPredMs > 0 ? Math.min(0.05, Math.max(0, (nowMs - this.lastPredMs) / 1000)) : 0;
    this.lastPredMs = nowMs;

    for (const idx of [0, 1] as const) {
      const pPrev = prev.players[idx];
      const pCurr = curr.players[idx];
      const target = s.players[idx];
      const dist = Math.hypot(pCurr.x - pPrev.x, pCurr.y - pPrev.y);
      const snapPos = roundReset || dist > 120;

      if (idx === this.localSlot && s.phase === 'PLAYING' && pCurr.alive) {
        if (!this.predInitialized || roundReset) {
          this.predX = pCurr.x;
          this.predY = pCurr.y;
          this.predVx = pCurr.vx;
          this.predVy = pCurr.vy;
          this.predInitialized = true;
        } else if (predDt > 0) {
          const inp = this.lastLocalInput;
          const mLen = Math.hypot(inp.moveX, inp.moveY);
          const mx = mLen > 1e-4 ? inp.moveX / mLen : 0;
          const my = mLen > 1e-4 ? inp.moveY / mLen : 0;
          const damp = Math.exp(-PLAYER_FRICTION * predDt);
          this.predVx = this.predVx * damp + mx * PLAYER_MOVE_SPEED * (1 - damp);
          this.predVy = this.predVy * damp + my * PLAYER_MOVE_SPEED * (1 - damp);
          this.predX += this.predVx * predDt;
          this.predY += this.predVy * predDt;

          const resolved = resolvePlayerWallCollisions(
            this.predX,
            this.predY,
            target.radius,
            s.bounds,
            s.walls,
          );
          this.predX = resolved.x;
          this.predY = resolved.y;

          const err = Math.hypot(pCurr.x - this.predX, pCurr.y - this.predY);
          if (err > 18) {
            this.predX = pCurr.x;
            this.predY = pCurr.y;
            this.predVx = pCurr.vx;
            this.predVy = pCurr.vy;
          } else if (err > 0.5) {
            this.predX = lerp(this.predX, pCurr.x, 0.22);
            this.predY = lerp(this.predY, pCurr.y, 0.22);
          }
        }
        target.x = this.predX;
        target.y = this.predY;
        target.vx = this.predVx;
        target.vy = this.predVy;
      } else {
        target.x = snapPos ? pCurr.x : lerp(pPrev.x, pCurr.x, t);
        target.y = snapPos ? pCurr.y : lerp(pPrev.y, pCurr.y, t);
        target.vx = pCurr.vx;
        target.vy = pCurr.vy;
      }
      target.aimAngle =
        idx === this.localSlot ? localAimAngle : lerpAngle(pPrev.aimAngle, pCurr.aimAngle, t);
      target.hp = pCurr.hp;
      target.maxHp = pCurr.maxHp;
      target.score = pCurr.score;
      target.reloadTimer = pCurr.reloadTimer;
      target.reloadDuration = pCurr.reloadDuration;
      target.dashCooldown = pCurr.dashCooldown;
      target.dashCooldownDuration = pCurr.dashCooldownDuration;
      target.dashTimer = pCurr.dashTimer;
      target.parryTimer = pCurr.parryTimer;
      target.alive = pCurr.alive;
      target.cards = pCurr.cards;
    }

    // Interpolate bullets cleanly, snapping on wall bounce or spawn
    const prevBulletMap = new Map(prev.bullets.map((b) => [b.id, b]));
    s.bullets = curr.bullets.map((cb) => {
      const pb = prevBulletMap.get(cb.id);
      const canLerp =
        !roundReset &&
        pb &&
        pb.bounces === cb.bounces &&
        Math.hypot(cb.x - pb.x, cb.y - pb.y) < 120;
      return {
        id: cb.id,
        ownerId: cb.ownerId,
        x: canLerp ? lerp(pb.x, cb.x, t) : cb.x,
        y: canLerp ? lerp(pb.y, cb.y, t) : cb.y,
        vx: cb.vx,
        vy: cb.vy,
        radius: cb.radius,
        bounces: cb.bounces,
        maxBounces: 3,
        baseDamage: 25,
        bonusDamage: 0,
        damageMultiplier: 1,
        parried: cb.parried,
        age: 0,
        phantomWallPending: false,
        hasSplit: false,
      };
    });

    s.decoys = curr.decoys.map((d) => ({
      id: d.id,
      ownerId: d.ownerId,
      x: d.x,
      y: d.y,
      radius: d.radius,
      hp: d.hp,
      maxHp: d.maxHp,
      age: 0,
    }));

    return s;
  }
}

export interface QuickplayHandle {
  cancel: () => void;
}

export function startQuickplaySearch(
  host: string,
  callbacks: {
    onMatched: (roomId: string) => void;
    onBackfillBot: (reason: string) => void;
  },
): QuickplayHandle {
  if (!host) {
    callbacks.onBackfillBot('OFFLINE — PLAYING VS BOT');
    return { cancel: () => {} };
  }

  let closed = false;
  let connected = false;
  const protocol = host.startsWith('localhost') || host.startsWith('127.0.0.1') ? 'ws' : 'wss';

  const socket = new PartySocket({
    host,
    party: 'matchmaker',
    room: 'global',
    protocol,
  });

  const timeout = window.setTimeout(() => {
    if (!connected && !closed) {
      closed = true;
      socket.close();
      callbacks.onBackfillBot('OFFLINE — PLAYING VS BOT');
    }
  }, CONNECT_TIMEOUT_MS);

  socket.addEventListener('open', () => {
    connected = true;
    window.clearTimeout(timeout);
  });

  socket.addEventListener('message', (ev) => {
    if (closed) return;
    let msg: MatchmakerToClientMessage;
    try {
      msg = JSON.parse(String(ev.data)) as MatchmakerToClientMessage;
    } catch {
      return;
    }
    if (msg.type === 'matched') {
      closed = true;
      socket.close();
      callbacks.onMatched(msg.roomId);
    } else if (msg.type === 'backfill_bot') {
      closed = true;
      socket.close();
      callbacks.onBackfillBot('NO HUMAN FOUND — BOT BACKFILL');
    }
  });

  socket.addEventListener('error', () => {
    if (!connected && !closed) {
      closed = true;
      window.clearTimeout(timeout);
      socket.close();
      callbacks.onBackfillBot('OFFLINE — PLAYING VS BOT');
    }
  });

  return {
    cancel: () => {
      if (closed) return;
      closed = true;
      window.clearTimeout(timeout);
      try {
        socket.close();
      } catch {
        // Ignore
      }
    },
  };
}
