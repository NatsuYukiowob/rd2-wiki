import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { BOARD_DICT, tb } from '../../src/lib/board-i18n';
import { deriveTable, type StatParams } from '../../src/lib/dice-calc';
import { localizeStatParams } from '../../src/lib/dice-i18n';
import { namedEffects, type NamedEffect, type OffgameFile } from '../../src/lib/offgame';
import { cardModel } from '../../src/lib/board-card';
import { appliedEffects, bonusCardModel, detailLines, levelSource, type AppliedEffect } from '../../src/lib/offgame-calc';
import { treeDataFor } from '../../src/lib/tree-data';
import { branchOfId } from '../../src/lib/taxonomy';
import type { DiceStatsTable } from '../../src/lib/types';

// 漢字與全形標點（「：」「，」「（」）。英文頁印出任何一個都是漏翻。
const CJK = /[㐀-鿿！-｠　-〿]/;

const zh = BOARD_DICT['zh-Hant'] as Record<string, string>;
const en = BOARD_DICT.en as Record<string, string>;
const ko = BOARD_DICT.ko as Record<string, string>;
const holes = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort();

describe('/board 執行期字典', () => {
  it('英文每個鍵都有、佔位跟繁中一樣、沒有中文與破折號／箭頭', () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(zh).sort());
    for (const [k, v] of Object.entries(en)) {
      expect(holes(v), k).toEqual(holes(zh[k]!));
      expect(v, k).not.toMatch(CJK);
      expect(v, k).not.toMatch(/[—–→←]/);
    }
  });

  it('韓文每個鍵都有、佔位跟繁中一樣、沒有漢字、全形標點與破折號／箭頭', () => {
    expect(Object.keys(ko).sort()).toEqual(Object.keys(zh).sort());
    for (const [k, v] of Object.entries(ko)) {
      expect(holes(v), k).toEqual(holes(zh[k]!));
      expect(v, k).not.toMatch(CJK);
      expect(v, k).not.toMatch(/[—–→←]/);
    }
  });

  it('齒輪二階角標：英文是三個不同的大寫字母（官方齒輪名的首字）', () => {
    const glyphs = (['reinforce', 'power', 'speed'] as const).map(g => tb('en', `gear.${g}.glyph`));
    expect(glyphs).toEqual(['E', 'P', 'S']);
    for (const g of ['reinforce', 'power', 'speed'] as const) {
      expect(tb('en', `gear.${g}.word`).startsWith(tb('en', `gear.${g}.glyph`))).toBe(true);
    }
  });
});

// ---- 數值卡片與明細：每顆骰子、全滿，英文頁不印中文，數字跟繁中頁一樣 ----

const nodesZh = JSON.parse(readFileSync('data/nodes.json', 'utf8')) as
  Record<string, { name: string; type: string; gameId: string; description: string }>;
const statsTable = JSON.parse(readFileSync('data/dice-stats.json', 'utf8')) as DiceStatsTable;
const offgameFile = JSON.parse(readFileSync('data/offgame-effects.json', 'utf8')) as OffgameFile;
const enTemplates = JSON.parse(readFileSync('data/locales/en/offgame-effects.json', 'utf8')) as Record<string, { template: string }>;
const derived = deriveTable(statsTable);
const enNodes = Object.fromEntries(treeDataFor('en').nodes.map(n => [n.id, { name: n.name, description: n.description }]));
const zhEffects = namedEffects(offgameFile, nodesZh);
const enEffects = namedEffects(offgameFile, enNodes, enTemplates);
const diceIds = Object.keys(nodesZh).filter(id => nodesZh[id]!.type === '骰子').sort();

const paramsFor = (id: string, lang: 'zh-Hant' | 'en'): StatParams[] => {
  const gameId = nodesZh[id]!.gameId;
  return localizeStatParams(derived[gameId]!, statsTable[gameId]!.stats, lang);
};
const maxed = (id: string, effects: Record<string, NamedEffect>): AppliedEffect[] =>
  appliedEffects(id, branchOfId(id), effects, levelSource('max', null));
const SP_MAX = 15;

describe('/board 數值卡片與明細（英文）', () => {
  it('每顆骰子、1／7 骰點、Lv.1／滿級、全滿：卡片與明細沒有中文', () => {
    for (const id of diceIds) {
      const name = enNodes[id]!.name;
      const p = paramsFor(id, 'en');
      const a = maxed(id, enEffects);
      for (const pips of [1, 7]) {
        for (const lv of [1, SP_MAX]) {
          const c = bonusCardModel(name, pips, lv, p, a, undefined, 'en');
          expect(c.title, id).not.toMatch(CJK);
          for (const r of c.rows) expect(`${r.label} ${r.value} ${r.bonus ?? ''}`, `${id} ${r.label}`).not.toMatch(CJK);
          const d = detailLines(p, pips, lv, a, 'en');
          for (const line of [...d.offgame, ...d.mechanic]) expect(line, id).not.toMatch(CJK);
        }
      }
    }
  });

  it('數字跟繁中頁一樣：同一格的加成括號、明細行數逐項相等', () => {
    for (const id of diceIds) {
      const zp = paramsFor(id, 'zh-Hant');
      const ep = paramsFor(id, 'en');
      const za = maxed(id, zhEffects);
      const ea = maxed(id, enEffects);
      expect(ea.map(x => x.id), id).toEqual(za.map(x => x.id));
      const zc = bonusCardModel('x', 7, SP_MAX, zp, za);
      const ec = bonusCardModel('x', 7, SP_MAX, ep, ea, undefined, 'en');
      expect(ec.rows.map(r => r.bonus), id).toEqual(zc.rows.map(r => r.bonus));
      const zd = detailLines(zp, 7, SP_MAX, za);
      const ed = detailLines(ep, 7, SP_MAX, ea, 'en');
      // 明細以「target＋名稱＋列名」分組：英文名稱必須切出跟繁中同一組（不同節點譯成同名會併成一行）。
      expect([ed.offgame.length, ed.mechanic.length], id).toEqual([zd.offgame.length, zd.mechanic.length]);
    }
  });

  it('「不含」且沒有盤面加成：英文的 bonusCardModel 跟 cardModel 逐字相同（同繁中頁的不變量）', () => {
    for (const id of diceIds) {
      const p = paramsFor(id, 'en');
      const old = cardModel(enNodes[id]!.name, 3, 5, p, 'en');
      const now = bonusCardModel(enNodes[id]!.name, 3, 5, p, [], undefined, 'en');
      expect({ title: now.title, rows: now.rows.map(r => ({ label: r.label, value: r.value })) }, id).toEqual(old);
    }
  });

  it('繁中頁的參數原樣：localizeStatParams 繁中不加 shown、不換單位', () => {
    for (const id of diceIds) {
      const gameId = nodesZh[id]!.gameId;
      expect(paramsFor(id, 'zh-Hant'), id).toEqual(derived[gameId]);
    }
  });

  it('列名對不上、待實測：丟例外而不是安靜地印出中文', () => {
    const gameId = nodesZh[diceIds[0]!]!.gameId;
    const stats = statsTable[gameId]!.stats;
    const p = derived[gameId]!;
    expect(() => localizeStatParams(p.slice(1), stats, 'en')).toThrow(/列/);
    expect(() => localizeStatParams([...p].reverse(), stats, 'en')).toThrow(/dice-stats 是/);
    const pending: StatParams[] = [{ kind: 'pending', label: stats[0]!.label, base: '1' }];
    expect(() => localizeStatParams(pending, stats.slice(0, 1), 'en')).toThrow(/待實測/);
  });
});
