// SEO 基礎欄位的端對端驗證（issues #24／#25／#26）。
//
// 為什麼這幾條非得走真實 HTTP 不可：這三項全部壞掉的時候，站台用瀏覽器逛起來完全正常。
// 2026-08-20 的實測就是這樣被騙的——`/robots.txt` 與 `/sitemap.xml` 都回 HTTP **200**，
// 看起來像存在，其實回的是首頁的 HTML（未知路徑回退造成的假象）。只有去讀
// **狀態碼與 content-type** 才會說話，讀 DOM 是讀不出來的。
//
// 三個檔案在這裡合成一個 spec，是因為它們互相依賴：robots.txt 指向 sitemap，
// sitemap 列出的網址要跟 canonical 對得起來，而「未知路徑回什麼」同時決定前兩者
// 是不是假象。
import { test, expect } from './fixtures';
import { readTree } from '../helpers/read-tree';
import { escapeHtml } from '../../src/lib/markup';

/** 正式站網址。canonical 與 sitemap 裡的絕對網址都應該長這樣，跟本機測試埠無關。 */
const SITE = 'https://rd2wiki.org';

/**
 * 全站現有的頁面：請求路徑 → 建置後的正規路徑（含尾斜線）與分頁名。
 * Astro 產出的是 `dist/tree/index.html`，所以自我指涉的絕對網址帶尾斜線。
 */
