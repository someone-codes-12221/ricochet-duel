import type { Player } from '../sim/types';

export interface VirtualStickState {
  active: boolean;
  originX: number;
  originY: number;
  currentX: number;
  currentY: number;
  maxRadius: number;
  cancelled?: boolean;
}

export interface DashButtonState {
  x: number;
  y: number;
  radius: number;
  pressed: boolean;
}

export interface TouchOverlayState {
  enabled: boolean;
  leftStick: VirtualStickState;
  rightStick: VirtualStickState;
  dashButton: DashButtonState;
}

const FONT_FAMILY = 'system-ui, "Space Grotesk", -apple-system, BlinkMacSystemFont, sans-serif';

export function renderTouchOverlay(
  ctx: CanvasRenderingContext2D,
  _cssW: number,
  cssH: number,
  dpr: number,
  touchState: TouchOverlayState,
  player: Player,
): void {
  if (!touchState.enabled) return;

  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  // 1. Left Move Joystick
  if (touchState.leftStick.active) {
    drawJoystick(ctx, touchState.leftStick, '#00E5FF', false);
  } else {
    // Subtle idle hint in bottom-left
    const hintX = Math.max(74, touchState.dashButton.x * 0.14);
    const hintY = cssH - 86;
    ctx.save();
    ctx.globalAlpha = 0.22;
    ctx.strokeStyle = '#00E5FF';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 6]);
    ctx.beginPath();
    ctx.arc(hintX, hintY, 38, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.font = `900 11px ${FONT_FAMILY}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText('MOVE', hintX, hintY);
    ctx.restore();
  }

  // 2. Right Aim-and-Release Joystick
  if (touchState.rightStick.active) {
    const color = touchState.rightStick.cancelled ? '#FF3B30' : '#FFB800';
    drawJoystick(ctx, touchState.rightStick, color, true);
  }

  // 3. Large DASH / PARRY Button (>= 68px diameter)
  const db = touchState.dashButton;
  const ready = player.dashCooldown <= 0;
  const activeParry = player.parryTimer > 0;

  ctx.save();
  ctx.beginPath();
  ctx.arc(db.x, db.y, db.radius, 0, Math.PI * 2);
  ctx.fillStyle = db.pressed
    ? '#FFFFFF'
    : activeParry
      ? '#00E5FF'
      : ready
        ? 'rgba(17, 19, 25, 0.88)'
        : 'rgba(17, 19, 25, 0.65)';
  ctx.fill();

  // Outer border
  ctx.lineWidth = 3;
  ctx.strokeStyle = db.pressed ? '#00E5FF' : ready ? '#00E5FF' : '#3A4258';
  ctx.stroke();

  // Radial cooldown ring
  if (!ready && player.dashCooldownDuration > 0) {
    const frac = 1 - player.dashCooldown / player.dashCooldownDuration;
    ctx.beginPath();
    ctx.arc(
      db.x,
      db.y,
      db.radius + 5,
      -Math.PI / 2,
      -Math.PI / 2 + frac * Math.PI * 2,
    );
    ctx.strokeStyle = '#FFB800';
    ctx.lineWidth = 4;
    ctx.stroke();
  }

  ctx.font = `900 13px ${FONT_FAMILY}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = db.pressed ? '#090A0E' : ready ? '#FFFFFF' : '#7D879E';
  ctx.fillText('DASH', db.x, db.y - 7);
  ctx.font = `700 10px ${FONT_FAMILY}`;
  ctx.fillStyle = db.pressed ? '#090A0E' : ready ? '#00E5FF' : '#525B70';
  ctx.fillText('PARRY', db.x, db.y + 8);
  ctx.restore();

  ctx.restore();
}

function drawJoystick(
  ctx: CanvasRenderingContext2D,
  stick: VirtualStickState,
  color: string,
  isAimStick: boolean,
): void {
  const dx = stick.currentX - stick.originX;
  const dy = stick.currentY - stick.originY;
  const dist = Math.hypot(dx, dy);
  const clampedDist = Math.min(dist, stick.maxRadius);
  const angle = Math.atan2(dy, dx);
  const knobX = stick.originX + Math.cos(angle) * clampedDist;
  const knobY = stick.originY + Math.sin(angle) * clampedDist;

  ctx.save();

  // Base ring
  ctx.fillStyle = 'rgba(9, 10, 14, 0.45)';
  ctx.beginPath();
  ctx.arc(stick.originX, stick.originY, stick.maxRadius, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = color;
  ctx.globalAlpha = 0.7;
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // Cancel zone ring for right aim stick
  if (isAimStick) {
    const cancelRadius = stick.maxRadius * 0.22;
    ctx.beginPath();
    ctx.arc(stick.originX, stick.originY, cancelRadius, 0, Math.PI * 2);
    ctx.strokeStyle = stick.cancelled ? '#FF3B30' : '#FFFFFF';
    ctx.globalAlpha = stick.cancelled ? 0.9 : 0.35;
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  // Thumb knob
  ctx.globalAlpha = 0.92;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(knobX, knobY, 22, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  if (isAimStick && stick.cancelled) {
    ctx.font = `900 11px ${FONT_FAMILY}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillStyle = '#FF3B30';
    ctx.fillText('CANCEL', stick.originX, stick.originY - stick.maxRadius - 8);
  }

  ctx.restore();
}
