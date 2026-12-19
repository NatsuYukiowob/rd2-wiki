import { test, expect, type Page } from './fixtures';
import { cssTimeMs, tokenTiming } from './probe';

// 跨頁過場（View Transitions）：全站每一頁都 opt-in，頁面本身直接換，只有具名的小東西在動：
// 導覽列的目前分頁標記（nav-marker，src/styles/chrome.css）與 /tree ⇄ /sim 的模式滑塊
// （src/components/ModeSwitch.astro）。過場畫在瀏覽器自己的偽元素上，DOM 與截圖都量不到，
// 所以在目的頁的 `pagereveal` 記下「有沒有過場、哪些偽元素在動、節奏是什麼」。

interface Group { duration: string; easing: string }
interface Reveal {
  /** 這次抵達有沒有跨頁過場。 */
  vt: boolean;
  /** 過場開始那一刻正在動的偽元素（`::view-transition-group(nav-marker)` 這種）。 */
  pseudos: string[];
  /** 具名 group 的 computed 節奏；那個名字這次沒參與就沒有。 */
  groups: Record<string, Group>;
  done: boolean;
  /** `pagereveal` 的時刻（epoch 毫秒），用來分辨「這是不是剛剛那一次換頁」。 */
  at: number;
}
declare global {
  interface Window { __reveal?: Reveal }
}

const NAMES = ['nav-marker', 'mode-thumb', 'mode-label-tree', 'mode-label-sim'];

/** 之後每一次抵達（含從 bfcache 回來）都把過場的狀況記到 `window.__reveal`。要在第一次 goto 之前呼叫。 */
async function watchReveal(page: Page): Promise<void> {
  await page.addInitScript(names => {
    addEventListener('pagereveal', event => {
      const vt = (event as Event & { viewTransition: ViewTransition | null }).viewTransition;
      // 每次都重設：從 bfcache 回來時這一頁的 JS 狀態還在。
      const reveal: Reveal = { vt: Boolean(vt), pseudos: [], groups: {}, done: !vt, at: Date.now() };
      window.__reveal = reveal;
      if (!vt) return;
      // 兩個 promise 都帶拒絕處理：被中止的過場不該變成未處理的 rejection（全域 pageerror 防線會紅）。
      vt.ready.then(() => {
        reveal.pseudos = document.getAnimations()
          .map(a => (a.effect as KeyframeEffect | null)?.pseudoElement ?? '')
          .filter(p => p.startsWith('::view-transition'));
        for (const name of names) {
          if (!reveal.pseudos.includes(`::view-transition-group(${name})`)) continue;
          const cs = getComputedStyle(document.documentElement, `::view-transition-group(${name})`);
          reveal.groups[name] = { duration: cs.animationDuration, easing: cs.animationTimingFunction };
        }
      }, () => {});
      vt.finished.then(() => { reveal.done = true; }, () => { reveal.done = true; });
    });
  }, NAMES);
}

/** 等 `since` 之後的那一次抵達收尾（沒有過場，或過場跑完），回傳它的紀錄。 */
async function readReveal(page: Page, since: number): Promise<Reveal> {
  const handle = await page.waitForFunction(
    t => (window.__reveal && window.__reveal.at >= t && window.__reveal.done ? window.__reveal : null), since);
  return handle.jsonValue() as Promise<Reveal>;
}

/**
 * 開一頁並等它自己的 `pagereveal` 記完。`pagereveal` 在第一次繪製時才發，不保證早於 `load`：
 * 不等的話，接下來拿「現在」當分界去讀下一頁的紀錄，可能讀到這一頁晚到的那一筆。
 */
async function arrive(page: Page, path: string): Promise<void> {
  await page.goto(path);
  await page.waitForFunction(() => (window as unknown as { __reveal?: { done: boolean } }).__reveal?.done === true);
}

/** 到 `from`，（可選）先做 `before`，點 `selector` 換頁，回傳抵達時的過場紀錄。 */
async function clickNav(page: Page, from: string, selector: string, before?: () => Promise<void>): Promise<Reveal> {
  await arrive(page, from);
  await before?.();
  const since = Date.now();
  await page.locator(selector).first().click();
  return readReveal(page, since);
}

