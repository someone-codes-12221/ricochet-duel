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

/**
 * Draws a puck body centered at (0, 0) using the equipped SkinId.
 */
export function paintPuckSkin(
  ctx: CanvasRenderingContext2D,
  skinId: SkinId,
  radius: number,
  baseColor: string,
  isDashing: boolean,
  renderTime: number,
  rotationDir = 1,
): void {
  const fill = isDashing ? '#FFFFFF' : baseColor;

  switch (skinId) {
    case 'skin_hex': {
      // Hexagonal outer armor + rotating inner hex
      ctx.fillStyle = fill;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3 + Math.PI / 6;
        const px = Math.cos(a) * (radius + 1);
        const py = Math.sin(a) * (radius + 1);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();

      ctx.save();
      ctx.rotate(renderTime * 0.9 * rotationDir);
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        const px = Math.cos(a) * (radius * 0.56);
        const py = Math.sin(a) * (radius * 0.56);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
      ctx.restore();
      break;
    }

    case 'skin_ceramic': {
      // Porcelain shell with gold kintsugi crack veins
      ctx.fillStyle = isDashing ? '#FFFFFF' : '#F3F4F8';
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = baseColor;
      ctx.lineWidth = 3.5;
      ctx.stroke();

      // Gold crack lines
      ctx.strokeStyle = '#FFB800';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-radius * 0.7, -radius * 0.3);
      ctx.lineTo(-radius * 0.1, radius * 0.05);
      ctx.lineTo(radius * 0.65, -radius * 0.35);
      ctx.moveTo(-radius * 0.1, radius * 0.05);
      ctx.lineTo(radius * 0.15, radius * 0.75);
      ctx.stroke();
      break;
    }

    case 'skin_pixel': {
      // Stepped 8-bit pixel circle & square pixel core
      const r = radius;
      ctx.fillStyle = fill;
      ctx.fillRect(-r * 0.65, -r, r * 1.3, r * 2);
      ctx.fillRect(-r, -r * 0.65, r * 2, r * 1.3);

      ctx.fillStyle = '#FFFFFF';
      const c = r * 0.42;
      ctx.fillRect(-c, -c, c * 2, c * 2);
      ctx.fillStyle = fill;
      ctx.fillRect(-c * 0.45, -c * 0.45, c * 0.9, c * 0.9);
      break;
    }

    case 'skin_reticle': {
      // Precision sniper rangefinder ring
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.rotate(renderTime * 1.2 * rotationDir);
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, radius * 0.64, 0, Math.PI * 2);
      ctx.stroke();

      // 4 cardinal ticks
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * (radius * 0.36), Math.sin(a) * (radius * 0.36));
        ctx.lineTo(Math.cos(a) * (radius * 0.88), Math.sin(a) * (radius * 0.88));
        ctx.stroke();
      }
      ctx.restore();
      break;
    }

    case 'skin_crown': {
      // Gilded gold trim + 3-point crown crest
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#FFB800';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(0, 0, radius - 1, 0, Math.PI * 2);
      ctx.stroke();

      // 3-point crown in center
      ctx.fillStyle = '#FFE600';
      ctx.beginPath();
      ctx.moveTo(-radius * 0.48, radius * 0.28);
      ctx.lineTo(-radius * 0.52, -radius * 0.25);
      ctx.lineTo(-radius * 0.2, 0);
      ctx.lineTo(0, -radius * 0.42);
      ctx.lineTo(radius * 0.2, 0);
      ctx.lineTo(radius * 0.52, -radius * 0.25);
      ctx.lineTo(radius * 0.48, radius * 0.28);
      ctx.closePath();
      ctx.fill();
      break;
    }

    case 'skin_default':
    default: {
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, Math.PI * 2);
      ctx.fill();

      // Counter-rotating inner geometric segmented ring
      ctx.save();
      ctx.rotate(renderTime * 0.9 * rotationDir);
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 3;
      for (let seg = 0; seg < 3; seg++) {
        const a0 = seg * ((Math.PI * 2) / 3);
        ctx.beginPath();
        ctx.arc(0, 0, radius * 0.56, a0, a0 + 1.35);
        ctx.stroke();
      }
      ctx.restore();
      break;
    }
  }
}

/**
 * Draws a bullet's trail using the equipped TrailId.
 */
