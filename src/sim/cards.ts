import { mulberry32Next } from './rng';
import type { CardDef, CardId, Player } from './types';

export const CARD_REGISTRY: readonly CardDef[] = [
  // Original 15 Starter-Unlocked Cards
  {
    id: 'mitosis',
    name: 'MITOSIS',
    tag: 'OFFENSE',
    rarity: 'RARE',
    starterUnlocked: true,
    description: 'Bullet splits into 2 (±18°) on 1st bounce (70% dmg)',
    maxStacks: 2,
  },
  {
    id: 'backfire',
    name: 'BACKFIRE',
    tag: 'OFFENSE',
    rarity: 'COMMON',
    starterUnlocked: true,
    description: 'Fires an extra shot simultaneously behind you',
    maxStacks: 2,
  },
  {
    id: 'scatter',
    name: 'SCATTER',
    tag: 'OFFENSE',
    rarity: 'UNCOMMON',
    starterUnlocked: true,
    description: '+2 bullets in a ±12° fan, -25% dmg each',
    maxStacks: 2,
  },
  {
    id: 'heavy_slug',
    name: 'HEAVY SLUG',
    tag: 'OFFENSE',
    rarity: 'COMMON',
    starterUnlocked: true,
    description: '+15 base DMG, +35% radius, +25% reload time',
    maxStacks: 3,
  },
  {
    id: 'overclock',
    name: 'OVERCLOCK',
    tag: 'PHYSICS',
    rarity: 'RARE',
    starterUnlocked: true,
    description: 'Each bounce adds +25% speed and +10 DMG',
    maxStacks: 3,
  },
  {
    id: 'phantom_wall',
    name: 'PHANTOM WALL',
    tag: 'PHYSICS',
    rarity: 'UNCOMMON',
    starterUnlocked: true,
    description: 'Bullets pass straight through the 1st wall',
    maxStacks: 1,
  },
  {
    id: 'magnetic_arc',
    name: 'MAGNETIC ARC',
    tag: 'PHYSICS',
    rarity: 'RARE',
    starterUnlocked: true,
    description: 'Bullets gently home toward opponent after 1st bounce',
    maxStacks: 2,
  },
  {
    id: 'ricochet_plus',
    name: 'RICOCHET+',
    tag: 'PHYSICS',
    rarity: 'COMMON',
    starterUnlocked: true,
    description: '+3 max wall bounces and +15% bullet speed',
    maxStacks: 3,
  },
  {
    id: 'vampiric',
    name: 'VAMPIRIC',
    tag: 'DEFENSE',
    rarity: 'UNCOMMON',
    starterUnlocked: true,
    description: 'Bullet damage heals you for 30% dealt',
    maxStacks: 2,
  },
  {
    id: 'aegis_plating',
    name: 'AEGIS PLATING',
    tag: 'DEFENSE',
    rarity: 'COMMON',
    starterUnlocked: true,
    description: '+35 Max HP immediately and on round start',
    maxStacks: 3,
  },
  {
    id: 'glass_cannon',
    name: 'GLASS CANNON',
    tag: 'DEFENSE',
    rarity: 'RARE',
    starterUnlocked: true,
    description: '+50% all bullet DMG, -30 Max HP (min 40)',
    maxStacks: 2,
  },
  {
    id: 'second_wind',
    name: 'SECOND WIND',
    tag: 'DEFENSE',
    rarity: 'RARE',
    starterUnlocked: true,
    description: 'Once/round survive fatal hit at 15 HP + shockwave',
    maxStacks: 1,
  },
  {
    id: 'parry_master',
    name: 'PARRY MASTER',
    tag: 'MOBILITY',
    rarity: 'UNCOMMON',
    starterUnlocked: true,
    description: 'Parry window doubled; reflected shots +100% DMG',
    maxStacks: 2,
  },
  {
    id: 'phase_blink',
    name: 'PHASE BLINK',
    tag: 'MOBILITY',
    rarity: 'UNCOMMON',
    starterUnlocked: true,
    description: 'Dash teleports instantly through arena walls',
    maxStacks: 1,
  },
  {
    id: 'decoy_shell',
    name: 'DECOY SHELL',
    tag: 'MOBILITY',
    rarity: 'COMMON',
    starterUnlocked: true,
    description: 'Dash drops 30-HP decoy that explodes (20 DMG)',
    maxStacks: 2,
  },

  // 22 New Pack-Unlockable Build-Around Cards
  {
    id: 'needle_rail',
    name: 'NEEDLE RAIL',
    tag: 'PHYSICS',
    rarity: 'UNCOMMON',
    starterUnlocked: false,
    description: '2x speed, pierces enemy bullets, 15->35->65 bounce DMG',
    maxStacks: 1,
  },
  {
    id: 'pinball_fever',
    name: 'PINBALL FEVER',
    tag: 'PHYSICS',
    rarity: 'RARE',
    starterUnlocked: false,
    description: '+18% speed & +1 max bounce per bounce; -20% initial speed',
    maxStacks: 2,
  },
  {
    id: 'boomerang',
    name: 'BOOMERANG',
    tag: 'PHYSICS',
    rarity: 'UNCOMMON',
    starterUnlocked: false,
    description: 'On final bounce, reverses toward owner (+1 bounce, safe)',
    maxStacks: 1,
  },
  {
    id: 'ghost_round',
    name: 'GHOST ROUND',
    tag: 'OFFENSE',
    rarity: 'RARE',
    starterUnlocked: false,
    description: 'Every 3rd shot phases through 1st wall & gains +20 DMG',
    maxStacks: 1,
  },
  {
    id: 'gravity_well',
    name: 'GRAVITY WELL',
    tag: 'PHYSICS',
    rarity: 'RARE',
    starterUnlocked: false,
    description: 'Bullets curve toward enemy after 1st bounce; -15% fire rate',
    maxStacks: 2,
  },
  {
    id: 'sniper_rig',
    name: 'SNIPER RIG',
    tag: 'OFFENSE',
    rarity: 'RARE',
    starterUnlocked: false,
    description: 'Stand still 0.45s to charge (+50% speed, +25 DMG, sight)',
    maxStacks: 1,
  },
  {
    id: 'cluster_bomb',
    name: 'CLUSTER BOMB',
    tag: 'OFFENSE',
    rarity: 'MYTHIC',
    starterUnlocked: false,
    description: 'On 2nd bounce splits into 4 mini pellets (12 DMG); -30% fire rate',
    maxStacks: 1,
  },
  {
    id: 'overdrive',
    name: 'OVERDRIVE',
    tag: 'MOBILITY',
    rarity: 'COMMON',
    starterUnlocked: false,
    description: '+28% move speed, -20% dash cooldown, -15 Max HP',
    maxStacks: 2,
  },
  {
    id: 'anchor_hull',
    name: 'ANCHOR HULL',
    tag: 'DEFENSE',
    rarity: 'UNCOMMON',
    starterUnlocked: false,
    description: '+30 Max HP, 40% knockback resistance, -18% move speed',
    maxStacks: 2,
  },
  {
    id: 'magnet_parry',
    name: 'MAGNET PARRY',
    tag: 'MOBILITY',
    rarity: 'UNCOMMON',
    starterUnlocked: false,
    description: '+35% parry radius, reflected shots 1.5x speed, +15% dash CD',
    maxStacks: 2,
  },
  {
    id: 'phase_shift',
    name: 'PHASE SHIFT',
    tag: 'MOBILITY',
    rarity: 'RARE',
    starterUnlocked: false,
    description: 'Full bullet intangibility across entire dash (disables parry)',
    maxStacks: 1,
  },
  {
    id: 'mirror_decoy',
    name: 'MIRROR DECOY',
    tag: 'MOBILITY',
    rarity: 'RARE',
    starterUnlocked: false,
    description: 'Dash leaves 1.8s decoy that blocks/reflects 1 shot; +20% dash CD',
    maxStacks: 1,
  },
  {
    id: 'blink_parry',
    name: 'BLINK PARRY',
    tag: 'MOBILITY',
    rarity: 'MYTHIC',
    starterUnlocked: false,
    description: 'Parrying teleports 140px behind enemy & resets dash CD; -15 Max HP',
    maxStacks: 1,
  },
  {
    id: 'shock_mine',
    name: 'SHOCK MINE',
    tag: 'OFFENSE',
    rarity: 'UNCOMMON',
    starterUnlocked: false,
    description: 'Dash drops proximity mine (20 DMG + slow, max 2, 6s)',
    maxStacks: 1,
  },
  {
    id: 'bumper_pulse',
    name: 'BUMPER PULSE',
    tag: 'PHYSICS',
    rarity: 'UNCOMMON',
    starterUnlocked: false,
    description: 'Wall bounces emit 55px pulse nudging nearby bullets & pucks',
    maxStacks: 1,
  },
  {
    id: 'plasma_wake',
    name: 'PLASMA WAKE',
    tag: 'OFFENSE',
    rarity: 'RARE',
    starterUnlocked: false,
    description: 'Firing leaves 0.9s laser wake (12 DMG); -15% fire rate',
    maxStacks: 1,
  },
  {
    id: 'portal_wall',
    name: 'PORTAL WALL',
    tag: 'PHYSICS',
    rarity: 'MYTHIC',
    starterUnlocked: false,
    description: 'Bullets hitting left/right walls wrap once with +15 DMG',
    maxStacks: 1,
  },
  {
    id: 'gamblers_chamber',
    name: "GAMBLER'S CHAMBER",
    tag: 'OFFENSE',
    rarity: 'UNCOMMON',
    starterUnlocked: false,
    description: 'Each shot rolls 0.5x, 1.0x, 1.5x, or 2.2x DMG via match PRNG',
    maxStacks: 1,
  },
  {
    id: 'vampiric_ricochet',
    name: 'VAMPIRIC RICOCHET',
    tag: 'DEFENSE',
    rarity: 'RARE',
    starterUnlocked: false,
    description: '2+ bounce hits heal 18 HP; -15 Max HP',
    maxStacks: 2,
  },
  {
    id: 'twin_barrel',
    name: 'TWIN BARREL',
    tag: 'OFFENSE',
    rarity: 'MYTHIC',
    starterUnlocked: false,
    description: 'Every 4th shot fires 2 parallel bullets (75% DMG); -15% fire rate',
    maxStacks: 1,
  },
  {
    id: 'blood_oath',
    name: 'BLOOD OATH',
    tag: 'DEFENSE',
    rarity: 'MYTHIC',
    starterUnlocked: false,
    description: 'Start rounds at 50% HP; +35% fire rate, +25% speed, +15 DMG',
    maxStacks: 1,
  },
  {
    id: 'chrono_parry',
    name: 'CHRONO PARRY',
    tag: 'MOBILITY',
    rarity: 'MYTHIC',
    starterUnlocked: false,
    description: 'Parrying creates 0.8s time-dilation field slowing enemy by 45%',
    maxStacks: 1,
  },
] as const;

