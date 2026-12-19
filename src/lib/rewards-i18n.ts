// `/rewards` 的譯文（只在建置期用，理由同 `dice-i18n.ts`：不要從瀏覽器腳本 import）。
// 遊戲文字（模式、任務、成就、收藏品、貨幣名稱）在 `data/locales/<語言>/rewards.json`（規則 35(h)，本機產生器從客戶端產生）；
// 頁面自己的字在這裡。值一律純文字，`{n}`／`{name}` 由 `tw()` 代入。
import enRewards from '../../data/locales/en/rewards.json';
import frRewards from '../../data/locales/fr/rewards.json';
import koRewards from '../../data/locales/ko/rewards.json';
import type { Lang } from './i18n.js';
import type { RewardCatalog, RewardGrant, RewardReferenceSection, RewardShopSection } from './types.js';

const ZH = {
  'title': '獎勵系統',
  'description': 'Random Dice 2 各模式、活動與成就的里程碑獎勵，以及全部領完可拿到的資源總量。',
  'lede': '各模式、活動與成就的里程碑獎勵，每個分類頂端列出全部領完的資源總量；可重複取得的獎勵另列。',
  'modes': '獎勵分類',
  'thresholdMeta': '依{label}，共 {n} 階',
  'achievementMeta': '{groups} 項成就，共 {n} 階',
  'totals': '全部領完可獲得',
  'currency': '固定貨幣',
  'collectible': '收藏型獎勵',
  'taskPanel': '每日任務與點數',
  'dayAria': '第{n}天任務',
  'day': '第{n}天',
  'dayTotal': '當日合計 {n} 點',
  'points': '{n} 點',
  'rewards': '獎勵內容',
  'tiersAria': '{name}獎勵階段',
  'groupsAria': '成就群組',
  'groupCount': '{n} 階',
  'stageGoal': '階段／目標',
  'stageAria': '{name}階段',
  'goal': '目標 {n}',
  'daily': '每日任務',
  'dailyTotal': '每日合計 {n} 點',
  'streakIcon': '連勝圖示',
  'sectionAria': '{title}獎勵',
  'shopItem': '商品',
  'shopPrice': '價格',
  'shopLimit': '每週限購',
  'shopAria': '{title}商品',
  'switched': '已切換至{name}。',
  'fallback.emote': '表情',
  'fallback.cosmetic': '外觀',
  'fallback.other': '收藏品',
} as const;
export type RewardsKey = keyof typeof ZH;

