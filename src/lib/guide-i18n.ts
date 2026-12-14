// `/guide/keywords` 的頁面字（只在建置期用，理由同 `dice-i18n.ts`：不要從瀏覽器腳本 import）。
//
// 詞條本身（名稱、解釋）是遊戲文字，譯文在 `data/locales/<語言>/keywords.json`（規則 35(d)），由 `keywordsFor(lang)` 套用；
// 這裡只有頁面自己寫的句子，以及分類與分組名稱的譯文（組名是本站取的，不是遊戲文字；繁中只有 `glossary-groups.ts` 那一份）。
// 字典值是純文字，`<code>`、粗體與連結由頁面加。
import type { Lang } from './i18n.js';
import type { GlossaryGroup, GroupSlug } from './glossary-groups.js';

const zh = {
  'kw.title': '遊戲名詞',
  'kw.description': 'Random Dice 2 骰子描述裡 # 標記的遊戲名詞解釋，共 {total} 條，依官方底色分類。',
  'kw.ledeBefore': '骰子描述裡那些帶 ',
  'kw.ledeTags': ' 的詞是遊戲的正式標記，共 {total} 條。分組依據是官方資料表給每個標記的',
  'kw.ledeColor': '底色碼',
  'kw.ledeGroups': '（同色＝同一類機制），組名是本站取的。在',
  'kw.ledeLink': '骰子圖鑑',
  'kw.ledeAfter': '的卡片上點任何一個標記，會就地展開同一份解釋。',
  'kw.tabsAria': '名詞分類',
  'kw.intro': '{intro}（{n} 條）',
  'kw.aliases': '別名 {list}',
  'kw.search': '在骰子樹搜尋 #{term}',
  'kw.unused': '骰子樹的節點文案沒有用到這個標記',
  'listSep': '、',
};
type GuideKey = keyof typeof zh;

// 數量會隨改版變，句子避開「數字＋複數名詞」。
const en: Partial<Record<GuideKey, string>> = {
  'kw.title': 'Glossary',
  'kw.description': 'Random Dice 2 glossary: what each # tag in dice descriptions means (tags: {total}), grouped by the official tag colors.',
  'kw.ledeBefore': 'Words marked with ',
  'kw.ledeTags': ' in dice descriptions are official game tags (tags: {total}). They are grouped by the ',
  'kw.ledeColor': 'background color',
  'kw.ledeGroups': ' the game data gives each tag (same color, same kind of mechanic); the group names are this site\'s own. In the ',
  'kw.ledeLink': 'Dice Codex',
  'kw.ledeAfter': ', click any tag on a card to expand the same explanation in place.',
  'kw.tabsAria': 'Glossary categories',
  'kw.intro': '{intro} (tags: {n})',
  'kw.aliases': 'Also {list}',
  'kw.search': 'Search #{term} in the Dice Tree',
  'kw.unused': 'No Dice Tree node text uses this tag',
  'listSep': ', ',
};

/** 測試用：逐鍵檢查譯文（佔位符一致、沒有漢字與破折號）。 */
const fr: Partial<Record<GuideKey, string>> = {
  'kw.title': 'Glossaire',
  'kw.description': 'Glossaire de Random Dice 2 : {total} termes marqués par # dans les descriptions des dés, classés selon leur couleur officielle.',
  'kw.ledeBefore': 'Les mots précédés de ',
  'kw.ledeTags': ' dans les descriptions des dés sont des termes officiels du jeu ({total} au total). Ils sont regroupés selon la ',
  'kw.ledeColor': 'couleur de fond',
  'kw.ledeGroups': ' attribuée à chaque terme par les données du jeu. Les noms des groupes viennent de ce site. Dans l’',
  'kw.ledeLink': 'encyclopédie des dés',
  'kw.ledeAfter': ', sélectionnez un terme sur une carte pour voir sa définition.',
  'kw.tabsAria': 'Catégories du glossaire',
  'kw.intro': '{intro} ({n} termes)',
  'kw.aliases': 'Autres noms : {list}',
  'kw.search': 'Rechercher #{term} dans l’arbre des dés',
  'kw.unused': 'Ce terme n’apparaît dans aucun nœud de l’arbre des dés',
  'listSep': ', ',
};
export const GUIDE_DICT: Record<Lang, Partial<Record<GuideKey, string>>> = { 'zh-Hant': zh, en, fr };