export const CARD_MAP: Record<CardId, CardDef> = Object.fromEntries(
  CARD_REGISTRY.map((c) => [c.id, c]),
) as Record<CardId, CardDef>;

export function getCardStacks(player: Player, cardId: CardId): number {
  return player.cards[cardId] ?? 0;
}

export const STARTER_CARD_IDS: readonly CardId[] = CARD_REGISTRY.filter(
  (c) => c.starterUnlocked,
).map((c) => c.id);

export function getAvailableCards(
  player: Player,
  unlockedPool?: readonly CardId[],
): CardDef[] {
  const allowed = unlockedPool ? new Set<CardId>(unlockedPool) : null;
  return CARD_REGISTRY.filter(
    (c) => (!allowed || allowed.has(c.id)) && getCardStacks(player, c.id) < c.maxStacks,
  );
}

export function rollDraftChoices(
  player: Player,
  rngState: number,
  count = 3,
  unlockedPool?: readonly CardId[],
): { choices: CardId[]; nextRngState: number } {
  const pool = getAvailableCards(player, unlockedPool).map((c) => c.id);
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
  unlockedPool?: readonly CardId[],
): { cardId: CardId | null; nextRngState: number } {
  const { choices, nextRngState } = rollDraftChoices(player, rngState, 1, unlockedPool);
  return { cardId: choices[0] ?? null, nextRngState };
}

