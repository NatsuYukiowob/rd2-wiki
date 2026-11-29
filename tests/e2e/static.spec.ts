import { test, expect } from './fixtures';
import { resolveColor } from './probe';

/**
 * 骰桌 PR ②（2026-09-23）：靜態頁共用元件。
 * ST1 守「共用 class 真的掛上去了」——後面每個 task 的 CSS 都掛在這些 class 上，
 * 漏掛一頁的話那一頁安靜地維持舊樣子，而那一頁的既有測試照樣全綠。
 */
const PAGES: { path: string; secTitle: number; card?: string; rowCard?: boolean; filterBar?: boolean }[] = [
  { path: '/', secTitle: 1, card: '.home-card' },
  { path: '/dice', secTitle: 0, card: '.dice-card', filterBar: true },
  { path: '/guide', secTitle: 0, card: '.guide-card' },
  { path: '/guide/keywords', secTitle: 1 },
  { path: '/events', secTitle: 0, rowCard: true },
  { path: '/tactic', secTitle: 0, rowCard: true, filterBar: true },
  { path: '/boss', secTitle: 3, rowCard: true },
  { path: '/rift-shop', secTitle: 3, rowCard: true, filterBar: true },
  { path: '/relic', secTitle: 5, rowCard: true },
  { path: '/season', secTitle: 2 },
];

for (const p of PAGES) {
  test(`ST1. ${p.path} 掛著共用元件的 class`, async ({ page }) => {
    await page.goto(p.path);
    await expect(page.locator('h1'), '每頁只有一個 h1').toHaveCount(1);
    await expect(page.locator('h1.page-head'), 'h1 沒掛 .page-head').toHaveCount(1);
    const sec = await page.locator('.sec-title').count();
    expect(sec, '.sec-title 數量').toBeGreaterThanOrEqual(p.secTitle);
    if (p.card) {
      const [all, carded] = await Promise.all([
        page.locator(p.card).count(), page.locator(`${p.card}.card`).count()]);
      expect(all, `${p.card} 一張都沒有`).toBeGreaterThan(0);
      expect(carded, `${p.card} 有 ${all - carded} 張沒掛 .card`).toBe(all);
    }
    if (p.rowCard) {
      const n = await page.locator('.event-card-link, .battle-item').count();
      expect(n).toBeGreaterThan(0);
      expect(await page.locator('.event-card-link.row-card, .battle-item.row-card').count()).toBe(n);
    }
    if (p.filterBar) {
      await expect(page.locator('.filter-bar')).toHaveCount(1);
      await expect(page.locator('.filters'), '.filters 已改名成 .filter-bar').toHaveCount(0);
    }
  });
}

test('ST1b. /dice 的數值列不再是藥丸：沒有任何一項掛著 .pill', async ({ page }) => {
  await page.goto('/dice');
  const all = await page.locator('.stat-pill').count();
  expect(all).toBeGreaterThan(0);
  expect(await page.locator('.stat-pill.pill').count()).toBe(0);
});

test('ST2. 頁首 h1 是 800 字重、沒有字影；段落標題底下一條細線、前面沒有裝飾', async ({ page }) => {
  for (const path of ['/', '/guide/keywords', '/boss', '/events/chuseok-2026']) {
    await page.goto(path);
    const h1 = await page.locator('h1.page-head').evaluate(el => {
      const s = getComputedStyle(el);
      return { weight: s.fontWeight, shadow: s.textShadow };
    });
    expect(h1.weight, `${path} h1 字重`).toBe('800');
    expect(h1.shadow, `${path} h1 還帶著字影`).toBe('none');

    const line = await resolveColor(page, '--border');
    const sec = await page.locator('.sec-title').first().evaluate(el => {
      const s = getComputedStyle(el);
      return { before: getComputedStyle(el, '::before').content, bottom: s.borderBottomWidth, bottomColor: s.borderBottomColor,
        bottomStyle: s.borderBottomStyle, left: s.borderLeftWidth };
    });
    expect(sec.before, `${path} .sec-title 前面還有裝飾`).toBe('none');
    expect(sec.bottom, `${path} .sec-title 底下沒有線`).toBe('1px');
    expect(sec.bottomStyle).toBe('solid');
    expect(sec.bottomColor, `${path} .sec-title 底線不是 --border`).toBe(line);
    expect(sec.left, `${path} 舊的左邊線還在`).toBe('0px');
  }
});

