import { readFileSync } from 'node:fs';
import { test, expect, type Page } from './fixtures';
import { readTree } from '../helpers/read-tree';

// 英文版 /en/tree/（src/lib/i18n.ts、src/lib/localize-tree.ts）。同一支頁面依網址前綴輸出，
// 這裡守：英文頁畫面上沒有退回繁中的字、名稱層第一幀就生效、繁中頁沒被波及、還沒上線前不被收錄。

const tree = readTree();
const EN = JSON.parse(readFileSync('data/locales/en/nodes.json', 'utf8')) as Record<string, { name: string }>;
const HAN = /[㐀-鿿]/;
const DICE = '1002';   // 描述與覺醒都有關鍵字

const ready = (page: Page) => page.waitForFunction(() => Boolean(window.__tree));

/** 頁面上所有文字（含收合的節點一覽與 aria-label），不含 script／style。 */
function allText(page: Page): Promise<string> {
  return page.evaluate(() => {
    const body = document.body.cloneNode(true) as HTMLElement;
    body.querySelectorAll('script, style').forEach(e => e.remove());
    const labels = [...body.querySelectorAll('[aria-label], [placeholder], [aria-description]')]
      .map(e => `${e.getAttribute('aria-label') ?? ''} ${e.getAttribute('placeholder') ?? ''} ${e.getAttribute('aria-description') ?? ''}`);
    return `${document.title} ${body.textContent ?? ''} ${labels.join(' ')}`;
  });
}

test('EN1. /en/tree/：lang、noindex、沒有 canonical；繁中頁不帶名稱層', async ({ page }) => {
  await page.goto('/en/tree/');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex');
  await expect(page.locator('link[rel="canonical"]')).toHaveCount(0);
  await expect(page.locator('#tree-names')).toHaveCount(1);

  await page.goto('/tree/');
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-Hant');
  await expect(page.locator('#tree-names')).toHaveCount(0);
  await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
});

test('EN2. 詳情卡片、關鍵字視圖、覺醒視圖都是英文', async ({ page }) => {
  await page.goto(`/en/tree/?node=${DICE}`);
  await ready(page);
  const detail = page.locator('#detail');
  await expect(detail.locator('h2').first()).toHaveText(EN[DICE]!.name);
  await expect(detail.locator('.desc').first()).not.toBeEmpty();
  expect(await detail.innerText()).not.toMatch(HAN);

  const kw = detail.locator('.desc .kw').first();
  const term = await kw.getAttribute('data-term');
  expect(term).not.toMatch(HAN);
  await kw.click();
  await expect(detail.locator('.view h2').last()).toHaveText(`#${term}`);
  await expect(detail.locator('.kw-search')).toHaveText(`Search #${term}`);
  expect(await detail.innerText()).not.toMatch(HAN);

  await detail.locator('[data-detail-back]').last().click();
  await detail.locator('[data-detail-awakening]').click();
  await expect(detail.locator('.view h2').last()).toHaveText('Dice Awakening');
  expect(await detail.innerText()).not.toMatch(HAN);
});

test('EN3. 整頁（含節點一覽、aria-label、無障礙按鈕）沒有漢字；繁中頁照舊', async ({ page }) => {
  await page.goto('/en/tree/');
  await ready(page);
  await page.locator('#search').fill('x');   // 讓篩選播報寫一次字
  await expect(page.locator('#filter-live')).not.toBeEmpty();
  const text = await allText(page);
  expect(text.match(new RegExp(`.{0,20}${HAN.source}.{0,20}`))?.[0] ?? null).toBeNull();
  await expect(page.locator('button[data-id="1001"]')).toHaveAttribute('aria-label', /^Fire Dice, Dice, /);

  await page.goto('/tree/?node=1001');
  await ready(page);
  await expect(page.locator('#detail h2').first()).toHaveText(tree.nodes.find(n => n.id === '1001')!.name);
  await expect(page.locator('#site-nav a[href="/tree/"]')).toHaveText('骰子樹');
});

test('EN4. 英文搜尋不分大小寫', async ({ page }) => {
  await page.goto('/en/tree/');
  await ready(page);
  await page.locator('#search').fill('thorn');
  const filtered = await page.evaluate(() => (window.__tree.state() as { filteredOut: string[] }).filteredOut);
  expect(filtered).not.toContain(DICE);
  expect(filtered.length).toBeGreaterThan(0);
});

test('EN5. 連結：有英文版的頁連 /en/，沒有的連繁中版；sitemap 不收 /en/', async ({ page, request }) => {
  await page.goto('/en/tree/');
  await expect(page.locator('#site-nav a', { hasText: 'Dice Tree' })).toHaveAttribute('href', '/en/tree/');
  await expect(page.locator('#site-nav a', { hasText: 'Simulator' })).toHaveAttribute('href', '/en/sim/');
  await expect(page.locator('#site-nav a', { hasText: 'Board' })).toHaveAttribute('href', '/board/');
  await expect(page.locator('.mode-switch a[data-mode-switch]')).toHaveAttribute('href', '/en/sim/');
  const sitemap = await (await request.get('/sitemap-0.xml')).text();
  expect(sitemap).not.toContain('/en/');
});