export function paintBulletTrail(
  ctx: CanvasRenderingContext2D,
  trailId: TrailId,
  trail: TrailPoint[],
  baseColor: string,
  bulletRadius: number,
  isSupercharged: boolean,
  renderTime: number,
): void {
  if (trail.length < 2) return;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  switch (trailId) {
    case 'trail_dashed': {
      ctx.strokeStyle = baseColor;
      ctx.lineWidth = bulletRadius * (isSupercharged ? 1.5 : 1.1);
      ctx.globalAlpha = 0.72;
      ctx.setLineDash([7, 7]);
      ctx.beginPath();
      ctx.moveTo(trail[0].x, trail[0].y);
      for (let i = 1; i < trail.length; i++) ctx.lineTo(trail[i].x, trail[i].y);
      ctx.stroke();
      break;
    }

    case 'trail_spark': {
      for (let i = 0; i < trail.length - 1; i++) {
        const frac = (i + 1) / trail.length;
        const pt = trail[i];
        const sz = bulletRadius * 0.85 * frac;
        ctx.globalAlpha = frac * 0.75;
        ctx.fillStyle = i % 2 === 0 ? '#FFFFFF' : baseColor;
        ctx.save();
        ctx.translate(pt.x, pt.y);
        ctx.rotate(Math.PI / 4 + i * 0.5);
        ctx.fillRect(-sz, -sz, sz * 2, sz * 2);
        ctx.restore();
      }
      break;
    }

    case 'trail_prism': {
      const offsets = [
        { dx: -2.5, dy: -2.5, color: '#00E5FF' },
        { dx: 2.5, dy: 2.5, color: '#FF2E63' },
      ];
      for (const off of offsets) {
        ctx.strokeStyle = off.color;
        ctx.lineWidth = bulletRadius * 0.9;
        ctx.globalAlpha = 0.55;
        ctx.beginPath();
        ctx.moveTo(trail[0].x + off.dx, trail[0].y + off.dy);
        for (let i = 1; i < trail.length; i++) {
          ctx.lineTo(trail[i].x + off.dx, trail[i].y + off.dy);
        }
        ctx.stroke();
      }
      break;
    }

    case 'trail_lightning': {
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = bulletRadius * 0.9;
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.moveTo(trail[0].x, trail[0].y);
      for (let i = 1; i < trail.length; i++) {
        const jitter = ((i % 2 === 0 ? 1 : -1) * Math.sin(renderTime * 40 + i)) * 5;
        ctx.lineTo(trail[i].x + jitter, trail[i].y - jitter);
      }
      ctx.stroke();

      ctx.strokeStyle = baseColor;
      ctx.lineWidth = bulletRadius * 1.5;
      ctx.globalAlpha = 0.35;
      ctx.stroke();
      break;
    }

    case 'trail_clean':
    default: {
      ctx.strokeStyle = baseColor;
      ctx.lineWidth = isSupercharged ? bulletRadius * 1.6 : bulletRadius * 1.1;
      ctx.globalAlpha = isSupercharged ? 0.6 : 0.4;
      ctx.beginPath();
      ctx.moveTo(trail[0].x, trail[0].y);
      for (let i = 1; i < trail.length; i++) ctx.lineTo(trail[i].x, trail[i].y);
      ctx.stroke();
      break;
    }
  }

  ctx.restore();
}

export function triggerKillFx(
  fx: FxManager,
  killFxId: KillFxId,
  x: number,
  y: number,
  victimColor: string,
): void {
  switch (killFxId) {
    case 'kill_glass': {
      fx.spawnRing(x, y, 130, '#FFFFFF', 0.35, 5);
      fx.spawnParticles(x, y, 36, '#E8F7FF', 180, 560, 5, 9, 0.52);
      fx.spawnParticles(x, y, 18, victimColor, 140, 420, 4, 7, 0.44);
      break;
    }
    case 'kill_ink': {
      fx.spawnRing(x, y, 110, '#090A0E', 0.38, 10);
      fx.spawnRing(x, y, 125, '#FFFFFF', 0.32, 4);
      fx.spawnParticles(x, y, 28, '#FFFFFF', 140, 480, 6, 11, 0.48);
      fx.spawnParticles(x, y, 20, victimColor, 120, 380, 5, 8, 0.44);
      break;
    }
    case 'kill_mono': {
      fx.invertFrames = Math.max(fx.invertFrames, 4);
      fx.spawnRing(x, y, 140, '#FFFFFF', 0.36, 7);
      fx.spawnRing(x, y, 90, '#FFFFFF', 0.28, 4);
      fx.spawnParticles(x, y, 30, '#FFFFFF', 180, 540, 4, 7, 0.45);
      break;
    }
    case 'kill_nova': {
      fx.spawnRing(x, y, 155, '#FFE600', 0.42, 7);
      fx.spawnRing(x, y, 105, victimColor, 0.32, 5);
      fx.spawnParticles(x, y, 42, '#FFE600', 200, 600, 4, 8, 0.52);
      fx.spawnParticles(x, y, 24, '#FFFFFF', 160, 480, 3, 6, 0.44);
      break;
    }
    case 'kill_shard':
    default: {
      fx.spawnRing(x, y, 120, victimColor, 0.38, 6);
      fx.spawnParticles(x, y, 34, victimColor, 160, 520, 4, 7.5, 0.48);
      fx.spawnParticles(x, y, 16, '#FFFFFF', 120, 400, 3, 5.5, 0.4);
      break;
    }
  }
}

