import { type BotTier, SmartBot } from './ai/bot';
import { audioManager } from './audio/audioManager';
import { InputController } from './input/controller';
import {
  getConfiguredPartyHost,
  PartyTransport,
  type QuickplayHandle,
  startQuickplaySearch,
} from './net/partyTransport';
import { crazyGames } from './platform/crazygames';
import { CrazyGamesPurchaseProvider } from './platform/store';
import { GameRenderer } from './render/canvas';
import { getBotCosmeticLoadout } from './render/cosmetics';
import { ensureFontsLoaded } from './render/fonts';
import { FxManager } from './render/fx';
import { TitleBackdrop } from './render/titleBackdrop';
import { applyCardToPlayer, CARD_MAP } from './sim/cards';
import { createMatchState, FIXED_DT, MAX_ACCUMULATOR, stepSimulation } from './sim/engine';
import type { GameState, SimEvent } from './sim/types';
import { DraftOverlay } from './ui/draftOverlay';
import { MatchOverOverlay, NetDiagBadge, PortraitHudBar } from './ui/matchOverlays';
import { PackModal } from './ui/packModal';
import {
  type GameMode,
  PauseScreen,
  ShopModal,
  showGlobalToast,
  TitleScreen,
} from './ui/screens';
import {
  COSMETIC_MAP,
  type EquippedLoadout,
  type KillFxId,
  type MatchPayout,
  type ParryFxId,
  shopState,
  type SkinId,
  type TrailId,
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

  await crazyGames.init();
  audioManager.setPortalMuted(crazyGames.isPortalMuted());
  crazyGames.addSettingsChangeListener((settings) => {
    if (typeof settings.muteAudio === 'boolean') {
      audioManager.setPortalMuted(settings.muteAudio);
    }
  });
  crazyGames.loadingStart();
  await ensureFontsLoaded();
  shopState.setStorageAdapter(crazyGames.createCloudStorageAdapter());

  const urlParams = new URLSearchParams(window.location.search);
  const isShowcase = urlParams.has('showcase');
  const showcaseMapId = urlParams.get('map') ?? 'open_arena';

  const renderer = new GameRenderer(canvas);
  const fx = new FxManager();
  const titleBackdrop = new TitleBackdrop();
  if (!isShowcase) {
    document.body.appendChild(titleBackdrop.getElement());
    titleBackdrop.start();
  }

  let adPlaying = false;
  const store = new CrazyGamesPurchaseProvider(shopState, {
    onAdPause: () => {
      adPlaying = true;
    },
    onAdResume: () => {
      adPlaying = false;
    },
  });

  const createShowcaseState = (): GameState => {
    const s = createMatchState((Date.now() ^ 0x55aa55aa) | 0, showcaseMapId);
    // Give both aggressive AIs visually exciting upgrades
    applyCardToPlayer(s.players[0], 'mitosis');
    applyCardToPlayer(s.players[0], 'overclock');
    applyCardToPlayer(s.players[0], 'ricochet_plus');
    applyCardToPlayer(s.players[0], 'aegis_plating');

    applyCardToPlayer(s.players[1], 'scatter');
    applyCardToPlayer(s.players[1], 'magnetic_arc');
    applyCardToPlayer(s.players[1], 'overclock');
    applyCardToPlayer(s.players[1], 'aegis_plating');
    return s;
  };

  let state: GameState = isShowcase ? createShowcaseState() : createMatchState(Date.now() | 0);

  let currentMode: GameMode = 'bot';
  const bot = new SmartBot('SHARP', (Date.now() ^ 0x9e3779b9) | 0);
  let botLoadout: EquippedLoadout = getBotCosmeticLoadout('SHARP', Date.now() | 0);

  const showcaseBot0 = new SmartBot('TRICKSHOT', 7771, true);
  const showcaseBot1 = new SmartBot('TRICKSHOT', 8882, true);
  const showcaseLoadouts: [EquippedLoadout, EquippedLoadout] = [
    {
      skin: 'skin_seraph',
      trail: 'trail_lightning',
      killFx: 'kill_eclipse',
      parryFx: 'parry_chrono',
    },
    {
      skin: 'skin_crown',
      trail: 'trail_prism',
      killFx: 'kill_nova',
      parryFx: 'parry_diamond',
    },
  ];
  let botToastText = '';
  let botToastTimer = 0;

  let lastPayout: MatchPayout | null = null;
  let animatedPayoutShards = 0;
  let adBonusClaimedThisMatch = false;

  let localUsername = shopState.getResolvedPlayerName();
  let activeTransport: PartyTransport | null = null;
  let quickplayHandle: QuickplayHandle | null = null;

  const getLocalSlot = (): 0 | 1 =>
    currentMode === 'online' && activeTransport ? activeTransport.getLocalSlot() : 0;

  const getActiveLoadouts = (): [EquippedLoadout, EquippedLoadout] => {
    if (isShowcase) {
      return showcaseLoadouts;
    }
    const p1Loadout = shopState.getEquipped();
    if (currentMode === 'online' && activeTransport) {
      const roster = activeTransport.getRoster();
      const toLoadout = (m: typeof roster[0]): EquippedLoadout =>
        m
          ? {
              skin: m.loadout.skin as SkinId,
              trail: m.loadout.trail as TrailId,
              killFx: m.loadout.killFx as KillFxId,
              parryFx: m.loadout.parryFx as ParryFxId,
            }
          : DEFAULT_LOADOUT;
      return [toLoadout(roster[0]), toLoadout(roster[1])];
    }
    const p2Loadout = currentMode === 'bot' ? botLoadout : DEFAULT_LOADOUT;
    return [p1Loadout, p2Loadout];
  };

  const getPlayerNames = (): [string, string] => {
    if (isShowcase) {
      return ['KAI', 'ZANE'];
    }
    if (currentMode === 'online' && activeTransport) {
      const roster = activeTransport.getRoster();
      return [roster[0]?.name ?? 'PLAYER 1', roster[1]?.name ?? 'PLAYER 2'];
    }
    if (currentMode === 'bot') {
      return [localUsername, 'BOT'];
    }
    return [localUsername, 'PLAYER 2'];
  };

  const draftOverlay = new DraftOverlay({
    onPickCard: (idx) => {
      if (currentMode === 'online' && activeTransport) {
        const sample = input.sampleInputs(state)[0];
        activeTransport.sendInput({ ...sample, cardPickIndex: idx });
      } else {
        input.pickDraftCard(idx);
      }
    },
    onMicroShake: (mag, dur) => fx.addShake(mag, dur),
    getPuckClientPos: (pid) => renderer.logicalToClient(state.players[pid].x, state.players[pid].y),
    onAbsorptionPulse: (pid) => {
      const p = state.players[pid];
      const color = pid === 0 ? '#00E5FF' : '#FF2E63';
      fx.spawnRing(p.x, p.y, 72, color, 0.34, 4);
      fx.spawnParticles(p.x, p.y, 14, color, 90, 240, 2.5, 4.5, 0.28);
    },
  });

  const dispatchAudioAndBounties = (
    events: SimEvent[],
    loadouts: [EquippedLoadout, EquippedLoadout],
  ): void => {
    const localSlot = getLocalSlot();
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
          if (ev.attackerId === localSlot && !ev.selfDamage && ev.bounces >= 1) {
            shopState.recordBountyProgress('overcharged_hits', 1);
          }
          break;
        case 'dash':
          void audioManager.playSfx('dash');
          break;
        case 'parry': {
          const parrySfx = COSMETIC_MAP[loadouts[ev.playerId].parryFx].sfxOverride;
          void audioManager.playSfxOverride(parrySfx, 'parry');
          if (ev.playerId === localSlot) {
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
          if (isShowcase) {
            const picker = ev.playerId === 0 ? 'KAI' : 'ZANE';
            botToastText = `${picker} PICKED: ${CARD_MAP[ev.cardId].name}`;
            botToastTimer = 2.6;
          } else if (currentMode === 'bot' && ev.playerId === 1) {
            botToastText = `BOT PICKED: ${CARD_MAP[ev.cardId].name}`;
            botToastTimer = 2.6;
          } else if (currentMode === 'online' && ev.playerId !== localSlot) {
            draftOverlay.showOpponentPickToast(CARD_MAP[ev.cardId].name, ev.playerId);
          }
          break;
        case 'round_start':
          bot.resetForRound();
          showcaseBot0.resetForRound();
          showcaseBot1.resetForRound();
          break;
        case 'round_end':
          if (ev.winnerId === localSlot) {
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
          if (ev.winnerId === localSlot) {
            shopState.recordBountyProgress('matches_won', 1);
          }
          lastPayout = shopState.recordMatchResult(ev.winnerId === localSlot);
          shopState.flushSave();
          if (ev.winnerId === localSlot || shopState.getCurrentStreak() >= 3) {
            crazyGames.happytime();
          }
          animatedPayoutShards = 0;
          break;
        default:
          break;
      }
    }
  };

  let quickplayCountdownTimer: number | null = null;

  const clearQuickplayCountdown = (): void => {
    if (quickplayCountdownTimer !== null) {
      window.clearInterval(quickplayCountdownTimer);
      quickplayCountdownTimer = null;
    }
  };

  const cancelOnline = (): void => {
    clearQuickplayCountdown();
    quickplayHandle?.cancel();
    quickplayHandle = null;
    if (activeTransport) {
      activeTransport.disconnect();
      activeTransport = null;
    }
    crazyGames.hideInviteButton();
    crazyGames.leftRoom();
    titleScreen.hideSearchingStatus();
    titleScreen.closeFriendModal();
  };

  const startMatch = (mode: GameMode, tier: BotTier): void => {
    if (mode !== 'online') {
      cancelOnline();
    }
    currentMode = mode;
    bot.setTier(tier);
    bot.resetForRound();
    botLoadout = getBotCosmeticLoadout(tier, (Date.now() ^ state.tick) | 0);
    botToastText = '';
    botToastTimer = 0;
    lastPayout = null;
    animatedPayoutShards = 0;
    adBonusClaimedThisMatch = false;
    draftOverlay.hideImmediate();

    state = createMatchState((Date.now() ^ state.tick) | 0);
    const matchDeck = shopState.getMatchDeckIds();
    state.unlockedPools = [matchDeck, matchDeck];
    fx.resetForRound(state.players[0].hp, state.players[1].hp);
    input.resetAimDefaults();
    void audioManager.playSfx('ui_click');
    void audioManager.playBgm('duel');
  };

  const joinOnlineRoom = (roomId: string, isPrivateHost: boolean): void => {
    cancelOnline();
    titleBackdrop.stop();
    currentMode = 'online';
    lastPayout = null;
    animatedPayoutShards = 0;
    adBonusClaimedThisMatch = false;

    const eq = shopState.getEquipped();
    activeTransport = new PartyTransport(getConfiguredPartyHost(), {
      onWelcome: (_slot, joinedRoomId, waiting) => {
        if (waiting) {
          crazyGames.setRoomState({
            roomId: joinedRoomId,
            isJoinable: true,
            inviteParams: { roomId: joinedRoomId },
          });
          if (isPrivateHost) {
            crazyGames.showInviteButton(joinedRoomId);
            titleScreen.openFriendWaiting(joinedRoomId);
          } else {
            titleScreen.showSearchingStatus(`ROOM ${joinedRoomId} — WAITING...`);
          }
        }
      },
      onMatchStart: () => {
        crazyGames.hideInviteButton();
        crazyGames.setRoomState({ roomId, isJoinable: false });
        titleScreen.hideSearchingStatus();
        titleScreen.closeFriendModal();
        titleScreen.hide();
        pauseScreen.hide();
        lastPayout = null;
        animatedPayoutShards = 0;
        adBonusClaimedThisMatch = false;
        draftOverlay.hideImmediate();
        fx.resetForRound(100, 100);
        input.resetAimDefaults();
        void audioManager.playBgm('duel');
      },
      onEvents: (events) => {
        const loadouts = getActiveLoadouts();
        const hps: [number, number] = [state.players[0].hp, state.players[1].hp];
        fx.handleSimEvents(events, hps, loadouts);
        dispatchAudioAndBounties(events, loadouts);
      },
      onOpponentDisconnected: (grace) => {
        showGlobalToast(`OPPONENT DISCONNECTED (${grace}s)...`);
      },
      onOpponentReconnected: () => {
        showGlobalToast('OPPONENT RECONNECTED!');
      },
      onOpponentForfeit: () => {
        showGlobalToast('OPPONENT LEFT — RETURNING TO MENU');
        cancelOnline();
        draftOverlay.hideImmediate();
        void audioManager.playBgm('menu');
        titleScreen.show();
      },
      onRoomFull: () => {
        showGlobalToast('ROOM IS FULL');
        cancelOnline();
      },
      onFallbackToBot: (reason) => {
        showGlobalToast(reason);
        cancelOnline();
        titleScreen.hide();
        startMatch('bot', 'SHARP');
      },
    });

    activeTransport.connect(
      roomId,
      localUsername,
      {
        skin: eq.skin,
        trail: eq.trail,
        killFx: eq.killFx,
        parryFx: eq.parryFx,
      },
      shopState.getMatchDeckIds(),
    );
  };

  const startQuickplay = (): void => {
    cancelOnline();
    let remainingSec = 15;
    titleScreen.showSearchingStatus(`SEARCHING FOR OPPONENT (${remainingSec}s)...`);
    quickplayCountdownTimer = window.setInterval(() => {
      remainingSec = Math.max(1, remainingSec - 1);
      titleScreen.showSearchingStatus(`SEARCHING FOR OPPONENT (${remainingSec}s)...`);
    }, 1000);
    quickplayHandle = startQuickplaySearch(getConfiguredPartyHost(), {
      onMatched: (roomId) => {
        clearQuickplayCountdown();
        quickplayHandle = null;
        joinOnlineRoom(roomId, false);
      },
      onBackfillBot: (reason) => {
        clearQuickplayCountdown();
        quickplayHandle = null;
        showGlobalToast(reason);
        titleScreen.hideSearchingStatus();
        titleScreen.hide();
        startMatch('bot', 'SHARP');
      },
    });
  };

  const shopModal = new ShopModal(shopState, store, () => {
    if (titleScreen.isVisible()) {
      titleScreen.refreshData();
    }
  });

  const packModal = new PackModal(shopState, () => {
    if (titleScreen.isVisible()) {
      titleScreen.refreshData();
    }
  });

  const netDiagBadge = new NetDiagBadge();
  let smoothedFps = 60;

  const portraitHudBar = new PortraitHudBar(() => {
    if (!titleScreen.isVisible() && state.phase !== 'MATCH_OVER') {
      pauseScreen.show();
      void audioManager.playSfx('ui_click');
    }
  });

  const matchOverOverlay = new MatchOverOverlay({
    onRematch: () => {
      runBetweenMatchTransition(() => {
        if (currentMode === 'online' && activeTransport) {
          activeTransport.requestRematch();
          showGlobalToast('WAITING FOR OPPONENT REMATCH...');
        } else {
          startMatch(currentMode, bot.getTier());
        }
      });
    },
    onShop: () => {
      void audioManager.playSfx('ui_click');
      shopModal.show();
    },
    onMainMenu: () => {
      void audioManager.playSfx('ui_click');
      runBetweenMatchTransition(() => {
        cancelOnline();
        draftOverlay.hideImmediate();
        void audioManager.playBgm('menu');
        titleScreen.show();
      });
    },
    onFreeAd: () => {
      if (adBonusClaimedThisMatch) return;
      adBonusClaimedThisMatch = true;
      store.requestRewardedAd('shards_100', () => {
        void audioManager.playSfx('shop_buy');
      });
    },
  });

  const pauseScreen = new PauseScreen({
    onResume: () => {
      void audioManager.playSfx('ui_click');
    },
    onRestart: () => {
      if (currentMode === 'online') {
        activeTransport?.requestRematch();
        showGlobalToast('REMATCH REQUESTED');
      } else {
        startMatch(currentMode, bot.getTier());
      }
    },
    onMainMenu: () => {
      void audioManager.playSfx('ui_click');
      cancelOnline();
      draftOverlay.hideImmediate();
      void audioManager.playBgm('menu');
      titleScreen.show();
    },
  });

  const titleScreen = new TitleScreen(shopState, store, {
    onStartMatch: (mode, tier) => {
      pauseScreen.hide();
      startMatch(mode, tier);
    },
    onQuickplay: () => {
      startQuickplay();
    },
    onCreateFriendRoom: (roomId) => {
      joinOnlineRoom(roomId, true);
    },
    onJoinFriendRoom: (roomId) => {
      joinOnlineRoom(roomId, false);
    },
    onCancelOnline: () => {
      cancelOnline();
    },
    onTierChange: (tier) => {
      bot.setTier(tier);
      void audioManager.playSfx('ui_click');
    },
    onOpenShop: () => {
      shopModal.show();
    },
    onOpenPacks: () => {
      packModal.show();
    },
    onLaunchTransition: () => {
      titleBackdrop.triggerLaunchZoom();
    },
    onParallax: (nx, ny) => {
      titleBackdrop.setParallax(nx, ny);
    },
    onNameChange: (name) => {
      const saved = shopState.setCustomPlayerName(name);
      if (saved) {
        localUsername = saved;
        activeTransport?.sendNameUpdate(saved);
      }
    },
  });

  const runBetweenMatchTransition = (onDone: () => void): void => {
    const requested = crazyGames.requestMidgameAd({
      adStarted: () => {
        adPlaying = true;
        audioManager.setAdPaused(true);
      },
      adFinished: () => {
        audioManager.setAdPaused(false);
        adPlaying = false;
        onDone();
      },
      adError: () => {
        audioManager.setAdPaused(false);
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
            if (currentMode === 'online' && activeTransport) {
              activeTransport.requestRematch();
              showGlobalToast('WAITING FOR OPPONENT REMATCH...');
            } else {
              startMatch(currentMode, bot.getTier());
            }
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
            cancelOnline();
            draftOverlay.hideImmediate();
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
          if (currentMode === 'online' && activeTransport) {
            activeTransport.requestRematch();
            showGlobalToast('WAITING FOR OPPONENT REMATCH...');
          } else {
            startMatch(currentMode, bot.getTier());
          }
        });
      }
    },
  });

  input.refreshDeviceDetection();
  titleScreen.setUsername(localUsername);
  void crazyGames.getUser().then((user) => {
    localUsername = shopState.getResolvedPlayerName(user?.username ?? null);
    titleScreen.setUsername(localUsername);
  });
  crazyGames.addAuthListener((user) => {
    shopState.reloadFromStorage();
    localUsername = shopState.getResolvedPlayerName(user?.username ?? null);
    titleScreen.setUsername(localUsername);
    if (titleScreen.isVisible()) {
      titleScreen.refreshData();
    }
  });

  // CrazyGames "Play with Friends" boot & mid-session invite listeners
  const inviteRoom = crazyGames.getInviteRoomId();
  if (inviteRoom) {
    joinOnlineRoom(inviteRoom, false);
  } else if (crazyGames.isInstantMultiplayer()) {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < 6; i++) code += chars[Math.floor(Math.random() * chars.length)];
    joinOnlineRoom(code, true);
  }
  crazyGames.addJoinRoomListener((roomId) => {
    joinOnlineRoom(roomId, false);
  });

  window.addEventListener('keydown', (e) => {
    if (adPlaying) return;
    if (draftOverlay.isVisible() && state.phase === 'DRAFT') {
      const localSlot = getLocalSlot();
      const isLocalDrafter =
        state.draftPlayerId !== null &&
        (currentMode === 'local2p' || state.draftPlayerId === localSlot);
      if (isLocalDrafter) {
        if (e.code === 'Digit1' || e.code === 'Numpad1') {
          draftOverlay.triggerPickAnimation(0);
          return;
        }
        if (e.code === 'Digit2' || e.code === 'Numpad2') {
          draftOverlay.triggerPickAnimation(1);
          return;
        }
        if (e.code === 'Digit3' || e.code === 'Numpad3') {
          draftOverlay.triggerPickAnimation(2);
          return;
        }
      }
    }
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
  if (isShowcase) {
    titleScreen.hide();
    fx.resetForRound(state.players[0].hp, state.players[1].hp);
  } else {
    void audioManager.playBgm('menu');
  }
  crazyGames.loadingStop();

  let lastTime = performance.now();
  let accumulator = 0;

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
      draftOverlay.hideImmediate();
      portraitHudBar.sync(false, state, ['PLAYER 1', 'PLAYER 2']);
      matchOverOverlay.sync(false, state, ['PLAYER 1', 'PLAYER 2'], null, false);
      titleBackdrop.start();
      requestAnimationFrame(frame);
      return;
    }
    titleBackdrop.stop();

    const activePlay = !pauseScreen.isVisible() && !shopModal.isVisible() && !adPlaying;
    if (activePlay && (state.phase === 'PLAYING' || state.phase === 'ROUND_KO')) {
      crazyGames.gameplayStart();
    } else {
      crazyGames.gameplayStop();
    }

    const loadouts = getActiveLoadouts();
    const playerNames = getPlayerNames();
    const localSlot = getLocalSlot();
    let aimingFlags = input.getAimingFlags();

    if (currentMode === 'online' && activeTransport) {
      if (activePlay) {
        const localInput = input.sampleInputs(state)[0];
        activeTransport.sendInput(localInput);
        const interp = activeTransport.getInterpolatedGameState(localInput.aimAngle, now);
        if (interp) {
          state = interp;
        }
        aimingFlags = localSlot === 0 ? [aimingFlags[0], false] : [false, aimingFlags[0]];
      }
    } else if (activePlay) {
      if (fx.hitstopTimer > 0) {
        fx.hitstopTimer = Math.max(0, fx.hitstopTimer - rawDt);
      } else {
        accumulator += rawDt;
        while (accumulator >= FIXED_DT) {
          if (isShowcase && state.phase === 'MATCH_OVER') {
            state = createShowcaseState();
            fx.resetForRound(state.players[0].hp, state.players[1].hp);
            showcaseBot0.resetForRound();
            showcaseBot1.resetForRound();
          }

          const inputs = isShowcase
            ? ([
                showcaseBot0.decideInput(state, 0, FIXED_DT),
                showcaseBot1.decideInput(state, 1, FIXED_DT),
              ] as [ReturnType<SmartBot['decideInput']>, ReturnType<SmartBot['decideInput']>])
            : (() => {
                const humanInputs = input.sampleInputs(state);
                return currentMode === 'bot'
                  ? ([humanInputs[0], bot.decideInput(state, 1, FIXED_DT)] as [
                      typeof humanInputs[0],
                      typeof humanInputs[1],
                    ])
                  : humanInputs;
              })();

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

    const isDraft = state.phase === 'DRAFT';
    const isLocalDrafter =
      !isShowcase &&
      isDraft &&
      state.draftPlayerId !== null &&
      (currentMode === 'local2p' || state.draftPlayerId === localSlot);
    const drafterLabel =
      state.draftPlayerId !== null
        ? isShowcase
          ? playerNames[state.draftPlayerId]
          : currentMode === 'online'
            ? playerNames[state.draftPlayerId]
            : currentMode === 'bot' && state.draftPlayerId === 1
              ? 'BOT'
              : `PLAYER ${state.draftPlayerId + 1}`
        : 'OPPONENT';

    draftOverlay.sync(
      isDraft && !pauseScreen.isVisible() && !shopModal.isVisible(),
      state.draftPlayerId,
      state.draftChoices,
      state.draftTimer,
      isLocalDrafter,
      drafterLabel,
    );

    let payoutSummary: string | null = null;
    if (lastPayout) {
      const streakStr =
        lastPayout.streakBonus > 0 ? ` (+${lastPayout.streakBonus} STREAK)` : '';
      const adStr = adBonusClaimedThisMatch ? ' +100 AD' : '';
      payoutSummary = `EARNED +${animatedPayoutShards} ◆${streakStr}${adStr}  ·  BALANCE: ${shopState.getShards()} ◆`;
    }

    const isPortraitViewport = window.innerHeight > window.innerWidth;
    portraitHudBar.sync(
      !isShowcase && isPortraitViewport && state.phase !== 'MATCH_OVER',
      state,
      playerNames,
    );
    matchOverOverlay.sync(
      !isShowcase && state.phase === 'MATCH_OVER' && !shopModal.isVisible(),
      state,
      playerNames,
      payoutSummary,
      !adBonusClaimedThisMatch,
    );

    if (rawDt > 0) {
      smoothedFps = smoothedFps * 0.9 + (1 / rawDt) * 0.1;
    }
    netDiagBadge.sync(
      !titleScreen.isVisible() && currentMode === 'online' && Boolean(activeTransport),
      smoothedFps,
      activeTransport?.getPingMs() ?? 0,
    );

    fx.update(rawDt, state.players);
    renderer.render(
      state,
      fx,
      audioManager.isMuted(),
      input.getTouchOverlayState(),
      aimingFlags,
      {
        isBotMatch: currentMode === 'bot',
        botToast:
          botToastTimer > 0
            ? { text: botToastText, alpha: Math.min(1, botToastTimer / 0.5) }
            : null,
        showTouchOverlay: activePlay,
        hideCanvasDraft: true,
        playerNames,
        loadouts,
        payoutSummary,
      },
    );

    requestAnimationFrame(frame);
  };

  requestAnimationFrame(frame);
}

void bootstrap();
