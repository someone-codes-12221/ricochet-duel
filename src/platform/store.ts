import type { ShopStateManager } from '../ui/shopState';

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

/**
 * Local dev / pre-SDK PurchaseProvider.
 * Milestone 5 will plug CrazyGames SDK v3 Rewarded Ads into this exact interface.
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
    // Stubbed for future Xsolla IAP integration
    return false;
  }
}
