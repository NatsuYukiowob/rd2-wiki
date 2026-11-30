import { test, expect, type Page } from './fixtures';

/**
 * 骰桌 PR ③（2026-09-23）：/board 換成共用元件。
 * 這一頁的舊樣式幾乎全是 id 選擇器（具體度 (1,x,x)），共用 class 只有 (0,1,0)——舊宣告沒刪乾淨的話
 * 新樣式**安靜地不生效**，而 board.spec 照樣全綠（它們驗行為與尺寸，不驗長相）。
 * 這個檔驗的就是「共用元件真的接上了」。
 */

/** 把 CSS 變數解成 computed 的顏色字串（跟 getComputedStyle 比對用）。 */
async function tokenColor(page: Page, name: string): Promise<string> {
  return page.evaluate(n => {
    const i = document.createElement('i');
    i.style.color = `var(${n})`;
    document.body.appendChild(i);
    const c = getComputedStyle(i).color;
    i.remove();
    return c;
  }, name);
}

test('BL1. /board 頁首是 .page-head、小標是 .sec-title；頁首左緣與骰盤左緣在同一條線上', { tag: '@mobile' }, async ({ page }) => {
  await page.goto('/board');
  await expect(page.locator('h1.page-head')).toHaveCount(1);
  // 三個 .board-h2：隊友的隊伍（預設 hidden）、我的隊伍、骰盤。明細面板的標題是 .detail-h，不算。
  const h2 = await page.locator('.board-h2').count();
  // 先釘住總數：兩邊都是 0（小標整個被刪掉）時「全部掛上」照樣成立。
  expect(h2, '.board-h2 的數量').toBe(3);
  expect(await page.locator('.board-h2.sec-title').count(), '.board-h2 沒有全部掛上 .sec-title').toBe(h2);

  const left = (sel: string) => page.locator(sel).first().evaluate(el => el.getBoundingClientRect().left);
  const [h1, lede, grid] = [await left('h1'), await left('.lede'), await left('#board-grid')];
  expect(Math.abs(h1 - lede), '標題與說明的左緣不一致').toBeLessThanOrEqual(0.5);
  expect(Math.abs(h1 - grid), `頁首左緣 ${h1} 與骰盤左緣 ${grid} 不在同一條對齊軸上`).toBeLessThanOrEqual(1);
});

test('BL2. 工具列：分享圖是主按鈕、其餘是次按鈕；8px 圓角、沒有厚度；開著的切換鈕底色亮一階', { tag: '@mobile' }, async ({ page }) => {
  await page.goto('/board');
  const look = (sel: string) => page.locator(sel).evaluate(el => {
    const s = getComputedStyle(el);
    return { img: s.backgroundImage, bg: s.backgroundColor, color: s.color, radius: s.borderTopLeftRadius, shadow: s.boxShadow, border: s.borderTopColor };
  });
  const pri = await look('#board-export');
  expect(pri.img, '主按鈕還有漸層').toBe('none');
  // 主按鈕跟次按鈕同一個底，差別只在框：主按鈕的框是最亮的 --fg（決策：不要整塊白底）。
  expect(pri.bg, '主按鈕的底不是 --surface-2').toBe(await tokenColor(page, '--surface-2'));
  expect(pri.color, '主按鈕字色不是 --fg').toBe(await tokenColor(page, '--fg'));
  expect(pri.border, '主按鈕的框不是 --fg').toBe(await tokenColor(page, '--fg'));
  expect(pri.radius).toBe('8px');
  expect(pri.shadow, '主按鈕有影子，石墨的按鈕是平的').toBe('none');
  for (const id of ['#board-clear', '#board-hide-pips']) {
    const alt = await look(id);
    expect(alt.img, `${id} 還有漸層`).toBe('none');
    expect(alt.bg, `${id} 的底不是 --surface-2`).toBe(await tokenColor(page, '--surface-2'));
    expect(alt.color, `${id} 字色`).toBe(await tokenColor(page, '--fg'));
    expect(alt.border, `${id} 的框跟主按鈕一樣亮，分不出哪顆是主按鈕`).not.toBe(pri.border);
    expect(alt.radius).toBe('8px');
    expect(alt.shadow, `${id} 有影子`).toBe('none');
  }

  // 「隱藏星數」開著＝底與框各亮一階（選中狀態，跟篩選鈕同一組）；沒有金色。
  // 兩半都要驗：只有底色那一階（1.15）的話，開著跟滑過去（brightness 1.1）幾乎分不出來。
  await page.locator('#board-hide-pips').click();
  await expect(page.locator('#board-hide-pips')).toHaveAttribute('aria-pressed', 'true');
  const on = await page.locator('#board-hide-pips').evaluate(el => {
    const s = getComputedStyle(el); return { bg: s.backgroundColor, border: s.borderTopColor, color: s.color };
  });
  expect(on.bg, '隱藏星數開著時底色不是 --surface-3').toBe(await tokenColor(page, '--surface-3'));
  expect(on.border, '隱藏星數開著時框沒有跟著亮一階').toBe(await tokenColor(page, '--muted'));
  expect(on.color).toBe(await tokenColor(page, '--fg'));
});

