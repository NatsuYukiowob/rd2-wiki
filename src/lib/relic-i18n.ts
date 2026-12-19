// `/relic`、`/season` 的頁面字（只在建置期用，理由同 `dice-i18n.ts`：不要從瀏覽器腳本 import）。
//
// 遊戲文字（神器名稱與效果、通行證任務、賽季名稱）的譯文在 `data/locales/<語言>/{relics,relic-crystal,seasons}.json`
// （規則 35(g)），由 `battle-i18n.ts` 的 `localizeRecords()` 套用；這裡只有頁面自己寫的句子、表頭、單位與獎勵名稱。
// 數字一律由頁面從資料算好再代入（同繁中頁），字典值是純文字，粗體由頁面加。
import type { Lang } from './i18n.js';
import type { RelicReward } from './types.js';

const zh = {
  'relic.title': '神器',
  'relic.description': 'Random Dice 2 的 {n} 種神器：效果、1 到 {max} 級的逐級數值、升級花費、收藏等級的暴擊傷害加成，以及裂縫結晶的取得方式。',
  'relic.ledeBefore': '累積擊殺 {kills} 隻怪物後解鎖。用',
  'relic.ledeAfter': '製作神器，重複取得的同名神器加上金幣可以升級，每種最高 {max} 級。',
  'relic.listHeading': '神器一覽',
  'relic.effectsHeading': '效果與逐級數值',
  'relic.effectsNote': '效果裡的數值是 1 級到 {max} 級的範圍，展開可以看每一級。',
  'relic.levels': '逐級數值',
  'relic.levelsAria': '{name}的逐級數值',
  'relic.level': '等級',
  'relic.value': '數值',
  'relic.costHeading': '升級花費',
  'relic.costNote': '{n} 種神器的升級花費相同。一種神器從 1 級升到 {max} 級，共需要 {pieces} 個同名神器與 {gold} 金幣。',
  'relic.costTo': '升到',
  'relic.costPieces': '同名神器',
  'relic.costGold': '金幣',
  'relic.costSumPieces': '累計神器',
  'relic.costSumGold': '累計金幣',
  'relic.costRow': '{level} 級',
  'relic.collectionHeading': '收藏等級',
  'relic.collectionNote': '全部神器的等級加總，每滿 {step} 級增加一次暴擊傷害，加到總等級 {maxTotal}（{n} 種都 {max} 級）為止，合計 +{total}%。總等級不到 {step} 時沒有加成。',
  'relic.collectionTotal': '神器總等級',
  'relic.collectionPer': '每 {step} 級增加',
  'relic.collectionSum': '到這一段結束的累計',
  'relic.crystalHeading': '取得裂縫結晶',
  'relic.crystalNote': '製作神器用的裂縫結晶，可以從覺醒之甕與神器通行證取得。',
  'relic.potHeading': '覺醒之甕',
  'relic.potNote': '對戰或合作戰中，牌組裡的骰子合成到 7 骰點就得到 1 點覺醒點數，每顆骰子每場各算一次，一場最多 5 點；倍數遊玩時點數乘上倍數。點數一直累計，達到門檻就能領取那一檔，{count} 檔全部領完共 {total}。之後每再累積 {repeat} 點可以再領 {repeatReward}。',
  'relic.potPoints': '累計覺醒點數',
  'relic.potReward': '獎勵',
  'relic.potSum': '累計獎勵',
  'relic.passHeading': '神器通行證',
  'relic.passNote': '{n} 項任務，完成後可以領免費獎勵；購買通行證後每項再多一份高級獎勵。全部完成，免費獎勵共 {free}，高級獎勵共 {paid}。',
  'relic.passMission': '任務',
  'relic.passFree': '免費獎勵',
  'relic.passPaid': '高級獎勵',
  'goods.crystal': '裂縫結晶',
  'goods.gold': '金幣',
  'listSep': '、',
  'rangeSep': '～',
  'unit.%': '%',
  'unit.秒': '秒',
  'unit.次': '次',
  'unit.個': '個',
  'unit.倍': '倍',
  'unit.隻': '隻',
  'season.title': '賽季',
  'season.description': 'Random Dice 2 的賽季時間表：每一季的開始與結束時間、開放條件，以及換季時會發生的事。',
  'season.lede': '賽季是競技場與合作戰排行榜的結算週期，累積擊殺 {kills} 隻怪物後開放。遊戲裡每月一期的骰子通行證也叫「賽季」，跟這裡的賽季是兩回事。',
  'season.scheduleHeading': '賽季時間表',
  'season.season': '賽季',
  'season.begin': '開始',
  'season.finish': '結束',
  'season.tz': '時間是 {tz}。',
  'season.notesHeading': '賽季裡有什麼',
  'season.note1': '競技場點數分成「最高競技場點數」與「賽季競技場點數」，賽季競技場點數只算當季。',
  'season.note2': '競技場、合作戰、合作戰困難模式各有一份當季的排行榜。',
  'season.note3': '賽季1開始時，骰子樹可以免費重置 1 次。',
};
type RelicKey = keyof typeof zh;

