import type { BotTier } from '../ai/bot';
import { mulberry32Next } from '../sim/rng';
import {
  COSMETIC_CATALOG,
  type EquippedLoadout,
  type KillFxId,
  type ParryFxId,
  type SkinId,
  type TrailId,
} from '../ui/shopState';
import type { FxManager, TrailPoint } from './fx';

export interface SkinRenderContext {
  recoilT?: number;
  isAiming?: boolean;
  isReloading?: boolean;
  hpFrac?: number;
  aimAngle?: number;
  speedFrac?: number;
}

/**
 * Draws a multi-layered procedural puck body centered at (0, 0).
 */
export function paintPuckSkin(
  ctx: CanvasRenderingContext2D,
  skinId: SkinId,
  radius: number,
  baseColor: string,
  isDashing: boolean,
  renderTime: number,
  rotationDir = 1,
  skinCtx: SkinRenderContext = {},
): void {
  const fill = isDashing ? '#FFFFFF' : baseColor;
  const recoilT = skinCtx.recoilT ?? 0;
  const isAiming = Boolean(skinCtx.isAiming);
  const isReloading = Boolean(skinCtx.isReloading);
  const hpFrac = skinCtx.hpFrac ?? 1;
  const aimAngle = skinCtx.aimAngle ?? 0;
  const speedFrac = skinCtx.speedFrac ?? 0;

  switch (skinId) {
    case 'skin_hex': {
      // Layer 1: Articulated rotating hexagonal chassis
      ctx.save();
      ctx.rotate(renderTime * 0.45 * rotationDir);
      ctx.fillStyle = fill;
      ctx.strokeStyle = '#090A0E';
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        const px = Math.cos(a) * (radius + 1);
        const py = Math.sin(a) * (radius + 1);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // Layer 2: Counter-rotating inner hex core
      ctx.save();
      ctx.rotate(-renderTime * 1.1 * rotationDir);
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        const px = Math.cos(a) * (radius * 0.52);
        const py = Math.sin(a) * (radius * 0.52);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
      ctx.restore();

      // Layer 3: 3 floating corner brackets that pinch inward on recoil and flare on dash
      const bracketDist =
        radius + 4 + (isDashing ? 5 : 0) - recoilT * 4.5;
      ctx.save();
      ctx.rotate(aimAngle);
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 3;
      for (let i = 0; i < 3; i++) {
        const a = (i * Math.PI * 2) / 3;
        ctx.save();
        ctx.rotate(a);
        ctx.beginPath();
        ctx.moveTo(bracketDist - 3, -5);
        ctx.lineTo(bracketDist + 2, 0);
        ctx.lineTo(bracketDist - 3, 5);
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
      break;
    }

    case 'skin_ceramic': {
      // Layer 1: Matte ivory porcelain shell with dark ink rim
      ctx.fillStyle = isDashing ? '#FFFFFF' : '#F3F4F8';
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = baseColor;
      ctx.lineWidth = 3.5;
      ctx.stroke();

      // Layer 2: Inner dark porcelain ring
      ctx.strokeStyle = '#090A0E';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, radius * 0.62, 0, Math.PI * 2);
      ctx.stroke();

      // Layer 3: Jagged kintsugi fractures (glow molten gold / accent as HP drops or reloading)
      const glow = isReloading || hpFrac < 0.7;
      ctx.strokeStyle = glow ? '#FFB800' : '#090A0E';
      ctx.lineWidth = glow ? 3 : 2.2;
      ctx.beginPath();
      ctx.moveTo(-radius * 0.74, -radius * 0.32);
      ctx.lineTo(-radius * 0.16, radius * 0.06);
      ctx.lineTo(radius * 0.68, -radius * 0.38);
      ctx.moveTo(-radius * 0.16, radius * 0.06);
      ctx.lineTo(radius * 0.2, radius * 0.78);
      ctx.moveTo(radius * 0.12, -radius * 0.06);
      ctx.lineTo(radius * 0.52, radius * 0.44);
      ctx.stroke();

      // Center jewel
      ctx.fillStyle = glow ? '#FFB800' : baseColor;
      ctx.beginPath();
      ctx.arc(0, 0, radius * 0.2, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'skin_pixel': {
      // Layer 1: Stepped 8-bit blocky silhouette on crisp integer offsets
      const r = Math.round(radius);
      const s1 = Math.round(r * 0.68);
      ctx.fillStyle = '#090A0E';
      ctx.fillRect(-s1 - 2, -r - 2, s1 * 2 + 4, r * 2 + 4);
      ctx.fillRect(-r - 2, -s1 - 2, r * 2 + 4, s1 * 2 + 4);

      ctx.fillStyle = fill;
      ctx.fillRect(-s1, -r, s1 * 2, r * 2);
      ctx.fillRect(-r, -s1, r * 2, s1 * 2);

      // Layer 2: Chunky rotating square core
      ctx.save();
      ctx.rotate(Math.floor(renderTime * 4) * (Math.PI / 8) * rotationDir);
      const c = Math.round(r * 0.44);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(-c, -c, c * 2, c * 2);
      ctx.fillStyle = fill;
      ctx.fillRect(-Math.round(c * 0.45), -Math.round(c * 0.45), Math.round(c * 0.9), Math.round(c * 0.9));
      ctx.restore();

      // Layer 3: Pixel-stepped directional cursor
      ctx.save();
      ctx.rotate(aimAngle);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(r + 1, -4, 4, 8);
      ctx.fillRect(r + 5, -2, 3, 4);
      ctx.restore();
      break;
    }

    case 'skin_reticle': {
      // Layer 1: Outer tactical dial with degree tick marks
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#090A0E';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      ctx.save();
      ctx.rotate(renderTime * 0.6 * rotationDir);
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2;
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        const inner = i % 2 === 0 ? radius * 0.72 : radius * 0.82;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * inner, Math.sin(a) * inner);
        ctx.lineTo(Math.cos(a) * radius, Math.sin(a) * radius);
        ctx.stroke();
      }
      ctx.restore();

      // Layer 2: Inner rangefinder brackets that tighten while aiming
      const tighten = isAiming ? 0.42 : 0.6;
      ctx.save();
      ctx.rotate(aimAngle);
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2.5;
      const bR = radius * tighten;
      ctx.beginPath();
      ctx.arc(0, 0, bR, -0.7, 0.7);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, bR, Math.PI - 0.7, Math.PI + 0.7);
      ctx.stroke();
      ctx.restore();

      // Layer 3: Laser-dot core
      ctx.fillStyle = isAiming ? '#FF3B30' : '#FFFFFF';
      ctx.beginPath();
      ctx.arc(0, 0, radius * 0.22, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'skin_crown': {
      // Layer 1: Brushed gold octagonal crest
      ctx.fillStyle = isDashing ? '#FFFFFF' : '#B8860B';
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4 + Math.PI / 8;
        const px = Math.cos(a) * (radius + 1);
        const py = Math.sin(a) * (radius + 1);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#FFD166';
      ctx.lineWidth = 3;
      ctx.stroke();

      // Layer 2: Player accent core + gold crown emblem
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.arc(0, 0, radius * 0.64, 0, Math.PI * 2);
      ctx.fill();

      // Layer 3: 3 floating crown spikes opposite aim vector + orbiting diamond glints
      ctx.save();
      ctx.rotate(aimAngle + Math.PI);
      ctx.fillStyle = '#FFE600';
      ctx.strokeStyle = '#090A0E';
      ctx.lineWidth = 1.5;
      for (let s = -1; s <= 1; s++) {
        ctx.save();
        ctx.rotate(s * 0.42);
        ctx.beginPath();
        ctx.moveTo(radius + 2, -3.5);
        ctx.lineTo(radius + 9, 0);
        ctx.lineTo(radius + 2, 3.5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();

      // Orbiting diamond glints
      for (let d = 0; d < 2; d++) {
        const ga = renderTime * 2.4 * rotationDir + d * Math.PI;
        const gx = Math.cos(ga) * (radius * 0.8);
        const gy = Math.sin(ga) * (radius * 0.8);
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.moveTo(gx, gy - 3);
        ctx.lineTo(gx + 3, gy);
        ctx.lineTo(gx, gy + 3);
        ctx.lineTo(gx - 3, gy);
        ctx.closePath();
        ctx.fill();
      }
      break;
    }

    case 'skin_seraph': {
      // NEW MYTHIC: Matte obsidian core + two counter-rotating bladed crescent wings
      // Layer 1: Counter-rotating bladed crescent wings that fold back on move/dash and snap open on fire
      const wingSpread = 0.65 - speedFrac * 0.28 + recoilT * 0.45;
      ctx.save();
      ctx.rotate(aimAngle);
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.scale(1, side);
        ctx.rotate(wingSpread);
        ctx.fillStyle = recoilT > 0.3 || isDashing ? '#FFFFFF' : baseColor;
        ctx.strokeStyle = '#090A0E';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(-radius * 0.2, -radius * 0.55);
        ctx.quadraticCurveTo(-radius * 1.15, -radius * 1.3, radius * 0.85, -radius * 1.15);
        ctx.quadraticCurveTo(radius * 0.15, -radius * 0.72, -radius * 0.2, -radius * 0.55);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();

      // Layer 2: Matte obsidian core with glowing chromatic rim
      ctx.fillStyle = '#0D0F15';
      ctx.beginPath();
      ctx.arc(0, 0, radius * 0.92, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = isDashing ? '#FFFFFF' : baseColor;
      ctx.lineWidth = 3.5;
      ctx.stroke();

      // Layer 3: Counter-rotating inner sigil ring + bright star core
      ctx.save();
      ctx.rotate(-renderTime * 2.1 * rotationDir);
      ctx.strokeStyle = '#FFB800';
      ctx.lineWidth = 2.5;
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2;
        ctx.beginPath();
        ctx.arc(0, 0, radius * 0.5, a, a + 0.85);
        ctx.stroke();
      }
      ctx.restore();

      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(0, 0, radius * 0.22, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'skin_default':
    default: {
      // Layer 1: Chamfered ring with segmented matte armor arcs
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#090A0E';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // Layer 2: Counter-rotating segmented armor arcs
      ctx.save();
      ctx.rotate(renderTime * 0.95 * rotationDir);
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 3.2;
      for (let seg = 0; seg < 3; seg++) {
        const a0 = seg * ((Math.PI * 2) / 3);
        ctx.beginPath();
        ctx.arc(0, 0, radius * 0.6, a0, a0 + 1.3);
        ctx.stroke();
      }
      ctx.restore();

      // Layer 3: Breathing inner core + twin-prong barrel hint
      const corePulse = 0.26 + 0.05 * Math.sin(renderTime * 5);
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(0, 0, radius * corePulse, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
  }
}

/**
 * Draws custom bullet head geometry matching the equipped TrailId.
 */
export function paintBulletHead(
  ctx: CanvasRenderingContext2D,
  trailId: TrailId,
  x: number,
  y: number,
  angle: number,
  radius: number,
  baseColor: string,
  bounces: number,
): void {
  const isOvercharged = bounces === 1;
  const isSupercharged = bounces >= 2;

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);

  if (isOvercharged || isSupercharged) {
    ctx.fillStyle = baseColor;
    ctx.globalAlpha = isSupercharged ? 0.35 : 0.24;
    ctx.beginPath();
    ctx.arc(0, 0, radius * (isSupercharged ? 2.2 : 1.7), 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  switch (trailId) {
    case 'trail_dashed':
    case 'trail_prism': {
      // Sharp diamond head
      const r = radius * 1.25;
      ctx.fillStyle = baseColor;
      ctx.strokeStyle = '#090A0E';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(r * 1.35, 0);
      ctx.lineTo(0, r * 0.85);
      ctx.lineTo(-r, 0);
      ctx.lineTo(0, -r * 0.85);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(0, 0, radius * 0.38, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'trail_spark':
    case 'trail_lightning': {
      // Forged-metal / high-voltage arrowhead slug
      const r = radius * 1.2;
      ctx.fillStyle = baseColor;
      ctx.beginPath();
      ctx.moveTo(r * 1.4, 0);
      ctx.lineTo(-r, r * 0.9);
      ctx.lineTo(-r * 0.55, 0);
      ctx.lineTo(-r, -r * 0.9);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(0, 0, radius * 0.42, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'trail_ink': {
      // Sumi-e bold ink orb with stark white core
      ctx.fillStyle = '#090A0E';
      ctx.beginPath();
      ctx.arc(0, 0, radius * 1.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = baseColor;
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(0, 0, radius * 0.48, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'trail_clean':
    default: {
      // Tapered dart head
      const r = radius * 1.15;
      ctx.fillStyle = baseColor;
      ctx.beginPath();
      ctx.moveTo(r * 1.3, 0);
      ctx.lineTo(-r * 0.7, r * 0.8);
      ctx.lineTo(-r * 0.7, -r * 0.8);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(0, 0, radius * 0.45, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
  }

  ctx.restore();
}

/**
 * Builds a tapered closed polygon ribbon using perpendicular normals across trail history.
 */
function drawTaperedRibbon(
  ctx: CanvasRenderingContext2D,
  trail: TrailPoint[],
  headWidth: number,
  tailWidth: number,
  offsetX = 0,
  offsetY = 0,
): void {
  const n = trail.length;
  if (n < 2) return;

  const leftPts: TrailPoint[] = [];
  const rightPts: TrailPoint[] = [];

  for (let i = 0; i < n; i++) {
    const p = trail[i];
    const prev = trail[Math.max(0, i - 1)];
    const next = trail[Math.min(n - 1, i + 1)];
    const tx = next.x - prev.x;
    const ty = next.y - prev.y;
    const len = Math.hypot(tx, ty) || 1;
    const nx = -ty / len;
    const ny = tx / len;

    const t = i / (n - 1); // 0 = tail, 1 = head
    const halfW = (tailWidth + (headWidth - tailWidth) * t) * 0.5;

    leftPts.push({ x: p.x + offsetX + nx * halfW, y: p.y + offsetY + ny * halfW });
    rightPts.push({ x: p.x + offsetX - nx * halfW, y: p.y + offsetY - ny * halfW });
  }

  ctx.beginPath();
  ctx.moveTo(leftPts[0].x, leftPts[0].y);
  for (let i = 1; i < n; i++) ctx.lineTo(leftPts[i].x, leftPts[i].y);
  for (let i = n - 1; i >= 0; i--) ctx.lineTo(rightPts[i].x, rightPts[i].y);
  ctx.closePath();
  ctx.fill();
}

/**
 * Draws tapered geometric bullet trails (zero plain ctx.lineTo() lines).
 */
export function paintBulletTrail(
  ctx: CanvasRenderingContext2D,
  trailId: TrailId,
  trail: TrailPoint[],
  baseColor: string,
  bulletRadius: number,
  bounces: number,
  renderTime: number,
): void {
  if (trail.length < 2) return;

  const isOvercharged = bounces >= 1;
  const isSupercharged = bounces >= 2;
  const widthScale = isSupercharged ? 1.55 : isOvercharged ? 1.25 : 1.0;

  ctx.save();

  switch (trailId) {
    case 'trail_dashed': {
      // Staggered comic-strip halftone dashes & angled slash marks
      for (let i = 0; i < trail.length - 1; i += 2) {
        const a = trail[i];
        const b = trail[i + 1];
        const t = (i + 1) / trail.length;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const ang = Math.atan2(dy, dx);
        const w = bulletRadius * 1.3 * t * widthScale;

        ctx.save();
        ctx.translate((a.x + b.x) * 0.5, (a.y + b.y) * 0.5);
        ctx.rotate(ang);
        ctx.globalAlpha = 0.25 + t * 0.65;
        ctx.fillStyle = baseColor;
        ctx.strokeStyle = '#090A0E';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(-w * 1.3, -w * 0.55);
        ctx.lineTo(w * 1.5, -w * 0.55);
        ctx.lineTo(w * 0.9, w * 0.55);
        ctx.lineTo(-w * 1.9, w * 0.55);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      break;
    }

    case 'trail_spark': {
      // Braided twin-ribbon + spinning 4-point spark diamonds
      const braidA: TrailPoint[] = [];
      const braidB: TrailPoint[] = [];
      for (let i = 0; i < trail.length; i++) {
        const p = trail[i];
        const prev = trail[Math.max(0, i - 1)];
        const next = trail[Math.min(trail.length - 1, i + 1)];
        const len = Math.hypot(next.x - prev.x, next.y - prev.y) || 1;
        const nx = -(next.y - prev.y) / len;
        const ny = (next.x - prev.x) / len;
        const wave = Math.sin(i * 0.9 + renderTime * 18) * bulletRadius * 0.65 * widthScale;
        braidA.push({ x: p.x + nx * wave, y: p.y + ny * wave });
        braidB.push({ x: p.x - nx * wave, y: p.y - ny * wave });
      }
      ctx.globalAlpha = 0.6;
      ctx.fillStyle = baseColor;
      drawTaperedRibbon(ctx, braidA, bulletRadius * 0.9 * widthScale, 1);
      ctx.fillStyle = '#FFFFFF';
      drawTaperedRibbon(ctx, braidB, bulletRadius * 0.6 * widthScale, 1);

      for (let i = 0; i < trail.length - 1; i += 2) {
        const frac = (i + 1) / trail.length;
        const pt = trail[i];
        const sz = bulletRadius * 0.95 * frac * widthScale;
        ctx.save();
        ctx.translate(pt.x, pt.y);
        ctx.rotate(renderTime * 8 + i);
        ctx.globalAlpha = frac * 0.85;
        ctx.fillStyle = i % 4 === 0 ? '#FFFFFF' : baseColor;
        ctx.beginPath();
        ctx.moveTo(0, -sz);
        ctx.lineTo(sz * 0.45, 0);
        ctx.lineTo(0, sz);
        ctx.lineTo(-sz * 0.45, 0);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      break;
    }

    case 'trail_prism': {
      // Chromatic split ribbon: cyan & hot-pink offset ribbons framing white center tape
      const flare = isOvercharged ? 3.8 : 2.5;
      ctx.globalAlpha = 0.65;
      ctx.fillStyle = '#00E5FF';
      drawTaperedRibbon(ctx, trail, bulletRadius * 1.4 * widthScale, 1.5, -flare, -flare * 0.6);
      ctx.fillStyle = '#FF2E93';
      drawTaperedRibbon(ctx, trail, bulletRadius * 1.4 * widthScale, 1.5, flare, flare * 0.6);
      ctx.globalAlpha = 0.85;
      ctx.fillStyle = '#FFFFFF';
      drawTaperedRibbon(ctx, trail, bulletRadius * 0.8 * widthScale, 1);
      break;
    }

    case 'trail_lightning': {
      // Jagged procedural bolt refreshing every 2 frames + branching micro-forks
      const frameSeed = Math.floor(renderTime * 30);
      const zigPts: TrailPoint[] = [];
      for (let i = 0; i < trail.length; i++) {
        const p = trail[i];
        const jitter =
          i === trail.length - 1
            ? 0
            : Math.sin(frameSeed * 1.7 + i * 3.1) * bulletRadius * 1.4 * widthScale;
        zigPts.push({ x: p.x + jitter, y: p.y - jitter * 0.8 });
      }
      ctx.globalAlpha = 0.45;
      ctx.fillStyle = baseColor;
      drawTaperedRibbon(ctx, zigPts, bulletRadius * 1.8 * widthScale, 2);
      ctx.globalAlpha = 0.95;
      ctx.fillStyle = '#FFFFFF';
      drawTaperedRibbon(ctx, zigPts, bulletRadius * 0.85 * widthScale, 1);
      break;
    }

    case 'trail_ink': {
      // NEW MYTHIC: Bold sumi-e brush stroke ribbon with ink rim & dry-brush tail bristles
      ctx.globalAlpha = 0.88;
      ctx.fillStyle = '#090A0E';
      drawTaperedRibbon(ctx, trail, bulletRadius * 2.2 * widthScale, 2.5);
      ctx.globalAlpha = 0.78;
      ctx.fillStyle = isOvercharged ? '#FFB800' : '#F3F4F8';
      drawTaperedRibbon(ctx, trail, bulletRadius * 1.25 * widthScale, 1);

      // Dry-brush tail bristles
      const tail = trail[0];
      const next = trail[1];
      const ang = Math.atan2(next.y - tail.y, next.x - tail.x);
      for (let b = -1; b <= 1; b++) {
        ctx.save();
        ctx.translate(tail.x, tail.y);
        ctx.rotate(ang + b * 0.22);
        ctx.fillStyle = '#090A0E';
        ctx.fillRect(-10, -1.5, 10, 3);
        ctx.restore();
      }
      break;
    }

    case 'trail_clean':
    default: {
      // Variable-width wedge ribbon narrowing to a point
      ctx.globalAlpha = isSupercharged ? 0.68 : isOvercharged ? 0.55 : 0.45;
      ctx.fillStyle = baseColor;
      drawTaperedRibbon(ctx, trail, bulletRadius * 1.65 * widthScale, 1);
      ctx.globalAlpha = 0.75;
      ctx.fillStyle = '#FFFFFF';
      drawTaperedRibbon(ctx, trail, bulletRadius * 0.75 * widthScale, 0.5);
      break;
    }
  }

  ctx.restore();
}

/**
 * Spawns a matching mini bounce stamp at wall ricochets.
 */
export function spawnBounceStamp(
  fx: FxManager,
  trailId: TrailId,
  x: number,
  y: number,
  bounces: number,
  color: string,
): void {
  const boost = bounces >= 2 ? 1.25 : 1.0;
  switch (trailId) {
    case 'trail_dashed':
    case 'trail_ink':
      fx.spawnRing(x, y, 26 * boost, '#090A0E', 0.24, 5);
      fx.spawnParticles(x, y, 6, color, 80, 210, 3, 5.5, 0.24);
      break;
    case 'trail_prism':
      fx.spawnRing(x, y, 30 * boost, '#00E5FF', 0.2, 3);
      fx.spawnRing(x, y, 24 * boost, '#FF2E93', 0.2, 3);
      break;
    case 'trail_lightning':
      fx.spawnRing(x, y, 32 * boost, '#FFFFFF', 0.18, 3);
      fx.spawnParticles(x, y, 8, '#FFE600', 120, 300, 2.5, 4.5, 0.2);
      break;
    case 'trail_spark':
      fx.spawnParticles(x, y, 10, '#FFB800', 110, 280, 3, 5, 0.25);
      break;
    default:
      fx.spawnRing(x, y, 24 * boost, color, 0.18, 2.5);
      break;
  }
}

export function triggerKillFx(
  fx: FxManager,
  killFxId: KillFxId,
  x: number,
  y: number,
  victimColor: string,
): void {
  switch (killFxId) {
    case 'kill_glass':
      fx.spawnRing(x, y, 130, '#FFFFFF', 0.35, 5);
      fx.spawnParticles(x, y, 30, '#E8F7FF', 180, 560, 4, 8, 0.5);
      fx.spawnParticles(x, y, 16, victimColor, 140, 420, 3.5, 6.5, 0.44);
      break;
    case 'kill_ink':
      fx.spawnRing(x, y, 110, '#090A0E', 0.38, 9);
      fx.spawnRing(x, y, 125, '#FFFFFF', 0.32, 4);
      fx.spawnParticles(x, y, 24, '#FFFFFF', 140, 460, 5, 9, 0.48);
      break;
    case 'kill_mono':
      fx.invertFrames = Math.max(fx.invertFrames, 3);
      fx.spawnRing(x, y, 140, '#FFFFFF', 0.36, 6);
      fx.spawnParticles(x, y, 28, '#FFFFFF', 180, 540, 3.5, 6.5, 0.45);
      break;
    case 'kill_nova':
      fx.spawnRing(x, y, 155, '#FFE600', 0.42, 7);
      fx.spawnRing(x, y, 105, victimColor, 0.32, 5);
      fx.spawnParticles(x, y, 36, '#FFE600', 200, 600, 4, 7.5, 0.52);
      break;
    case 'kill_eclipse':
      fx.invertFrames = Math.max(fx.invertFrames, 2);
      fx.spawnRing(x, y, 145, '#FFFFFF', 0.35, 5);
      fx.spawnParticles(x, y, 28, '#FFB800', 170, 540, 3.5, 7, 0.5);
      fx.spawnParticles(x, y, 18, '#FFFFFF', 150, 460, 3, 5.5, 0.45);
      break;
    case 'kill_shard':
    default:
      fx.spawnRing(x, y, 120, victimColor, 0.38, 6);
      fx.spawnParticles(x, y, 30, victimColor, 160, 520, 4, 7, 0.48);
      fx.spawnParticles(x, y, 16, '#FFFFFF', 120, 400, 3, 5.5, 0.4);
      break;
  }
}

export function triggerParryFx(
  fx: FxManager,
  parryFxId: ParryFxId,
  x: number,
  y: number,
  reflectAngle = 0,
): void {
  fx.parryBursts.push({
    x,
    y,
    parryFxId,
    angle: reflectAngle,
    age: 0,
    duration: 0.25,
  });

  switch (parryFxId) {
    case 'parry_comic':
      fx.spawnRing(x, y, 86, '#FFE600', 0.26, 6);
      fx.spawnParticles(x, y, 20, '#FFE600', 200, 460, 4, 7, 0.28, reflectAngle, 0.8);
      break;
    case 'parry_diamond':
      fx.spawnRing(x, y, 92, '#00E5FF', 0.28, 5);
      fx.spawnParticles(x, y, 20, '#00E5FF', 180, 440, 3.5, 6, 0.28, reflectAngle, 0.7);
      break;
    case 'parry_cross':
      fx.spawnRing(x, y, 96, '#FF2E63', 0.28, 6);
      fx.spawnParticles(x, y, 22, '#FFFFFF', 220, 500, 3.5, 6.5, 0.3, reflectAngle, 0.65);
      break;
    case 'parry_chrono':
      fx.spawnRing(x, y, 98, '#00E5FF', 0.28, 5);
      fx.spawnRing(x, y, 76, '#FF2E63', 0.24, 4);
      fx.spawnParticles(x, y, 24, '#FFFFFF', 200, 500, 3.5, 6, 0.28, reflectAngle, 0.9);
      break;
    case 'parry_white':
    default:
      fx.spawnRing(x, y, 76, '#FFFFFF', 0.25, 5);
      fx.spawnRing(x, y, 54, '#FFFFFF', 0.2, 3);
      fx.spawnParticles(x, y, 16, '#FFFFFF', 180, 440, 3, 5.5, 0.26, reflectAngle, 0.55);
      break;
  }
}

export interface ParryBurstEffect {
  x: number;
  y: number;
  parryFxId: ParryFxId;
  angle: number;
  age: number;
  duration: number;
}

export function paintParryBurst(ctx: CanvasRenderingContext2D, p: ParryBurstEffect): void {
  const t = Math.min(1, p.age / p.duration);
  const alpha = 1 - t;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.globalAlpha = alpha;

  // High-speed directional smear cone along reflected vector
  ctx.save();
  ctx.rotate(p.angle);
  ctx.fillStyle = p.parryFxId === 'parry_chrono' ? '#00E5FF' : '#FFFFFF';
  ctx.beginPath();
  ctx.moveTo(46 + t * 55, 0);
  ctx.lineTo(10, -14 * (1 - t));
  ctx.lineTo(10, 14 * (1 - t));
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  switch (p.parryFxId) {
    case 'parry_comic': {
      // 12-spike manga starburst
      const spikes = 12;
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = '#090A0E';
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (let i = 0; i < spikes * 2; i++) {
        const a = (i / (spikes * 2)) * Math.PI * 2;
        const r = i % 2 === 0 ? 48 + t * 24 : 20;
        const px = Math.cos(a) * r;
        const py = Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }

    case 'parry_diamond': {
      // Nested rotating 4-point flares + lens-cross spikes
      ctx.rotate(t * 2.2);
      ctx.fillStyle = '#00E5FF';
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2.5;
      const rOuter = 54 * (1 - t * 0.4);
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        const r = i % 2 === 0 ? rOuter : 10;
        if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }

    case 'parry_cross': {
      // Dual curved X-cut sword slash arcs
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 5 * (1 - t);
      for (const rot of [-0.7, 0.7]) {
        ctx.save();
        ctx.rotate(p.angle + rot);
        ctx.beginPath();
        ctx.arc(0, 0, 36 + t * 22, -0.9, 0.9);
        ctx.stroke();
        ctx.restore();
      }
      break;
    }

    case 'parry_chrono': {
      // Polygonal glass-crack web + chromatic snap ring
      ctx.strokeStyle = '#FF2E63';
      ctx.lineWidth = 2.5;
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + p.angle;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * (35 + t * 30), Math.sin(a) * (35 + t * 30));
        ctx.stroke();
      }
      const snapR = t < 0.35 ? 48 * (1 - t) : 16 + (t - 0.35) * 90;
      ctx.strokeStyle = '#00E5FF';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(0, 0, snapR, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }

    default:
      break;
  }

  ctx.restore();
}

export function getBotCosmeticLoadout(tier: BotTier, seed: number): EquippedLoadout {
  if (tier === 'ROOKIE') {
    return {
      skin: 'skin_default',
      trail: 'trail_clean',
      killFx: 'kill_shard',
      parryFx: 'parry_white',
    };
  }

  let rng = seed | 0;
  const pickFrom = <T extends string>(items: readonly T[]): T => {
    const res = mulberry32Next(rng);
    rng = res.nextState;
    return items[Math.floor(res.value * items.length)] ?? items[0];
  };

  const skins = COSMETIC_CATALOG.filter((c) => c.category === 'skin' && c.price > 0).map(
    (c) => c.id as SkinId,
  );
  const trails = COSMETIC_CATALOG.filter((c) => c.category === 'trail' && c.price > 0).map(
    (c) => c.id as TrailId,
  );
  const kills = COSMETIC_CATALOG.filter((c) => c.category === 'killFx' && c.price > 0).map(
    (c) => c.id as KillFxId,
  );
  const parries = COSMETIC_CATALOG.filter((c) => c.category === 'parryFx' && c.price > 0).map(
    (c) => c.id as ParryFxId,
  );

  return {
    skin: pickFrom(skins),
    trail: pickFrom(trails),
    killFx: pickFrom(kills),
    parryFx: pickFrom(parries),
  };
}

export interface MorphFragment {
  angle: number;
  speed: number;
  rot: number;
  vRot: number;
  size: number;
  sides: number;
  color: string;
}

export interface DeathMorphEffect {
  x: number;
  y: number;
  radius: number;
  color: string;
  skinId: SkinId;
  killFxId: KillFxId;
  impactAngle: number;
  age: number;
  duration: number;
  fragments: MorphFragment[];
}

export function createDeathMorphEffect(
  x: number,
  y: number,
  radius: number,
  color: string,
  skinId: SkinId,
  killFxId: KillFxId,
  impactAngle: number,
): DeathMorphEffect {
  const fragCount = killFxId === 'kill_glass' ? 10 : 8;
  const fragments: MorphFragment[] = [];
  for (let i = 0; i < fragCount; i++) {
    const a = (i / fragCount) * Math.PI * 2 + (i % 2 === 0 ? 0.14 : -0.14);
    fragments.push({
      angle: a,
      speed: 130 + (i % 3) * 75,
      rot: a,
      vRot: (i % 2 === 0 ? 1 : -1) * (5 + (i % 4) * 2),
      size: radius * (0.35 + (i % 3) * 0.12),
      sides: killFxId === 'kill_glass' ? 3 : 4,
      color: i % 3 === 0 ? '#FFFFFF' : killFxId === 'kill_nova' ? '#FFE600' : color,
    });
  }

  return {
    x,
    y,
    radius,
    color,
    skinId,
    killFxId,
    impactAngle,
    age: 0,
    duration: 0.65,
    fragments,
  };
}

function drawPolygon24(
  ctx: CanvasRenderingContext2D,
  radiusFn: (theta: number, idx: number) => number,
  fill: string,
  stroke?: string,
  lineWidth = 3,
): void {
  const N = 24;
  ctx.beginPath();
  for (let i = 0; i < N; i++) {
    const theta = (i / N) * Math.PI * 2;
    const r = radiusFn(theta, i);
    const px = Math.cos(theta) * r;
    const py = Math.sin(theta) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
}

export function paintDeathMorph(ctx: CanvasRenderingContext2D, m: DeathMorphEffect): void {
  const { age, duration, radius, color, killFxId, impactAngle } = m;
  if (age >= duration) return;

  ctx.save();
  ctx.translate(m.x, m.y);

  // Radiating comic impact speedlines (0–140ms)
  if (age < 0.14) {
    const slAlpha = 1 - age / 0.14;
    ctx.save();
    ctx.globalAlpha = slAlpha * 0.85;
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2.5;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + impactAngle;
      const r0 = radius * 1.15;
      const r1 = radius * (2.2 + (i % 3) * 0.6);
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
      ctx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Floor aftermath decal (fading across 0.6s)
  if (age >= 0.08) {
    const decalAlpha = Math.max(0, 1 - (age - 0.08) / 0.57) * 0.36;
    ctx.save();
    ctx.globalAlpha = decalAlpha;
    ctx.fillStyle = killFxId === 'kill_ink' ? '#090A0E' : color;
    drawPolygon24(
      ctx,
      (th) => radius * (1.25 + 0.25 * Math.sin(th * 4 + impactAngle)),
      killFxId === 'kill_ink' ? '#090A0E' : color,
    );
    ctx.restore();
  }

  // Stage 1 (0–90ms): Impact Squash & Flash
  if (age < 0.09) {
    ctx.rotate(impactAngle);
    ctx.scale(0.62, 1.45);
    paintPuckSkin(ctx, m.skinId, radius, color, true, age, 1);
    ctx.restore();
    return;
  }

  // Stage 2 (90–340ms): 24-vertex Unstable Geometry Morph
  if (age < 0.34) {
    const t2 = (age - 0.09) / 0.25;

    switch (killFxId) {
      case 'kill_eclipse': {
        // Diagonal razor-white slash slices puck into two sliding halves
        ctx.save();
        ctx.rotate(impactAngle);
        const slide = t2 * 18;
        for (const half of [-1, 1]) {
          ctx.save();
          ctx.translate(half * 4, half * slide);
          ctx.beginPath();
          if (half < 0) ctx.rect(-radius * 1.6, -radius * 1.6, radius * 3.2, radius * 1.6);
          else ctx.rect(-radius * 1.6, 0, radius * 3.2, radius * 1.6);
          ctx.clip();
          paintPuckSkin(ctx, m.skinId, radius, color, t2 < 0.35, age, 1);
          ctx.restore();
        }
        // Razor slash line
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 4 * (1 - t2 * 0.5);
        ctx.beginPath();
        ctx.moveTo(-radius * 2.2, 0);
        ctx.lineTo(radius * 2.2, 0);
        ctx.stroke();
        ctx.restore();
        break;
      }

      case 'kill_glass': {
        const swell = 1 + 0.16 * Math.sin(t2 * Math.PI);
        if (t2 < 0.6) {
          drawPolygon24(
            ctx,
            (_th, i) => radius * swell * (i % 4 === 0 ? 1.06 : 0.97),
            '#E8F7FF',
            '#090A0E',
            3,
          );
          ctx.strokeStyle = '#090A0E';
          ctx.lineWidth = 2.5;
          const reach = radius * (0.3 + t2 * 1.15);
          for (let k = 0; k < 5; k++) {
            const a = (k / 5) * Math.PI * 2 + impactAngle;
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.lineTo(Math.cos(a) * reach * 0.55, Math.sin(a) * reach * 0.55);
            ctx.lineTo(Math.cos(a + 0.35) * reach, Math.sin(a + 0.35) * reach);
            ctx.stroke();
          }
        } else {
          paintMorphFragments(ctx, m, ((t2 - 0.6) / 0.4) * 0.25, 1.0);
        }
        break;
      }

      case 'kill_ink': {
        ctx.globalAlpha = 1 - t2 * 0.25;
        drawPolygon24(
          ctx,
          (th) =>
            radius *
            (1 +
              0.38 * t2 * Math.sin(th * 3 + t2 * 5) +
              0.24 * t2 * Math.cos(th * 5 - t2 * 4)),
          '#090A0E',
          '#FFFFFF',
          3,
        );
        break;
      }

      case 'kill_mono': {
        if (t2 < 0.65) {
          const c = t2 / 0.65;
          ctx.scale(1 + c * 1.9, Math.max(0.06, 1 - c * 0.94));
          drawPolygon24(ctx, () => radius, '#FFFFFF', '#090A0E', 2);
        } else {
          const crossT = (t2 - 0.65) / 0.35;
          drawPolygon24(
            ctx,
            (_th, i) => (i % 6 === 0 ? radius * (1.8 + crossT * 0.9) : radius * 0.22),
            '#FFFFFF',
            '#090A0E',
            3,
          );
        }
        break;
      }

      case 'kill_nova': {
        if (t2 < 0.45) {
          const r = radius * (1 - (t2 / 0.45) * 0.75);
          drawPolygon24(ctx, () => r, '#FFFFFF', '#FFE600', 4);
        } else {
          const b = (t2 - 0.45) / 0.55;
          for (let ring = 0; ring < 3; ring++) {
            const rr = radius * (0.6 + b * (2.2 + ring * 0.9));
            ctx.globalAlpha = Math.max(0, 1 - b * 0.7);
            ctx.strokeStyle = ring === 0 ? '#FFFFFF' : ring === 1 ? '#FFE600' : color;
            ctx.lineWidth = 4 - ring;
            ctx.beginPath();
            for (let i = 0; i <= 24; i++) {
              const th = (i / 24) * Math.PI * 2;
              const wobble = 1 + 0.14 * Math.sin(th * 4 + ring * 2 + b * 8);
              const px = Math.cos(th) * rr * wobble;
              const py = Math.sin(th) * rr * wobble;
              if (i === 0) ctx.moveTo(px, py);
              else ctx.lineTo(px, py);
            }
            ctx.stroke();
          }
        }
        break;
      }

      case 'kill_shard':
      default: {
        ctx.rotate(t2 * 0.9);
        drawPolygon24(
          ctx,
          (_th, i) =>
            i % 2 === 0
              ? radius * (1 + t2 * 0.65)
              : radius * Math.max(0.28, 1 - t2 * 0.58),
          color,
          '#FFFFFF',
          3,
        );
        break;
      }
    }

    ctx.restore();
    return;
  }

  // Stage 3 (340–650ms): Residual Dissolve
  const t3 = (age - 0.34) / 0.31;
  const scale = Math.max(0, 1 - t3);
  ctx.globalAlpha = scale;

  if (killFxId === 'kill_ink') {
    drawPolygon24(
      ctx,
      (th) =>
        radius *
        (1.1 + 0.35 * Math.sin(th * 3 + 5) + 0.22 * Math.cos(th * 5 - 4)) *
        (0.85 + 0.15 * scale),
      '#090A0E',
      '#FFFFFF',
      2.5,
    );
  } else {
    paintMorphFragments(ctx, m, 0.25 + t3 * 0.45, scale);
  }

  ctx.restore();
}

function paintMorphFragments(
  ctx: CanvasRenderingContext2D,
  m: DeathMorphEffect,
  travelSec: number,
  scale: number,
): void {
  for (const f of m.fragments) {
    const fx = Math.cos(f.angle) * f.speed * travelSec;
    const fy = Math.sin(f.angle) * f.speed * travelSec;
    const sz = f.size * scale;
    if (sz <= 0.5) continue;

    ctx.save();
    ctx.translate(fx, fy);
    ctx.rotate(f.rot + f.vRot * travelSec);
    ctx.fillStyle = f.color;
    ctx.strokeStyle = '#090A0E';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let s = 0; s < f.sides; s++) {
      const a = (s / f.sides) * Math.PI * 2;
      const px = Math.cos(a) * sz;
      const py = Math.sin(a) * sz;
      if (s === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}
