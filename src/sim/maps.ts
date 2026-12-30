import { mulberry32Next } from './rng';
import type { ArenaBounds, Bumper, Vec2, Wall } from './types';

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

function makeCornerWedges(prefix: string, size: number): Wall[] {
  const { minX, minY, maxX, maxY } = ARENA_BOUNDS;
  return [
    {
      id: `${prefix}_tl`,
      x: minX,
      y: minY,
      w: size,
      h: size,
      isOuterBoundary: true,
      polygon: [
        { x: minX, y: minY },
        { x: minX + size, y: minY },
        { x: minX, y: minY + size },
      ],
    },
    {
      id: `${prefix}_tr`,
      x: maxX - size,
      y: minY,
      w: size,
      h: size,
      isOuterBoundary: true,
      polygon: [
        { x: maxX - size, y: minY },
        { x: maxX, y: minY },
        { x: maxX, y: minY + size },
      ],
    },
    {
      id: `${prefix}_bl`,
      x: minX,
      y: maxY - size,
      w: size,
      h: size,
      isOuterBoundary: true,
      polygon: [
        { x: minX, y: maxY - size },
        { x: minX + size, y: maxY },
        { x: minX, y: maxY },
      ],
    },
    {
      id: `${prefix}_br`,
      x: maxX - size,
      y: maxY - size,
      w: size,
      h: size,
      isOuterBoundary: true,
      polygon: [
        { x: maxX, y: maxY - size },
        { x: maxX, y: maxY },
        { x: maxX - size, y: maxY },
      ],
    },
  ];
}

