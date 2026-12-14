// `/dice` 的譯文（只在建置期用）。
//
// ⚠️ 不要從瀏覽器腳本 import 這個檔：`/dice` 的字都是建置期印進 HTML 的，放進 `i18n.ts`（`/tree`、`/sim` 的
// 瀏覽器腳本會 import）只會讓那兩頁多載一包用不到的字。頁面腳本要的兩句（返回、在骰子樹搜尋）由頁面用 data 屬性傳。
//
// 數值名稱的譯文是 `data/locales/<語言>/dice-stats.json` 的 `stats`（以 `DiceStat.key` 為鍵，規則 23(k)／35(e)），備註是 `notes`；
// 數值本身（`150`、`1 秒/次`、`每強化1級：+150`）是本站排出來的格式，由 `statText()` 在顯示時換字。
// 計算（`deriveParams()`、`SP_STEP`、`levelStep()`）一律吃繁中原文，換字只發生在最後印出來的那一步。
import enStatNames from '../../data/locales/en/dice-stats.json';
import frStatNames from '../../data/locales/fr/dice-stats.json';
import koStatNames from '../../data/locales/ko/dice-stats.json';
import type { Lang } from './i18n.js';
import type { DiceStat, DiceStatEntry } from './types.js';
import type { StatMode } from './dice-stats.js';
import type { StatParams } from './dice-calc.js';

const zh = {
  'title': '骰子圖鑑',
  'description': 'Random Dice 2 骰子圖鑑：{n} 顆骰子的基本效果、7 骰點覺醒效果與數值。',
  'lede': '{n} 顆骰子的基本效果、7 骰點覺醒、數值與官方管理 ID。',
  'ledeTree': '符文、玩家被動與支援是加在骰子與玩家身上的強化，不在這裡，請到<a href="{href}">骰子樹</a>看它們的位置與前置關係。',
  'filterBranch': '分支',
  'filterAll': '全部',
  'count': '顯示 {shown} / {total}',
  'listHeading': '骰子列表',
  'termBack': '返回',
  'termSearch': '在骰子樹搜尋 #{term}',
  'statModes': '{name} 的數值模式',
  'powerUp': '局內升級',
  'unlock': '解鎖 {cost}',
  'treeLink': '在骰子樹查看前置鏈',
  'mode.base': '基礎',
  'mode.dice7': '7 骰點',
  'mode.lv15': 'Lv.15',
  'mode.lv15dice7': 'Lv.15＋7 骰點',
  'growthNote': '骰點：{rule}',
};
type DiceKey = keyof typeof zh;

const en: Partial<Record<DiceKey, string>> = {
  'title': 'Dice Codex',
  'description': 'Random Dice 2 dice codex: base effects, 7-dot awakening effects and stats for every die ({n} in total).',
  'lede': 'Base effects, 7-dot awakening, stats and official IDs for every die ({n} in total).',
  'ledeTree': 'Runes, player passives and supporters are upgrades for your dice and yourself, so they are not listed here. See the <a href="{href}">Dice Tree</a> for where they sit and what they require.',
  'filterBranch': 'Class',
  'filterAll': 'All',
  'count': 'Showing {shown} / {total}',
  'listHeading': 'Dice list',
  'termBack': 'Back',
  'termSearch': 'Search #{term} in the Dice Tree',
  'statModes': 'Stat mode for {name}',
  'powerUp': 'Power-Up',
  'unlock': 'Unlock {cost}',
  'treeLink': 'See its prerequisites in the Dice Tree',
  'mode.base': 'Base',
  'mode.dice7': '7 dots',
  'mode.lv15': 'Lv.15',
  'mode.lv15dice7': 'Lv.15 + 7 dots',
  'growthNote': 'Dots: {rule}',
};

// 官方用語（客戶端 ko）：눈금（骰點）、파워업（common_powerup）、해금（解鎖）、서포터（perk_Title）、룬、속성（五系，content_notopen_group_level_format）。
const ko: Partial<Record<DiceKey, string>> = {
  'title': '주사위 도감',
  'description': 'Random Dice 2 주사위 도감: 주사위 {n}종의 기본 효과, 7눈금 각성 효과와 수치.',
  'lede': '주사위 {n}종의 기본 효과, 7눈금 각성, 수치와 공식 관리 ID입니다.',
  'ledeTree': '룬, 플레이어 패시브, 서포터는 주사위와 플레이어에게 적용되는 강화라서 여기에는 없습니다. 위치와 선행 조건은 <a href="{href}">다이스 트리</a>에서 확인할 수 있습니다.',
  'filterBranch': '속성',
  'filterAll': '전체',
  'count': '표시 {shown} / {total}',
  'listHeading': '주사위 목록',
  'termBack': '뒤로',
  'termSearch': '다이스 트리에서 #{term} 검색',
  'statModes': '{name} 수치 모드',
  'powerUp': '파워업',
  'unlock': '해금 {cost}',
  'treeLink': '다이스 트리에서 선행 노드 보기',
  'mode.base': '기본',
  'mode.dice7': '7눈금',
  'mode.lv15': 'Lv.15',
  'mode.lv15dice7': 'Lv.15 + 7눈금',
  'growthNote': '눈금: {rule}',
};