export function computePlayerMaxHp(player: Player): number {
  const aegis = getCardStacks(player, 'aegis_plating');
  const glass = getCardStacks(player, 'glass_cannon');
  const anchor = getCardStacks(player, 'anchor_hull');
  const overdrive = getCardStacks(player, 'overdrive');
  const blinkParry = getCardStacks(player, 'blink_parry');
  const vampRicochet = getCardStacks(player, 'vampiric_ricochet');
  return Math.max(
    40,
    100 + aegis * 35 + anchor * 30 - glass * 30 - (overdrive + blinkParry + vampRicochet) * 15,
  );
}

export function computePlayerReloadDuration(player: Player): number {
  const heavy = getCardStacks(player, 'heavy_slug');
  const grav = getCardStacks(player, 'gravity_well');
  const cluster = getCardStacks(player, 'cluster_bomb');
  const plasma = getCardStacks(player, 'plasma_wake');
  const twin = getCardStacks(player, 'twin_barrel');
  const blood = getCardStacks(player, 'blood_oath');

  let mult = Math.pow(1.25, heavy);
  if (grav > 0) mult *= Math.pow(1.15, grav);
  if (cluster > 0) mult *= 1.3;
  if (plasma > 0) mult *= 1.15;
  if (twin > 0) mult *= 1.15;
  if (blood > 0) mult *= 0.65;
  return 0.55 * mult;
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
  } else if (cardId === 'anchor_hull') {
    player.hp = Math.min(player.maxHp, player.hp + 30);
  } else {
    player.hp = Math.min(player.maxHp, player.hp);
  }

  player.reloadDuration = computePlayerReloadDuration(player);

  const overdrive = getCardStacks(player, 'overdrive');
  const magnetParry = getCardStacks(player, 'magnet_parry');
  const mirrorDecoy = getCardStacks(player, 'mirror_decoy');
  player.dashCooldownDuration =
    1.8 * Math.pow(0.8, overdrive) * Math.pow(1.15, magnetParry) * (mirrorDecoy > 0 ? 1.2 : 1);
}
