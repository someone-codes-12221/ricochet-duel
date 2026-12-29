import type { ViewportTransform } from '../render/canvas';
import type { TouchOverlayState } from '../render/touchOverlay';
import type { GameState, PlayerInput } from '../sim/types';

export interface LogicalPointerMapper {
  clientToLogical(clientX: number, clientY: number): { x: number; y: number };
  transform: ViewportTransform;
}

const LEFT_DEADZONE = 0.12;
const RIGHT_CANCEL_FRAC = 0.22;
const STICK_MAX_RADIUS = 56;
const DASH_BUTTON_RADIUS = 38; // 76px diameter (>= 68px)

export class InputController {
  private keys = new Set<string>();
  private pointerX = 640;
  private pointerY = 360;
  private mouseLeftDown = false;
  private mouseRightDown = false;
  private p1MouseAimActive = false;

  private p1LastAimAngle = 0;
  private lastValidAimAngle = 0;
  private p2LastAimAngle = Math.PI;

  private touchUiEnabled: boolean;
  private leftPointerId: number | null = null;
  private rightPointerId: number | null = null;
  private dashPointerId: number | null = null;
  private pendingTouchFire = false;
  private pendingTouchAimAngle: number | null = null;

  private leftStick = {
    active: false,
    originX: 0,
    originY: 0,
    currentX: 0,
    currentY: 0,
    maxRadius: STICK_MAX_RADIUS,
  };

  private rightStick = {
    active: false,
    originX: 0,
    originY: 0,
    currentX: 0,
    currentY: 0,
    maxRadius: STICK_MAX_RADIUS,
    cancelled: true,
  };

  private mapper: LogicalPointerMapper;
  private canvas: HTMLCanvasElement;
  private onCanvasClick?: (logicalX: number, logicalY: number) => boolean;
  private onRematchKey?: () => void;

  constructor(
    canvas: HTMLCanvasElement,
    mapper: LogicalPointerMapper,
    callbacks: {
      onCanvasClick?: (logicalX: number, logicalY: number) => boolean;
      onRematchKey?: () => void;
    } = {},
  ) {
    this.canvas = canvas;
    this.mapper = mapper;
    this.onCanvasClick = callbacks.onCanvasClick;
    this.onRematchKey = callbacks.onRematchKey;

    // Coarse pointer detection (never rely on ontouchstart alone)
    this.touchUiEnabled = window.matchMedia('(pointer: coarse)').matches;

    this.bindKeyboard();
    this.bindPointerEvents();
  }