// 官方用語：Artifact（common_relic）、Artifact Pass（common_relicpass）、Jar of Awakening（menu_relicpass）、
// Rift Crystal（common_crystal）、Awakening Points（menu_relicpass_info_*）、Artifact Collection（relic_collection_total_title）、
// Arena／Co-op、Highest Arena／Season Arena（common_arena_pt_*）、Dice Pass（common_dicepass）。
// 範圍用 `~`（英文不用破折號；遊戲英文的「1~3-Dot」也是這個寫法）。數量會隨改版變，句子避開單複數。
const en: Partial<Record<RelicKey, string>> = {
  'relic.title': 'Artifacts',
  'relic.description': 'Random Dice 2 artifacts ({n} in total): effects, values for every level from 1 to {max}, upgrade costs, the CRIT DMG bonus from your collection level, and where to get Rift Crystals.',
  'relic.ledeBefore': 'Unlocks after {kills} total kills. Craft artifacts with ',
  'relic.ledeAfter': '; duplicates plus Gold level them up, up to Lv.{max} each.',
  'relic.listHeading': 'All Artifacts',
  'relic.effectsHeading': 'Effects and Values per Level',
  'relic.effectsNote': 'The numbers in each effect run from Lv.1 to Lv.{max}. Expand an artifact to see every level.',
  'relic.levels': 'Values per level',
  'relic.levelsAria': 'Values per level: {name}',
  'relic.level': 'Level',
  'relic.value': 'Value',
  'relic.costHeading': 'Upgrade Cost',
  'relic.costNote': 'Every artifact ({n} in total) costs the same to upgrade. Taking one from Lv.1 to Lv.{max} takes {pieces} duplicates and {gold} Gold.',
  'relic.costTo': 'To',
  'relic.costPieces': 'Duplicates',
  'relic.costGold': 'Gold',
  'relic.costSumPieces': 'Total duplicates',
  'relic.costSumGold': 'Total Gold',
  'relic.costRow': 'Lv.{level}',
  'relic.collectionHeading': 'Collection Level',
  'relic.collectionNote': 'The levels of all your artifacts add up. Every {step} levels add CRIT DMG, up to a total of {maxTotal} (every artifact at Lv.{max}; artifacts: {n}), for +{total}% in all. Below a total of {step} there is no bonus.',
  'relic.collectionTotal': 'Total artifact level',
  'relic.collectionPer': 'Per {step} levels',
  'relic.collectionSum': 'Total at the end of the range',
  'relic.crystalHeading': 'Getting Rift Crystals',
  'relic.crystalNote': 'Rift Crystals, used to craft artifacts, come from the Jar of Awakening and the Artifact Pass.',
  'relic.potHeading': 'Jar of Awakening',
  'relic.potNote': 'In PvP or Co-op, each dice in your deck that reaches 7 dots earns 1 Awakening Point, once per dice per match, up to 5 per match; reward multipliers multiply the points. Points keep adding up, and each milestone you reach can be claimed. Claiming every milestone (milestones: {count}) gives {total} in total. After that, every {repeat} more points give {repeatReward}.',
  'relic.potPoints': 'Total Awakening Points',
  'relic.potReward': 'Reward',
  'relic.potSum': 'Total rewards',
  'relic.passHeading': 'Artifact Pass',
  'relic.passNote': 'Quests: {n}. Each completed quest gives a free reward, and buying the pass adds a premium reward to each. Completing them all gives {free} free and {paid} premium.',
  'relic.passMission': 'Quest',
  'relic.passFree': 'Free reward',
  'relic.passPaid': 'Premium reward',
  'goods.crystal': 'Rift Crystal',
  'goods.gold': 'Gold',
  'listSep': ', ',
  'rangeSep': '~',
  'unit.秒': 's',
  'unit.次': '',
  'unit.個': '',
  'unit.倍': 'x',
  'unit.隻': '',
  'season.title': 'Seasons',
  'season.description': 'Random Dice 2 season schedule: when each season starts and ends, when seasons unlock, and what happens at a new season.',
  'season.lede': 'A season is the ranking period for the Arena and Co-op leaderboards. Seasons unlock after {kills} total kills. The monthly Dice Pass is also split into seasons in the game, but those are a different thing.',
  'season.scheduleHeading': 'Season Schedule',
  'season.season': 'Season',
  'season.begin': 'Start',
  'season.finish': 'End',
  'season.tz': 'Times are in {tz}.',
  'season.notesHeading': 'What a Season Includes',
  'season.note1': 'Arena Points are split into Highest Arena and Season Arena; Season Arena only counts the current season.',
  'season.note2': 'The Arena, Co-op and Co-op Hard each have their own leaderboard for the season.',
  'season.note3': 'When Season 1 started, the Dice Tree could be reset for free once.',
};