test('ST2b. /rift-shop 篩掉的階級，它的段落標題真的消失（.sec-title 的 display:flex 不能壓過 [hidden]）', async ({ page }) => {
  await page.goto('/rift-shop');
  const first = page.locator('#rift-filters input[name="grade"]').first();
  const grade = await first.getAttribute('value');
  await first.uncheck();
  await expect(page.locator(`.battle-group-head[data-grade="${grade}"]`)).toBeHidden();
});

test('ST3. 卡片是純色的面：沒有頭部漸層、沒有影子；圓角 12px', async ({ page }) => {
  for (const [path, sel] of [['/dice', '.dice-card[data-branch="nature"]'], ['/dice', '.dice-card[data-branch="chaos"]'],
    ['/', '.home-card'], ['/guide', '.guide-card']] as const) {
    await page.goto(path);
    const surface = await resolveColor(page, '--surface-1');
    const c = await page.locator(sel).first().evaluate(el => {
      const cs = getComputedStyle(el);
      return { image: cs.backgroundImage, color: cs.backgroundColor, shadow: cs.boxShadow, radius: cs.borderTopLeftRadius };
    });
    expect(c.image, `${sel} 的底還有漸層`).toBe('none');
    expect(c.color, `${sel} 的底不是 --surface-1`).toBe(surface);
    expect(c.shadow, `${sel} 有影子，石墨的卡片是平的`).toBe('none');
    expect(c.radius, `${sel} 圓角`).toBe('12px');
  }
});

test('ST3b. 按住圖鑑卡片裡的檔位切換鈕，整張卡片不跟著縮', async ({ page, isMobile }) => {
  test.skip(isMobile, '桌機量到就夠：:active 的規則兩邊一樣');
  await page.goto('/dice');
  const card = page.locator('.dice-card').first();
  const chip = card.locator('.stat-tab').nth(1);
  const box = (await chip.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(150);
  const t = await card.evaluate(el => getComputedStyle(el).transform);
  await page.mouse.up();
  // hover 時卡片會抬升（translateY），所以不能要求 none；要求的是「沒有縮放」：matrix 的 a、d 都是 1。
  const m = t === 'none' ? [1, 0, 0, 1] : t.match(/matrix\(([^)]+)\)/)![1]!.split(',').map(Number);
  expect([m[0], m[3]], `按住卡片裡的切換鈕時整張卡片被縮放了（${t}）`).toEqual([1, 1]);
});

const HOME_ENTRIES = ['/tree/', '/dice/', '/board/', '/sim/', '/events/', '/guide/'];

test('ST4. 首頁 6 張入口依序排好，320px 不撐出橫捲；有 GitHub 原始碼連結', async ({ page }) => {
  await page.goto('/');
  const cards = page.locator('.home-links .home-card');
  await expect(cards).toHaveCount(6);
  expect(await cards.evaluateAll(els => els.map(el => el.getAttribute('href')))).toEqual(HOME_ENTRIES);

  const repo = page.locator('a[href="https://github.com/NatsuYukiowob/rd2-wiki"]');
  await expect(repo).toHaveCount(1);
  await expect(repo).toBeVisible();

  await page.setViewportSize({ width: 320, height: 700 });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow, '320px 下首頁撐出橫捲').toBeLessThanOrEqual(0);
});

