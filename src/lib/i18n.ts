// 介面字串（不是遊戲資料：遊戲文字的譯文在 `data/locales/<語言>/`，見 src/lib/localize-tree.ts）。
//
// 每個語言一份同鍵的字典；繁中是正本，其他語言是 `Partial`，缺的鍵退回繁中（型別擋得住多出來的鍵）。
// 字串裡的 `{名字}` 由 `t()` 代入。遊戲裡有的詞（分支、貨幣、支援）照遊戲內的譯名寫，
// 本站自己取的名字（玩家被動的細分類等）才自己翻。
//
// 語言由網址決定（`/en/…` ＝英文、`/fr/…` ＝法文，其餘繁中），建置期用 `langOfPath(Astro.url.pathname)`，
// 瀏覽器用 `docLang()`（讀 `<html lang>`，由 Base.astro 依同一個判準寫上）。

export const LANGS = ['zh-Hant', 'en', 'fr'] as const;
export type Lang = typeof LANGS[number];
export const DEFAULT_LANG: Lang = 'zh-Hant';

/**
 * 有譯文版本的頁面（不含語言前綴、帶尾斜線）。不在名單上的頁面，譯文頁連過去時連到繁中版
 * （缺譯退回繁中，跟資料層同一個原則）。
 */
const LOCALIZED_PAGES: Record<Exclude<Lang, 'zh-Hant'>, readonly string[]> = {
  en: ['/tree/', '/sim/', '/dice/', '/tactic/', '/boss/', '/rift-shop/', '/relic/', '/season/', '/guide/keywords/', '/rewards/', '/', '/guide/', '/about/', '/board/'],
  fr: ['/tree/', '/sim/', '/dice/', '/tactic/', '/boss/', '/rift-shop/', '/relic/', '/season/', '/guide/keywords/', '/rewards/', '/', '/guide/', '/about/', '/board/'],
};

/**
 * `src/pages/[...lang]/` 頁面的 `getStaticPaths()`：繁中（不帶前綴）加上有這一頁譯文版的語言。
 * 頁面清單只有 `LOCALIZED_PAGES` 一份，頁面檔不另寫語言清單。
 */
export function langPaths(page: string): { params: { lang: string | undefined } }[] {
  const langs = (Object.keys(LOCALIZED_PAGES) as Exclude<Lang, 'zh-Hant'>[]).filter(l => LOCALIZED_PAGES[l].includes(page));
  return [{ params: { lang: undefined } }, ...langs.map(l => ({ params: { lang: PREFIX[l].slice(1) } }))];
}

/**
 * 每個譯文語言各一條（不含繁中）。給不看 `LOCALIZED_PAGES` 的頁面用：目前只有譯文版 404
 * （`src/pages/[...lang]/404.astro`，建置後被搬成 `<語言>/404.html`，所以不列進 `LOCALIZED_PAGES`，
 * 否則 `localizedPath()` 會連到不存在的 `/en/404/`）。
 */
export function translatedLangPaths(): { params: { lang: string } }[] {
  return (Object.keys(LOCALIZED_PAGES) as Exclude<Lang, 'zh-Hant'>[]).map(l => ({ params: { lang: PREFIX[l].slice(1) } }));
}

/**
 * 已上線的語言：會進 sitemap、可被收錄（canonical、不帶 `noindex`）、出現在 hreflang 與導覽列的語言切換裡。
 * 新語言先不加進來＝還沒上線：頁面照樣建置（可以直接開網址驗收），但 `noindex`、不進 sitemap、
 * 不出現在 hreflang，別的語言頁也不放切換過去的鈕。上線＝把語言加進來，其餘全部跟著這份清單走。
 */
export const LAUNCHED_LANGS: readonly Lang[] = [DEFAULT_LANG, 'en'];

const PREFIX: Record<Lang, string> = { 'zh-Hant': '', en: '/en', fr: '/fr' };