// 英文的數量一律放在冒號或括號後面，避開單複數（同 battle-i18n 的「Options (3)」）。
const EN: Partial<Record<RewardsKey, string>> = {
  'title': 'Rewards',
  'description': 'Random Dice 2 milestone rewards for each mode, event and achievement, and the total you get for claiming all of them.',
  'lede': 'Milestone rewards for each mode, event and achievement. Each category starts with the total for claiming everything; repeatable rewards are listed separately.',
  'modes': 'Categories',
  'thresholdMeta': 'Tiers by {label}: {n}',
  'achievementMeta': 'Achievements: {groups}. Tiers: {n}.',
  'totals': 'Total for claiming everything',
  'currency': 'Currencies',
  'collectible': 'Collectibles',
  'taskPanel': 'Daily quests and points',
  'dayAria': 'Day {n} quests',
  'day': 'Day {n}',
  'dayTotal': 'Day total: {n} points',
  'points': 'Points: {n}',
  'rewards': 'Rewards',
  'tiersAria': '{name} reward tiers',
  'groupsAria': 'Achievement groups',
  'groupCount': 'Tiers: {n}',
  'stageGoal': 'Tier / Goal',
  'stageAria': '{name} tiers',
  'goal': 'Goal {n}',
  'daily': 'Daily Quest',
  'dailyTotal': 'Daily total: {n} points',
  'streakIcon': 'Streak icon',
  'sectionAria': '{title} rewards',
  'shopItem': 'Item',
  'shopPrice': 'Price',
  'shopLimit': 'Weekly limit',
  'shopAria': '{title} items',
  'switched': 'Switched to {name}.',
  'fallback.emote': 'Emote',
  'fallback.cosmetic': 'Cosmetic',
  'fallback.other': 'Collectible',
};
// 韓文的數字與單位之間不空格（「{n}포인트」「{n}단계」）；佔位符後面不接助詞（{name}／{label} 的收尾音不定）。
const KO: Partial<Record<RewardsKey, string>> = {
  'title': '보상',
  'description': 'Random Dice 2 모드, 이벤트, 업적별 마일스톤 보상과 전부 수령했을 때 얻는 총 재화량.',
  'lede': '모드, 이벤트, 업적별 마일스톤 보상입니다. 분류마다 맨 위에 전부 수령했을 때의 총합을 표시하며, 반복해서 받을 수 있는 보상은 따로 정리했습니다.',
  'modes': '보상 분류',
  'thresholdMeta': '{label} 기준, {n}단계',
  'achievementMeta': '업적 {groups}개, {n}단계',
  'totals': '전부 수령 시 획득량',
  'currency': '재화',
  'collectible': '수집형 보상',
  'taskPanel': '일일 퀘스트와 포인트',
  'dayAria': '{n}일차 퀘스트',
  'day': '{n}일차',
  'dayTotal': '당일 합계 {n}포인트',
  'points': '{n}포인트',
  'rewards': '보상 내용',
  'tiersAria': '{name} 보상 단계',
  'groupsAria': '업적 그룹',
  'groupCount': '{n}단계',
  'stageGoal': '단계 / 목표',
  'stageAria': '{name} 단계',
  'goal': '목표 {n}',
  'daily': '일일 퀘스트',
  'dailyTotal': '일일 합계 {n}포인트',
  'streakIcon': '연승 아이콘',
  'sectionAria': '{title} 목록',
  'shopItem': '상품',
  'shopPrice': '가격',
  'shopLimit': '주간 구매 제한',
  'shopAria': '{title} 상품',
  'switched': '{name} 분류로 전환했습니다.',
  'fallback.emote': '이모티콘',
  'fallback.cosmetic': '꾸미기 아이템',
  'fallback.other': '수집품',
};
const FR: Partial<Record<RewardsKey, string>> = {
  'title': 'Récompenses',
  'description': 'Récompenses de progression des modes, événements et succès de Random Dice 2, avec le total des ressources obtenues.',
  'lede': 'Récompenses de progression des modes, événements et succès. Chaque catégorie affiche le total obtenu en récupérant toutes les récompenses ; celles qui se répètent sont présentées séparément.',
  'modes': 'Catégories de récompenses',
  'thresholdMeta': 'Paliers selon {label} : {n}',
  'achievementMeta': 'Succès : {groups}. Paliers : {n}.',
  'totals': 'Total des récompenses',
  'currency': 'Monnaies',
  'collectible': 'Objets de collection',
  'taskPanel': 'Missions quotidiennes et points',
  'dayAria': 'Missions du jour {n}',
  'day': 'Jour {n}',
  'dayTotal': 'Total du jour : {n} points',
  'points': 'Points : {n}',
  'rewards': 'Récompenses',
  'tiersAria': 'Paliers de récompense : {name}',
  'groupsAria': 'Groupes de succès',
  'groupCount': 'Paliers : {n}',
  'stageGoal': 'Palier / objectif',
  'stageAria': 'Paliers : {name}',
  'goal': 'Objectif {n}',
  'daily': 'Mission quotidienne',
  'dailyTotal': 'Total quotidien : {n} points',
  'streakIcon': 'Icône de série de victoires',
  'sectionAria': 'Récompenses : {title}',
  'shopItem': 'Article',
  'shopPrice': 'Prix',
  'shopLimit': 'Limite hebdomadaire',
  'shopAria': 'Articles de {title}',
  'switched': 'Catégorie sélectionnée : {name}.',
  'fallback.emote': 'Émote',
  'fallback.cosmetic': 'Apparence',
  'fallback.other': 'Objet de collection',
};
export const REWARDS_DICT = { 'zh-Hant': ZH, en: EN, fr: FR, ko: KO } as const satisfies Partial<Record<Lang, Partial<Record<RewardsKey, string>>>>;