test('ST4b. 靜態頁的可見文字裡沒有文字箭頭 → ←；連結後面也不畫箭頭圖示（首頁除外）', async ({ page }) => {
  for (const path of ['/', '/guide', '/guide/keywords', '/dice', '/events', '/events/chuseok-2026', '/no-such-page']) {
    await page.goto(path);
    const text = await page.locator('main, section').first().innerText();
    expect(text, `${path} 還有文字箭頭`).not.toMatch(/[→←]/);
    // 決策：連結靠底線（或整張卡可點）表示自己，後面不再接箭頭。首頁的箭頭跟著首頁那一步處理。
    if (path !== '/') expect(await page.locator('.icon-trail').count(), `${path} 的連結後面還有箭頭圖示`).toBe(0);
  }
  // /dice 卡片裡點開關鍵字，「在骰子樹搜尋」那條是 JS 生出來的，上面掃不到。
  await page.goto('/dice');
  // 同 codex.spec.ts 的 C3：第一張含 `a.kw-link` 的卡片、點它的第一個關鍵字。
  const card = page.locator('.dice-card').filter({ has: page.locator('a.kw-link') }).first();
  await card.locator('a.kw-link').first().click();
  const search = card.locator('.card-term-search').first();
  await expect(search).toBeVisible();
  expect(await search.innerText()).not.toMatch(/→/);
  await expect(search.locator('svg.icon'), '「在骰子樹搜尋」後面還有箭頭圖示').toHaveCount(0);
});

test('ST5. 篩選鈕：8px 圓角、選中＝亮一階的底與框、沒選是透明底；選中的色點有該分支色的光暈、沒選中的沒有；/tactic 與 /rift-shop 晶片之間有間距', async ({ page }) => {
  await page.goto('/dice');
  const r = await page.evaluate(() => {
    const probe = (v: string) => { const i = document.createElement('i'); i.style.color = `var(${v})`; document.body.appendChild(i); const c = getComputedStyle(i).color; i.remove(); return c; };
    const on = document.querySelector('#codex-filters .chip[data-branch="nature"]')!;
    return { onBorder: probe('--muted'), onBg: probe('--surface-3'), fg: probe('--fg'), nature: probe('--nature'),
      radius: getComputedStyle(on).borderTopLeftRadius, border: getComputedStyle(on).borderTopColor,
      bg: getComputedStyle(on).backgroundColor, color: getComputedStyle(on).color, shadow: getComputedStyle(on).boxShadow,
      dotShadow: getComputedStyle(on.querySelector('.branch-dot')!).boxShadow };
  });
  expect(r.radius).toBe('8px');
  expect(r.border, '選中的篩選鈕的框不是 --muted').toBe(r.onBorder);
  expect(r.bg, '選中的篩選鈕的底不是 --surface-3').toBe(r.onBg);
  expect(r.color, '選中的篩選鈕的字不是 --fg').toBe(r.fg);
  expect(r.shadow, '選中的篩選鈕還有內發光').toBe('none');
  expect(r.dotShadow, '選中的色點沒有分支色光暈').toContain(r.nature);

  await page.uncheck('#codex-filters input[value="nature"]');
  await expect.poll(() => page.locator('#codex-filters .chip[data-branch="nature"] .branch-dot')
    .evaluate(el => getComputedStyle(el).boxShadow)).toBe('none');
  // 沒選中：透明底（底色有 --t-med 的過場，要等它停）。
  await expect.poll(() => page.locator('#codex-filters .chip[data-branch="nature"]')
    .evaluate(el => getComputedStyle(el).backgroundColor), { message: '沒選中的篩選鈕不是透明底' }).toBe('rgba(0, 0, 0, 0)');

  for (const path of ['/tactic', '/rift-shop']) {
    await page.goto(path);
    const gap = await page.locator('.filter-bar [role="group"]').first().evaluate(el => getComputedStyle(el).columnGap);
    expect(gap, `${path} 的晶片黏在一起`).not.toBe('normal');
  }

  // 篩選列只是一列：不透明的底（沾頂時卡片不透出來），四邊都不畫線。
  await page.goto('/dice');
  const bar = await page.locator('.filter-bar').evaluate(el => {
    const cs = getComputedStyle(el);
    return { bg: cs.backgroundColor, widths: [cs.borderTopWidth, cs.borderRightWidth, cs.borderBottomWidth, cs.borderLeftWidth] };
  });
  expect(bar.widths, '篩選列畫了框線').toEqual(['0px', '0px', '0px', '0px']);
  expect(bar.bg, '篩選列的底不是 --bg（沾頂時卡片會透出來）').toBe(await resolveColor(page, '--bg'));
});

