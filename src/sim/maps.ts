import { mulberry32Next } from './rng';
import type { ArenaBounds, BoostGate, Bumper, Vec2, Wall } from './types';

export const LOGICAL_WIDTH = 1280;
export const LOGICAL_HEIGHT = 720;

export const ARENA_BOUNDS: ArenaBounds = {
  minX: 60,
  minY: 90,
  maxX: 1220,
  maxY: 680,
};

export interface MapDefinition {
  id: string;
  name: string;
  spawns: [Vec2, Vec2];
  walls: Wall[];
  bumpers: Bumper[];
  boostGates: BoostGate[];
}

function makeDiamond(id: string, cx: number, cy: number, halfW: number, halfH: number): Wall {
  return {
    id,
    x: cx - halfW,
    y: cy - halfH,
    w: halfW * 2,
    h: halfH * 2,
    polygon: [
      { x: cx, y: cy - halfH },
      { x: cx + halfW, y: cy },
      { x: cx, y: cy + halfH },
      { x: cx - halfW, y: cy },
    ],
  };
}

export const ALL_MAPS: readonly MapDefinition[] = [
  // 1. THE BOX
  {
    id: 'the_box',
    name: 'THE BOX',
    spawns: [
      { x: 180, y: 385 },
      { x: 1100, y: 385 },
    ],
    walls: [
      { id: 'box_tl', x: 455, y: 205, w: 110, h: 155 },
      { id: 'box_br', x: 715, y: 410, w: 110, h: 155 },
    ],
    bumpers: [],
    boostGates: [],
  },

  // 2. DIAMOND MIRRORS (4 angled 45° corner deflectors + center diamond pillar)
  {
    id: 'diamond_mirrors',
    name: 'DIAMOND MIRRORS',
    spawns: [
      { x: 190, y: 385 },
      { x: 1090, y: 385 },
    ],
    walls: [
      // Top-left 45° corner deflector
      {
        id: 'dm_tl',
        x: 60,
        y: 90,
        w: 130,
        h: 130,
        polygon: [
          { x: 60, y: 90 },
          { x: 190, y: 90 },
          { x: 60, y: 220 },
        ],
      },
      // Top-right 45° corner deflector
      {
        id: 'dm_tr',
        x: 1090,
        y: 90,
        w: 130,
        h: 130,
        polygon: [
          { x: 1090, y: 90 },
          { x: 1220, y: 90 },
          { x: 1220, y: 220 },
        ],
      },
      // Bottom-left 45° corner deflector
      {
        id: 'dm_bl',
        x: 60,
        y: 550,
        w: 130,
        h: 130,
        polygon: [
          { x: 60, y: 550 },
          { x: 190, y: 680 },
          { x: 60, y: 680 },
        ],
      },
      // Bottom-right 45° corner deflector
      {
        id: 'dm_br',
        x: 1090,
        y: 550,
        w: 130,
        h: 130,
        polygon: [
          { x: 1220, y: 550 },
          { x: 1220, y: 680 },
          { x: 1090, y: 680 },
        ],
      },
      // Center diamond pillar
      makeDiamond('dm_center', 640, 385, 85, 85),
    ],
    bumpers: [],
    boostGates: [],
  },

  // 3. CORRIDORS (3 parallel horizontal walls with alternating gaps)
  {
    id: 'corridors',
    name: 'CORRIDORS',
    spawns: [
      { x: 165, y: 385 },
      { x: 1115, y: 385 },
    ],
    walls: [
      // Top corridor wall (gap on right)
      { id: 'cor_1', x: 260, y: 215, w: 620, h: 28 },
      // Middle corridor wall (gaps on both ends)
      { id: 'cor_2', x: 400, y: 371, w: 480, h: 28 },
      // Bottom corridor wall (gap on left)
      { id: 'cor_3', x: 400, y: 527, w: 620, h: 28 },
    ],
    bumpers: [],
    boostGates: [],
  },

  // 4. CRACKED PILLARS (6 destructible 50-HP pillars)
  {
    id: 'cracked_pillars',
    name: 'CRACKED PILLARS',
    spawns: [
      { x: 170, y: 385 },
      { x: 1110, y: 385 },
    ],
    walls: [
      { id: 'cp_1', x: 370, y: 185, w: 64, h: 64, destructible: true, hp: 50, maxHp: 50 },
      { id: 'cp_2', x: 370, y: 353, w: 64, h: 64, destructible: true, hp: 50, maxHp: 50 },
      { id: 'cp_3', x: 370, y: 521, w: 64, h: 64, destructible: true, hp: 50, maxHp: 50 },
      { id: 'cp_4', x: 846, y: 185, w: 64, h: 64, destructible: true, hp: 50, maxHp: 50 },
      { id: 'cp_5', x: 846, y: 353, w: 64, h: 64, destructible: true, hp: 50, maxHp: 50 },
      { id: 'cp_6', x: 846, y: 521, w: 64, h: 64, destructible: true, hp: 50, maxHp: 50 },
    ],
    bumpers: [],
    boostGates: [],
  },

  // 5. PINBALL CROSS (Central cross barrier + 2 permanent bounce bumpers)
  {
    id: 'pinball_cross',
    name: 'PINBALL CROSS',
    spawns: [
      { x: 175, y: 385 },
      { x: 1105, y: 385 },
    ],
    walls: [
      { id: 'pc_vert', x: 622, y: 245, w: 36, h: 280 },
      { id: 'pc_horiz', x: 500, y: 367, w: 280, h: 36 },
    ],
    bumpers: [
      { id: 'pc_b1', x: 410, y: 225, radius: 28, hitFlashTimer: 0 },
      { id: 'pc_b2', x: 870, y: 545, radius: 28, hitFlashTimer: 0 },
    ],
    boostGates: [],
  },

  // 6. BOOST GATES (2 vertical speed-gate strips in center)
  {
    id: 'boost_gates',
    name: 'BOOST GATES',
    spawns: [
      { x: 175, y: 385 },
      { x: 1105, y: 385 },
    ],
    walls: [
      { id: 'bg_top', x: 618, y: 120, w: 44, h: 80 },
      { id: 'bg_bot', x: 618, y: 570, w: 44, h: 80 },
    ],
    bumpers: [],
    boostGates: [
      { id: 'gate_upper', x: 626, y: 220, w: 28, h: 135 },
      { id: 'gate_lower', x: 626, y: 415, w: 28, h: 135 },
    ],
  },
];

function cloneMap(m: MapDefinition): MapDefinition {
  return {
    id: m.id,
    name: m.name,
    spawns: [{ ...m.spawns[0] }, { ...m.spawns[1] }],
    walls: m.walls.map((w) => ({
      ...w,
      polygon: w.polygon ? w.polygon.map((pt) => ({ ...pt })) : undefined,
    })),
    bumpers: m.bumpers.map((b) => ({ ...b })),
    boostGates: m.boostGates.map((g) => ({ ...g })),
  };
}

export function getMapForRound(
  round: number,
  prevMapId: string | null,
  rngState: number,
): { map: MapDefinition; nextRngState: number } {
  if (round === 1) {
    return { map: cloneMap(ALL_MAPS[0]), nextRngState: rngState };
  }

  const candidates = ALL_MAPS.filter((m) => m.id !== prevMapId);
  const res = mulberry32Next(rngState);
  const idx = Math.floor(res.value * candidates.length);
  return {
    map: cloneMap(candidates[idx] ?? ALL_MAPS[0]),
    nextRngState: res.nextState,
  };
}
