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
