// 首頁、`/guide`、`/about`、404 的頁面字（只在建置期用，理由同 `dice-i18n.ts`：不要從瀏覽器腳本 import）。
//
// 這幾頁沒有遊戲文字，全部是本站自己寫的句子；英文是手寫的。更新日誌（`data/changelog.json`）與 `/events`
// 不翻：譯文頁不嵌入日誌內容，只連到繁中版。`/about` 的繁中內文是 CONTRIBUTING.md，英文內文是
// `src/components/about-en.md`，這裡只有標題與描述。
// 數量一律寫成「名稱：數字」的形式（同 `i18n.ts`），英文不用處理單複數。
import type { Lang } from './i18n.js';

const zh = {
  'home.title': '首頁',
  'home.description': 'Random Dice 2 非官方玩家攻略站：骰子樹、骰子圖鑑、骰盤與骰子樹模擬器，以及戰術、怪物、活動與獎勵資料。',
  'home.tagline': 'Random Dice 2 非官方 wiki',
  'home.ctaTree': '打開骰子樹',
  'home.ctaDice': '骰子圖鑑',
  'home.version': '遊戲版本v{version}（更新於 {date}）',
  'home.thumbAria': '{name}的前置鏈：{n} 個節點',
  'home.boardTitle': '骰盤',
  'home.boardDesc': '把骰子擺上骰盤，看每一格的面板數值與盤面加成。',
  'home.simTitle': '骰子樹模擬器',
  'home.simDesc': '逐顆解鎖、調等級，算出整套規劃要花多少、手上還差多少。',
  'home.eventsTitle': '活動',
  'home.eventsDesc': '遊戲裡辦過的期間限定活動，逐場列出完整內容。',
  'home.guideTitle': '遊戲介紹',
  'home.guideDesc': '戰術、怪物、神器、賽季，還有骰子描述裡那些帶 # 的官方標記。',
  'home.repo': '原始碼在 GitHub',
  'home.changelog': '更新日誌',
  'home.changelogZh': '',
  'home.hitBefore': '你是第',
  'home.hitAfter': '位訪客',

  'guide.title': '總覽',
  'guide.description': 'Random Dice 2 遊戲介紹總覽：遊戲名詞、戰術、怪物圖鑑、裂縫商店、神器、賽季、活動與獎勵。',
  'guide.lede': '遊戲裡的名詞、戰術、怪物、商店、神器、賽季、活動與獎勵。',
  'guide.keywordsTitle': '遊戲名詞',
  'guide.keywordsIntro': '骰子描述裡帶 # 的正式標記，依官方底色碼分成四類：骰子機制與觸發、召喚物與投射物、狀態效果與增減益、怪物與基本名詞。',
  'guide.keywordsCount': '{n} 條',
  'guide.tacticTitle': '戰術',
  'guide.tacticIntro': '對戰與合作模式中的戰術效果，可依階段篩選，也能切換看合作模式的版本。',
  'guide.tacticCount': '{n} 條',
  'guide.bossTitle': '怪物圖鑑',
  'guide.bossIntro': '對戰與合作模式中會出現的怪物與首領，以及各自的特性與技能效果。',
  'guide.bossCount': '{n} 種',
  'guide.riftTitle': '裂縫商店',
  'guide.riftIntro': '合作困難模式的局內商店。擊殺首領與 SP 魔像取得討伐硬幣，兌換裂縫效果。',
  'guide.riftCount': '{n} 種',
  'guide.relicTitle': '神器',
  'guide.relicIntro': '累積擊殺解鎖的局外養成。列出每種神器的效果、逐級數值、升級花費、收藏等級的暴擊傷害加成，以及裂縫結晶的取得方式。',
  'guide.relicCount': '{n} 種',
  'guide.seasonTitle': '賽季',
  'guide.seasonIntro': '排行榜結算用的賽季：每一季的開始與結束時間、開放條件，以及換季時會發生的事。',
  'guide.seasonCount': '{n} 季',
  'guide.eventsTitle': '活動',
  'guide.eventsIntro': '遊戲裡辦過的期間限定活動，逐場列出完整內容。',
  'guide.eventsCount': '{n} 場',
  'guide.rewardsTitle': '獎勵系統',
  'guide.rewardsIntro': '各模式、活動與成就的里程碑獎勵，並列出每個分類全部領完可拿到的資源總量。',
  'guide.rewardsCount': '{n} 類',

  'about.title': '貢獻',
  'about.description': '如何回報 Random Dice 2 wiki 的資料錯誤、參與資料維護與送出修改。',

  '404.title': '找不到頁面',
  '404.heading': '找不到這一頁',
  '404.lede': '網址可能打錯了，或這一頁已經搬走。',
  '404.tree': '開啟骰子樹',
  '404.home': '回首頁',

  // 譯文頁連到還沒有這個語言版本的頁面時，標在連結名稱後面（繁中頁不會用到）。
  'zhOnly': '',
} as const;

