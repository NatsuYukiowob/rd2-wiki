// `/tactic`、`/boss`、`/rift-shop` 的譯文（只在建置期用，理由同 `dice-i18n.ts`：不要從瀏覽器腳本 import）。
//
// 遊戲文字（名稱、效果）的譯文在 `data/locales/<語言>/{tactics,boss,rift-shop}.json`（規則 35(f)），以資料檔的 `id` 為鍵，
// 由本機產生器從客戶端官方欄位產生；這裡只有頁面自己的字（標題、篩選、分組）與套用譯文的 `localizeRecords()`。
// 篩選與 CSS 吃的值（`stage`、`grade`、`kind`、`difficulty`、模式 key）一律留繁中正本，只換看得見的標籤。
import enTactics from '../../data/locales/en/tactics.json';
import enBoss from '../../data/locales/en/boss.json';
import enRiftShop from '../../data/locales/en/rift-shop.json';
import enRelics from '../../data/locales/en/relics.json';
import enRelicCrystal from '../../data/locales/en/relic-crystal.json';
import enSeasons from '../../data/locales/en/seasons.json';
import frTactics from '../../data/locales/fr/tactics.json';
import frBoss from '../../data/locales/fr/boss.json';
import frRiftShop from '../../data/locales/fr/rift-shop.json';
import frRelics from '../../data/locales/fr/relics.json';
import frRelicCrystal from '../../data/locales/fr/relic-crystal.json';
import frSeasons from '../../data/locales/fr/seasons.json';
import koTactics from '../../data/locales/ko/tactics.json';
import koBoss from '../../data/locales/ko/boss.json';
import koRiftShop from '../../data/locales/ko/rift-shop.json';
import koRelics from '../../data/locales/ko/relics.json';
import koRelicCrystal from '../../data/locales/ko/relic-crystal.json';
import koSeasons from '../../data/locales/ko/seasons.json';
import type { Lang } from './i18n.js';
import type { BossDifficulty, GlossaryRecord, MonsterKind, RiftShopGrade, TacticMode, TacticStage } from './types.js';
import { isGlossaryAlias } from './types.js';

const zh = {
  'tactic.title': '戰術',
  'tactic.description': 'Random Dice 2 對戰與合作模式的戰術效果，可依階段與模式篩選。',
  'tactic.lede': '對戰與合作模式中的戰術效果。',
  'tactic.modeGroup': '選擇模式',
  'tactic.stageGroup': '依階段篩選',
  'tactic.options': '查看 {n} 個選項',
  'tactic.empty': '目前的篩選條件沒有符合的戰術。',
  'mode.coopNormal': '合作一般',
  'mode.coopHard': '合作困難',
  'mode.versus': '對戰',
  'stage.前期': '前期',
  'stage.中期': '中期',
  'stage.後期': '後期',
  'stage.終盤': '終盤',
  'all': '全部',
  'count': '顯示',
  'boss.title': '怪物圖鑑',
  'boss.description': 'Random Dice 2 怪物圖鑑：對戰與合作模式的怪物與首領，以及各自的特性與技能效果。',
  'boss.lede': '對戰與合作模式中會出現的怪物與首領，以及各自的特性與技能效果。',
  'boss.ledeCounts': '一般怪物 {normal} 種、一般首領 {boss} 隻、困難首領 {hard} 隻、地獄首領 {hell} 隻（Beta）。',
  'boss.group.normal': '一般怪物',
  'boss.group.normalNote': '各模式都會出現',
  'boss.group.boss': '首領・一般',
  'boss.group.bossNote': '對戰與一般合作模式',
  'boss.group.hard': '首領・困難',
  'boss.group.hardNote': '合作困難模式',
  'boss.group.hell': '首領・地獄',
  'boss.group.hellNote': '合作地獄模式（Beta）',
  'rift.title': '裂縫商店',
  'rift.description': 'Random Dice 2 合作困難、地獄（Beta）與競技場的裂縫商店：用討伐硬幣兌換的 {n} 種裂縫效果。',
  // lede 的粗體由頁面加（字典值一律純文字，頁面不用 set:html）。
  'rift.ledeBefore': '合作困難、地獄（Beta）與競技場的局內商店。擊殺首領（合作模式還有 SP 魔像）會掉落',
  'rift.coin': '討伐硬幣',
  'rift.ledeAfter': '，在裂縫商店兌換以下 {n} 種裂縫效果。',
  'rift.hellNote': '其中 {h} 種只在地獄出現（標「地獄限定」），{m} 種以「突變數值」計價；突變數值的作用還沒確認。',
  'rift.arenaNote': '{a} 種只在競技場出現（標「競技場限定」）。',
  'rift.willsIntro': '困難模式的所有怪物都帶著兩種「意志」：',
  'rift.will1.name': '不屈意志',
  'rift.will1.effect': '僵硬效果產生 0.15 秒延遲',
  'rift.will2.name': '守護意志',
  'rift.will2.effect': '生命值等比傷害減少 50%',
  'rift.modeGroup': '依模式篩選',
  'rift.mode.all': '全部',
  'rift.mode.coopHard': '困難',
  'rift.mode.coopHell': '地獄（Beta）',
  'rift.mode.arena': '競技場',
  'rift.hellTag': '地獄限定',
  'rift.arenaTag': '競技場限定',
  'rift.mutation': '突變 {v}',
  'rift.gradeGroup': '依階級篩選',
  'grade.一般': '一般',
  'grade.稀有': '稀有',
  'grade.傳說': '傳說',
  'rift.groupTitle': '{grade}階級',
  'rift.groupNote': '{costs} 討伐硬幣 · 出現權重 {weights}',
  'rift.costSep': '／',
  'rift.empty': '目前的篩選條件沒有符合的裂縫效果。',
};
type BattleKey = keyof typeof zh;

