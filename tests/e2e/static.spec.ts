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

// 骰子樹與圖鑑是主視覺裡的兩顆按鈕，其餘四個入口是卡片。兩份清單合起來＝首頁該有的全部入口。
const HOME_CTA = ['/tree/', '/dice/'];
const HOME_CARDS = ['/board/', '/sim/', '/events/', '/guide/'];

/** 首頁上「字被裁掉」的元素：內容比盒子寬就是被裁或撐出去了。回傳被裁的選擇器清單。 */
const clippedOnHome = (page: import('@playwright/test').Page): Promise<string[]> => page.evaluate(() => {
  const out: string[] = [];
  for (const sel of ['.home-card h2', '.home-card p', '.home-tagline', '.home-cta a.btn', '.home-tree-cap', '#version-info']) {
    document.querySelectorAll<HTMLElement>(sel).forEach((el, i) => {
      if (el.scrollWidth > el.clientWidth + 1) out.push(`${sel}[${i}] ${el.scrollWidth}>${el.clientWidth}`);
    });
  }
  return out;
});

test('ST4. 首頁主視覺兩顆按鈕＋4 張入口卡依序排好，320／280px 不撐出橫捲、字不被裁；有 GitHub 原始碼連結', async ({ page }) => {
  await page.goto('/');
  const cta = page.locator('.home-cta a.btn');
  expect(await cta.evaluateAll(els => els.map(el => el.getAttribute('href')))).toEqual(HOME_CTA);
  await expect(page.locator('.btn-pri'), '一頁最多一顆 .btn-pri').toHaveCount(1);
  await expect(page.locator('.home-cta a.btn-pri'), '主按鈕是骰子樹').toHaveAttribute('href', '/tree/');

  const cards = page.locator('.home-links .home-card');
  await expect(cards).toHaveCount(HOME_CARDS.length);
  const info = await cards.evaluateAll(els => els.map(el => ({ href: el.getAttribute('href'), style: el.getAttribute('style') ?? '' })));
  expect(info.map(x => x.href)).toEqual(HOME_CARDS);
  expect(info.filter(x => x.style.includes('--i')), '進場動畫已經拿掉，卡片不該再帶 --i').toEqual([]);
  await expect(page.locator('.home-card .home-card-icon svg.icon'), '每張入口卡標題前面一個圖示').toHaveCount(HOME_CARDS.length);

  const repo = page.locator('a[href="https://github.com/NatsuYukiowob/rd2-wiki"]');
  await expect(repo).toHaveCount(1);
  await expect(repo).toBeVisible();
  await expect(page.locator('#version-info'), '版本戳記搬進主視覺後仍只有一份').toHaveCount(1);
  await expect(page.locator('#version-info')).toBeVisible();

  for (const width of [320, 280]) {
    await page.setViewportSize({ width, height: 700 });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, `${width}px 下首頁撐出橫捲`).toBeLessThanOrEqual(0);
    expect(await clippedOnHome(page), `${width}px 下首頁有字被裁`).toEqual([]);
  }
});

