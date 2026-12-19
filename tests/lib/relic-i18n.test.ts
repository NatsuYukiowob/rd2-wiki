import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { localizeRecords } from '../../src/lib/battle-i18n';
import { RELIC_DICT, goodsLabel, tr, unitLabel } from '../../src/lib/relic-i18n';
import { relicEffectRange, relicUnit } from '../../src/lib/relic';
import { keywordsFor } from '../../src/lib/tree-data';
import type { Relic, RelicCrystal, Seasons } from '../../src/lib/types';

const HAN = /[㐀-鿿]/;
const read = <T>(f: string) => JSON.parse(readFileSync(f, 'utf8')) as T;
const en = keywordsFor('en');

describe('RELIC_DICT', () => {
  it('英文每一鍵：佔位符跟繁中一樣、沒有漢字、破折號、箭頭；字典值是純文字', () => {
    const zh = RELIC_DICT['zh-Hant'];
    const holes = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort();
    for (const [key, v] of Object.entries(RELIC_DICT.en)) {
      expect(holes(v!), key).toEqual(holes(zh[key as keyof typeof zh]!));
      expect(v, key).not.toMatch(HAN);
      expect(v, key).not.toMatch(/[—–→←<>&]/);
    }
  });
  it('韓文：英文有的鍵都有；佔位符跟繁中一樣、沒有漢字、全形標點、破折號、箭頭、HTML 字元', () => {
    const zh = RELIC_DICT['zh-Hant'] as Record<string, string>;
    const ko = RELIC_DICT.ko as Record<string, string>;
    expect(Object.keys(RELIC_DICT.en).filter(k => !(k in ko))).toEqual([]);
    const holes = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort();
    for (const [key, v] of Object.entries(ko)) {
      expect(holes(v), key).toEqual(holes(zh[key]!));
      expect(v, key).not.toMatch(HAN);
      expect(v, key).not.toMatch(/[\u3000-\u303F\uFF00-\uFFEF]/);
      expect(v, key).not.toMatch(/[—–―→←<>&]/);
    }
  });
  it('單位：繁中原樣、英文換寫法（次／個／隻 不印、秒＝s）；不認得的單位原樣', () => {
    expect(['%', '秒', '次', '倍'].map(u => unitLabel(u, 'zh-Hant'))).toEqual(['%', '秒', '次', '倍']);
    expect(['%', '秒', '次', '個', '倍', '隻', ''].map(u => unitLabel(u, 'en'))).toEqual(['%', 's', '', '', 'x', '', '']);
    expect(goodsLabel('crystal', 'en')).toBe('Rift Crystal');
    expect(goodsLabel('crystal', 'zh-Hant')).toBe('裂縫結晶');
  });
  it('資料裡出現的每一種單位都有英文寫法（新單位會印出漢字）', () => {
    for (const r of read<Relic[]>('data/relics.json')) {
      r.values.forEach((_, k) => expect(unitLabel(relicUnit(r.effect, k), 'en'), `${r.id} {${k}}`).not.toMatch(HAN));
    }
  });
});

describe('RELIC_DICT（韓文的單位與範圍符號）', () => {
  it('資料裡出現的每一種單位都有韓文寫法；範圍符號是 ~', () => {
    for (const r of read<Relic[]>('data/relics.json')) {
      r.values.forEach((_, k) => expect(unitLabel(relicUnit(r.effect, k), 'ko'), `${r.id} {${k}}`).not.toMatch(HAN));
    }
    expect(tr('ko', 'rangeSep')).toBe('~');
    expect(goodsLabel('crystal', 'ko')).toBe('균열 결정');
  });
});

describe('神器／通行證／賽季的譯文（真實資料）', () => {
  const rz = read<Relic[]>('data/relics.json');
  const re = localizeRecords('relics', rz, ['name', 'effect', 'valueLabels'], 'en', en);
  const cz = read<RelicCrystal>('data/relic-crystal.json').pass;
  const ce = localizeRecords('relic-crystal', cz, ['mission'], 'en', en);
  const sz = read<Seasons>('data/seasons.json').eras;
  const se = localizeRecords('seasons', sz, ['name'], 'en', en);

  it('套完沒有漢字；效果代入範圍後沒有留下 {k}；#{CODE} 換成英文詞彙表裡的 #譯名', () => {
    for (const r of re) {
      for (const s of [r.name, relicEffectRange(r, tr('en', 'rangeSep')), ...(r.valueLabels ?? [])]) expect(s, r.id).not.toMatch(HAN);
      expect(relicEffectRange(r), r.id).not.toMatch(/\{\d+\}/);
    }
    for (const p of ce) expect(p.mission, p.id).not.toMatch(HAN);
    for (const e of se) expect(e.name, e.id).not.toMatch(HAN);
    const tagged = re.filter(r => r.effect.includes('#'));
    expect(tagged.length).toBeGreaterThan(0);
    for (const r of tagged) {
      expect(r.effect, r.id).not.toContain('#{');
      expect(Object.keys(en).some(term => r.effect.includes(`#${term}`)), r.effect).toBe(true);
    }
  });
  it('英文跟繁中的數字一致（佔位不比；「1」不比，英文常寫成 a／the）', () => {
    const nums = (s: string) => (s.replace(/\{\d+\}/g, '').replaceAll(',', '').match(/\d+(?:\.\d+)?/g) ?? []).filter(n => n !== '1').sort();
    rz.forEach((z, i) => expect(nums(re[i]!.effect), `${z.id}: ${re[i]!.effect}`).toEqual(nums(z.effect)));
    cz.forEach((z, i) => expect(nums(ce[i]!.mission), `${z.id}: ${ce[i]!.mission}`).toEqual(nums(z.mission)));
    sz.forEach((z, i) => expect(nums(se[i]!.name), z.id).toEqual(nums(z.name)));
  });
  it('數值與欄位以外的東西不動（values、icon、獎勵）', () => {
    expect(re.map(r => r.values)).toEqual(rz.map(r => r.values));
    expect(re.map(r => r.icon)).toEqual(rz.map(r => r.icon));
    expect(ce.map(p => [p.free, p.paid])).toEqual(cz.map(p => [p.free, p.paid]));
  });
  it('字串陣列（valueLabels）長度跟繁中不一樣時留繁中', () => {
    const one = rz.find(r => r.valueLabels)!;
    const fake = [{ ...one, valueLabels: ['甲', '乙', '丙'] }];
    expect(localizeRecords('relics', fake, ['valueLabels'], 'en', en)[0]!.valueLabels).toEqual(['甲', '乙', '丙']);
  });
});
