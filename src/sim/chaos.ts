import { mulberry32Next } from './rng';
import type { ChaosEventId, ChaosState, GameState } from './types';

export const CHAOS_FIRST_TRIGGER = 10.0;
export const CHAOS_INTERVAL = 12.0;
export const CHAOS_WARNING_DURATION = 1.5;
export const CHAOS_FORCED_RING_TIME = 34.0;

export const CHAOS_LABELS: Record<ChaosEventId, string> = {
  black_hole: 'BLACK HOLE',
  pinball_fever: 'PINBALL FEVER',
  mega_calibre: 'MEGA CALIBRE',
  black_ice: 'BLACK ICE',
  overdrive: 'OVERDRIVE',
  shrinking_ring: 'SHRINKING RING',
};

const CHAOS_DURATIONS: Record<ChaosEventId, number> = {
  black_hole: 10.0,
  pinball_fever: 12.0,
  mega_calibre: 8.0,
  black_ice: 10.0,
  overdrive: 8.0,
  shrinking_ring: 999.0,
};

const NON_RING_EVENTS: readonly ChaosEventId[] = [
  'black_hole',
  'pinball_fever',
  'mega_calibre',
  'black_ice',
  'overdrive',
];

export function createInitialChaosState(): ChaosState {
  return {
    activeEvent: null,
    activeLabel: '',
    activeTimer: 0,
    warningEvent: null,
    warningLabel: '',
    warningTimer: 0,
    nextTriggerTime: CHAOS_FIRST_TRIGGER,
    eventIndex: 0,
    ringInset: 0,
    ringDamageTick: [0, 0],
  };
}

function pickChaosEvent(state: GameState): ChaosEventId {
  const { chaos } = state;
  if (chaos.nextTriggerTime >= CHAOS_FORCED_RING_TIME - 0.1) {
    return 'shrinking_ring';
  }

  const allowRing = chaos.nextTriggerTime >= 22.0;
  const pool: ChaosEventId[] = allowRing
    ? [...NON_RING_EVENTS, 'shrinking_ring']
    : [...NON_RING_EVENTS];

  const filtered = pool.filter((e) => e !== chaos.activeEvent);
  const res = mulberry32Next(state.rngState);
  state.rngState = res.nextState;
  const idx = Math.floor(res.value * filtered.length);
  return filtered[idx] ?? 'pinball_fever';
}

function activateChaosEvent(state: GameState, eventId: ChaosEventId): void {
  const { chaos } = state;
  chaos.activeEvent = eventId;
  chaos.activeLabel = CHAOS_LABELS[eventId];
  chaos.activeTimer = CHAOS_DURATIONS[eventId];
  chaos.eventIndex += 1;

  // Remove any previous chaos-spawned bumpers
  state.bumpers = state.bumpers.filter((b) => !b.fromChaos);

  if (eventId === 'pinball_fever') {
    const cx = (state.bounds.minX + state.bounds.maxX) / 2;
    const cy = (state.bounds.minY + state.bounds.maxY) / 2;
    const dx = 250;
    const dy = 145;
    state.bumpers.push(
      { id: 'chaos_b1', x: cx - dx, y: cy - dy, radius: 28, fromChaos: true, hitFlashTimer: 0 },
      { id: 'chaos_b2', x: cx + dx, y: cy - dy, radius: 28, fromChaos: true, hitFlashTimer: 0 },
      { id: 'chaos_b3', x: cx - dx, y: cy + dy, radius: 28, fromChaos: true, hitFlashTimer: 0 },
      { id: 'chaos_b4', x: cx + dx, y: cy + dy, radius: 28, fromChaos: true, hitFlashTimer: 0 },
    );
  }

  state.events.push({
    type: 'chaos_start',
    eventId,
    label: chaos.activeLabel,
  });
}

export function stepChaos(state: GameState, dt: number): void {
  const { chaos } = state;

  // 1. Trigger 1.5s warning telegraph before nextTriggerTime
  if (
    chaos.warningEvent === null &&
    chaos.activeEvent !== 'shrinking_ring' &&
    state.roundTime >= chaos.nextTriggerTime - CHAOS_WARNING_DURATION
  ) {
    const nextId = pickChaosEvent(state);
    chaos.warningEvent = nextId;
    chaos.warningLabel = CHAOS_LABELS[nextId];
    chaos.warningTimer = CHAOS_WARNING_DURATION;
    state.events.push({
      type: 'chaos_warn',
      eventId: nextId,
      label: chaos.warningLabel,
    });
  }

  // 2. Count down warning telegraph -> activate event
  if (chaos.warningEvent !== null) {
    chaos.warningTimer -= dt;
    if (chaos.warningTimer <= 0) {
      const eventToStart = chaos.warningEvent;
      chaos.warningEvent = null;
      chaos.warningLabel = '';
      chaos.warningTimer = 0;
      chaos.nextTriggerTime += CHAOS_INTERVAL;
      activateChaosEvent(state, eventToStart);
    }
  }

  // 3. Count down active event duration
  if (chaos.activeEvent !== null) {
    if (chaos.activeEvent === 'shrinking_ring') {
      // Close inward smoothly up to 220px inset
      chaos.ringInset = Math.min(220, chaos.ringInset + 22 * dt);
    } else {
      chaos.activeTimer -= dt;
      if (chaos.activeTimer <= 0) {
        if (chaos.activeEvent === 'pinball_fever') {
          state.bumpers = state.bumpers.filter((b) => !b.fromChaos);
        }
        chaos.activeEvent = null;
        chaos.activeLabel = '';
        chaos.activeTimer = 0;
      }
    }
  }

  // 4. Apply BLACK HOLE forces to bullets and pucks
  if (chaos.activeEvent === 'black_hole') {
    const cx = (state.bounds.minX + state.bounds.maxX) / 2;
    const cy = (state.bounds.minY + state.bounds.maxY) / 2;

    for (const b of state.bullets) {
      const dx = cx - b.x;
      const dy = cy - b.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 18) {
        const pull = Math.min(950, 95000 / (dist * dist + 1400));
        // Add slight tangential swirl for orbital arcs
        const nx = dx / dist;
        const ny = dy / dist;
        const tx = -ny;
        const ty = nx;
        const speed = Math.hypot(b.vx, b.vy);
        b.vx += (nx * pull + tx * pull * 0.45) * dt;
        b.vy += (ny * pull + ty * pull * 0.45) * dt;
        // Preserve bullet speed magnitude so black hole bends trajectories cleanly
        const newSpeed = Math.hypot(b.vx, b.vy) || 1;
        b.vx = (b.vx / newSpeed) * speed;
        b.vy = (b.vy / newSpeed) * speed;
      }
    }

    for (const p of state.players) {
      if (!p.alive) continue;
      const dx = cx - p.x;
      const dy = cy - p.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 28) {
        const pull = 120;
        p.vx += (dx / dist) * pull * dt;
        p.vy += (dy / dist) * pull * dt;
      }
    }
  }
}
