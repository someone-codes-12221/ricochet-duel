import { audioManager } from './audio/audioManager';
import { InputController } from './input/controller';
import { GameRenderer } from './render/canvas';
import { FxManager } from './render/fx';
import { createMatchState, FIXED_DT, MAX_ACCUMULATOR, stepSimulation } from './sim/engine';
import type { GameState, SimEvent } from './sim/types';

function pointInRect(
  x: number,
  y: number,
  rect: { x: number; y: number; w: number; h: number },
): boolean {
  return x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h;
}

function dispatchAudioForEvents(events: SimEvent[]): void {
  for (const ev of events) {
    switch (ev.type) {
      case 'shoot':
        void audioManager.playSfx('shoot');
        break;
      case 'bounce':
        audioManager.playBounceSfx(ev.bounces);
        if (ev.becameOvercharged || ev.becameSupercharged) {
          void audioManager.playSfx('overcharge');
        }
        break;
      case 'hit':
        if (ev.bounces >= 1 || ev.parried) {
          void audioManager.playSfx('hit_heavy');
        } else {
          void audioManager.playSfx('hit');
        }
        break;
      case 'dash':
        void audioManager.playSfx('dash');
        break;
      case 'parry':
        void audioManager.playSfx('parry');
        break;
      case 'pillar_break':
        void audioManager.playSfx('pillar_break');
        break;
      case 'boost_gate':
        void audioManager.playSfx('overcharge');
        break;
      case 'chaos_warn':
        void audioManager.playSfx('chaos_warn');
        break;
      case 'chaos_start':
        void audioManager.playBgm('chaos');
        break;
      case 'card_pick':
        void audioManager.playSfx('card_pick');
        break;
      case 'round_start':
        void audioManager.playBgm('duel');
        break;
      case 'ko':
        void audioManager.playSfx('ko');
        break;
      case 'match_end':
        void audioManager.playSfx('victory');
        break;
      default:
        break;
    }
  }
}

function bootstrap(): void {
  const canvas = document.getElementById('game-canvas') as HTMLCanvasElement | null;
  if (!canvas) {
    throw new Error('Missing #game-canvas element');
  }

  const renderer = new GameRenderer(canvas);
  const fx = new FxManager();
  let state: GameState = createMatchState(Date.now() | 0);

  const startRematch = (): void => {
    state = createMatchState((Date.now() ^ state.tick) | 0);
    fx.resetForRound(state.players[0].hp, state.players[1].hp);
    input.resetAimDefaults();
    void audioManager.playSfx('ui_click');
    void audioManager.playBgm('duel');
  };

  const input = new InputController(canvas, renderer, {
    onCanvasClick: (lx, ly) => {
      if (pointInRect(lx, ly, renderer.muteButtonRect)) {
        audioManager.toggleMute();
        void audioManager.playSfx('ui_click');
        return true;
      }
      if (pointInRect(lx, ly, renderer.touchToggleRect)) {
        input.toggleTouchUi();
        void audioManager.playSfx('ui_click');
        return true;
      }
      if (state.phase === 'DRAFT') {
        for (let i = 0; i < state.draftChoices.length && i < renderer.draftCardRects.length; i++) {
          if (pointInRect(lx, ly, renderer.draftCardRects[i])) {
            input.pickDraftCard(i);
            return true;
          }
        }
      }
      if (state.phase === 'MATCH_OVER' && pointInRect(lx, ly, renderer.rematchButtonRect)) {
        startRematch();
        return true;
      }
      return false;
    },
    onRematchKey: () => {
      if (state.phase === 'MATCH_OVER') {
        startRematch();
      }
    },
  });

  audioManager.preloadAll();
  void audioManager.playBgm('duel');

  let lastTime = performance.now();
  let accumulator = 0;

  const frame = (now: number): void => {
    const rawDt = Math.min(MAX_ACCUMULATOR, Math.max(0, (now - lastTime) / 1000));
    lastTime = now;

    if (fx.hitstopTimer > 0) {
      fx.hitstopTimer = Math.max(0, fx.hitstopTimer - rawDt);
    } else {
      accumulator += rawDt;
      while (accumulator >= FIXED_DT) {
        const inputs = input.sampleInputs(state);
        stepSimulation(state, inputs, FIXED_DT);

        if (state.events.length > 0) {
          const hps: [number, number] = [state.players[0].hp, state.players[1].hp];
          fx.handleSimEvents(state.events, hps);
          dispatchAudioForEvents(state.events);
        }

        accumulator -= FIXED_DT;
      }
    }

    fx.update(rawDt, state.players);
    renderer.render(
      state,
      fx,
      audioManager.isMuted(),
      input.getTouchOverlayState(),
      input.getAimingFlags(),
    );

    requestAnimationFrame(frame);
  };

  requestAnimationFrame(frame);
}

bootstrap();