// 官方用語：Raid Coins（common_ingame_hard_desc_07）、Rift Shop（common_ingame_hard_shop）、Monster Codex（common_monsterinfo）、
// Will of Fortitude／Will of Guardian（common_ingame_hard_desc_03／04）、Co-op／PvP（btn_match_*）、Normal／Hard／Hell（difficulty_title_*）。
// 階段與階級是客戶端 TacticsEffectTable 的 TacticPhase／TacticGrade 原值（遊戲內不顯示這兩個字）。
const en: Partial<Record<BattleKey, string>> = {
  'tactic.title': 'Tactics',
  'tactic.description': 'Random Dice 2 tactics for PvP and co-op, filterable by stage and mode.',
  'tactic.lede': 'Tactical effects in PvP and co-op.',
  'tactic.modeGroup': 'Choose a mode',
  'tactic.stageGroup': 'Filter by stage',
  'tactic.options': 'Options ({n})',
  'tactic.empty': 'No tactics match the current filters.',
  'mode.coopNormal': 'Co-op Normal',
  'mode.coopHard': 'Co-op Hard',
  'mode.versus': 'PvP',
  'stage.前期': 'Early',
  'stage.中期': 'Mid',
  'stage.後期': 'Late',
  'stage.終盤': 'Final',
  'all': 'All',
  'count': 'Showing',
  'boss.title': 'Monster Codex',
  'boss.description': 'Random Dice 2 monster codex: the monsters and bosses of PvP and co-op, with their traits and skills.',
  'boss.lede': 'The monsters and bosses you meet in PvP and co-op, with their traits and skills.',
  'boss.ledeCounts': 'Normal monsters: {normal}. Normal bosses: {boss}. Hard bosses: {hard}. Hell bosses: {hell} (Beta).',
  'boss.group.normal': 'Normal Monsters',
  'boss.group.normalNote': 'Every mode',
  'boss.group.boss': 'Bosses (Normal)',
  'boss.group.bossNote': 'PvP and Co-op Normal',
  'boss.group.hard': 'Bosses (Hard)',
  'boss.group.hardNote': 'Co-op Hard',
  'boss.group.hell': 'Bosses (Hell)',
  'boss.group.hellNote': 'Co-op Hell (Beta)',
  'rift.title': 'Rift Shop',
  'rift.description': 'Random Dice 2 Rift Shop in Co-op Hard, Hell (Beta) and Arena: the {n} rift effects you can buy with Raid Coins.',
  'rift.ledeBefore': 'The in-match shop of Co-op Hard, Hell (Beta) and Arena. Bosses (and, in Co-op, SP Golems) drop ',
  'rift.coin': 'Raid Coins',
  'rift.ledeAfter': ', which you spend at the Rift Shop on these {n} rift effects.',
  'rift.hellNote': '{h} of them appear only in Hell (tagged Hell only), and {m} are priced in Mutation; what Mutation does is not confirmed yet.',
  'rift.arenaNote': '{a} of them appear only in Arena (tagged Arena only).',
  'rift.willsIntro': 'Every monster in Hard mode has two Wills:',
  'rift.will1.name': 'Will of Fortitude',
  'rift.will1.effect': 'Stun takes effect after a 0.15-sec delay',
  'rift.will2.name': 'Will of Guardian',
  'rift.will2.effect': 'HP-based DMG taken -50%',
  'rift.modeGroup': 'Filter by mode',
  'rift.mode.all': 'All',
  'rift.mode.coopHard': 'Hard',
  'rift.mode.coopHell': 'Hell (Beta)',
  'rift.mode.arena': 'Arena',
  'rift.hellTag': 'Hell only',
  'rift.arenaTag': 'Arena only',
  'rift.mutation': 'Mutation {v}',
  'rift.gradeGroup': 'Filter by grade',
  'grade.一般': 'Common',
  'grade.稀有': 'Rare',
  'grade.傳說': 'Legendary',
  'rift.groupTitle': '{grade}',
  'rift.groupNote': '{costs} Raid Coins · Weight {weights}',
  'rift.costSep': ' / ',
  'rift.empty': 'No rift effects match the current filters.',
};