export function tw(lang: Lang, key: RewardsKey, vars: Record<string, string | number> = {}): string {
  const text = (REWARDS_DICT as Partial<Record<Lang, Partial<Record<RewardsKey, string>>>>)[lang]?.[key] ?? ZH[key];
  return text.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
}

/** 譯文檔的形狀：`{ <資料檔的 id>: { 欄位: 譯文 }, currencies: { 貨幣種類: 名稱 } }`。 */
export type RewardsLocale = Record<string, Record<string, string>>;
const LOCALES: Partial<Record<Lang, RewardsLocale>> = { en: enRewards as RewardsLocale, fr: frRewards as RewardsLocale, ko: koRewards as RewardsLocale };

/** 跟資料檔的 id 撞不到的保留鍵：貨幣名稱。 */
export const REWARD_CURRENCY_KEY = 'currencies';
/** 競技場連勝那種「每檔一張圖」的段落：圖的 alt 在譯文裡寫成一個帶 `{n}`（連勝數）的樣板。 */
export const TIER_ALT_FIELD = 'tierAlt';

/** 整份資料裡的每一個 grant（門檻、成就階段、重複性獎勵的每一檔、商店的每一件），資料順序。 */
export function allRewardGrants(catalog: RewardCatalog): RewardGrant[] {
  const out: RewardGrant[] = [];
  for (const mode of catalog.modes) {
    const stages = mode.kind === 'threshold' ? mode.tiers : mode.groups.flatMap(g => g.stages);
    for (const s of stages) out.push(...s.rewards);
  }
  const rep = catalog.repeatable;
  if (rep) for (const s of [...rep.sections, rep.dailyTasks.rewards]) for (const t of s.tiers) out.push(...t.rewards);
  if (rep?.shop) for (const item of rep.shop.items) out.push(item.reward);
  return out;
}

function shopFields(shop: RewardShopSection): Record<string, string> {
  return { title: shop.title, ...(shop.note !== undefined ? { note: shop.note } : {}) };
}

/** 一筆可以翻的東西：資料檔裡的 `id` 與它有字的欄位（值是繁中原文）。 */
export interface RewardTextSlot { id: string; fields: Record<string, string> }

/**
 * 列出 `rewards.json` 裡玩家看得到、譯文檔可以寫的每一筆（規則 35(h) 與 `localizeRewards()` 共用這一份）：
 * 模式（名稱、門檻名稱）、任務、成就群組、重複性獎勵與它的段落、商店（標題、說明）、收藏品（以 `itemId` 為鍵，同一件出現幾次都是同一筆）。
 * 任務的 id 是主表的列號：重匯時插一列整段會錯位，`tests/lib/rewards-i18n.test.ts` 用「同模式同名同譯」守。
 */
export function rewardTextSlots(catalog: RewardCatalog): RewardTextSlot[] {
  const slots: RewardTextSlot[] = [];
  const section = (s: RewardReferenceSection) => {
    const fields: Record<string, string> = { title: s.title, metricLabel: s.metricLabel };
    if (s.note !== undefined) fields['note'] = s.note;
    const first = s.tierImages ? Object.values(s.tierImages)[0] : undefined;
    if (first) fields[TIER_ALT_FIELD] = first.alt;
    slots.push({ id: s.id, fields });
  };
  for (const mode of catalog.modes) {
    if (mode.kind === 'threshold') {
      slots.push({ id: mode.id, fields: { name: mode.name, requirementLabel: mode.requirementLabel } });
      for (const day of mode.taskDays ?? []) for (const task of day.tasks) slots.push({ id: task.id, fields: { name: task.name } });
    } else {
      slots.push({ id: mode.id, fields: { name: mode.name } });
      for (const group of mode.groups) slots.push({ id: group.id, fields: { name: group.name } });
    }
  }
  const rep = catalog.repeatable;
  if (rep) {
    slots.push({ id: rep.id, fields: { name: rep.name } });
    for (const task of rep.dailyTasks.tasks) slots.push({ id: task.id, fields: { name: task.name } });
    section(rep.dailyTasks.rewards);
    rep.sections.forEach(section);
    if (rep.shop) slots.push({ id: rep.shop.id, fields: shopFields(rep.shop) });
  }
  const items = new Map<string, string>();
  for (const g of allRewardGrants(catalog)) if (g.type !== 'currency' && !items.has(g.itemId)) items.set(g.itemId, g.label);
  for (const [id, label] of items) slots.push({ id, fields: { label } });
  return slots;
}