export function triggerParryFx(
  fx: FxManager,
  parryFxId: ParryFxId,
  x: number,
  y: number,
): void {
  switch (parryFxId) {
    case 'parry_comic': {
      fx.spawnRing(x, y, 86, '#FFE600', 0.26, 6);
      fx.spawnParticles(x, y, 24, '#FFE600', 200, 480, 4, 7, 0.28);
      break;
    }
    case 'parry_diamond': {
      fx.spawnRing(x, y, 92, '#00E5FF', 0.28, 5);
      fx.spawnRing(x, y, 62, '#FFFFFF', 0.22, 4);
      fx.spawnParticles(x, y, 22, '#00E5FF', 180, 440, 3.5, 6, 0.28);
      break;
    }
    case 'parry_cross': {
      fx.spawnRing(x, y, 96, '#FF2E63', 0.28, 6);
      fx.spawnRing(x, y, 70, '#FFFFFF', 0.22, 4);
      fx.spawnParticles(x, y, 26, '#FFFFFF', 220, 520, 3.5, 6.5, 0.3);
      break;
    }
    case 'parry_white':
    default: {
      fx.spawnRing(x, y, 76, '#FFFFFF', 0.25, 5);
      fx.spawnParticles(x, y, 18, '#FFFFFF', 180, 440, 3, 5.5, 0.28);
      break;
    }
  }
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
  const fragCount = killFxId === 'kill_glass' ? 9 : 8;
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

  // Stage 1 (0–90ms): Impact Squash & Flash perpendicular to bullet hit vector
  if (age < 0.09) {
    ctx.rotate(impactAngle);
    ctx.scale(0.62, 1.45);
    paintPuckSkin(ctx, m.skinId, radius, color, true, age, 1);
    ctx.restore();
    return;
  }

  // Stage 2 (90–340ms): 24-vertex Unstable Geometry Morph
  if (age < 0.34) {
    const t2 = (age - 0.09) / 0.25; // 0..1

    switch (killFxId) {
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
          // Branching black/white fracture lines crawling across surface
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
          // Split into sharp angular wedges
          const splitFrac = (t2 - 0.6) / 0.4;
          paintMorphFragments(ctx, m, splitFrac * 0.25, 1.0);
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
          color,
          '#090A0E',
          4,
        );
        break;
      }

      case 'kill_mono': {
        if (t2 < 0.65) {
          // CRT collapse into razor-thin blazing white horizontal energy slit
          const c = t2 / 0.65;
          const sx = 1 + c * 1.9;
          const sy = Math.max(0.06, 1 - c * 0.94);
          ctx.scale(sx, sy);
          drawPolygon24(ctx, () => radius, '#FFFFFF', '#090A0E', 2);
        } else {
          // Snap into 4-point inverted flash cross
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
          // Implode tightly into bright amber/white singularity dot
          const imp = t2 / 0.45;
          const r = radius * (1 - imp * 0.75);
          drawPolygon24(ctx, () => r, '#FFFFFF', '#FFE600', 4);
        } else {
          // Burst outward into 3 morphing, distorting shockwave rings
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
        // Circle morphs into jagged crystalline multi-point star and twists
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

  // Stage 3 (340–650ms): Residual Dissolve — morph fragments shrink cleanly to zero
  const t3 = (age - 0.34) / 0.31; // 0..1
  const scale = Math.max(0, 1 - t3);
  ctx.globalAlpha = scale;

  if (killFxId === 'kill_ink') {
    // Organic ink splatter fades cleanly on arena floor
    drawPolygon24(
      ctx,
      (th) =>
        radius *
        (1.1 + 0.35 * Math.sin(th * 3 + 5) + 0.22 * Math.cos(th * 5 - 4)) *
        (0.85 + 0.15 * scale),
      color,
      '#090A0E',
      3,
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