// --- /en/sim/ ---------------------------------------------------------------
// 挑的節點同 sim.spec.ts：初始就能取得（前置只有起始骰子）。
const RUNE = '1201';      // 骰子符文，可升級
const PASSIVE = '1109';   // 玩家被動（能力彙總用）
const LOCKED = '5201';    // 前置一長串，詳情會列出缺的前置

/** 用隱形按鈕選取／取得節點（Enter 跟點畫布同一條路徑），等詳情標題換成那顆的英文名。 */
async function pick(page: Page, id: string): Promise<void> {
  await page.locator(`.tree-a11y-node[data-id="${id}"]`).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#sim-detail h3')).toHaveText(EN[id]!.name);
}

test('EN6. /en/sim/：lang、noindex、名稱層；模式切換連回 /en/tree/；繁中 /sim/ 不帶名稱層', async ({ page }) => {
  await page.goto('/en/sim/');
  await ready(page);
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex');
  await expect(page.locator('link[rel="canonical"]')).toHaveCount(0);
  await expect(page.locator('#tree-names')).toHaveCount(1);
  await expect(page.locator('.mode-switch a[data-mode-switch]')).toHaveAttribute('href', /^\/en\/tree\//);
  await page.goto('/sim/');
  await ready(page);
  await expect(page.locator('#tree-names')).toHaveCount(0);
  await expect(page.locator('.mode-switch a[data-mode-switch]')).toHaveAttribute('href', /^\/tree\//);
});

test('EN7. /en/sim/ 操作過程中整頁沒有漢字（詳情、等級、提示、差額、能力彙總、可選初始骰子）', async ({ page }) => {
  await page.goto('/en/sim/');
  await ready(page);
  const noHan = async (step: string) => {
    const text = await allText(page);
    expect(text.match(new RegExp(`.{0,20}${HAN.source}.{0,20}`))?.[0], step).toBeUndefined();
  };
  await noHan('載入');

  await page.locator('#sim-limit-toggle').click();
  await page.locator('#sim-limit-core').fill('1');
  await page.locator('#sim-limit-gold').fill('999999999');
  await expect(page.locator('#sim-gap .sim-total-row')).toHaveCount(2);
  await page.locator('#sim-limit-toggle').click();
  await page.locator('#sim-initial-toggle').click();
  await noHan('持有資源、初始骰子選單');
  await page.locator('#sim-initial-toggle').click();

  await pick(page, RUNE);                       // 取得
  await expect(page.locator('#sim-toast')).toHaveText(`Took ${EN[RUNE]!.name}`);
  await expect(page.locator('#sim-level-range')).toBeVisible();
  await noHan('取得後的詳情與等級');
  await expect(page.locator('#sim-gap [data-gap="core"] dd')).toHaveText(/^(Short|Left) /);

  await pick(page, LOCKED);                     // 還不能取得：缺前置
  await expect(page.locator('#sim-detail .note.warn').first()).toContainText('Missing prerequisites:');
  await noHan('缺前置的詳情');

  await pick(page, PASSIVE);
  await page.locator('#sim-abilities').click();
  await expect(page.locator('#sim-ability-modal')).toBeVisible();
  await noHan('能力彙總');
});

test('EN8. 模式切換按下後組出的網址仍在同一個語言（/en/tree ⇄ /en/sim）', async ({ page }) => {
  await page.goto('/en/tree/');
  await ready(page);
  await page.locator('.mode-switch a[data-mode-switch]').click();
  await page.waitForURL(/\/en\/sim\//);
  await ready(page);
  await page.locator('.mode-switch a[data-mode-switch]').click();
  await page.waitForURL(/\/en\/tree\//);
});

test('EN9. 英文字比較寬：320／390／1280 都不橫捲；1280 的 /sim 工具列折行後不壓到側欄', async ({ page }) => {
  for (const width of [320, 390, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    for (const path of ['/en/tree/', '/en/sim/']) {
      await page.goto(path);
      await ready(page);
      const sw = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
      expect(sw[0], `${path} @${width}`).toBeLessThanOrEqual(sw[1]!);
    }
  }
  await page.goto('/en/sim/');
  await ready(page);
  const [tb, panel] = await Promise.all(['#sim-toolbar', '#sim-panel'].map(s => page.locator(s).boundingBox()));
  expect(tb!.x + tb!.width).toBeLessThanOrEqual(panel!.x + 0.5);
});
