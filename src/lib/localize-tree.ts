// 骰子樹的譯文層（`data/locales/<語言>/`，validate 規則 35）。
//
// 譯文只是顯示層：圖結構、成本、成長值都照繁中正本算好了，這裡只換玩家看得到的字
// （名稱、畫布標籤、描述、覺醒、取得條件、關鍵字的名稱與解釋）。沒有譯文的地方留繁中，
// 並記進 `missing`（build-data 印出來；不擋建置，見規則 35 的說明）。
//
// 譯文裡的關鍵字寫成 `#{CODE}`（語言無關），這裡換成 `#譯名`，之後的路徑（`extractKeywords()`、
// 詳情卡片的 `renderTaggedText()`）跟繁中一模一樣，用的是「譯名當鍵」的詞彙表。
import { textColor } from './glossary-groups.js';
import { extractKeywords } from './keywords.js';
import { isGlossaryAlias, type GlossaryDisplay, type GlossaryRecord, type TreeData } from './types.js';

export interface NodeLocale { name?: string; label?: string; description?: string; awakening?: string; unlockNote?: string }
export interface KeywordLocale { name?: string; desc?: string }
export interface TreeLocale { nodes: Record<string, NodeLocale>; keywords: Record<string, KeywordLocale> }

/**
 * 回傳換好字的新 TreeData（不動傳入的那份）與缺譯清單（`<節點 id>.<欄位>`、`#<code>.<欄位>`）。
 * `keywords` 是 `data/keywords.json`（繁中詞 → code／色／解釋）。
 */
