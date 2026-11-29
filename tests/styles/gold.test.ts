import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';

/**
 * 金色只留給骰子樹畫布的選取與前置鏈，介面不用。
 *
 * 這條把「哪些檔還提到 `--gold`」鎖成一份名單，而且是**完全相等**：
 *  - 有人在名單外的檔案裡用了金色 → 多一個，紅。
 *  - 把某一頁的金色清完了 → 少一個，也紅，逼著把它從名單拿掉。名單只會越來越短。
 * 註解裡提到 `--gold` 也算數（掃的是整個檔的文字），清規則時連講金色的註解一起改。
 */
const ALLOWED = [
  // 定義，以及畫布與匯出圖讀它的地方：留到最後。
  'src/styles/tokens.css',
  'src/lib/canvas/theme.ts',
  'src/scripts/board-export.ts',
  // 各頁自己的金色，跟著那一頁的改版清；清掉一個就從這裡刪一行。
  'src/styles/dice.css',
  'src/styles/detail.css',
  'src/styles/battle.css',
  'src/styles/events.css',
  'src/styles/rewards.css',
  'src/styles/board.css',
  'src/pages/tree.astro',
  'src/pages/sim.astro',
  'src/components/ModeSwitch.astro',
];

describe('金色的使用範圍', () => {
  it('--gold 只出現在名單上的檔案', () => {
    const found = (readdirSync('src', { recursive: true }) as string[])
      .map(f => `src/${f.replaceAll('\\', '/')}`)
      .filter(f => /\.(css|astro|ts)$/.test(f) && readFileSync(f, 'utf8').includes('--gold'));
    expect(found.sort()).toEqual([...ALLOWED].sort());
  });
});
