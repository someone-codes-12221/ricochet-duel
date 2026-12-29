import type { AimPreview, ArenaBounds, Vec2, Wall } from './types';

export interface RayHit {
  t: number; // 0..1 fraction of ray segment
  x: number;
  y: number;
  nx: number;
  ny: number;
  wallId: string | null;
}

interface Segment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  nx: number;
  ny: number;
  wallId: string | null;
}

function buildArenaSegments(bounds: ArenaBounds, walls: Wall[]): {
  segments: Segment[];
  corners: { x: number; y: number; wallId: string | null }[];
} {
  const segments: Segment[] = [
    // Top boundary (normal points down +y)
    { x1: bounds.minX, y1: bounds.minY, x2: bounds.maxX, y2: bounds.minY, nx: 0, ny: 1, wallId: 'bound_top' },
    // Bottom boundary (normal points up -y)
    { x1: bounds.minX, y1: bounds.maxY, x2: bounds.maxX, y2: bounds.maxY, nx: 0, ny: -1, wallId: 'bound_bottom' },
    // Left boundary (normal points right +x)
    { x1: bounds.minX, y1: bounds.minY, x2: bounds.minX, y2: bounds.maxY, nx: 1, ny: 0, wallId: 'bound_left' },
    // Right boundary (normal points left -x)
    { x1: bounds.maxX, y1: bounds.minY, x2: bounds.maxX, y2: bounds.maxY, nx: -1, ny: 0, wallId: 'bound_right' },
  ];

  const corners: { x: number; y: number; wallId: string | null }[] = [];

  for (const w of walls) {
    const x1 = w.x;
    const y1 = w.y;
    const x2 = w.x + w.w;
    const y2 = w.y + w.h;

    // Top edge (normal 0, -1)
    segments.push({ x1, y1, x2, y2: y1, nx: 0, ny: -1, wallId: w.id });
    // Bottom edge (normal 0, 1)
    segments.push({ x1, y1: y2, x2, y2, nx: 0, ny: 1, wallId: w.id });
    // Left edge (normal -1, 0)
    segments.push({ x1, y1, x2: x1, y2, nx: -1, ny: 0, wallId: w.id });
    // Right edge (normal 1, 0)
    segments.push({ x1: x2, y1, x2, y2, nx: 1, ny: 0, wallId: w.id });

    corners.push(
      { x: x1, y: y1, wallId: w.id },
      { x: x2, y: y1, wallId: w.id },
      { x: x1, y: y2, wallId: w.id },
      { x: x2, y: y2, wallId: w.id },
    );
  }

  return { segments, corners };
}

/**
 * Swept circle (center P, radius r, displacement D) against a line segment AB with outward normal N.
 * Returns t in [0, 1] or null.
 */
function intersectCircleSegment(
  px: number,
  py: number,
  dx: number,
  dy: number,
  r: number,
  seg: Segment,
): RayHit | null {
  const vn = dx * seg.nx + dy * seg.ny;
  // Only collide when moving toward the face
  if (vn >= -1e-6) return null;

  // Signed distance from segment plane along normal
  const dist0 = (px - seg.x1) * seg.nx + (py - seg.y1) * seg.ny;
  // If already behind plane (e.g. inside wall), ignore this face
  if (dist0 < r - 1e-3) {
    // Allow slight overlap recovery if dist0 >= 0
    if (dist0 < 0) return null;
  }

  let t = (r - dist0) / vn;
  if (t < 0) {
    // Already overlapping slightly on the front side
    if (dist0 <= r && dist0 >= 0) {
      t = 0;
    } else {
      return null;
    }
  }
  if (t > 1) return null;

  const hx = px + dx * t;
  const hy = py + dy * t;

  // Project contact point onto segment AB
  const abx = seg.x2 - seg.x1;
  const aby = seg.y2 - seg.y1;
  const abLenSq = abx * abx + aby * aby;
  if (abLenSq <= 1e-9) return null;

  const proj = ((hx - seg.x1) * abx + (hy - seg.y1) * aby) / abLenSq;
  if (proj < 0 || proj > 1) return null;

  return {
    t,
    x: hx,
    y: hy,
    nx: seg.nx,
    ny: seg.ny,
    wallId: seg.wallId,
  };
}

/**
 * Swept circle (center P, radius r, displacement D) against a stationary point (corner).
 */
function intersectCirclePoint(
  px: number,
  py: number,
  dx: number,
  dy: number,
  r: number,
  cx: number,
  cy: number,
  wallId: string | null,
): RayHit | null {
  const fx = px - cx;
  const fy = py - cy;

  const a = dx * dx + dy * dy;
  if (a <= 1e-9) return null;

  const b = 2 * (fx * dx + fy * dy);
  const c = fx * fx + fy * fy - r * r;

  const disc = b * b - 4 * a * c;
  if (disc < 0) return null;

  const sqrtDisc = Math.sqrt(disc);
  const t = (-b - sqrtDisc) / (2 * a);
  if (t < 0 || t > 1) return null;

  const hx = px + dx * t;
  const hy = py + dy * t;
  let nx = hx - cx;
  let ny = hy - cy;
  const len = Math.hypot(nx, ny);
  if (len <= 1e-6) return null;
  nx /= len;
  ny /= len;

  // Ensure moving toward corner
  if (dx * nx + dy * ny >= 0) return null;

  return { t, x: hx, y: hy, nx, ny, wallId };
}

/**
 * Raycast a moving circle against all arena bounds and walls.
 */