test('ST4e. 首頁的骰子樹縮圖：節點一顆不少、前置鏈亮著、桌機在文字右邊而手機在文字下面', { tag: '@mobile' }, async ({ page, isMobile }) => {
  // 縮圖是建置期從樹的資料畫的。拿 /tree 畫布自己回報的節點數來對，而不是在這裡寫死一個數字：
  // 遊戲改版加節點時兩邊一起變，只有「縮圖漏畫」才會紅。
  await page.goto('/tree/');
  await page.waitForFunction(() => (window as unknown as { __tree?: unknown }).__tree !== undefined);
  const total = await page.evaluate(() => (window as unknown as { __tree: { count(): { nodes: number } } }).__tree.count().nodes);
  expect(total, '/tree 沒回報節點數（正向控制）').toBeGreaterThan(200);

  await page.goto('/');
  const thumb = page.locator('a.home-tree');
  await expect(thumb).toHaveCount(1);
  await expect(thumb).toHaveAttribute('href', '/tree/');
  await expect(thumb, '縮圖是共用的 .card').toHaveClass(/(^| )card( |$)/);
  await expect(thumb.locator('.ht-nodes > *')).toHaveCount(total);
  const lit = await thumb.locator('.ht-nodes > .ht-on').count();
  expect(lit, '示範前置鏈一顆都沒亮').toBeGreaterThan(3);
  const d = await thumb.locator('path.ht-lit').getAttribute('d');
  expect(d ?? '', '亮起來的線段是空的').toMatch(/^M\d/);
  // 說明文字照實寫幾個節點，跟亮著的數量是同一個數。
  await expect(thumb.locator('.home-tree-cap')).toContainText(`${lit} 個節點`);
  // 連結的名字就是那行看得見的說明，不能跟旁邊「打開骰子樹」的按鈕同名（讀屏會連聽兩次同一句）。
  await expect(thumb).toHaveAccessibleName(new RegExp(`${lit} 個節點`));
  await expect(page.getByRole('link', { name: '打開骰子樹' })).toHaveCount(1);

  const [intro, tree, vw] = await Promise.all([
    page.locator('.home-intro').boundingBox(), thumb.boundingBox(), page.evaluate(() => document.documentElement.clientWidth)]);
  expect(tree!.width, '縮圖沒有尺寸').toBeGreaterThan(200);
  expect(tree!.x + tree!.width, '縮圖超出視口').toBeLessThanOrEqual(vw + 0.5);
  const [svg, cap] = await Promise.all([thumb.locator('> svg').boundingBox(), thumb.locator('.home-tree-cap').boundingBox()]);
  expect(cap!.y, '說明文字疊到圖上了').toBeGreaterThanOrEqual(svg!.y + svg!.height - 0.5);
  const tops = await page.locator('.home-links .home-card').evaluateAll(els => els.map(el => el.getBoundingClientRect().top));
  if (isMobile) {
    expect(tree!.y, '手機：縮圖要在文字下面').toBeGreaterThanOrEqual(intro!.y + intro!.height);
    expect(Math.abs(tops[0]! - tops[1]!), '手機：入口卡兩欄，前兩張同一列').toBeLessThan(0.5);
    expect(tops[2]!, '手機：第三張換到下一列').toBeGreaterThan(tops[0]! + 1);
  } else {
    expect(intro!.x + intro!.width, '桌機：文字欄與縮圖相交').toBeLessThanOrEqual(tree!.x + 0.5);
    expect(intro!.y < tree!.y + tree!.height && tree!.y < intro!.y + intro!.height, '桌機：文字欄與縮圖不在同一列').toBe(true);
    expect(Math.max(...tops) - Math.min(...tops), '桌機：四張入口卡排成一列').toBeLessThan(0.5);
  }
});

test('ST4f. 首頁在平板寬度不擠壞：不橫捲、文字欄與縮圖不相交、字不被裁、卡片標題最多折兩行', async ({ page }) => {
  // 兩個 project 的視口是 1280 與 412，中間這一段沒有人跑：入口卡固定欄數＋主視覺兩欄，
  // 最容易在這裡擠成一行一個字。
  for (const width of [721, 768, 900, 1000]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    const m = await page.evaluate(() => {
      const r = (s: string) => document.querySelector(s)!.getBoundingClientRect();
      const [a, b] = [r('.home-intro'), r('a.home-tree')];
      const apart = a.right <= b.left + 0.5 || b.right <= a.left + 0.5 || a.bottom <= b.top + 0.5 || b.bottom <= a.top + 0.5;
      const tall = [...document.querySelectorAll<HTMLElement>('.home-card h2')]
        .filter(h => h.getBoundingClientRect().height > parseFloat(getComputedStyle(h).lineHeight) * 2.2).length;
      // 按鈕要留在文字欄裡：文字欄是 overflow: visible 的格子，按鈕比欄寬時會畫到右邊的縮圖上，
      // 而文字欄自己的矩形不變，上面那條「兩矩形不相交」看不出來。
      const outside = [...document.querySelectorAll('.home-cta a.btn')].map(b => b.getBoundingClientRect())
        .filter(b => b.right > a.right + 0.5 || b.left < a.left - 0.5).length;
      return { overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth, apart, tall, outside };
    });
    expect(m.overflow, `${width}px 下首頁撐出橫捲`).toBeLessThanOrEqual(0);
    expect(m.apart, `${width}px 下文字欄與縮圖疊在一起`).toBe(true);
    expect(await clippedOnHome(page), `${width}px 下首頁有字被裁`).toEqual([]);
    expect(m.tall, `${width}px 下有入口卡的標題折超過兩行`).toBe(0);
    expect(m.outside, `${width}px 下有按鈕超出文字欄`).toBe(0);
  }
});

const BRANCHES = ['nature', 'engineering', 'magic', 'order', 'chaos'] as const;

