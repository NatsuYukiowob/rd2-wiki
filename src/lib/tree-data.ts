// 建置期（.astro 的 frontmatter）讀建置產物的入口：兩個檔合起來還原成完整的 TreeData（見 tree-wire.ts）。
// ⚠️ 瀏覽器腳本不要 import 這個檔：它會把文字包整份打進首屏的 JS，等於沒拆。瀏覽器端走 tree-client.ts。
import raw from '../generated/tree.json';
import text from '../generated/tree-text.json';
import enNames from '../generated/en/tree-names.json';
import enText from '../generated/en/tree-text.json';
import { applyTreeNames, decodeTree, type TreeNamesWire } from './tree-wire.js';
import type { Lang } from './i18n.js';
import type { TreeData } from './types.js';

export const treeData = decodeTree(raw, text);

const LOCALIZED: Record<Exclude<Lang, 'zh-Hant'>, { names: TreeNamesWire; data: TreeData }> = {
  en: { names: enNames, data: withNames(decodeTree(raw, enText), enNames) },
};

function withNames(data: TreeData, names: TreeNamesWire): TreeData {
  applyTreeNames(data, names);
  return data;
}

/** 某個語言的完整 TreeData（譯名、譯文描述與詞彙表）。 */
export function treeDataFor(lang: Lang): TreeData {
  return lang === 'zh-Hant' ? treeData : LOCALIZED[lang].data;
}

/** 譯文頁要內嵌給瀏覽器的名稱層（繁中頁沒有，回 `null`）。 */
export function treeNamesFor(lang: Lang): TreeNamesWire | null {
  return lang === 'zh-Hant' ? null : LOCALIZED[lang].names;
}
