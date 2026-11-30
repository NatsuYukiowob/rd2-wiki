import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';

/**
 * 金色只留給骰子樹畫布的選取與前置鏈，介面不用。
 *
 * 這條把「哪些檔還提到 `--gold`」鎖成一份名單，而且是**完全相等**：
 *  - 有人在名單外的檔案裡用了金色 → 多一個，紅。
 *  - 名單上的檔案不再提到它 → 少一個，也紅，逼著把它從名單拿掉。各頁自己的金色已經清完，名單不該再變長。
 * 註解裡提到 `--gold` 也算數（掃的是整個檔的文字），清規則時連講金色的註解一起改。
 *
 * `components.css` 是共用元件的檔，整個檔放行等於每個共用元件都能用金色，所以另外有一條
 * 把它鎖在首頁縮圖亮著的那條前置鏈：那是畫布的縮影，跟畫布同一個顏色。
 */
const ALLOWED = [
  // 定義，以及畫布與匯出圖讀它的地方：留到最後。
  'src/styles/tokens.css',
  'src/lib/canvas/theme.ts',
  // 首頁縮圖裡亮著的前置鏈（畫布的縮影）。只准下面那條測試列的兩條規則用。
  'src/styles/components.css',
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

  // `/sim` 匯出圖是 canvas 畫的，顏色走 theme 物件而不是 `var(--gold)`，上面那條名單掃不到它。
  // 完整版裡的金線是 painter 畫的前置鏈（畫布的金色，留著）；匯出腳本自己畫的字不用金色。
  it('/sim 匯出圖自己畫的標題、分支小標與等級字不用金色', () => {
    const src = readFileSync('src/scripts/sim-export-image.ts', 'utf8');
    expect(src, '匯出腳本沒有用到 theme.fg，正則或檔名過期了（正向控制）').toMatch(/theme\.fg\b/);
    expect(src).not.toMatch(/theme\.gold\b/);
  });
});
