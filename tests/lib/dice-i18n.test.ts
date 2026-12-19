import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { DICE_DICT, statLabel, statNote, statText, td } from '../../src/lib/dice-i18n';
import { STAT_MODES, levelStep } from '../../src/lib/dice-stats';
import type { DiceStatsTable } from '../../src/lib/types';

const table = JSON.parse(readFileSync('data/dice-stats.json', 'utf8')) as DiceStatsTable;
const stats = Object.values(table).flatMap(e => e.stats);
const HAN = /[㐀-鿿]/;
const FIELDS = ['base', 'dice7', 'lv15', 'lv15dice7', 'diceGrowth', 'spGrowth'] as const;

describe('statText：數值文字換字', () => {
  it('dice-stats.json 的每一個值（含局內升級的增減）都認得，換完沒有漢字、破折號、箭頭', () => {
    const values = new Set<string>();
    for (const s of stats) {
      for (const f of FIELDS) if (s[f] !== undefined) values.add(s[f]!);
      for (const m of STAT_MODES) { const up = levelStep(s, m.key); if (up) values.add(up); }
    }
    expect(values.size).toBeGreaterThan(100);
    for (const v of values) {
      for (const lang of ['en', 'fr'] as const) {
        const out = statText(v, lang);
        expect(out, `${lang}: ${v}`).not.toMatch(HAN);
        expect(out, `${lang}: ${v}`).not.toMatch(/[—–→←]/);
      }
    }
  });

  it('繁中原樣回傳', () => {
    for (const s of stats) for (const f of FIELDS) if (s[f] !== undefined) expect(statText(s[f]!, 'zh-Hant')).toBe(s[f]);
  });

  it('各種形狀', () => {
    expect(statText('150', 'en')).toBe('150');
    expect(statText('1,200%', 'en')).toBe('1,200%');
    expect(statText('0.143 秒/次', 'en')).toBe('0.143 s/hit');
    expect(statText('1.5倍', 'en')).toBe('1.5×');
    expect(statText('每提升1骰點：+60%', 'en')).toBe('Per +1 dot: +60%');
    expect(statText('每強化1級：+0.5s', 'en')).toBe('Per +1 Power-Up level: +0.5s');
    expect(statText('前方', 'en')).toBe('Front');
  });

  it('法文數值、目標與成長遵循 les mêmes formes que les données du jeu', () => {
    expect(statText('每提升1骰點：+60%', 'fr')).toBe('À chaque point supplémentaire : +60 %');
    expect(statText('0.143 秒/次', 'fr')).toBe('0.143 s/coup');
    expect(statText('前方', 'fr')).toBe('Devant');
    expect(statText('1,200%', 'fr')).toBe('1,200 %');
    expect(() => statText('每秒回復 3', 'fr')).toThrow(/不認得的數值格式/);
  });
  it('沒見過的形狀丟例外（不會安靜地印出中文）', () => {
    expect(() => statText('每秒回復 3', 'en')).toThrow(/不認得的數值格式/);
    expect(() => statText('3 個', 'en')).toThrow(/不認得的數值格式/);
  });
});

describe('statLabel：數值名稱', () => {
  it('每一項都有英文名，沒有漢字；繁中照舊', () => {
    for (const s of stats) {
      expect(statLabel(s, 'en'), `${s.label} (${s.key})`).not.toMatch(HAN);
      expect(statLabel(s, 'zh-Hant')).toBe(s.label);
    }
  });
  it('沒有 key 時退回繁中', () => {
    expect(statLabel({ label: '攻擊力', base: '1' }, 'en')).toBe('攻擊力');
  });
});

describe('statNote：備註', () => {
  it('每一則備註都有英文，沒有漢字；繁中照舊；沒有 note 的骰子回 undefined', () => {
    for (const [gid, e] of Object.entries(table)) {
      if (e.note === undefined) { expect(statNote(gid, e, 'en')).toBeUndefined(); continue; }
      expect(statNote(gid, e, 'en'), gid).not.toMatch(HAN);
      expect(statNote(gid, e, 'zh-Hant')).toBe(e.note);
    }
  });
});

describe('DICE_DICT', () => {
  it('英文鍵佔位符跟繁中一致，沒有漢字、破折號、箭頭', () => {
    const zh = DICE_DICT['zh-Hant'] as Record<string, string>;
    for (const [k, v] of Object.entries(DICE_DICT.en)) {
      const ph = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort();
      expect(ph(v!), k).toEqual(ph(zh[k]!));
      expect(v, k).not.toMatch(HAN);
      expect(v, k).not.toMatch(/[—–→←]/);
    }
  });
  it('缺鍵退回繁中', () => {
    expect(td('en', 'title')).toBe('Dice Codex');
  });
});
