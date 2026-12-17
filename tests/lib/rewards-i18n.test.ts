import { describe, expect, it } from 'vitest';
import rewardsRaw from '../../data/rewards.json';
import enRewards from '../../data/locales/en/rewards.json';
import frRewards from '../../data/locales/fr/rewards.json';
import { rewardDisplay } from '../../src/lib/reward-display';
import { modeRewardTotals } from '../../src/lib/rewards';
import { allRewardGrants, localizeRewards, REWARDS_DICT, rewardTextSlots, tw } from '../../src/lib/rewards-i18n';
import type { RewardCatalog } from '../../src/lib/types';

const HAN = /[㐀-鿿]/;
const BAD = /[—–→←<>&]/;
const catalog = rewardsRaw as RewardCatalog;
const en = localizeRewards(catalog, 'en');
const fr = localizeRewards(catalog, 'fr');

describe('REWARDS_DICT', () => {
  it('英文每一鍵：佔位符跟繁中一樣、沒有漢字、破折號、箭頭；字典值是純文字', () => {
    const holes = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort();
    for (const [key, v] of Object.entries(REWARDS_DICT.en)) {
      expect(holes(v), key).toEqual(holes(REWARDS_DICT['zh-Hant'][key as keyof typeof REWARDS_DICT['zh-Hant']]));
      expect(v, key).not.toMatch(HAN);
      expect(v, key).not.toMatch(BAD);
    }
    expect(tw('en', 'dayTotal', { n: '1,200' })).toBe('Day total: 1,200 points');
    expect(tw('zh-Hant', 'dayTotal', { n: '1,200' })).toBe('當日合計 1,200 點');
  });
});

describe('localizeRewards（真實資料）', () => {
  it('繁中原樣回傳', () => {
    expect(localizeRewards(catalog, 'zh-Hant')).toBe(catalog);
  });
  it('英文：每一筆可翻的字都有譯文，套完沒有漢字', () => {
    const slots = rewardTextSlots(en);
    const leftovers = slots.flatMap(s => Object.entries(s.fields).filter(([, v]) => HAN.test(v)).map(([f, v]) => `${s.id}.${f}: ${v}`));
    expect(leftovers).toEqual([]);
    for (const g of allRewardGrants(en)) expect(rewardDisplay(g, 'en').label, JSON.stringify(g)).not.toMatch(HAN);
    const alts = Object.values(en.repeatable!.sections.find(s => s.id === 'arena-streak')!.tierImages!).map(i => i.alt);
    expect(alts).toContain('3-win streak piggy bank');
    // 「達成合作最高擊殺數」兩筆用客戶端 newbie_quest_desc_27 的官方文字（法文同一個鍵）。
    const names = enRewards as Record<string, { name?: string }>;
    expect(names['journey-7day-task-31']?.name).toBe('Reach a New Co-op Kill Record');
    expect(names['hunt-event-task-76']?.name).toBe(names['journey-7day-task-31']?.name);
  });
  it('法文：獎勵資料每一欄都有譯文，重複任務使用官方文字', () => {
    const leftovers = rewardTextSlots(fr).flatMap(s => Object.entries(s.fields)
      .filter(([, value]) => HAN.test(value)).map(([field]) => `${s.id}.${field}`));
    expect(leftovers).toEqual([]);
    for (const grant of allRewardGrants(fr)) expect(rewardDisplay(grant, 'fr').label).not.toMatch(HAN);
    const names = frRewards as Record<string, { name?: string }>;
    expect(names['journey-7day-task-31']?.name).toBe("Établir un nouveau record d'éliminations en coop");
    expect(names['hunt-event-task-76']?.name).toBe(names['journey-7day-task-31']?.name);
    const alts = Object.values(fr.repeatable!.sections.find(s => s.id === 'arena-streak')!.tierImages!).map(image => image.alt);
    expect(alts).toContain("Tirelire pour 3 victoires d'affilée");
  });
  it('只換字：數量、門檻、id、圖、合計的分組都不變', () => {
    const strip = (c: RewardCatalog) => JSON.stringify(c, (k, v) => (['name', 'label', 'title', 'metricLabel', 'note', 'requirementLabel', 'alt'].includes(k) ? undefined : v));
    expect(strip(en)).toBe(strip(catalog));
    for (const [i, mode] of catalog.modes.entries()) {
      const keys = (m: typeof mode) => { const t = modeRewardTotals(m); return [...t.currency, ...t.collectible].map(e => `${e.key}×${e.amount}`); };
      expect(keys(en.modes[i]!)).toEqual(keys(mode));
    }
  });
  it('譯文的鍵不含中文：可翻的 id 與收藏品 itemId 都是 ASCII（繁中文案一改，用中文當鍵的譯文就對不上）', () => {
    const keys = rewardTextSlots(catalog).map(slot => slot.id);
    expect(keys.length).toBeGreaterThan(0);
    expect(keys.filter(k => !/^[\x21-\x7e]+$/.test(k))).toEqual([]);
    expect(Object.keys(enRewards).filter(k => !/^[\x21-\x7e]+$/.test(k))).toEqual([]);
  });
  it('任務的 id 是主表列號：同一個模式裡繁中同名的任務，英文也同名（重匯時插一列造成錯位會在這裡紅）', () => {
    // 客戶端本來就給了兩種英文的那一個（7 日旅程第 1 天與第 7 天是不同的任務文字）。
    const officialPairs = new Set(['journey-7day:解鎖骰子節點']);
    const lists = [
      ...catalog.modes.flatMap(m => (m.kind === 'threshold' && m.taskDays ? [[m.id, m.taskDays.flatMap(d => d.tasks)] as const] : [])),
      ['daily', catalog.repeatable!.dailyTasks.tasks] as const,
    ];
    const names = enRewards as Record<string, { name?: string }>;
    for (const [mode, tasks] of lists) {
      const seen = new Map<string, Set<string>>();
      for (const t of tasks) {
        if (!seen.has(t.name)) seen.set(t.name, new Set());
        seen.get(t.name)!.add(names[t.id]?.name ?? '');
      }
      for (const [zh, ens] of seen) if (!officialPairs.has(`${mode}:${zh}`)) expect([...ens], `${mode} ${zh}`).toHaveLength(1);
    }
  });
  it('每日任務八個名字都不同，上一條抓不到錯位：逐個釘住（客戶端 DailyQuestTable 的英文）', () => {
    const names = enRewards as Record<string, { name?: string }>;
    const got = Object.fromEntries(catalog.repeatable!.dailyTasks.tasks.map(t => [t.name, names[t.id]?.name]));
    expect(got).toEqual({
      '登入': 'Login', '進行合作': 'Play Co-op Mode', '合成骰子': 'Merge Dice', '擊殺一般怪物': 'Defeat Normal Monsters',
      '擊殺首領怪物': 'Defeat Bosses', '狩獵SP魔像': 'SP Golem Hunt', '使用表情符號': 'Use Emotes', '進行競技場': 'Play Arena',
    });
  });
});
