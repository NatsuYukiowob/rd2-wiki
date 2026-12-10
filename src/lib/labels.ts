// 節點分類的顯示字。
//
// 字本身只有一份，在 src/lib/i18n.ts 的字典裡；這裡的 `*_ZH` 常數是從繁中字典衍生的，給還沒有
// 語言參數的頁面（/dice、/sim、/board）與 validate 用。各留一份的話，哪天遊戲把「系別屬性」改名，
// 幾頁會顯示不同的東西，而且不會有任何測試說話。
import type { TreeNode } from './types.js';
import { t, type Lang } from './i18n.js';

const zh = (key: Parameters<typeof t>[1]) => t('zh-Hant', key);

export const BRANCH_ZH: Record<TreeNode['branch'], string> = {
  nature: zh('branch.nature'), engineering: zh('branch.engineering'), magic: zh('branch.magic'),
  order: zh('branch.order'), chaos: zh('branch.chaos'),
};

export const TYPE_ZH: Record<TreeNode['type'], string> = {
  dice: zh('type.dice'), rune: zh('type.rune'), passive: zh('type.passive'), support: zh('type.support'),
};

/**
 * 節點在畫面上的類型字：玩家被動優先顯示細分類（字典的 `category.*`）。70 個節點全寫「玩家被動」
 * 沒有資訊量，而「系別屬性只加本系、全骰屬性加全部」正是玩家分不出來、又真的會影響取捨的那件事。
 */
export function typeLabel(node: Pick<TreeNode, 'type' | 'category'>, lang: Lang = 'zh-Hant'): string {
  return node.category ? t(lang, `category.${node.category}`) : t(lang, `type.${node.type}`);
}

/** 分支名（`BRANCH_ZH` 的多語版；validate 等只講繁中的地方照舊用 `BRANCH_ZH`）。 */
export function branchLabel(branch: TreeNode['branch'], lang: Lang = 'zh-Hant'): string {
  return t(lang, `branch.${branch}`);
}

/** 骰子覺醒的啟用條件。遊戲資料表的「升級需求」欄 41 條全是這一個字串，所以是常數不是欄位。 */
export const AWAKENING_CONDITION = zh('awakening.condition');