test('ST6. 列式卡片圓角 12px、沒有影子', async ({ page }) => {
  for (const [path, sel] of [['/events', '.event-card-link'], ['/boss', '.battle-item']] as const) {
    await page.goto(path);
    const s = await page.locator(sel).first().evaluate(el => {
      const c = getComputedStyle(el); return { radius: c.borderTopLeftRadius, shadow: c.boxShadow };
    });
    expect(s.radius, `${sel} 圓角`).toBe('12px');
    expect(s.shadow, `${sel} 有影子，石墨的列卡是平的`).toBe('none');
  }
  // 詞條卡靜止時也是平的（被錨點指到時的外圈另算，這裡不帶 hash）。
  await page.goto('/guide/keywords');
  expect(await page.locator('.kw-entry').first().evaluate(el => getComputedStyle(el).boxShadow), '詞條卡靜止時有影子').toBe('none');
});

test('ST13. 整張可點的卡片不帶連結的底線：共用的 .card／.row-card 本體就關掉，不靠各頁自己補', async ({ page }) => {
  for (const [path, sel] of [['/', 'a.home-card'], ['/guide', 'a.guide-card'], ['/events', 'a.event-card-link']] as const) {
    await page.goto(path);
    expect(await page.locator(sel).first().evaluate(el => getComputedStyle(el).textDecorationLine), `${path} 的 ${sel} 有底線`).toBe('none');
  }
  // 新頁面只掛共用 class 的卡片：塞一張進去量。
  const bare = await page.evaluate(() => ['card', 'row-card'].map(cls => {
    const a = document.createElement('a'); a.href = '#'; a.className = cls; a.textContent = 'x';
    document.querySelector('main')!.append(a);
    const out = getComputedStyle(a).textDecorationLine; a.remove(); return out;
  }));
  expect(bare, '只掛 .card／.row-card 的連結有底線').toEqual(['none', 'none']);
});

