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

// 導言由頁面依固定順序拼接（前文、<code>#</code>、ledeTags、<strong>ledeColor</strong>、ledeGroups、連結、ledeAfter），
// 韓文照這個順序斷句；`#` 後面接「표시가」，不直接接助詞。
const ko: Partial<Record<GuideKey, string>> = {
  'kw.title': '용어집',
  'kw.description': 'Random Dice 2 주사위 설명에 나오는 # 태그 {total}개의 뜻을 공식 태그 색상별로 정리했습니다.',
  'kw.ledeBefore': '주사위 설명에서 ',
  'kw.ledeTags': ' 표시가 붙은 단어는 게임의 공식 태그로, 모두 {total}개입니다. 분류는 공식 데이터가 태그마다 지정한 ',
  'kw.ledeColor': '배경색 코드',
  'kw.ledeGroups': '를 따르며(같은 색은 같은 종류의 메커니즘), 그룹 이름은 이 사이트에서 붙였습니다. ',
  'kw.ledeLink': '주사위 도감',
  'kw.ledeAfter': ' 카드에서 태그를 누르면 같은 설명이 그 자리에 펼쳐집니다.',
  'kw.tabsAria': '용어 분류',
  'kw.intro': '{intro} ({n}개)',
  'kw.aliases': '별칭: {list}',
  'kw.search': '다이스 트리에서 #{term} 검색',
  'kw.unused': '다이스 트리 노드 설명에 쓰이지 않는 태그입니다',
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
export const GUIDE_DICT: Record<Lang, Partial<Record<GuideKey, string>>> = { 'zh-Hant': zh, en, fr, ko };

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
  ko: {
    mechanics: { title: '주사위 메커니즘과 발동', blurb: '주사위 자체의 메커니즘: 합성, 중첩, 효과가 발동하는 시점. 주사위 설명에 가장 자주 나오는 그룹입니다.' },
    summons: { title: '소환물과 투사체', blurb: '주사위가 필드에 내보내는 것: 투사체, 소환물, 필드 위의 오브젝트.' },
    status: { title: '몬스터에게 거는 효과', blurb: '몬스터에게 거는 효과: 감속, 지속 대미지, 제어 효과.' },
    buffs: { title: '버프와 디버프', blurb: '능력치를 직접 올리거나 내리는 태그입니다.' },
    monsters: { title: '몬스터와 기본 용어', blurb: '몬스터 종류와 게임의 기본 용어로, 효과 자체는 아닙니다.' },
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
  ko: {
    mechanics: { title: '주사위 메커니즘과 발동', intro: '주사위 자체의 메커니즘: 합성, 중첩, 효과가 발동하는 시점. 주사위 설명에 가장 자주 나오는 그룹입니다.' },
    summons: { title: '소환물과 투사체', intro: '주사위가 필드에 내보내는 것들입니다. 주사위 설명에 이 단어가 나오면 무언가에 거는 효과가 아니라 필드에 실제로 존재하는 오브젝트를 뜻합니다.' },
    status: { title: '상태 효과와 버프/디버프', intro: '몬스터나 주사위에 걸리는 효과입니다. 첫 번째 그룹은 몬스터에게 거는 제어 효과와 지속 대미지, 두 번째 그룹은 능력치를 직접 올리거나 내리는 태그입니다.' },
    monsters: { title: '몬스터와 기본 용어', intro: '몬스터 종류와 게임의 기본 용어입니다. 그 자체로 효과는 아니지만, 거의 모든 효과 설명이 이 용어를 참조합니다.' },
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