test('BL2b. 按住時整顆按鈕縮放', async ({ page, isMobile }) => {
  test.skip(isMobile, '滑鼠量法');
  await page.goto('/board');
  const btn = page.locator('#board-clear');
  await btn.scrollIntoViewIfNeeded(); // 理由同 BL2
  const box = (await btn.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(150);
  const t = await btn.evaluate(el => getComputedStyle(el).transform);
  await page.mouse.move(0, 0);
  await page.mouse.up();
  const m = t === 'none' ? [1] : t.match(/matrix\(([^)]+)\)/)![1]!.split(',').map(Number);
  expect(m[0], `按住時沒有縮放（${t}）`).toBeLessThan(1);
});

test('BL3. 三列切換鈕是 .seg：凹槽容器、選中＝底色亮一階、切換不改寬度；沒有存檔的「我的 /sim」無回饋；高對比下選中分得出來', { tag: '@mobile' }, async ({ page, isMobile }) => {
  await page.goto('/board');
  const muted = await tokenColor(page, '--muted');
  await expect(page.locator('#board-coop-mode .seg, #offgame-mode .seg, #partner-offgame-mode .seg')).toHaveCount(3);
  const radius = await page.locator('#offgame-mode .seg').evaluate(el => getComputedStyle(el).borderTopLeftRadius);
  expect(radius).toBe('8px');
  expect(await page.locator('#offgame-mode .seg').evaluate(el => getComputedStyle(el).boxShadow), '.seg 有影子').toBe('none');

  const border = (sel: string) => page.locator(sel).evaluate(el => getComputedStyle(el).borderTopColor);
  // 選中靠底色，不靠框：兩顆的框都是透明（寬度才不跳），選中那顆底是 --surface-3、字是 --fg。
  expect(await border('#board-coop-mode button[data-coop="off"]'), '選中的框應該是透明').toBe('rgba(0, 0, 0, 0)');
  const pressed = await page.locator('#board-coop-mode button[data-coop="off"]').evaluate(el => {
    const s = getComputedStyle(el); return { bg: s.backgroundColor, color: s.color };
  });
  expect(pressed.bg, '選中的底不是 --surface-3').toBe(await tokenColor(page, '--surface-3'));
  expect(pressed.color, '選中的字不是 --fg').toBe(await tokenColor(page, '--fg'));
  expect(await border('#board-coop-mode button[data-coop="on"]'), '沒選中的框應該是透明').toBe('rgba(0, 0, 0, 0)');

  const width = (sel: string) => page.locator(sel).evaluate(el => el.getBoundingClientRect().width);
  const before = [await width('#board-coop-mode'), await width('#offgame-mode')];
  await page.locator('#board-coop-mode button[data-coop="on"]').click();
  await expect(page.locator('#board-coop-mode button[data-coop="on"]')).toHaveAttribute('aria-pressed', 'true');
  const after = [await width('#board-coop-mode'), await width('#offgame-mode')];
  expect(Math.abs(after[0]! - before[0]!), '模式切換改變了寬度').toBeLessThanOrEqual(0.5);
  expect(Math.abs(after[1]! - before[1]!), '局外加成列的寬度跟著模式變了').toBeLessThanOrEqual(0.5);

  // 這個 context 是乾淨的，沒有 /sim 存檔 ⇒「我的 /sim」是 aria-disabled。
  const sim = page.locator('#offgame-mode button[data-mode="sim"]');
  await expect(sim).toHaveAttribute('aria-disabled', 'true');
  expect(await sim.evaluate(el => getComputedStyle(el).color), '沒有存檔的「我的 /sim」不是 --muted').toBe(muted);
  // 光驗 --muted 不夠：沒選中的鈕本來就是 --muted，停用的必須跟「可以按、只是沒選」的鄰居長得不一樣
  // （觸控沒有游標也沒有 hover，外觀是唯一的線索）。
  const look = (sel: string) => page.locator(sel).evaluate(el => {
    const s = getComputedStyle(el);
    return `${s.color}|${s.opacity}`;
  });
  expect(await look('#offgame-mode button[data-mode="sim"]'), '停用的「我的 /sim」跟可按的「全滿」長得一樣')
    .not.toBe(await look('#offgame-mode button[data-mode="max"]'));
  if (!isMobile) {
    await sim.scrollIntoViewIfNeeded(); // page.mouse 不會自己捲動（同 BL2）
    const b = (await sim.boundingBox())!;
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(150);
    const t = await sim.evaluate(el => getComputedStyle(el).transform);
    await page.mouse.move(0, 0);
    await page.mouse.up();
    expect(t, '按不了的鈕按下去仍然縮了').toBe('none');
  }

  await page.emulateMedia({ forcedColors: 'active' });
  const on = await border('#board-coop-mode button[data-coop="on"]');
  const off = await border('#board-coop-mode button[data-coop="off"]');
  expect(on, '高對比模式下選中與沒選中的框色一樣').not.toBe(off);
});

