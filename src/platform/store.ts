import { audioManager } from '../audio/audioManager';
import { showGlobalToast } from '../ui/screens';
import type { ShopStateManager } from '../ui/shopState';
import { crazyGames } from './crazygames';

export type PurchaseMethod = 'shards' | 'rewarded_ad' | 'xsolla_iap';

export type RewardedAdPlacement = 'shards_100' | 'mythic_trial';

export interface IapSku {
  skuId: string;
  label: string;
  shardsGranted: number;
  priceUsd: string;
}

export const STUB_XSOLLA_SKUS: readonly IapSku[] = [
  { skuId: 'sku_shards_500', label: '500 SHARDS PACK', shardsGranted: 500, priceUsd: '$1.99' },
  { skuId: 'sku_shards_1500', label: '1500 SHARDS PACK', shardsGranted: 1500, priceUsd: '$4.99' },
];

export interface PurchaseProvider {
  readonly method: PurchaseMethod;
  requestRewardedAd(
    placement: RewardedAdPlacement,
    onGranted: () => void,
    onCancelled?: () => void,
  ): void;
  purchaseIapSku?(skuId: string): Promise<boolean>;
}

export interface AdPauseHooks {
  onAdPause: () => void;
  onAdResume: () => void;
}

/**
 * CrazyGames SDK v3 PurchaseProvider with clean local fallback when SDK is unavailable.
 */
export class CrazyGamesPurchaseProvider implements PurchaseProvider {
  public readonly method: PurchaseMethod = 'rewarded_ad';
  private shop: ShopStateManager;
  private hooks: AdPauseHooks;

  constructor(shop: ShopStateManager, hooks: AdPauseHooks) {
    this.shop = shop;
    this.hooks = hooks;
  }

  private grantPlacement(placement: RewardedAdPlacement): void {
    if (placement === 'shards_100') {
      this.shop.addShards(100);
    } else if (placement === 'mythic_trial') {
      this.shop.activateMythicTrial();
    }
  }

  public requestRewardedAd(
    placement: RewardedAdPlacement,
    onGranted: () => void,
    onCancelled?: () => void,
  ): void {
    if (!crazyGames.isAvailable()) {
      // Local dev / offline fallback
      this.grantPlacement(placement);
      onGranted();
      return;
    }

    const started = crazyGames.requestRewardedAd({
      adStarted: () => {
        this.hooks.onAdPause();
        audioManager.setAdPaused(true);
      },
      adFinished: () => {
        audioManager.setAdPaused(false);
        this.hooks.onAdResume();
        this.grantPlacement(placement);
        onGranted();
      },
      adError: () => {
        audioManager.setAdPaused(false);
        this.hooks.onAdResume();
        showGlobalToast('AD UNAVAILABLE — TRY AGAIN');
        onCancelled?.();
      },
    });

    if (!started) {
      showGlobalToast('AD UNAVAILABLE — TRY AGAIN');
      onCancelled?.();
    }
  }

  public async purchaseIapSku(skuId: string): Promise<boolean> {
    const sku = STUB_XSOLLA_SKUS.find((s) => s.skuId === skuId);
    if (!sku) return false;
    // Stubbed for future Xsolla IAP integration on CrazyGames Full Launch
    return false;
  }
}

/**
 * Standalone local mock provider (useful in unit tests or headless environments).
 */
export class LocalMockPurchaseProvider implements PurchaseProvider {
  public readonly method: PurchaseMethod = 'rewarded_ad';
  private shop: ShopStateManager;

  constructor(shop: ShopStateManager) {
    this.shop = shop;
  }

  public requestRewardedAd(
    placement: RewardedAdPlacement,
    onGranted: () => void,
  ): void {
    if (placement === 'shards_100') {
      this.shop.addShards(100);
    } else if (placement === 'mythic_trial') {
      this.shop.activateMythicTrial();
    }
    onGranted();
  }

  public async purchaseIapSku(skuId: string): Promise<boolean> {
    const sku = STUB_XSOLLA_SKUS.find((s) => s.skuId === skuId);
    if (!sku) return false;
    return false;
  }
}
