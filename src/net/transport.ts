import type { GameState, PlayerInput, SimEvent } from '../sim/types';
import type { NetCosmeticLoadout, NetPlayerMeta } from './protocol';

export interface TransportCallbacks {
  onWelcome?: (slot: 0 | 1, roomId: string, waiting: boolean, players: [NetPlayerMeta | null, NetPlayerMeta | null]) => void;
  onRoster?: (waiting: boolean, players: [NetPlayerMeta | null, NetPlayerMeta | null]) => void;
  onMatchStart?: (players: [NetPlayerMeta, NetPlayerMeta]) => void;
  onEvents?: (events: SimEvent[]) => void;
  onOpponentDisconnected?: (graceSeconds: number) => void;
  onOpponentReconnected?: () => void;
  onOpponentForfeit?: (winnerSlot: 0 | 1) => void;
  onRoomFull?: () => void;
  onFallbackToBot?: (reason: string) => void;
}

export interface Transport {
  connect(roomId: string, playerName: string, loadout: NetCosmeticLoadout): void;
  sendInput(input: PlayerInput): void;
  requestRematch(): void;
  disconnect(): void;
  getLocalSlot(): 0 | 1;
  getRoomId(): string;
  getRoster(): [NetPlayerMeta | null, NetPlayerMeta | null];
  isConnected(): boolean;
  isMatchActive(): boolean;
  getInterpolatedGameState(localAimAngle: number, nowMs: number): GameState | null;
}
