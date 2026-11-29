import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';

/**
 * 金色只留給骰子樹畫布的選取與前置鏈，介面不用。
 *
 * 這條把「哪些檔還提到 `--gold`」鎖成一份名單，而且是**完全相等**：
 *  - 有人在名單外的檔案裡用了金色 → 多一個，紅。
 *  - 把某一頁的金色清完了 → 少一個，也紅，逼著把它從名單拿掉。名單只會越來越短。
 * 註解裡提到 `--gold` 也算數（掃的是整個檔的文字），清規則時連講金色的註解一起改。
 *
 * `components.css` 是共用元件的檔，整個檔放行等於每個共用元件都能用金色，所以另外有一條
 * 把它鎖在首頁縮圖亮著的那條前置鏈：那是畫布的縮影，跟畫布同一個顏色。
 */
const ALLOWED = [
  // 定義，以及畫布與匯出圖讀它的地方：留到最後。
  'src/styles/tokens.css',
  'src/lib/canvas/theme.ts',
  'src/scripts/board-export.ts',
  // 首頁縮圖裡亮著的前置鏈（畫布的縮影）。只准下面那條測試列的兩條規則用。
  'src/styles/components.css',
  // 各頁自己的金色，跟著那一頁的改版清；清掉一個就從這裡刪一行。
  'src/styles/detail.css',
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

  it('components.css 裡的金色只在首頁縮圖亮著的那條前置鏈（兩條規則）', () => {
    // 先拿掉註解再掃：規則前面的註解會被當成選擇器的一部分。
    const css = readFileSync('src/styles/components.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const rules = [...css.matchAll(/([^{}@;]+)\{([^{}]*)\}/g)];
    expect(rules.length, '規則掃不到幾條，正則壞了（正向控制）').toBeGreaterThan(80);
    const gold = rules.filter(m => m[2]!.includes('--gold')).map(m => m[1]!.trim());
    expect(gold.sort()).toEqual(['.ht-lit', '.ht-nodes > .ht-on']);
  });
});