test('ST4g. 首頁縮圖是一塊凹下去的純色面：五系的點是分支色，亮著的鏈是畫布的金色，其餘都是中性色', async ({ page, isMobile }) => {
  test.skip(isMobile, '顏色兩邊同一份規則，桌機量就夠');
  await page.goto('/');
  const c = Object.fromEntries(await Promise.all(
    ['--surface-0', '--surface-2', '--muted', '--border', '--border-strong', '--gold', ...BRANCHES.map(b => `--${b}`)]
      .map(async v => [v, await resolveColor(page, v)] as const)));
  const thumb = page.locator('a.home-tree');
  const css = (sel: string, prop: string) =>
    page.locator(sel).first().evaluate((el, p) => getComputedStyle(el).getPropertyValue(p), prop);

  expect(await css('a.home-tree', 'background-image'), '縮圖的底還有漸層（中央的光暈已經拿掉）').toBe('none');
  expect(await css('a.home-tree', 'background-color'), '縮圖的底不是 --surface-0').toBe(c['--surface-0']);
  expect(await css('a.home-tree', 'box-shadow'), '縮圖有影子').toBe('none');
  expect(await css('a.home-tree', 'text-decoration-line'), '縮圖的說明文字被畫了底線').toBe('none');
  expect(await css('a.home-tree', 'border-top-color'), '靜止時的框').toBe(c['--border']);
  expect(await css('.home-tree-cap', 'color'), '說明文字不是 --muted').toBe(c['--muted']);
  expect(await css('path.ht-edge', 'stroke'), '沒亮的線不是中性色').toBe(c['--border-strong']);
  expect(await css('path.ht-edge', 'fill'), '線段被填色了').toBe('none');
  expect(await css('path.ht-lit', 'stroke'), '亮著的線').toBe(c['--gold']);
  expect(await css('.ht-nodes > .ht-on', 'stroke'), '亮著的節點外框').toBe(c['--gold']);
  for (const b of BRANCHES) {
    expect(await css(`.ht-nodes[data-branch="${b}"] > :not(.ht-on)`, 'fill'), `${b} 的點不是它的分支色`).toBe(c[`--${b}`]);
    expect(await css(`.ht-nodes[data-branch="${b}"] > :not(.ht-on)`, 'stroke'), `${b} 沒亮的點被描了邊`).toBe('none');
  }
  // 亮著的節點除了金框，裡面仍是自己的分支色（示範鏈在 engineering）。
  expect(await css('.ht-nodes[data-branch="engineering"] > .ht-on', 'fill'), '亮著的節點裡面不是分支色').toBe(c['--engineering']);

  // 入口卡的圖示墊片是「面裡再亮一階」：--surface-2。--surface-3 留給選中。
  expect(await css('.home-card-icon', 'background-color'), '圖示墊片不是 --surface-2').toBe(c['--surface-2']);

  await thumb.hover();
  await expect.poll(() => css('a.home-tree', 'border-top-color'), { message: 'hover 時框沒有亮一階' }).toBe(c['--border-strong']);
});

test('ST4h. 高對比模式下縮圖的顏色不被系統改掉，連結的焦點框仍是系統色', async ({ page, isMobile }) => {
  test.skip(isMobile, '顏色兩邊同一份規則，桌機量就夠');
  // 淺色的系統主題最容易出事：頁面的底變成白的，沿用站台自己的淺色焦點框就看不見了。
  await page.emulateMedia({ forcedColors: 'active', colorScheme: 'light' });
  await page.goto('/');
  const css = (sel: string, prop: string) =>
    page.locator(sel).first().evaluate((el, p) => getComputedStyle(el).getPropertyValue(p), prop);
  // 不讓系統重新著色的只有那張圖，不是整個連結：連結的框、說明字、焦點框都該跟著系統走。
  expect.soft(await css('a.home-tree > svg', 'forced-color-adjust'), '縮圖沒有排除在系統重新著色之外').toBe('none');
  expect.soft(await css('a.home-tree', 'forced-color-adjust'), '整個連結都被排除了（焦點框會沿用站台的顏色）').toBe('auto');
  // Chromium 目前不會改 SVG 圖形的 fill／stroke，下面兩條在它上面拿掉規則也不會紅；留著是給照規範改的引擎。
  const fills = await Promise.all(BRANCHES.map(b => css(`.ht-nodes[data-branch="${b}"] > :not(.ht-on)`, 'fill')));
  expect.soft(new Set(fills).size, `五系的點被改成同一個顏色了：${fills.join(' ')}`).toBe(BRANCHES.length);
  expect.soft(await css('path.ht-lit', 'stroke'), '亮著的鏈跟沒亮的線變成同一個顏色').not.toBe(await css('path.ht-edge', 'stroke'));
  // 圖自己保住深色的底：系統把連結的底換成 Canvas（這裡是白的），深色上才看得清楚的點會糊掉。
  const plain = await page.evaluate(() => {
    const probe = document.createElement('span'); probe.style.color = 'var(--surface-0)'; probe.style.forcedColorAdjust = 'none';
    document.body.appendChild(probe); const v = getComputedStyle(probe).color; probe.remove(); return v;
  });
  expect.soft(await css('a.home-tree > svg', 'background-color'), '縮圖的底被系統換掉了').toBe(plain);

  // 焦點框：跟旁邊的主按鈕同一個（系統給的）顏色。
  const ring = async (sel: string) => {
    await page.locator(sel).first().focus();
    return page.locator(sel).first().evaluate(el => {
      const cs = getComputedStyle(el);
      return { visible: el.matches(':focus-visible'), style: cs.outlineStyle, color: cs.outlineColor };
    });
  };
  const [btn, thumb] = [await ring('.home-cta a.btn-pri'), await ring('a.home-tree')];
  expect.soft(btn.visible && thumb.visible, '程式聚焦沒有觸發 :focus-visible（正向控制）').toBe(true);
  expect.soft(thumb.style, '縮圖連結聚焦時沒有焦點框').not.toBe('none');
  expect.soft(thumb.color, '縮圖連結的焦點框不是系統色（淺色主題下會看不見）').toBe(btn.color);
});

