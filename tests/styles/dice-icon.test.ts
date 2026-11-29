import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { DICE_CARD_ICON_PX } from '../../src/lib/dice-icon';

// `DICE_CARD_ICON_PX` 是 dice.css 那個 3rem 方框的第二份寫法（理由見該常數的說明）。
// 兩份各自漂移時畫面不會壞、也不會有任何既有測試說話——`<img width/height>` 只在 CSS
// 生效前那一瞬間被用到，事後量什麼都是對的。所以直接讀 CSS 比對。
describe('DICE_CARD_ICON_PX', () => {
  it('跟 dice.css 的 .dice-card header img 方框是同一個數字', () => {
    const css = readFileSync('src/styles/dice.css', 'utf8');
    const rule = css.match(/\.dice-card header img \{[^}]*\}/);
    expect(rule, 'dice.css 找不到 .dice-card header img 這條規則').not.toBeNull();
    const width = rule![0].match(/width:\s*([\d.]+)rem/);
    const height = rule![0].match(/height:\s*([\d.]+)rem/);
    expect(width, '那條規則沒有寫死 width（版面尺寸改用別的方式決定的話，這個常數就不該存在）').not.toBeNull();
    expect(height).not.toBeNull();
    // rem 換 px 走 base.css 的預設 16——站台沒有改 html 的字級（改了這裡要跟著改）。
    expect(Number(width![1]) * 16).toBe(DICE_CARD_ICON_PX);
    expect(Number(height![1]) * 16).toBe(DICE_CARD_ICON_PX);
    // contain 是這個常數成立的前提：改成 cover／fill 之後，長寬比就又有人讀了。
    expect(rule![0]).toMatch(/object-fit:\s*contain/);
  });
});

// `:has()` 不支援的瀏覽器走 dice.css 的 `@supports not (selector(:has(*)))` 退化路徑。
// Chromium 永遠不會進那個區塊，E2E 量不到，所以直接讀 CSS 守兩件事。
describe('dice.css 沒有 :has() 時的退化路徑', () => {
  const css = readFileSync('src/styles/dice.css', 'utf8');

  it('退化區塊排在 .stat-modes 本體之後，否則「收掉分頁列」會被後面同具體度的 display: flex 蓋回去', () => {
    const fallback = css.indexOf('@supports not (selector(:has(*)))');
    const body = css.search(/^\.stat-modes \{/m);
    expect(fallback, '找不到退化區塊').toBeGreaterThan(-1);
    expect(body, '找不到 .stat-modes 本體').toBeGreaterThan(-1);
    expect(fallback, '退化區塊在 .stat-modes 本體之前').toBeGreaterThan(body);
    expect(css.slice(fallback, css.indexOf('\n}\n', fallback)), '退化區塊沒有收掉 .stat-modes').toMatch(/\.stat-modes \{ display: none; \}/);
  });

  it('含 :has() 的選擇器不跟別的選擇器寫在同一條規則：整份清單會一起失效', () => {
    // 選擇器清單裡有一個不認得的，瀏覽器丟掉的是整條規則。
    // 先拿掉註解：規則前面有註解時，註解裡的 `/` 會讓下面的選擇器比對整條跳過
    // （dice.css 幾乎每條規則前面都有註解）。
    const bare = css.replace(/\/\*[\s\S]*?\*\//g, '');
    const selectors = [...bare.matchAll(/([^{}@;]+)\{/g)].map(m => m[1]!.trim()).filter(Boolean);
    expect(selectors.length, '一條選擇器都沒掃到，正則過期了').toBeGreaterThan(50);
    expect(selectors.some(sel => sel.includes(':has(')), '掃到的選擇器裡沒有 :has()').toBe(true);
    const mixed = selectors.filter(sel => {
      const parts = sel.split(',').map(x => x.trim());
      return parts.length > 1 && parts.some(x => x.includes(':has(')) && parts.some(x => !x.includes(':has('));
    });
    expect(mixed).toEqual([]);
  });
});