const group = (name: string) => `::view-transition-group(${name})`;
const openMenu = (page: Page) => () => page.locator('#site-nav .nav-menu > summary').click();

test('MO1. 每一頁都開了跨頁過場，而且宣告是 head 裡第一個 <style>（寫在後面或外部 CSS 時 Chrome 常常跳過）', async ({ page }) => {
  for (const path of ['/', '/tree/', '/dice/', '/board/', '/sim/', '/guide/', '/boss/', '/404.html']) {
    const html = await (await page.request.get(path)).text();
    const first = html.indexOf('<style');
    expect(html.slice(first, first + 200), `${path} 的第一個 <style>`)
      .toMatch(/@media \(prefers-reduced-motion: no-preference\)\s*\{\s*@view-transition\s*\{\s*navigation:\s*auto/);
    expect(first, `${path}：宣告要在 <title> 之前`).toBeLessThan(html.indexOf('<title'));
  }
});

test('MO2. 換頁時只有導覽列的標記在滑：長度 --slide-ms、曲線 --e-out，頁面本身不做動畫', { tag: '@mobile' }, async ({ page }) => {
  await watchReveal(page);
  const r = await clickNav(page, '/dice/', '#site-nav a[href="/board/"]');
  expect(r.vt, '/dice → /board 沒有過場').toBe(true);
  expect(r.pseudos).toContain(group('nav-marker'));
  // root 三個偽元素都不該有動畫。group(root) 漏掉的話瀏覽器會替它跑預設的 0.25 秒：畫面上看不出來，
  // 但過場因此不會提早結束，而過場期間整頁點不到。
  expect(r.pseudos.filter(p => p.endsWith('(root)')), 'root 不該有動畫').toEqual([]);
  const t = await tokenTiming(page);
  expect(cssTimeMs(r.groups['nav-marker']!.duration)).toBe(t.slideMs);
  expect(r.groups['nav-marker']!.easing).toBe(t.out);
});

test('MO3. 首頁的標記在站名底下，所以也會滑；404 沒有標記：進出它時標記直接出現或消失，不淡入淡出', async ({ page }) => {
  await watchReveal(page);
  const home = await clickNav(page, '/', '#site-nav a[href="/dice/"]');
  expect(home.pseudos).toEqual(expect.arrayContaining(
    ['::view-transition-old(nav-marker)', '::view-transition-new(nav-marker)']));
  // 只有一邊有標記時，頁面其他部分是直接換的，標記也要直接換：沒有任何動畫，過場立刻結束。
  const fromLost = await clickNav(page, '/404.html', '#site-nav a[href="/dice/"]');
  expect(fromLost.vt, '404 → /dice 沒有過場').toBe(true);
  expect(fromLost.pseudos, '404 → /dice：標記淡入了').toEqual([]);
  await arrive(page, '/dice/');
  const since = Date.now();
  await page.evaluate(() => { location.href = '/404.html'; });
  const toLost = await readReveal(page, since);
  expect(toLost.vt, '/dice → 404 沒有過場').toBe(true);
  expect(toLost.pseudos, '/dice → 404：舊標記的殘影在淡出').toEqual([]);
});

test('MO4. 下拉選單開著時點裡面的頁：過場照常（下拉項目不畫標記，不會跟 summary 的標記同名）', async ({ page }) => {
  await watchReveal(page);
  for (const from of ['/dice/', '/guide/']) {
    const r = await clickNav(page, from, '#site-nav .nav-menu-items a[href="/boss/"]', openMenu(page));
    expect(r.vt, `${from} → /boss/ 沒有過場`).toBe(true);
    expect(r.pseudos, `${from} → /boss/`).toContain(group('nav-marker'));
  }
  // 正向控制：這一頁（/boss/）的下拉裡確實有「目前分頁」的項目，而它沒有畫標記。
  await openMenu(page)();
  const content = await page.locator('#site-nav .nav-menu-items [aria-current="page"]')
    .evaluate(el => getComputedStyle(el, '::before').content);
  expect(content).toBe('none');
});

// ⚠️ 這條量到的是「重新載入那一頁」的上一頁／下一頁，**不是 bfcache 還原**：Playwright 啟動 Chromium 時
// 關了 bfcache，把那個參數拿掉之後無頭瀏覽器的 `pageshow.persisted` 仍然是 false。bfcache 還原只能真機看。
test('MO5. 按上一頁、下一頁也有過場，標記照樣滑', async ({ page }) => {
  await watchReveal(page);
  await clickNav(page, '/dice/', '#site-nav a[href="/board/"]');
  for (const [move, path] of [['goBack', '/dice/'], ['goForward', '/board/']] as const) {
    const since = Date.now();
    await page[move]();
    const r = await readReveal(page, since);
    expect(new URL(page.url()).pathname).toBe(path);
    expect(r.vt, `${move} 沒有過場`).toBe(true);
    expect(r.pseudos, `${move} 的標記`).toContain(group('nav-marker'));
  }
});

test('MO6. 減少動態：不開跨頁過場，直接換頁', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await watchReveal(page);
  const r = await clickNav(page, '/dice/', '#site-nav a[href="/board/"]');
  expect(new URL(page.url()).pathname).toBe('/board/');
  expect(r.vt).toBe(false);
});

test('MO7. 連結列會橫捲的窄手機不讓標記滑；會滑的寬度，目前分頁的連結都完整在捲動盒裡', async ({ page }) => {
  // 每組寬度 × 每頁各載一次（四個語言、兩組門檻），預設 30 秒在 mobile 不夠。
  test.setTimeout(90_000);
  const probe = (path: string, width: number) => page.setViewportSize({ width, height: 700 })
    .then(() => page.goto(path))
    .then(() => page.locator('#site-nav .nav-links > [aria-current="page"]').evaluate(el => {
      const link = el.getBoundingClientRect();
      const box = el.parentElement!.getBoundingClientRect();
      const marker = getComputedStyle(el, '::before');
      return {
        name: marker.getPropertyValue('view-transition-name'),
        inside: link.left >= box.left - 0.5 && link.right <= box.right + 0.5,
        // 標記線的下緣超出捲動盒多少（`bottom` 是負的＝往連結底下伸出去）。
        below: link.bottom - parseFloat(marker.bottom) - box.bottom,
      };
    }));
  // 門檻（chrome.css）：連結列最後一條（/sim）離右端的語言切換最近，門檻比其他連結高。
  // 繁中 25em＝400px／最後一條 28em＝448px，英文與韓文 29em＝464px／35em＝560px，法文 34em＝544px／41em＝656px
  // （右端的語言切換算進去）。導覽列日後變長，門檻以上的寬度也可能塞不下，
  // 那時這條會紅，門檻要跟著調。每一組都要有門檻兩邊的寬度，否則「會滑時連結完整在盒裡」那一半量不到。
  const CASES = [
    { paths: ['/tree/', '/dice/', '/board/'], widths: [320, 390, 399, 400, 412], threshold: 400 },
    { paths: ['/sim/'], widths: [390, 412, 447, 448, 480], threshold: 448 },
    { paths: ['/en/tree/', '/en/dice/', '/en/board/', '/ko/tree/', '/ko/dice/', '/ko/board/'], widths: [412, 463, 464, 500], threshold: 464 },
    { paths: ['/en/sim/', '/ko/sim/'], widths: [464, 528, 559, 560, 600], threshold: 560 },
    { paths: ['/fr/tree/', '/fr/dice/', '/fr/board/'], widths: [500, 543, 544, 600], threshold: 544 },
    { paths: ['/fr/sim/'], widths: [560, 616, 655, 656, 700], threshold: 656 },
  ];
  for (const { paths, widths, threshold } of CASES) {
    for (const width of widths) {
      for (const path of paths) {
        const { name, inside, below } = await probe(path, width);
        expect(name, `${width}px ${path} 的標記名字`).toBe(width < threshold ? 'none' : 'nav-marker');
        // 上下也一樣：伸出盒外的部分平常被裁掉、過場中卻畫得出來，線的粗細會在換頁前後跳一下。
        expect(below, `${width}px ${path}：標記線有 ${below}px 在捲動盒下面`).toBeLessThanOrEqual(0.5);
        // 快照不受捲動盒裁切：連結有一部分在盒外的話，過場中標記會畫到框外。
        if (name !== 'none') expect(inside, `${width}px ${path}：目前分頁的連結超出捲動盒`).toBe(true);
      }
    }
  }
  // 正向控制：320 寬的 /sim，「模擬器」真的有一部分在捲動盒外（這就是那個寬度不滑的原因）。
  expect((await probe('/sim/', 320)).inside).toBe(false);
  // 三種標記（站名、連結列裡的連結、「遊戲介紹」的 summary）要在同一條水平線上：summary 在捲動盒外面，
  // 位置只改連結那一邊的話，從 /dice 滑到 /guide 時線會斜著走 1px。
  const markerBottom = (path: string, width: number) => page.setViewportSize({ width, height: 700 })
    .then(() => page.goto(path))
    .then(() => page.locator('#site-nav [aria-current="page"]').first().evaluate(el =>
      el.getBoundingClientRect().bottom - parseFloat(getComputedStyle(el, '::before').bottom)));
  for (const width of [390, 1280]) {
    const [home, link, menu] = [await markerBottom('/', width), await markerBottom('/dice/', width), await markerBottom('/guide/', width)];
    expect(Math.abs(home - link), `${width}px：站名的標記比連結的低 ${home - link}px`).toBeLessThan(0.1);
    expect(Math.abs(menu - link), `${width}px：「遊戲介紹」的標記比連結的低 ${menu - link}px`).toBeLessThan(0.1);
  }
});

const MODE_NAMES = ['mode-thumb', 'mode-label-tree', 'mode-label-sim'];

test('MO10. 標記不滑的寬度（320）：過場裡沒有任何動畫，換頁後馬上點得到', { tag: '@mobile' }, async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await watchReveal(page);
  const r = await clickNav(page, '/dice/', '#site-nav a[href="/board/"]');
  expect(r.vt, '/dice → /board 沒有過場（正向控制）').toBe(true);
  expect(r.pseudos, '沒有東西要滑，卻還有動畫在跑').toEqual([]);
});

