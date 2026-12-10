import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { localizeKeywords, localizeTree, type TreeLocale } from '../../src/lib/localize-tree';
import { applyTreeNames, encodeTreeNames } from '../../src/lib/tree-wire';
import type { GlossaryRecord } from '../../src/lib/types';
import { readTree } from '../helpers/read-tree';
import { readLocales } from '../../tools/lib/locales';

const keywords: Record<string, GlossaryRecord> = JSON.parse(readFileSync('data/keywords.json', 'utf8'));
const en = readLocales('data/locales')['en']!;
const locale: TreeLocale = { nodes: en.nodes as TreeLocale['nodes'], keywords: en.keywords as TreeLocale['keywords'] };
const HAN = /[㐀-鿿]/;

describe('localizeTree', () => {
  it('現有英文譯文：玩家看得到的字全部換掉、沒有缺譯，計算欄位一個都不動', () => {
    const zh = readTree();
    const before = JSON.stringify(zh);
    const { data, missing } = localizeTree(zh, keywords, locale);
    expect(missing).toEqual([]);
    expect(JSON.stringify(zh), '不可改動傳入的那份').toBe(before);
    for (const n of data.nodes) {
      for (const v of [n.name, n.label, n.description, n.awakening ?? '', n.unlockNote ?? '', ...n.keywords]) {
        expect(HAN.test(v), `${n.id}: ${v}`).toBe(false);
      }
    }
    for (const [term, g] of Object.entries(data.meta.glossary)) expect(HAN.test(term + g.desc), term).toBe(false);
    const strip = (o: unknown) => JSON.stringify(o, (k, v) =>
      ['name', 'label', 'description', 'awakening', 'unlockNote', 'keywords', 'glossary'].includes(k) ? undefined : v);
    expect(strip(data)).toBe(strip(zh));
  });

  it('骰子的畫布標籤去掉 " Dice"，詳情與搜尋用全名', () => {
    const fire = localizeTree(readTree(), keywords, locale).data.nodes.find(n => n.id === '1001')!;
    expect(fire.name).toBe('Fire Dice');
    expect(fire.label).toBe('Fire');
  });

  it('#{CODE} 換成 #譯名，關鍵字與詞彙表用譯名當鍵', () => {
    const { data } = localizeTree(readTree(), keywords, locale);
    const thorn = data.nodes.find(n => n.id === '1002')!;
    expect(thorn.description).toContain('#Thorn');
    expect(thorn.keywords).toContain('Thorn');
    expect(data.meta.glossary['Thorn']?.desc).toBeTruthy();
  });

  it('缺譯：退回繁中（含 #繁中詞 查得到解釋），並列進 missing', () => {
    const zh = readTree();
    const { ['1002']: _n, ...nodes } = locale.nodes;
    const { THORN: _k, ...kws } = locale.keywords;
    const { data, missing } = localizeTree(zh, keywords, { nodes, keywords: kws });
    const thorn = data.nodes.find(n => n.id === '1002')!;
    const zhThorn = zh.nodes.find(n => n.id === '1002')!;
    expect(thorn.name).toBe(zhThorn.name);
    expect(thorn.label).toBe(zhThorn.label);
    expect(thorn.description).toBe(zhThorn.description);
    for (const k of thorn.keywords) expect(data.meta.glossary[k], k).toBeDefined();
    expect(missing).toEqual(expect.arrayContaining(['1002.name', '1002.description', '1002.awakening', '#THORN.name']));
  });

  it('缺譯而繁中描述用的是別名（#播種 → 果實）：別名仍查得到解釋（合成樣本）', () => {
    const zh = readTree();
    const node = zh.nodes.find(n => n.id === '1001')!;
    node.description += ' #播種';
    const seed = keywords['果實'] as { color: string; desc: string };
    zh.meta.glossary['播種'] = { color: seed.color, desc: seed.desc };
    const { ['1001']: _n, ...nodes } = locale.nodes;
    const { data } = localizeTree(zh, keywords, { nodes, keywords: locale.keywords });
    const fire = data.nodes.find(n => n.id === '1001')!;
    expect(fire.keywords).toContain('播種');
    expect(data.meta.glossary['播種']?.desc).toBe(seed.desc);
  });

  it('譯文引用不存在的 code 直接丟錯（validate 規則 35 會先擋，這是建置期的最後一道）', () => {
    const nodes = { ...locale.nodes, '1001': { ...locale.nodes['1001'], description: 'x #{NOPE}' } };
    expect(() => localizeTree(readTree(), keywords, { ...locale, nodes })).toThrow(/NOPE/);
  });
});

describe('名稱層（TreeNamesWire）', () => {
  it('encode → apply 回到同一份名稱、標籤、關鍵字、取得條件', () => {
    const { data } = localizeTree(readTree(), keywords, locale);
    const target = readTree();
    applyTreeNames(target, encodeTreeNames(data));
    for (const [a, b] of target.nodes.map((n, i) => [n, data.nodes[i]!] as const)) {
      expect([a.name, a.label, a.keywords, a.unlockNote]).toEqual([b.name, b.label, b.keywords, b.unlockNote]);
    }
  });
});

describe('localizeKeywords', () => {
  const kw = {
    冰凍: { code: 'FROZEN', color: '#00f', desc: '停住' },
    凍結: { aliasOf: '冰凍' },
    中毒: { code: 'POISON', color: '#0f0', desc: '持續傷害，可疊 #冰凍' },
  } as Record<string, GlossaryRecord>;
  it('鍵換成譯名、解釋的 #{CODE} 換成譯名；代碼與官方色不變；有譯名的詞不留繁中別名', () => {
    const out = localizeKeywords(kw, { FROZEN: { name: 'Freeze', desc: 'Stops' }, POISON: { name: 'Poison', desc: 'DoT, stacks with #{FROZEN}' } });
    expect(Object.keys(out).sort()).toEqual(['Freeze', 'Poison']);
    expect(out['Poison']).toEqual({ code: 'POISON', color: '#0f0', desc: 'DoT, stacks with #Freeze' });
  });
  it('缺譯的詞沿用繁中詞與解釋，連同它的別名', () => {
    const out = localizeKeywords(kw, { POISON: { name: 'Poison', desc: 'DoT, stacks with #{FROZEN}' } });
    expect(out['冰凍']).toEqual(kw['冰凍']);
    expect(out['凍結']).toEqual({ aliasOf: '冰凍' });
    expect((out['Poison'] as { desc: string }).desc).toBe('DoT, stacks with #冰凍');
  });
  it('真實資料：英文詞彙表的鍵沒有漢字，條數跟繁中本尊一樣', () => {
    const real = JSON.parse(readFileSync('data/keywords.json', 'utf8')) as Record<string, GlossaryRecord>;
    const loc = JSON.parse(readFileSync('data/locales/en/keywords.json', 'utf8')) as Record<string, { name?: string; desc?: string }>;
    const out = localizeKeywords(real, loc);
    expect(Object.keys(out).filter(k => /[㐀-鿿]/.test(k))).toEqual([]);
    expect(Object.keys(out).length).toBe(Object.values(real).filter(r => !('aliasOf' in r)).length);
  });
});
