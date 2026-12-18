// 骰子圖鑑、遊戲介紹與首頁更新日誌的端對端驗證（2026-08-22）。
//
// 這一份存在的理由跟 seo.spec.ts 同一族：這幾件事壞掉的時候，站台**逛起來完全正常**。
// 圖鑑最核心的承諾是「文字進得了 HTML」——那件事在瀏覽器裡看不出差別（有沒有 JS 渲染，
// 畫面長得一模一樣），只有去讀伺服器回的原始 HTML 才會說話。所以第一條測試刻意用
// `request.get()` 而不是 `page.goto()`：後者拿到的是 JS 跑完之後的 DOM，驗不到這件事。
import { test, expect, type Page } from './fixtures';
import { resolveColor, settleEnter, tokenTiming } from './probe';
import { readTree } from '../helpers/read-tree';
import { KEYWORDS_PATH } from '../../src/lib/glossary-groups';

const tree = readTree() as {
  nodes: { id: string; type: string; branch: string; name: string; description: string }[];
  meta: { gameVersion: string; gameBundle: string; updated: string };
};

const dice = tree.nodes.filter(n => n.type === 'dice');

/** 一頁 HTML 裡的每一條 `#關鍵字` 連結。 */
const kwLinks = (html: string) =>
  [...html.matchAll(/class="kw-link" href="([^"]+)" data-term="([^"]+)"/g)].map(([, href, term]) => ({ href: href!, term: term! }));

/**
 * 詞彙頁上**詞條本身**的錨點。只收 `<article class="kw-entry" id>`，不收頁面上其他 id：
 * 錨點剛好撞到導覽列或分類面板的 id 時，連結「找得到 id」卻落在錯的地方。
 */
const termAnchors = (html: string) =>
  new Set([...html.matchAll(/<article class="kw-entry" id="([^"]+)"/g)].map(m => m[1]!));

test('C1. /dice 的骰子名稱與效果是伺服器輸出的 HTML，不是瀏覽器渲染出來的', async ({ request }) => {
  const res = await request.get('/dice');
  expect(res.status()).toBe(200);
  const html = await res.text();

  // 這是 #22 要解掉的症狀：2026-08-20 實測 dist/tree/index.html 的可索引文字只有 194 個
  // 字元，239 個節點名一個字都沒進 HTML。圖鑑必須把每一顆骰子都寫進去。
  expect(dice.length).toBe(47);   // 1.1.6 扭曲骰子 +1、1.2.1 無限冶煉骰子 +1、1.2.4 大恐慌骰子 +1
  const missing = dice.filter(d => !html.includes(d.name));
  expect(missing.map(d => d.name)).toEqual([]);

  // 名字有了不代表內容有了——描述才是玩家搜尋時會命中的東西。抽第一顆與最後一顆驗全文。
  for (const d of [dice[0]!, dice.at(-1)!]) {
    // 描述裡的 `#關鍵字` 會被包成連結、換行印成 `<br>`，所以比對純文字的第一段第一行就好（不含 # 與換行）。
    const plain = d.description.split('#')[0]!.split('\n')[0]!.trim();
    expect(html, `${d.name} 的描述沒進 HTML`).toContain(plain);
  }

  // 骰子以外的節點不該出現在圖鑑（Yuki 2026-08-22 指定：只要骰子本體）。
  const rune = tree.nodes.find(n => n.type === 'rune')!;
  expect(html).not.toContain(`>${rune.name}<`);
});

test('C2. 圖鑑篩選會隱藏卡片並更新計數；全部取消勾選＝不篩，不是一片空白', async ({ page }) => {
  await page.goto('/dice');
  const cards = page.locator('.dice-card');
  const count = page.locator('#codex-count');
  await expect(cards).toHaveCount(dice.length);
  await expect(count).toHaveText(String(dice.length));

  const natureCount = dice.filter(d => d.branch === 'nature').length;
  await page.uncheck('#codex-filters input[value="nature"]');
  await expect(count).toHaveText(String(dice.length - natureCount));
  await expect(page.locator('.dice-card[data-branch="nature"]:visible')).toHaveCount(0);

  // 全部取消勾選是使用者最容易踩到、又最像「站台壞了」的狀態：一個維度全不勾＝該維度不篩。
  for (const box of await page.locator('#codex-filters input[type=checkbox]').all()) {
    await box.uncheck();
  }
  await expect(count).toHaveText(String(dice.length));
  await expect(cards.first()).toBeVisible();
});

test('C3. 卡片裡的 #關鍵字 就地換頁：左右滑動過場、卡片高度不變、可以往下疊、← 與 Esc 都退得掉', { tag: '@mobile' }, async ({ page }) => {
  await page.goto('/dice');
  // 第一張「描述或覺醒裡有關鍵字」的卡片。底下的命中測試是在頁面內自己 click 的
  // （要在同一個 task 裡連續取樣），兩邊都用「第一個含 kw-link 的卡片」這個定義。
  const card = page.locator('.dice-card').filter({ has: page.locator('a.kw-link') }).first();
  const stage = card.locator('.card-term');
  const top = card.locator('.card-term-view[data-active]');
  const link = card.locator('a.kw-link').first();
  const term = (await link.getAttribute('data-term'))!;

  // 高度是這個設計唯一的硬性要求：全部卡片排在 CSS grid 裡，任何一張改高度都會推動整列。
  // ⚠️ 先等進場動畫收掉再量：動畫期間卡片掛著 transform，boundingBox 會帶次像素誤差，
  // 底下那條嚴格相等會假紅（2026-08-26 實測 368.8124694824219 vs 368.8125）。見 probe.ts。
  await settleEnter(page);
  const box = (await card.boundingBox())!;
  const before = box.height;
  await expect(stage).toBeHidden();

  // 過場真的有跑，用 transitionrun 事件證明，不去猜某個時間點該量到多少位移——
  // --slide-ease 的前段很快，靠取樣位移來斷言必然是不穩定的測試。
  await page.evaluate(() => {
    (window as unknown as { slides: string[] }).slides = [];
    document.addEventListener('transitionrun', event => {
      const el = event.target as HTMLElement;
      const kind = el.classList.contains('card-term-view') ? 'view'
        : el.classList.contains('dice-card-main') ? 'main' : '';
      if (kind) (window as unknown as { slides: string[] }).slides.push(`${kind}:${(event as TransitionEvent).propertyName}`);
    }, true);
  });

  // 過場全程都待在卡片裡：進場那一層是從卡片右緣外 100% 滑進來的，靠 overflow: hidden 裁掉。
  // 少了任一層裁切，滑入的內容會蓋到隔壁那張卡片上。取樣**必須緊接在 click 之後**、而且在
  // 動畫這 280ms 內連續抓——等其他斷言跑完再抓就已經停在原位，那條斷言會變成永遠為真的死碼。
  // 用命中測試而不是截圖：它會 respect 裁切，也不必去猜某個時間點畫面該長什麼樣。
  const probe = await page.evaluate(([x1, x2, y]) => new Promise<{ hits: string[]; durs: string[] }>(resolve => {
    const hits: string[] = [];
    const durs: string[] = [];
    const name = (el: Element | null) => (el ? `${el.className}` : 'null');
    const t0 = performance.now();
    const tick = () => {
      hits.push(name(document.elementFromPoint(x1, y)), name(document.elementFromPoint(x2, y)));
      const view = document.querySelector<HTMLElement>('.dice-card .card-term-view[data-active]');
      if (view) durs.push(getComputedStyle(view).transitionDuration);
      if (performance.now() - t0 < 300) requestAnimationFrame(tick);
      else resolve({ hits, durs });
    };
    const card = [...document.querySelectorAll('.dice-card')].find(c => c.querySelector('a.kw-link'))!;
    card.querySelector<HTMLElement>('a.kw-link')!.click();
    requestAnimationFrame(tick);
  }), [box.x + box.width + 12, box.x - 12, box.y + box.height / 2] as const);

  expect(probe.hits.length).toBeGreaterThan(10);
  for (const hit of probe.hits) {
    expect(hit, '過場的內容跑到卡片外面了').not.toContain('card-term-view');
    expect(hit, '過場的內容跑到卡片外面了').not.toContain('dice-card-main');
  }
  // 過場真的掛上去了。這一條是 2026-08-22 踩過的坑的防線：把 `.dice-card .slide-anim` 的
  // transition 改成 none，畫面就變成「起始位移停一格再瞬間跳回」，看起來像卡片內容飛出去，
  // 而標題、高度、焦點那些斷言全部照樣綠。⚠️ 一定要在動畫**進行中**取樣：收尾會把
  // `.slide-anim` 拿掉，事後再量一定是 0s，那樣寫出來的是一條永遠會紅的死斷言。
  expect(probe.durs.some(d => d !== '0s'), 'slide-anim 沒有掛上 transition，過場等於沒有').toBe(true);

  await expect(stage).toBeVisible();
  await expect(top.locator('.card-term-title')).toHaveText(`#${term}`);
  expect(page.url(), '就地換頁不該離開 /dice').toContain('/dice');
  // 這個詞就出現在這張卡片上，一定有搜尋入口；它是腳本組的連結，SEO-8 掃 HTML 看不到，在這裡守尾斜線。
  await expect(top.locator('.card-term-search')).toHaveAttribute('href', /^\/tree\/\?q=/);

  // 進場的那一層與退場的卡片本文都要跑 transform 過場（跟 /tree 的面板同一種左右切換）。
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { slides: string[] }).slides))
    .toEqual(expect.arrayContaining(['view:transform', 'main:transform']));
  // 過場結束後停在原位，沒有殘留的 inline transform。
  await expect
    .poll(() => page.evaluate(() => {
      const el = document.querySelector<HTMLElement>('.dice-card .card-term-view[data-active]')!;
      return new DOMMatrixReadOnly(getComputedStyle(el).transform).m41;
    }))
    .toBe(0);
  expect((await card.boundingBox())!.height).toBe(before);
  // 「哪些節點用到」不列在這裡，只給一個把玩家帶去骰子樹的入口。
  await expect(stage).not.toContainText('個節點用到');

  // 解釋裡再引用到的詞可以繼續往下疊，← 一層層退回來（跟 /tree 的面板同一種操作感）。
  const nested = top.locator('a.kw-link').first();
  if (await nested.count() > 0) {
    const nestedTerm = (await nested.getAttribute('data-term'))!;
    await nested.click();
    await expect(top.locator('.card-term-title')).toHaveText(`#${nestedTerm}`);
    // 疊到第二層時，畫面上只能有一個「現在這層」。
    await expect(card.locator('.card-term-view[data-active]')).toHaveCount(1);
    expect((await card.boundingBox())!.height).toBe(before);
    await top.locator('.card-term-back').click();
    await expect(top.locator('.card-term-title')).toHaveText(`#${term}`);
  }

  // Esc 一次關掉整疊，而且焦點回到原本那個連結。
  await page.keyboard.press('Escape');
  await expect(stage).toBeHidden();
  await expect(link).toBeFocused();
  expect((await card.boundingBox())!.height).toBe(before);
});

