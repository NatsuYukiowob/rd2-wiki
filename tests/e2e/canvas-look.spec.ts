import { test, expect, type Page } from './fixtures';

/**
 * 骰桌 PR ④（2026-09-23）：/tree、/sim 畫布周邊換成共用元件。
 * 這兩頁的舊樣式全是 id 選擇器（具體度 (1,x,x)），共用 class 只有 (0,1,0)——舊宣告沒刪乾淨的話
 * 新樣式**安靜地不生效**，而 tree.spec／sim.spec 照樣全綠（它們驗行為與幾何，不驗長相）。
 * /sim 的長相測試在 sim.spec.ts（S30／S31），要用那邊的 tapNode()。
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

test('CL1. #detail 是 .panel（桌機浮動卡片、手機抽屜仍然歸零）；#toolbar 的面是 --face-float', { tag: '@mobile' }, async ({ page, isMobile }) => {
  await page.goto('/tree?node=5201');
  const detail = page.locator('#detail');
  await expect(detail).toBeVisible();
  const s = await detail.evaluate(el => {
    const c = getComputedStyle(el);
    return { cls: el.className, bg: c.backgroundColor, radius: c.borderTopLeftRadius, border: c.borderTopColor, shadow: c.boxShadow };
  });
  expect(s.cls).toContain('panel');
  expect(s.bg, '#detail 不是 --surface-1').toBe(await tokenColor(page, '--surface-1'));
  if (isMobile) {
    // tree.astro 的手機抽屜規則 (1,0,0) 要贏 .panel (0,1,0)：全寬貼底的抽屜不該有圓角與陰影。
    expect(s.radius, '手機抽屜的圓角沒有歸零').toBe('0px');
    expect(s.shadow).toBe('none');
  } else {
    expect(s.radius, '#detail 不是 --r-lg').toBe('12px');
    // 面板的框用亮一階的那條：它浮在畫布上，框要比卡片的清楚。
    expect(s.border, '#detail 框色不是 --border-strong').toBe(await tokenColor(page, '--border-strong'));
    expect(s.shadow, '#detail 沒有 --face-float 的陰影').not.toBe('none');
    expect(s.shadow, '#detail 還帶著上緣高光，石墨的面沒有亮邊').not.toContain('inset');
  }
  // #toolbar：浮在畫布上，跟面板是同一種面（--surface-1＋亮一階的框＋--face-float）、沒有亮邊。
  const toolbar = await page.locator('#toolbar').evaluate(el => {
    const c = getComputedStyle(el);
    return { bg: c.backgroundColor, border: c.borderBottomColor, shadow: c.boxShadow };
  });
  expect(toolbar.bg, '#toolbar 跟面板不是同一階（--surface-1）').toBe(await tokenColor(page, '--surface-1'));
  expect(toolbar.border, '#toolbar 的框不是 --border-strong').toBe(await tokenColor(page, '--border-strong'));
  expect(toolbar.shadow, '#toolbar 沒有 --face-float').not.toBe('none');
  expect(toolbar.shadow, '#toolbar 還帶著上緣高光').not.toContain('inset');
  // 搜尋框是凹進工具列的槽（--surface-0，旁邊模式切換的凹槽同一階），圓角跟同一列的按鈕一樣。
  const search = await page.locator('#search').evaluate(el => {
    const c = getComputedStyle(el);
    return { bg: c.backgroundColor, radius: c.borderTopLeftRadius };
  });
  expect(search.bg, '#search 的底不是 --surface-0').toBe(await tokenColor(page, '--surface-0'));
  expect(search.radius, '#search 不是 --r-md').toBe('8px');
});

test('CL2. #filters-toggle 是 .btn：8px 圓角、純色沒有厚度；有篩選時圓點亮、寬度不跳', async ({ page }) => {
  await page.goto('/tree');
  const btn = page.locator('#filters-toggle');
  const look = () => btn.evaluate(el => {
    const c = getComputedStyle(el);
    return { cls: el.className, radius: c.borderTopLeftRadius, shadow: c.boxShadow, img: c.backgroundImage, w: el.getBoundingClientRect().width };
  });
  const idle = await look();
  expect(idle.cls).toContain('btn-alt');
  expect(idle.radius).toBe('8px');
  expect(idle.img, '次按鈕還有漸層').toBe('none');
  expect(idle.shadow, '次按鈕有影子，石墨的按鈕是平的').toBe('none');

  // 有篩選生效：圓點亮起、寬度不變（O2 守的同一件事，換成 .btn 之後再釘一次）。
  // 用搜尋框觸發（同 O2）：先開面板再點晶片會撞上面板的展開過場——晶片還在移動、被畫布
  // 或搜尋框擋住點擊，全套平行跑時 20 次紅 8 次。
  await page.locator('#search').fill('僵硬');
  await expect(btn).toHaveClass(/active/);
  const on = await look();
  expect(Math.abs(on.w - idle.w), `篩選生效後按鈕寬度 ${idle.w} → ${on.w}`).toBeLessThanOrEqual(0.5);
  // 圓點的 background-color 有 --t-fast 過場，剛勾完讀到的是過場中的 rgba()，要等它停。
  // 介面不用強調色：圓點是 --fg，框亮一階（跟 .btn[aria-pressed] 同一個語言）。
  const dot = () => btn.evaluate(el => getComputedStyle(el, '::before').backgroundColor);
  await expect.poll(dot, { message: '圓點沒有亮成 --fg' }).toBe(await tokenColor(page, '--fg'));
  await expect.poll(() => btn.evaluate(el => getComputedStyle(el).borderTopColor), { message: '有篩選時按鈕的框沒有亮一階' })
    .toBe(await tokenColor(page, '--muted'));
  // 清掉篩選：圓點回到透明（它一直都在，只是看不見，見 O2）。
  await page.locator('#search').fill('');
  await expect(btn).not.toHaveClass(/active/);
  await expect.poll(dot, { message: '沒有篩選時圓點還亮著' }).toMatch(/^rgba\(.*, 0\)$/);
});

test('CL3. 分支跳轉鈕是 .chip＋常亮的分支色點；手機 320px 五顆塞得下', { tag: '@mobile' }, async ({ page, isMobile }) => {
  if (isMobile) await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/tree');
  const sel = isMobile ? '#branch-chips button' : '#branch-nav button';
  const btns = page.locator(sel);
  await expect(btns).toHaveCount(5);
  expect(await page.locator(`${sel}.chip`).count(), '跳轉鈕沒有全部掛上 .chip').toBe(5);
  const dots = await page.locator(`${sel} .branch-dot`).evaluateAll(els => els.map(el => getComputedStyle(el).opacity));
  expect(dots, '每顆跳轉鈕都要有色點').toHaveLength(5);
  for (const o of dots) expect(o, '跳轉鈕的色點被壓暗了（0.45 是篩選鈕「這一系沒開」的意思）').toBe('1');
  // 字色同理：`.chip` 預設的 --muted 是「沒勾選的篩選」，跳轉鈕是動作鈕，要是 --fg。
  const fg = await tokenColor(page, '--fg');
  for (const c of await btns.evaluateAll(els => els.map(el => getComputedStyle(el).color)))
    expect(c, '跳轉鈕的字是 --muted，看起來像沒開的篩選').toBe(fg);
  if (!isMobile) {
    // 滑過去要有回饋：字本來就是 --fg，`.chip:hover` 改字色那一條在這裡看不出來，所以框要亮一階。
    const first = btns.first();
    const idle = await first.evaluate(el => getComputedStyle(el).borderTopColor);
    await first.hover();
    await expect.poll(() => first.evaluate(el => getComputedStyle(el).borderTopColor), { message: '跳轉鈕滑過去沒有任何變化' })
      .toBe(await tokenColor(page, '--muted'));
    expect(idle).not.toBe(await tokenColor(page, '--muted'));
  }
  if (isMobile) {
    // 觸控沒有「滑過去」：點過的那顆會一直留在 :hover，框要是跟著亮，看起來就像被選中了。
    const first = btns.first();
    const idle = await first.evaluate(el => getComputedStyle(el).borderTopColor);
    await first.tap();
    await page.waitForTimeout(300);
    expect(await first.evaluate(el => getComputedStyle(el).borderTopColor), '點過的跳轉鈕框一直亮著，像被選中').toBe(idle);
    const fit = await page.locator('#branch-chips').evaluate(el => ({
      over: el.scrollWidth - el.clientWidth,
      right: el.lastElementChild!.getBoundingClientRect().right,
    }));
    // 底部這一列是浮在畫布上的面，跟工具列、面板同一階。
    const bar = await page.locator('#branch-chips').evaluate(el => {
      const c = getComputedStyle(el);
      return { bg: c.backgroundColor, shadow: c.boxShadow };
    });
    expect(bar.bg, '#branch-chips 跟面板不是同一階（--surface-1）').toBe(await tokenColor(page, '--surface-1'));
    expect(bar.shadow, '#branch-chips 沒有 --face-float').not.toBe('none');
    // 列上的跳轉鈕比列亮一階，跟上面工具列的按鈕同一種關係；同色的話只剩一圈框。
    const chipBg = await page.locator('#branch-chips .chip').first().evaluate(el => getComputedStyle(el).backgroundColor);
    expect(chipBg, '#branch-chips 的跳轉鈕跟它所在的列同色').toBe(await tokenColor(page, '--surface-2'));
    expect(fit.over, '320px 下 #branch-chips 被撐出橫向捲動').toBeLessThanOrEqual(0);
    expect(fit.right, '第五顆超出視窗').toBeLessThanOrEqual(320);
  }
});

test('CL7. 詳情面板沒有金色，裡面的分隔線是 --border，滑過的底色走 token', { tag: '@mobile' }, async ({ page, isMobile }) => {
  const fg = await (async () => { await page.goto('/tree/?node=2004'); return tokenColor(page, '--fg'); })();
  await expect(page.locator('#detail .cost')).toBeVisible();
  expect(await page.locator('#detail .cost').evaluate(el => getComputedStyle(el).color), '前置鏈的成本數字不是 --fg').toBe(fg);
  // 兩欄之間（手機是上下兩段之間）的線落在 --surface-1 上：用 --border，不是面板外框那條亮的。
  const sep = await page.locator('#detail .node-body > .chain').evaluate(el => {
    const c = getComputedStyle(el);
    return { left: [c.borderLeftWidth, c.borderLeftColor], top: [c.borderTopWidth, c.borderTopColor] };
  });
  const line = isMobile ? sep.top : sep.left;
  expect(line[0], '分隔線不見了（正向控制）').toBe('1px');
  expect(line[1], '面板裡的分隔線不是 --border').toBe(await tokenColor(page, '--border'));
  if (!isMobile) {
    const close = page.locator('#detail .view-close');
    await close.hover();
    expect(await close.evaluate(el => getComputedStyle(el).backgroundColor), '關閉鈕滑過的底不是 --surface-2').toBe(await tokenColor(page, '--surface-2'));
    // 有框的那一列：底亮成 --surface-2 的同時框要跟著亮一階（--border 疊在 --surface-2 上等於沒畫，D23）。
    const row = page.locator('#detail .awakening-link');
    await row.hover();
    const r = await row.evaluate(el => {
      const c = getComputedStyle(el);
      return { bg: c.backgroundColor, top: c.borderTopColor, left: c.borderLeftColor };
    });
    expect(r.bg, '覺醒列滑過的底不是 --surface-2').toBe(await tokenColor(page, '--surface-2'));
    expect(r.top, '覺醒列滑過時框沒有亮一階').toBe(await tokenColor(page, '--border-strong'));
    expect(r.left, '覺醒列左緣的顏色被 hover 蓋掉了').toBe(await tokenColor(page, '--support'));
  }
  // 「練滿 N 級累計」只有可升級的節點才印：1101 是一顆 15 級的玩家被動。
  await page.goto('/tree/?node=1101');
  const up = page.locator('#detail .upgrade');
  await expect(up, '這顆節點沒有印練滿花費，換一顆（正向控制）').toHaveCount(1);
  expect(await up.evaluate(el => getComputedStyle(el).color), '練滿花費不是 --fg').toBe(fg);
});

/**
 * CL4–CL6：Windows 高對比（forced-colors）下的畫布頁（2026-09-24 review P4）。
 * ⚠️ 畫布像素不會被系統重新著色，所以畫布配色只在它設計時假設的深色底上讀得到；系統色只換得了
 * DOM 元素。colorScheme: 'light' 模擬淺色高對比主題（Windows「沙漠」）——深色主題測不出這幾條。
 */