const PAGES = [
  { request: '/', canonical: `${SITE}/`, name: '首頁' },
  { request: '/tree', canonical: `${SITE}/tree/`, name: '骰子樹' },
  { request: '/dice', canonical: `${SITE}/dice/`, name: '骰子圖鑑' },
  { request: '/board', canonical: `${SITE}/board/`, name: '骰盤' },
  { request: '/tactic', canonical: `${SITE}/tactic/`, name: '戰術' },
  { request: '/boss', canonical: `${SITE}/boss/`, name: '怪物圖鑑' },
  { request: '/rift-shop', canonical: `${SITE}/rift-shop/`, name: '裂縫商店' },
  { request: '/relic', canonical: `${SITE}/relic/`, name: '神器' },
  { request: '/season', canonical: `${SITE}/season/`, name: '賽季' },
  { request: '/events', canonical: `${SITE}/events/`, name: '活動' },
  { request: '/rewards', canonical: `${SITE}/rewards/`, name: '獎勵系統' },
  // ⚠️ 每一場活動各是一頁（`/events/[id]`），所以新增或移除活動時這份清單要跟著改
  // ——`<loc>` 是完全相等比對。
  { request: '/events/xmas-coupon-2026', canonical: `${SITE}/events/xmas-coupon-2026/`, name: '聖誕節紀念兌換券' },
  { request: '/events/rudolph-express-2026', canonical: `${SITE}/events/rudolph-express-2026/`, name: '魯道夫快遞' },
  { request: '/events/rick-lab-2026', canonical: `${SITE}/events/rick-lab-2026/`, name: '里克的研究所' },
  { request: '/events/lucky-box-2026', canonical: `${SITE}/events/lucky-box-2026/`, name: '幸運盒馬戲團' },
  { request: '/events/mystery-dig-2026', canonical: `${SITE}/events/mystery-dig-2026/`, name: '神祕挖掘' },
  { request: '/events/rift-sweep-2026', canonical: `${SITE}/events/rift-sweep-2026/`, name: '裂縫大掃除' },
  { request: '/events/exploration-bingo-2026', canonical: `${SITE}/events/exploration-bingo-2026/`, name: '探索賓果活動' },
  { request: '/events/chuseok-2026', canonical: `${SITE}/events/chuseok-2026/`, name: '中秋賞月活動' },
  { request: '/sim', canonical: `${SITE}/sim/`, name: '骰子樹模擬器' },
  { request: '/guide', canonical: `${SITE}/guide/`, name: '總覽' },
  { request: '/guide/keywords', canonical: `${SITE}/guide/keywords/`, name: '遊戲名詞' },
  { request: '/about', canonical: `${SITE}/about/`, name: '貢獻' },
  // 英文版（`src/lib/i18n.ts` 的 `LOCALIZED_PAGES`；`LAUNCHED_LANGS` 有 'en' 才進 sitemap）。活動頁沒有英文版。
  { request: '/en/', canonical: `${SITE}/en/`, name: 'Home' },
  { request: '/en/tree', canonical: `${SITE}/en/tree/`, name: 'Dice Tree' },
  { request: '/en/dice', canonical: `${SITE}/en/dice/`, name: 'Dice Codex' },
  { request: '/en/board', canonical: `${SITE}/en/board/`, name: 'Board' },
  { request: '/en/tactic', canonical: `${SITE}/en/tactic/`, name: 'Tactics' },
  { request: '/en/boss', canonical: `${SITE}/en/boss/`, name: 'Monster Codex' },
  { request: '/en/rift-shop', canonical: `${SITE}/en/rift-shop/`, name: 'Rift Shop' },
  { request: '/en/relic', canonical: `${SITE}/en/relic/`, name: 'Artifacts' },
  { request: '/en/season', canonical: `${SITE}/en/season/`, name: 'Seasons' },
  { request: '/en/rewards', canonical: `${SITE}/en/rewards/`, name: 'Rewards' },
  { request: '/en/sim', canonical: `${SITE}/en/sim/`, name: 'Dice Tree Simulator' },
  { request: '/en/guide', canonical: `${SITE}/en/guide/`, name: 'Overview' },
  { request: '/en/guide/keywords', canonical: `${SITE}/en/guide/keywords/`, name: 'Glossary' },
  { request: '/en/about', canonical: `${SITE}/en/about/`, name: 'Contribute' },
  // Version française : toutes les pages traduites hors événements.
  { request: '/fr/', canonical: `${SITE}/fr/`, name: 'Accueil' },
  { request: '/fr/tree', canonical: `${SITE}/fr/tree/`, name: 'Arbre des dés' },
  { request: '/fr/dice', canonical: `${SITE}/fr/dice/`, name: 'Encyclopédie des dés' },
  { request: '/fr/board', canonical: `${SITE}/fr/board/`, name: 'Plateau' },
  { request: '/fr/tactic', canonical: `${SITE}/fr/tactic/`, name: 'Tactiques' },
  { request: '/fr/boss', canonical: `${SITE}/fr/boss/`, name: 'Codex des monstres' },
  { request: '/fr/rift-shop', canonical: `${SITE}/fr/rift-shop/`, name: 'Boutique de la faille' },
  { request: '/fr/relic', canonical: `${SITE}/fr/relic/`, name: 'Artefacts' },
  { request: '/fr/season', canonical: `${SITE}/fr/season/`, name: 'Saisons' },
  { request: '/fr/rewards', canonical: `${SITE}/fr/rewards/`, name: 'Récompenses' },
  { request: '/fr/sim', canonical: `${SITE}/fr/sim/`, name: 'Simulateur de l’arbre des dés' },
  { request: '/fr/guide', canonical: `${SITE}/fr/guide/`, name: 'Présentation' },
  { request: '/fr/guide/keywords', canonical: `${SITE}/fr/guide/keywords/`, name: 'Glossaire' },
  { request: '/fr/about', canonical: `${SITE}/fr/about/`, name: 'Contribuer' },
  // 韓文版（同上，`LAUNCHED_LANGS` 有 'ko'）。
  { request: '/ko/', canonical: `${SITE}/ko/`, name: '홈' },
  { request: '/ko/tree', canonical: `${SITE}/ko/tree/`, name: '다이스 트리' },
  { request: '/ko/dice', canonical: `${SITE}/ko/dice/`, name: '주사위 도감' },
  { request: '/ko/board', canonical: `${SITE}/ko/board/`, name: '필드' },
  { request: '/ko/tactic', canonical: `${SITE}/ko/tactic/`, name: '전술' },
  { request: '/ko/boss', canonical: `${SITE}/ko/boss/`, name: '몬스터 도감' },
  { request: '/ko/rift-shop', canonical: `${SITE}/ko/rift-shop/`, name: '균열 상점' },
  { request: '/ko/relic', canonical: `${SITE}/ko/relic/`, name: '아티팩트' },
  { request: '/ko/season', canonical: `${SITE}/ko/season/`, name: '시즌' },
  { request: '/ko/rewards', canonical: `${SITE}/ko/rewards/`, name: '보상' },
  { request: '/ko/sim', canonical: `${SITE}/ko/sim/`, name: '다이스 트리 시뮬레이터' },
  { request: '/ko/guide', canonical: `${SITE}/ko/guide/`, name: '개요' },
  { request: '/ko/guide/keywords', canonical: `${SITE}/ko/guide/keywords/`, name: '용어집' },
  { request: '/ko/about', canonical: `${SITE}/ko/about/`, name: '기여하기' },
] as const;

