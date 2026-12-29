import { type BotTier, SmartBot } from './ai/bot';
import { audioManager } from './audio/audioManager';
import { InputController } from './input/controller';
import { GameRenderer } from './render/canvas';
import { ensureFontsLoaded } from './render/fonts';
import { FxManager } from './render/fx';
import { CARD_MAP } from './sim/cards';
import { createMatchState, FIXED_DT, MAX_ACCUMULATOR, stepSimulation } from './sim/engine';
import type { GameState, SimEvent } from './sim/types';
import { type GameMode, PauseScreen, TitleScreen } from './ui/screens';

function pointInRect(
  x: number,
  y: number,
  rect: { x: number; y: number; w: number; h: number },
): boolean {
  return x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h;
}

function bootstrap(): void {
  const canvas = document.getElementById('game-canvas') as HTMLCanvasElement | null;
  if (!canvas) {
    throw new Error('Missing #game-canvas element');
  }

  void ensureFontsLoaded();

  const renderer = new GameRenderer(canvas);
  const fx = new FxManager();
  let state: GameState = createMatchState(Date.now() | 0);
  let currentMode: GameMode = 'bot';
  const bot = new SmartBot('SHARP', (Date.now() ^ 0x9e3779b9) | 0);

  let botToastText = '';
  let botToastTimer = 0;

  const dispatchAudioForEvents = (events: SimEvent[]): void => {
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
        case 'card_pick':
          void audioManager.playSfx('card_pick');
          if (currentMode === 'bot' && ev.playerId === 1) {
            botToastText = `BOT PICKED: ${CARD_MAP[ev.cardId].name}`;
            botToastTimer = 2.6;
          }
          break;
        case 'round_start':
          bot.resetForRound();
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
  };

  const startMatch = (mode: GameMode, tier: BotTier): void => {
    currentMode = mode;
    bot.setTier(tier);
    bot.resetForRound();
    botToastText = '';
    botToastTimer = 0;
    state = createMatchState((Date.now() ^ state.tick) | 0);
    fx.resetForRound(state.players[0].hp, state.players[1].hp);
    input.resetAimDefaults();
    void audioManager.playSfx('ui_click');
    void audioManager.playBgm('duel');
  };

  const pauseScreen = new PauseScreen({
    onResume: () => {
      void audioManager.playSfx('ui_click');
    },
    onRestart: () => {
      startMatch(currentMode, bot.getTier());
    },
    onMainMenu: () => {
      void audioManager.playSfx('ui_click');
      void audioManager.playBgm('menu');
      titleScreen.show();
    },
  });

  const titleScreen = new TitleScreen({
    onStartMatch: (mode, tier) => {
      pauseScreen.hide();
      startMatch(mode, tier);
    },
    onTierChange: (tier) => {
      bot.setTier(tier);
      void audioManager.playSfx('ui_click');
    },
  });

  const input = new InputController(canvas, renderer, {
    onCanvasClick: (lx, ly) => {
      if (titleScreen.isVisible() || pauseScreen.isVisible()) {
        return true;
      }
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
      if (pointInRect(lx, ly, renderer.pauseButtonRect) && state.phase !== 'MATCH_OVER') {
        pauseScreen.show();
        void audioManager.playSfx('ui_click');
        return true;
      }
      if (state.phase === 'DRAFT') {
        // Human can pick if it's P1's draft or Local 2P
        if (currentMode === 'local2p' || state.draftPlayerId === 0) {
          for (let i = 0; i < state.draftChoices.length && i < renderer.draftCardRects.length; i++) {
            if (pointInRect(lx, ly, renderer.draftCardRects[i])) {
              input.pickDraftCard(i);
              return true;
            }
          }
        }
      }
      if (state.phase === 'MATCH_OVER') {
        if (pointInRect(lx, ly, renderer.rematchButtonRect)) {
          startMatch(currentMode, bot.getTier());
          return true;
        }
        if (pointInRect(lx, ly, renderer.menuButtonRect)) {
          void audioManager.playSfx('ui_click');
          void audioManager.playBgm('menu');
          titleScreen.show();
          return true;
        }
      }
      return false;
    },
    onRematchKey: () => {
      if (!titleScreen.isVisible() && !pauseScreen.isVisible() && state.phase === 'MATCH_OVER') {
        startMatch(currentMode, bot.getTier());
      }
    },
  });

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Escape' && !titleScreen.isVisible() && state.phase !== 'MATCH_OVER') {
      if (pauseScreen.isVisible()) {
        pauseScreen.hide();
      } else {
        pauseScreen.show();
      }
      void audioManager.playSfx('ui_click');
    }
  });

  audioManager.preloadAll();
  void audioManager.playBgm('menu');

  let lastTime = performance.now();
  let accumulator = 0;

  const frame = (now: number): void => {
    const rawDt = Math.min(MAX_ACCUMULATOR, Math.max(0, (now - lastTime) / 1000));
    lastTime = now;

    if (botToastTimer > 0) {
      botToastTimer = Math.max(0, botToastTimer - rawDt);
    }

    const activePlay = !titleScreen.isVisible() && !pauseScreen.isVisible();

    if (activePlay) {
      if (fx.hitstopTimer > 0) {
        fx.hitstopTimer = Math.max(0, fx.hitstopTimer - rawDt);
      } else {
        accumulator += rawDt;
        while (accumulator >= FIXED_DT) {
          const humanInputs = input.sampleInputs(state);
          const inputs: [typeof humanInputs[0], typeof humanInputs[1]] =
            currentMode === 'bot'
              ? [humanInputs[0], bot.decideInput(state, 1, FIXED_DT)]
              : humanInputs;

          stepSimulation(state, inputs, FIXED_DT);

          if (state.events.length > 0) {
            const hps: [number, number] = [state.players[0].hp, state.players[1].hp];
            fx.handleSimEvents(state.events, hps);
            dispatchAudioForEvents(state.events);
          }

          accumulator -= FIXED_DT;
        }
      }
    }

    fx.update(rawDt, state.players);
    renderer.render(
      state,
      fx,
      audioManager.isMuted(),
      input.getTouchOverlayState(),
      input.getAimingFlags(),
      {
        isBotMatch: currentMode === 'bot',
        botToast:
          botToastTimer > 0
            ? { text: botToastText, alpha: Math.min(1, botToastTimer / 0.5) }
            : null,
        showTouchOverlay: activePlay,
      },
    );

    requestAnimationFrame(frame);
  };

  requestAnimationFrame(frame);
}

bootstrap();
