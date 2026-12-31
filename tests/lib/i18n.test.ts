import { afterEach, describe, expect, it, vi } from 'vitest';
import { DICT, LAUNCHED_LANGS, isUnlaunchedPath, langOfPath, langPaths, langSwitchLinks, localizedPath, pageVersions, pathWithoutLang, resetInlinedDict, t, translatedLangPaths, uiDictJson, type UiKey } from '../../src/lib/i18n';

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
    expect(translatedLangPaths()).toEqual([{ params: { lang: 'en' } }, { params: { lang: 'fr' } }, { params: { lang: 'ko' } }]);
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
    expect(localizedPath('fr', '/tree/')).toBe('/fr/tree/');
    expect(localizedPath('fr', '/events/')).toBe('/events/');
  });

  it('langOfPath：前綴要是完整的一段（/fr/、/fr），/frx/ 不是法文', () => {
    expect(langOfPath('/fr/tree/')).toBe('fr');
    expect(langOfPath('/fr')).toBe('fr');
    expect(langOfPath('/en/')).toBe('en');
    expect(langOfPath('/frx/')).toBe('zh-Hant');
    expect(langOfPath('/tree/')).toBe('zh-Hant');
  });

  it('法文已上線：/fr/ 可被收錄、出現在 hreflang 與語言切換', () => {
    expect(isUnlaunchedPath('/fr/tree/')).toBe(false);
    expect(pageVersions('/tree/').map(v => v.lang)).toEqual(['zh-Hant', 'en', 'fr', 'ko']);
    expect(langSwitchLinks('/tree/').map(v => v.lang)).toEqual(['en', 'fr', 'ko']);
  });

  it('langPaths：繁中一定有，其他語言只在 LOCALIZED_PAGES 有這頁時才有', () => {
    expect(langPaths('/sim/')).toEqual([{ params: { lang: undefined } }, { params: { lang: 'en' } }, { params: { lang: 'fr' } }, { params: { lang: 'ko' } }]);
    expect(langPaths('/board/')).toEqual([{ params: { lang: undefined } }, { params: { lang: 'en' } }, { params: { lang: 'fr' } }, { params: { lang: 'ko' } }]);
    expect(langPaths('/events/')).toEqual([{ params: { lang: undefined } }]);
  });

  it('英文、法文、韓文已上線：譯文頁不再被排除（sitemap、noindex）', () => {
    expect(LAUNCHED_LANGS).toEqual(['zh-Hant', 'en', 'fr', 'ko']);
    expect(isUnlaunchedPath('/fr/tree/')).toBe(false);
    expect(isUnlaunchedPath('/ko/tree/')).toBe(false);
    expect(isUnlaunchedPath('/en/tree/')).toBe(false);
    expect(isUnlaunchedPath('/en/')).toBe(false);
    expect(isUnlaunchedPath('/tree/')).toBe(false);
  });

  it('還沒上線的語言（`launched` 傳入只有繁中，模擬下一個語言備好但還沒上線）：noindex／不進 sitemap、沒有 hreflang、沒有切換', () => {
    const zhOnly = ['zh-Hant'] as const;
    expect(isUnlaunchedPath('/en/tree/', zhOnly)).toBe(true);
    expect(isUnlaunchedPath('/en/', zhOnly)).toBe(true);
    expect(isUnlaunchedPath('/tree/', zhOnly)).toBe(false);
    // 版本只剩一個 → Base.astro 不輸出 alternate（它要 ≥2）。
    expect(pageVersions('/tree/', zhOnly)).toEqual([{ lang: 'zh-Hant', path: '/tree/' }]);
    expect(langSwitchLinks('/tree/', true, zhOnly)).toEqual([]);
    expect(langSwitchLinks('/events/', true, zhOnly)).toEqual([]);
  });

  it('pageVersions：各已上線語言的版本（hreflang 用），沒有譯文版的頁只有繁中', () => {
    const all = [{ lang: 'zh-Hant', path: '/tree/' }, { lang: 'en', path: '/en/tree/' }, { lang: 'fr', path: '/fr/tree/' }, { lang: 'ko', path: '/ko/tree/' }];
    expect(pageVersions('/tree/')).toEqual(all);
    expect(pageVersions('/en/tree/')).toEqual(all);
    expect(pageVersions('/en/tree')).toEqual(all);
    expect(pageVersions('/ko/tree/')).toEqual(all);
    expect(pageVersions('/fr/tree/')).toEqual(all);
    expect(pageVersions('/')).toEqual([{ lang: 'zh-Hant', path: '/' }, { lang: 'en', path: '/en/' }, { lang: 'fr', path: '/fr/' }, { lang: 'ko', path: '/ko/' }]);
    expect(pageVersions('/en/')).toEqual([{ lang: 'zh-Hant', path: '/' }, { lang: 'en', path: '/en/' }, { lang: 'fr', path: '/fr/' }, { lang: 'ko', path: '/ko/' }]);
    expect(pageVersions('/guide/keywords/')).toEqual([{ lang: 'zh-Hant', path: '/guide/keywords/' }, { lang: 'en', path: '/en/guide/keywords/' }, { lang: 'fr', path: '/fr/guide/keywords/' }, { lang: 'ko', path: '/ko/guide/keywords/' }]);
    expect(pageVersions('/events/')).toEqual([{ lang: 'zh-Hant', path: '/events/' }]);
    expect(pageVersions('/events/rick-lab-2026/')).toEqual([{ lang: 'zh-Hant', path: '/events/rick-lab-2026/' }]);
  });

  it('langSwitchLinks：連同一頁的另一個語言，沒有就連那個語言的首頁；404 一律連首頁', () => {
    expect(langSwitchLinks('/tree/')).toEqual([{ lang: 'en', path: '/en/tree/', samePage: true }, { lang: 'fr', path: '/fr/tree/', samePage: true }, { lang: 'ko', path: '/ko/tree/', samePage: true }]);
    expect(langSwitchLinks('/en/dice/')).toEqual([{ lang: 'zh-Hant', path: '/dice/', samePage: true }, { lang: 'fr', path: '/fr/dice/', samePage: true }, { lang: 'ko', path: '/ko/dice/', samePage: true }]);
    expect(langSwitchLinks('/fr/dice/')).toEqual([{ lang: 'zh-Hant', path: '/dice/', samePage: true }, { lang: 'en', path: '/en/dice/', samePage: true }, { lang: 'ko', path: '/ko/dice/', samePage: true }]);
    expect(langSwitchLinks('/ko/dice/')).toEqual([{ lang: 'zh-Hant', path: '/dice/', samePage: true }, { lang: 'en', path: '/en/dice/', samePage: true }, { lang: 'fr', path: '/fr/dice/', samePage: true }]);
    expect(langSwitchLinks('/events/')).toEqual([{ lang: 'en', path: '/en/', samePage: false }, { lang: 'fr', path: '/fr/', samePage: false }, { lang: 'ko', path: '/ko/', samePage: false }]);
    expect(langSwitchLinks('/events/rick-lab-2026/')).toEqual([{ lang: 'en', path: '/en/', samePage: false }, { lang: 'fr', path: '/fr/', samePage: false }, { lang: 'ko', path: '/ko/', samePage: false }]);
    expect(langSwitchLinks('/en/')).toEqual([{ lang: 'zh-Hant', path: '/', samePage: true }, { lang: 'fr', path: '/fr/', samePage: true }, { lang: 'ko', path: '/ko/', samePage: true }]);
    expect(langSwitchLinks('/')).toEqual([{ lang: 'en', path: '/en/', samePage: true }, { lang: 'fr', path: '/fr/', samePage: true }, { lang: 'ko', path: '/ko/', samePage: true }]);
    expect(langSwitchLinks('/404', false)).toEqual([{ lang: 'en', path: '/en/', samePage: false }, { lang: 'fr', path: '/fr/', samePage: false }, { lang: 'ko', path: '/ko/', samePage: false }]);
    expect(langSwitchLinks('/en/404/', false)).toEqual([{ lang: 'zh-Hant', path: '/', samePage: false }, { lang: 'fr', path: '/fr/', samePage: false }, { lang: 'ko', path: '/ko/', samePage: false }]);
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
    for (const lang of ['en', 'fr', 'ko'] as const) {
      for (const [key, s] of Object.entries(DICT[lang]) as [UiKey, string][]) {
        expect(vars(s), `${lang}: ${key}`).toEqual(vars(DICT['zh-Hant'][key]!));
        expect(s, `${lang}: ${key}`).not.toMatch(/[㐀-鿿＀-￯]|[—–→←]/);
      }
    }
  });
});

