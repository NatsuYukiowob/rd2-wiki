import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { localizeKeywords, localizeTree, pruneUnusedAliases, type TreeLocale } from '../../src/lib/localize-tree';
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
  it('每個譯文語言的每顆骰子都有比全名短的畫布標籤（全名會跟圖示重疊）', () => {
    const dice = readTree().nodes.filter(n => n.type === 'dice').map(n => n.id);
    expect(dice.length).toBeGreaterThan(0);
    for (const [lang, files] of Object.entries(readLocales('data/locales'))) {
      const nodes = files.nodes as Record<string, { name?: string; label?: string }>;
      const bad = dice.filter(id => nodes[id]?.name !== undefined && !(nodes[id]!.label && nodes[id]!.label!.length < nodes[id]!.name!.length));
      expect(bad, lang).toEqual([]);
    }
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
  it('鍵換成譯名、解釋的 #{CODE} 換成譯名；代碼與官方色不變', () => {
    const out = localizeKeywords(kw, { FROZEN: { name: 'Freeze', desc: 'Stops' }, POISON: { name: 'Poison', desc: 'DoT, stacks with #{FROZEN}' } });
    expect(Object.keys(out).filter(k => !('aliasOf' in out[k]!)).sort()).toEqual(['Freeze', 'Poison']);
    expect(out['Poison']).toEqual({ code: 'POISON', color: '#0f0', desc: 'DoT, stacks with #Freeze' });
  });
  it('有譯名的詞：繁中詞與它的別名都留成指向譯名的別名（退回繁中的描述裡 #冰凍、#凍結 查得到，沒有鏈狀別名）', () => {
    const out = localizeKeywords(kw, { FROZEN: { name: 'Freeze', desc: 'Stops' }, POISON: { name: 'Poison', desc: 'DoT' } });
    expect(out['冰凍']).toEqual({ aliasOf: 'Freeze' });
    expect(out['凍結']).toEqual({ aliasOf: 'Freeze' });
    expect(out['中毒']).toEqual({ aliasOf: 'Poison' });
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
    const entries = Object.keys(out).filter(k => !('aliasOf' in out[k]!));
    expect(entries.filter(k => /[㐀-鿿]/.test(k))).toEqual([]);
    expect(entries.length).toBe(Object.values(real).filter(r => !('aliasOf' in r)).length);
    // 每個繁中詞（本尊與別名）都還查得到，而且只差一跳就到本尊（規則 8(b) 禁鏈狀別名）。
    for (const zh of Object.keys(real)) {
      const rec = out[zh];
      expect(rec, zh).toBeDefined();
      if (rec && 'aliasOf' in rec) expect('aliasOf' in out[rec.aliasOf]!, zh).toBe(false);
    }
  });
});

describe('pruneUnusedAliases', () => {
  const kw = { Freeze: { code: 'FROZEN', color: '#00f', desc: 'Stops' }, 冰凍: { aliasOf: 'Freeze' }, 凍結: { aliasOf: 'Freeze' } } as Record<string, GlossaryRecord>;
  const payload = { Freeze: 1, 冰凍: 2, 凍結: 3 };
  it('本尊全留；別名只留被引用到的', () => {
    expect(pruneUnusedAliases(payload, kw, ['Inflicts #Freeze'])).toEqual({ Freeze: 1 });
    expect(pruneUnusedAliases(payload, kw, ['Inflicts #Freeze', '造成 #凍結'])).toEqual({ Freeze: 1, 凍結: 3 });
  });
});