/** 測試用：逐鍵檢查譯文（佔位符一致、沒有漢字與破折號）。 */
const fr: Partial<Record<DiceKey, string>> = {
  'title': 'Encyclopédie des dés',
  'description': 'Random Dice 2 : effets de base, éveils à 7 points et statistiques des {n} dés.',
  'lede': 'Effets de base, éveils à 7 points, statistiques et identifiants officiels des {n} dés.',
  'ledeTree': 'Les runes, passifs de joueur et soutiens améliorent les dés ou le joueur. Retrouvez leur emplacement et leurs prérequis dans l’<a href="{href}">arbre des dés</a>.',
  'filterBranch': 'Classe',
  'filterAll': 'Tout',
  'count': '{shown} / {total} affichés',
  'listHeading': 'Liste des dés',
  'termBack': 'Retour',
  'termSearch': 'Rechercher #{term} dans l’arbre des dés',
  'statModes': 'Mode de statistiques de {name}',
  'powerUp': 'Amélioration en partie',
  'unlock': 'Débloquer : {cost}',
  'treeLink': 'Voir les prérequis dans l’arbre des dés',
  'mode.base': 'Base',
  'mode.dice7': '7 points',
  'mode.lv15': 'Niv. 15',
  'mode.lv15dice7': 'Niv. 15 + 7 points',
  'growthNote': 'Points : {rule}',
};
export const DICE_DICT: Record<Lang, Partial<Record<DiceKey, string>>> = { 'zh-Hant': zh, en, fr, ko };

/** 查字串並代入 `{名字}`。這個語言沒有這個鍵時退回繁中（同 `i18n.ts` 的 `t()`）。 */
export function td(lang: Lang, key: DiceKey, vars?: Record<string, string | number>): string {
  const s = DICE_DICT[lang][key] ?? zh[key];
  return vars ? s.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m)) : s;
}

interface StatLocale { stats: Record<string, string>; notes?: Record<string, string> }
const STAT_LOCALES: Partial<Record<Lang, StatLocale>> = { en: enStatNames as StatLocale, fr: frStatNames as StatLocale, ko: koStatNames as StatLocale };

/** 數值名稱。沒有 key 或缺譯時退回繁中。 */
export function statLabel(stat: DiceStat, lang: Lang): string {
  if (lang === 'zh-Hant' || stat.key === undefined) return stat.label;
  return STAT_LOCALES[lang]?.stats[stat.key] ?? stat.label;
}

/** 數值區塊底下的備註（本站寫的，譯文手寫在 `notes`）。缺譯時退回繁中。 */
export function statNote(gameId: string | undefined, entry: DiceStatEntry, lang: Lang): string | undefined {
  if (entry.note === undefined) return undefined;
  if (lang === 'zh-Hant' || gameId === undefined) return entry.note;
  return STAT_LOCALES[lang]?.notes?.[gameId] ?? entry.note;
}

export const modeLabel = (mode: StatMode, lang: Lang): string => td(lang, `mode.${mode}`);

// --- 數值的格式 ---------------------------------------------------------------
// 封閉的樣式集：dice-stats.json 裡出現過的每一種寫法都在這裡（`tests/lib/dice-i18n.test.ts` 掃全部值）。
// **沒見過的形狀丟例外**：不認得的格式照原樣印的話，英文頁會安靜地混進一段中文，而建置照樣綠。

const NUM = String.raw`[-+]?\d[\d,]*(?:\.\d+)?%?`;

/** 每個寫法：英文必填（英文頁已上線，漏寫要在編譯期擋下）；其他語言選填，缺的印繁中原文（同字典的退回原則）。 */
type PerLang<T> = { en: T } & Partial<Record<Exclude<Lang, 'zh-Hant' | 'en'>, T>>;

/** 數字後面接的單位。繁中 → 譯文；空字串與英文單位兩邊相同。韓文的時間與倍數照客戶端（`3초`、`2배`，不空格）。 */
const UNITS: Record<string, PerLang<string>> = {
  '': { en: '', fr: '', ko: '' },
  's': { en: 's', fr: 's', ko: '초' },
  '%': { en: '%', fr: ' %', ko: '%' },
  ' SP': { en: ' SP', fr: ' SP', ko: ' SP' },
  ' 秒/次': { en: ' s/hit', fr: ' s/coup', ko: '초/회' },
  ' 傷害/層': { en: ' DMG/stack', fr: ' dégâts/couche', ko: ' 대미지/중첩' },
  '倍': { en: '×', fr: ' fois', ko: '배' },
};
const UNIT_RE = new RegExp(`^(${NUM})(${Object.keys(UNITS).map(u => u.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')).sort((a, b) => b.length - a.length).join('|')})$`);

