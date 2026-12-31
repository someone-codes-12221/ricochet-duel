import { CARD_MAP, CARD_REGISTRY, STARTER_CARD_IDS } from '../sim/cards';
import type { CardId, CardRarity } from '../sim/types';
export type CosmeticCategory = 'skin' | 'trail' | 'killFx' | 'parryFx';
export type CosmeticRarity = 'STANDARD' | 'MYTHIC';

export type SkinId =
  | 'skin_default'
  | 'skin_hex'
  | 'skin_ceramic'
  | 'skin_pixel'
  | 'skin_reticle'
  | 'skin_crown'
  | 'skin_seraph';

export type TrailId =
  | 'trail_clean'
  | 'trail_dashed'
  | 'trail_spark'
  | 'trail_prism'
  | 'trail_lightning'
  | 'trail_ink';

export type KillFxId =
  | 'kill_shard'
  | 'kill_glass'
  | 'kill_ink'
  | 'kill_mono'
  | 'kill_nova'
  | 'kill_eclipse';

export type ParryFxId =
  | 'parry_white'
  | 'parry_comic'
  | 'parry_diamond'
  | 'parry_cross'
  | 'parry_chrono';

export type CosmeticId = SkinId | TrailId | KillFxId | ParryFxId;

export interface CosmeticDef {
  id: CosmeticId;
  name: string;
  category: CosmeticCategory;
  price: number;
  description: string;
  rarity?: CosmeticRarity;
  sfxOverride?: string;
}

export interface EquippedLoadout {
  skin: SkinId;
  trail: TrailId;
  killFx: KillFxId;
  parryFx: ParryFxId;
}

export type BountyMetric =
  | 'overcharged_hits'
  | 'parries'
  | 'matches_won'
  | 'rounds_won'
  | 'pillars_broken';

export interface BountyDef {
  id: string;
  label: string;
  metric: BountyMetric;
  target: number;
  reward: number;
}

export interface BountyProgress {
  id: string;
  label: string;
  metric: BountyMetric;
  progress: number;
  target: number;
  reward: number;
  claimed: boolean;
}

export interface PersistedShopData {
  shards: number;
  currentStreak: number;
  bestStreak: number;
  unlocked: CosmeticId[];
  equipped: EquippedLoadout;
  bounties: BountyProgress[];
  bountyRotationIndex: number;
  mythicTrialActive: boolean;
  playerName?: string;
  unlockedCardIds?: CardId[];
  matchDeckIds?: CardId[];
  mythicPityCount?: number;
  freeWelcomePackClaimed?: boolean;
}

export type PackTier = 'STANDARD' | 'OVERCLOCK' | 'CHAOS';

export interface PackPullResult {
  cardId: CardId;
  rarity: CardRarity;
  isNew: boolean;
  refundShards: number;
}

export interface MatchPayout {
  won: boolean;
  baseShards: number;
  streakBonus: number;
  totalShards: number;
  newStreak: number;
}

