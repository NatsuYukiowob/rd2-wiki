import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { isFixed } from '../../src/lib/dice-stats';
import type { DiceStatsTable } from '../../src/lib/types';

// data/dice-stats.json 的黃金樣本。規則 23 守的是「表與正本對不對得上」與「每一筆的形狀」，
// 守不到的是「這份表是不是從官方分頁完整落地的」——它的來源是一份 xlsx，重新產生時漏掉幾列
// 完全不會有任何規則說話（規則 23(a) 只看骰子有沒有 entry，不看 entry 裡少了幾項）。
const table = JSON.parse(readFileSync('data/dice-stats.json', 'utf8')) as DiceStatsTable;

describe('data/dice-stats.json', () => {
  it('47 顆骰子，每顆至少有攻擊力、攻擊速度、目標三項', () => {
    expect(Object.keys(table)).toHaveLength(47);   // 1.1.6 扭曲骰子 D409 +1、1.2.1 無限冶煉骰子 D308 +1、1.2.4 大恐慌骰子 D410 +1
    for (const [gameId, entry] of Object.entries(table)) {
      expect(entry.stats.map(s => s.label).slice(0, 3), gameId).toEqual(['攻擊力', '攻擊速度', '目標']);
    }
  });

  // 官方「骰子強化數據」分頁是 97 列（1.0.3），每一列在這裡就是一個帶四個檔位的項目；1.1.0 的太陽骰子取自客戶端表，多 2 項。
  // 1.1.2（2026-09-18）拿掉 D102 審判骰子的攻擊速度（客戶端 AttackInterval 是 0，拳擊不是一般子彈）。
  // 這個數字是那張分頁完整落地的唯一證據——少一列的症狀是「那一項在切檔時不會變」，
  // 而那跟「它本來就是固定值」在畫面上一模一樣。
  // 1.1.2 的齒輪二階骰子（D209）取自客戶端表，多 5 項（攻擊力、攻擊速度與三項齒輪能力值）；
  // 同一輪把 1.1.0 時只寫了 base 的 30 項專屬能力值依客戶端成長參數補成四檔（Yuki 2026-09-18）。
  // 1.1.4 的極限骰子（D307）取自客戶端表，多 3 項（攻擊力、攻擊速度、每疊加傷害增加量）。
  // 1.1.6 的扭曲骰子（D409）取自客戶端表，多 4 項（攻擊力、攻擊速度、扭曲疊加上限、扭曲持續時間）。
  // 1.2.0 審判骰子改成子彈型（攻擊速度回來、原本的補充量改成「最大補充量」四檔＋固定的「拳擊最大補充量」），多 1 項；
  // 狙擊骰子攻擊週期換成攻擊速度，項數不變。
  // 1.2.1 的無限冶煉骰子（D308）取自客戶端表，多 3 項（攻擊力、攻擊速度、每等級傷害增益量）。
  // 1.2.4 的大恐慌骰子（D410）取自客戶端表，多 5 項（攻擊力、攻擊速度、暈眩時間、恐慌區域範圍、發動區域所需攻擊次數）。
  it('帶四個檔位的項目正好 149 個＝官方強化分頁 97 列＋太陽骰子 2 項－審判骰子攻擊速度＋齒輪二階骰子 5 項＋補齊的 30 項＋極限骰子 3 項＋扭曲骰子 4 項＋1.2.0 審判骰子攻擊速度＋無限冶煉骰子 3 項＋大恐慌骰子 5 項', () => {
    const scaling = Object.values(table).flatMap(e => e.stats).filter(s => s.dice7 !== undefined);
    expect(scaling).toHaveLength(149);
  });

  // 官方表自己空著的格子照原文寫成「待實測」。刻意逐格釘住而不是只數個數：上游哪天補了值，
  // 或哪天又多空一格，這條就會紅，有人會回頭看一眼。
  // ⚠️ 不用 CI 警告來做這件事——validate 的黃金樣本斷言 warnings 必須為零，一條永遠不會消失
  // 的警告會讓那個基線失效（每支 PR 都帶著它，久了就沒人看警告了）。
  // 2026-09-02（PR #61）：原本唯一的兩格（D208 原子旋轉速度的 Lv.15 兩檔）依 1.0.3 客戶端
  // 解包表補上了值（7s／4.6s，成長在骰點軸），清單現在是空的。釘子留著——上游再空一格就會紅。
  it('目前沒有任何一格是官方未填值的「待實測」（D208 的兩格已於 PR #61 補上）', () => {
    const pending: string[] = [];
    for (const [gameId, entry] of Object.entries(table)) {
      for (const s of entry.stats) {
        for (const [k, v] of Object.entries(s)) {
          if (v === '待實測') pending.push(`${gameId}/${s.label}/${k}`);
        }
      }
    }
    expect(pending.sort()).toEqual([]);
  });

  // 官方「骰子基本能力值」分頁的備註欄混了兩種東西，**不可以整欄照抄**：6 條在解釋遊戲機制
  // （為什麼這顆的攻擊速度或目標是「—」），1 條是資料表作者自己的校訂記錄
  // （`D401` 吞噬骰子的「原始目標文本：範圍前」——官方原文寫「範圍前」，那一欄被正規化成
  // 「範圍內」，和 nodes.json 的「擊殺範圍內怪物時」一致）。校訂記錄是給維護者看的，
  // 印在卡片上對玩家沒有意義，只會像個錯字。
  it('備註只收解釋機制的那 10 條，不收資料表自己的校訂記錄', () => {
    const noted = Object.entries(table).filter(([, e]) => e.note !== undefined);
    // D008 太陽骰子的備註是登場條件（3 骰點火骰子 3 個以上時超越），來源是 1.1.0 客戶端的
    // `Local_Appearance`，性質同機制說明。
    // D209 齒輪二階骰子同理（1.1.2 客戶端 `MythicTranscendTable` 的超越條件＋召喚時的齒輪種類）。
    // D307 極限骰子同理（1.1.4 客戶端 `MythicTranscendTable` 的超越條件：連擊骰子 111 連擊）。
    // D308 無限冶煉骰子同理（1.2.1 客戶端 `MythicTranscendTable` 的超越條件：藥水疊加的骰子 15 個以上）。
    // D410 大恐慌骰子同理（1.2.4 客戶端 `MythicTranscendTable` 的超越條件：2 骰點恐懼骰子 5 個）。
    expect(noted.map(([g]) => g).sort()).toEqual(['D005', 'D008', 'D102', 'D104', 'D201', 'D208', 'D209', 'D307', 'D308', 'D410']);
    for (const [gameId, e] of noted) {
      expect(e.note, `${gameId} 的備註看起來是校訂記錄不是機制說明`).not.toMatch(/^原始.*文本/);
    }
  });

  // isFixed() 兩條路各自要有真實樣本，否則哪天判斷寫壞了，測試裡的假資料還是綠的。
  it('固定項目與會成長的項目都真實存在（含「四檔全等」那一種）', () => {
    const all = Object.values(table).flatMap(e => e.stats);
    expect(all.filter(isFixed).length).toBeGreaterThan(0);
    expect(all.filter(s => !isFixed(s)).length).toBeGreaterThan(0);
    // 破滅骰子的攻擊力：官方寫「骰點不變」＋「無變化」，四檔全等但表裡真的有這一列。
    // （原本的樣本是陰陽骰子，1.1.2 起它的攻擊力會成長了。）
    const flat = table['D408']!.stats.find(s => s.label === '攻擊力')!;
    expect(flat.dice7).toBeDefined();
    expect(isFixed(flat)).toBe(true);
  });
});