// 官方用語（客戶端 ko）：토벌 코인（common_ingame_hard_desc_07）、균열 상점（common_ingame_hard_shop）、몬스터 도감（common_monsterinfo）、
// 불굴의 의지／수호의 의지（common_ingame_hard_desc_03／04）、협동／대전／아레나（btn_match_*）、일반／어려움／지옥 (베타)（difficulty_title_*）、
// 일반／희귀／전설（rune_grade_*）、돌연변이（coop_mutation_info_gauge）、전술（tactical_effect）。階段名遊戲內不顯示，自己取。
const ko: Partial<Record<BattleKey, string>> = {
  'tactic.title': '전술',
  'tactic.description': 'Random Dice 2 대전과 협동 모드의 전술 효과를 단계와 모드별로 확인할 수 있습니다.',
  'tactic.lede': '대전과 협동 모드의 전술 효과입니다.',
  'tactic.modeGroup': '모드 선택',
  'tactic.stageGroup': '단계별 필터',
  'tactic.options': '선택지 {n}개 보기',
  'tactic.empty': '현재 필터 조건에 맞는 전술이 없습니다.',
  'mode.coopNormal': '협동 일반',
  'mode.coopHard': '협동 어려움',
  'mode.versus': '대전',
  'stage.前期': '초반',
  'stage.中期': '중반',
  'stage.後期': '후반',
  'stage.終盤': '종반',
  'all': '전체',
  'count': '표시',
  'boss.title': '몬스터 도감',
  'boss.description': 'Random Dice 2 몬스터 도감: 대전과 협동 모드의 몬스터와 보스, 각각의 특성과 스킬 효과.',
  'boss.lede': '대전과 협동 모드에 등장하는 몬스터와 보스, 각각의 특성과 스킬 효과입니다.',
  'boss.ledeCounts': '일반 몬스터 {normal}종, 일반 보스 {boss}마리, 어려움 보스 {hard}마리, 지옥 보스 {hell}마리(베타).',
  'boss.group.normal': '일반 몬스터',
  'boss.group.normalNote': '모든 모드에 등장',
  'boss.group.boss': '보스(일반)',
  'boss.group.bossNote': '대전과 협동 일반 모드',
  'boss.group.hard': '보스(어려움)',
  'boss.group.hardNote': '협동 어려움 모드',
  'boss.group.hell': '보스(지옥)',
  'boss.group.hellNote': '협동 지옥 모드(베타)',
  'rift.title': '균열 상점',
  'rift.description': 'Random Dice 2 협동 어려움, 지옥 (베타), 아레나의 균열 상점: 토벌 코인으로 구매할 수 있는 균열 효과 {n}가지.',
  'rift.ledeBefore': '협동 어려움, 지옥 (베타), 아레나의 게임 내 상점입니다. 보스(협동 모드에서는 SP골렘도)를 처치하면 ',
  'rift.coin': '토벌 코인',
  'rift.ledeAfter': '을 얻으며, 균열 상점에서 아래 균열 효과 {n}가지와 교환할 수 있습니다.',
  'rift.hellNote': '그중 {h}가지는 지옥에서만 등장하며("지옥 한정" 표시), {m}가지는 "돌연변이 수치"로 가격이 매겨집니다. 돌연변이 수치의 효과는 아직 확인되지 않았습니다.',
  'rift.arenaNote': '{a}가지는 아레나에서만 등장합니다("아레나 한정" 표시).',
  'rift.willsIntro': '어려움 모드의 모든 몬스터는 두 가지 의지를 지니고 있습니다.',
  'rift.will1.name': '불굴의 의지',
  'rift.will1.effect': '경직이 0.15초 늦게 적용',
  'rift.will2.name': '수호의 의지',
  'rift.will2.effect': '체력 비례 대미지 50% 감소',
  'rift.modeGroup': '모드별 필터',
  'rift.mode.all': '전체',
  'rift.mode.coopHard': '어려움',
  'rift.mode.coopHell': '지옥 (베타)',
  'rift.mode.arena': '아레나',
  'rift.hellTag': '지옥 한정',
  'rift.arenaTag': '아레나 한정',
  'rift.mutation': '돌연변이 {v}',
  'rift.gradeGroup': '등급별 필터',
  'grade.一般': '일반',
  'grade.稀有': '희귀',
  'grade.傳說': '전설',
  'rift.groupTitle': '{grade} 등급',
  'rift.groupNote': '{costs} 토벌 코인 · 출현 가중치 {weights}',
  'rift.costSep': ' / ',
  'rift.empty': '현재 필터 조건에 맞는 균열 효과가 없습니다.',
};

