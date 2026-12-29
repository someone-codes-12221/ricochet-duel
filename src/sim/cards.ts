import { mulberry32Next } from './rng';
import type { CardDef, CardId, Player } from './types';

export const CARD_REGISTRY: readonly CardDef[] = [
  {
    id: 'mitosis',
    name: 'MITOSIS',
    tag: 'OFFENSE',
    description: 'Bullet splits into 2 (±18°) on 1st bounce (70% dmg)',
    maxStacks: 2,
  },
  {
    id: 'backfire',
    name: 'BACKFIRE',
    tag: 'OFFENSE',
    description: 'Fires an extra shot simultaneously behind you',
    maxStacks: 2,
  },
  {
    id: 'scatter',
    name: 'SCATTER',
    tag: 'OFFENSE',
    description: '+2 bullets in a ±12° fan, -25% dmg each',
    maxStacks: 2,
  },
  {
    id: 'heavy_slug',
    name: 'HEAVY SLUG',
    tag: 'OFFENSE',
    description: '+15 base DMG, +35% radius, +25% reload time',
    maxStacks: 3,
  },
  {
    id: 'overclock',
    name: 'OVERCLOCK',
    tag: 'PHYSICS',
    description: 'Each bounce adds +25% speed and +10 DMG',
    maxStacks: 3,
  },
  {
    id: 'phantom_wall',
    name: 'PHANTOM WALL',
    tag: 'PHYSICS',
    description: 'Bullets pass straight through the 1st wall',
    maxStacks: 1,
  },
  {
    id: 'magnetic_arc',
    name: 'MAGNETIC ARC',
    tag: 'PHYSICS',
    description: 'Bullets gently home toward opponent after 1st bounce',
    maxStacks: 2,
  },
  {
    id: 'ricochet_plus',
    name: 'RICOCHET+',
    tag: 'PHYSICS',
    description: '+3 max wall bounces and +15% bullet speed',
    maxStacks: 3,
  },
  {
    id: 'vampiric',
    name: 'VAMPIRIC',
    tag: 'DEFENSE',
    description: 'Bullet damage heals you for 30% dealt',
    maxStacks: 2,
  },
  {
    id: 'aegis_plating',
    name: 'AEGIS PLATING',
    tag: 'DEFENSE',
    description: '+35 Max HP immediately and on round start',
    maxStacks: 3,
  },
  {
    id: 'glass_cannon',
    name: 'GLASS CANNON',
    tag: 'DEFENSE',
    description: '+50% all bullet DMG, -30 Max HP (min 40)',
    maxStacks: 2,
  },
  {
    id: 'second_wind',
    name: 'SECOND WIND',
    tag: 'DEFENSE',
    description: 'Once/round survive fatal hit at 15 HP + shockwave',
    maxStacks: 1,
  },
  {
    id: 'parry_master',
    name: 'PARRY MASTER',
    tag: 'MOBILITY',
    description: 'Parry window doubled; reflected shots +100% DMG',
    maxStacks: 2,
  },
  {
    id: 'phase_blink',
    name: 'PHASE BLINK',
    tag: 'MOBILITY',
    description: 'Dash teleports instantly through arena walls',
    maxStacks: 1,
  },
  {
    id: 'decoy_shell',
    name: 'DECOY SHELL',
    tag: 'MOBILITY',
    description: 'Dash drops 30-HP decoy that explodes (20 DMG)',
    maxStacks: 2,
  },
] as const;

export const CARD_MAP: Record<CardId, CardDef> = Object.fromEntries(
  CARD_REGISTRY.map((c) => [c.id, c]),
) as Record<CardId, CardDef>;

export function getCardStacks(player: Player, cardId: CardId): number {
  return player.cards[cardId] ?? 0;
}

export function getAvailableCards(player: Player): CardDef[] {
  return CARD_REGISTRY.filter((c) => getCardStacks(player, c.id) < c.maxStacks);
}

export function rollDraftChoices(
  player: Player,
  rngState: number,
  count = 3,
): { choices: CardId[]; nextRngState: number } {
  const pool = getAvailableCards(player).map((c) => c.id);
  const choices: CardId[] = [];
  let state = rngState;

  while (choices.length < count && pool.length > 0) {
    const res = mulberry32Next(state);
    state = res.nextState;
    const idx = Math.floor(res.value * pool.length);
    const [picked] = pool.splice(idx, 1);
    choices.push(picked);
  }

  return { choices, nextRngState: state };
}

export function rollSingleBonusCard(
  player: Player,
  rngState: number,
): { cardId: CardId | null; nextRngState: number } {
  const { choices, nextRngState } = rollDraftChoices(player, rngState, 1);
  return { cardId: choices[0] ?? null, nextRngState };
}

export function computePlayerMaxHp(player: Player): number {
  const aegis = getCardStacks(player, 'aegis_plating');
  const glass = getCardStacks(player, 'glass_cannon');
  return Math.max(40, 100 + aegis * 35 - glass * 30);
}

export function applyCardToPlayer(player: Player, cardId: CardId): void {
  const def = CARD_MAP[cardId];
  const current = getCardStacks(player, cardId);
  if (current >= def.maxStacks) return;

  player.cards[cardId] = current + 1;

  // Immediate stat adjustments
  const newMaxHp = computePlayerMaxHp(player);
  player.maxHp = newMaxHp;
  if (cardId === 'aegis_plating') {
    player.hp = Math.min(player.maxHp, player.hp + 35);
  } else {
    player.hp = Math.min(player.maxHp, player.hp);
  }

  // Recompute reload duration (HEAVY SLUG +25% per stack)
  const heavyStacks = getCardStacks(player, 'heavy_slug');
  player.reloadDuration = 0.55 * Math.pow(1.25, heavyStacks);
}
