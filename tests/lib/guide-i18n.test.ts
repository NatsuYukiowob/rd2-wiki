import { describe, expect, it } from 'vitest';
import { GUIDE_DICT, GUIDE_GROUP_TEXT, localGroup, localTab, tg } from '../../src/lib/guide-i18n';
import { buildGlossary, displayGlossary, GROUPS, GUIDE_TABS } from '../../src/lib/glossary-groups';
import { buildTermPayload, renderStaticText } from '../../src/lib/static-markup';
import { keywordsFor, treeDataFor } from '../../src/lib/tree-data';

const HAN = /[㐀-鿿]/;
const BAD = /[—–→←<>&]/;

describe('GUIDE_DICT', () => {
  it('英文每一鍵：佔位符跟繁中一樣、沒有漢字、破折號、箭頭；字典值是純文字', () => {
    const zh = GUIDE_DICT['zh-Hant'];
    const holes = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort();
    for (const [key, v] of Object.entries(GUIDE_DICT.en)) {
      expect(holes(v!), key).toEqual(holes(zh[key as keyof typeof zh]!));
      expect(v, key).not.toMatch(HAN);
      expect(v, key).not.toMatch(BAD);
    }
  });
  it('分組與分類的英文名稱：每個分組、每個分類都有，沒有漢字與破折號；繁中直接讀 glossary-groups', () => {
    expect(Object.keys(GUIDE_GROUP_TEXT.groups.en!).sort()).toEqual(GROUPS.map(g => g.slug).sort());
    expect(Object.keys(GUIDE_GROUP_TEXT.tabs.en!).sort()).toEqual(GUIDE_TABS.map(t => t.slug).sort());
    for (const g of GROUPS) {
      for (const s of Object.values(localGroup('en', g))) expect(s, g.slug).not.toMatch(new RegExp(`${HAN.source}|${BAD.source}`));
      expect(localGroup('zh-Hant', g)).toEqual({ title: g.title, blurb: g.blurb });
    }
    for (const tab of GUIDE_TABS) {
      const en = localTab('en', tab);
      expect(en.groups, tab.slug).toEqual(tab.groups);
      for (const s of [en.title, en.intro]) expect(s, tab.slug).not.toMatch(new RegExp(`${HAN.source}|${BAD.source}`));
      expect(localTab('zh-Hant', tab)).toBe(tab);
    }
    expect(tg('en', 'kw.intro', { intro: 'X', n: 3 })).toBe('X (tags: 3)');
  });
});

describe('#關鍵字 連到這個語言的詞彙頁', () => {
  for (const [lang, page] of [['zh-Hant', '/guide/keywords/'], ['en', '/en/guide/keywords/']] as const) {
    it(`${lang}：renderStaticText 與 buildTermPayload 的連結指向 ${page}#CODE`, () => {
      const keywords = keywordsFor(lang);
      const index = buildGlossary(keywords, treeDataFor(lang).nodes);
      const whitelist = Object.keys(keywords);
      const glossary = displayGlossary(keywords);
      const [term, item] = [...index.byTerm].find(([t, it]) => t === Object.keys(glossary)[0] && it)!;
      const html = renderStaticText(`#${term}`, whitelist, glossary, index, lang);
      expect(html).toContain(`href="${page}#${item.anchor}"`);
      const payload = buildTermPayload(index, whitelist, glossary, lang);
      expect(payload[term]!.href).toBe(`${page}#${item.anchor}`);
      for (const p of Object.values(payload)) expect(p.html).not.toMatch(lang === 'en' ? /href="\/guide\// : /href="\/en\//);
    });
  }
});
