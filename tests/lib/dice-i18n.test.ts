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

  it('韓文：dice-stats.json 的每一個值（含局內升級的增減）都認得，換完沒有漢字、全形標點、破折號、箭頭', () => {
    const values = new Set<string>();
    for (const s of stats) {
      for (const f of FIELDS) if (s[f] !== undefined) values.add(s[f]!);
      for (const m of STAT_MODES) { const up = levelStep(s, m.key); if (up) values.add(up); }
    }
    expect(values.size).toBeGreaterThan(100);
    for (const v of values) {
      const out = statText(v, 'ko');
      expect(out, v).not.toMatch(HAN);
      expect(out, v).not.toMatch(/[\u3000-\u303F\uFF00-\uFFEF]/);
      expect(out, v).not.toMatch(/[—–―→←]/);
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

  it('各種形狀（韓文：數字與單位之間不空格，時間與倍數照客戶端）', () => {
    expect(statText('150', 'ko')).toBe('150');
    expect(statText('1,200%', 'ko')).toBe('1,200%');
    expect(statText('2s', 'ko')).toBe('2초');
    expect(statText('0.143 秒/次', 'ko')).toBe('0.143초/회');
    expect(statText('1.5倍', 'ko')).toBe('1.5배');
    expect(statText('10 SP', 'ko')).toBe('10 SP');
    expect(statText('15 傷害/層', 'ko')).toBe('15 대미지/중첩');
    expect(statText('每提升1骰點：+60%', 'ko')).toBe('눈금 1 증가당 +60%');
    expect(statText('每強化1級：+0.5s', 'ko')).toBe('파워업 1레벨당 +0.5초');
    expect(statText('每提升1骰點：-0.025s', 'ko')).toBe('눈금 1 증가당 -0.025초');
    expect(statText('前方', 'ko')).toBe('앞');
    expect(statText('—', 'ko')).toBe('없음');
    expect(() => statText('每秒回復 3', 'ko')).toThrow(/不認得的數值格式/);
  });

  it('Les valeurs, cibles et progressions utilisent les termes français du jeu', () => {
    expect(statText('每提升1骰點：+60%', 'fr')).toBe('À chaque point supplémentaire : +60 %');
    expect(statText('0.143 秒/次', 'fr')).toBe('0.143 s/coup');
    expect(statText('前方', 'fr')).toBe('Premier');
    expect(statText('1,200%', 'fr')).toBe('1,200 %');
    expect(statText('2s', 'fr')).toBe('2 s');
    expect(statText('1.5倍', 'fr')).toBe('1.5x');
    expect(statText('15 傷害/層', 'fr')).toBe('15 dégâts/cumul');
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
  it('每一項都有韓文名，沒有漢字', () => {
    for (const s of stats) expect(statLabel(s, 'ko'), `${s.label} (${s.key})`).not.toMatch(HAN);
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

describe('statNote：備註（韓文）', () => {
  it('每一則備註都有韓文，沒有漢字；沒有 note 的骰子回 undefined', () => {
    for (const [gid, e] of Object.entries(table)) {
      if (e.note === undefined) { expect(statNote(gid, e, 'ko')).toBeUndefined(); continue; }
      expect(statNote(gid, e, 'ko'), gid).not.toMatch(HAN);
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
  it('韓文：英文有的鍵都有；佔位符跟繁中一致，沒有漢字、全形標點、破折號、箭頭', () => {
    const zh = DICE_DICT['zh-Hant'] as Record<string, string>;
    const ko = DICE_DICT.ko as Record<string, string>;
    expect(Object.keys(DICE_DICT.en).filter(k => !(k in ko))).toEqual([]);
    const ph = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort();
    for (const [k, v] of Object.entries(ko)) {
      expect(ph(v), k).toEqual(ph(zh[k]!));
      expect(v, k).not.toMatch(HAN);
      expect(v, k).not.toMatch(/[\u3000-\u303F\uFF00-\uFFEF]/);
      expect(v, k).not.toMatch(/[—–―→←]/);
    }
    expect(td('ko', 'termSearch', { term: 'X' })).toBe('다이스 트리에서 #X 검색');
  });
  it('缺鍵退回繁中', () => {
    expect(td('en', 'title')).toBe('Dice Codex');
  });
});