/** 整句換字的固定詞（目標、成長規則的特例）。英文、韓文目標詞照抄客戶端 `target_*`；「範圍內」客戶端沒有。譯文不用破折號，「無此值」寫 N/A／없음。 */
const WORDS: Record<string, PerLang<string>> = {
  '—': { en: 'N/A', fr: 'Sans objet', ko: '없음' },
  '前方': { en: 'Front', fr: 'Devant', ko: '앞' },
  '隨機': { en: 'Random', fr: 'Aléatoire', ko: '무작위' },
  '高生命值': { en: 'High HP', fr: 'PV élevés', ko: '높은 체력' },
  '範圍內': { en: 'In range', fr: 'Dans la portée', ko: '범위 내' },
  '無變化': { en: 'No change', fr: 'Aucun changement', ko: '변화 없음' },
  '骰點不變': { en: 'Same at every dot count', fr: 'Identique quel que soit le nombre de points', ko: '눈금과 무관' },
  '基礎值 ÷ 骰點': { en: 'Base value ÷ dots', fr: 'Valeur de base ÷ nombre de points', ko: '기본값 ÷ 눈금' },
};

type Growth = (n: string, v: string) => string;
const GROWTH: { re: RegExp; tr: PerLang<Growth> }[] = [
  { re: new RegExp(`^每提升(\\d+)骰點：(.+)$`), tr: { en: (n, v) => `Per +${n} dot: ${v}`, fr: (n, v) => n === '1' ? `À chaque point supplémentaire : ${v}` : `Tous les ${n} points supplémentaires : ${v}`, ko: (n, v) => `눈금 ${n} 증가당 ${v}` } },
  { re: new RegExp(`^每強化(\\d+)級：(.+)$`), tr: { en: (n, v) => `Per +${n} Power-Up level: ${v}`, fr: (n, v) => n === '1' ? `À chaque niveau d’amélioration : ${v}` : `Tous les ${n} niveaux d’amélioration : ${v}`, ko: (n, v) => `파워업 ${n}레벨당 ${v}` } },
];

/**
 * 數值文字（四檔的值、成長規則、局內升級的增減）換成頁面語言。繁中原樣回傳。
 * 不認得的形狀丟例外（建置失敗），訊息帶原文。
 */
export function statText(v: string, lang: Lang): string {
  if (lang === 'zh-Hant') return v;
  const word = WORDS[v];
  if (word) return word[lang] ?? v;
  const u = UNIT_RE.exec(v);
  if (u) {
    const number = lang === 'fr' && u[1]!.endsWith('%') ? `${u[1]!.slice(0, -1)} %` : u[1]!;
    return `${number}${UNITS[u[2]!]![lang] ?? u[2]}`;
  }
  for (const g of GROWTH) {
    const m = g.re.exec(v);
    if (m) return g.tr[lang]?.(m[1]!, statText(m[2]!, lang)) ?? v;
  }
  throw new Error(`dice-i18n: 不認得的數值格式 ${JSON.stringify(v)}（在 src/lib/dice-i18n.ts 的 UNITS／WORDS／GROWTH 補上它）`);
}

/**
 * `/board` 數值卡片的參數換成頁面語言（建置期，`deriveTable()` 的輸出）。`params` 與 `stats` 是同一顆骰子、
 * 同一順序（`deriveTable()` 逐列對應）。繁中原樣回傳。
 * `label` 不動（它是局外加成與盤面加成比對用的鍵），另外填 `shown`；單位與常數文字換成該語言的寫法。
 * 「待實測」只在繁中頁支援：譯文頁遇到就丟例外，不讓卡片安靜地印出中文。
 */
export function localizeStatParams(params: readonly StatParams[], stats: readonly DiceStat[], lang: Lang): StatParams[] {
  if (lang === 'zh-Hant') return [...params];
  if (params.length !== stats.length) throw new Error(`dice-i18n: 數值參數 ${params.length} 列，dice-stats 有 ${stats.length} 列`);
  return params.map((p, i): StatParams => {
    const stat = stats[i]!;
    if (stat.label !== p.label) throw new Error(`dice-i18n: 第 ${i + 1} 列是「${p.label}」，dice-stats 是「${stat.label}」`);
    const shown = statLabel(stat, lang);
    switch (p.kind) {
      case 'const': return { ...p, text: statText(p.text, lang), shown };
      case 'pending': throw new Error(`dice-i18n: 「${p.label}」是待實測，譯文頁的數值卡片沒有這個寫法（在 localizeStatParams() 補上）`);
      default: return { ...p, unit: unitText(p.unit, lang), shown };
    }
  });
}

/** 數字後面接的單位換成頁面語言。沒見過的單位丟例外（同 `statText()`）。 */
function unitText(u: string, lang: Exclude<Lang, 'zh-Hant'>): string {
  const t = UNITS[u];
  if (!t) throw new Error(`dice-i18n: 不認得的單位 ${JSON.stringify(u)}（在 src/lib/dice-i18n.ts 的 UNITS 補上它）`);
  return t[lang] ?? u;
}

/** 數值格的 title：骰點成長規則（同 `growthNote()`，換字版）。 */
export function growthNoteText(rule: string | null | undefined, lang: Lang): string | undefined {
  if (!rule) return undefined;
  return td(lang, 'growthNote', { rule: statText(rule, lang) });
}

