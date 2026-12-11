import { describe, expect, it } from 'vitest';
import { PAGES_DICT, tp } from '../../src/lib/pages-i18n';

const HAN = /[㐀-鿿]/;
const BAD = /[—–→←<>&]/;

describe('PAGES_DICT（首頁、/guide、/about、404）', () => {
  const zh = PAGES_DICT['zh-Hant'];
  const en = PAGES_DICT.en;
  it('英文每一鍵都有（這幾頁全部手寫英文，不退回繁中）', () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(zh).sort());
  });
  it('英文：佔位符跟繁中一樣、沒有漢字、破折號、箭頭；字典值是純文字', () => {
    const holes = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort();
    for (const [key, v] of Object.entries(en)) {
      expect(holes(v!), key).toEqual(holes(zh[key as keyof typeof zh]!));
      expect(v, key).not.toMatch(HAN);
      expect(v, key).not.toMatch(BAD);
    }
  });
  it('只給譯文頁用的鍵，繁中是空字串（繁中頁不會印出來）', () => {
    expect(tp('zh-Hant', 'zhOnly')).toBe('');
    expect(tp('zh-Hant', 'home.changelogZh')).toBe('');
    expect(tp('en', 'guide.tacticCount', { n: 64 })).toBe('Tactics: 64');
  });
});
