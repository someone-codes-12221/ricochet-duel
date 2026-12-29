import { type BotTier, SmartBot } from './ai/bot';
import { audioManager } from './audio/audioManager';
import { InputController } from './input/controller';
import { crazyGames } from './platform/crazygames';
import { CrazyGamesPurchaseProvider } from './platform/store';
import { GameRenderer } from './render/canvas';
import { getBotCosmeticLoadout } from './render/cosmetics';
import { ensureFontsLoaded } from './render/fonts';
import { FxManager } from './render/fx';
import { CARD_MAP } from './sim/cards';
import { createMatchState, FIXED_DT, MAX_ACCUMULATOR, stepSimulation } from './sim/engine';
import type { GameState, SimEvent } from './sim/types';
import { type GameMode, PauseScreen, ShopModal, TitleScreen } from './ui/screens';
import {
  COSMETIC_MAP,
  type EquippedLoadout,
  type MatchPayout,
  shopState,
} from './ui/shopState';

function pointInRect(
  x: number,
  y: number,
  rect: { x: number; y: number; w: number; h: number },
): boolean {
  return x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h;
}

const DEFAULT_LOADOUT: EquippedLoadout = {
  skin: 'skin_default',
  trail: 'trail_clean',
  killFx: 'kill_shard',
  parryFx: 'parry_white',
};