/**
 * 把譯文套進整份獎勵資料（回傳新物件，繁中或沒有譯文時原樣回傳）。沒有譯文的欄位留繁中。
 * 合計（`modeRewardTotals()`）用 `type:itemId` 分組、不看名稱，所以換字前後算出來一樣。
 */
export function localizeRewards(catalog: RewardCatalog, lang: Lang): RewardCatalog {
  const locale = LOCALES[lang];
  if (!locale) return catalog;
  const text = (id: string, field: string, zh: string) => {
    const v = locale[id]?.[field];
    return typeof v === 'string' ? v : zh;
  };
  const grant = <G extends { type: string; itemId?: string; label?: string }>(g: G): G =>
    (g.type !== 'currency' && g.itemId && g.label !== undefined ? { ...g, label: text(g.itemId, 'label', g.label) } : g);
  const tiers = <T extends { rewards: { type: string }[] }>(list: readonly T[]): T[] =>
    list.map(t => ({ ...t, rewards: t.rewards.map(grant) }));
  const task = <T extends { id: string; name: string }>(t: T): T => ({ ...t, name: text(t.id, 'name', t.name) });
  const section = (s: RewardReferenceSection): RewardReferenceSection => {
    const alt = locale[s.id]?.[TIER_ALT_FIELD];
    return {
      ...s,
      title: text(s.id, 'title', s.title),
      metricLabel: text(s.id, 'metricLabel', s.metricLabel),
      ...(s.note !== undefined ? { note: text(s.id, 'note', s.note) } : {}),
      ...(s.tierImages ? {
        tierImages: Object.fromEntries(Object.entries(s.tierImages).map(([n, img]) =>
          [n, typeof alt === 'string' ? { ...img, alt: alt.replaceAll('{n}', n) } : img])),
      } : {}),
      tiers: tiers(s.tiers),
    };
  };
  const rep = catalog.repeatable;
  return {
    ...catalog,
    modes: catalog.modes.map(mode => (mode.kind === 'threshold'
      ? {
        ...mode,
        name: text(mode.id, 'name', mode.name),
        requirementLabel: text(mode.id, 'requirementLabel', mode.requirementLabel),
        tiers: tiers(mode.tiers),
        ...(mode.taskDays ? { taskDays: mode.taskDays.map(d => ({ ...d, tasks: d.tasks.map(task) })) } : {}),
      }
      : {
        ...mode,
        name: text(mode.id, 'name', mode.name),
        groups: mode.groups.map(g => ({ ...g, name: text(g.id, 'name', g.name), stages: tiers(g.stages) })),
      })),
    ...(rep ? {
      repeatable: {
        ...rep,
        name: text(rep.id, 'name', rep.name),
        sections: rep.sections.map(section),
        dailyTasks: { ...rep.dailyTasks, tasks: rep.dailyTasks.tasks.map(task), rewards: section(rep.dailyTasks.rewards) },
        ...(rep.shop ? {
          shop: {
            ...rep.shop,
            title: text(rep.shop.id, 'title', rep.shop.title),
            ...(rep.shop.note !== undefined ? { note: text(rep.shop.id, 'note', rep.shop.note) } : {}),
          },
        } : {}),
      },
    } : {}),
  };
}

/** 貨幣的名稱：譯文檔的 `currencies`（客戶端 GoodsTable 的名稱）；沒有就回 `undefined`（呼叫端用繁中）。 */
export function rewardCurrencyName(kind: string, lang: Lang): string | undefined {
  const names = LOCALES[lang]?.[REWARD_CURRENCY_KEY];
  return names && typeof names[kind] === 'string' ? names[kind] : undefined;
}
