export type CosmeticCategory = 'skin' | 'trail' | 'killFx' | 'parryFx';

export type SkinId =
  | 'skin_default'
  | 'skin_hex'
  | 'skin_ceramic'
  | 'skin_pixel'
  | 'skin_reticle'
  | 'skin_crown';

export type TrailId =
  | 'trail_clean'
  | 'trail_dashed'
  | 'trail_spark'
  | 'trail_prism'
  | 'trail_lightning';

export type KillFxId =
  | 'kill_shard'
  | 'kill_glass'
  | 'kill_ink'
  | 'kill_mono'
  | 'kill_nova';

export type ParryFxId =
  | 'parry_white'
  | 'parry_comic'
  | 'parry_diamond'
  | 'parry_cross';

export type CosmeticId = SkinId | TrailId | KillFxId | ParryFxId;

export interface CosmeticDef {
  id: CosmeticId;
  name: string;
  category: CosmeticCategory;
  price: number;
  description: string;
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
  // Shell Skins (6)
  { id: 'skin_default', name: 'DEFAULT RING', category: 'skin', price: 0, description: 'Classic high-contrast arcade puck' },
  { id: 'skin_hex', name: 'HEX CORE', category: 'skin', price: 100, description: 'Armored hexagonal shell & core' },
  { id: 'skin_ceramic', name: 'CRACKED CERAMIC', category: 'skin', price: 180, description: 'Ivory porcelain with gold veins' },
  { id: 'skin_pixel', name: 'RETRO PIXEL', category: 'skin', price: 220, description: 'Crisp 8-bit stepped arcade shell' },
  { id: 'skin_reticle', name: 'TARGET RETICLE', category: 'skin', price: 300, description: 'Precision sniper rangefinder ring' },
  { id: 'skin_crown', name: 'GOLD CROWN', category: 'skin', price: 450, description: 'Gilded champion ring with crest' },

  // Bullet Trails (5)
  { id: 'trail_clean', name: 'CLEAN LINE', category: 'trail', price: 0, description: 'Pure tapered arcade streak' },
  { id: 'trail_dashed', name: 'DASHED INK', category: 'trail', price: 120, description: 'Staccato comic-ink dashes' },
  { id: 'trail_spark', name: 'SPARK STREAM', category: 'trail', price: 200, description: 'Scattered diamond spark flecks' },
  { id: 'trail_prism', name: 'PRISM RIBBON', category: 'trail', price: 320, description: 'Dual chromatic cyan-pink ribbon' },
  { id: 'trail_lightning', name: 'LIGHTNING ARC', category: 'trail', price: 450, description: 'Crackling high-voltage zigzag' },

  // Kill FX (5)
  { id: 'kill_shard', name: 'SHARD BURST', category: 'killFx', price: 0, description: 'Standard geometric KO burst' },
  { id: 'kill_glass', name: 'GLASS SHATTER', category: 'killFx', price: 150, description: 'Razor crystal shards explosion', sfxOverride: 'pillar_break' },
  { id: 'kill_ink', name: 'INK STAMP', category: 'killFx', price: 240, description: 'Bold comic starburst & squares' },
  { id: 'kill_mono', name: 'MONOCHROME FLASH', category: 'killFx', price: 350, description: 'High-contrast B&W strobe rings' },
  { id: 'kill_nova', name: 'SHOCKWAVE NOVA', category: 'killFx', price: 500, description: 'Double nova ring + radial spikes', sfxOverride: 'hit_heavy' },

  // Parry FX (4)
  { id: 'parry_white', name: 'WHITE RING', category: 'parryFx', price: 0, description: 'Crisp white shockwave ring' },
  { id: 'parry_comic', name: 'COMIC CLASH', category: 'parryFx', price: 160, description: 'Jagged 8-point impact burst' },
  { id: 'parry_diamond', name: 'DIAMOND FLARE', category: 'parryFx', price: 280, description: 'Spinning 4-point prism flare' },
  { id: 'parry_cross', name: 'CROSS SLASH', category: 'parryFx', price: 420, description: 'Twin diagonal blade slash arcs' },
] as const;

export const COSMETIC_MAP: Record<CosmeticId, CosmeticDef> = Object.fromEntries(
  COSMETIC_CATALOG.map((c) => [c.id, c]),
) as Record<CosmeticId, CosmeticDef>;

export const MYTHIC_TRIAL_LOADOUT: EquippedLoadout = {
  skin: 'skin_crown',
  trail: 'trail_lightning',
  killFx: 'kill_nova',
  parryFx: 'parry_cross',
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

  constructor(storage: StorageAdapter = defaultStorage) {
    this.storage = storage;
    this.data = this.load();
  }

  private load(): PersistedShopData {
    const fallback = createDefaultData();
    const raw = this.storage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    try {
      const parsed = JSON.parse(raw) as Partial<PersistedShopData>;
      return {
        shards: typeof parsed.shards === 'number' && parsed.shards >= 0 ? Math.floor(parsed.shards) : 0,
        currentStreak: typeof parsed.currentStreak === 'number' ? Math.max(0, parsed.currentStreak) : 0,
        bestStreak: typeof parsed.bestStreak === 'number' ? Math.max(0, parsed.bestStreak) : 0,
        unlocked: Array.isArray(parsed.unlocked)
          ? Array.from(new Set([...fallback.unlocked, ...parsed.unlocked]))
          : fallback.unlocked,
        equipped: {
          skin: parsed.equipped?.skin ?? fallback.equipped.skin,
          trail: parsed.equipped?.trail ?? fallback.equipped.trail,
          killFx: parsed.equipped?.killFx ?? fallback.equipped.killFx,
          parryFx: parsed.equipped?.parryFx ?? fallback.equipped.parryFx,
        },
        bounties:
          Array.isArray(parsed.bounties) && parsed.bounties.length === 3
            ? parsed.bounties
            : fallback.bounties,
        bountyRotationIndex:
          typeof parsed.bountyRotationIndex === 'number' ? parsed.bountyRotationIndex : 0,
        mythicTrialActive: Boolean(parsed.mythicTrialActive),
      };
    } catch {
      return fallback;
    }
  }

  private save(): void {
    this.storage.setItem(STORAGE_KEY, JSON.stringify(this.data));
    for (const cb of this.listeners) cb();
  }

  public subscribe(cb: () => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  public setStorageAdapter(adapter: StorageAdapter): void {
    this.storage = adapter;
    this.data = this.load();
    for (const cb of this.listeners) cb();
  }

  public getShards(): number {
    return this.data.shards;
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
