import type { AimPreview, ArenaBounds, Vec2, Wall } from './types';

export interface RayHit {
  t: number; // 0..1 fraction of ray segment
  x: number;
  y: number;
  nx: number;
  ny: number;
  wallId: string | null;
  isOuterBoundary: boolean;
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

function buildArenaSegments(
  bounds: ArenaBounds,
  walls: Wall[],
  skipWallId?: string | null,
): {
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
    if (skipWallId && w.id === skipWallId) continue;

    if (w.polygon && w.polygon.length >= 3) {
      const pts = w.polygon;
      let cx = 0;
      let cy = 0;
      for (const p of pts) {
        cx += p.x;
        cy += p.y;
      }
      cx /= pts.length;
      cy /= pts.length;

      for (let i = 0; i < pts.length; i++) {
        const a = pts[i];
        const b = pts[(i + 1) % pts.length];
        const ex = b.x - a.x;
        const ey = b.y - a.y;
        const len = Math.hypot(ex, ey) || 1;
        let nx = -ey / len;
        let ny = ex / len;
        // Ensure normal points outward away from polygon centroid
        const midX = (a.x + b.x) * 0.5;
        const midY = (a.y + b.y) * 0.5;
        if ((midX - cx) * nx + (midY - cy) * ny < 0) {
          nx = -nx;
          ny = -ny;
        }
        segments.push({ x1: a.x, y1: a.y, x2: b.x, y2: b.y, nx, ny, wallId: w.id });
        corners.push({ x: a.x, y: a.y, wallId: w.id });
      }
      continue;
    }

    const x1 = w.x;
    const y1 = w.y;
    const x2 = w.x + w.w;
    const y2 = w.y + w.h;

    segments.push({ x1, y1, x2, y2: y1, nx: 0, ny: -1, wallId: w.id });
    segments.push({ x1, y1: y2, x2, y2, nx: 0, ny: 1, wallId: w.id });
    segments.push({ x1, y1, x2: x1, y2, nx: -1, ny: 0, wallId: w.id });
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

function intersectCircleSegment(
  px: number,
  py: number,
  dx: number,
  dy: number,
  r: number,
  seg: Segment,
): RayHit | null {
  const vn = dx * seg.nx + dy * seg.ny;
  if (vn >= -1e-6) return null;

  const dist0 = (px - seg.x1) * seg.nx + (py - seg.y1) * seg.ny;
  if (dist0 < r - 1e-3) {
    if (dist0 < 0) return null;
  }

  let t = (r - dist0) / vn;
  if (t < 0) {
    if (dist0 <= r && dist0 >= 0) {
      t = 0;
    } else {
      return null;
    }
  }
  if (t > 1) return null;

  const hx = px + dx * t;
  const hy = py + dy * t;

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
    isOuterBoundary: false,
  };
}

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

  if (dx * nx + dy * ny >= 0) return null;

  return { t, x: hx, y: hy, nx, ny, wallId, isOuterBoundary: false };
}

export function castCircleWalls(
  px: number,
  py: number,
  dx: number,
  dy: number,
  radius: number,
  bounds: ArenaBounds,
  walls: Wall[],
  skipWallId?: string | null,
): RayHit | null {
  const { segments, corners } = buildArenaSegments(bounds, walls, skipWallId);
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

  if (best && best.wallId) {
    if (best.wallId.startsWith('bound_')) {
      best.isOuterBoundary = true;
    } else {
      const wall = walls.find((w) => w.id === best!.wallId);
      best.isOuterBoundary = Boolean(wall?.isOuterBoundary);
    }
  }

  return best;
}