async function bootstrap(): Promise<void> {
  const canvas = document.getElementById('game-canvas') as HTMLCanvasElement | null;
  if (!canvas) {
    throw new Error('Missing #game-canvas element');
  }

  crazyGames.loadingStart();
  await Promise.all([crazyGames.init(), ensureFontsLoaded()]);
  shopState.setStorageAdapter(crazyGames.createCloudStorageAdapter());

  const renderer = new GameRenderer(canvas);
  const fx = new FxManager();
  const attractFx = new FxManager();
  let adPlaying = false;
  const store = new CrazyGamesPurchaseProvider(shopState, {
    onAdPause: () => {
      adPlaying = true;
    },
    onAdResume: () => {
      adPlaying = false;
    },
  });

  let state: GameState = createMatchState(Date.now() | 0);
  let attractState: GameState = createMatchState((Date.now() ^ 0x55aa55aa) | 0);

  let currentMode: GameMode = 'bot';
  const bot = new SmartBot('SHARP', (Date.now() ^ 0x9e3779b9) | 0);
  let botLoadout: EquippedLoadout = getBotCosmeticLoadout('SHARP', Date.now() | 0);

  const attractBot0 = new SmartBot('SHARP', 10101);
  const attractBot1 = new SmartBot('SHARP', 20202);
  const attractLoadouts: [EquippedLoadout, EquippedLoadout] = [
    getBotCosmeticLoadout('TRICKSHOT', 111),
    getBotCosmeticLoadout('TRICKSHOT', 222),
  ];

  let botToastText = '';
  let botToastTimer = 0;

  let lastPayout: MatchPayout | null = null;
  let animatedPayoutShards = 0;
  let adBonusClaimedThisMatch = false;

  const getActiveLoadouts = (): [EquippedLoadout, EquippedLoadout] => {
    const p1Loadout = shopState.getEquipped();
    const p2Loadout = currentMode === 'bot' ? botLoadout : DEFAULT_LOADOUT;
    return [p1Loadout, p2Loadout];
  };

  const dispatchAudioAndBounties = (
    events: SimEvent[],
    loadouts: [EquippedLoadout, EquippedLoadout],
  ): void => {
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
          if (ev.attackerId === 0 && !ev.selfDamage && ev.bounces >= 1) {
            shopState.recordBountyProgress('overcharged_hits', 1);
          }
          break;
        case 'dash':
          void audioManager.playSfx('dash');
          break;
        case 'parry': {
          const parrySfx = COSMETIC_MAP[loadouts[ev.playerId].parryFx].sfxOverride;
          void audioManager.playSfxOverride(parrySfx, 'parry');
          if (ev.playerId === 0) {
            shopState.recordBountyProgress('parries', 1);
          }
          break;
        }
        case 'pillar_break':
          void audioManager.playSfx('pillar_break');
          shopState.recordBountyProgress('pillars_broken', 1);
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
        case 'round_end':
          if (ev.winnerId === 0) {
            shopState.recordBountyProgress('rounds_won', 1);
          }
          break;
        case 'ko': {
          const killSfx = COSMETIC_MAP[loadouts[ev.killerId].killFx].sfxOverride;
          void audioManager.playSfxOverride(killSfx, 'ko');
          break;
        }
        case 'match_end':
          void audioManager.playSfx('victory');
          crazyGames.gameplayStop();
          if (ev.winnerId === 0) {
            shopState.recordBountyProgress('matches_won', 1);
          }
          lastPayout = shopState.recordMatchResult(ev.winnerId === 0);
          if (ev.winnerId === 0 || shopState.getCurrentStreak() >= 3) {
            crazyGames.happytime();
          }
          animatedPayoutShards = 0;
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
    botLoadout = getBotCosmeticLoadout(tier, (Date.now() ^ state.tick) | 0);
    botToastText = '';
    botToastTimer = 0;
    lastPayout = null;
    animatedPayoutShards = 0;
    adBonusClaimedThisMatch = false;

    state = createMatchState((Date.now() ^ state.tick) | 0);
    fx.resetForRound(state.players[0].hp, state.players[1].hp);
    input.resetAimDefaults();
    void audioManager.playSfx('ui_click');
    void audioManager.playBgm('duel');
  };

  const shopModal = new ShopModal(shopState, store, () => {
    if (titleScreen.isVisible()) {
      titleScreen.refreshData();
    }
  });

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

  const titleScreen = new TitleScreen(shopState, store, {
    onStartMatch: (mode, tier) => {
      pauseScreen.hide();
      startMatch(mode, tier);
    },
    onTierChange: (tier) => {
      bot.setTier(tier);
      void audioManager.playSfx('ui_click');
    },
    onOpenShop: () => {
      shopModal.show();
    },
  });

  const runBetweenMatchTransition = (onDone: () => void): void => {
    const requested = crazyGames.requestMidgameAd({
      adStarted: () => {
        adPlaying = true;
        audioManager.pauseAll();
      },
      adFinished: () => {
        audioManager.resumeAll();
        adPlaying = false;
        onDone();
      },
      adError: () => {
        audioManager.resumeAll();
        adPlaying = false;
        onDone();
      },
    });
    if (!requested) {
      onDone();
    }
  };

  const input = new InputController(canvas, renderer, {
    onCanvasClick: (lx, ly) => {
      if (titleScreen.isVisible() || pauseScreen.isVisible() || shopModal.isVisible() || adPlaying) {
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
          runBetweenMatchTransition(() => {
            startMatch(currentMode, bot.getTier());
          });
          return true;
        }
        if (pointInRect(lx, ly, renderer.shopButtonRect)) {
          void audioManager.playSfx('ui_click');
          shopModal.show();
          return true;
        }
        if (pointInRect(lx, ly, renderer.menuButtonRect)) {
          void audioManager.playSfx('ui_click');
          runBetweenMatchTransition(() => {
            void audioManager.playBgm('menu');
            titleScreen.show();
          });
          return true;
        }
        if (!adBonusClaimedThisMatch && pointInRect(lx, ly, renderer.freeAdButtonRect)) {
          adBonusClaimedThisMatch = true;
          store.requestRewardedAd('shards_100', () => {
            void audioManager.playSfx('shop_buy');
          });
          return true;
        }
      }
      return false;
    },
    onRematchKey: () => {
      if (
        !titleScreen.isVisible() &&
        !pauseScreen.isVisible() &&
        !shopModal.isVisible() &&
        !adPlaying &&
        state.phase === 'MATCH_OVER'
      ) {
        runBetweenMatchTransition(() => {
          startMatch(currentMode, bot.getTier());
        });
      }
    },
  });

  input.refreshDeviceDetection();
  void crazyGames.getUser().then((user) => {
    if (user?.username) {
      titleScreen.setUsername(user.username);
    }
  });

  window.addEventListener('keydown', (e) => {
    if (adPlaying) return;
    if (e.code === 'Escape') {
      if (shopModal.isVisible()) {
        shopModal.hide();
        void audioManager.playSfx('ui_click');
        return;
      }
      if (!titleScreen.isVisible() && state.phase !== 'MATCH_OVER') {
        if (pauseScreen.isVisible()) pauseScreen.hide();
        else pauseScreen.show();
        void audioManager.playSfx('ui_click');
      }
    }
    // Dev shortcut: Shift+D grants +500 Shards for fast cosmetic testing (DEV only)
    if (import.meta.env.DEV && e.shiftKey && e.code === 'KeyD') {
      shopState.addShards(500);
      void audioManager.playSfx('shop_buy');
    }
  });

  audioManager.preloadAll();
  void audioManager.playBgm('menu');
  crazyGames.loadingStop();

  let lastTime = performance.now();
  let accumulator = 0;
  let attractAccumulator = 0;

  const frame = (now: number): void => {
    const rawDt = Math.min(MAX_ACCUMULATOR, Math.max(0, (now - lastTime) / 1000));
    lastTime = now;

    if (botToastTimer > 0) {
      botToastTimer = Math.max(0, botToastTimer - rawDt);
    }

    if (lastPayout && animatedPayoutShards < lastPayout.totalShards) {
      animatedPayoutShards = Math.min(
        lastPayout.totalShards,
        animatedPayoutShards + Math.max(1, Math.ceil(lastPayout.totalShards * rawDt * 2.2)),
      );
    }

    if (titleScreen.isVisible()) {
      crazyGames.gameplayStop();
      // Live muted Bot vs Bot attract mode behind Title Screen
      attractAccumulator += rawDt;
      while (attractAccumulator >= FIXED_DT) {
        if (attractState.phase === 'MATCH_OVER') {
          attractState = createMatchState((Date.now() ^ attractState.tick) | 0);
          attractFx.resetForRound(attractState.players[0].hp, attractState.players[1].hp);
          attractBot0.resetForRound();
          attractBot1.resetForRound();
        }
        const i0 = attractBot0.decideInput(attractState, 0, FIXED_DT);
        const i1 = attractBot1.decideInput(attractState, 1, FIXED_DT);
        stepSimulation(attractState, [i0, i1], FIXED_DT);
        if (attractState.events.length > 0) {
          attractFx.handleSimEvents(
            attractState.events,
            [attractState.players[0].hp, attractState.players[1].hp],
            attractLoadouts,
          );
        }
        attractAccumulator -= FIXED_DT;
      }
      attractFx.update(rawDt, attractState.players);
      renderer.render(attractState, attractFx, audioManager.isMuted(), undefined, [false, false], {
        hideHud: true,
        loadouts: attractLoadouts,
      });
      requestAnimationFrame(frame);
      return;
    }

    const activePlay = !pauseScreen.isVisible() && !shopModal.isVisible() && !adPlaying;
    if (activePlay && (state.phase === 'PLAYING' || state.phase === 'ROUND_KO')) {
      crazyGames.gameplayStart();
    } else {
      crazyGames.gameplayStop();
    }

    const loadouts = getActiveLoadouts();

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
            fx.handleSimEvents(state.events, hps, loadouts);
            dispatchAudioAndBounties(state.events, loadouts);
          }

          accumulator -= FIXED_DT;
        }
      }
    }

    let payoutSummary: string | null = null;
    if (lastPayout) {
      const streakStr =
        lastPayout.streakBonus > 0 ? ` (+${lastPayout.streakBonus} STREAK)` : '';
      const adStr = adBonusClaimedThisMatch ? ' +100 AD' : '';
      payoutSummary = `EARNED +${animatedPayoutShards} ◆${streakStr}${adStr}  ·  BALANCE: ${shopState.getShards()} ◆`;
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
        loadouts,
        payoutSummary,
      },
    );

    requestAnimationFrame(frame);
  };

  requestAnimationFrame(frame);
}

void bootstrap();
