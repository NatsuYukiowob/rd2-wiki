// 介面字串（不是遊戲資料：遊戲文字的譯文在 `data/locales/<語言>/`，見 src/lib/localize-tree.ts）。
//
// 每個語言一份同鍵的字典；繁中是正本，其他語言是 `Partial`，缺的鍵退回繁中（型別擋得住多出來的鍵）。
// 字串裡的 `{名字}` 由 `t()` 代入。遊戲裡有的詞（分支、貨幣、支援）照遊戲內的譯名寫，
// 本站自己取的名字（玩家被動的細分類等）才自己翻。
//
// 語言由網址決定（`/en/…` ＝英文，其餘繁中），建置期用 `langOfPath(Astro.url.pathname)`，
// 瀏覽器用 `docLang()`（讀 `<html lang>`，由 Base.astro 依同一個判準寫上）。

export const LANGS = ['zh-Hant', 'en'] as const;
export type Lang = typeof LANGS[number];
export const DEFAULT_LANG: Lang = 'zh-Hant';

/**
 * 有譯文版本的頁面（不含語言前綴、帶尾斜線）。不在名單上的頁面，譯文頁連過去時連到繁中版
 * （缺譯退回繁中，跟資料層同一個原則）。
 */
const LOCALIZED_PAGES: Record<Exclude<Lang, 'zh-Hant'>, readonly string[]> = {
  en: ['/tree/'],
};

/**
 * 已上線的譯文語言：會進 sitemap、可被收錄。還沒上線的語言頁面照樣建置（可以直接開網址驗收），
 * 但 `noindex`、不進 sitemap、繁中頁不放語言切換。上線＝把語言加進來（另外要補 hreflang 與切換鈕）。
 */
export const LAUNCHED_LANGS: readonly Lang[] = [DEFAULT_LANG];

const PREFIX: Record<Lang, string> = { 'zh-Hant': '', en: '/en' };

export function langOfPath(pathname: string): Lang {
  return pathname === '/en' || pathname.startsWith('/en/') ? 'en' : DEFAULT_LANG;
}

/** 去掉語言前綴後的路徑（`/en/tree/` → `/tree/`）。導覽列判斷目前分頁用。 */
export function pathWithoutLang(pathname: string): string {
  const lang = langOfPath(pathname);
  return lang === DEFAULT_LANG ? pathname : pathname.slice(PREFIX[lang].length) || '/';
}

