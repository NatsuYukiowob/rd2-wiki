import { readFileSync } from 'node:fs';
import { test, expect, type Page } from './fixtures';

// 韓文版（/ko/…）：畫面上沒有退回繁中的字（韓文不用漢字，掃 CJK 統一表意文字就抓得到缺譯）、
// 互動過程中組出來的句子也是韓文、窄螢幕不橫捲、導覽列的語言切換。英文版的同類檢查在 i18n.spec.ts（EN 系列）。

const KO = JSON.parse(readFileSync('data/locales/ko/nodes.json', 'utf8')) as Record<string, { name: string }>;
const HAN = /[㐀-鿿]/;
const KO_PAGES = ['/ko/', '/ko/tree/', '/ko/sim/', '/ko/dice/', '/ko/board/', '/ko/guide/', '/ko/tactic/', '/ko/boss/',
  '/ko/rift-shop/', '/ko/relic/', '/ko/season/', '/ko/guide/keywords/', '/ko/rewards/', '/ko/about/'];
/** 語言切換的「中文」是唯一合法的漢字；`/board` 的兩份隱藏資料以繁中當 join key（src/CLAUDE.md〈/board〉）。 */
const EXCLUDE = '#site-nav .nav-lang, #board-stats, #board-offgame';

const ready = (page: Page) => page.waitForFunction(() => Boolean(window.__tree));

/** 頁面上所有文字（含收合的內容、aria-label、title、alt），不含 script／style 與 `EXCLUDE`。 */
function allText(page: Page): Promise<string> {
  return page.evaluate(exclude => {
    const body = document.body.cloneNode(true) as HTMLElement;
    body.querySelectorAll(`script, style, ${exclude}`).forEach(e => e.remove());
    const attrs = [...body.querySelectorAll('[aria-label], [placeholder], [aria-description], [title], img[alt]')]
      .map(e => ['aria-label', 'placeholder', 'aria-description', 'title', 'alt'].map(a => e.getAttribute(a) ?? '').join(' '));
    return `${document.title} ${body.textContent ?? ''} ${attrs.join(' ')}`;
  }, EXCLUDE);
}

async function expectNoHan(page: Page, step: string): Promise<void> {
  const text = await allText(page);
  expect(text.match(new RegExp(`.{0,20}${HAN.source}.{0,20}`))?.[0], step).toBeUndefined();
}

test('KO1. 每個韓文頁：lang、可收錄（canonical 是自己）、整頁沒有漢字', async ({ page }) => {
  for (const path of KO_PAGES) {
    await page.goto(path);
    await expect(page.locator('html'), path).toHaveAttribute('lang', 'ko');
    await expect(page.locator('meta[name="robots"]'), path).toHaveCount(0);
    await expect(page.locator('link[rel="canonical"]'), path).toHaveAttribute('href', `https://rd2wiki.org${path}`);
    await expect(page.locator('meta[property="og:locale"]'), path).toHaveAttribute('content', 'ko_KR');
    if (path === '/ko/tree/' || path === '/ko/sim/') await ready(page);
    await expectNoHan(page, path);
  }
});

test('KO2. /ko/tree/ 的詳情卡片、關鍵字視圖、覺醒視圖、搜尋播報都是韓文', async ({ page }) => {
  await page.goto('/ko/tree/?node=1002');
  await ready(page);
  const detail = page.locator('#detail');
  await expect(detail.locator('h2').first()).toHaveText(KO['1002']!.name);
  expect(await detail.innerText()).not.toMatch(HAN);
  const kw = detail.locator('.desc .kw').first();
  const term = await kw.getAttribute('data-term');
  expect(term).not.toMatch(HAN);
  await kw.click();
  await expect(detail.locator('.view h2').last()).toHaveText(`#${term}`);
  expect(await detail.innerText()).not.toMatch(HAN);
  await detail.locator('[data-detail-back]').last().click();
  await detail.locator('[data-detail-awakening]').click();
  expect(await detail.innerText()).not.toMatch(HAN);

  await page.locator('#search').fill(KO['1001']!.name);
  await expect(page.locator('#filter-live')).not.toBeEmpty();
  await expectNoHan(page, '搜尋後');
});