/** 測試用：逐鍵檢查譯文（佔位符一致、沒有漢字與破折號）。 */
const fr: Partial<Record<BattleKey, string>> = {
  'tactic.title': 'Tactiques',
  'tactic.description': 'Effets tactiques de Random Dice 2 en duel et en coopération, filtrables par phase et par mode.',
  'tactic.lede': 'Effets tactiques en duel et en coopération.',
  'tactic.modeGroup': 'Choisir un mode',
  'tactic.stageGroup': 'Filtrer par phase',
  'tactic.options': 'Options : {n}',
  'tactic.empty': 'Aucune tactique ne correspond aux filtres actuels.',
  'mode.coopNormal': 'Coopération normale',
  'mode.coopHard': 'Coopération difficile',
  'mode.versus': 'Duel',
  'stage.前期': 'Début',
  'stage.中期': 'Milieu',
  'stage.後期': 'Fin',
  'stage.終盤': 'Phase finale',
  'all': 'Tout',
  'count': 'Affichés',
  'boss.title': 'Encyclopédie des monstres',
  'boss.description': 'Monstres et boss de Random Dice 2 en duel et en coopération, y compris les boss du mode Enfer (bêta), avec leurs caractéristiques et compétences.',
  'boss.lede': 'Monstres et boss rencontrés en duel et en coopération, avec leurs caractéristiques et compétences.',
  'boss.ledeCounts': 'Monstres normaux : {normal}. Boss normaux : {boss}. Boss difficiles : {hard}. Boss du mode Enfer : {hell} (bêta).',
  'boss.group.normal': 'Monstres normaux',
  'boss.group.normalNote': 'Présents dans tous les modes',
  'boss.group.boss': 'Boss (normal)',
  'boss.group.bossNote': 'Duel et coopération normale',
  'boss.group.hard': 'Boss (difficile)',
  'boss.group.hardNote': 'Coopération difficile',
  'boss.group.hell': 'Boss (Enfer)',
  'boss.group.hellNote': 'Coopération en mode Enfer (bêta)',
  'rift.title': 'Boutique de la faille',
  'rift.description': 'Boutique de la faille en coopération difficile, en mode Enfer (bêta) et en arène dans Random Dice 2 : {n} effets achetables avec des pièces de raid.',
  'rift.ledeBefore': 'Boutique accessible pendant une partie en coopération difficile, en mode Enfer (bêta) ou en arène. Les boss et, en coopération, les golems SP donnent des ',
  'rift.coin': 'pièces de raid',
  'rift.ledeAfter': ', à dépenser dans la boutique de la faille pour obtenir ces {n} effets.',
  'rift.hellNote': '{h} effets sont réservés au mode Enfer (indiqués « Enfer uniquement ») et {m} coûtent des valeurs de mutation ; le rôle de ces valeurs reste à confirmer.',
  'rift.arenaNote': '{a} effets sont réservés à l’arène (indiqués « Arène uniquement »).',
  'rift.willsIntro': 'En mode difficile, tous les monstres possèdent deux volontés :',
  'rift.will1.name': 'Volonté de ténacité',
  'rift.will1.effect': 'L’étourdissement prend effet après 0,15 s',
  'rift.will2.name': 'Volonté du gardien',
  'rift.will2.effect': 'Dégâts proportionnels aux PV reçus réduits de 50 %',
  'rift.modeGroup': 'Filtrer par mode',
  'rift.mode.all': 'Tout',
  'rift.mode.coopHard': 'Difficile',
  'rift.mode.coopHell': 'Enfer (bêta)',
  'rift.mode.arena': 'Arène',
  'rift.hellTag': 'Enfer uniquement',
  'rift.arenaTag': 'Arène uniquement',
  'rift.mutation': 'Mutation {v}',
  'rift.gradeGroup': 'Filtrer par rareté',
  'grade.一般': 'Commun',
  'grade.稀有': 'Rare',
  'grade.傳說': 'Légendaire',
  'rift.groupTitle': '{grade}',
  'rift.groupNote': '{costs} pièces de raid · poids d’apparition : {weights}',
  'rift.costSep': ' / ',
  'rift.empty': 'Aucun effet de faille ne correspond aux filtres actuels.',
};
export const BATTLE_DICT: Record<Lang, Partial<Record<BattleKey, string>>> = { 'zh-Hant': zh, en, fr, ko };