/** 一份 HTML 裡的 `<link rel="alternate" hreflang>`：hreflang → href（屬性順序不拘）。 */
function alternatesOf(html: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [tag] of html.matchAll(/<link\b[^>]*>/g)) {
    const attr = (name: string) => new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1];
    if (attr('rel') !== 'alternate' || attr('hreflang') === undefined) continue;
    out[attr('hreflang')!] = attr('href')!;
  }
  return out;
}

test('SEO-1. robots.txt 是真的純文字檔，不是首頁的回退', async ({ request }) => {
  const res = await request.get('/robots.txt');
  expect(res.status()).toBe(200);
  // ⚠️ 這一行是整個 #24 的核心：回退回來的首頁也是 200，靠 content-type 才分得出來。
  expect(res.headers()['content-type']).toContain('text/plain');

  const body = await res.text();
  expect(body).not.toContain('<html'); // 再保險一次：內容不能是 HTML
  expect(body).toContain('User-agent: *');
  expect(body).toContain(`Sitemap: ${SITE}/sitemap-index.xml`);
});

test('SEO-2. sitemap 存在、是 XML，且剛好列出所有現有頁面', async ({ request }) => {
  const index = await request.get('/sitemap-index.xml');
  expect(index.status()).toBe(200);
  expect(index.headers()['content-type']).toContain('xml');
  expect(await index.text()).toContain(`${SITE}/sitemap-0.xml`);

  const res = await request.get('/sitemap-0.xml');
  expect(res.status()).toBe(200);
  expect(res.headers()['content-type']).toContain('xml');

  // 捕獲組必然有值（正則本身就要求 <loc> 內至少一個字元），但 tsc 看不出來——
  // 用 flatMap 過濾比 `!` 斷言誠實：真的抓不到東西時 urls 會是空陣列，下一行的相等比對
  // 就會紅，而不是拿一堆 undefined 去比。
  const urls = [...(await res.text()).matchAll(/<loc>([^<]+)<\/loc>/g)].flatMap(m =>
    m[1] ? [m[1]] : []
  );
  // 用相等而不是包含：漏一頁跟多一頁都要說話。
  expect(urls.sort()).toEqual(PAGES.map(p => p.canonical).sort());
  // 404 頁是靜態產出的一頁，預設會被 sitemap 收進去——提交一個「保證是 404」的網址給
  // 搜尋引擎正好是 #26 想解掉的問題的反面，所以要明確排除。
  expect(urls).not.toContain(`${SITE}/404/`);
  expect(urls.some(u => u.includes('404'))).toBe(false);
});

for (const page_ of PAGES) {
  test(`SEO-3. ${page_.request} 的 canonical 指向自己的絕對網址`, async ({ page }) => {
    await page.goto(page_.request);
    const href = await page.locator('link[rel="canonical"]').getAttribute('href');
    expect(href).toBe(page_.canonical);
  });

  test(`SEO-4. ${page_.request} 的 <title> 帶站名與分頁名`, async ({ page }) => {
    await page.goto(page_.request);
    // 站名在前、分頁名在後（2026-08-22 Yuki 指定的格式），分隔符是半形直立線。
    expect(await page.title()).toBe(`Random Dice 2 wiki | ${page_.name}`);
  });
}

test('SEO-7. 每一頁的搜尋摘要（meta description）都不一樣，而且講的是那一頁', async ({ request }) => {
  // 全站共用一句時，搜「裂縫商店」的結果摘要寫的是骰子樹；Search Console 也會報重複描述。
  const seen = new Map<string, string>();
  for (const p of PAGES) {
    const html = await (await request.get(p.request)).text();
    const desc = /<meta name="description" content="([^"]*)"/.exec(html)?.[1] ?? '';
    expect(desc.length, `${p.request} 沒有 description`).toBeGreaterThan(10);
    expect(seen.get(desc), `${p.request} 與 ${seen.get(desc)} 用同一句 description`).toBeUndefined();
    seen.set(desc, p.request);
  }
});