test('KO3. /ko/sim/ 操作過程中整頁沒有漢字（詳情、等級、提示、差額、能力彙總）', async ({ page }) => {
  await page.goto('/ko/sim/');
  await ready(page);
  await page.locator('#sim-limit-toggle').click();
  await page.locator('#sim-limit-core').fill('1');
  await page.locator('#sim-limit-gold').fill('999999999');
  await expect(page.locator('#sim-gap .sim-total-row')).toHaveCount(2);
  await page.locator('#sim-limit-toggle').click();
  await page.locator('#sim-initial-toggle').click();
  await expectNoHan(page, '持有資源、初始骰子選單');
  await page.locator('#sim-initial-toggle').click();
  for (const [id, step] of [['1201', '取得後'], ['5201', '缺前置'], ['1109', '被動']] as const) {
    await page.locator(`.tree-a11y-node[data-id="${id}"]`).focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('#sim-detail h3')).toHaveText(KO[id]!.name);
    await expectNoHan(page, step);
  }
  await page.locator('#sim-abilities').click();
  await expect(page.locator('#sim-ability-modal')).toBeVisible();
  await expectNoHan(page, '能力彙總');
});

test('KO4. /ko/board/ 互動：數值卡片、局外加成明細、合作模式播報都沒有漢字', async ({ page }) => {
  await page.goto('/ko/board/');
  await page.locator('#deck-row .deck-dice[data-slot="0"]').click();
  // 1002 有手寫樣板的局外加成（data/offgame-effects.json 的 template），「全滿」時明細會印出 ko 樣板；沒有樣板的骰子守不到 board.astro 的接線。
  await page.locator('.picker-dice[data-dice-id="1002"]').click();
  const src = await page.locator('#deck-row .deck-dice[data-slot="0"]').boundingBox();
  const dst = await page.locator('#board-grid .board-cell[data-index="6"]').boundingBox();
  await page.mouse.move(src!.x + src!.width / 2, src!.y + src!.height / 2);
  await page.mouse.down();
  await page.mouse.move(dst!.x + dst!.width / 2, dst!.y + dst!.height / 2, { steps: 12 });
  await page.mouse.up();
  await page.locator('#board-grid .board-cell[data-index="6"]').click();
  const card = page.locator('#dice-card');
  await expect(card).toBeVisible();
  expect(await card.innerText()).not.toMatch(HAN);
  await page.locator('#offgame-mode button[data-mode="max"]').click();
  await expect(page.locator('#board-live')).not.toBeEmpty();
  await expect(page.locator('#dice-detail .detail-offgame li').first()).toBeVisible();
  await expectNoHan(page, '局外全滿');
  await page.locator('#board-coop-mode button[data-coop="on"]').click();
  await expect(page.locator('#partner-grid')).toBeVisible();
  await expectNoHan(page, '合作模式');
});

test('KO5. 韓文頁在 320／280 寬不橫捲', async ({ page }) => {
  for (const width of [320, 280]) {
    await page.setViewportSize({ width, height: 700 });
    for (const path of KO_PAGES) {
      await page.goto(path);
      // 判準同 EN31：文件寬不超過視窗寬。
      const [sw, iw] = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
      expect(sw, `${path} @${width}`).toBeLessThanOrEqual(iw!);
    }
  }
});

test('KO6. 語言下拉：繁中、英文頁都有 한국어，連同一頁的韓文版；韓文頁開關寫 KO、裡面有繁體中文與 English；404 連韓文首頁', async ({ page }) => {
  await page.goto('/dice/');
  await expect(page.locator('#site-nav .nav-lang[lang="ko"]')).toHaveAttribute('href', '/ko/dice/');
  await expect(page.locator('#site-nav .nav-lang[lang="ko"]')).toHaveText('한국어');
  await page.goto('/en/relic/');
  await expect(page.locator('#site-nav .nav-lang[lang="ko"]')).toHaveAttribute('href', '/ko/relic/');
  await page.goto('/events/');
  await expect(page.locator('#site-nav .nav-lang[lang="ko"]')).toHaveAttribute('href', '/ko/');
  await page.goto('/ko/rewards/');
  await expect(page.locator('#site-nav .nav-lang-menu > summary')).toHaveText('KO 언어');
  await expect(page.locator('#site-nav .nav-lang')).toHaveText(['繁體中文', 'English']);
  await expect(page.locator('#site-nav .nav-lang[lang="zh-Hant"]')).toHaveAttribute('href', '/rewards/');
  await page.goto('/tree/?node=1001');
  await page.locator('#site-nav .nav-lang-menu > summary').click();
  await page.locator('#site-nav .nav-lang[lang="ko"]').click();
  await expect(page).toHaveURL(/\/ko\/tree\/\?node=1001$/);
  await expect(page.locator('html')).toHaveAttribute('lang', 'ko');
  const html404 = readFileSync('dist/ko/404.html', 'utf8');
  expect(html404).toContain('<html lang="ko"');
  expect(html404).toContain('<meta name="robots" content="noindex">');
  expect(html404).toContain('href="/ko/tree/"');
});