  private bindKeyboard(): void {
    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
      this.keys.add(e.code);

      if (e.code === 'KeyF' || e.code === 'KeyG') {
        this.p1MouseAimActive = false;
      }
      if (e.code === 'KeyR' && this.onRematchKey) {
        this.onRematchKey();
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    window.addEventListener('blur', () => {
      this.keys.clear();
      this.mouseLeftDown = false;
      this.mouseRightDown = false;
      this.clearAllTouchPointers();
    });
  }

  private bindPointerEvents(): void {
    this.canvas.addEventListener('pointerdown', (e) => {
      const rect = this.canvas.getBoundingClientRect();
      const cx = e.clientX - rect.left;
      const cy = e.clientY - rect.top;
      const logical = this.mapper.clientToLogical(e.clientX, e.clientY);

      this.pointerX = logical.x;
      this.pointerY = logical.y;

      // Always check HUD / overlay buttons first
      if (e.button === 0 && this.onCanvasClick && this.onCanvasClick(logical.x, logical.y)) {
        return;
      }

      if (this.touchUiEnabled || e.pointerType === 'touch') {
        e.preventDefault();
        try {
          this.canvas.setPointerCapture(e.pointerId);
        } catch {
          // Ignore if capture is unsupported
        }

        // 1. Check DASH / PARRY button hit-test
        const db = this.getDashButtonPosition();
        const distToDash = Math.hypot(cx - db.x, cy - db.y);
        if (distToDash <= db.radius + 12 && this.dashPointerId === null) {
          this.dashPointerId = e.pointerId;
          return;
        }

        // 2. Left 45% -> Move Stick
        const { cssW } = this.mapper.transform;
        if (cx <= cssW * 0.45 && this.leftPointerId === null) {
          this.leftPointerId = e.pointerId;
          this.leftStick.active = true;
          this.leftStick.originX = cx;
          this.leftStick.originY = cy;
          this.leftStick.currentX = cx;
          this.leftStick.currentY = cy;
          return;
        }

        // 3. Right 45% -> Aim-and-Release Stick
        if (cx >= cssW * 0.55 && this.rightPointerId === null) {
          this.rightPointerId = e.pointerId;
          this.rightStick.active = true;
          this.rightStick.originX = cx;
          this.rightStick.originY = cy;
          this.rightStick.currentX = cx;
          this.rightStick.currentY = cy;
          this.rightStick.cancelled = true;
          return;
        }
        return;
      }

      // Desktop mouse controls
      if (e.button === 0) {
        this.p1MouseAimActive = true;
        this.mouseLeftDown = true;
      } else if (e.button === 2) {
        this.p1MouseAimActive = true;
        this.mouseRightDown = true;
      }
    });

    this.canvas.addEventListener('pointermove', (e) => {
      const rect = this.canvas.getBoundingClientRect();
      const cx = e.clientX - rect.left;
      const cy = e.clientY - rect.top;

      if (e.pointerId === this.leftPointerId) {
        this.leftStick.currentX = cx;
        this.leftStick.currentY = cy;
        return;
      }

      if (e.pointerId === this.rightPointerId) {
        this.rightStick.currentX = cx;
        this.rightStick.currentY = cy;
        const dx = cx - this.rightStick.originX;
        const dy = cy - this.rightStick.originY;
        const dist = Math.hypot(dx, dy);
        this.rightStick.cancelled = dist < this.rightStick.maxRadius * RIGHT_CANCEL_FRAC;
        if (!this.rightStick.cancelled) {
          this.lastValidAimAngle = Math.atan2(dy, dx);
          this.p1LastAimAngle = this.lastValidAimAngle;
        }
        return;
      }

      if (!this.touchUiEnabled && e.pointerType === 'mouse') {
        const logical = this.mapper.clientToLogical(e.clientX, e.clientY);
        this.pointerX = logical.x;
        this.pointerY = logical.y;
        this.p1MouseAimActive = true;
      }
    });

    const handlePointerEnd = (e: PointerEvent, isCancel: boolean): void => {
      if (e.pointerId === this.leftPointerId) {
        this.leftPointerId = null;
        this.leftStick.active = false;
      } else if (e.pointerId === this.rightPointerId) {
        if (!isCancel && !this.rightStick.cancelled) {
          this.pendingTouchFire = true;
          this.pendingTouchAimAngle = this.lastValidAimAngle;
        }
        this.rightPointerId = null;
        this.rightStick.active = false;
        this.rightStick.cancelled = true;
      } else if (e.pointerId === this.dashPointerId) {
        this.dashPointerId = null;
      }

      if (!this.touchUiEnabled && e.pointerType === 'mouse') {
        if (e.button === 0) this.mouseLeftDown = false;
        if (e.button === 2) this.mouseRightDown = false;
      }
    };

    window.addEventListener('pointerup', (e) => handlePointerEnd(e, false));
    window.addEventListener('pointercancel', (e) => handlePointerEnd(e, true));

    this.canvas.addEventListener('contextmenu', (e) => {
      e.preventDefault();
    });
  }

  private clearAllTouchPointers(): void {
    this.leftPointerId = null;
    this.rightPointerId = null;
    this.dashPointerId = null;
    this.leftStick.active = false;
    this.rightStick.active = false;
    this.pendingTouchFire = false;
    this.pendingTouchAimAngle = null;
  }

  private getDashButtonPosition(): { x: number; y: number; radius: number } {
    const { cssW, cssH, safeArea } = this.mapper.transform;
    return {
      x: cssW - safeArea.right - 64,
      y: cssH - safeArea.bottom - 70,
      radius: DASH_BUTTON_RADIUS,
    };
  }

  public isTouchUiEnabled(): boolean {
    return this.touchUiEnabled;
  }

  public toggleTouchUi(): boolean {
    this.touchUiEnabled = !this.touchUiEnabled;
    if (!this.touchUiEnabled) {
      this.clearAllTouchPointers();
    } else {
      this.mouseLeftDown = false;
      this.mouseRightDown = false;
    }
    return this.touchUiEnabled;
  }

  public getTouchOverlayState(): TouchOverlayState {
    const db = this.getDashButtonPosition();
    return {
      enabled: this.touchUiEnabled,
      leftStick: { ...this.leftStick },
      rightStick: { ...this.rightStick },
      dashButton: {
        x: db.x,
        y: db.y,
        radius: db.radius,
        pressed: this.dashPointerId !== null,
      },
    };
  }

  public resetAimDefaults(): void {
    this.p1LastAimAngle = 0;
    this.lastValidAimAngle = 0;
    this.p2LastAimAngle = Math.PI;
    this.pendingTouchFire = false;
    this.pendingTouchAimAngle = null;
  }

  public sampleInputs(state: GameState): [PlayerInput, PlayerInput] {
    // Player 1: Keyboard + Mouse OR Virtual Dual-Stick Touch
    let p1MoveX = (this.keys.has('KeyD') ? 1 : 0) - (this.keys.has('KeyA') ? 1 : 0);
    let p1MoveY = (this.keys.has('KeyS') ? 1 : 0) - (this.keys.has('KeyW') ? 1 : 0);

    if (this.leftStick.active) {
      const dx = this.leftStick.currentX - this.leftStick.originX;
      const dy = this.leftStick.currentY - this.leftStick.originY;
      const dist = Math.hypot(dx, dy);
      const norm = Math.min(1, dist / this.leftStick.maxRadius);
      if (norm > LEFT_DEADZONE && dist > 1e-4) {
        const scaled = (norm - LEFT_DEADZONE) / (1 - LEFT_DEADZONE);
        p1MoveX = (dx / dist) * scaled;
        p1MoveY = (dy / dist) * scaled;
      } else {
        p1MoveX = 0;
        p1MoveY = 0;
      }
    }

    // Decoupled aim: touch mode uses right-stick / latched aimAngle ONLY;
    // desktop mouse mode uses cursor aim ONLY; keyboard-only 2P uses movement direction.
    if (!this.touchUiEnabled) {
      if (this.p1MouseAimActive) {
        const p1 = state.players[0];
        this.p1LastAimAngle = Math.atan2(this.pointerY - p1.y, this.pointerX - p1.x);
      } else if (p1MoveX !== 0 || p1MoveY !== 0) {
        this.p1LastAimAngle = Math.atan2(p1MoveY, p1MoveX);
      }
    }

    const touchFire = this.pendingTouchFire;
    const p1AimAngle =
      touchFire && this.pendingTouchAimAngle !== null
        ? this.pendingTouchAimAngle
        : this.p1LastAimAngle;
    this.pendingTouchFire = false;
    this.pendingTouchAimAngle = null;

    const p1Input: PlayerInput = {
      moveX: p1MoveX,
      moveY: p1MoveY,
      aimAngle: p1AimAngle,
      fire: this.keys.has('KeyF') || (!this.touchUiEnabled && this.mouseLeftDown) || touchFire,
      dash:
        this.keys.has('KeyG') ||
        this.keys.has('Space') ||
        (!this.touchUiEnabled && this.mouseRightDown) ||
        this.dashPointerId !== null,
      cardPickIndex: -1,
    };

    // Player 2: Arrow Keys + K (or /) fire + L (or .) dash
    const p2MoveX = (this.keys.has('ArrowRight') ? 1 : 0) - (this.keys.has('ArrowLeft') ? 1 : 0);
    const p2MoveY = (this.keys.has('ArrowDown') ? 1 : 0) - (this.keys.has('ArrowUp') ? 1 : 0);

    if (p2MoveX !== 0 || p2MoveY !== 0) {
      this.p2LastAimAngle = Math.atan2(p2MoveY, p2MoveX);
    }

    const p2Input: PlayerInput = {
      moveX: p2MoveX,
      moveY: p2MoveY,
      aimAngle: this.p2LastAimAngle,
      fire: this.keys.has('KeyK') || this.keys.has('Slash'),
      dash: this.keys.has('KeyL') || this.keys.has('Period'),
      cardPickIndex: -1,
    };

    return [p1Input, p2Input];
  }
}