export function langOfPath(pathname: string): Lang {
  return LANGS.find(l => l !== DEFAULT_LANG && (pathname === PREFIX[l] || pathname.startsWith(`${PREFIX[l]}/`))) ?? DEFAULT_LANG;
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

/**
 * 這一頁在各個已上線語言的版本（依 `LAUNCHED_LANGS` 的順序，含目前這個語言），`path` 是站內路徑（帶尾斜線）。
 * `pathname` 是目前頁面的網址路徑，可帶語言前綴。繁中一定有；其他語言看 `LOCALIZED_PAGES`。
 * 給 hreflang（Base.astro 的 `<head>`）與語言切換用。⚠️ 404 不是「一頁」，呼叫端自己排除（`/404/` 在繁中「一定有」）。
 */
export function pageVersions(pathname: string, launched: readonly Lang[] = LAUNCHED_LANGS): { lang: Lang; path: string }[] {
  const bare = pathWithoutLang(pathname);
  const page = bare.endsWith('/') ? bare : `${bare}/`;
  return launched
    .filter(l => l === 'zh-Hant' || LOCALIZED_PAGES[l].includes(page))
    .map(l => ({ lang: l, path: l === DEFAULT_LANG ? page : PREFIX[l] + page }));
}

/**
 * 導覽列的語言切換：目前語言以外的每個已上線語言各一條，連到同一頁的那個語言版本（`samePage`），沒有的話連那個語言的首頁
 * （`/events/` → `/en/`）。`path` 不帶查詢字串（正規網址）；`samePage` 的連結按下時由 Base.astro 的腳本補上
 * `?node=` 與錨點。`isPage = false`（404）一律連首頁。
 */
export function langSwitchLinks(pathname: string, isPage = true, launched: readonly Lang[] = LAUNCHED_LANGS): { lang: Lang; path: string; samePage: boolean }[] {
  const current = langOfPath(pathname);
  const versions = isPage ? pageVersions(pathname, launched) : [];
  return launched.filter(l => l !== current).map(l => {
    const path = versions.find(v => v.lang === l)?.path;
    return { lang: l, path: path ?? PREFIX[l] + '/', samePage: path !== undefined };
  });
}

/** 這個網址是不是還沒上線的語言頁（sitemap 排除、`noindex`）。 */
export function isUnlaunchedPath(pathname: string, launched: readonly Lang[] = LAUNCHED_LANGS): boolean {
  return !launched.includes(langOfPath(pathname));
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
  'currency.solar': '太陽核心', 'currency.gearSecond': '齒輪二階核心', 'currency.extreme': '極限核心', 'currency.transmute': '無限冶煉核心', 'currency.panic': '大恐慌核心',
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
  // 成本的分隔（`formatCost()`／`costHtml()` 用加號、`/sim` 三列用斜線）
  'cost.plus': ' ＋ ',
  'cost.sep': ' ／',

  // /sim 頁面
  'sim.title': '骰子樹模擬器',
  'sim.description': 'Random Dice 2 骰子樹模擬器：在骰子樹上規劃解鎖順序，計算還需要多少金幣與核心。',
  'sim.sheetClose': '收起工具列',
  'sim.searchPlaceholder': '搜尋骰子或符文',
  'sim.initial': '初始骰子',
  'sim.initialNote': '這幾顆不用花資源，但要靠遊戲外的條件取得。勾起來代表你已經有了；取消勾選會連帶取消靠它解開的後續節點。',
  'sim.holdings': '持有資源',
  'sim.holdingsNote': '填入目前持有量，側欄會顯示還差多少。留白＝不計算。',
  'sim.undo': '復原',
  'sim.redo': '重做',
  'sim.abilities': '能力彙總',
  'sim.export': '匯出',
  'sim.exportImage': '匯出圖片',
  'sim.exportCompact': '精簡版',
  'sim.exportFull': '完整版',
  'sim.reset': '重置',
  'sim.fabMore': '工具與設定',
  'sim.panelOpen': '展開資源合計',
  'sim.panelClose': '收合資源合計',
  'sim.totals': '資源合計',
  'sim.total': '總計',
  'sim.unlock': '解鎖',
  'sim.upgrade': '升級',
  'sim.owned': '已取得',
  'sim.gap': '對照持有資源',
  'sim.detailEmpty': '點畫布上的節點看它的詳情；前置都解開的節點點一下就會取得。',
  'sim.imageTitle': '規劃圖',
  'sim.imageNote': '已開始下載；沒有下載的話長按圖片即可儲存。',
  'sim.imageAlt': '骰子樹規劃圖',
  'sim.download': '下載',
  'sim.close': '關閉',

  // /sim 執行期
  'sim.synced': '已同步其他分頁的變更（可按復原）',
  'sim.st.owned': '已取得',
  'sim.st.ownedLv': '已取得，Lv.{lv} / {max}',
  'sim.st.optional': '未勾選的初始骰子',
  'sim.st.available': '可取得',
  'sim.st.availableTap': '可取得，按下即取得',
  'sim.st.locked': '未解鎖',
  'sim.st.dimmed': '{text}，不符合搜尋',
  'sim.maxed': '已滿級',
  'sim.nextLevel': '下一級：{cost}',
  'sim.extra': 'Lv.1 → Lv.{lv} 追加：{cost}',
  'sim.levelDown': '降低等級',
  'sim.level': '等級',
  'sim.levelUp': '提高等級',
  'sim.floor': '已取得的{names}要求它達到 Lv.{n}，不能再往下調',
  'sim.cta.free': '起始骰子（一開始就有）',
  'sim.cta.uncheck': '取消勾選（會連帶取消後續）',
  'sim.cta.check': '我已經有這顆了',
  'sim.cta.remove': '取消此節點（會連帶取消後續）',
  'sim.cta.take': '取得 · {cost}',
  'sim.cta.path': '一鍵點亮到這裡',
  'sim.missing': '缺少前置：{list}',
  'sim.needRank': '{name}需達 Lv.{rank}（目前 {now}）',
  'sim.notOwned': '未取得',
  'sim.unlockNote': '取得條件：{note}',
  'sim.taken': '已取得 {name}',
  'sim.cascade': '已連帶取消 {n} 個後續節點（可按復原）',
  'sim.blocked': '請先在「初始骰子」勾選：{list}',
  'sim.levelTo': '{name} 練到 Lv.{n}',
  'sim.lit': '已點亮 {n} 個節點',
  'sim.litLevels': '，並把{levels}',
  'sim.alreadyEmpty': '規劃已經是空的',
  'sim.resetDone': '已重置',
  'sim.copied': '已複製到剪貼簿',
  'sim.copyFailed': '剪貼簿不可用，請手動複製選取的文字',
  'sim.imageFailed': '圖片產生失敗',
  'sim.imageDone': '圖片已產生',
  'sim.noAbilities': '還沒有取得任何玩家被動。',
  'sim.groupGlobal': '全部骰子',
  'sim.short': '還差 {n}',
  'sim.left': '剩餘 {n}',

  // /sim 的文字報告與匯出圖
  'report.title': 'Random Dice 2 骰子樹模擬結果',
  'report.initial': '初始骰子：{list}',
  'report.initialNone': '無（只有起始的 5 顆）',
  'report.owned': '已取得節點：{n} / {total}',
  'report.total': '總資源：{cost}',
  'report.unlock': '解鎖：{cost}',
  'report.upgrade': '升級：{cost}',
  'report.nodes': '取得節點：',
  'image.title': 'Random Dice 2 骰子樹規劃',
  'image.total': '總計  {cost}',
  'image.empty': '尚未取得任何節點',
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
  'nav.boss': 'Monster Codex',
  'nav.riftShop': 'Rift Shop',
  'nav.relic': 'Artifacts',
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
  'currency.solar': 'Solar Core', 'currency.gearSecond': 'Gear Second Core', 'currency.extreme': 'Extreme Core', 'currency.transmute': 'Transmutation Core', 'currency.panic': 'Mayhem Core',
  'cost.free': 'Free',
  'unlockVia.quest': 'Quest reward', 'unlockVia.default': 'Unlocked by default', 'unlockVia.achievement': 'Achievement reward',
  'unit.s': 's', 'unit.count': '', 'unit.x': 'x',
  'growth.range': 'Lv.1 {base} / Lv.{max} {top}',

  'tree.title': 'Dice Tree',
  'tree.filtersToggle': 'Filters',
  'tree.filtersOpen': 'Show filters',
  'tree.filtersClose': 'Hide filters',
  'tree.searchPlaceholder': 'Search nodes…',
  'tree.searchLabel': 'Search nodes',
  'tree.filterBranch': 'Class',
  'tree.filterType': 'Type',
  'tree.filterClear': 'Clear filters',
  'tree.branchNav': 'Jump to class',
  'tree.detail': 'Node details',
  'tree.filterAll': 'Showing all {n} nodes',
  'tree.filterNone': 'No matching nodes',
  'tree.filterCount': 'Matching nodes: {n}',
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
  'detail.chain': 'Prerequisite chain ({n})',
  'detail.total': 'Total {cost}',
  'detail.chainCost': 'Prerequisites {cost}',
  'detail.prereqRank': 'Required level: {name} Lv.{rank}: {cost}',
  'detail.costUnknown': 'cost unconfirmed',
  'detail.andCapWithRanks': 'Upper bound assuming every prerequisite is required. Upgrades other than the required levels above are not included.',
  'detail.andCap': 'Upper bound assuming every prerequisite is required. Upgrades are not included.',
  'detail.skipped': 'Nodes unlocked without cost, left out: {n}',
  'detail.bypassNodes': 'Dice on this chain that can be claimed directly: {n}. The edges leading to them are dashed',
  'detail.bypassed': 'Prerequisites skipped as a result: {n}',
  'detail.hiddenByFilter': 'Prerequisites hidden by filters: {n}',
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
  'cost.plus': ' + ',
  'cost.sep': ' / ',

  'sim.title': 'Dice Tree Simulator',
  'sim.description': 'Random Dice 2 Dice Tree simulator: plan your unlock order and see how much Gold and how many Dice Cores you still need.',
  'sim.sheetClose': 'Hide tools',
  'sim.searchPlaceholder': 'Search dice or runes',
  'sim.initial': 'Initial dice',
  'sim.initialNote': 'These cost no resources but are earned outside the tree. Check the ones you already have. Unchecking one also removes the nodes unlocked through it.',
  'sim.holdings': 'Your resources',
  'sim.holdingsNote': 'Enter what you have now and the panel shows how much more you need. Leave a field blank to skip it.',
  'sim.undo': 'Undo',
  'sim.redo': 'Redo',
  'sim.abilities': 'Ability summary',
  'sim.export': 'Export text',
  'sim.exportImage': 'Export image',
  'sim.exportCompact': 'Compact',
  'sim.exportFull': 'Full',
  'sim.reset': 'Reset',
  'sim.fabMore': 'Tools and settings',
  'sim.panelOpen': 'Show resource totals',
  'sim.panelClose': 'Hide resource totals',
  'sim.totals': 'Resource totals',
  'sim.total': 'Total',
  'sim.unlock': 'Unlocks',
  'sim.upgrade': 'Upgrades',
  'sim.owned': 'Owned',
  'sim.gap': 'Compared with your resources',
  'sim.detailEmpty': 'Tap a node on the canvas to see its details. Tapping a node whose prerequisites are all unlocked takes it.',
  'sim.imageTitle': 'Plan image',
  'sim.imageNote': 'The download has started. If nothing downloaded, long-press the image to save it.',
  'sim.imageAlt': 'Dice Tree plan image',
  'sim.download': 'Download',
  'sim.close': 'Close',

  'sim.synced': 'Synced changes from another tab (you can undo)',
  'sim.st.owned': 'Owned',
  'sim.st.ownedLv': 'Owned, Lv.{lv} / {max}',
  'sim.st.optional': 'Initial die, not checked',
  'sim.st.available': 'Available',
  'sim.st.availableTap': 'Available, press to take it',
  'sim.st.locked': 'Locked',
  'sim.st.dimmed': '{text}, not matching the search',
  'sim.maxed': 'Max level',
  'sim.nextLevel': 'Next level: {cost}',
  'sim.extra': 'Extra cost from Lv.1 to Lv.{lv}: {cost}',
  'sim.levelDown': 'Lower level',
  'sim.level': 'Level',
  'sim.levelUp': 'Raise level',
  'sim.floor': 'Owned nodes ({names}) require Lv.{n}, so it cannot go lower',
  'sim.cta.free': 'Starting die (owned from the start)',
  'sim.cta.uncheck': 'Uncheck (also removes later nodes)',
  'sim.cta.check': 'I already have this',
  'sim.cta.remove': 'Remove this node (also removes later nodes)',
  'sim.cta.take': 'Take · {cost}',
  'sim.cta.path': 'Unlock everything up to here',
  'sim.missing': 'Missing prerequisites: {list}',
  'sim.needRank': '{name} needs Lv.{rank} (now {now})',
  'sim.notOwned': 'not owned',
  'sim.unlockNote': 'How to get it: {note}',
  'sim.taken': 'Took {name}',
  'sim.cascade': 'Also removed later nodes: {n} (you can undo)',
  'sim.blocked': 'Check these under Initial dice first: {list}',
  'sim.levelTo': '{name} to Lv.{n}',
  'sim.lit': 'Unlocked nodes: {n}',
  'sim.litLevels': '; raised {levels}',
  'sim.alreadyEmpty': 'The plan is already empty',
  'sim.resetDone': 'Reset done',
  'sim.copied': 'Copied to the clipboard',
  'sim.copyFailed': 'The clipboard is unavailable. Copy the selected text manually.',
  'sim.imageFailed': 'Could not create the image',
  'sim.imageDone': 'Image created',
  'sim.noAbilities': 'No player passives owned yet.',
  'sim.groupGlobal': 'All dice',
  'sim.short': 'Short {n}',
  'sim.left': 'Left {n}',

  'report.title': 'Random Dice 2 Dice Tree plan',
  'report.initial': 'Initial dice: {list}',
  'report.initialNone': 'None (only the 5 starting dice)',
  'report.owned': 'Owned nodes: {n} / {total}',
  'report.total': 'Total: {cost}',
  'report.unlock': 'Unlocks: {cost}',
  'report.upgrade': 'Upgrades: {cost}',
  'report.nodes': 'Nodes:',
  'image.title': 'Random Dice 2 Dice Tree plan',
  'image.total': 'Total  {cost}',
  'image.empty': 'No nodes owned yet',
};

const fr: Partial<Record<UiKey, string>> = {
  'site.description': 'Guide non officiel de Random Dice 2 : tous les nœuds de l’arbre des dés, leurs coûts et leurs prérequis.',
  'nav.tree': 'Arbre des dés',
  'nav.dice': 'Dés',
  'nav.board': 'Plateau',
  'nav.sim': 'Simulateur',
  'nav.guideMenu': 'Guide du jeu',
  'nav.guide': 'Présentation',
  'nav.keywords': 'Glossaire',
  'nav.tactic': 'Tactiques',
  'nav.boss': 'Codex des monstres',
  'nav.riftShop': 'Boutique de la faille',
  'nav.relic': 'Artefacts',
  'nav.season': 'Saisons',
  'nav.events': 'Événements',
  'nav.rewards': 'Récompenses',
  'nav.about': 'Contribuer',
  'nav.updated': 'Mis à jour le {date}',
  'footer.line1': 'Guide non officiel créé par des joueurs, sans affiliation avec 111%.',
  'footer.line2': 'Les icônes et textes du jeu appartiennent à 111 Percent Inc. Le code est sous licence MIT.',

  'branch.nature': 'Nature', 'branch.engineering': 'Ingénierie', 'branch.magic': 'Magie', 'branch.order': 'Ordre', 'branch.chaos': 'Chaos',
  'type.dice': 'Dé', 'type.rune': 'Rune de dé', 'type.passive': 'Passif de joueur', 'type.support': 'Soutien',
  'category.branch-stat': 'Statistique de classe', 'category.global-stat': 'Statistique de tous les dés', 'category.branch-skill': 'Compétence de classe',
  'category.player-passive': 'Passif de joueur', 'category.support-upgrade': 'Amélioration du soutien',
  'awakening.condition': 'Actif à 7 points',

  'currency.core': 'Noyau de dé', 'currency.gold': 'Or',
  'currency.solar': 'Noyau solaire', 'currency.gearSecond': 'Noyau Gear Second',
  'currency.extreme': 'Noyau extrême', 'currency.transmute': 'Noyau de transmutation', 'currency.panic': 'Noyau de pandémonium',
  'cost.free': 'Gratuit',
  'unlockVia.quest': 'Récompense de quête', 'unlockVia.default': 'Débloqué par défaut', 'unlockVia.achievement': 'Récompense de succès',
  'unit.s': 's', 'unit.count': '', 'unit.x': 'x',
  'growth.range': 'Niv. 1 : {base} / niv. {max} : {top}',

  'tree.title': 'Arbre des dés',
  'tree.filtersToggle': 'Filtres',
  'tree.filtersOpen': 'Afficher les filtres',
  'tree.filtersClose': 'Masquer les filtres',
  'tree.searchPlaceholder': 'Rechercher un nœud…',
  'tree.searchLabel': 'Rechercher un nœud',
  'tree.filterBranch': 'Classe',
  'tree.filterType': 'Type',
  'tree.filterClear': 'Effacer les filtres',
  'tree.branchNav': 'Accès rapide aux classes',
  'tree.detail': 'Détails du nœud',
  'tree.filterAll': 'Tous les nœuds : {n}',
  'tree.filterNone': 'Aucun nœud correspondant',
  'tree.filterCount': 'Nœuds correspondants : {n}',
  'tree.filteredOut': 'Masqué par les filtres actuels',
  'tree.nodesLabel': 'Nœuds de l’arbre des dés',
  'mode.label': 'Mode de l’arbre des dés',
  'mode.tree': 'Parcourir',
  'mode.sim': 'Simuler',

  'detail.back': 'Retour',
  'detail.close': 'Fermer les détails',
  'detail.maxLevel': 'Niveau maximal : {n}',
  'detail.maxUpgrade': 'Coût total jusqu’au niv. {n} : {cost}',
  'detail.maxUpgradeNote': 'déblocage compris',
  'detail.placeholder': 'Valeurs en attente (donnée du jeu non renseignée)',
  'detail.awakening': 'Éveil du dé',
  'detail.chain': 'Chaîne de prérequis ({n} nœuds)',
  'detail.total': 'Total : {cost}',
  'detail.chainCost': 'Prérequis : {cost}',
  'detail.prereqRank': 'Niveau requis : {name} niv. {rank} : {cost}',
  'detail.costUnknown': 'coût non confirmé',
  'detail.andCapWithRanks': 'Estimation maximale si tous les prérequis sont nécessaires. Les améliorations autres que les niveaux requis ci-dessus sont exclues.',
  'detail.andCap': 'Estimation maximale si tous les prérequis sont nécessaires. Les améliorations sont exclues.',
  'detail.skipped': 'Nœuds débloqués sans coût exclus : {n}',
  'detail.bypassNodes': 'Dés récupérables directement dans cette chaîne : {n}. Leurs liens de prérequis sont en pointillés.',
  'detail.bypassed': 'Prérequis ainsi ignorés : {n}',
  'detail.hiddenByFilter': 'Prérequis masqués par les filtres : {n}',
  'detail.searchTerm': 'Rechercher #{term}',
  'detail.termMissing': 'Ce terme ne figure pas dans le glossaire',

  'index.summary': 'Tous les nœuds de l’arbre des dés ({n})',
  'index.region': 'Nœuds de l’arbre des dés',
  'index.branch': '{branch} ({n})',
  'index.type': ' ({type})',
  'index.typeMax': ' ({type}, jusqu’au niv. {n})',
  'index.awakening': 'Éveil ({cond}) : ',
  'index.prereqs': 'Prérequis : {list}',
  'list.sep': ', ',
  'cost.plus': ' + ',
  'cost.sep': ' / ',

  'sim.title': 'Simulateur de l’arbre des dés',
  'sim.description': 'Planifiez vos déblocages dans l’arbre des dés de Random Dice 2 et calculez les ressources manquantes.',
  'sim.sheetClose': 'Masquer les outils',
  'sim.searchPlaceholder': 'Rechercher un dé ou une rune',
  'sim.initial': 'Dés initiaux',
  'sim.initialNote': 'Ces dés ne coûtent aucune ressource, mais s’obtiennent en dehors de l’arbre. Cochez ceux que vous possédez déjà. En décocher un retire aussi les nœuds débloqués grâce à lui.',
  'sim.holdings': 'Vos ressources',
  'sim.holdingsNote': 'Indiquez vos ressources pour voir ce qu’il vous manque. Laissez un champ vide pour ne pas le calculer.',
  'sim.undo': 'Annuler', 'sim.redo': 'Rétablir',
  'sim.abilities': 'Résumé des capacités',
  'sim.export': 'Exporter le texte', 'sim.exportImage': 'Exporter une image',
  'sim.exportCompact': 'Version courte', 'sim.exportFull': 'Version complète',
  'sim.reset': 'Réinitialiser',
  'sim.fabMore': 'Outils et paramètres',
  'sim.panelOpen': 'Afficher le total des ressources',
  'sim.panelClose': 'Masquer le total des ressources',
  'sim.totals': 'Total des ressources',
  'sim.total': 'Total', 'sim.unlock': 'Déblocages', 'sim.upgrade': 'Améliorations',
  'sim.owned': 'Possédés', 'sim.gap': 'Ressources manquantes',
  'sim.detailEmpty': 'Sélectionnez un nœud pour voir ses détails. Si tous ses prérequis sont débloqués, sélectionnez-le pour l’obtenir.',
  'sim.imageTitle': 'Image du plan',
  'sim.imageNote': 'Le téléchargement a commencé. Sinon, appuyez longuement sur l’image pour l’enregistrer.',
  'sim.imageAlt': 'Plan de l’arbre des dés',
  'sim.download': 'Télécharger', 'sim.close': 'Fermer',

  'sim.synced': 'Modifications d’un autre onglet synchronisées (annulation possible)',
  'sim.st.owned': 'Possédé',
  'sim.st.ownedLv': 'Possédé, niv. {lv} / {max}',
  'sim.st.optional': 'Dé initial non coché',
  'sim.st.available': 'Disponible',
  'sim.st.availableTap': 'Disponible : appuyez pour l’obtenir',
  'sim.st.locked': 'Verrouillé',
  'sim.st.dimmed': '{text}, hors de la recherche',
  'sim.maxed': 'Niveau maximal',
  'sim.nextLevel': 'Niveau suivant : {cost}',
  'sim.extra': 'Coût supplémentaire du niv. 1 au niv. {lv} : {cost}',
  'sim.levelDown': 'Baisser le niveau', 'sim.level': 'Niveau', 'sim.levelUp': 'Augmenter le niveau',
  'sim.floor': 'Les nœuds possédés ({names}) exigent le niv. {n}. Impossible de descendre davantage.',
  'sim.cta.free': 'Dé de départ (déjà possédé)',
  'sim.cta.uncheck': 'Décocher (retire aussi les nœuds suivants)',
  'sim.cta.check': 'Je possède déjà ce dé',
  'sim.cta.remove': 'Retirer ce nœud (retire aussi les suivants)',
  'sim.cta.take': 'Obtenir · {cost}',
  'sim.cta.path': 'Tout débloquer jusqu’ici',
  'sim.missing': 'Prérequis manquants : {list}',
  'sim.needRank': '{name} doit atteindre le niv. {rank} (actuellement {now})',
  'sim.notOwned': 'non possédé',
  'sim.unlockNote': 'Condition d’obtention : {note}',
  'sim.taken': '{name} obtenu',
  'sim.cascade': 'Nœuds suivants également retirés : {n} (annulation possible)',
  'sim.blocked': 'Cochez d’abord ces dés dans « Dés initiaux » : {list}',
  'sim.levelTo': '{name} au niv. {n}',
  'sim.lit': 'Nœuds débloqués : {n}',
  'sim.litLevels': ' ; niveaux augmentés : {levels}',
  'sim.alreadyEmpty': 'Le plan est déjà vide',
  'sim.resetDone': 'Plan réinitialisé',
  'sim.copied': 'Copié dans le presse-papiers',
  'sim.copyFailed': 'Presse-papiers indisponible. Copiez le texte sélectionné manuellement.',
  'sim.imageFailed': 'Impossible de créer l’image',
  'sim.imageDone': 'Image créée',
  'sim.noAbilities': 'Aucun passif de joueur obtenu pour le moment.',
  'sim.groupGlobal': 'Tous les dés',
  'sim.short': 'Manque : {n}', 'sim.left': 'Restant : {n}',

  'report.title': 'Plan de l’arbre des dés de Random Dice 2',
  'report.initial': 'Dés initiaux : {list}',
  'report.initialNone': 'Aucun (seulement les 5 dés de départ)',
  'report.owned': 'Nœuds possédés : {n} / {total}',
  'report.total': 'Total des ressources : {cost}',
  'report.unlock': 'Déblocages : {cost}',
  'report.upgrade': 'Améliorations : {cost}',
  'report.nodes': 'Nœuds obtenus :',
  'image.title': 'Plan de l’arbre des dés de Random Dice 2',
  'image.total': 'Total : {cost}',
  'image.empty': 'Aucun nœud obtenu',
};

/** 測試用：逐鍵檢查譯文（佔位符一致、沒有漢字與破折號）。 */
export const DICT: Record<Lang, Partial<Record<UiKey, string>>> = { 'zh-Hant': zh, en, fr };

/** 執行期才知道的鍵（例如貨幣種類組出來的）先問有沒有。 */
export function hasUiKey(key: string): key is UiKey {
  return Object.hasOwn(zh, key);
}

/** 查字串並代入 `{名字}`。這個語言沒有這個鍵時退回繁中。 */
export function t(lang: Lang, key: UiKey, vars?: Record<string, string | number>): string {
  const s = DICT[lang][key] ?? zh[key];
  return vars ? s.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m)) : s;
}