test('ST12. 圖鑑卡片的數值是一項一列：名稱靠左、數值靠右，沒有底、沒有框、沒有影子', { tag: '@mobile' }, async ({ page }) => {
  await page.goto('/dice');
  const r = await page.locator('.dice-card .stat-pills').first().evaluate(ul => {
    const u = ul.getBoundingClientRect();
    return [...ul.querySelectorAll(':scope > .stat-pill')].map(li => {
      const c = getComputedStyle(li);
      const k = li.querySelector('.stat-k')!, v = li.querySelector('.stat-v')!;
      return {
        bg: c.backgroundColor, shadow: c.boxShadow,
        borders: [c.borderTopWidth, c.borderRightWidth, c.borderBottomWidth, c.borderLeftWidth],
        top: Math.round(li.getBoundingClientRect().top),
        kLeft: k.getBoundingClientRect().left - u.left, vRight: u.right - v.getBoundingClientRect().right,
        kColor: getComputedStyle(k).color,
      };
    });
  });
  expect(r.length, '這張卡片沒有數值列').toBeGreaterThan(1);
  const muted = await resolveColor(page, '--muted');
  for (const li of r) {
    expect(li.bg, '數值列還有底色').toBe('rgba(0, 0, 0, 0)');
    expect(li.shadow, '數值列還有影子').toBe('none');
    expect(li.borders, '數值列還有框').toEqual(['0px', '0px', '0px', '0px']);
    expect(Math.abs(li.kLeft), '名稱沒有貼齊左緣').toBeLessThan(0.5);
    expect(Math.abs(li.vRight), '數值沒有貼齊右緣').toBeLessThan(0.5);
    expect(li.kColor, '名稱不是 --muted').toBe(muted);
  }
  expect(new Set(r.map(li => li.top)).size, '不是一項一列（有兩項排在同一列）').toBe(r.length);

  // 卡片分三段（頭／數值／文字），各用一條 --border 細線分開：頭的底線，與數值區塊的底線。
  // 分頁列自己不畫線：窄卡片上「局內升級」會折到第二行，線畫在分頁列的話選中的底線就浮在半空。
  const border = await resolveColor(page, '--border');
  const card = page.locator('.dice-card').first();
  const seg = await card.evaluate(c => {
    const line = (sel: string): string => { const s = getComputedStyle(c.querySelector(sel)!); return `${s.borderBottomWidth} ${s.borderBottomStyle} ${s.borderBottomColor}`; };
    return { head: line('header'), stats: line('.dice-stats'), tabs: getComputedStyle(c.querySelector('.stat-modes')!).borderBottomWidth };
  });
  expect(seg.head, '卡片頭底下沒有分隔線').toBe(`1px solid ${border}`);
  expect(seg.stats, '數值區塊底下沒有分隔線').toBe(`1px solid ${border}`);
  expect(seg.tabs, '分頁列自己又畫了一條線').toBe('0px');
  // 沒有數值面板的卡片（元件支援 stats: null）：頭的線底下要留得出空，不是讓下一行貼上去。
  const gap = await card.evaluate(c => {
    c.querySelector('.dice-stats')!.remove();
    const head = c.querySelector('header')!;
    return head.nextElementSibling!.getBoundingClientRect().top - head.getBoundingClientRect().bottom;
  });
  expect(gap, '沒有數值面板時，頭的分隔線底下太擠').toBeGreaterThanOrEqual(8);
});

test('ST14. 戰術、活動、獎勵頁沒有金色的字與框：選中的分類跟選中的晶片同一組顏色', async ({ page }) => {
  await page.goto('/rewards');   // token 要在站內的頁面上才解得出來
  const [fg, muted, s3, gold] = [
    await resolveColor(page, '--fg'), await resolveColor(page, '--muted'), await resolveColor(page, '--surface-3'),
    await resolveColor(page, '--gold'),
  ];
  // 量顏色不必看得見：收合的 <details>、沒選中的分頁裡的元素一樣有 computed style。
  const look = (sel: string) => page.locator(sel).first().evaluate(el => {
    const c = getComputedStyle(el); return { color: c.color, bg: c.backgroundColor, border: c.borderTopColor };
  });

  const on = await look('.reward-mode-button[aria-pressed="true"]');
  const off = await look('.reward-mode-button[aria-pressed="false"]');
  expect(on, '選中的分類鈕').toEqual({ color: fg, bg: s3, border: muted });
  expect(off.border, '沒選的分類鈕框色跟選中的一樣').not.toBe(muted);
  expect((await look('.reward-task-list li > strong')).color, '任務獎勵數字不是 --fg').toBe(fg);
  // 面板（--surface-1）裡的分隔線用 --border；--border-strong 只給落在 --surface-2 上的線。
  const line = await resolveColor(page, '--border');
  expect(await page.locator('.reward-task-day-heading').first().evaluate(el => getComputedStyle(el).borderBottomColor), '每日任務標題的分隔線').toBe(line);
  expect(await page.locator('.reward-summary-kind + .reward-summary-kind').first().evaluate(el => getComputedStyle(el).borderTopColor), '總計兩類之間的分隔線').toBe(line);

  await page.goto('/events');
  expect((await look('.event-more')).color, '活動卡的「查看內容」不是 --muted').toBe(muted);

  await page.goto('/tactic');
  expect((await look('.tactic-options > summary')).color, '戰術子選項的標題不是 --fg').toBe(fg);

  // 這幾頁掃一遍：沒有任何元素的字、框、底是金色。
  for (const path of ['/rewards', '/events', '/tactic', '/boss', '/rift-shop', '/relic', '/season']) {
    await page.goto(path);
    const hits = await page.evaluate(g => [...document.querySelectorAll('main *')].filter(el => {
      const c = getComputedStyle(el);
      return [c.color, c.backgroundColor, c.borderTopColor, c.borderBottomColor, c.borderLeftColor].includes(g);
    }).map(el => `${el.tagName.toLowerCase()}.${el.className}`).slice(0, 5), gold);
    expect(hits, `${path} 還有金色的元素`).toEqual([]);
  }
});