test('SEO-11. hreflang：有譯文版的頁各版本互相指向、各自指向自己，x-default 是英文版；canonical 是自己', async ({ request }) => {
  // Google 只認「雙向」的 hreflang：A 列了 B、B 沒列回 A，整組作廢。自我指涉也是必要的。
  // 決策：x-default 指英文版（Base.astro 的註解）。網址要跟每個版本自己的 canonical 一字不差。
  const byUrl = new Map<string, { canonical: string | undefined; alt: Record<string, string> }>();
  for (const p of PAGES) {
    const html = await (await request.get(p.request)).text();
    byUrl.set(p.canonical, {
      canonical: /<link rel="canonical" href="([^"]*)"/.exec(html)?.[1],
      alt: alternatesOf(html),
    });
  }
  let withAlt = 0;
  for (const [url, { canonical, alt }] of byUrl) {
    expect(canonical, `${url} 的 canonical`).toBe(url);
    // 有譯文版的頁：活動頁以外全部（譯文頁本身當然也是）。
    if (url.startsWith(`${SITE}/events/`)) {
      expect(alt, `${url} 沒有譯文版，不該有 hreflang`).toEqual({});
      continue;
    }
    withAlt++;
    const zh = url.replace(/^(https:\/\/[^/]+)\/(en|fr|ko)\//, '$1/');
    const en = zh.replace(`${SITE}/`, `${SITE}/en/`);
    const fr = zh.replace(`${SITE}/`, `${SITE}/fr/`);
    const ko = zh.replace(`${SITE}/`, `${SITE}/ko/`);
    expect(alt, `${url} 的 hreflang`).toEqual({ 'zh-Hant': zh, en, fr, ko, 'x-default': en });
    // 對方也要一字不差地列回來（雙向）。
    for (const other of [zh, en, fr, ko]) {
      expect(byUrl.get(other)?.alt, `${url} 指向 ${other}，對方沒有列回來`).toEqual(alt);
    }
  }
  // 正向控制：四種語言各有 14 頁。
  expect(withAlt).toBe(56);
});

test('SEO-12. 沒有譯文版的頁（/events/ 與活動頁）不輸出任何 alternate 連結', async ({ page }) => {
  for (const path of ['/events/', '/events/rick-lab-2026/']) {
    await page.goto(path);
    await expect(page.locator('link[rel="alternate"]'), path).toHaveCount(0);
    await expect(page.locator('link[rel="canonical"]'), path).toHaveAttribute('href', `${SITE}${path}`);
  }
  // 反面：有譯文版的頁確實有：繁中、英文、法文、韓文、x-default。
  await page.goto('/tree/');
  await expect(page.locator('link[rel="alternate"]')).toHaveCount(5);
});

test('SEO-10. 首頁帶著舊網域資源的 Search Console 驗證標記', async ({ request }) => {
  // 這個標記驗證的是 Search Console 裡的 `https://rd2-wiki.pages.dev/` 資源：舊網域整站 301 到這裡，
  // Google 跟著轉址在落地的首頁找標記。標記不見＝那個資源失去驗證，「網址變更」跟著失效，
  // 而站台逛起來完全正常，所以要有一條測試盯著。
  const html = await (await request.get('/')).text();
  expect(html).toContain(
    '<meta name="google-site-verification" content="z_C28n-aRhFMXQX4cbF5Us3e42E2eyM2NipKINdOwoc"'
  );
});

test('SEO-5. 未知路徑回 404 而不是首頁', async ({ page, request }) => {
  const res = await request.get('/no-such-page-abc123');
  // soft 404 的樣子就是這裡回 200 ＋ 首頁的 HTML；那會讓無限多個不存在的網址
  // 全部被判成首頁的重複內容。
  //
  // ⚠️ 這一行在本機是**假綠**：E2E 的 webServer 是 `serve dist`，它對找不到的檔案本來就
  // 回 404，`dist/404.html` 存不存在都一樣。soft 404 是 **Cloudflare Pages** 那端的行為
  // （2026-08-20 實測正式站回 200 ＋ 首頁）。所以這條守的是「本機沒退步」，
  // 真正的驗收是部署後對正式站 `curl -o /dev/null -w '%{http_code}'`。
  expect(res.status()).toBe(404);

  const body = await res.text();
  expect(body).toContain('找不到這一頁');
  // 首頁的特徵：訪客計數器只有首頁有。回退到首頁時這裡會命中。
  expect(body).not.toContain('id="hit-counter"');

  await page.goto('/no-such-page-abc123');
  expect(await page.title()).toBe('Random Dice 2 wiki | 找不到頁面');
  // 404 頁要能自己走回去，不然使用者只能按上一頁。
  await expect(page.locator('main a[href="/tree/"]')).toBeVisible();
});