test('CL4. 淺色高對比：畫布底色維持深色（不被換成 Canvas 白），焦點文字牌仍是系統色', async ({ page }) => {
  // ⚠️ --bg 要在開高對比之前解：tokenColor() 借一個元素的 color 解色，forced-colors 下那個
  // color 會被換成 CanvasText。
  await page.goto('/tree');
  const bg = await tokenColor(page, '--bg');
  await page.emulateMedia({ forcedColors: 'active', colorScheme: 'light' });
  for (const path of ['/tree', '/sim']) {
    await page.goto(path);
    const bodyBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    const hostBg = await page.locator('#canvas-host').evaluate(el => getComputedStyle(el).backgroundColor);
    expect(hostBg, `${path} 畫布底下是系統的 Canvas 色，深色主題的標籤與連線疊在上面讀不到`).toBe(bg);
    expect(hostBg).not.toBe(bodyBg);
    await page.locator('.tree-a11y-node[data-id="1001"]').focus();
    // 焦點牌在 #canvas-host 裡：host 的 forced-color-adjust: none 會繼承下來，沒接回 auto 的話
    // 牌子的 Canvas／CanvasText 也一起失效。
    const tile = await page.locator('.tree-a11y li:focus-within').evaluate(el => getComputedStyle(el).forcedColorAdjust);
    expect(tile, `${path} 焦點牌沒有接回系統色`).toBe('auto');
  }
});