test('ST4c. 箭頭圖示只在靠文字那一側留間距：返回箭頭在前（右側留）、前進箭頭在後（左側留）', async ({ page }) => {
  const margins = (sel: string) => page.locator(sel).first().evaluate(el => {
    const s = getComputedStyle(el); return [s.marginLeft, s.marginRight];
  });
  await page.goto('/events/chuseok-2026');
  expect(await margins('.event-back a .icon'), '「← 活動」的返回箭頭').toEqual(['0px', '4px']);
  await page.goto('/');
  expect(await margins('a > .icon-trail'), '首頁連結後面的前進箭頭').toEqual(['4px', '0px']);
});

// ST2：畫布頁的主標題是視覺隱藏的（畫面上的「標題」是畫布本身），所以不走 ST1——ST1 要求
// h1 掛 .page-head（可見的頁首），在這兩頁那會動到零偏移量的版面。只驗「恰好一個 h1、
// 在無障礙樹裡」，少了它讀屏的標題導覽在 /tree 一個標題都找不到（2026-09-24 review）。
for (const [path, name] of [['/tree', '骰子樹'], ['/sim', '骰子樹模擬器']] as const) {
  test(`ST2. ${path} 有一個視覺隱藏的 h1`, async ({ page }) => {
    await page.goto(path);
    await expect(page.locator('h1')).toHaveCount(1);
    await expect(page.getByRole('heading', { level: 1, name })).toHaveCount(1);
    const box = await page.locator('h1').boundingBox();
    expect(box && box.width <= 1 && box.height <= 1, 'h1 要視覺隱藏（.sr-only），不佔版面').toBe(true);
  });
}

/** 有內容的頁面（`/tree`、`/sim` 只有 sr-only 的 h1，也照樣要合格）。 */
const ALL_PAGES = ['/', '/tree', '/dice', '/board', '/sim', '/guide', '/guide/keywords', '/tactic', '/boss',
  '/rift-shop', '/relic', '/season', '/events', '/events/chuseok-2026', '/rewards', '/about'];

test('ST7. 標題階層不跳級：每一頁相鄰標題的層級最多往下一階（讀屏用標題清單當目錄）', async ({ page }) => {
  for (const path of ALL_PAGES) {
    await page.goto(path);
    const levels = await page.locator('h1, h2, h3, h4, h5, h6').evaluateAll(els => els.map(h => Number(h.tagName[1])));
    const jumps = levels.flatMap((l, i) => (i > 0 && l - levels[i - 1]! > 1 ? [`h${levels[i - 1]}→h${l}（第 ${i} 個）`] : []));
    expect(jumps, `${path} 的標題 ${levels.join('')}`).toEqual([]);
  }
});