test('SEO-6. 404 頁不宣稱自己是任何網址', async ({ page }) => {
  // 這一份 HTML 會被 Cloudflare Pages 拿來回**每一個**未知路徑，所以任何「我的網址是 X」
  // 的宣告都是錯的：canonical 會邀請搜尋引擎去索引 /404/，og:url 會讓聊天室的預覽卡片
  // 宣稱一個失效連結代表 /404/。兩者都必須不存在，改由 noindex 明講。
  await page.goto('/no-such-page-abc123');
  await expect(page.locator('link[rel="canonical"]')).toHaveCount(0);
  await expect(page.locator('meta[property="og:url"]')).toHaveCount(0);
  expect(await page.locator('meta[name="robots"]').getAttribute('content')).toBe('noindex');

  // 反面：正常頁面三者都要在，免得哪天 noIndex 的預設值寫反、整站一起消音。
  await page.goto('/tree');
  await expect(page.locator('link[rel="canonical"]')).toHaveCount(1);
  await expect(page.locator('meta[property="og:url"]')).toHaveCount(1);
  await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
});

test('SEO-8. 站內連結都帶尾斜線（或指向檔案）：跟 canonical／sitemap 同一種寫法，正式站不必先 308 一次', async ({ request }) => {
  const bad: string[] = [];
  for (const p of PAGES) {
    const html = await (await request.get(p.request)).text();
    // 第二種寫法：/dice 的 `#codex-terms` 把渲染好的解釋 HTML 放在文字內容裡，引號被逃逸成 &quot;。
    // （腳本自己組的連結看不到，由 codex.spec 的 C3 守。）
    for (const [, href] of html.matchAll(/<a\b[^>]*\shref=(?:"|&quot;)(\/[^"&]*)/g)) {
      const path = href!.replace(/[?#].*$/, '');
      if (!path.endsWith('/') && !/\.[a-z0-9]+$/i.test(path)) bad.push(`${p.request}: ${href}`);
    }
  }
  expect(bad).toEqual([]);
});

test('SEO-9. /tree 畫布上的文字進得了 HTML：全部節點的描述收合在畫布下方', { tag: '@mobile' }, async ({ page, request }) => {
  // 畫布上的字不在 DOM 裡，這一頁原本只有工具列的字：Search Console 判成「已檢索、未建立索引」。
  const tree = readTree();
  const html = await (await request.get('/tree/')).text();
  expect(html, '/tree 沒有節點清單').toContain('<details id="node-index">');
  const section = html.slice(html.indexOf('<details id="node-index">'));
  expect((section.match(/<dt>/g) ?? []).length).toBe(tree.nodes.length);
  // 描述與覺醒都是那一顆的完整文字，挑一顆有覺醒、覺醒裡沒有 `#` 標記的骰子驗。
  const dice = tree.nodes.find(n => n.awakening && !n.awakening.includes('#'))!;
  expect(section).toContain(dice.name);
  expect(section).toContain(escapeHtml(dice.awakening!.split('\n')[0]!));

  // 收合時只佔一列、頁面不捲；展開後清單在自己的盒子裡捲，頁面仍不捲。
  await page.goto('/tree/');
  const index = page.locator('#node-index');
  await expect(index).not.toHaveAttribute('open');
  const closed = await index.boundingBox();
  expect(closed!.height).toBeLessThan(60);
  const noPageScroll = () => page.evaluate(() => document.documentElement.scrollHeight <= window.innerHeight);
  expect(await noPageScroll(), '收合時頁面可以捲動').toBe(true);
  await index.locator('summary').click();
  await expect(index.locator('dt').first()).toBeVisible();
  expect(await noPageScroll(), '展開後頁面可以捲動').toBe(true);
});
