// 成本與成長值的顯示格式化：把資料層的原始數字轉成使用者看得懂的中文字串。
// 純函式，不碰 DOM——DOM 組裝在 src/components/NodeDetail.ts。
import { mythicEntries } from './cost.js';
import { maxLevelValue } from './growth.js';
import type { Cost, GrowthUnit, TreeNode } from './types.js';
import { t, type Lang } from './i18n.js';
import { mythicLabel } from './currency.js';

// 成長值單位對照表。key 用 GrowthUnit 這個精確聯集型別（而非 Record<string, string>），
// 讓編譯器強制要求五種單位全部涵蓋到——少寫一種會直接編譯失敗，不會漏到執行期才發現。
// 'count'（次／個）是 growth.ts 把遊戲文案兩種寫法合併成的同一個單位，資料裡已經回不去
// 原始用字，顯示上取較通用的「次」。
const unitText = (unit: GrowthUnit, lang: Lang): string =>
  unit === 's' || unit === 'count' || unit === 'x' ? t(lang, `unit.${unit}`) : unit;

/**
 * 把解鎖成本格式化成含千分位的顯示字串，例：「核心 26 ＋ 金幣 12,000」。
 * 沒有值的貨幣整段不顯示；三者皆為 0 顯示「免費」。
 *
 * ⚠️ 超越核心（太陽核心、齒輪二階核心……）**只在有值時才印**，而不是無條件補一段「太陽核心 0」：
 * 全樹只有超越骰子那幾支花得到它們，每個面板都印一段 0 等於讓兩顆節點的貨幣佔掉每一顆節點的
 * 版面。多種同時出現時照 `MYTHIC_CORES` 的順序。
 */
export function formatCost(c: Cost, lang: Lang = 'zh-Hant'): string {
  const parts: string[] = [];
  if (c.core > 0) parts.push(`${t(lang, 'currency.core')} ${c.core.toLocaleString('en-US')}`);
  if (c.gold > 0) parts.push(`${t(lang, 'currency.gold')} ${c.gold.toLocaleString('en-US')}`);
  for (const [def, n] of mythicEntries(c)) parts.push(`${mythicLabel(def, lang)} ${n.toLocaleString('en-US')}`);
  return parts.length > 0 ? parts.join(lang === 'zh-Hant' ? ' ＋ ' : ' + ') : t(lang, 'cost.free');
}

/**
 * 換算節點從 1 級到滿級的成長值，例：「1 級 20% → 15 級 90%」。
 * 等級上限為 1（無成長曲線可言）或沒有成長資料時回傳 null，由呼叫端決定要不要顯示這一列
 * （spec §6.2 第 3 點：`maxLevel > 1` 但無成長資料者只顯示等級上限，不顯示換算列）。
 */
export function formatGrowth(node: TreeNode, lang: Lang = 'zh-Hant'): string | null {
  if (!node.growth || node.maxLevel <= 1) return null;
  const unit = unitText(node.growth.unit, lang);
  const top = maxLevelValue(node.growth, node.maxLevel);
  return t(lang, 'growth.range', { base: `${node.growth.base}${unit}`, max: node.maxLevel, top: `${top}${unit}` });
}



/**
 * 節點解鎖方式的顯示文字。
 *
 * `unlockVia !== 'cost'` 的節點（目前是 9 顆骰子）雖然 `unlockCost` 欄位仍有數字，但那不是
 * 玩家能實際花這筆錢買到的價格——`sumUnlockCost()` 本來就會把它們從成本合計排除（見
 * graph.ts）。詳情面板若無條件對這些節點也顯示 `formatCost(unlockCost)`，會在同一個面板裡
 * 自相矛盾：上面 meta 列寫著「核心 8」，下面成本區塊卻寫「免費」還註明「已排除」，並暗示
 * 玩家可以花核心買到只能靠競技場積分拿到的節點（審查回饋，2026-08-17 第 1 輪修正）。
 *
 * 有 `unlockNote`（官方資料表的取得條件原文）時優先顯示它：分類詞只說得出「不是用買的」，
 * 「合作累積900擊殺後，使用8核心解鎖」才回答得了玩家真正要問的「那要怎麼拿」。
 *
 * ⚠️ **這個函式的回傳值是資料檔裡的自由文字，呼叫端負責跳脫。** 它以前只可能回傳兩個字面值
 * 或 `formatCost()` 的數字，所以不跳脫也安全；`unlockNote` 進來之後就不是了——正本是社群發
 * PR 維護的，而 `renderDetail()` 是用 `innerHTML` 塞的（見 NodeDetail.ts）。
 */
export function formatUnlockVia(node: Pick<TreeNode, 'unlockVia' | 'unlockCost' | 'unlockNote'>, lang: Lang = 'zh-Hant'): string {
  if (node.unlockVia === 'cost') return formatCost(node.unlockCost, lang);
  return node.unlockNote ?? t(lang, `unlockVia.${node.unlockVia}`);
}
