import type { GameState, PlayerInput } from '../sim/types';

export interface LogicalPointerMapper {
  clientToLogical(clientX: number, clientY: number): { x: number; y: number };
}

export class InputController {
  private keys = new Set<string>();
  private pointerX = 640;
  private pointerY = 360;
  private mouseLeftDown = false;
  private mouseRightDown = false;
  private p1MouseAimActive = false;

  private p1LastAimAngle = 0;
  private p2LastAimAngle = Math.PI;

  private mapper: LogicalPointerMapper;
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
    this.mapper = mapper;
    this.onCanvasClick = callbacks.onCanvasClick;
    this.onRematchKey = callbacks.onRematchKey;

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
    });

    canvas.addEventListener('mousemove', (e) => {
      const pt = this.mapper.clientToLogical(e.clientX, e.clientY);
      this.pointerX = pt.x;
      this.pointerY = pt.y;
      this.p1MouseAimActive = true;
    });

    canvas.addEventListener('mousedown', (e) => {
      const pt = this.mapper.clientToLogical(e.clientX, e.clientY);
      this.pointerX = pt.x;
      this.pointerY = pt.y;

      if (e.button === 0) {
        if (this.onCanvasClick && this.onCanvasClick(pt.x, pt.y)) {
          return;
        }
        this.p1MouseAimActive = true;
        this.mouseLeftDown = true;
      } else if (e.button === 2) {
        this.p1MouseAimActive = true;
        this.mouseRightDown = true;
      }
    });

    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) {
        this.mouseLeftDown = false;
      } else if (e.button === 2) {
        this.mouseRightDown = false;
      }
    });

    canvas.addEventListener('contextmenu', (e) => {
      e.preventDefault();
    });
  }

  public resetAimDefaults(): void {
    this.p1LastAimAngle = 0;
    this.p2LastAimAngle = Math.PI;
  }

  public sampleInputs(state: GameState): [PlayerInput, PlayerInput] {
    // Player 1: WASD + F/G (or Mouse aim + LMB/Space/RMB)
    const p1MoveX = (this.keys.has('KeyD') ? 1 : 0) - (this.keys.has('KeyA') ? 1 : 0);
    const p1MoveY = (this.keys.has('KeyS') ? 1 : 0) - (this.keys.has('KeyW') ? 1 : 0);

    if (this.p1MouseAimActive) {
      const p1 = state.players[0];
      this.p1LastAimAngle = Math.atan2(this.pointerY - p1.y, this.pointerX - p1.x);
    } else if (p1MoveX !== 0 || p1MoveY !== 0) {
      this.p1LastAimAngle = Math.atan2(p1MoveY, p1MoveX);
    }

    const p1Input: PlayerInput = {
      moveX: p1MoveX,
      moveY: p1MoveY,
      aimAngle: this.p1LastAimAngle,
      fire: this.keys.has('KeyF') || this.mouseLeftDown,
      dash: this.keys.has('KeyG') || this.keys.has('Space') || this.mouseRightDown,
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