/** 站內連結：那一頁有這個語言的版本就加前綴，沒有就連繁中版。`path` 帶尾斜線、可帶 `?`／`#`。 */
export function localizedPath(lang: Lang, path: string): string {
  if (lang === 'zh-Hant') return path;
  const page = path.replace(/[?#].*$/, '');
  return LOCALIZED_PAGES[lang].includes(page) ? PREFIX[lang] + path : path;
}

/** 這個網址是不是還沒上線的語言頁（sitemap 排除、`noindex`）。 */
export function isUnlaunchedPath(pathname: string): boolean {
  return !LAUNCHED_LANGS.includes(langOfPath(pathname));
}

/** 瀏覽器端：目前頁面的語言。 */
export function docLang(): Lang {
  return (LANGS as readonly string[]).includes(document.documentElement.lang)
    ? document.documentElement.lang as Lang : DEFAULT_LANG;
}

const zh = {
  // 全站版面
  'site.description': 'Random Dice 2 骰子樹非官方玩家攻略站：收錄全部節點、解鎖條件與前置關係。',
  'nav.tree': '骰子樹',
  'nav.dice': '圖鑑',
  'nav.board': '骰盤',
  'nav.sim': '模擬器',
  'nav.guideMenu': '遊戲介紹',
  'nav.guide': '總覽',
  'nav.keywords': '遊戲名詞',
  'nav.tactic': '戰術',
  'nav.boss': '怪物圖鑑',
  'nav.riftShop': '裂縫商店',
  'nav.relic': '神器',
  'nav.season': '賽季',
  'nav.events': '活動',
  'nav.rewards': '獎勵系統',
  'nav.about': '貢獻',
  'nav.updated': '上次更新 {date}',
  'footer.line1': '本站為非官方（fan-made）玩家攻略站，與 111% 無隸屬關係。',
  'footer.line2': '遊戲圖示與文字著作權屬 111 Percent Inc.，程式碼採 MIT 授權。',

  // 分支、類型、細分類
  'branch.nature': '自然', 'branch.engineering': '工學', 'branch.magic': '魔法', 'branch.order': '秩序', 'branch.chaos': '渾沌',
  'type.dice': '骰子', 'type.rune': '骰子符文', 'type.passive': '玩家被動', 'type.support': '支援',
  'category.branch-stat': '系別屬性', 'category.global-stat': '全骰屬性', 'category.branch-skill': '系別技能',
  'category.player-passive': '玩家被動', 'category.support-upgrade': '支援強化',
  'awakening.condition': '7 骰點時啟用',

  // 貨幣與成本
  'currency.core': '核心', 'currency.gold': '金幣',
  'currency.solar': '太陽核心', 'currency.gearSecond': '齒輪二階核心', 'currency.extreme': '極限核心', 'currency.transmute': '無限冶煉核心',
  'cost.free': '免費',
  'unlockVia.quest': '任務解鎖', 'unlockVia.default': '預設解鎖', 'unlockVia.achievement': '成就解鎖',
  'unit.s': '秒', 'unit.count': '次', 'unit.x': '倍',
  'growth.range': '1 級 {base} → {max} 級 {top}',

  // /tree
  'tree.title': '骰子樹',
  'tree.filtersToggle': '篩選',
  'tree.filtersOpen': '展開篩選',
  'tree.filtersClose': '收起篩選',
  'tree.searchPlaceholder': '搜尋節點名稱、效果、關鍵字…',
  'tree.searchLabel': '搜尋節點',
  'tree.filterBranch': '分支',
  'tree.filterType': '類型',
  'tree.filterClear': '清除篩選',
  'tree.branchNav': '分支快速跳轉',
  'tree.detail': '節點詳情',
  'tree.filterAll': '顯示全部 {n} 個節點',
  'tree.filterNone': '沒有符合的節點',
  'tree.filterCount': '符合 {n} 個節點',
  'tree.filteredOut': '不符合目前的篩選',
  'tree.nodesLabel': '骰子樹節點',
  'mode.label': '骰子樹模式',
  'mode.tree': '瀏覽',
  'mode.sim': '模擬',

  // 詳情卡片
  'detail.back': '返回上一頁',
  'detail.close': '關閉詳情',
  'detail.maxLevel': '等級上限 {n}',
  'detail.maxUpgrade': '練滿 {n} 級累計 {cost}',
  'detail.maxUpgradeNote': '含解鎖那一次',
  'detail.placeholder': '數值待補（遊戲資料含未替換佔位符）',
  'detail.awakening': '骰子覺醒',
  'detail.chain': '前置鏈（{n} 個節點）',
  'detail.total': '總計 {cost}',
  'detail.chainCost': '解鎖前置 {cost}',
  'detail.prereqRank': '前置練等 {name} Lv.{rank}：{cost}',
  'detail.costUnknown': '成本未確認',
  'detail.andCapWithRanks': '此為 AND 假設下的上限值；除了上列必要練等之外，不含其他強化費用。',
  'detail.andCap': '此為 AND 假設下的上限值，不含強化費用。',
  'detail.skipped': '已排除 {n} 個非成本解鎖節點',
  'detail.bypassNodes': '鏈上有 {n} 顆可直接領的骰子，通往它的前置邊畫成虛線',
  'detail.bypassed': '因此已跳過 {n} 個前置',
  'detail.hiddenByFilter': '含 {n} 個被篩選隱藏的前置',
  'detail.searchTerm': '搜尋 #{term}',
  'detail.termMissing': '這個詞不在詞彙表裡',

  // 節點一覽（畫布下方）
  'index.summary': '骰子樹節點一覽（{n} 個）',
  'index.region': '骰子樹節點一覽',
  'index.branch': '{branch}（{n} 個）',
  'index.type': '（{type}）',
  'index.typeMax': '（{type}，最高 Lv.{n}）',
  'index.awakening': '覺醒（{cond}）：',
  'index.prereqs': '前置：{list}',
  'list.sep': '、',
};

export type UiKey = keyof typeof zh;

const en: Partial<Record<UiKey, string>> = {
  'site.description': 'Unofficial Random Dice 2 fan guide: every Dice Tree node with unlock costs and prerequisites.',
  'nav.tree': 'Dice Tree',
  'nav.dice': 'Dice',
  'nav.board': 'Board',
  'nav.sim': 'Simulator',
  'nav.guideMenu': 'Game Guide',
  'nav.guide': 'Overview',
  'nav.keywords': 'Glossary',
  'nav.tactic': 'Tactics',
  'nav.boss': 'Monsters',
  'nav.riftShop': 'Rift Shop',
  'nav.relic': 'Relics',
  'nav.season': 'Seasons',
  'nav.events': 'Events',
  'nav.rewards': 'Rewards',
  'nav.about': 'Contribute',
  'nav.updated': 'Updated {date}',
  'footer.line1': 'Unofficial fan-made guide, not affiliated with 111%.',
  'footer.line2': 'Game icons and text are copyright 111 Percent Inc. Code is MIT licensed.',

  'branch.nature': 'Nature', 'branch.engineering': 'Engineer', 'branch.magic': 'Magic', 'branch.order': 'Order', 'branch.chaos': 'Chaos',
  'type.dice': 'Dice', 'type.rune': 'Dice Rune', 'type.passive': 'Player Passive', 'type.support': 'Supporter',
  'category.branch-stat': 'Class Stat', 'category.global-stat': 'All Dice Stat', 'category.branch-skill': 'Class Skill',
  'category.player-passive': 'Player Passive', 'category.support-upgrade': 'Supporter Upgrade',
  'awakening.condition': 'Active at 7 dots',

  'currency.core': 'Dice Core', 'currency.gold': 'Gold',
  'currency.solar': 'Solar Core', 'currency.gearSecond': 'Gear Second Core', 'currency.extreme': 'Extreme Core', 'currency.transmute': 'Transmutation Core',
  'cost.free': 'Free',
  'unlockVia.quest': 'Quest reward', 'unlockVia.default': 'Unlocked by default', 'unlockVia.achievement': 'Achievement reward',
  'unit.s': 's', 'unit.count': '', 'unit.x': 'x',
  'growth.range': 'Lv.1 {base} / Lv.{max} {top}',

  'tree.title': 'Dice Tree',
  'tree.filtersToggle': 'Filters',
  'tree.filtersOpen': 'Show filters',
  'tree.filtersClose': 'Hide filters',
  'tree.searchPlaceholder': 'Search names, effects, keywords…',
  'tree.searchLabel': 'Search nodes',
  'tree.filterBranch': 'Class',
  'tree.filterType': 'Type',
  'tree.filterClear': 'Clear filters',
  'tree.branchNav': 'Jump to class',
  'tree.detail': 'Node details',
  'tree.filterAll': 'Showing all {n} nodes',
  'tree.filterNone': 'No matching nodes',
  'tree.filterCount': '{n} matching nodes',
  'tree.filteredOut': 'Hidden by the current filters',
  'tree.nodesLabel': 'Dice Tree nodes',
  'mode.label': 'Dice Tree mode',
  'mode.tree': 'Browse',
  'mode.sim': 'Simulate',

  'detail.back': 'Back',
  'detail.close': 'Close details',
  'detail.maxLevel': 'Max level {n}',
  'detail.maxUpgrade': 'Total to reach Lv.{n}: {cost}',
  'detail.maxUpgradeNote': 'including the unlock',
  'detail.placeholder': 'Values pending (the game data has an unfilled placeholder)',
  'detail.awakening': 'Dice Awakening',
  'detail.chain': 'Prerequisite chain ({n} nodes)',
  'detail.total': 'Total {cost}',
  'detail.chainCost': 'Prerequisites {cost}',
  'detail.prereqRank': 'Required level: {name} Lv.{rank}: {cost}',
  'detail.costUnknown': 'cost unconfirmed',
  'detail.andCapWithRanks': 'Upper bound assuming every prerequisite is required. Upgrades other than the required levels above are not included.',
  'detail.andCap': 'Upper bound assuming every prerequisite is required. Upgrades are not included.',
  'detail.skipped': '{n} nodes unlocked without cost were left out',
  'detail.bypassNodes': '{n} dice on this chain can be claimed directly; the edges leading to them are dashed',
  'detail.bypassed': '{n} prerequisites skipped as a result',
  'detail.hiddenByFilter': 'Includes {n} prerequisites hidden by filters',
  'detail.searchTerm': 'Search #{term}',
  'detail.termMissing': 'This term is not in the glossary',

  'index.summary': 'All Dice Tree nodes ({n})',
  'index.region': 'All Dice Tree nodes',
  'index.branch': '{branch} ({n})',
  'index.type': ' ({type})',
  'index.typeMax': ' ({type}, up to Lv.{n})',
  'index.awakening': 'Awakening ({cond}): ',
  'index.prereqs': 'Prerequisites: {list}',
  'list.sep': ', ',
};

/** 測試用：逐鍵檢查譯文（佔位符一致、沒有漢字與破折號）。 */
export const DICT: Record<Lang, Partial<Record<UiKey, string>>> = { 'zh-Hant': zh, en };

/** 執行期才知道的鍵（例如貨幣種類組出來的）先問有沒有。 */
export function hasUiKey(key: string): key is UiKey {
  return Object.hasOwn(zh, key);
}

/** 查字串並代入 `{名字}`。這個語言沒有這個鍵時退回繁中。 */
export function t(lang: Lang, key: UiKey, vars?: Record<string, string | number>): string {
  const s = DICT[lang][key] ?? zh[key];
  return vars ? s.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m)) : s;
}
