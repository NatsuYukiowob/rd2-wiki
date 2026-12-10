import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { BATTLE_DICT, localizeRecords, tb } from '../../src/lib/battle-i18n';
import { keywordsFor } from '../../src/lib/tree-data';
import type { Boss, RiftShopEffect, Tactic } from '../../src/lib/types';

const HAN = /[㐀-鿿]/;
const read = <T>(f: string) => JSON.parse(readFileSync(f, 'utf8')) as T;

describe('BATTLE_DICT', () => {
  it('英文每一鍵：佔位符跟繁中一樣、沒有漢字、破折號、箭頭', () => {
    const zh = BATTLE_DICT['zh-Hant'];
    for (const [key, v] of Object.entries(BATTLE_DICT.en)) {
      const holes = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort();
      expect(holes(v!), key).toEqual(holes(zh[key as keyof typeof zh]!));
      expect(v, key).not.toMatch(HAN);
      expect(v, key).not.toMatch(/[—–→←]/);
    }
  });
  it('缺鍵退回繁中、代入變數', () => {
    expect(tb('en', 'tactic.options', { n: 3 })).toBe('View 3 options');
    expect(tb('zh-Hant', 'tactic.options', { n: 3 })).toBe('查看 3 個選項');
  });
});

describe('localizeRecords', () => {
  const en = keywordsFor('en');
  it('繁中回傳同樣的內容', () => {
    const boss = read<Boss[]>('data/boss.json');
    expect(localizeRecords('boss', boss, ['name', 'effect'], 'zh-Hant', keywordsFor('zh-Hant'))).toEqual(boss);
  });
  it('真實資料：三份譯文套完沒有漢字；#{CODE} 換成英文詞彙表裡的 #譯名；非文字欄（stage、grade、kind）不動', () => {
    const tactics = localizeRecords('tactics', read<Tactic[]>('data/tactics.json'), ['name', 'versus', 'coop'], 'en', en);
    const options = tactics.flatMap(t => localizeRecords('tactics', t.options ?? [], ['name', 'text'], 'en', en));
    const boss = localizeRecords('boss', read<Boss[]>('data/boss.json'), ['name', 'effect'], 'en', en);
    const rift = localizeRecords('rift-shop', read<RiftShopEffect[]>('data/rift-shop.json'), ['name', 'effect'], 'en', en);
    for (const t of tactics) for (const s of [t.name, t.versus, t.coop]) if (s) expect(s, t.id).not.toMatch(HAN);
    for (const o of options) for (const s of [o.name, o.text]) expect(s, o.id).not.toMatch(HAN);
    for (const r of [...boss, ...rift]) for (const s of [r.name, r.effect]) expect(s, r.id).not.toMatch(HAN);
    const snake = boss.find(b => b.id === '1')!;
    const term = snake.effect.match(/#(.+)$/)![1]!;
    expect(en[term]).toBeDefined();
    expect(snake.kind).toBe('首領');
    expect(rift.map(r => r.grade)).toEqual(read<RiftShopEffect[]>('data/rift-shop.json').map(r => r.grade));
    expect(tactics.map(t => t.stage)).toEqual(read<Tactic[]>('data/tactics.json').map(t => t.stage));
  });
  it('沒有譯文的 id 留繁中', () => {
    const fake = [{ id: 'nope', name: '繁中', effect: '效果' }];
    expect(localizeRecords('boss', fake, ['name', 'effect'], 'en', en)).toEqual(fake);
  });
});
