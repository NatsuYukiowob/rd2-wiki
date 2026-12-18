import { mythicEntries } from './cost.js';
import { mythicCoreByKind, mythicLabel, type MythicCoreDef } from './currency.js';
import { t, type Lang } from './i18n.js';
import type { Cost } from './types.js';

/**
 * 成本的 HTML 版：每一種貨幣前面帶一張遊戲內的貨幣圖（金幣／骰子核心／超越核心），
 * 文字部分跟 `formatCost()` 逐字相同（Yuki 2026-09-06 指定「金幣(圖) 骰子核心(圖) 太陽核心(圖)」）。
 *
 * 三個刻意的取捨：
 * 1. **圖是裝飾，`alt=""`**——貨幣名稱本來就印在旁邊，螢幕閱讀器念「金幣 100,000」就夠了；
 *    給圖一個 alt 會變成「金幣 金幣 100,000」。也因此 innerText／textContent 跟純文字版
 *    一模一樣，既有那些 `toHaveText('核心 30 ＋ 金幣 …')` 的斷言一條都不必改。
 * 2. **純文字版 `formatCost()` 留著**給 aria-label、`simReport()` 文字報告、PR 差異摘要用——
 *    那些地方沒有 DOM，塞 `<img>` 只會變成一串標籤字面。
 * 3. 圖檔放 `public/currency/`（不在 `public/assets/`——那個目錄是 build:data 的產出、整個
 *    gitignored），路徑走站台根目錄 `/currency/…`，Cloudflare Pages 與本機 serve 都照樣拿得到。
 *    16×16 的 width/height 只是預先佔位防止排版抖動，實際大小由 `.currency-icon` 的 `1em` 決定。
 */
/**
 * 有固定圖的貨幣。超越核心（太陽核心、齒輪二階核心……）不在這裡列舉：它們的種類來自
 * `src/lib/currency.ts` 的 `MYTHIC_CORES`，圖檔一律是 `/currency/<kind>.png`（見 `mythicIcon()`）。
 */
export type CurrencyKind = 'core' | 'gold';

/**
 * 圖示用得到、但 `Cost` 裝不下的貨幣：**討伐硬幣**（`/rift-shop` 的裂縫商店計價）。
 *
 * ⚠️ 刻意**不加進 `Cost`**：`Cost` 是骰子樹的花費（核心／金幣／超越核心），全站的成本加總、
 * `/sim` 的側欄、規則 4 與差異摘要都建立在它之上。討伐硬幣是困難合作模式的**局內**貨幣
 * （客戶端 `GoodsTable` 裡根本沒有它，跟 SP 一樣一局結束就沒了），加進去等於讓每一處成本
 * 運算都多背一個永遠是 0 的欄位。它只需要一張圖，所以只擴圖示這一層。
 */
/**
 * 活動貨幣（`/events` 的中秋賞月活動、探索賓果活動、裂縫大掃除、神祕挖掘、幸運盒馬戲團、里克的研究所、魯道夫快遞）。跟討伐硬幣同一個理由留在圖示這一層：它們不是
 * 骰子樹的花費，只在活動裡用（中秋的還明寫活動結束作廢，`event_chuseok_alert`）。
 *
 * ⚠️ `luckyticket`（幸運盒馬戲團的「幸運票券」，GOODS 1023）跟 `RewardIconKind` 那邊的 `luckyDiceTicket`
 * （「幸運骰子票券」）是兩種不一樣的東西：名字差一個字，圖和用途都不同，別拿錯那張。
 */
export type EventCoinKind = 'chuseoktoken' | 'chuseokcoin' | 'explorationticket' | 'explorationcoin' | 'riftsweepticket' | 'riftsweepcoin' | 'mysterypickaxe' | 'luckyticket' | 'rickbattery' | 'flightticket';

/** Rewards 與其他資料頁共用、但不屬於骰子樹 Cost 的固定資源圖。 */
export type RewardIconKind =
  | 'treeSeed'
  | 'coopTicket'
  | 'arenaTicket'
  | 'skinCoin'
  | 'luckyDiceTicket'
  | 'relicCrystal'
  | 'arenaToken';

export type CurrencyIconKind = CurrencyKind | 'tacticcoin' | EventCoinKind | RewardIconKind;