test('MO8. 進出 /tree：有過場（標記照滑），但模式滑塊與兩個字不留殘影、也不淡入', async ({ page }) => {
  await watchReveal(page);
  const leave = await clickNav(page, '/tree/', '#site-nav a[href="/board/"]');
  expect(leave.vt, '/tree → /board 沒有過場').toBe(true);
  expect(leave.pseudos).toContain(group('nav-marker'));
  // 舊頁的滑塊與字只存在於快照裡：有動畫＝它們浮在 /board 上淡出。
  for (const name of MODE_NAMES) expect(leave.pseudos, `離開時 ${name} 的殘影`).not.toContain(`::view-transition-old(${name})`);
  const enter = await clickNav(page, '/board/', '#site-nav a[href="/tree/"]');
  expect(enter.vt, '/board → /tree 沒有過場').toBe(true);
  // 頁面其他部分是直接出現的，這三樣也要直接出現。
  for (const name of MODE_NAMES) expect(enter.pseudos, `進來時 ${name} 的淡入`).not.toContain(`::view-transition-new(${name})`);
});

test('MO9. /tree → /sim（按模式鈕）：滑塊照舊回彈，導覽標記同時滑、不回彈', { tag: '@mobile' }, async ({ page, isMobile }) => {
  test.skip(isMobile, '手機寬度不替模式滑塊命名（/sim 的切換鈕收在 sheet 裡），沒有東西可以量');
  await watchReveal(page);
  const r = await clickNav(page, '/tree/', '.mode-switch a[href]');
  expect(new URL(page.url()).pathname).toBe('/sim/');
  expect(r.pseudos).toEqual(expect.arrayContaining([group('mode-thumb'), group('nav-marker')]));
  const t = await tokenTiming(page);
  expect(cssTimeMs(r.groups['mode-thumb']!.duration)).toBe(t.slideMs);
  expect(r.groups['mode-thumb']!.easing).toBe(t.spring);
  expect(r.groups['nav-marker']!.easing).toBe(t.out);
});
