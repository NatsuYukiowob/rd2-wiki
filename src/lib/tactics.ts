import type { Tactic, TacticMode, TacticStage } from './types';

/** 模式的順序＝畫面上 radio 的順序。名稱在 `battle-i18n.ts` 的 `mode.*`。 */
export const TACTIC_MODES = [
  { key: 'coopNormal' },
  { key: 'coopHard' },
  { key: 'versus' },
] as const;
export const TACTIC_STAGES: readonly TacticStage[] = ['前期', '中期', '後期', '終盤'];
export const DEFAULT_TACTIC_MODE: TacticMode = 'coopNormal';

/**
 * `/tactic`、`/boss`、`/rift-shop` 有譯文的文字欄（`data/locales/<語言>/` 的同名檔，規則 35(f)）。
 * 頁面套譯文、validate、build-data 的缺譯清單都讀這一份；加一個文字欄要改這裡。
 */
export const BATTLE_TEXT_FIELDS = {
  'tactics': ['name', 'versus', 'coop'],
  'tactic-options': ['name', 'text'],
  'boss': ['name', 'effect'],
  'rift-shop': ['name', 'effect'],
} as const;

/** `/relic`、`/season` 有譯文的欄位（規則 35(g)）。`relics` 的 `effect` 帶 `{k}` 佔位、`valueLabels` 是字串陣列。 */
export const RELIC_TEXT_FIELDS = {
  'relics': ['name', 'effect', 'valueLabels'],
  'relic-crystal': ['mission'],
  'seasons': ['name'],
} as const;

export function tacticMatches(tactic: Pick<Tactic, 'stage' | 'availability'>, mode: TacticMode, stages: readonly string[]): boolean {
  return tactic.availability[mode] && stages.includes(tactic.stage);
}

/** 全選時清空，部分／全未選時全開；不是逐項反轉。 */
export function toggleAllTacticStages(stages: readonly string[]): TacticStage[] {
  return TACTIC_STAGES.every(stage => stages.includes(stage)) ? [] : [...TACTIC_STAGES];
}