export const ALL_MAPS: readonly MapDefinition[] = [
  // 1. THE BUNKER (Shields & Flanks)
  {
    id: 'the_bunker',
    name: 'THE BUNKER',
    spawns: [
      { x: 180, y: 385 },
      { x: 1100, y: 385 },
    ],
    walls: [
      // Left C-shaped bunker (open toward left spawn)
      { id: 'bk_l_front', x: 360, y: 255, w: 30, h: 260 },
      { id: 'bk_l_top', x: 260, y: 255, w: 100, h: 30 },
      { id: 'bk_l_bot', x: 260, y: 485, w: 100, h: 30 },
      // Right C-shaped bunker (open toward right spawn)
      { id: 'bk_r_front', x: 890, y: 255, w: 30, h: 260 },
      { id: 'bk_r_top', x: 920, y: 255, w: 100, h: 30 },
      { id: 'bk_r_bot', x: 920, y: 485, w: 100, h: 30 },
    ],
    bumpers: [],
  },

  // 2. PRISM OCTAGON (45° Bank Heaven)
  {
    id: 'prism_octagon',
    name: 'PRISM OCTAGON',
    spawns: [
      { x: 200, y: 385 },
      { x: 1080, y: 385 },
    ],
    walls: [
      ...makeCornerWedges('po', 175),
      makeDiamond('po_center', 640, 385, 85, 85),
    ],
    bumpers: [],
  },

  // 3. THE GAUNTLET (S-Curve Corridors)
  {
    id: 'the_gauntlet',
    name: 'THE GAUNTLET',
    spawns: [
      { x: 180, y: 200 },
      { x: 1100, y: 570 },
    ],
    walls: [
      // Left-center wall anchored to top (gap at bottom)
      { id: 'gt_left', x: 420, y: 90, w: 34, h: 405 },
      // Right-center wall anchored to bottom (gap at top)
      { id: 'gt_right', x: 826, y: 275, w: 34, h: 405 },
    ],
    bumpers: [],
  },

  // 4. GLASS RUINS (Destructible Maze: 10 pillars @ 40 HP each)
  {
    id: 'glass_ruins',
    name: 'GLASS RUINS',
    spawns: [
      { x: 175, y: 385 },
      { x: 1105, y: 385 },
    ],
    walls: [
      { id: 'gr_1', x: 372, y: 170, w: 56, h: 56, destructible: true, hp: 40, maxHp: 40 },
      { id: 'gr_2', x: 372, y: 357, w: 56, h: 56, destructible: true, hp: 40, maxHp: 40 },
      { id: 'gr_3', x: 372, y: 544, w: 56, h: 56, destructible: true, hp: 40, maxHp: 40 },
      { id: 'gr_4', x: 532, y: 263, w: 56, h: 56, destructible: true, hp: 40, maxHp: 40 },
      { id: 'gr_5', x: 532, y: 450, w: 56, h: 56, destructible: true, hp: 40, maxHp: 40 },
      { id: 'gr_6', x: 692, y: 263, w: 56, h: 56, destructible: true, hp: 40, maxHp: 40 },
      { id: 'gr_7', x: 692, y: 450, w: 56, h: 56, destructible: true, hp: 40, maxHp: 40 },
      { id: 'gr_8', x: 852, y: 170, w: 56, h: 56, destructible: true, hp: 40, maxHp: 40 },
      { id: 'gr_9', x: 852, y: 357, w: 56, h: 56, destructible: true, hp: 40, maxHp: 40 },
      { id: 'gr_10', x: 852, y: 544, w: 56, h: 56, destructible: true, hp: 40, maxHp: 40 },
    ],
    bumpers: [],
  },

  // 5. PINBALL PIT (6 Radial Bumpers + small corner wedges)
  {
    id: 'pinball_pit',
    name: 'PINBALL PIT',
    spawns: [
      { x: 175, y: 385 },
      { x: 1105, y: 385 },
    ],
    walls: [...makeCornerWedges('pp', 95)],
    bumpers: [
      { id: 'pp_b1', x: 420, y: 225, radius: 30, hitFlashTimer: 0 },
      { id: 'pp_b2', x: 420, y: 545, radius: 30, hitFlashTimer: 0 },
      { id: 'pp_b3', x: 640, y: 265, radius: 30, hitFlashTimer: 0 },
      { id: 'pp_b4', x: 640, y: 505, radius: 30, hitFlashTimer: 0 },
      { id: 'pp_b5', x: 860, y: 225, radius: 30, hitFlashTimer: 0 },
      { id: 'pp_b6', x: 860, y: 545, radius: 30, hitFlashTimer: 0 },
    ],
  },

  // 6. TWIN FORTRESS (Split Room + Breakable 50-HP Window)
  {
    id: 'twin_fortress',
    name: 'TWIN FORTRESS',
    spawns: [
      { x: 180, y: 385 },
      { x: 1100, y: 385 },
    ],
    walls: [
      { id: 'tf_top_cap', x: 622, y: 90, w: 36, h: 30 },
      { id: 'tf_upper_mid', x: 622, y: 205, w: 36, h: 105 },
      {
        id: 'tf_window',
        x: 622,
        y: 310,
        w: 36,
        h: 150,
        destructible: true,
        hp: 50,
        maxHp: 50,
      },
      { id: 'tf_lower_mid', x: 622, y: 460, w: 36, h: 105 },
      { id: 'tf_bot_cap', x: 622, y: 650, w: 36, h: 30 },
    ],
    bumpers: [],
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
  };
}

const OPEN_ARENA_MAP: MapDefinition = {
  id: 'open_arena',
  name: 'OPEN ARENA',
  spawns: [
    { x: 180, y: 385 },
    { x: 1100, y: 385 },
  ],
  walls: [...makeCornerWedges('oa', 85)],
  bumpers: [],
};

export function getMapForRound(
  round: number,
  prevMapId: string | null,
  rngState: number,
  preferredMapId?: string,
): { map: MapDefinition; nextRngState: number } {
  if (preferredMapId === 'open_arena') {
    return { map: cloneMap(OPEN_ARENA_MAP), nextRngState: rngState };
  }
  if (preferredMapId) {
    const preferred = ALL_MAPS.find((m) => m.id === preferredMapId);
    if (preferred) {
      return { map: cloneMap(preferred), nextRngState: rngState };
    }
  }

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