export function localizeTree(
  data: TreeData,
  keywords: Record<string, GlossaryRecord>,
  locale: TreeLocale,
): { data: TreeData; missing: string[] } {
  const missing: string[] = [];
  const zhOfCode = new Map<string, string>();
  const codeOfZh = new Map<string, string>();
  for (const [zh, rec] of Object.entries(keywords)) {
    if (!isGlossaryAlias(rec)) { zhOfCode.set(rec.code, zh); codeOfZh.set(zh, rec.code); }
  }
  for (const [zh, rec] of Object.entries(keywords)) {
    if (isGlossaryAlias(rec)) codeOfZh.set(zh, codeOfZh.get(rec.aliasOf)!);
  }
  const termOf = (code: string): string => {
    const name = locale.keywords[code]?.name;
    if (name) return name;
    const zh = zhOfCode.get(code);
    if (zh === undefined) throw new Error(`譯文引用了不存在的關鍵字 code ${code}`);
    return zh;
  };
  const expand = (s: string) => s.replace(/#\{([^}]*)\}/g, (_m, code: string) => `#${termOf(code)}`);

  // 詞彙表：繁中那一份的每個詞都換成譯名那一份（色照舊），再把譯文解釋裡新引用到的詞補進來。
  // 沒有譯文的詞保留繁中鍵與繁中解釋，退回的描述裡的 #繁中詞 才查得到。
  const glossary: Record<string, GlossaryDisplay> = {};
  // 種子：繁中詞彙表的每個詞，加上譯文描述／覺醒裡用到的（譯文有時比繁中多標一個關鍵字）。
  const pending = [
    ...Object.keys(data.meta.glossary).map(zh => codeOfZh.get(zh)!),
    ...data.nodes.flatMap(n => [locale.nodes[n.id]?.description, locale.nodes[n.id]?.awakening])
      .flatMap(t => [...(t ?? '').matchAll(/#\{([^}]*)\}/g)].map(m => m[1]!)),
  ];
  const done = new Set<string>();
  while (pending.length > 0) {
    const code = pending.pop()!;
    if (done.has(code)) continue;
    done.add(code);
    const zh = zhOfCode.get(code);
    if (zh === undefined) throw new Error(`譯文引用了不存在的關鍵字 code ${code}`);
    // 繁中詞彙表裡這個 code 的鍵（本尊，或節點只用到別名時的別名；別名展開成本尊的解釋，見 build-data）。
    const zhKeys = Object.keys(data.meta.glossary).filter(k => codeOfZh.get(k) === code);
    const zhEntry = data.meta.glossary[zh] ?? (zhKeys[0] === undefined ? undefined : data.meta.glossary[zhKeys[0]]);
    const loc = locale.keywords[code];
    if (!loc?.name) missing.push(`#${code}.name`);
    if (!loc?.desc) missing.push(`#${code}.desc`);
    const color = zhEntry?.color ?? textColor((keywords[zh] as { color: string }).color);
    const desc = loc?.desc ? expand(loc.desc) : (zhEntry?.desc ?? '');
    const term = termOf(code);
    glossary[term] = { color, desc };
    // 退回繁中的描述裡寫的是繁中詞或它的別名（`#播種` → 果實）：同一個 code 的繁中鍵都留著，指向繁中解釋。
    for (const k of zhKeys) if (k !== term) glossary[k] = data.meta.glossary[k]!;
    for (const m of (loc?.desc ?? '').matchAll(/#\{([^}]*)\}/g)) pending.push(m[1]!);
  }
  const whitelist = Object.keys(glossary);

  const nodes = data.nodes.map(n => {
    const loc = locale.nodes[n.id] ?? {};
    const pick = (field: keyof NodeLocale, zh: string | undefined): string | undefined => {
      if (zh === undefined) return undefined;
      const v = loc[field];
      if (v === undefined) { missing.push(`${n.id}.${field}`); return zh; }
      return field === 'description' || field === 'awakening' ? expand(v) : v;
    };
    const name = pick('name', n.name)!;
    // 標籤：有寫就用；沒寫而名稱有譯文時用譯名；名稱也沒譯文時留繁中標籤。
    const label = loc.label ?? (loc.name !== undefined ? name : n.label);
    const description = pick('description', n.description)!;
    const out = { ...n, name, label, description, keywords: extractKeywords(description, whitelist) };
    const awakening = pick('awakening', n.awakening);
    if (awakening !== undefined) out.awakening = awakening;
    const unlockNote = pick('unlockNote', n.unlockNote);
    if (unlockNote !== undefined) out.unlockNote = unlockNote;
    return out;
  });

  // 只留畫面上真的會查到的詞（描述、覺醒，與它們的解釋再引用到的）：上面為了退回繁中而備著的
  // 繁中鍵，在沒有缺譯時一個都不會被用到，不該跟著譯文頁下載。
  const used = new Set<string>();
  const queue = nodes.flatMap(n => [...n.keywords, ...extractKeywords(n.awakening ?? '', whitelist)]);
  while (queue.length > 0) {
    const term = queue.pop()!;
    if (used.has(term)) continue;
    used.add(term);
    queue.push(...extractKeywords(glossary[term]!.desc, whitelist));
  }
  const sorted = Object.fromEntries([...used].sort().map(k => [k, glossary[k]!]));
  return { data: { ...data, meta: { ...data.meta, glossary: sorted }, nodes }, missing };
}

/**
 * `data/keywords.json` 的譯文版：鍵換成譯名、解釋換成譯文（`#{CODE}` 換成 `#譯名`），代碼與官方色不變。
 * 給建置期吃 `keywords.json` 形狀的頁面（`/dice` 的 `buildGlossary()`）用，跟 `localizeTree()` 的詞彙表同一套譯名。
 * 缺譯的詞沿用繁中詞與解釋。每個繁中詞與別名都留著（指向它的譯名），退回繁中的描述裡的 `#繁中詞` 才查得到。
 */
export function localizeKeywords(
  keywords: Record<string, GlossaryRecord>,
  locale: Record<string, KeywordLocale>,
): Record<string, GlossaryRecord> {
  const termOf = new Map<string, string>();
  for (const [zh, rec] of Object.entries(keywords)) {
    if (!isGlossaryAlias(rec)) termOf.set(rec.code, locale[rec.code]?.name || zh);
  }
  const expand = (s: string) => s.replace(/#\{([^}]*)\}/g, (_m, code: string) => {
    const term = termOf.get(code);
    if (term === undefined) throw new Error(`譯文引用了不存在的關鍵字 code ${code}`);
    return `#${term}`;
  });
  const out: Record<string, GlossaryRecord> = {};
  for (const rec of Object.values(keywords)) {
    if (isGlossaryAlias(rec)) continue;
    const desc = locale[rec.code]?.desc;
    out[termOf.get(rec.code)!] = { ...rec, desc: desc ? expand(desc) : rec.desc };
  }
  // 退回繁中的描述裡寫的是繁中詞或它的別名：每個繁中鍵都要查得到（同 `localizeTree()` 留繁中鍵的理由）。
  // 有譯名的詞，繁中本尊與別名都改成指向譯名的別名（一跳到本尊，規則 8(b) 禁鏈狀別名）；沒譯名的詞，本尊就是繁中鍵，別名照舊。
  for (const [zh, rec] of Object.entries(keywords)) {
    const target = isGlossaryAlias(rec) ? keywords[rec.aliasOf] : rec;
    if (!target || isGlossaryAlias(target)) continue;
    const term = termOf.get(target.code)!;
    if (zh !== term) out[zh] = { aliasOf: term };
  }
  return out;
}

/**
 * 譯文頁的 `#codex-terms` 只留畫面上查得到的詞：本尊全留；別名（`localizeKeywords()` 為退回繁中而備著的繁中鍵）
 * 只留被 `texts`（卡片描述、覺醒、解釋）以 `#別名` 引用到的。沒有缺譯時一個都不留，譯文頁不帶一包用不到的繁中。
 */
export function pruneUnusedAliases<T>(
  payload: Record<string, T>,
  keywords: Record<string, GlossaryRecord>,
  texts: readonly string[],
): Record<string, T> {
  return Object.fromEntries(Object.entries(payload).filter(([term]) => {
    const rec = keywords[term];
    // 字首重疊（`#冰凍` 也含 `#冰`）只會多留，不會漏。
    return !rec || !isGlossaryAlias(rec) || texts.some(s => s.includes(`#${term}`));
  }));
}