test('CL5. 高對比＋窄視窗：焦點文字牌不被 /sim 抽屜與 /tree 分支列蓋住', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ forcedColors: 'active' });
  for (const path of ['/tree', '/sim']) {
    await page.goto(path);
    await page.locator('.tree-a11y-node[data-id="1001"]').focus();
    // 牌子是 pointer-events: none，elementFromPoint 本來就會穿過它——暫時打開再量最上層是誰。
    const top = await page.locator('.tree-a11y li:focus-within').evaluate(li => {
      (li as HTMLElement).style.pointerEvents = 'auto';
      const r = li.getBoundingClientRect();
      const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      (li as HTMLElement).style.pointerEvents = '';
      return li.contains(hit) ? 'tile' : `${hit?.tagName}#${hit?.id}.${hit?.className}`;
    });
    expect(top, `${path} 焦點牌被蓋住`).toBe('tile');
  }
});

test('CL6. 高對比：/sim 的兩個把手（.sim-grip）看得見，不跟所在的面同色', { tag: '@mobile' }, async ({ page, isMobile }) => {
  test.skip(!isMobile, '把手只在手機版面出現');
  await page.emulateMedia({ forcedColors: 'active', colorScheme: 'light' });
  await page.goto('/sim');
  await page.locator('#sim-fab-more').click();
  for (const [grip, face] of [['#sim-sheet-close .sim-grip', '#sim-toolbar'], ['#sim-panel-handle .sim-grip', '#sim-panel']] as const) {
    const g = await page.locator(grip).evaluate(el => getComputedStyle(el).backgroundColor);
    const f = await page.locator(face).evaluate(el => getComputedStyle(el).backgroundColor);
    expect(g, `${grip} 跟 ${face} 同色，把手消失`).not.toBe(f);
  }
});
