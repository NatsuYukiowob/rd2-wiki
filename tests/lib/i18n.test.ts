import { describe, expect, it } from 'vitest';
import { parseHTML } from 'linkedom';
import { localizedPath, translate } from '../../src/lib/i18n/core';
import { localizeTree } from '../../src/lib/i18n/dom';

const catalog = {
  '骰子樹': 'Arbre des dés',
  '火骰子': 'Dé de feu',
  '核心': 'Noyaux',
  '金幣': 'Pièces d’or',
  '第 {0} 槽，{1} {2} 骰點': 'Emplacement {0}, {1}, {2} points',
  '搜尋': 'Rechercher',
};

describe('French presentation boundary', () => {
  it('preserves canonical Chinese and retains numbers in translated dynamic messages', () => {
    const source = '第 3 槽，火骰子 7 骰點';
    expect(translate(source, 'zh-Hant', catalog)).toBe(source);
    expect(translate(source, 'fr', catalog)).toBe('Emplacement 3, Dé de feu, 7 points');
    expect(translate('核心 42 ＋ 金幣 12,300', 'fr', catalog)).toBe('Noyaux 42 ＋ Pièces d’or 12,300');
  });

  it('localizes pages idempotently without changing asset, API or external URLs', () => {
    expect(localizedPath('/tree/?node=1001#detail', 'fr')).toBe('/fr/tree/?node=1001#detail');
    expect(localizedPath('/fr/tree/?node=1001', 'fr')).toBe('/fr/tree/?node=1001');
    expect(localizedPath('/fr/tree/?node=1001', 'zh-Hant')).toBe('/tree/?node=1001');
    for (const url of ['/assets/sprite.webp', '/currency/core.png', '/events/board.webp', '/rewards/example.webp?download=1', '/api/hits', 'https://example.com/tree/', '//example.com/tree/', '#BURN']) {
      expect(localizedPath(url, 'fr')).toBe(url);
    }
  });

  it('translates visible DOM without corrupting canonical keys, inline payloads, or code', () => {
    const { document } = parseHTML('<html><body><a href="/tree/?q=火骰子" data-term="火骰子" title="搜尋">火骰子</a><script type="application/json">{"name":"火骰子"}</script><code>火骰子</code><span translate="no">火骰子</span></body></html>');
    localizeTree(document.body, 'fr', catalog);
    const link = document.querySelector('a')!;
    expect(link.textContent).toBe('Dé de feu');
    expect(link.getAttribute('title')).toBe('Rechercher');
    expect(link.getAttribute('data-term')).toBe('火骰子');
    expect(link.getAttribute('href')).toBe('/fr/tree/?q=火骰子');
    expect(document.querySelector('script')!.textContent).toBe('{"name":"火骰子"}');
    expect(document.querySelector('code')!.textContent).toBe('火骰子');
    expect(document.querySelector('[translate="no"]')!.textContent).toBe('火骰子');
  });

  it('treats translations as text rather than executable markup', () => {
    const { document } = parseHTML('<html><body><p>搜尋</p></body></html>');
    localizeTree(document.body, 'fr', { '搜尋': '<img src=x onerror=alert(1)>' });
    expect(document.querySelector('img')).toBeNull();
    expect(document.querySelector('p')!.textContent).toBe('<img src=x onerror=alert(1)>');
  });
});