export function tg(lang: Lang, key: GuideKey, vars?: Record<string, string | number>): string {
  const s = GUIDE_DICT[lang][key] ?? zh[key];
  return vars ? s.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m)) : s;
}

// 分組（`GROUPS`）與分類（`GUIDE_TABS`）名稱的譯文。繁中讀 `glossary-groups.ts`，不在這裡再抄一份。
const GROUP_TEXT: Partial<Record<Lang, Record<GroupSlug, { title: string; blurb: string }>>> = {
  en: {
    mechanics: { title: 'Dice Mechanics and Triggers', blurb: 'How the dice themselves work: merging, stacking and when effects trigger. The group that appears most in dice descriptions.' },
    summons: { title: 'Summons and Projectiles', blurb: 'What dice put on the field: projectiles, summons and other on-field objects.' },
    status: { title: 'Effects on Monsters', blurb: 'Effects placed on monsters: slows, damage over time and crowd control.' },
    buffs: { title: 'Buffs and Debuffs', blurb: 'Tags that raise or lower a stat directly.' },
    monsters: { title: 'Monsters and Basic Terms', blurb: 'Monster types and basic game terms, not effects in themselves.' },
  },
  fr: {
    mechanics: { title: 'Mécaniques et déclenchements des dés', blurb: 'Fusion, accumulation et conditions qui déclenchent les effets des dés.' },
    summons: { title: 'Invocations et projectiles', blurb: 'Projectiles, invocations et autres objets placés sur le terrain.' },
    status: { title: 'Effets sur les monstres', blurb: 'Ralentissements, dégâts dans le temps et effets de contrôle.' },
    buffs: { title: 'Bonus et malus', blurb: 'Termes qui augmentent ou réduisent directement une statistique.' },
    monsters: { title: 'Monstres et termes généraux', blurb: 'Types de monstres et notions générales du jeu.' },
  },
};
const TAB_TEXT: Partial<Record<Lang, Record<string, { title: string; intro: string }>>> = {
  en: {
    mechanics: { title: 'Dice Mechanics and Triggers', intro: 'How the dice themselves work: merging, stacking and when effects trigger. The group that appears most in dice descriptions.' },
    summons: { title: 'Summons and Projectiles', intro: 'What dice put on the field. When one of these words appears in a dice description, it means an actual object on the field, not an effect applied to something.' },
    status: { title: 'Status Effects, Buffs and Debuffs', intro: 'Effects on monsters or dice. The first group is crowd control and damage over time placed on monsters; the second is tags that raise or lower a stat directly.' },
    monsters: { title: 'Monsters and Basic Terms', intro: 'Monster types and basic game terms. They are not effects themselves, but almost every effect description refers to them.' },
  },
  fr: {
    mechanics: { title: 'Mécaniques et déclenchements des dés', intro: 'Fusion, accumulation et conditions qui déclenchent les effets des dés.' },
    summons: { title: 'Invocations et projectiles', intro: 'Objets présents sur le terrain, plutôt qu’effets appliqués à une cible.' },
    status: { title: 'Effets d’état, bonus et malus', intro: 'Contrôle des monstres, dégâts dans le temps et changements directs de statistiques.' },
    monsters: { title: 'Monstres et termes généraux', intro: 'Types de monstres et notions générales cités dans les descriptions des effets.' },
  },
};

/** 測試用：分組與分類名稱的全部譯文。 */
export const GUIDE_GROUP_TEXT = { groups: GROUP_TEXT, tabs: TAB_TEXT };

/** 一個分組在這個語言的名稱與說明（沒有譯文的語言退回繁中）。 */
export function localGroup(lang: Lang, group: GlossaryGroup): { title: string; blurb: string } {
  return GROUP_TEXT[lang]?.[group.slug] ?? { title: group.title, blurb: group.blurb };
}

/** 一個分類在這個語言的名稱與說明（沒有譯文的語言、沒譯到的分類退回繁中）。 */
export function localTab<T extends { slug: string; title: string; intro: string }>(lang: Lang, tab: T): T {
  const text = TAB_TEXT[lang]?.[tab.slug];
  return text ? { ...tab, ...text } : tab;
}