test('BL4. 骰點與強化的步進鈕是 SVG 圖示，不是 ◀ ▶ 文字；按鈕仍然有名字', async ({ page }) => {
  await page.goto('/board');
  const text = await page.locator('#deck-row').innerText();
  expect(text, '隊伍列還有 ◀ ▶ 文字').not.toMatch(/[◀▶]/);
  const btns = page.locator('#deck-row :is(.pips-dec, .pips-inc, .sp-dec, .sp-inc)');
  const n = await btns.count();
  expect(n).toBe(20);
  expect(await page.locator('#deck-row :is(.pips-dec, .pips-inc, .sp-dec, .sp-inc) > svg.icon').count()).toBe(n);
  for (const label of await btns.evaluateAll(els => els.map(el => el.getAttribute('aria-label')))) {
    expect(label, '步進鈕沒有 aria-label').toBeTruthy();
  }
  await expect(page.locator('#deck-row .step')).toHaveCount(10);
});

test('BL5. 明細是 .panel；骰盤格是平的面加一圈框、底板是 --surface-0', async ({ page }) => {
  await page.goto('/board');
  const panel = await page.locator('#dice-detail .detail-box').evaluate(el => {
    const s = getComputedStyle(el);
    return { cls: el.className, bg: s.backgroundColor, radius: s.borderTopLeftRadius, shadow: s.boxShadow };
  });
  expect(panel.cls).toContain('panel');
  expect(panel.bg, '明細面板不是 --surface-1').toBe(await tokenColor(page, '--surface-1'));
  expect(panel.radius).toBe('12px');
  expect(panel.shadow, '明細面板沒有 --face-float').not.toBe('none');

  // 兩盤都量：隊友盤預設藏著，測試平常只碰得到 #board-grid，兩盤的格子卻是同一條規則。
  for (const grid of ['#board-grid', '#partner-grid']) {
    if (grid === '#partner-grid') await page.locator('#board-coop-mode [data-coop="on"]').click();
    const cells = await page.locator(`${grid} .board-cell`).evaluateAll(els => els.map(el => {
      const s = getComputedStyle(el);
      return { img: s.backgroundImage, bg: s.backgroundColor, shadow: s.boxShadow, border: s.borderTopColor, bw: s.borderTopWidth };
    }));
    expect(cells.length, `${grid} 的格子數`).toBe(15);
    for (const c of cells) {
      expect(c.img, `${grid} 的格子還有漸層`).toBe('none');
      expect(c.shadow, `${grid} 的格子還有陰影`).toBe('none');
      expect(c.bg, `${grid} 的格子底色不是 --surface-1`).toBe(await tokenColor(page, '--surface-1'));
      expect(c.border, `${grid} 的格子框不是 --border`).toBe(await tokenColor(page, '--border'));
      // 框寬是盤面尺寸的一部分（B52 的首屏只剩一兩像素），也是 .drop-target 換框色的管道。
      expect(c.bw, `${grid} 的格子框寬變了，盤面尺寸會跟著動`).toBe('1px');
    }
    expect(await page.locator(grid).evaluate(el => getComputedStyle(el).backgroundColor), `${grid} 的底板不是 --surface-0`)
      .toBe(await tokenColor(page, '--surface-0'));
  }
});