export function tb(lang: Lang, key: BattleKey, vars?: Record<string, string | number>): string {
  const s = BATTLE_DICT[lang][key] ?? zh[key];
  return vars ? s.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m)) : s;
}

export const tacticModeLabel = (mode: TacticMode, lang: Lang): string => tb(lang, `mode.${mode}`);
export const tacticStageLabel = (stage: TacticStage, lang: Lang): string => tb(lang, `stage.${stage}`);
export const riftGradeLabel = (grade: RiftShopGrade, lang: Lang): string => tb(lang, `grade.${grade}`);
export type BossGroupKey = 'normal' | 'boss' | 'hard' | 'hell';
export const BOSS_GROUPS: { key: BossGroupKey; kind: MonsterKind; difficulty: BossDifficulty }[] = [
  { key: 'normal', kind: '一般怪物', difficulty: '一般' },
  { key: 'boss', kind: '首領', difficulty: '一般' },
  { key: 'hard', kind: '首領', difficulty: '困難' },
  { key: 'hell', kind: '首領', difficulty: '地獄' },
];

type RecordLocale = Record<string, Record<string, string | string[]>>;
// `/relic`、`/season` 的三份（規則 35(g)）也走這裡：`relic-crystal` 的鍵是通行證任務的 id、`seasons` 的鍵是賽季 id。
const LOCALES: Record<'tactics' | 'boss' | 'rift-shop' | 'relics' | 'relic-crystal' | 'seasons', Partial<Record<Lang, RecordLocale>>> = {
  'tactics': { en: enTactics as RecordLocale, fr: frTactics as RecordLocale, ko: koTactics as RecordLocale },
  'boss': { en: enBoss as RecordLocale, fr: frBoss as RecordLocale, ko: koBoss as RecordLocale },
  'rift-shop': { en: enRiftShop as RecordLocale, fr: frRiftShop as RecordLocale, ko: koRiftShop as RecordLocale },
  'relics': { en: enRelics as RecordLocale, fr: frRelics as RecordLocale, ko: koRelics as RecordLocale },
  'relic-crystal': { en: enRelicCrystal as RecordLocale, fr: frRelicCrystal as RecordLocale, ko: koRelicCrystal as RecordLocale },
  'seasons': { en: enSeasons as RecordLocale, fr: frSeasons as RecordLocale, ko: koSeasons as RecordLocale },
};

/**
 * 把譯文套到 `items` 的 `fields` 上（以 `id` 為鍵），回傳新陣列；沒有譯文的欄位留繁中（缺譯清單由 build-data 印）。
 * 譯文裡的 `#{CODE}` 換成 `#譯名`，`keywords` 是那個語言的詞彙表（`keywordsFor(lang)`，鍵是譯名）。
 * 沒有這個語言的譯文（含繁中）時回傳原陣列的複本。
 */
export function localizeRecords<T extends { id: string }>(
  file: keyof typeof LOCALES,
  items: readonly T[],
  fields: readonly (keyof T & string)[],
  lang: Lang,
  keywords: Record<string, GlossaryRecord>,
): T[] {
  const locale = LOCALES[file][lang];
  if (!locale) return [...items];
  const termOf = new Map<string, string>();
  for (const [term, rec] of Object.entries(keywords)) if (!isGlossaryAlias(rec)) termOf.set(rec.code, term);
  const expand = (s: string) => s.replace(/#\{([^}]*)\}/g, (_m, code: string) => {
    const term = termOf.get(code);
    if (term === undefined) throw new Error(`譯文引用了不存在的關鍵字 code ${code}`);
    return `#${term}`;
  });
  return items.map(item => {
    const rec = locale[item.id];
    if (!rec) return item;
    const out = { ...item };
    for (const f of fields) {
      const v = rec[f];
      if (typeof v === 'string' && typeof item[f] === 'string') (out as Record<string, unknown>)[f] = expand(v);
      // 字串陣列（神器的 `valueLabels`）：長度要跟繁中一樣才換（規則 35(g) 擋），不一樣就留繁中。
      else if (Array.isArray(v) && Array.isArray(item[f]) && v.length === (item[f] as unknown[]).length) (out as Record<string, unknown>)[f] = v.map(expand);
    }
    return out;
  });
}