/** 測試用：逐鍵檢查譯文（佔位符一致、沒有漢字與破折號）。 */
// 法文只先放逐級表的單位：要跟客戶端的效果句同一種寫法（`{0} %`、`{0} s`，數字與單位之間空一格；倍數 `{0}x` 不空），
// 規則 35(g) 逐筆比對。其餘介面字串待譯，缺鍵退回繁中。
const fr: Partial<Record<RelicKey, string>> = {
  'unit.%': ' %',
  'unit.秒': ' s',
  'unit.次': '',
  'unit.個': '',
  'unit.倍': 'x',
  'unit.隻': '',
};

// 韓文的單位照客戶端效果句（`{0}%`、`{0}초`、`{0}배`、`{0}마리`，數字與單位之間不空格），規則 35(g) 逐筆比對。
// 官方用語（客戶端 ko）：아티팩트（common_relic）、아티팩트 패스（common_relicpass）、각성 항아리（menu_relicpass）、
// 균열 결정（common_crystal）、각성 포인트（menu_relicpass_info_*）、아티팩트 컬렉션（relic_collection_total_title）、
// 최고／시즌 아레나 포인트（common_arena_pt_*）、다이스 패스（common_dicepass）、배수 플레이（menu_relicpass_info_04）。範圍用 `~`。
// 句子避免把助詞接在值會變的佔位符後面（韓文助詞隨前一字有無收音而變）。
const ko: Partial<Record<RelicKey, string>> = {
  'relic.title': '아티팩트',
  'relic.description': 'Random Dice 2 아티팩트 {n}종: 효과, Lv.1~{max}의 레벨별 수치, 업그레이드 비용, 컬렉션 레벨에 따른 치명타 대미지 보너스, 균열 결정 획득 방법.',
  'relic.ledeBefore': '몬스터를 누적 {kills}마리 처치하면 해금됩니다. ',
  'relic.ledeAfter': '으로 아티팩트를 제작하고, 중복으로 얻은 같은 아티팩트와 골드로 레벨을 올립니다. 아티팩트마다 최대 Lv.{max}입니다.',
  'relic.listHeading': '아티팩트 목록',
  'relic.effectsHeading': '효과와 레벨별 수치',
  'relic.effectsNote': '효과의 수치는 Lv.1~Lv.{max}의 범위입니다. 펼치면 레벨마다의 수치를 확인할 수 있습니다.',
  'relic.levels': '레벨별 수치',
  'relic.levelsAria': '{name}의 레벨별 수치',
  'relic.level': '레벨',
  'relic.value': '수치',
  'relic.costHeading': '업그레이드 비용',
  'relic.costNote': '아티팩트 {n}종의 업그레이드 비용은 모두 같습니다. 아티팩트 하나를 Lv.1에서 Lv.{max}까지 올리려면 같은 아티팩트 {pieces}개와 {gold} 골드가 필요합니다.',
  'relic.costTo': '목표 레벨',
  'relic.costPieces': '같은 아티팩트',
  'relic.costGold': '골드',
  'relic.costSumPieces': '누적 아티팩트',
  'relic.costSumGold': '누적 골드',
  'relic.costRow': 'Lv.{level}',
  'relic.collectionHeading': '컬렉션 레벨',
  'relic.collectionNote': '모든 아티팩트의 레벨을 합산하여 {step}레벨마다 치명타 대미지가 증가하며, 총 레벨 {maxTotal}(아티팩트 {n}종 모두 Lv.{max})까지 합계 +{total}%입니다. 총 레벨이 {step} 미만이면 보너스가 없습니다.',
  'relic.collectionTotal': '아티팩트 총 레벨',
  'relic.collectionPer': '{step}레벨당 증가',
  'relic.collectionSum': '구간 끝까지의 누적',
  'relic.crystalHeading': '균열 결정 획득',
  'relic.crystalNote': '아티팩트 제작에 쓰이는 균열 결정은 각성 항아리와 아티팩트 패스에서 얻을 수 있습니다.',
  'relic.potHeading': '각성 항아리',
  'relic.potNote': '대전이나 협동전에서 덱의 주사위를 7눈금까지 합성하면 각성 포인트 1점을 얻습니다. 주사위마다 한 판에 한 번씩, 한 판에 최대 5점이며, 배수 플레이 시 포인트에 배수가 곱해집니다. 포인트는 계속 누적되며 기준에 도달한 단계마다 보상을 수령할 수 있고, {count}단계를 모두 수령하면 합계 {total}입니다. 이후에는 {repeat}점을 더 모을 때마다 {repeatReward}씩 받을 수 있습니다.',
  'relic.potPoints': '누적 각성 포인트',
  'relic.potReward': '보상',
  'relic.potSum': '누적 보상',
  'relic.passHeading': '아티팩트 패스',
  'relic.passNote': '퀘스트 {n}개. 완료하면 무료 보상을 받을 수 있고, 패스를 구매하면 퀘스트마다 프리미엄 보상이 하나씩 추가됩니다. 모두 완료하면 무료 보상 합계 {free}, 프리미엄 보상 합계 {paid}입니다.',
  'relic.passMission': '퀘스트',
  'relic.passFree': '무료 보상',
  'relic.passPaid': '프리미엄 보상',
  'goods.crystal': '균열 결정',
  'goods.gold': '골드',
  'listSep': ', ',
  'rangeSep': '~',
  'unit.%': '%',
  'unit.秒': '초',
  'unit.次': '회',
  'unit.個': '개',
  'unit.倍': '배',
  'unit.隻': '마리',
  'season.title': '시즌',
  'season.description': 'Random Dice 2 시즌 일정: 각 시즌의 시작과 종료 시각, 해금 조건, 시즌이 바뀔 때 일어나는 일.',
  'season.lede': '시즌은 아레나와 협동전 랭킹의 정산 주기이며, 몬스터를 누적 {kills}마리 처치하면 해금됩니다. 게임에서 매달 열리는 다이스 패스도 "시즌"이라고 부르지만, 여기서 말하는 시즌과는 다릅니다.',
  'season.scheduleHeading': '시즌 일정',
  'season.season': '시즌',
  'season.begin': '시작',
  'season.finish': '종료',
  'season.tz': '시각은 {tz} 기준입니다.',
  'season.notesHeading': '시즌의 구성',
  'season.note1': '아레나 포인트는 "최고 아레나 포인트"와 "시즌 아레나 포인트"로 나뉘며, 시즌 아레나 포인트는 해당 시즌만 집계합니다.',
  'season.note2': '아레나, 협동전, 협동전 어려움 모드는 시즌마다 각각 랭킹이 있습니다.',
  'season.note3': '시즌 1이 시작될 때 다이스 트리를 1회 무료로 초기화할 수 있었습니다.',
};

export const RELIC_DICT: Record<Lang, Partial<Record<RelicKey, string>>> = { 'zh-Hant': zh, en, fr, ko };

export function tr(lang: Lang, key: RelicKey, vars?: Record<string, string | number>): string {
  const s = RELIC_DICT[lang][key] ?? zh[key];
  return vars ? s.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m)) : s;
}

/** 逐級表格子的單位：從繁中效果句讀出 `{k}` 後面的單位（`relicUnit()`），再換成這個語言的寫法。 */
export function unitLabel(zhUnit: string, lang: Lang): string {
  if (zhUnit === '') return '';
  const key = `unit.${zhUnit}` as RelicKey;
  return key in zh ? tr(lang, key) : zhUnit;
}

export const goodsLabel = (goods: RelicReward['goods'], lang: Lang): string => tr(lang, `goods.${goods}`);
