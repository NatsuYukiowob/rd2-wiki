// 瀏覽器腳本讀建置產物的入口（/tree、/sim）。
// tree.json 跟著腳本一起到；tree-text.json（描述、覺醒、關鍵字解釋）用動態 import 另外載，
// 到了之後就地補進同一份 treeData。`treeTextReady` 兌現之前，節點的 description 是空字串、
// 沒有 awakening、meta.glossary 是空物件：要顯示這三樣的地方等它兌現再畫（或兌現後重畫一次）。
//
// 譯文頁（`<html lang>` 不是繁中）：樹的結構只有一份 tree.json，名稱層由頁面內嵌在
// `<script id="tree-names" type="application/json">`（見 src/lib/tree-wire.ts 的 TreeNamesWire），
// 模組一執行就蓋上去，第一幀畫的就是譯名；文字包改載那個語言的 `<語言>/tree-text.json`。
import raw from '../generated/tree.json';
import { applyTreeNames, applyTreeText, decodeTree, type TreeNamesWire } from './tree-wire.js';
import { docLang, type Lang } from './i18n.js';

export const treeData = decodeTree(raw);

const lang = docLang();
const names = document.getElementById('tree-names')?.textContent;
if (names) applyTreeNames(treeData, JSON.parse(names) as TreeNamesWire);

/**
 * 文字包補進 treeData 之後兌現。**不會拒絕**：載不到（斷線、剛好跨在部署前後）時記一筆錯誤照樣兌現，
 * 呼叫端照常往下走，詳情卡片少了描述，但樹、搜尋名稱、計算都還能用。
 */
const TEXT: Record<Lang, () => Promise<{ default: Parameters<typeof applyTreeText>[1] }>> = {
  'zh-Hant': () => import('../generated/tree-text.json'),
  en: () => import('../generated/en/tree-text.json'),
  fr: () => import('../generated/fr/tree-text.json'),
  ko: () => import('../generated/ko/tree-text.json'),
};

export const treeTextReady: Promise<void> = TEXT[lang]()
  .then(m => applyTreeText(treeData, m.default))
  .catch((e: unknown) => console.error('tree-text.json 載入失敗，詳情卡片不會有描述', e));