test('ST8. 320px 與 280px：靜態頁不撐出橫捲，卡片左右留白對稱（grid 的 minmax 下限不能大於內容寬）', async ({ page }) => {
  for (const width of [320, 280]) {
    await page.setViewportSize({ width, height: 800 });
    for (const path of ['/', '/dice', '/guide', '/guide/keywords', '/tactic', '/boss', '/rift-shop', '/relic', '/season', '/events', '/rewards']) {
      await page.goto(path);
      const m = await page.evaluate(() => {
        const cw = document.documentElement.clientWidth;
        const rects = [...document.querySelectorAll('.card, .kw-entry, .guide-card')]
          .map(el => el.getBoundingClientRect()).filter(r => r.width > 0);
        // 右緣留白比左緣少超過半像素＝卡片頂到螢幕邊或被裁（/dice 在 320px 曾經右邊 0、左邊 16）。
        const lopsided = rects.filter(r => cw - r.right < r.left - 0.5).length;
        return { overflow: document.documentElement.scrollWidth - cw, lopsided };
      });
      expect(m.overflow, `${width}px ${path} 撐出橫捲`).toBeLessThanOrEqual(0);
      expect(m.lopsided, `${width}px ${path} 有卡片右側留白比左側少`).toBe(0);
    }
  }
});

test('ST9. 產出的 CSS 沒被壓縮器改寫成舊瀏覽器讀不懂的寫法（Safari 16.4 以前不認 range 語法）', async ({ page }) => {
  let css = '';
  for (const path of ALL_PAGES) {
    await page.goto(path);
    const hrefs = await page.locator('link[rel="stylesheet"]').evaluateAll(els => els.map(el => (el as HTMLLinkElement).href));
    for (const href of hrefs) css += await (await page.request.get(href)).text();
    css += (await page.locator('style').allTextContents()).join('');
  }
  expect(css).toContain('@media');
  expect(css.match(/@media[^{]*\bwidth\s*[<>]/g) ?? [], '@media 被改寫成 range 語法').toEqual([]);
});

test('ST10. 段落標題的底線撐滿它那一列，不是只有字那麼寬', { tag: '@mobile' }, async ({ page }) => {
  // .sec-title 的線畫在 h2 自己身上，h2 不是整列寬的時候（flex 子項、width: fit-content）線就只剩字那麼寬，
  // 同一頁會有長有短。那種標題要嘛把線交給外層那一列畫，要嘛不畫。
  for (const path of ALL_PAGES) {
    await page.goto(path);
    // 沒選中的分頁（/rewards 的其他分類、/guide/keywords 的其他組）是 [hidden]，量不到寬度：先全部攤開。
    // 只攤開裝著段落標題的那些，其餘的 [hidden]（空狀態提示、對話框）不動。
    await page.evaluate(() => {
      for (const el of document.querySelectorAll<HTMLElement>('[hidden]'))
        if (el.matches('.sec-title') || el.querySelector('.sec-title')) el.hidden = false;
    });
    const short = await page.locator('.sec-title').evaluateAll(els => els
      .filter(el => el.getClientRects().length > 0 && parseFloat(getComputedStyle(el).borderBottomWidth) > 0)
      .map(el => {
        const parent = el.parentElement!;
        const cs = getComputedStyle(parent);
        const inner = parent.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
        return { text: el.textContent!.trim().slice(0, 12), width: el.getBoundingClientRect().width, inner };
      })
      .filter(r => r.width < r.inner - 1));
    expect(short, `${path} 有段落標題的底線比它那一列短`).toEqual([]);
  }
});

test('ST11. 內文連結認得出來：底線是 --muted（不是跟框線一樣淡），滑過去變 --fg', async ({ page }) => {
  // 連結的字色跟內文一樣，底線是唯一的記號。底線用框線那一階（對底約 1.6）的話，畫面上等於沒有底線。
  await page.goto('/about');
  const link = page.locator('main article p a').first();
  const deco = () => link.evaluate(el => {
    const cs = getComputedStyle(el);
    return { line: cs.textDecorationLine, color: cs.textDecorationColor };
  });
  const idle = await deco();
  expect(idle.line).toContain('underline');
  expect(idle.color, '連結的底線不是 --muted').toBe(await resolveColor(page, '--muted'));
  await link.hover();
  await expect.poll(async () => (await deco()).color, { message: '滑過去底線沒有變亮' }).toBe(await resolveColor(page, '--fg'));
});
