import dice3Icons from '../../data/dice3-icons.json';
import { currencyIconDetails } from './cost-html.js';
import { iconHashOf } from './dice-icon.js';
import type { Lang } from './i18n.js';
import { rewardCurrencyName, tw } from './rewards-i18n.js';
import type { RewardGrant } from './types.js';

export interface RewardDisplay {
  label: string;
  iconHtml?: string;
  iconSrc?: string;
  fallback?: string;
}

/** 收藏品單件省略數量；可堆疊資源始終顯示，收藏品多件仍可顯示。 */
export function rewardAmountVisible(reward: RewardGrant, amount?: number): boolean {
  return amount !== undefined && (reward.type === 'currency' || amount !== 1);
}

/**
 * 單一 grant resolver：currency 沿用現有 registry，其餘只用已確認的正式圖片。
 * 收藏品的名稱由 `localizeRewards()` 先換好；貨幣名稱在這裡按 `lang` 換（`rewardCurrencyName()`，沒有就用繁中）。
 */
export function rewardDisplay(reward: RewardGrant, lang: Lang = 'zh-Hant'): RewardDisplay {
  if (reward.type === 'currency') {
    const { label, html } = currencyIconDetails(reward.kind);
    return { label: rewardCurrencyName(reward.kind, lang) ?? label, iconHtml: html };
  }
  if (reward.type === 'dice' && reward.nodeId) {
    const hash = iconHashOf(dice3Icons as Record<string, string>, reward.nodeId, 'dice3');
    return { label: reward.label, iconSrc: `/assets/dice3-icons/${hash}.webp` };
  }
  if (reward.assetStatus === 'ready' && reward.icon) {
    return { label: reward.label, iconSrc: reward.icon };
  }
  const fallback = tw(lang, reward.type === 'emote' ? 'fallback.emote' : reward.type === 'cosmetic' ? 'fallback.cosmetic' : 'fallback.other');
  return { label: reward.label, fallback };
}