export function castCircleWalls(
  px: number,
  py: number,
  dx: number,
  dy: number,
  radius: number,
  bounds: ArenaBounds,
  walls: Wall[],
): RayHit | null {
  const { segments, corners } = buildArenaSegments(bounds, walls);
  let best: RayHit | null = null;

  for (const seg of segments) {
    const hit = intersectCircleSegment(px, py, dx, dy, radius, seg);
    if (hit && (!best || hit.t < best.t)) {
      best = hit;
    }
  }

  for (const corner of corners) {
    const hit = intersectCirclePoint(px, py, dx, dy, radius, corner.x, corner.y, corner.wallId);
    if (hit && (!best || hit.t < best.t)) {
      best = hit;
    }
  }

  return best;
}

/**
 * Exact vector reflection across unit normal (nx, ny).
 */
export function reflectVelocity(vx: number, vy: number, nx: number, ny: number): Vec2 {
  const dot = vx * nx + vy * ny;
  return {
    x: vx - 2 * dot * nx,
    y: vy - 2 * dot * ny,
  };
}

/**
 * Swept circle-circle collision (moving circle A vs moving/stationary circle B).
 * Returns earliest t in [0, 1] or null.
 */
export function sweptCircleCircle(
  ax: number,
  ay: number,
  avx: number,
  avy: number,
  ar: number,
  bx: number,
  by: number,
  bvx: number,
  bvy: number,
  br: number,
): number | null {
  const rSum = ar + br;
  const fx = ax - bx;
  const fy = ay - by;
  const c = fx * fx + fy * fy - rSum * rSum;

  // Already overlapping
  if (c <= 0) return 0;

  const rvx = avx - bvx;
  const rvy = avy - bvy;
  const a = rvx * rvx + rvy * rvy;
  if (a <= 1e-9) return null;

  const b = 2 * (fx * rvx + fy * rvy);
  if (b >= 0) return null; // Moving apart

  const disc = b * b - 4 * a * c;
  if (disc < 0) return null;

  const t = (-b - Math.sqrt(disc)) / (2 * a);
  if (t >= 0 && t <= 1) return t;
  return null;
}

/**
 * Resolve circle-vs-bounds and circle-vs-AABB walls push-out for players.
 */
export function resolvePlayerWallCollisions(
  x: number,
  y: number,
  radius: number,
  bounds: ArenaBounds,
  walls: Wall[],
): Vec2 {
  let px = x;
  let py = y;

  // Clamp to arena bounds
  if (px - radius < bounds.minX) px = bounds.minX + radius;
  if (px + radius > bounds.maxX) px = bounds.maxX - radius;
  if (py - radius < bounds.minY) py = bounds.minY + radius;
  if (py + radius > bounds.maxY) py = bounds.maxY - radius;

  // Push out of rectangular walls
  for (const w of walls) {
    const closestX = Math.max(w.x, Math.min(px, w.x + w.w));
    const closestY = Math.max(w.y, Math.min(py, w.y + w.h));
    const dx = px - closestX;
    const dy = py - closestY;
    const distSq = dx * dx + dy * dy;

    if (distSq < radius * radius) {
      const dist = Math.sqrt(distSq);
      if (dist > 1e-6) {
        const overlap = radius - dist;
        px += (dx / dist) * overlap;
        py += (dy / dist) * overlap;
      } else {
        // Center is inside the wall; push out along shortest axis
        const leftPen = px - w.x;
        const rightPen = w.x + w.w - px;
        const topPen = py - w.y;
        const bottomPen = w.y + w.h - py;
        const minPen = Math.min(leftPen, rightPen, topPen, bottomPen);
        if (minPen === leftPen) px = w.x - radius;
        else if (minPen === rightPen) px = w.x + w.w + radius;
        else if (minPen === topPen) py = w.y - radius;
        else py = w.y + w.h + radius;
      }
    }
  }

  return { x: px, y: py };
}

/**
 * Computes the 1st-bounce dotted aim preview ray (up to 220px post-bounce).
 */
export function computeAimPreview(
  playerX: number,
  playerY: number,
  playerRadius: number,
  aimAngle: number,
  bulletRadius: number,
  bounds: ArenaBounds,
  walls: Wall[],
  postBounceLength = 220,
): AimPreview {
  const dirX = Math.cos(aimAngle);
  const dirY = Math.sin(aimAngle);
  const muzzleOffset = playerRadius + bulletRadius + 2;
  const startX = playerX + dirX * muzzleOffset;
  const startY = playerY + dirY * muzzleOffset;

  const maxRayDist = 1500;
  const hit1 = castCircleWalls(
    startX,
    startY,
    dirX * maxRayDist,
    dirY * maxRayDist,
    bulletRadius,
    bounds,
    walls,
  );

  if (!hit1) {
    return {
      p1: { x: startX, y: startY },
      p2: { x: startX + dirX * 400, y: startY + dirY * 400 },
      hasBounce: false,
      p3: { x: startX + dirX * 400, y: startY + dirY * 400 },
    };
  }

  const p2 = { x: hit1.x, y: hit1.y };
  const reflected = reflectVelocity(dirX, dirY, hit1.nx, hit1.ny);
  const refLen = Math.hypot(reflected.x, reflected.y) || 1;
  const rdx = reflected.x / refLen;
  const rdy = reflected.y / refLen;

  const bounceStartX = hit1.x + hit1.nx * 0.5;
  const bounceStartY = hit1.y + hit1.ny * 0.5;
  const hit2 = castCircleWalls(
    bounceStartX,
    bounceStartY,
    rdx * postBounceLength,
    rdy * postBounceLength,
    bulletRadius,
    bounds,
    walls,
  );

  const p3 = hit2
    ? { x: hit2.x, y: hit2.y }
    : { x: bounceStartX + rdx * postBounceLength, y: bounceStartY + rdy * postBounceLength };

  return {
    p1: { x: startX, y: startY },
    p2,
    hasBounce: true,
    p3,
  };
}