export interface StorageAdapter {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export const COSMETIC_CATALOG: readonly CosmeticDef[] = [
  // Shell Skins (7: 6 + 1 Mythic)
  { id: 'skin_default', name: 'DEFAULT RING', category: 'skin', price: 0, description: 'Chamfered armor arcs & twin-prong barrel' },
  { id: 'skin_hex', name: 'HEX CORE', category: 'skin', price: 100, description: 'Articulated hex chassis with recoil brackets' },
  { id: 'skin_ceramic', name: 'CRACKED CERAMIC', category: 'skin', price: 180, description: 'Porcelain shell with glowing kintsugi cracks' },
  { id: 'skin_pixel', name: 'RETRO PIXEL', category: 'skin', price: 220, description: 'Stepped 8-bit sprite shell & pixel cursor' },
  { id: 'skin_reticle', name: 'TARGET RETICLE', category: 'skin', price: 300, description: 'Crosshair dial with tightening rangefinder' },
  { id: 'skin_crown', name: 'GOLD CROWN', category: 'skin', price: 450, description: 'Brushed gold crest with floating crown spikes' },
  { id: 'skin_seraph', name: 'VOID SERAPH', category: 'skin', price: 750, rarity: 'MYTHIC', description: 'Obsidian core with bladed crescent wings' },

  // Bullet Trails (6: 5 + 1 Mythic)
  { id: 'trail_clean', name: 'CLEAN LINE', category: 'trail', price: 0, description: 'Tapered dart head & variable-width wedge' },
  { id: 'trail_dashed', name: 'DASHED INK', category: 'trail', price: 120, description: 'Comic halftone dashes & diamond slug' },
  { id: 'trail_spark', name: 'SPARK STREAM', category: 'trail', price: 200, description: 'Braided twin-ribbon & spinning spark flecks' },
  { id: 'trail_prism', name: 'PRISM RIBBON', category: 'trail', price: 320, description: 'Chromatic cyan/pink split ribbon & core' },
  { id: 'trail_lightning', name: 'LIGHTNING ARC', category: 'trail', price: 450, description: 'Crackling procedural bolt with micro-forks' },
  { id: 'trail_ink', name: 'INK CALLIGRAPHY', category: 'trail', price: 750, rarity: 'MYTHIC', description: 'Sumi-e dry-brush stroke & ink splatter stamps' },

  // Kill FX (6: 5 + 1 Mythic)
  { id: 'kill_shard', name: 'SHARD BURST', category: 'killFx', price: 0, description: '8-point star morph into chamfered shards' },
  { id: 'kill_glass', name: 'GLASS SHATTER', category: 'killFx', price: 150, description: 'Spiderweb cracks into tumbling mirror wedges', sfxOverride: 'pillar_break' },
  { id: 'kill_ink', name: 'INK STAMP', category: 'killFx', price: 240, description: 'Wobble-melt into comic blotch & droplets' },
  { id: 'kill_mono', name: 'MONOCHROME FLASH', category: 'killFx', price: 350, description: 'Invert mask + CRT slit collapse starburst' },
  { id: 'kill_nova', name: 'SHOCKWAVE NOVA', category: 'killFx', price: 500, description: 'Singularity implode into 3 hex shockwaves', sfxOverride: 'hit_heavy' },
  { id: 'kill_eclipse', name: 'ECLIPSE CUT', category: 'killFx', price: 800, rarity: 'MYTHIC', description: 'Razor diagonal slice splitting puck in half', sfxOverride: 'parry' },

  // Parry FX (5: 4 + 1 Mythic)
  { id: 'parry_white', name: 'WHITE RING', category: 'parryFx', price: 0, description: 'Double shockwave ring & directional cone' },
  { id: 'parry_comic', name: 'COMIC CLASH', category: 'parryFx', price: 160, description: '12-spike manga starburst & CLANG flash' },
  { id: 'parry_diamond', name: 'DIAMOND FLARE', category: 'parryFx', price: 280, description: 'Nested 4-point flares & lens-cross spikes' },
  { id: 'parry_cross', name: 'CROSS SLASH', category: 'parryFx', price: 420, description: 'Dual curved X-cut sword slash arcs' },
  { id: 'parry_chrono', name: 'CHRONO FRACTURE', category: 'parryFx', price: 700, rarity: 'MYTHIC', description: 'Polygonal crack web & chromatic snap ring' },
] as const;

export const COSMETIC_MAP: Record<CosmeticId, CosmeticDef> = Object.fromEntries(
  COSMETIC_CATALOG.map((c) => [c.id, c]),
) as Record<CosmeticId, CosmeticDef>;

export const MYTHIC_TRIAL_LOADOUT: EquippedLoadout = {
  skin: 'skin_seraph',
  trail: 'trail_ink',
  killFx: 'kill_eclipse',
  parryFx: 'parry_chrono',
};

const BOUNTY_POOL: readonly BountyDef[] = [
  { id: 'b_bank', label: 'Land 3 Overcharged Shots', metric: 'overcharged_hits', target: 3, reward: 40 },
  { id: 'b_parry', label: 'Parry 2 Incoming Bullets', metric: 'parries', target: 2, reward: 50 },
  { id: 'b_wins', label: 'Win 2 Matches', metric: 'matches_won', target: 2, reward: 60 },
  { id: 'b_rounds', label: 'Win 4 Rounds', metric: 'rounds_won', target: 4, reward: 40 },
  { id: 'b_pillars', label: 'Shatter 4 Destructible Blocks', metric: 'pillars_broken', target: 4, reward: 35 },
  { id: 'b_bank_pro', label: 'Land 6 Overcharged Shots', metric: 'overcharged_hits', target: 6, reward: 70 },
];

const STORAGE_KEY = 'ricochet_duel_shop_v1';

const defaultStorage: StorageAdapter = {
  getItem: (key) => {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  setItem: (key, value) => {
    try {
      localStorage.setItem(key, value);
    } catch {
      // Ignore storage quota / privacy errors
    }
  },
};

function makeBountyBatch(rotationIndex: number): BountyProgress[] {
  const out: BountyProgress[] = [];
  for (let i = 0; i < 3; i++) {
    const def = BOUNTY_POOL[(rotationIndex * 3 + i) % BOUNTY_POOL.length];
    out.push({
      id: def.id,
      label: def.label,
      metric: def.metric,
      progress: 0,
      target: def.target,
      reward: def.reward,
      claimed: false,
    });
  }
  return out;
}

function createDefaultData(): PersistedShopData {
  return {
    shards: 0,
    currentStreak: 0,
    bestStreak: 0,
    unlocked: ['skin_default', 'trail_clean', 'kill_shard', 'parry_white'],
    equipped: {
      skin: 'skin_default',
      trail: 'trail_clean',
      killFx: 'kill_shard',
      parryFx: 'parry_white',
    },
    bounties: makeBountyBatch(0),
    bountyRotationIndex: 0,
    mythicTrialActive: false,
  };
}

export class ShopStateManager {
  private storage: StorageAdapter;
  private data: PersistedShopData;
  private listeners = new Set<() => void>();
  private saveTimer: number | null = null;
  private dirty = false;

  constructor(storage: StorageAdapter = defaultStorage) {
    this.storage = storage;
    this.data = this.load();

    if (typeof window !== 'undefined') {
      window.addEventListener('pagehide', () => this.flushSave());
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) this.flushSave();
      });
    }
  }

  private isValidCosmetic(id: unknown, category?: string): id is CosmeticId {
    if (typeof id !== 'string' || !(id in COSMETIC_MAP)) return false;
    if (category) return COSMETIC_MAP[id as CosmeticId].category === category;
    return true;
  }

  private load(): PersistedShopData {
    const fallback = createDefaultData();
    let raw: string | null = null;
    try {
      raw = this.storage.getItem(STORAGE_KEY);
    } catch {
      return fallback;
    }
    if (!raw) return fallback;
    try {
      const parsed = JSON.parse(raw) as Partial<PersistedShopData>;
      if (!parsed || typeof parsed !== 'object') return fallback;

      const validUnlocked = Array.isArray(parsed.unlocked)
        ? parsed.unlocked.filter((id): id is CosmeticId => this.isValidCosmetic(id))
        : [];
      const unlocked = Array.from(new Set([...fallback.unlocked, ...validUnlocked]));

      const skin = this.isValidCosmetic(parsed.equipped?.skin, 'skin') && unlocked.includes(parsed.equipped.skin)
        ? parsed.equipped.skin
        : fallback.equipped.skin;
      const trail = this.isValidCosmetic(parsed.equipped?.trail, 'trail') && unlocked.includes(parsed.equipped.trail)
        ? parsed.equipped.trail
        : fallback.equipped.trail;
      const killFx = this.isValidCosmetic(parsed.equipped?.killFx, 'killFx') && unlocked.includes(parsed.equipped.killFx)
        ? parsed.equipped.killFx
        : fallback.equipped.killFx;
      const parryFx = this.isValidCosmetic(parsed.equipped?.parryFx, 'parryFx') && unlocked.includes(parsed.equipped.parryFx)
        ? parsed.equipped.parryFx
        : fallback.equipped.parryFx;

      const validBounties =
        Array.isArray(parsed.bounties) &&
        parsed.bounties.length === 3 &&
        parsed.bounties.every(
          (b) =>
            b &&
            typeof b.id === 'string' &&
            typeof b.label === 'string' &&
            typeof b.progress === 'number' &&
            Number.isFinite(b.progress) &&
            typeof b.target === 'number' &&
            Number.isFinite(b.target) &&
            b.target > 0 &&
            typeof b.reward === 'number' &&
            Number.isFinite(b.reward),
        )
          ? parsed.bounties
          : fallback.bounties;

      return {
        shards:
          typeof parsed.shards === 'number' && Number.isFinite(parsed.shards) && parsed.shards >= 0
            ? Math.floor(parsed.shards)
            : 0,
        currentStreak:
          typeof parsed.currentStreak === 'number' && Number.isFinite(parsed.currentStreak)
            ? Math.max(0, Math.floor(parsed.currentStreak))
            : 0,
        bestStreak:
          typeof parsed.bestStreak === 'number' && Number.isFinite(parsed.bestStreak)
            ? Math.max(0, Math.floor(parsed.bestStreak))
            : 0,
        unlocked,
        equipped: { skin, trail, killFx, parryFx },
        bounties: validBounties,
        bountyRotationIndex:
          typeof parsed.bountyRotationIndex === 'number' && Number.isFinite(parsed.bountyRotationIndex)
            ? Math.max(0, Math.floor(parsed.bountyRotationIndex))
            : 0,
        mythicTrialActive: Boolean(parsed.mythicTrialActive),
      };
    } catch {
      return fallback;
    }
  }

  public flushSave(): void {
    if (this.saveTimer !== null) {
      window.clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }
    if (!this.dirty) return;
    this.dirty = false;
    try {
      this.storage.setItem(STORAGE_KEY, JSON.stringify(this.data));
    } catch {
      // Ignore storage errors
    }
  }

  private save(immediate = false): void {
    this.dirty = true;
    for (const cb of this.listeners) cb();
    if (immediate || typeof window === 'undefined') {
      this.flushSave();
      return;
    }
    if (this.saveTimer !== null) {
      window.clearTimeout(this.saveTimer);
    }
    this.saveTimer = window.setTimeout(() => {
      this.saveTimer = null;
      this.flushSave();
    }, 300);
  }

  public subscribe(cb: () => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  public setStorageAdapter(adapter: StorageAdapter): void {
    const prev = this.data;
    this.storage = adapter;
    const cloud = this.load();
    this.data = {
      ...cloud,
      shards: Math.max(prev.shards, cloud.shards),
      currentStreak: Math.max(prev.currentStreak, cloud.currentStreak),
      bestStreak: Math.max(prev.bestStreak, cloud.bestStreak),
      unlocked: Array.from(new Set([...prev.unlocked, ...cloud.unlocked])),
    };
    this.save(true);
  }

  public reloadFromStorage(): void {
    this.data = this.load();
    for (const cb of this.listeners) cb();
  }

  public getShards(): number {
    return this.data.shards;
  }

  public static sanitizePlayerName(raw: string): string | null {
    const cleaned = raw
      .replace(/[\u0000-\u001F\u007F<>]/g, '')
      .replace(/[^A-Za-z0-9 _\-.]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 16)
      .toUpperCase();
    return cleaned.length >= 2 ? cleaned : null;
  }

  public getCustomPlayerName(): string | null {
    if (!this.data.playerName) return null;
    return ShopStateManager.sanitizePlayerName(this.data.playerName);
  }

  public setCustomPlayerName(raw: string): string | null {
    const sanitized = ShopStateManager.sanitizePlayerName(raw);
    if (!sanitized) return null;
    this.data.playerName = sanitized;
    this.save();
    return sanitized;
  }

  public getResolvedPlayerName(cgName?: string | null): string {
    const custom = this.getCustomPlayerName();
    if (custom) return custom;
    if (cgName) {
      const sanitizedCg = ShopStateManager.sanitizePlayerName(cgName);
      if (sanitizedCg) return sanitizedCg;
    }
    return 'PLAYER 1';
  }

  public getUnlockedCardIds(): CardId[] {
    const saved = this.data.unlockedCardIds;
    if (!Array.isArray(saved) || saved.length === 0) {
      return [...STARTER_CARD_IDS];
    }
    const valid = saved.filter((id): id is CardId => Boolean(CARD_MAP[id]));
    return Array.from(new Set([...STARTER_CARD_IDS, ...valid]));
  }

  public getRawMatchDeckIds(): CardId[] {
    const unlockedSet = new Set(this.getUnlockedCardIds());
    const saved = this.data.matchDeckIds;
    if (!Array.isArray(saved)) {
      return STARTER_CARD_IDS.slice(0, 20);
    }
    return Array.from(new Set(saved.filter((id): id is CardId => unlockedSet.has(id)))).slice(0, 20);
  }

  public getMatchDeckIds(): CardId[] {
    const unlocked = this.getUnlockedCardIds();
    const deck = this.getRawMatchDeckIds();
    for (const id of unlocked) {
      if (deck.length >= 20) break;
      if (!deck.includes(id)) deck.push(id);
    }
    return deck.slice(0, 20);
  }

  public toggleDeckCard(cardId: CardId): {
    ok: boolean;
    inDeck: boolean;
    full?: boolean;
    deck: CardId[];
  } {
    const unlockedSet = new Set(this.getUnlockedCardIds());
    if (!unlockedSet.has(cardId)) {
      return { ok: false, inDeck: false, deck: this.getRawMatchDeckIds() };
    }
    const deck = this.getRawMatchDeckIds();
    const idx = deck.indexOf(cardId);
    if (idx >= 0) {
      deck.splice(idx, 1);
      this.data.matchDeckIds = deck;
      this.save();
      return { ok: true, inDeck: false, deck };
    }
    if (deck.length >= 20) {
      return { ok: false, inDeck: false, full: true, deck };
    }
    deck.push(cardId);
    this.data.matchDeckIds = deck;
    this.save();
    return { ok: true, inDeck: true, deck };
  }

  public autoFillDeck(): CardId[] {
    const filled = this.getMatchDeckIds();
    this.data.matchDeckIds = filled;
    this.save();
    return filled;
  }

  public resetDeckToStarter(): CardId[] {
    const starter = STARTER_CARD_IDS.slice(0, 20);
    this.data.matchDeckIds = starter;
    this.save();
    return starter;
  }

  public getMythicPityCount(): number {
    return Math.max(0, Math.min(9, this.data.mythicPityCount ?? 0));
  }

  public hasFreeWelcomePack(): boolean {
    return !this.data.freeWelcomePackClaimed;
  }

  public openCardPack(
    tier: PackTier,
    useFreeWelcome = false,
  ): {
    ok: boolean;
    error?: string;
    pulls: PackPullResult[];
    totalRefund: number;
    mythicPityCount: number;
  } {
    const prices: Record<PackTier, number> = {
      STANDARD: 100,
      OVERCLOCK: 220,
      CHAOS: 400,
    };
    const isFree = useFreeWelcome && tier === 'STANDARD' && this.hasFreeWelcomePack();
    const cost = isFree ? 0 : prices[tier];

    if (!isFree && this.data.shards < cost) {
      return {
        ok: false,
        error: 'NOT ENOUGH SHARDS',
        pulls: [],
        totalRefund: 0,
        mythicPityCount: this.getMythicPityCount(),
      };
    }

    if (isFree) {
      this.data.freeWelcomePackClaimed = true;
    } else {
      this.data.shards -= cost;
    }

    const currentUnlocked = new Set<CardId>(this.getUnlockedCardIds());
    let pity = this.getMythicPityCount() + 1;
    const hitPity = pity >= 10;

    const byRarity = (r: CardRarity): CardId[] =>
      CARD_REGISTRY.filter((c) => c.rarity === r).map((c) => c.id);
    const pickRandom = <T>(arr: readonly T[]): T =>
      arr[Math.floor(Math.random() * arr.length)]!;

    const rollRarity = (minRarity: CardRarity): CardRarity => {
      const r = Math.random();
      if (tier === 'CHAOS') {
        if (minRarity === 'MYTHIC') return 'MYTHIC';
        return r < 0.25 ? 'MYTHIC' : 'RARE';
      }
      if (tier === 'OVERCLOCK') {
        if (r < 0.14) return 'MYTHIC';
        if (minRarity === 'RARE' || r < 0.55) return 'RARE';
        return 'UNCOMMON';
      }
      // STANDARD
      if (r < 0.04) return 'MYTHIC';
      if (r < 0.19) return 'RARE';
      if (minRarity === 'UNCOMMON' || r < 0.55) return 'UNCOMMON';
      return 'COMMON';
    };

    const slotMins: [CardRarity, CardRarity, CardRarity] =
      tier === 'CHAOS'
        ? ['MYTHIC', 'RARE', 'RARE']
        : tier === 'OVERCLOCK'
          ? ['RARE', 'UNCOMMON', 'COMMON']
          : ['UNCOMMON', 'COMMON', 'COMMON'];

    const pulls: PackPullResult[] = [];
    let gotMythic = false;
    let totalRefund = 0;
    const refundPerDup = Math.round((prices[tier] * 0.5) / 1);

    for (let i = 0; i < 3; i++) {
      let rarity: CardRarity =
        i === 0 && hitPity ? 'MYTHIC' : rollRarity(slotMins[i]!);
      if (rarity === 'MYTHIC') gotMythic = true;

      let pool = byRarity(rarity);
      if (rarity === 'MYTHIC') {
        const unownedMythics = pool.filter((id) => !currentUnlocked.has(id));
        if (unownedMythics.length > 0) {
          pool = unownedMythics;
        }
      }
      const cardId = pickRandom(pool);
      const isNew = !currentUnlocked.has(cardId);
      currentUnlocked.add(cardId);
      const refundShards = isNew ? 0 : Math.max(25, Math.round(refundPerDup / 3));
      totalRefund += refundShards;
      pulls.push({ cardId, rarity, isNew, refundShards });
    }

    this.data.unlockedCardIds = Array.from(currentUnlocked);
    this.data.shards += totalRefund;
    this.data.mythicPityCount = gotMythic ? 0 : pity;
    this.save();

    return {
      ok: true,
      pulls,
      totalRefund,
      mythicPityCount: this.data.mythicPityCount,
    };
  }

  public getCurrentStreak(): number {
    return this.data.currentStreak;
  }

  public getBestStreak(): number {
    return this.data.bestStreak;
  }

  public isUnlocked(id: CosmeticId): boolean {
    return this.data.unlocked.includes(id);
  }

  public getEquipped(): EquippedLoadout {
    if (this.data.mythicTrialActive) {
      return { ...MYTHIC_TRIAL_LOADOUT };
    }
    return { ...this.data.equipped };
  }

  public getBaseEquipped(): EquippedLoadout {
    return { ...this.data.equipped };
  }

  public isMythicTrialActive(): boolean {
    return this.data.mythicTrialActive;
  }

  public activateMythicTrial(): void {
    this.data.mythicTrialActive = true;
    this.save();
  }

  public consumeMythicTrialIfActive(): void {
    if (this.data.mythicTrialActive) {
      this.data.mythicTrialActive = false;
      this.save();
    }
  }

  public addShards(amount: number): void {
    if (amount <= 0) return;
    this.data.shards += Math.floor(amount);
    this.save();
  }

  public buyOrEquip(id: CosmeticId): 'bought' | 'equipped' | 'insufficient' {
    const def = COSMETIC_MAP[id];
    if (!this.isUnlocked(id)) {
      if (this.data.shards < def.price) {
        return 'insufficient';
      }
      this.data.shards -= def.price;
      this.data.unlocked.push(id);
      this.equipInternal(def);
      this.save();
      return 'bought';
    }
    this.equipInternal(def);
    this.save();
    return 'equipped';
  }

  private equipInternal(def: CosmeticDef): void {
    switch (def.category) {
      case 'skin':
        this.data.equipped.skin = def.id as SkinId;
        break;
      case 'trail':
        this.data.equipped.trail = def.id as TrailId;
        break;
      case 'killFx':
        this.data.equipped.killFx = def.id as KillFxId;
        break;
      case 'parryFx':
        this.data.equipped.parryFx = def.id as ParryFxId;
        break;
    }
  }

  public canAffordAnyLocked(): boolean {
    return COSMETIC_CATALOG.some(
      (c) => !this.isUnlocked(c.id) && this.data.shards >= c.price,
    );
  }

  public recordMatchResult(won: boolean): MatchPayout {
    let baseShards = won ? 60 : 25;
    let streakBonus = 0;

    if (won) {
      this.data.currentStreak += 1;
      if (this.data.currentStreak > this.data.bestStreak) {
        this.data.bestStreak = this.data.currentStreak;
      }
      streakBonus = Math.min(60, this.data.currentStreak * 15);
    } else {
      this.data.currentStreak = 0;
    }

    const totalShards = baseShards + streakBonus;
    this.data.shards += totalShards;
    this.consumeMythicTrialIfActive();
    this.save();

    return {
      won,
      baseShards,
      streakBonus,
      totalShards,
      newStreak: this.data.currentStreak,
    };
  }

  public getBounties(): BountyProgress[] {
    return this.data.bounties.map((b) => ({ ...b }));
  }

  public recordBountyProgress(metric: BountyMetric, amount = 1): void {
    let changed = false;
    for (const b of this.data.bounties) {
      if (!b.claimed && b.metric === metric && b.progress < b.target) {
        b.progress = Math.min(b.target, b.progress + amount);
        changed = true;
      }
    }
    if (changed) this.save();
  }

  public claimBounty(id: string): number {
    const target = this.data.bounties.find((b) => b.id === id);
    if (!target || target.claimed || target.progress < target.target) {
      return 0;
    }
    target.claimed = true;
    const reward = target.reward;
    this.data.shards += reward;

    // Auto-refresh once all 3 are claimed
    if (this.data.bounties.every((b) => b.claimed)) {
      this.data.bountyRotationIndex += 1;
      this.data.bounties = makeBountyBatch(this.data.bountyRotationIndex);
    }
    this.save();
    return reward;
  }
}

export const shopState = new ShopStateManager();