const CURRENCY: Record<CurrencyIconKind, { label: string; file: string }> = {
  core: { label: t('zh-Hant', 'currency.core'), file: 'core.png' },
  gold: { label: t('zh-Hant', 'currency.gold'), file: 'gold.png' },
  tacticcoin: { label: '討伐硬幣', file: 'tacticcoin.png' },
  chuseoktoken: { label: '賞月代幣', file: 'chuseoktoken.png' },
  chuseokcoin: { label: '滿月硬幣', file: 'chuseokcoin.png' },
  explorationticket: { label: '挖掘鎚子', file: 'explorationticket.png' },
  explorationcoin: { label: '古代印記', file: 'explorationcoin.png' },
  riftsweepticket: { label: '大掃除硬幣', file: 'riftsweepticket.png' },
  riftsweepcoin: { label: '屠戮印記', file: 'riftsweepcoin.png' },
  mysterypickaxe: { label: '神祕十字鎬', file: 'mysterypickaxe.png' },
  luckyticket: { label: '幸運票券', file: 'luckyticket.png' },
  rickbattery: { label: '里克的電池', file: 'rickbattery.png' },
  flightticket: { label: '雪橇搭乘券', file: 'flightticket.png' },
  treeSeed: { label: '骰子樹種子', file: 'treeSeed.png' },
  coopTicket: { label: '合作戰入場券', file: 'coopTicket.png' },
  arenaTicket: { label: '競技場入場券', file: 'arenaTicket.png' },
  skinCoin: { label: '造型硬幣', file: 'skinCoin.png' },
  luckyDiceTicket: { label: '幸運骰子票券', file: 'luckyDiceTicket.png' },
  relicCrystal: { label: '裂縫結晶', file: 'relicCrystal.png' },
  arenaToken: { label: '競技場代幣', file: 'arenaToken.png' },
};

/**
 * 登記過的貨幣圖種類。給規則 29 列舉合法的 `icon` 值用——**不要在別處複製第二份清單**，
 * 那是這個 repo 記過兩次的漂移（`--panel` 一個東西兩個名字、規則 7 與 21 的兩份目錄掃描）。
 */
export const CURRENCY_ICON_KINDS = Object.keys(CURRENCY) as readonly CurrencyIconKind[];

function img(file: string): string {
  return `<img class="currency-icon" src="/currency/${file}" alt="" width="16" height="16" aria-hidden="true">`;
}

export function currencyIcon(kind: CurrencyIconKind): string {
  return img(CURRENCY[kind].file);
}

/** 超越核心的圖：`public/currency/<kind>.png`（`tests/lib/cost.test.ts` 驗每一種登記過的超越核心都有圖）。 */
export function mythicIcon(def: MythicCoreDef): string {
  return img(`${def.kind}.png`);
}

/**
 * 任意已登記貨幣的圖與名稱。`/events` 與 `/rewards` 共用這一個 resolver，
 * 固定貨幣與超越核心不在各頁再複製一份 registry。
 */
export function currencyIconDetails(kind: string): { label: string; html: string } {
  const mythic = mythicCoreByKind(kind);
  if (mythic) return { label: mythic.label, html: mythicIcon(mythic) };
  if (Object.hasOwn(CURRENCY, kind)) {
    const fixed = CURRENCY[kind as CurrencyIconKind];
    return { label: fixed.label, html: currencyIcon(kind as CurrencyIconKind) };
  }
  throw new Error(`未登記的貨幣圖種類 ${JSON.stringify(kind)}`);
}

function part(kind: CurrencyKind, n: number, lang: Lang = 'zh-Hant'): string {
  return `${currencyIcon(kind)}${t(lang, `currency.${kind}`)} ${n.toLocaleString('en-US')}`;
}

function mythicPart(def: MythicCoreDef, n: number, lang: Lang = 'zh-Hant'): string {
  return `${mythicIcon(def)}${mythicLabel(def, lang)} ${n.toLocaleString('en-US')}`;
}

/** `formatCost()` 的帶圖版：有值的貨幣才印，順序核心→金幣→超越核心，皆為 0 印「免費」。 */
export function costHtml(c: Cost, lang: Lang = 'zh-Hant'): string {
  const parts: string[] = [];
  if (c.core > 0) parts.push(part('core', c.core, lang));
  if (c.gold > 0) parts.push(part('gold', c.gold, lang));
  for (const [def, n] of mythicEntries(c)) parts.push(mythicPart(def, n, lang));
  return parts.length > 0 ? parts.join(t(lang, 'cost.plus')) : t(lang, 'cost.free');
}

/**
 * `/sim` 側欄三列合計的帶圖版：核心與金幣**永遠印**（0 也印，那三列是常駐的儀表板，
 * 「核心 0」是資訊不是雜訊），超越核心只在有值時多接一段——文字跟 `src/scripts/sim.ts`
 * 原本的 `cost()` 逐字相同。
 */
export function simCostHtml(c: Cost, lang: Lang = 'zh-Hant'): string {
  // 每一段包一層：側欄把它設成不折行，四種貨幣排不下時只在兩段之間換行，名稱不會跟自己的數字拆開。
  const seg = (html: string) => `<span class="sim-cost-part">${html}</span>`;
  const sep = t(lang, 'cost.sep');
  return `${seg(part('core', c.core, lang))}${sep}${seg(part('gold', c.gold, lang))}`
    + mythicEntries(c).map(([def, n]) => `${sep}${seg(mythicPart(def, n, lang))}`).join('');
}