describe('瀏覽器端的 t()：讀頁面內嵌的 #ui-dict，不帶譯文字典', () => {
  const page = (json?: string) => ({ getElementById: (id: string) => (id === 'ui-dict' && json !== undefined ? { textContent: json } : null) });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    resetInlinedDict();
  });
  const asBrowser = (json?: string) => {
    vi.stubEnv('SSR', false);
    vi.stubGlobal('document', page(json));
  };

  it('譯文從 #ui-dict 讀，缺的鍵退回繁中；繁中不需要 #ui-dict', () => {
    asBrowser(JSON.stringify({ lang: 'en', dict: { 'nav.tree': 'Inlined Tree' } }));
    expect(t('en', 'nav.tree')).toBe('Inlined Tree');
    expect(t('en', 'nav.dice')).toBe(t('zh-Hant', 'nav.dice'));
    expect(t('zh-Hant', 'nav.tree')).toBe(DICT['zh-Hant']['nav.tree']);
  });

  it('uiDictJson 是 t() 讀得懂的形狀，只帶那個語言', () => {
    const json = uiDictJson('en');
    expect(Object.keys(JSON.parse(json))).toEqual(['lang', 'dict']);
    asBrowser(json);
    expect(t('en', 'nav.tree')).toBe(DICT.en['nav.tree']);
  });

  it('譯文頁沒有 #ui-dict、或內嵌的是別的語言：丟例外，不安靜退回繁中', () => {
    asBrowser();
    expect(() => t('en', 'nav.tree')).toThrow(/#ui-dict/);
    resetInlinedDict();
    asBrowser(uiDictJson('fr'));
    expect(() => t('en', 'nav.tree')).toThrow(/fr/);
  });
});
