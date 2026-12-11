import { describe, expect, it } from 'vitest';
import { DICT, isUnlaunchedPath, langOfPath, langPaths, localizedPath, pathWithoutLang, t, translatedLangPaths, type UiKey } from '../../src/lib/i18n';

const vars = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort();

describe('i18n', () => {
  it('語言由網址前綴決定', () => {
    expect(langOfPath('/en/tree/')).toBe('en');
    expect(langOfPath('/en')).toBe('en');
    expect(langOfPath('/tree/')).toBe('zh-Hant');
    expect(langOfPath('/entry/')).toBe('zh-Hant');
    expect(pathWithoutLang('/en/tree/')).toBe('/tree/');
    expect(pathWithoutLang('/tree/')).toBe('/tree/');
  });

  it('translatedLangPaths：每個譯文語言一條，不含繁中', () => {
    expect(translatedLangPaths()).toEqual([{ params: { lang: 'en' } }]);
  });
  it('有譯文版的頁才加前綴，沒有的連繁中版', () => {
    expect(localizedPath('en', '/tree/')).toBe('/en/tree/');
    expect(localizedPath('en', '/tree/?node=1001')).toBe('/en/tree/?node=1001');
    expect(localizedPath('en', '/sim/')).toBe('/en/sim/');
    expect(localizedPath('en', '/board/')).toBe('/en/board/');
    expect(localizedPath('en', '/')).toBe('/en/');
    expect(localizedPath('en', '/about/')).toBe('/en/about/');
    expect(localizedPath('en', '/events/')).toBe('/events/');
    // 譯文版 404 建置後被搬成 /en/404.html，/en/404/ 不存在，不准連過去。
    expect(localizedPath('en', '/404/')).toBe('/404/');
    expect(localizedPath('zh-Hant', '/tree/')).toBe('/tree/');
  });

  it('langPaths：繁中一定有，其他語言只在 LOCALIZED_PAGES 有這頁時才有', () => {
    expect(langPaths('/sim/')).toEqual([{ params: { lang: undefined } }, { params: { lang: 'en' } }]);
    expect(langPaths('/board/')).toEqual([{ params: { lang: undefined } }, { params: { lang: 'en' } }]);
    expect(langPaths('/events/')).toEqual([{ params: { lang: undefined } }]);
  });

  it('還沒上線的語言頁排除（sitemap、noindex）', () => {
    expect(isUnlaunchedPath('/en/tree/')).toBe(true);
    expect(isUnlaunchedPath('/tree/')).toBe(false);
  });

  it('代入變數；缺譯的鍵退回繁中', () => {
    expect(t('en', 'tree.filterCount', { n: 3 })).toBe('Matching nodes: 3');
    expect(t('zh-Hant', 'tree.filterCount', { n: 3 })).toBe('符合 3 個節點');
    const en = DICT.en as Record<string, string>;
    const saved = en['cost.free'];
    delete en['cost.free'];
    try {
      expect(t('en', 'cost.free')).toBe('免費');
    } finally {
      en['cost.free'] = saved!;
    }
  });

  it('譯文的佔位符跟繁中一致，沒有漢字、破折號與箭頭', () => {
    for (const [key, s] of Object.entries(DICT.en) as [UiKey, string][]) {
      expect(vars(s), key).toEqual(vars(DICT['zh-Hant'][key]!));
      expect(s, key).not.toMatch(/[㐀-鿿＀-￯]|[—–→←]/);
    }
  });
});