test('ST4b. 靜態頁的可見文字裡沒有文字箭頭 → ←；連結後面也不畫箭頭圖示', async ({ page }) => {
  for (const path of ['/', '/guide', '/guide/keywords', '/dice', '/events', '/events/chuseok-2026', '/no-such-page']) {
    await page.goto(path);
    const text = await page.locator('main, section').first().innerText();
    expect(text, `${path} 還有文字箭頭`).not.toMatch(/[→←]/);
    // 決策：連結靠底線（或整張卡可點）表示自己，後面不再接箭頭。
    // 量的是結構，不是某個 class（前進箭頭的 class 已經跟圖示一起刪了）：連結裡任何一層，只要
    // 最後一個有內容的子節點是圖示（或只包著圖示的殼）而且它前面還有別的內容，就算「後面接了圖示」。
    // 標題裡的、包在 <span> 裡的都算；開頭的返回箭頭與卡片標題前面的圖示不算。
    const trailing = await page.locator('a').evaluateAll(as => {
      const real = (n: Node) => n.nodeType !== Node.TEXT_NODE || n.textContent!.trim() !== '';
      const iconish = (n: Node): boolean => n instanceof SVGElement
        || (n instanceof HTMLElement && [...n.childNodes].filter(real).length > 0 && [...n.childNodes].filter(real).every(iconish));
      return as.filter(a => [a, ...a.querySelectorAll<HTMLElement>('*')].some(el => {
        if (el instanceof SVGElement || el.closest('svg')) return false;
        const kids = [...el.childNodes].filter(real);
        return kids.length > 1 && iconish(kids[kids.length - 1]!);
      })).map(a => a.textContent!.trim().slice(0, 20));
    });
    expect(trailing, `${path} 的連結後面還有箭頭圖示`).toEqual([]);
    expect(await page.locator('main a').count(), `${path} 的 main 裡一條連結都沒掃到（正向控制）`).toBeGreaterThan(0);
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

test('ST4c. 返回箭頭在文字前面，只在靠文字那一側（右側）留間距', async ({ page }) => {
  const margins = (sel: string) => page.locator(sel).first().evaluate(el => {
    const s = getComputedStyle(el); return [s.marginLeft, s.marginRight];
  });
  await page.goto('/events/chuseok-2026');
  expect(await margins('.event-back a .icon'), '「← 活動」的返回箭頭').toEqual(['0px', '4px']);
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
        const cards = [...document.querySelectorAll<HTMLElement>('.card, .kw-entry, .guide-card')]
          .map(el => ({ el, r: el.getBoundingClientRect() })).filter(c => c.r.width > 0);
        // 右緣留白比左緣少超過半像素＝卡片頂到螢幕邊或被裁（/dice 在 320px 曾經右邊 0、左邊 16）。
        // 左緣取的是「同一列最左邊那張」的：首頁入口卡在窄畫面是兩欄，右欄那張自己的左緣在畫面中間。
        // 一列只有一張時（其他頁）就是它自己，跟逐張比完全一樣——不要改成全頁取最小值，
        // 那樣別處一張貼齊左緣的卡片會把門檻拉到 0，被裁的那張就放行了。
        // 「同一列」看版面位置（同一個容器、同一個 offsetTop），不看 rect.top（同列可能差半像素）。
        const rowLeft = (c: { el: HTMLElement }): number => Math.min(...cards
          .filter(o => o.el.parentElement === c.el.parentElement && o.el.offsetTop === c.el.offsetTop).map(o => o.r.left));
        const lopsided = cards.filter(c => cw - c.r.right < rowLeft(c) - 0.5).length;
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