test('BL8. 盤面的三種高亮不用金色：落點是白框、加成來源是灰色內框、加成目標是綠色虛線；焦點框不被蓋掉', async ({ page }) => {
  await page.goto('/board');
  const fg = await tokenColor(page, '--fg');
  const muted = await tokenColor(page, '--muted');
  // 落點：選一顆骰子，從組合列拖到第 3 格上方不放開。
  await page.locator('#deck-row .deck-dice[data-slot="0"]').click();
  await page.locator('.picker-dice').first().click();
  const src = (await page.locator('#deck-row .deck-dice[data-slot="0"]').boundingBox())!;
  const dst = (await page.locator('#board-grid .board-cell[data-index="3"]').boundingBox())!;
  await page.mouse.move(src.x + src.width / 2, src.y + src.height / 2);
  await page.mouse.down();
  await page.mouse.move(dst.x + dst.width / 2, dst.y + dst.height / 2, { steps: 12 });
  const drop = page.locator('#board-grid .board-cell.drop-target');
  await expect(drop, '前提：拖到格子上方時有落點高亮').toHaveCount(1);
  const d = await drop.evaluate(el => { const s = getComputedStyle(el); return { border: s.borderTopColor, bg: s.backgroundColor }; });
  expect(d.border, '落點的框不是 --fg').toBe(fg);
  expect(d.bg, '落點的底不是 --surface-3').toBe(await tokenColor(page, '--surface-3'));
  await page.mouse.up();

  // 來源／目標：直接掛 class（怎麼掛上去由 board.spec 的 B40 驗），這裡只看長相。
  // 來源格同時拿到鍵盤焦點：混用輸入時（焦點停在這格、滑鼠點別格開卡片）兩圈會疊在同一格。
  const cell = page.locator('#board-grid .board-cell').nth(7);
  await cell.focus();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  await cell.evaluate(el => el.classList.add('buff-src'));
  const s = await cell.evaluate(el => {
    const c = getComputedStyle(el);
    return { shadow: c.boxShadow, outline: c.outlineColor, style: c.outlineStyle, fv: el.matches(':focus-visible') };
  });
  expect(s.shadow, '來源格沒有內框').toContain('inset');
  expect(s.shadow, '來源格的內框不是 --muted').toContain(muted);
  expect(s.fv, '前提：這一格有鍵盤焦點').toBe(true);
  expect([s.style, s.outline], '來源格同時是焦點格時，焦點框被換掉了').toEqual(['solid', fg]);
  // 真正會跟焦點框搶 outline 的是目標格的虛線（.buff-dst 的具體度高過 :focus-visible），所以焦點格也掛上目標格再量一次。
  await cell.evaluate(el => el.classList.add('buff-dst'));
  const both = await cell.evaluate(el => { const c = getComputedStyle(el); return [c.outlineStyle, c.outlineColor]; });
  expect(both, '目標格同時是焦點格時，焦點框被綠色虛線換掉了').toEqual(['solid', fg]);

  const other = page.locator('#board-grid .board-cell').nth(8);
  await other.evaluate(el => el.classList.add('buff-dst'));
  const o = await other.evaluate(el => { const c = getComputedStyle(el); return { color: c.outlineColor, style: c.outlineStyle }; });
  expect([o.style, o.color], '目標格不是綠色虛線').toEqual(['dashed', await tokenColor(page, '--bonus')]);
});