test('C3b. 沒有 JS 時 #關鍵字 仍然是一條連得到詞條頁的連結', async ({ request }) => {
  // 就地換頁是 JS 攔下來的（preventDefault），底下的 href 一定要是真的——不然關掉 JS
  // 或腳本還沒載入時，那些標記就是一堆點不動的字。
  // 錨點有沒有落在真的詞條上由 C3d 逐條驗（含 /dice）。
  const html = await (await request.get('/dice')).text();
  const links = kwLinks(html);
  expect(links.length).toBeGreaterThan(0);
  for (const { href } of links) {
    expect(href).toMatch(/^\/guide\/keywords\/#[A-Za-z][A-Za-z0-9_-]*$/);
  }
  // 每一個標記都要有官方色。別名（播種／傳送）曾經是全站唯二沒有顏色的標記——
  // renderTaggedText 給的詞彙表不含別名，查不到就不上色，看起來像另一種東西。
  const uncoloured = [...html.matchAll(/<a class="kw-link"[^>]*>(#[^<]+)<\/a>/g)]
    .filter(m => !m[0].includes('style="color:'))
    .map(m => m[1]);
  expect(uncoloured, '這些標記沒有官方色').toEqual([]);
});

test('C3d. 每個會印 #關鍵字 的頁面，每條連結都落在詞彙頁上真的詞條', async ({ request }) => {
  // 錨點對錯時，沒有 JS（或中鍵另開）的人只會停在頁頂；抽查一條守不住——錯的那條剛好不是第一條時照樣綠。
  // 這幾頁都走同一支 renderStaticText()，各自餵自己的文字；詞彙頁本身的解釋裡也有巢狀標記。
  // /tactic、/rift-shop 目前的資料沒有標記（0 條），但文字一改就會長出來，所以照樣掃、不要求每頁都有。
  const pages = ['/dice', '/tactic', '/boss', '/rift-shop', '/relic', KEYWORDS_PATH];
  const htmls = await Promise.all(pages.map(async p => (await request.get(p)).text()));
  const anchors = termAnchors(htmls[pages.indexOf(KEYWORDS_PATH)]!);
  expect(anchors.size, '詞彙頁上一個詞條都沒抓到——正則或頁面輸出改了').toBeGreaterThan(0);
  let total = 0;
  pages.forEach((path, i) => {
    const links = kwLinks(htmls[i]!);
    total += links.length;
    const broken = links.filter(({ href }) =>
      !href.startsWith(`${KEYWORDS_PATH}#`) || !anchors.has(href.slice(KEYWORDS_PATH.length + 1)));
    expect(broken, `${path} 上這些 #關鍵字 連到不存在的詞條`).toEqual([]);
  });
  expect(total, '一條 #關鍵字 都沒有——正則或頁面輸出改了').toBeGreaterThan(0);
});

test('C3c. 同時只開一張卡片：換一張會收掉前一張，Esc 關的是使用者正在看的那張', async ({ page }) => {
  // 先前的寫法是「抓 DOM 裡第一張開著的卡片」，於是在第二張按 Esc，關掉的是第一張、
  // 焦點還被丟到第一張的連結上（2026-08-22 code review 抓到）。與其去猜使用者在看哪一張，
  // 不如讓「開著的」永遠只有一張。
  await page.goto('/dice');
  const withKw = page.locator('.dice-card').filter({ has: page.locator('a.kw-link') });
  const first = withKw.nth(0);
  const second = withKw.nth(1);
  const secondLink = second.locator('a.kw-link').first();

  await first.locator('a.kw-link').first().click();
  await expect(first.locator('.card-term')).toBeVisible();

  await secondLink.click();
  await expect(second.locator('.card-term')).toBeVisible();
  await expect(first.locator('.card-term'), '換一張卡片時前一張要收掉').toBeHidden();
  // 前一張要真的回到本文狀態，不是只把舞台藏起來——本文若留在 visibility:hidden，那張卡片
  // 會變成一塊空白。
  await expect(first.locator('.dice-card-main')).toBeVisible();

  await page.keyboard.press('Escape');
  await expect(second.locator('.card-term')).toBeHidden();
  await expect(secondLink, 'Esc 之後焦點要回到剛才點的那個連結').toBeFocused();
});

test('C4. 導覽列的「遊戲介紹」選單能用鍵盤開、Esc 關，且焦點回到觸發它的地方', { tag: '@mobile' }, async ({ page }) => {
  await page.goto('/');
  const menu = page.locator('#site-nav .nav-menu');
  const summary = menu.locator('summary');

  await summary.focus();
  await page.keyboard.press('Enter');
  await expect(menu).toHaveAttribute('open', '');
  await expect(menu.locator('a[href="/guide/keywords/"]')).toBeVisible();

  await page.keyboard.press('Escape');
  await expect(menu).not.toHaveAttribute('open', '');
  // 焦點掉回 <body> 的話，下一次 Tab 會從整頁最上面重新開始，鍵盤使用者等於被丟回原點。
  await expect(summary).toBeFocused();
});

test('C5. 首頁的更新日誌顯示最新 3 筆，且資料條目的版本戳記與資料正本一致', async ({ page }) => {
  await page.goto('/');
  const entries = page.locator('.home-changelog .log-entry');
  await expect(entries).toHaveCount(3);

  // 規則 20 在 CI 擋的是同一件事，但那是對著檔案驗的；這一條驗的是「玩家真的看得到」。
  const stamp = page.locator('.home-changelog .log-stamp').first();
  await expect(stamp).toContainText(`v${tree.meta.gameVersion}`);
  // 資源包版本 2026-08-22 起不上頁面（Yuki 指定：玩家不需要知道資料抄自哪一版資源包）。
  // 它仍然在 data/changelog.json 裡給規則 20 用——這條反向守著「別又把它印回去」。
  // ⚠️ 2026-09-06 起資源包欄位直接寫遊戲版本（兩者相同），字串比對分不出是誰印的，
  // 所以只在兩者不同時才用字串守，另外守「資源包」這個詞不出現。
  if (tree.meta.gameBundle !== tree.meta.gameVersion) await expect(stamp).not.toContainText(tree.meta.gameBundle);
  await expect(stamp).not.toContainText('資源包');
  await expect(entries.first().locator('time')).toHaveAttribute('datetime', /^\d{4}-\d{2}-\d{2}$/);
});

test('C6. 篩選切換鈕外觀是按鈕、骨子裡仍是 checkbox：鍵盤操作得動，「全部」把五系開回來', async ({ page }) => {
  await page.goto('/dice');
  const count = page.locator('#codex-count');
  const all = page.locator('#codex-all');
  await expect(all).toHaveAttribute('data-active', '');

  for (const v of ['nature', 'magic', 'chaos']) {
    await page.uncheck(`#codex-filters input[value="${v}"]`);
  }
  await expect(count).not.toHaveText(String(dice.length));
  await expect(all).not.toHaveAttribute('data-active', '');

  await all.click();
  await expect(count).toHaveText(String(dice.length));
  await expect(all).toHaveAttribute('data-active', '');

  // ⚠️ 這一段守的是「切換鈕不能只有滑鼠能用」。checkbox 被 CSS 攤平成整顆鈕的大小、
  // opacity: 0——它必須還在 Tab 順序裡、按 Space 還要切換得動。改成 display: none 或
  // visibility: hidden 就會在這裡紅。
  const nature = page.locator('#codex-filters input[value="nature"]');
  await nature.focus();
  await expect(nature).toBeFocused();
  await page.keyboard.press(' ');
  await expect(nature).not.toBeChecked();
  await expect(count).toHaveText(String(dice.length - dice.filter(d => d.branch === 'nature').length));

  // 焦點框要畫在整顆鈕上：checkbox 自己是透明的，框在它身上等於看不見。
  const chip = page.locator('.chip[data-branch="nature"]');
  const outline = await chip.evaluate(el => getComputedStyle(el).outlineStyle);
  expect(outline, '鍵盤焦點時整顆鈕沒有外框').not.toBe('none');

  // 選中與否要看得出來：開著的鈕框亮一階（--muted）、底亮起來，「哪一系」由色點的分支色光暈承擔。
  await page.keyboard.press(' ');
  await expect(nature).toBeChecked();
  const [onBorder, branch] = [await resolveColor(page, '--muted'), await resolveColor(page, '--nature')];
  // ⚠️ 一定要 poll。邊框色有 120ms 的過場，按完 Space 立刻讀會讀到中途的混色
  // （實測 rgb(151,79,97)，介於 --border 與 --nature 之間），寫成一次性斷言會偶爾紅。
  await expect
    .poll(() => chip.evaluate(el => getComputedStyle(el).borderTopColor), {
      message: '開啟中的切換鈕的框不是 --muted',
    })
    .toBe(onBorder);
  await expect
    .poll(() => chip.locator('.branch-dot').evaluate(el => getComputedStyle(el).boxShadow), {
      message: '開啟中的切換鈕色點沒有分支色光暈',
    })
    .toContain(branch);
});

// ---------------------------------------------------------------------------
// 官方數值面板（2026-08-24）
//
// ⚠️ 這一塊的斷言一律要加 `useInnerText`：`toHaveText` 預設讀 textContent，而四個檔位的值
// 全部都是真的文字節點（只有一個被 CSS 顯示出來）。不加的話拿到的是「攻擊力 15075022502850」
// ——而它**仍然會通過** /攻擊力\s*150/ 這種樣式，等於什麼都沒驗。
//
// 這一塊的實作是**純 CSS**（四個檔位的值都是真的文字節點，`:has()` ＋ radio 決定顯示哪一個），
// 所以它會壞的地方跟 JS 版完全不同：不是「腳本沒跑」，而是「選擇器沒選中」「radio 分組錯了」
// 「值沒進 HTML」。單元測試看得到 statValue()／isFixed()，看不到這三件的任何一件。
// ---------------------------------------------------------------------------

test('C7. 每顆骰子的四個檔位數值全部是伺服器輸出的 HTML', async ({ request }) => {
  const res = await request.get('/dice');
  const html = await res.text();

  // 抽三顆有代表性的：火骰子（四檔都不同）、鐵甲骰子（sheet3 獨有的第 4 項）、
  // 原子骰子（成長只在骰點軸，Lv.15 與基礎值同；PR #61 之前這兩格是官方沒填的「待實測」）。
  // 四檔的值都必須真的在 HTML 裡，不是靠 JS 算出來的
  // ——用 JS 換 textContent 的話另外三檔搜尋引擎一個字都拿不到，而那正是這一頁存在的理由。
  for (const v of ['150', '750', '2250', '2850']) expect(html, `火骰子攻擊力 ${v}`).toContain(`>${v}<`);
  expect(html, '鐵甲骰子的首領傷害倍率（只在官方強化分頁上，不在基本面板）').toContain('首領傷害倍率');
  expect(html, '原子骰子的旋轉速度在 7 骰點是 4.6s（PR #61 依客戶端解包表補上）').toContain('>4.6s<');
  expect(html, '「待實測」已無樣本，出現就代表有人把佔位文字帶回畫面').not.toContain('待實測');

  // 「局內升級」按住才顯示的 (+150) 也要進 HTML（CSS 只管看不看得見）。
  // ⚠️ 切出火骰子那一張再比對：D200／D203 也是攻擊力 +150，對整頁比會被別張卡片救回來。
  const fire = html.slice(html.indexOf('id="n1001"'), html.indexOf('</article>', html.indexOf('id="n1001"')));
  expect(fire, '火骰子卡片要有局內升級按鈕').toContain('局內升級');
  expect(fire, '火骰子每升 1 級攻擊力 +150').toMatch(/class="stat-up"[^>]*>\+150</);
  expect(fire, '火骰子每升 1 級範圍傷害 +80%').toMatch(/class="stat-up"[^>]*>\+80%</);

  // 目標與備註也要在，那是基本面板的一部分。
  expect(html).toContain('高生命值');
  expect(html).toContain('技能物件型，無標準基本攻擊');

  // 反向斷言：官方分頁的備註欄混了一條**資料表作者自己的校訂記錄**（D401 吞噬骰子的
  // 「原始目標文本：範圍前」＝官方原文寫「範圍前」、那一欄被正規化成「範圍內」）。
  // 那是給維護者看的，印在卡片上對玩家只會像個錯字（2026-08-24 Yuki 回報）。
  // 這條守著「別又把整欄照抄回去」。
  expect(html, '資料表的校訂記錄不可以印給玩家').not.toContain('原始目標文本');
  expect(html, '吞噬骰子的目標是正規化過的「範圍內」').toContain('範圍內');
});

const CODEX_LANGS = [
  { tag: '', path: '/dice', fire: '火骰子', atk: '攻擊力', spd: '攻擊速度' },
  { tag: ' [en]', path: '/en/dice/', fire: 'Fire Dice', atk: 'Attack Power', spd: 'Attack Speed' },
] as const;

for (const L of CODEX_LANGS) test(`C7b. 「局內升級」按住時數值左邊浮出每級增減、不佔版面，放開就收${L.tag}`, { tag: '@mobile' }, async ({ page, isMobile }) => {
  await page.goto(L.path);
  const card = page.locator('#n1005');   // 風骰子：攻擊力 +100、攻擊速度 -0.025s
  const up = (label: string) => card.locator('.stat-pill', { hasText: label }).locator('.stat-v > [data-m]:visible .stat-up');
  const btn = card.locator('.stat-up-btn');
  await card.scrollIntoViewIfNeeded();
  await expect(card.locator('.stat-up:visible')).toHaveCount(0);
  const box = (await btn.boundingBox())!;
  const pt = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  // 量「卡片內」的版面：數值區塊相對卡片的位置與尺寸、卡片本身的尺寸。卡片的絕對 y 會被
  // 進場動畫與桌機 hover 浮起（2px）帶著動，跟小標佔不佔版面無關，不拿來比。
  // ⚠️ 兩個矩形要在同一幀量（一次 evaluate）：分兩次 boundingBox() 的話，中間那一幀卡片還在動就會差幾 px。
  const layout = () => card.evaluate(c => {
    const a = c.getBoundingClientRect();
    const p = c.querySelector('.stat-pills')!.getBoundingClientRect();
    return { cardW: a.width, cardH: a.height, dx: p.x - a.x, dy: p.y - a.y, w: p.width, h: p.height };
  });
  const before = await layout();
  const cdp = isMobile ? await page.context().newCDPSession(page) : null;
  const press = async () => {
    if (cdp) await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [pt] });
    else { await page.mouse.move(pt.x, pt.y); await page.mouse.down(); }
  };
  const lift = async () => {
    if (cdp) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    else await page.mouse.up();
  };

  await press();
  await expect(up(L.atk)).toHaveText('+100');
  await expect(up(L.spd)).toHaveText('-0.025s');
  // 不佔版面：數值區塊與整張卡片的尺寸一個像素都不變
  expect(await layout()).toEqual(before);
  // 小標在同一列、緊貼在數值左邊：純文字，--bonus 色，沒有框也沒有影子。
  const look = await up(L.atk).evaluate(el => {
    const c = getComputedStyle(el);
    const b = el.getBoundingClientRect();
    const v = el.closest('[data-m]')!.firstChild!;
    const r = document.createRange(); r.selectNodeContents(v);
    const t = r.getBoundingClientRect();
    return {
      color: c.color, shadow: c.boxShadow, borders: [c.borderTopWidth, c.borderRightWidth, c.borderBottomWidth, c.borderLeftWidth],
      badge: { l: b.left, r: b.right, t: b.top, b: b.bottom }, text: { l: t.left, t: t.top, b: t.bottom },
    };
  });
  expect(look.color, '小標不是 --bonus').toBe(await resolveColor(page, '--bonus'));
  expect(look.shadow, '小標還有影子').toBe('none');
  expect(look.borders, '小標還有框').toEqual(['0px', '0px', '0px', '0px']);
  expect(look.badge.r, '小標沒有排在數值左邊').toBeLessThanOrEqual(look.text.l + 0.5);
  expect(look.text.l - look.badge.r, '小標離數值太遠').toBeLessThan(16);
  expect(Math.min(look.badge.b, look.text.b) - Math.max(look.badge.t, look.text.t), '小標跟數值不在同一列').toBeGreaterThan(0);
  await lift();
  await expect(card.locator('.stat-up:visible')).toHaveCount(0);

  if (!isMobile) {
    // 7 骰點：攻擊間隔的增減 ÷ 7
    await card.locator('.stat-modes input[value="dice7"]').check();
    await press();
    await expect(up(L.spd)).toHaveText('-0.0036s');
    await lift();
    await card.locator('.stat-modes input[value="base"]').check();
  }

  // 列的中間夠不夠放：全部卡片 × 四個檔位，小標不可以壓到同一列的名稱，也不可以超出數值區塊。
  // 直接掛 data-holding（按住的判定本身上面驗過了），不逐張用滑鼠按。
  const sweep = await page.evaluate(() => {
    const modes = ['base', 'dice7', 'lv15', 'lv15dice7'];
    const bad: string[] = [];
    let seen = 0;
    for (const c of document.querySelectorAll('.dice-card')) {
      const stats = c.querySelector('.dice-stats');
      if (stats === null) continue;
      stats.setAttribute('data-holding', '');
      const block = stats.querySelector('.stat-pills')!.getBoundingClientRect();
      for (const m of modes) {
        (stats.querySelector(`.stat-modes input[value="${m}"]`) as HTMLInputElement).checked = true;
        for (const li of stats.querySelectorAll('.stat-pill')) {
          const up = li.querySelector(`.stat-v > [data-m="${m}"] .stat-up`);
          if (up === null) continue;
          seen++;
          const u = up.getBoundingClientRect();
          const k = li.querySelector('.stat-k')!.getBoundingClientRect();
          if (u.left < k.right + 4 || u.left < block.left)
            bad.push(`${c.querySelector('h3')?.textContent}／${li.querySelector('.stat-k')?.textContent}／${m}：${up.textContent}`);
        }
      }
      (stats.querySelector('.stat-modes input[value="base"]') as HTMLInputElement).checked = true;
      stats.removeAttribute('data-holding');
    }
    return { bad, seen };
  });
  expect(sweep.seen, '一個小標都沒掃到，選擇器對不上').toBeGreaterThan(100);
  expect(sweep.bad, '小標壓到名稱（或超出數值區塊）的列').toEqual([]);
});

for (const L of CODEX_LANGS) test(`C8. 切檔只換數字：每張卡片的數值區塊高度在四個檔位全都不動，也沒有任何一列折成兩行${L.tag}`, { tag: '@mobile' }, async ({ page }) => {
  await page.goto(L.path);
  const card = page.locator('.dice-card').filter({ hasText: L.fire }).first();
  const pills = card.locator('.stat-pill');

  // 先驗一次真的使用者動線：點下去、數字換掉、pill 數量與卡片高度不變。
  const before = { count: await pills.count(), h: (await card.boundingBox())!.height };
  await expect(pills.first()).toHaveText(new RegExp(`${L.atk}\\s*150`), { useInnerText: true });
  await card.locator('.stat-modes input[value="lv15dice7"]').check();
  await expect(pills.first()).toHaveText(new RegExp(`${L.atk}\\s*2850`), { useInnerText: true });
  expect(await pills.count(), 'pill 數量不可以隨檔位改變').toBe(before.count);
  // ⚠️ 這裡不可以用 toBe：boundingBox 回的是裝置像素換算後的浮點數，同一個版面重量一次就會
  // 差到 3e-5（實測 424.625 vs 424.6249694824219）。用嚴格相等的話這一行會在版面完全沒變時
  // 隨機紅，而且會**搶在下面那段全站掃描之前**紅掉——真正的成因反而看不到。
  expect((await card.boundingBox())!.height, '卡片高度不可以隨檔位改變').toBeCloseTo(before.h, 1);
  await card.locator('.stat-modes input[value="base"]').check();

  // ⚠️ 上面那一張擋不住這條規則真正會壞的地方。2026-08-24 的 /code-review 實測：**火骰子
  // 從來不會 reflow**（四個檔位都是 2 列），而真正會的是尖刺骰子（攻擊力 750 → 15750 讓
  // pill 區塊 68px → 106px）。卡片排在 CSS grid 的同一列裡，它一變高就把火骰子與花骰子
  // 一起從 424.6px 撐到 462.7px——**使用者根本沒去動那兩張**。只量一張卡片＝假通過。
  //
  // 所以掃全部卡片 × 四個檔位。用 page.evaluate 直接改 checked 而不是逐張逐檔用 Playwright
  // 點擊：後者在這套測試裡要跑兩分鐘。（沒有 JS 也切得動這件事由 C11 守。）
  const result = await page.evaluate(() => {
    const modes = ['base', 'dice7', 'lv15', 'lv15dice7'];
    const bad: string[] = [];
    const wrapped: string[] = [];
    let measured = 0;
    let anyValueChanged = false;
    for (const c of document.querySelectorAll('.dice-card')) {
      const block = c.querySelector('.stat-pills');
      if (block === null) continue;
      measured++;
      // 一項一列：名稱與數值都不折行，所以每一列的高度就是一行字。
      // ⚠️ 光量高度擋不到真正會壞的樣子：兩邊都是 nowrap，放不下時不是變高，而是數值被擠出右緣、
      // 被卡片的 overflow: hidden 裁掉。所以另外量幾何：數值不超出數值區塊、名稱不壓到數值。
      // ⚠️ 右緣要跟區塊（ul）比，不能跟這一列（li）比：li 是 grid 項目，內容放不下時它自己會跟著變寬。
      const edge = block.getBoundingClientRect().right;
      for (const li of block.querySelectorAll<HTMLElement>('.stat-pill')) {
        const line = parseFloat(getComputedStyle(li).lineHeight);
        const row = li.getBoundingClientRect();
        const k = li.querySelector('.stat-k')!.getBoundingClientRect();
        const v = li.querySelector('.stat-v')!.getBoundingClientRect();
        if (row.height > line * 1.5 || v.right > edge + 0.5 || k.right > v.left)
          wrapped.push(`${c.querySelector('h3')?.textContent}／${li.querySelector('.stat-k')?.textContent}`);
      }
      const first = c.querySelector('.stat-v') as HTMLElement | null;
      const seen = new Set<string>();
      const heights = new Set<number>();
      for (const m of modes) {
        (c.querySelector(`.stat-modes input[value="${m}"]`) as HTMLInputElement).checked = true;
        heights.add(Math.round(block.getBoundingClientRect().height));
        const shown = first?.querySelector(`[data-m="${m}"]`)?.textContent;
        if (shown !== undefined && shown !== null) seen.add(shown);
      }
      if (seen.size > 1) anyValueChanged = true;
      (c.querySelector('.stat-modes input[value="base"]') as HTMLInputElement).checked = true;
      if (heights.size > 1) {
        bad.push(`${c.querySelector('h3')?.textContent} ${[...heights].join('→')}`);
      }
    }
    return { bad, wrapped, measured, anyValueChanged };
  });

  // 前提斷言：每顆骰子都掃到了，而且四個檔位真的有值在變。少了這兩行，選擇器哪天改名之後
  // 這條測試會掃到 0 張卡片、然後「通過」。
  expect(result.measured, `應該掃到 ${dice.length} 張卡片（每顆骰子一張）`).toBe(dice.length);
  expect(result.anyValueChanged, '四個檔位應該真的有值不一樣，否則這條在量一個不會動的東西').toBe(true);
  expect(result.bad, '數值區塊高度隨檔位改變的卡片').toEqual([]);
  expect(result.wrapped, '放不下的數值列（折行、數值超出右緣、或名稱壓到數值）').toEqual([]);
});

test('C9. 不隨骰點或強化改變的項目，切到別的檔會淡下去', async ({ page }) => {
  await page.goto('/dice');
  const card = page.locator('.dice-card').filter({ hasText: '火骰子' }).first();
  const fixed = card.locator('.stat-pill.is-fixed').first();   // 目標
  const scaling = card.locator('.stat-pill:not(.is-fixed)').first(); // 攻擊力

  // 基礎檔＝遊戲內面板的樣子，所有項目一律等重。
  await expect(fixed).toHaveCSS('opacity', '1');

  await card.locator('.stat-modes input[value="dice7"]').check();
  // 「這幾項剛才沒有跟著變」靠淡化講，不另外寫字。
  await expect(fixed).not.toHaveCSS('opacity', '1');
  await expect(scaling).toHaveCSS('opacity', '1');
});

test('C10. 每張卡片是獨立的一組：切一張不會動到別張', async ({ page }) => {
  await page.goto('/dice');
  const fire = page.locator('.dice-card').filter({ hasText: '火骰子' }).first();
  const poison = page.locator('.dice-card').filter({ hasText: '毒骰子' }).first();

  await fire.locator('.stat-modes input[value="lv15dice7"]').check();

  // radio 的 name 要是全頁唯一的。忘了帶節點 id 的話全部卡片會變成同一組，
  // 切一張把其他卡片的選取狀態一起清掉——而畫面上「數字沒變」跟「這顆本來就不會變」
  // 長得一模一樣，只有另一張卡片的 checked 狀態會說話。
  await expect(poison.locator('.stat-modes input[value="base"]')).toBeChecked();
  await expect(poison.locator('.stat-pill').first()).toHaveText(/攻擊力\s*100/, { useInnerText: true });
  await expect(fire.locator('.stat-pill').first()).toHaveText(/攻擊力\s*2850/, { useInnerText: true });
});

test('C11. 沒有 JS 時檔位照樣切得動（整塊是純 CSS）', async ({ browser }) => {
  // 這一頁的其他互動（篩選、#關鍵字 就地視圖）沒有 JS 就不會動，數值面板刻意不是那樣：
  // 它是這一頁唯一一個「沒有腳本也完整可用」的控制項。有人哪天把它改成 JS 換 textContent，
  // 畫面上完全看不出差別，只有這條會紅。
  const ctx = await browser.newContext({ javaScriptEnabled: false });
  const page = await ctx.newPage();
  await page.goto('/dice');
  const card = page.locator('.dice-card').filter({ hasText: '火骰子' }).first();

  await expect(card.locator('.stat-pill').first()).toHaveText(/攻擊力\s*150/, { useInnerText: true });
  await card.locator('.stat-modes input[value="lv15dice7"]').check();
  await expect(card.locator('.stat-pill').first()).toHaveText(/攻擊力\s*2850/, { useInnerText: true });
  await ctx.close();
});

test('C14. 檔位分頁：選中的是 --fg 底線與 --fg 字，沒選的是透明底線與 --muted 字；局內升級是小號次按鈕', { tag: '@mobile' }, async ({ page }) => {
  await page.goto('/dice');
  const card = page.locator('.dice-card').filter({ hasText: '火骰子' }).first();
  const [fg, muted, s2, strong] = [
    await resolveColor(page, '--fg'), await resolveColor(page, '--muted'),
    await resolveColor(page, '--surface-2'), await resolveColor(page, '--border-strong'),
  ];
  const tabs = () => card.locator('.stat-modes label').evaluateAll(els => els.map(el => {
    const c = getComputedStyle(el);
    return {
      on: (el.querySelector('input') as HTMLInputElement).checked,
      line: c.borderBottomColor, lineW: c.borderBottomWidth, color: c.color, bg: c.backgroundColor,
      sides: [c.borderTopWidth, c.borderRightWidth, c.borderLeftWidth], size: c.fontSize,
    };
  }));
  const check = async (which: number): Promise<void> => {
    // 字色與底線有過場，等它落定再比。
    await expect.poll(async () => (await tabs())[which]!.color, { message: '選中的分頁字色不是 --fg' }).toBe(fg);
    const t = await tabs();
    expect(t.length, '應該有四個檔位').toBe(4);
    for (const [i, tab] of t.entries()) {
      expect(tab.on, `第 ${i} 顆的選中狀態不對`).toBe(i === which);
      expect(tab.lineW, '分頁底線不是 2px').toBe('2px');
      expect(tab.sides, '分頁除了底線還有別的框').toEqual(['0px', '0px', '0px']);
      expect(tab.bg, '分頁有底色').toBe('rgba(0, 0, 0, 0)');
      expect(tab.line, i === which ? '選中的底線不是 --fg' : '沒選的底線不是透明').toBe(i === which ? fg : 'rgba(0, 0, 0, 0)');
      if (i !== which) await expect.poll(async () => (await tabs())[i]!.color, { message: '沒選的分頁字色不是 --muted' }).toBe(muted);
    }
  };
  await check(0);
  await card.locator('.stat-modes input[value="dice7"]').check();
  await check(1);

  const btn = await card.locator('.stat-up-btn').evaluate(el => {
    const c = getComputedStyle(el);
    return { cls: el.className, bg: c.backgroundColor, border: c.borderTopColor, size: c.fontSize };
  });
  expect(btn.cls, '局內升級不是次按鈕').toContain('btn-alt');
  expect(btn.bg, '局內升級的底不是 --surface-2').toBe(s2);
  expect(btn.border, '局內升級的框不是 --border-strong').toBe(strong);
  expect(btn.size, '局內升級的字級跟分頁不一樣').toBe((await tabs())[0]!.size);

  // 點擊範圍：分頁的字很短（「基礎」只有兩個字寬），分頁之間的空隙也要點得到，不是死區。
  const hit = await card.locator('.stat-modes label').first().evaluate(el => {
    const r = el.getBoundingClientRect();
    const at = document.elementFromPoint(r.right + 3, r.top + r.height / 2);
    return at?.matches('.stat-tab input') ?? false;
  });
  expect(hit, '分頁右邊 3px 的空隙點不到任何一個分頁').toBe(true);
});

test('C15. 檔位分頁的鍵盤：一個 Tab 停留點、方向鍵換檔、看得到焦點框', async ({ page }) => {
  await page.goto('/dice');
  const card = page.locator('.dice-card').filter({ hasText: '火骰子' }).first();
  await card.locator('.stat-modes input[value="base"]').focus();
  await page.keyboard.press('ArrowRight');
  await expect(card.locator('.stat-modes input[value="dice7"]')).toBeChecked();
  await expect(card.locator('.stat-modes input[value="dice7"]')).toBeFocused();
  const outline = await card.locator('.stat-modes label').nth(1).evaluate(el => getComputedStyle(el).outlineStyle);
  expect(outline, '用鍵盤換到的分頁沒有焦點框').not.toBe('none');
  await page.keyboard.press('Tab');
  await expect(card.locator('.stat-up-btn'), 'Tab 沒有離開這組分頁（四顆 radio 應該只有一個停留點）').toBeFocused();
});

test('C16. 高對比：選中的檔位分頁跟沒選的分得出來', async ({ page }) => {
  await page.emulateMedia({ forcedColors: 'active' });
  await page.goto('/dice');
  const lines = await page.locator('.dice-card').first().locator('.stat-modes label')
    .evaluateAll(els => els.map(el => getComputedStyle(el).borderBottomColor));
  expect(lines.length).toBe(4);
  expect(lines[0], '高對比模式下選中與沒選的底線同色').not.toBe(lines[1]);
  expect(new Set(lines.slice(1)).size, '沒選的三顆應該同色').toBe(1);
});

test('C13. 圖鑑卡片的圖示指向 3D 骰子圖，而且每一張都真的載得到', async ({ page }) => {
  // 2026-09-21 換圖之後的第一道防線，判準跟 /board 的 B0d 一樣：src 對得上正則不代表圖真的
  // 存在——對應表打錯一個字或 build:data 漏轉一張，畫面上就是一張破圖，而 `naturalWidth`
  // 是 0。⚠️ 單元測試（規則 30）驗的是「對應表 ↔ 來源 PNG」，驗不到「WebP 有沒有被轉出來、
  // 網址組得對不對」——那兩件事只有真的去載才會說話。
  await page.goto('/dice');

  const imgs = page.locator('.dice-card header img');
  await expect(imgs).toHaveCount(dice.length);

  const srcs = await imgs.evaluateAll(els => els.map(el => el.getAttribute('src')));
  for (const src of srcs) {
    // ⚠️ 指向 `/assets/icons/`（骰子樹的節點圖，有底板）也是一張載得到的圖，所以路徑本身
    // 要驗：接錯的話畫面上只是「圖鑑的骰子變回有底板的那張」，其餘每條測試都不會紅。
    expect(src, `${src} 沒有指向 /dice 專用的 3D 骰子圖路徑`).toMatch(/^\/assets\/dice3-icons\/[0-9a-f]{12}\.webp$/);
  }
  // 47 顆骰子各一張圖，不准有兩張重複（規則 30(g) 守資料那一側，這裡守畫面那一側）。
  expect(new Set(srcs).size).toBe(dice.length);

  // 卡片是 loading="lazy" 而網格大半在可視範圍外，不強制 eager 的話量到的 naturalWidth
  // 只會是「還沒載入」而不是「載入失敗」（同 B0d 與 battle.spec 的 B5 記過的坑）。
  await imgs.evaluateAll(els => { for (const el of els) (el as HTMLImageElement).loading = 'eager'; });
  await expect.poll(() => imgs.evaluateAll(els => els.every(el => (el as HTMLImageElement).complete))).toBe(true);

  const sizes = await imgs.evaluateAll(els => els.map(el => {
    const img = el as HTMLImageElement;
    return { w: img.naturalWidth, h: img.naturalHeight, attrW: img.width, attrH: img.height };
  }));
  for (let i = 0; i < sizes.length; i++) {
    const s = sizes[i]!;
    // complete === true 但 naturalWidth === 0 正是「請求發出去了、但圖是破的（404 等）」的訊號。
    expect(s.w, `第 ${i} 張（src=${srcs[i]}）naturalWidth 是 0——圖沒有真的載到，是破圖`).toBeGreaterThan(0);
    // 顯示尺寸是 CSS 的 3rem 方框（48px）＋ object-fit: contain，圖不准被拉伸：版面尺寸
    // 是正方形，而這批來源長寬比不統一，contain 一旦被改成 fill／cover 骰子就會被壓扁或裁角。
    expect(s.attrW, `第 ${i} 張的版面寬不是 3rem`).toBe(48);
    expect(s.attrH, `第 ${i} 張的版面高不是 3rem`).toBe(48);
    // 3rem 顯示 ＋ 高 DPI 要 2 倍，來源解析度必須撐得住（同規則 7(e) 的判準）。
    expect(Math.max(s.w, s.h), `第 ${i} 張的解析度 ${s.w}×${s.h} 撐不住 3rem 的 2 倍顯示`).toBeGreaterThanOrEqual(96);
  }
});

// --- 篩選時卡片重排（FLIP：src/lib/flip.ts ＋ dice.astro 的篩選腳本）---
// 動畫掛在真的卡片上（Element.animate），所以用 getAnimations() 量。點擊與讀取放在同一個 evaluate：
// 中間隔一次往返的話，讀到的就不是第 0 毫秒的狀態。

interface CardAnim {
  id: string;
  kind: 'move' | 'enter' | '?';
  duration: number;
  easing: string;
  /** 這張卡此刻在螢幕上的位置，跟它在點擊前的位置差多少 px（點擊前是藏著的就沒有）。 */
  drift: number | null;
}

/** 在頁面裡執行的共用片段：`act` 之前記下每張卡的位置，`act` 之後回傳正在跑的卡片動畫。 */
const FLIP_PROBE = `(act) => {
  const cards = [...document.querySelectorAll('.dice-card')];
  const before = new Map(cards.filter(c => !c.hidden).map(c => [c, c.getBoundingClientRect()]));
  const running = () => document.getAnimations().filter(a => a.effect && cards.includes(a.effect.target));
  const flying = running().map(a => a.effect.target.id);
  const scrollBefore = Math.round(scrollY);
  act();
  // 先讀 scrollY 再量位置：瀏覽器若有還沒套用的捲動調整，要在量之前就落地。
  const scrollAfter = Math.round(scrollY);
  const anims = running().map(a => {
    const card = a.effect.target, frame = a.effect.getKeyframes()[0] || {}, now = card.getBoundingClientRect(), was = before.get(card);
    return { id: card.id, kind: 'transform' in frame ? 'move' : 'opacity' in frame ? 'enter' : '?',
      duration: a.effect.getTiming().duration, easing: a.effect.getTiming().easing,
      drift: was ? Math.hypot(now.left - was.left, now.top - was.top) : null };
  });
  // 點之前就在視窗裡、現在還看得到的卡片，此刻在螢幕上離原位最遠多少 px（動畫都還在第 0 毫秒）。
  const jump = Math.max(0, ...cards.filter(c => !c.hidden && before.has(c)).map(c => {
    const was = before.get(c), now = c.getBoundingClientRect();
    return was.bottom > 0 && was.top < innerHeight ? Math.hypot(now.left - was.left, now.top - was.top) : 0;
  }));
  return { anims, flying, jump, scrollBefore, scrollY: scrollAfter };
}`;
/** `flying`＝點下去之前就還在動的卡片（id）。 */
type FlipProbe = { anims: CardAnim[]; flying: string[]; jump: number; scrollBefore: number; scrollY: number };

/** 切換第 `index` 顆分支（`'all'`＝按「全部」），回傳點下去那一刻的卡片動畫。 */
const toggleBranch = (page: Page, index: number | 'all'): Promise<FlipProbe> => page.evaluate(
  ([probe, i]) => (0, eval)(probe as string)(() => (i === 'all'
    ? document.getElementById('codex-all')!
    : document.querySelectorAll<HTMLInputElement>('#codex-filters input[name=branch]')[i as number]!).click()),
  [FLIP_PROBE, index] as const);

const cardAnimCount = (page: Page) => page.evaluate(() =>
  document.getAnimations().filter(a => (a.effect as KeyframeEffect | null)?.target?.classList.contains('dice-card')).length);

/** 等卡片動畫全部跑完，並確認沒有留下位移。 */
async function flipSettled(page: Page) {
  await expect.poll(() => cardAnimCount(page), '卡片動畫沒有收掉').toBe(0);
  const stuck = await page.locator('.dice-card:not([hidden])').evaluateAll(cards =>
    cards.filter(c => getComputedStyle(c).transform !== 'none' || getComputedStyle(c).opacity !== '1').map(c => c.id));
  expect(stuck, '動畫結束後還帶著位移或透明度的卡片').toEqual([]);
}

test('C17. 篩選時視窗裡留下來的卡片滑到新位置：長度 --slide-ms、曲線 --e-out，結束後不留位移', { tag: '@mobile' }, async ({ page }) => {
  await page.goto('/dice/');
  const t = await tokenTiming(page);
  const { anims } = await toggleBranch(page, 0);
  const moves = anims.filter(a => a.kind === 'move');
  expect(moves.length, '關掉第一個分支，視窗裡沒有任何卡片在滑（正向控制）').toBeGreaterThan(0);
  for (const a of anims) {
    expect(a.duration, `${a.id} 的長度`).toBe(t.slideMs);
    expect(a.easing, `${a.id} 的曲線`).toBe(t.out);
  }
  await flipSettled(page);
});

test('C18. 點下去那一刻沒有卡片跳動：都從原本在螢幕上的位置開始（頁首；捲到中段、瀏覽器調整捲動位置時也是）', { tag: '@mobile' }, async ({ page }) => {
  // 頁首關第一個分支：它的卡片排最前面，底下的往上補，視窗裡一定有卡片要滑。
  await page.goto('/dice/');
  const top = await toggleBranch(page, 0);
  expect(top.anims.filter(a => a.kind === 'move').length, '頁首：沒有卡片在滑（正向控制）').toBeGreaterThan(0);
  expect(top.jump, `頁首：有卡片跳了 ${top.jump}px`).toBeLessThanOrEqual(1);

  // 捲到中段關第一個分支：拿掉的卡片全在視窗上方，瀏覽器的 scroll anchoring 會改 scrollY 把畫面留在原地。
  // 量位置用的是視窗座標，所以起點要跟著對；調整若晚一步才落地，卡片會整批跳一個分支的高度。
  await page.goto('/dice/');
  await page.evaluate(() => scrollTo(0, 4500));
  const mid = await toggleBranch(page, 0);
  expect(mid.scrollY, '中段：瀏覽器沒有調整捲動位置，這一組量不到東西（正向控制）').not.toBe(mid.scrollBefore);
  expect(mid.jump, `中段：有卡片跳了 ${mid.jump}px`).toBeLessThanOrEqual(1);
  // 動畫走了幾幀之後再看一次：調整若是下一幀才補上，這時才看得出來。
  const later = await page.evaluate(() => new Promise<number>(done => {
    const cards = [...document.querySelectorAll<HTMLElement>('.dice-card:not([hidden])')];
    const at = cards.map(c => c.getBoundingClientRect().top);
    const y = scrollY;
    requestAnimationFrame(() => requestAnimationFrame(() => done(
      Math.max(Math.abs(scrollY - y), ...cards.map((c, k) => Math.abs(c.getBoundingClientRect().top - at[k]!))))));
  }));
  expect(later, `中段：兩幀之後畫面又動了 ${later}px`).toBeLessThanOrEqual(1);
});

test('C19. 連按兩顆分支：兩下都生效，卡片從當下的位置接著滑，同一張卡不會疊兩個動畫', { tag: '@mobile' }, async ({ page }) => {
  await page.goto('/dice/');
  // 真的滑鼠、隔 60ms：過場期間整頁點不到的做法在這裡會漏掉第二下。
  const chips = page.locator('#codex-filters label.chip');
  const [first, second] = [(await chips.nth(0).boundingBox())!, (await chips.nth(1).boundingBox())!];
  await page.mouse.click(first.x + first.width / 2, first.y + first.height / 2);
  await page.waitForTimeout(60);
  await page.mouse.click(second.x + second.width / 2, second.y + second.height / 2);
  const boxes = page.locator('#codex-filters input[name=branch]');
  await expect(boxes.nth(0)).not.toBeChecked();
  await expect(boxes.nth(1)).not.toBeChecked();
  const off = await boxes.evaluateAll(all => (all as HTMLInputElement[]).slice(0, 2).map(b => b.value));
  await expect(page.locator('#codex-count')).toHaveText(String(dice.filter(d => !off.includes(d.branch)).length));
  await flipSettled(page);

  // 第二下落在第一段動畫中途：卡片從那一刻的位置接著滑。
  // 第一段凍在一半的地方再按第二下，不用「等 100ms」：等多久要看機器，而 --e-out 前段很快，晚一點
  // 卡片離終點就只剩一兩像素，上一輪的位移有沒有被算進新位置就量不出來（這條曾經因此擋不住順序寫錯）。
  // 一半：補上來的卡片已經進了視窗（還在視窗外的不會起動畫），離終點還有幾十像素。
  await page.goto('/dice/');
  await toggleBranch(page, 0);
  const frozenFar = await page.evaluate(() => {
    let far = 0;
    for (const a of document.getAnimations()) {
      const effect = a.effect as KeyframeEffect | null;
      const card = effect?.target;
      if (!card?.classList.contains('dice-card')) continue;
      a.pause();
      a.currentTime = Number(effect!.getTiming().duration) * 0.5;
      const m = new DOMMatrix(getComputedStyle(card).transform);
      far = Math.max(far, Math.hypot(m.e, m.f));
    }
    return far;
  });
  expect(frozenFar, '凍住的卡片離終點不夠遠，量不出順序錯（正向控制）').toBeGreaterThan(20);
  // 第二下把第一個分支開回來：剛才往上補位、還停在半路的那幾張要掉頭往下。量得到東西的只有
  // 「上一輪還在動、這一輪又要滑」的卡片；第二下若是關掉另一個分支，還在動的正好是被關掉的那些。
  const { anims, flying } = await toggleBranch(page, 0);
  const moves = anims.filter(a => a.kind === 'move');
  const carried = moves.filter(a => flying.includes(a.id));
  expect(carried.length, '沒有「上一輪還在動、這一輪又要滑」的卡片（正向控制）').toBeGreaterThan(0);
  for (const a of moves) expect(a.drift, `${a.id} 跳了 ${a.drift}px`).toBeLessThanOrEqual(1);
  const perCard = new Map<string, number>();
  for (const a of moves) perCard.set(a.id, (perCard.get(a.id) ?? 0) + 1);
  expect([...perCard].filter(([, n]) => n > 1), '同一張卡同時有兩個滑動的動畫（上一輪沒取消）').toEqual([]);
  await flipSettled(page);
});

test('C20. 減少動態：篩選直接切，卡片不動', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/dice/');
  const { anims } = await toggleBranch(page, 0);
  expect(anims).toEqual([]);
  await expect(page.locator('#codex-count')).not.toHaveText(String(dice.length));
});

test('C21. 載入時卡片不動；按「全部」開回來時，視窗裡新出現的卡片淡入', async ({ page }) => {
  await page.goto('/dice/');
  expect(await cardAnimCount(page), '剛載入就有卡片在動').toBe(0);
  await toggleBranch(page, 0);
  await flipSettled(page);
  const { anims } = await toggleBranch(page, 'all');
  expect(anims.filter(a => a.kind === 'enter').length, '開回來的卡片沒有淡入（正向控制：第一個分支排在頁首）').toBeGreaterThan(0);
  await expect(page.locator('#codex-count')).toHaveText(String(dice.length));
  await flipSettled(page);
});

test('C23. 連按時，正在淡入的卡片不會突然變成不透明', async ({ page }) => {
  await page.goto('/dice/');
  await toggleBranch(page, 0);
  await flipSettled(page);
  await toggleBranch(page, 'all');
  // 淡入凍在三成的地方（不凍的話要賭機器多快），再關掉排在最後面的分支：頁首這幾張的位置不變。
  const fading = await page.evaluate(() => {
    const ids: string[] = [];
    for (const a of document.getAnimations()) {
      const effect = a.effect as KeyframeEffect | null;
      const card = effect?.target as HTMLElement | null | undefined;
      if (!card?.classList.contains('dice-card') || !('opacity' in (effect!.getKeyframes()[0] ?? {}))) continue;
      a.pause();
      a.currentTime = Number(effect!.getTiming().duration) * 0.3;
      ids.push(card.id);
    }
    return ids;
  });
  expect(fading.length, '沒有正在淡入的卡片（正向控制）').toBeGreaterThan(0);
  const last = await page.locator('#codex-filters input[name=branch]').count() - 1;
  await toggleBranch(page, last);
  const opacity = await page.evaluate(ids => ids.map(id => Number(getComputedStyle(document.getElementById(id)!).opacity)), fading);
  expect(Math.max(...opacity), `淡到一半的卡片被打斷後直接變實：${opacity.join(', ')}`).toBeLessThan(1);
});

test('C22. 捲到中段篩選：滑動中的卡片從沾頂的導覽列與篩選列底下過，不蓋住它們', { tag: '@mobile' }, async ({ page, isMobile }) => {
  // 單欄時會動的只有從下面補上來的卡片，起步那一刻不會跟篩選列重疊，這條量不到東西。
  // 疊放順序是同一份 CSS，桌機寬度驗過就夠。
  test.skip(isMobile, '單欄版面沒有「起步時跟篩選列重疊」的卡片');
  // 要找一張「正在滑、而且此刻跟篩選列重疊」的卡。哪個分支、捲到哪裡才有，跟資料與版面有關，
  // 所以逐組試到有為止；一組都沒有就是這條測試量不到東西了（正向控制）。
  let found: { covered: boolean; where: string } | null = null;
  search: for (const y of [2500, 1500, 3500, 900]) {
    for (let branch = 0; branch < 5; branch++) {
      await page.goto('/dice/');
      await page.evaluate(top => scrollTo(0, top), y);
      found = await page.evaluate(i => {
        const bar = document.getElementById('codex-filters')!;
        document.querySelectorAll<HTMLInputElement>('#codex-filters input[name=branch]')[i]!.click();
        const b = bar.getBoundingClientRect();
        for (const a of document.getAnimations()) {
          const effect = a.effect as KeyframeEffect | null;
          const card = effect?.target;
          if (!card?.classList.contains('dice-card') || !('transform' in (effect!.getKeyframes()[0] ?? {}))) continue;
          const r = card.getBoundingClientRect();
          const [left, right, top, bottom] = [Math.max(r.left, b.left), Math.min(r.right, b.right), Math.max(r.top, b.top), Math.min(r.bottom, b.bottom)];
          if (right - left < 4 || bottom - top < 4) continue;
          const hit = document.elementFromPoint((left + right) / 2, (top + bottom) / 2);
          const onTop = Boolean(hit && (bar.contains(hit) || document.getElementById('site-nav')!.contains(hit)));
          return { covered: !onTop, where: `${card.id} @ scrollY ${Math.round(scrollY)}，打到 ${hit?.tagName}.${hit?.className}` };
        }
        return null;
      }, branch);
      if (found) break search;
    }
  }
  expect(found, '找不到一張滑動中、又跟篩選列重疊的卡片（正向控制）').not.toBeNull();
  expect(found!.covered, `${found!.where}：重疊處打到的不是篩選列或導覽列，它們被蓋住了`).toBe(false);
});
