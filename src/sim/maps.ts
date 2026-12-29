import type { ArenaBounds, Vec2, Wall } from './types';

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
}

export const STARTER_MAP: MapDefinition = {
  id: 'the_box',
  name: 'THE BOX',
  spawns: [
    { x: 180, y: 385 },
    { x: 1100, y: 385 },
  ],
  walls: [
    // 2 central staggered rectangular cover blocks
    {
      id: 'box_top_left',
      x: 455,
      y: 205,
      w: 110,
      h: 155,
    },
    {
      id: 'box_bottom_right',
      x: 715,
      y: 410,
      w: 110,
      h: 155,
    },
  ],
};

export function getMapForRound(_round: number): MapDefinition {
  // Milestone 1 uses the starter map THE BOX.
  return {
    ...STARTER_MAP,
    spawns: [
      { ...STARTER_MAP.spawns[0] },
      { ...STARTER_MAP.spawns[1] },
    ],
    walls: STARTER_MAP.walls.map((w) => ({ ...w })),
  };
}