test('BL9. 格子上的數字不用金色：骰點與指定過的角標是 --fg、未指定的角標是 --muted、強化等級是 --fg', async ({ page }) => {
  await page.goto('/board');
  const fg = await tokenColor(page, '--fg');
  await page.locator('#deck-row .deck-dice[data-slot="0"]').click();
  await page.locator('.picker-dice[data-dice-id="2503"]').click();   // 齒輪二階：放上去就有角標
  const src = (await page.locator('#deck-row .deck-dice[data-slot="0"]').boundingBox())!;
  const dst = (await page.locator('#board-grid .board-cell[data-index="6"]').boundingBox())!;
  await page.mouse.move(src.x + src.width / 2, src.y + src.height / 2);
  await page.mouse.down();
  await page.mouse.move(dst.x + dst.width / 2, dst.y + dst.height / 2, { steps: 12 });
  await page.mouse.up();
  const cell = page.locator('#board-grid .board-cell[data-index="6"]');
  const color = (sel: string) => page.locator(sel).first().evaluate(el => getComputedStyle(el).color);
  expect(await color('#board-grid .board-cell[data-index="6"] .cell-pips'), '骰點不是 --fg').toBe(fg);
  expect(await color('#deck-row .sp-value'), '強化等級不是 --fg').toBe(fg);
  const badge = cell.locator('.cell-badge');
  await expect(badge, '前提：齒輪二階有角標，而且一開始是未指定').toHaveClass(/\bunset\b/);
  expect(await badge.evaluate(el => getComputedStyle(el).color), '未指定的角標不是 --muted').toBe(await tokenColor(page, '--muted'));
  const b = (await badge.boundingBox())!;
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  await page.mouse.up();
  await expect(badge, '前提：按一下角標就指定了').not.toHaveClass(/\bunset\b/);
  expect(await badge.evaluate(el => getComputedStyle(el).color), '指定過的角標不是 --fg').toBe(fg);
});

test('BL6. 高對比：加成來源格（.buff-src）的內框仍然看得見', async ({ page }) => {
  // 2026-09-24 review：.buff-src 只靠 box-shadow 畫內框，forced-colors 會把 box-shadow 拿掉——
  // 卡片開著時「誰加成了這一格」在高對比下整個看不到（目標格的虛線 outline 留得住）。
  await page.goto('/board');
  await page.emulateMedia({ forcedColors: 'active' });
  const cell = page.locator('#board-grid .board-cell').first();
  await cell.evaluate(el => el.classList.add('buff-src'));
  const after = await cell.evaluate(el => {
    const s = getComputedStyle(el, '::after');
    return { content: s.content, style: s.borderTopStyle, width: parseFloat(s.borderTopWidth) };
  });
  expect(after.content, '高對比下來源格沒有任何框').not.toBe('none');
  expect(after.style).toBe('solid');
  expect(after.width).toBeGreaterThan(0);
});

test('BL6b. 高對比：拖曳落點跟其他格子分得出來', async ({ page }) => {
  // 落點靠框色與底色表示，高對比會把這兩樣都換成系統色：不另外指定的話，指標底下那一格跟旁邊長得一樣。
  await page.goto('/board');
  await page.emulateMedia({ forcedColors: 'active' });
  const look = (i: number) => page.locator('#board-grid .board-cell').nth(i).evaluate(el => {
    const s = getComputedStyle(el);
    return `${s.borderTopColor}|${s.borderTopStyle}|${s.outlineStyle}|${s.outlineColor}`;
  });
  await page.locator('#board-grid .board-cell').first().evaluate(el => el.classList.add('drop-target'));
  expect(await look(0), '高對比下落點跟一般格子長得一樣').not.toBe(await look(1));
});

test('BL7. 「產生分享圖」產生中（aria-disabled）看得出不能按：半透明、hover 不變亮', async ({ page }) => {
  // board-2 把這顆的 disabled 換成 aria-disabled（保住焦點），而 .btn 的停用外觀原本只寫在
  // :disabled 上——沒跟著改的話產生中的按鈕看起來照樣可按。
  await page.goto('/board');
  const btn = page.locator('#board-export');
  await btn.evaluate(el => el.setAttribute('aria-disabled', 'true'));
  await btn.hover();
  const s = await btn.evaluate(el => ({ opacity: getComputedStyle(el).opacity, filter: getComputedStyle(el).filter }));
  expect(s.opacity).toBe('0.5');
  expect(s.filter, '停用中的按鈕 hover 仍然變亮').toBe('none');
  // 高對比：原生 disabled 是 GrayText，aria-disabled 要長得一樣。
  await page.emulateMedia({ forcedColors: 'active' });
  const color = () => btn.evaluate(el => getComputedStyle(el).color);
  const aria = await color();
  await btn.evaluate(el => { el.removeAttribute('aria-disabled'); (el as HTMLButtonElement).disabled = true; });
  expect(aria, '高對比下 aria-disabled 的按鈕不是 GrayText').toBe(await color());
});
