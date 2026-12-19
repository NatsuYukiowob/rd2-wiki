// 建置期（.astro 的 frontmatter）讀建置產物的入口：兩個檔合起來還原成完整的 TreeData（見 tree-wire.ts）。
// ⚠️ 瀏覽器腳本不要 import 這個檔：它會把文字包整份打進首屏的 JS，等於沒拆。瀏覽器端走 tree-client.ts。
import raw from '../generated/tree.json';
import text from '../generated/tree-text.json';
import enNames from '../generated/en/tree-names.json';
import enText from '../generated/en/tree-text.json';
import frNames from '../generated/fr/tree-names.json';
import frText from '../generated/fr/tree-text.json';
import koNames from '../generated/ko/tree-names.json';
import koText from '../generated/ko/tree-text.json';
import keywordsRaw from '../../data/keywords.json';
import enKeywords from '../../data/locales/en/keywords.json';
import frKeywords from '../../data/locales/fr/keywords.json';
import koKeywords from '../../data/locales/ko/keywords.json';
import { localizeKeywords, type KeywordLocale } from './localize-tree.js';
import { applyTreeNames, decodeTree, type TreeNamesWire } from './tree-wire.js';
import type { Lang } from './i18n.js';
import type { GlossaryRecord, TreeData } from './types.js';

export const treeData = decodeTree(raw, text);

const LOCALIZED: Record<Exclude<Lang, 'zh-Hant'>, { names: TreeNamesWire; data: TreeData }> = {
  en: { names: enNames, data: withNames(decodeTree(raw, enText), enNames) },
  fr: { names: frNames, data: withNames(decodeTree(raw, frText), frNames) },
  ko: { names: koNames, data: withNames(decodeTree(raw, koText), koNames) },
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

const keywords = keywordsRaw as Record<string, GlossaryRecord>;
const LOCALIZED_KEYWORDS: Record<Exclude<Lang, 'zh-Hant'>, Record<string, GlossaryRecord>> = {
  en: localizeKeywords(keywords, enKeywords as Record<string, KeywordLocale>),
  fr: localizeKeywords(keywords, frKeywords as Record<string, KeywordLocale>),
  ko: localizeKeywords(keywords, koKeywords as Record<string, KeywordLocale>),
};

/** `data/keywords.json` 形狀的詞彙表，鍵是那個語言的詞（繁中就是 `keywords.json` 本身）。 */
export function keywordsFor(lang: Lang): Record<string, GlossaryRecord> {
  return lang === 'zh-Hant' ? keywords : LOCALIZED_KEYWORDS[lang];
}
