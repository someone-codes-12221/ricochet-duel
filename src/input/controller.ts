import { crazyGames } from '../platform/crazygames';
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
  private pendingDesktopP1Fire = false;
  private pendingDesktopP2Fire = false;
  private pendingCardPick = -1;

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

    this.touchUiEnabled = crazyGames.isMobileOrTabletDevice();

    this.bindKeyboard();
    this.bindPointerEvents();
  }

  public refreshDeviceDetection(): void {
    this.touchUiEnabled = crazyGames.isMobileOrTabletDevice();
  }

  private bindKeyboard(): void {
    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }

      if (!e.repeat) {
        if (e.code === 'Digit1' || e.code === 'Numpad1') this.pendingCardPick = 0;
        if (e.code === 'Digit2' || e.code === 'Numpad2') this.pendingCardPick = 1;
        if (e.code === 'Digit3' || e.code === 'Numpad3') this.pendingCardPick = 2;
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
      const wasHeld = this.keys.has(e.code);
      this.keys.delete(e.code);

      if (wasHeld && !this.touchUiEnabled) {
        // Fire on release for desktop keyboard fire keys (F for P1, K/Slash for P2)
        if (e.code === 'KeyF') {
          this.pendingDesktopP1Fire = true;
        }
        if (e.code === 'KeyK' || e.code === 'Slash') {
          this.pendingDesktopP2Fire = true;
        }
      }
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

        const db = this.getDashButtonPosition();
        const distToDash = Math.hypot(cx - db.x, cy - db.y);
        if (distToDash <= db.radius + 12 && this.dashPointerId === null) {
          this.dashPointerId = e.pointerId;
          return;
        }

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

      // Desktop mouse controls: hold LMB to aim, release to fire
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
        if (e.button === 0 && this.mouseLeftDown) {
          this.mouseLeftDown = false;
          if (!isCancel) {
            this.pendingDesktopP1Fire = true;
          }
        }
        if (e.button === 2) {
          this.mouseRightDown = false;
        }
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

  public pickDraftCard(index: number): void {
    this.pendingCardPick = index;
  }

  public getAimingFlags(): [boolean, boolean] {
    const p1Aiming = this.touchUiEnabled
      ? this.rightStick.active && !this.rightStick.cancelled
      : this.mouseLeftDown || this.keys.has('KeyF');
    const p2Aiming = !this.touchUiEnabled && (this.keys.has('KeyK') || this.keys.has('Slash'));
    return [p1Aiming, p2Aiming];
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
    this.pendingDesktopP1Fire = false;
    this.pendingDesktopP2Fire = false;
    this.pendingCardPick = -1;
  }

  public sampleInputs(state: GameState): [PlayerInput, PlayerInput] {
    const cardPick = this.pendingCardPick;
    this.pendingCardPick = -1;

    // Player 1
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

    if (!this.touchUiEnabled) {
      if (this.p1MouseAimActive) {
        const p1 = state.players[0];
        this.p1LastAimAngle = Math.atan2(this.pointerY - p1.y, this.pointerX - p1.x);
      } else if (p1MoveX !== 0 || p1MoveY !== 0) {
        this.p1LastAimAngle = Math.atan2(p1MoveY, p1MoveX);
      }
    }

    const touchFire = this.pendingTouchFire;
    const desktopP1Fire = this.pendingDesktopP1Fire;
    const p1AimAngle =
      touchFire && this.pendingTouchAimAngle !== null
        ? this.pendingTouchAimAngle
        : this.p1LastAimAngle;
    this.pendingTouchFire = false;
    this.pendingTouchAimAngle = null;
    this.pendingDesktopP1Fire = false;

    const p1Input: PlayerInput = {
      moveX: p1MoveX,
      moveY: p1MoveY,
      aimAngle: p1AimAngle,
      fire: touchFire || desktopP1Fire,
      dash:
        this.keys.has('KeyG') ||
        this.keys.has('Space') ||
        (!this.touchUiEnabled && this.mouseRightDown) ||
        this.dashPointerId !== null,
      cardPickIndex: state.draftPlayerId === 0 ? cardPick : -1,
    };

    // Player 2
    const p2MoveX = (this.keys.has('ArrowRight') ? 1 : 0) - (this.keys.has('ArrowLeft') ? 1 : 0);
    const p2MoveY = (this.keys.has('ArrowDown') ? 1 : 0) - (this.keys.has('ArrowUp') ? 1 : 0);

    if (p2MoveX !== 0 || p2MoveY !== 0) {
      this.p2LastAimAngle = Math.atan2(p2MoveY, p2MoveX);
    }

    const desktopP2Fire = this.pendingDesktopP2Fire;
    this.pendingDesktopP2Fire = false;

    const p2Input: PlayerInput = {
      moveX: p2MoveX,
      moveY: p2MoveY,
      aimAngle: this.p2LastAimAngle,
      fire: desktopP2Fire,
      dash: this.keys.has('KeyL') || this.keys.has('Period'),
      cardPickIndex: state.draftPlayerId === 1 ? cardPick : -1,
    };

    return [p1Input, p2Input];
  }
}