type PagesKey = keyof typeof zh;

const en: Partial<Record<PagesKey, string>> = {
  'home.title': 'Home',
  'home.description': 'Unofficial Random Dice 2 fan guide: Dice Tree, dice codex, board and Dice Tree simulator, plus tactics, monsters, events and rewards.',
  'home.tagline': 'Unofficial Random Dice 2 wiki',
  'home.ctaTree': 'Open the Dice Tree',
  'home.ctaDice': 'Dice',
  'home.version': 'Game version v{version} (updated {date})',
  'home.thumbAria': 'Prerequisite chain of {name} (nodes: {n})',
  'home.boardTitle': 'Board',
  'home.boardDesc': 'Place dice on the board and see each slot\'s stats and board bonuses.',
  'home.simTitle': 'Dice Tree Simulator',
  'home.simDesc': 'Unlock nodes and set levels to see what a full plan costs and how much you still need.',
  'home.eventsTitle': 'Events',
  'home.eventsDesc': 'Limited-time events from the game, each listed in full.',
  'home.guideTitle': 'Game Guide',
  'home.guideDesc': 'Tactics, monsters, artifacts, seasons, and the official # tags used in dice descriptions.',
  'home.repo': 'Source code on GitHub',
  'home.changelog': 'Updates',
  'home.changelogZh': 'Update log (in Traditional Chinese)',
  'home.hitBefore': 'You are visitor #',
  'home.hitAfter': '',

  'guide.title': 'Overview',
  'guide.description': 'Random Dice 2 game guide: glossary, tactics, monster codex, Rift Shop, artifacts, seasons, events and rewards.',
  'guide.lede': 'Glossary, tactics, monsters, shop, artifacts, seasons, events and rewards.',
  'guide.keywordsTitle': 'Glossary',
  'guide.keywordsIntro': 'The official # tags in dice descriptions, grouped by their official color code: dice mechanics and triggers, summons and projectiles, status effects and buffs, monsters and basic terms.',
  'guide.keywordsCount': 'Terms: {n}',
  'guide.tacticTitle': 'Tactics',
  'guide.tacticIntro': 'Tactic effects in PvP and Co-op, filterable by stage, with a switch for the Co-op versions.',
  'guide.tacticCount': 'Tactics: {n}',
  'guide.bossTitle': 'Monster Codex',
  'guide.bossIntro': 'Monsters and bosses in PvP and Co-op, with their traits and skill effects.',
  'guide.bossCount': 'Monsters: {n}',
  'guide.riftTitle': 'Rift Shop',
  'guide.riftIntro': 'The in-match shop of Co-op Hard mode. Defeat bosses and SP Golems for hunting coins and trade them for rift effects.',
  'guide.riftCount': 'Effects: {n}',
  'guide.relicTitle': 'Artifacts',
  'guide.relicIntro': 'Out-of-match progression unlocked by total kills: each artifact\'s effect, per-level values, upgrade costs, the critical damage bonus from collection level, and how to get rift crystals.',
  'guide.relicCount': 'Artifacts: {n}',
  'guide.seasonTitle': 'Seasons',
  'guide.seasonIntro': 'Leaderboard seasons: start and end of each season, the unlock condition, and what happens at the season change.',
  'guide.seasonCount': 'Seasons: {n}',
  'guide.eventsTitle': 'Events',
  'guide.eventsIntro': 'Limited-time events from the game, each listed in full.',
  'guide.eventsCount': 'Events: {n}',
  'guide.rewardsTitle': 'Rewards',
  'guide.rewardsIntro': 'Milestone rewards from modes, events and achievements, with the total resources from claiming everything in each category.',
  'guide.rewardsCount': 'Categories: {n}',

  'about.title': 'Contribute',
  'about.description': 'How to report data errors in the Random Dice 2 wiki and contribute fixes or translations.',

  '404.title': 'Page not found',
  '404.heading': 'Page not found',
  '404.lede': 'The address may be mistyped, or the page has moved.',
  '404.tree': 'Open the Dice Tree',
  '404.home': 'Back to home',

  'zhOnly': ' (in Chinese)',
};

export const PAGES_DICT: Record<Lang, Partial<Record<PagesKey, string>>> = { 'zh-Hant': zh, en };

export function tp(lang: Lang, key: PagesKey, vars?: Record<string, string | number>): string {
  const s = PAGES_DICT[lang][key] ?? zh[key];
  return vars ? s.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m)) : s;
}