export function reflectVelocity(vx: number, vy: number, nx: number, ny: number): Vec2 {
  const dot = vx * nx + vy * ny;
  return {
    x: vx - 2 * dot * nx,
    y: vy - 2 * dot * ny,
  };
}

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

  if (c <= 0) return 0;

  const rvx = avx - bvx;
  const rvy = avy - bvy;
  const a = rvx * rvx + rvy * rvy;
  if (a <= 1e-9) return null;

  const b = 2 * (fx * rvx + fy * rvy);
  if (b >= 0) return null;

  const disc = b * b - 4 * a * c;
  if (disc < 0) return null;

  const t = (-b - Math.sqrt(disc)) / (2 * a);
  if (t >= 0 && t <= 1) return t;
  return null;
}

function closestPointOnSegment(px: number, py: number, x1: number, y1: number, x2: number, y2: number): Vec2 {
  const abx = x2 - x1;
  const aby = y2 - y1;
  const lenSq = abx * abx + aby * aby;
  if (lenSq <= 1e-9) return { x: x1, y: y1 };
  const t = Math.max(0, Math.min(1, ((px - x1) * abx + (py - y1) * aby) / lenSq));
  return { x: x1 + t * abx, y: y1 + t * aby };
}

function isPointInsidePolygon(px: number, py: number, pts: Vec2[]): boolean {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i].x;
    const yi = pts[i].y;
    const xj = pts[j].x;
    const yj = pts[j].y;
    const intersect = yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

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

  for (const w of walls) {
    if (w.polygon && w.polygon.length >= 3) {
      const pts = w.polygon;
      let bestDistSq = Infinity;
      let bestClosest: Vec2 = { x: px, y: py };
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i];
        const b = pts[(i + 1) % pts.length];
        const c = closestPointOnSegment(px, py, a.x, a.y, b.x, b.y);
        const dx = px - c.x;
        const dy = py - c.y;
        const dSq = dx * dx + dy * dy;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestClosest = c;
        }
      }
      const inside = isPointInsidePolygon(px, py, pts);
      if (inside || bestDistSq < radius * radius) {
        const dist = Math.sqrt(bestDistSq);
        if (dist > 1e-6) {
          const dirX = (px - bestClosest.x) / dist;
          const dirY = (py - bestClosest.y) / dist;
          if (inside) {
            px = bestClosest.x - dirX * radius;
            py = bestClosest.y - dirY * radius;
          } else {
            const overlap = radius - dist;
            px += dirX * overlap;
            py += dirY * overlap;
          }
        }
      }
      continue;
    }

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

  // Re-clamp to arena bounds in case wall push-out touched boundary
  if (px - radius < bounds.minX) px = bounds.minX + radius;
  if (px + radius > bounds.maxX) px = bounds.maxX - radius;
  if (py - radius < bounds.minY) py = bounds.minY + radius;
  if (py + radius > bounds.maxY) py = bounds.maxY - radius;

  return { x: px, y: py };
}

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

/**
 * Hard safety fallback: guarantees a bullet can never tunnel outside arena bounds.
 */
export function clampAndReflectBounds(
  b: { x: number; y: number; vx: number; vy: number; radius: number },
  bounds: ArenaBounds,
): { bounced: boolean; nx: number; ny: number } {
  let bounced = false;
  let nx = 0;
  let ny = 0;
  const r = b.radius;

  if (b.x - r < bounds.minX) {
    b.x = bounds.minX + r + 0.5;
    if (b.vx < 0) b.vx = -b.vx;
    bounced = true;
    nx = 1;
  } else if (b.x + r > bounds.maxX) {
    b.x = bounds.maxX - r - 0.5;
    if (b.vx > 0) b.vx = -b.vx;
    bounced = true;
    nx = -1;
  }

  if (b.y - r < bounds.minY) {
    b.y = bounds.minY + r + 0.5;
    if (b.vy < 0) b.vy = -b.vy;
    bounced = true;
    ny = 1;
  } else if (b.y + r > bounds.maxY) {
    b.y = bounds.maxY - r - 0.5;
    if (b.vy > 0) b.vy = -b.vy;
    bounced = true;
    ny = -1;
  }

  return { bounced, nx, ny };
}
