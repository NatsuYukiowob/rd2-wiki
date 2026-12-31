import { readFileSync, readdirSync } from 'node:fs';
import { test, expect, type Page } from './fixtures';
import { readTree } from '../helpers/read-tree';
import { DICT, type Lang } from '../../src/lib/i18n';

test('FR1. Les interfaces de l’arbre et du simulateur sont en français et indexables', async ({ page }) => {
  for (const [path, title] of [['/fr/tree/', 'Arbre des dés'], ['/fr/sim/', 'Simulateur de l’arbre des dés']] as const) {
    await page.goto(path);
    await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
    await expectIndexable(page, path);
    await expect(page.locator('h1')).toContainText(title);
    await expect(page.locator('#site-nav')).toContainText('Arbre des dés');
  }
});

test('FR2. La date ne fait pas grandir la navigation française et le menu de langue reste à droite', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/fr/dice/');
  const navHeight = (await page.locator('#site-nav').boundingBox())!.height;
  for (const width of [320, 721, 760, 800, 878, 919, 960, 961, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/fr/dice/');
    const updated = page.locator('#site-nav .nav-updated');
    if (width <= 960) await expect(updated).toBeHidden();
    else await expect(updated).toBeVisible();
    expect((await page.locator('#site-nav').boundingBox())!.height, `${width}px`).toBe(navHeight);
    // La page française propose les trois autres langues dans le menu.
    await expect(page.locator('#site-nav .nav-lang')).toHaveCount(3);
    const last = (await page.locator('#site-nav .nav-lang-menu > summary').boundingBox())!;
    const nav = page.locator('#site-nav');
    const navBox = (await nav.boundingBox())!;
    const spacing = await nav.evaluate(el => {
      const style = getComputedStyle(el);
      return { paddingRight: parseFloat(style.paddingRight) };
    });
    expect(Math.abs(last.x + last.width - (navBox.x + navBox.width - spacing.paddingRight)), `${width}px: menu de langue à droite`).toBeLessThan(1);
  }
});

test('FR3. Les barres d’outils arbre et simulateur gardent la même hauteur', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/fr/tree/');
  await page.waitForFunction(() => Boolean(window.__tree));
  const tree = (await page.locator('#toolbar').boundingBox())!;
  await page.goto('/fr/sim/');
  await page.waitForFunction(() => Boolean(window.__tree));
  const sim = (await page.locator('#sim-toolbar').boundingBox())!;
  expect(Math.abs(tree.height - sim.height)).toBeLessThanOrEqual(0.5);
  expect(Math.abs(tree.y - sim.y)).toBeLessThanOrEqual(0.5);
});

test('FR4. Accueil, guide et contribution affichent les textes français', async ({ page }) => {
  for (const [path, selector, text] of [
    ['/fr/', '.home-tagline', 'Wiki non officiel de Random Dice 2'],
    ['/fr/guide/', 'h1', 'Présentation'],
    ['/fr/about/', '.contributing h1', 'Contribuer'],
    ['/fr/404/', 'h1', 'Cette page est introuvable'],
  ] as const) {
    await page.goto(path);
    await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
    if (path === '/fr/404/') await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex');
    else await expectIndexable(page, path);
    await expect(page.locator(selector)).toContainText(text);
    expect(await allText(page), path).not.toMatch(/[㐀-鿿]/);
  }
});

test('FR5. Les pages de contenu affichent du français dans leur texte visible', async ({ page }) => {
  for (const path of ['/fr/dice/', '/fr/tactic/', '/fr/boss/', '/fr/rift-shop/', '/fr/relic/', '/fr/season/', '/fr/guide/keywords/', '/fr/board/']) {
    await page.goto(path);
    const text = await page.locator('main').innerText();
    expect(text.match(/.{0,30}[㐀-鿿].{0,30}/)?.[0], path).toBeUndefined();
  }
});

test('FR6. Les pages françaises restent lisibles sur un écran étroit', async ({ page }) => {
  for (const width of [320, 280]) {
    await page.setViewportSize({ width, height: 800 });
    for (const path of ['/fr/', '/fr/tree/', '/fr/sim/', '/fr/dice/', '/fr/guide/', '/fr/about/', '/fr/board/']) {
      await page.goto(path);
      const [scrollWidth, viewportWidth] = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
      // Chromium arrondit parfois une largeur fractionnaire à 1 px de plus.
      expect(scrollWidth, `${path} @${width}`).toBeLessThanOrEqual(viewportWidth + 1);
    }
  }
});

test('FR7. Le menu propose le français sur les autres versions du site', async ({ page }) => {
  for (const [path, target] of [
    ['/tree/', '/fr/tree/'],
    ['/en/tree/', '/fr/tree/'],
    ['/ko/tree/', '/fr/tree/'],
    ['/events/', '/fr/'],
  ] as const) {
    await page.goto(path);
    await page.locator('#site-nav .nav-lang-menu > summary').click();
    const link = page.locator('#site-nav .nav-lang[lang="fr"]');
    await expect(link).toHaveAttribute('href', target);
    await expect(link).toHaveAccessibleName('Français');
  }
  await page.goto('/fr/tree/');
  await page.locator('#site-nav .nav-lang-menu > summary').click();
  await expect(page.locator('#site-nav .nav-lang[lang="fr"]')).toHaveCount(0);
  await expect(page.locator('#site-nav .nav-lang[lang="en"]')).toHaveAttribute('href', '/en/tree/');
});

// 英文版 /en/tree/（src/lib/i18n.ts、src/lib/localize-tree.ts）。同一支頁面依網址前綴輸出，
// 這裡守：英文頁畫面上沒有退回繁中的字、名稱層第一幀就生效、繁中頁沒被波及、上線後可被收錄（canonical、沒有 noindex）、
// 導覽列的語言切換（EN33、EN34）。

const tree = readTree();
const EN = JSON.parse(readFileSync('data/locales/en/nodes.json', 'utf8')) as Record<string, { name: string }>;
const HAN = /[㐀-鿿]/;
const DICE = '1002';   // 描述與覺醒都有關鍵字

const ready = (page: Page) => page.waitForFunction(() => Boolean(window.__tree));

/**
 * 導覽列語言下拉裡的連結：英文頁上有一條寫「繁體中文」（語言的自稱，Base.astro），是唯一合法的漢字。掃漢字時排除這些元素，
 * 它們自己的字由 EN33 另外驗。
 */
const LANG_SWITCH = '#site-nav .nav-lang';
/** 語言下拉的開關（`<summary>`，寫目前的語言）。 */
const LANG_MENU = '#site-nav .nav-lang-menu > summary';

/** 頁面上所有文字（含收合的節點一覽與 aria-label），不含 script／style、語言切換與 `exclude` 選到的元素。 */
function allText(page: Page, exclude = ''): Promise<string> {
  return page.evaluate(([exclude, langSwitch]) => {
    const body = document.body.cloneNode(true) as HTMLElement;
    body.querySelectorAll(`script, style, ${langSwitch}${exclude ? `, ${exclude}` : ''}`).forEach(e => e.remove());
    const labels = [...body.querySelectorAll('[aria-label], [placeholder], [aria-description]')]
      .map(e => `${e.getAttribute('aria-label') ?? ''} ${e.getAttribute('placeholder') ?? ''} ${e.getAttribute('aria-description') ?? ''}`);
    return `${document.title} ${body.textContent ?? ''} ${labels.join(' ')}`;
  }, [exclude, LANG_SWITCH] as const);
}

/** 已上線的英文頁：可被收錄（沒有 noindex），canonical 是自己的絕對網址（跟 sitemap 同一種寫法）。 */
async function expectIndexable(page: Page, path: string): Promise<void> {
  await expect(page.locator('meta[name="robots"]'), path).toHaveCount(0);
  await expect(page.locator('link[rel="canonical"]'), path).toHaveAttribute('href', `https://rd2wiki.org${path}`);
}

test('EN1. /en/tree/：lang、可收錄、canonical 是自己；繁中頁不帶名稱層', async ({ page }) => {
  await page.goto('/en/tree/');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expectIndexable(page, '/en/tree/');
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

test('EN5. 連結：有英文版的頁連 /en/，沒有的連繁中版；sitemap 收英文頁', async ({ page, request }) => {
  await page.goto('/en/tree/');
  await expect(page.locator('#site-nav a', { hasText: 'Dice Tree' })).toHaveAttribute('href', '/en/tree/');
  await expect(page.locator('#site-nav a', { hasText: 'Simulator' })).toHaveAttribute('href', '/en/sim/');
  await expect(page.locator('#site-nav a', { hasText: 'Board' })).toHaveAttribute('href', '/en/board/');
  await expect(page.locator('.mode-switch a[data-mode-switch]')).toHaveAttribute('href', '/en/sim/');
  const sitemap = await (await request.get('/sitemap-0.xml')).text();
  // 完整清單由 seo.spec.ts 的 SEO-2 比對；這裡只確認英文頁進去了、譯文版 404 沒有。
  expect(sitemap).toContain('<loc>https://rd2wiki.org/en/tree/</loc>');
  expect(sitemap).not.toContain('/en/404');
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

test('EN6. /en/sim/：lang、可收錄、名稱層；模式切換連回 /en/tree/；繁中 /sim/ 不帶名稱層', async ({ page }) => {
  await page.goto('/en/sim/');
  await ready(page);
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expectIndexable(page, '/en/sim/');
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

// --- /en/dice/ ---------------------------------------------------------------

test('EN10. /en/dice/：lang、可收錄；整頁（含四個檔位藏起來的值、aria-label）沒有漢字；導覽列的 Dice 連 /en/dice/', async ({ page }) => {
  await page.goto('/en/dice/');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expectIndexable(page, '/en/dice/');
  // textContent：四個檔位的值全部都在 DOM 裡（只是看不見），一起掃。
  const text = await allText(page);
  expect(text.match(new RegExp(`.{0,20}${HAN.source}.{0,20}`))?.[0]).toBeUndefined();
  await expect(page.locator('#site-nav a', { hasText: 'Dice Tree' })).toHaveAttribute('href', '/en/tree/');
  await expect(page.locator('#site-nav a', { hasText: /^Dice$/ })).toHaveAttribute('href', '/en/dice/');
  await expect(page.locator('#n1001 .card-link')).toHaveAttribute('href', '/en/tree/?node=1001');
});

test('EN11. /en/dice/ 卡片裡點 #關鍵字：就地視圖是英文，「在骰子樹搜尋」連到 /en/tree/ 而且搜得到', async ({ page }) => {
  await page.goto('/en/dice/');
  const link = page.locator('#n1001 .desc a.kw-link[data-term]').first();
  const term = (await link.getAttribute('data-term'))!;
  expect(term).not.toMatch(HAN);
  await link.click();
  const view = page.locator('#n1001 .card-term-view').last();
  await expect(view.locator('.card-term-back')).toHaveAttribute('aria-label', 'Back');
  await expect(view.locator('.card-term-title')).toHaveText(`#${term}`);
  expect(await view.locator('.card-term-body').textContent()).not.toMatch(HAN);
  const search = view.locator('.card-term-search');
  await expect(search).toHaveText(`Search #${term} in the Dice Tree`);
  await expect(search).toHaveAttribute('href', `/en/tree/?q=${encodeURIComponent(term)}`);
  await search.click();
  await page.waitForURL(/\/en\/tree\/\?q=/);
  await ready(page);
  await expect(page.locator('#filter-live')).toHaveText(/^Matching nodes: [1-9]\d*$/);
});

test('EN12. /en/dice/ 英文卡片在 320／280 寬不橫捲', async ({ page }) => {
  for (const width of [320, 280]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/en/dice/');
    const [sw, iw] = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
    expect(sw, `@${width}`).toBeLessThanOrEqual(iw!);
  }
});

const BATTLE = [['/en/tactic/', 'Tactics'], ['/en/boss/', 'Monster Codex'], ['/en/rift-shop/', 'Rift Shop']] as const;

test('EN13. /en/tactic／boss／rift-shop：lang、可收錄；整頁（含另一模式的文本、69 的子選項、aria-label）沒有漢字；導覽列連到英文版', async ({ page }) => {
  for (const [path, nav] of BATTLE) {
    await page.goto(path);
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expectIndexable(page, path);
    const text = await allText(page);
    expect(text.match(new RegExp(`.{0,20}${HAN.source}.{0,20}`))?.[0], path).toBeUndefined();
    await expect(page.locator('#site-nav a', { hasText: nav })).toHaveAttribute('href', path);
    await expect(page.locator('#site-nav a', { hasText: nav })).toHaveAttribute('aria-current', 'page');
  }
});

test('EN14. /en/boss/ 點 #關鍵字 就地展開英文解釋；/en/tactic/ 69 的子選項與 /en/rift-shop/ 的組標題是英文', async ({ page }) => {
  await page.goto('/en/boss/');
  const link = page.locator('#b1 .kw-link[data-term]').first();
  const term = (await link.getAttribute('data-term'))!;
  expect(term).not.toMatch(HAN);
  await expect(link).toHaveText(`#${term}`);
  await link.click();
  const panel = page.locator(`#b1 .battle-term[data-term="${term}"]`);
  await expect(panel).toBeVisible();
  expect(await panel.textContent()).not.toMatch(HAN);
  expect(new URL(page.url()).pathname).toBe('/en/boss/');

  await page.goto('/en/tactic/');
  await page.locator('#t69 summary').click();
  await expect(page.locator('#t69 summary')).toHaveText('Options (3)');
  await expect(page.locator('#t69-1 .battle-name')).toBeVisible();
  expect(await page.locator('#t69 details').innerText()).not.toMatch(HAN);

  await page.goto('/en/rift-shop/');
  await expect(page.locator('h2.battle-group-head[data-grade="傳說"]')).toContainText('Legendary');
  await expect(page.locator('#rift-filters label', { hasText: 'Legendary' })).toBeVisible();
  await expect(page.locator('#rift-filters .seg button[data-mode="arena"]')).toHaveText('Arena');
  await page.locator('#rift-filters .seg button[data-mode="arena"]').click();
  await expect(page.locator('#rift-count')).toHaveText('124');
  await expect(page.locator('.rift-arena-tag').first()).toHaveText('Arena only');
  await expect(page.locator('p.lede')).toContainText('of them appear only in Arena (tagged Arena only).');
});

test('EN15. 英文戰術／怪物／裂縫商店在 320／280 寬不橫捲', async ({ page }) => {
  for (const [path] of BATTLE) {
    for (const width of [320, 280]) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto(path);
      const [sw, iw] = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
      expect(sw, `${path} @${width}`).toBeLessThanOrEqual(iw!);
    }
  }
});

const RELIC_PAGES = [['/en/relic/', 'Artifacts'], ['/en/season/', 'Seasons']] as const;

test('EN16. /en/relic／season：lang、可收錄；整頁（含收合的逐級表、aria-label）沒有漢字；下拉裡的入口連到英文版並標成目前分頁', async ({ page }) => {
  for (const [path, nav] of RELIC_PAGES) {
    await page.goto(path);
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expectIndexable(page, path);
    const text = await allText(page);
    expect(text.match(new RegExp(`.{0,20}${HAN.source}.{0,20}`))?.[0], path).toBeUndefined();
    expect(text, path).not.toMatch(/\{\d+\}|undefined|NaN/);
    const link = page.locator(`#site-nav .nav-menu-items a:text-is("${nav}")`);
    await expect(link).toHaveAttribute('href', path);
    await expect(link).toHaveAttribute('aria-current', 'page');
  }
});

test('EN17. /en/relic/ 的逐級表：表頭與單位是英文（兩組數值的表頭是譯名），效果的範圍用 ~；#關鍵字 連到英文詞', async ({ page }) => {
  const relics = JSON.parse(readFileSync('data/relics.json', 'utf8')) as { id: string; effect: string; valueLabels?: string[] }[];
  const enRelics = JSON.parse(readFileSync('data/locales/en/relics.json', 'utf8')) as Record<string, { valueLabels?: string[] }>;
  await page.goto('/en/relic/');
  const two = relics.find(r => r.valueLabels)!;
  const head = await page.locator(`#r${two.id} table thead th`).evaluateAll(els => els.map(el => el.textContent!.trim()));
  expect(head).toEqual(['Level', ...enRelics[two.id]!.valueLabels!]);
  // 「秒」換成 s：找一種單位是秒的神器，逐級表的格子結尾是 s。
  const sec = relics.find(r => /\{0\}秒/.test(r.effect))!;
  const cells = await page.locator(`#r${sec.id} tbody td`).allTextContents();
  expect(cells.length).toBeGreaterThan(0);
  for (const c of cells) expect(c, sec.id).toMatch(/^[\d.]+s$/);
  await expect(page.locator(`#r${relics[0]!.id} .battle-text`)).toContainText('~');
  await expect(page.locator('#relic-cost tbody th, #relic-cost + .note + .event-table-wrap tbody th').first()).toHaveText('Lv.2');
});

test('EN18. 英文神器／賽季在 320／280 寬不橫捲', async ({ page }) => {
  for (const [path] of RELIC_PAGES) {
    for (const width of [320, 280]) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto(path);
      const [sw, iw] = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
      expect(sw, `${path} @${width}`).toBeLessThanOrEqual(iw!);
    }
  }
});

const KW_EN = '/en/guide/keywords/';

test('EN19. /en/guide/keywords/：lang、可收錄；頁面自己的字（含隱藏的分類、aria-label）沒有漢字、不列繁中別名；下拉裡的入口標成目前分頁；搜尋連到英文骰子樹', async ({ page }) => {
  await page.goto(KW_EN);
  await expect(page).toHaveTitle('Random Dice 2 wiki | Glossary');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expectIndexable(page, KW_EN);
  // 詞條本身（名稱、解釋、帶著詞名的搜尋連結）是遊戲文字，缺譯時照設計退回繁中、不擋 CI；這裡只掃頁面自己的字。
  const text = await allText(page, '.kw-term, .kw-desc, .kw-used');
  expect(text.match(new RegExp(`.{0,20}${HAN.source}.{0,20}`))?.[0]).toBeUndefined();
  await expect(page.locator('.kw-alias')).toHaveCount(0);
  const link = page.locator('#site-nav .nav-menu-items a:text-is("Glossary")');
  await expect(link).toHaveAttribute('href', KW_EN);
  await expect(link).toHaveAttribute('aria-current', 'page');
  await expect(page.locator('#site-nav .nav-menu > summary')).toHaveAttribute('aria-current', 'page');
  const search = page.locator('.kw-used a').first();
  expect(await search.getAttribute('href')).toMatch(/^\/en\/tree\/\?q=/);
  // 點過去落在英文骰子樹，搜尋框帶著這個英文詞（有沒有命中由 kw-used 本身保證：只有英文節點文字用到的詞才有這條連結）。
  const term = new URL(await search.getAttribute('href') ?? '', 'http://x').searchParams.get('q')!;
  expect(term).not.toMatch(HAN);
  await search.click();
  await ready(page);
  expect(new URL(page.url()).pathname).toBe('/en/tree/');
  await expect(page.locator('#search')).toHaveValue(new RegExp(term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
});

test('EN20. 英文頁的 #關鍵字 連到英文詞彙頁的同一個錨點（/en/boss、/en/tree 的節點一覽、/en/dice 的詞彙負載），錨點在那一頁存在', async ({ request }) => {
  const anchors = new Set(
    [...(await (await request.get(KW_EN)).text()).matchAll(/<article class="kw-entry" id="([^"]+)"/g)].map(m => m[1]!),
  );
  expect(anchors.size).toBeGreaterThan(0);
  for (const path of ['/en/boss/', '/en/tree/', '/en/dice/', '/en/relic/']) {
    // /en/dice/ 的詞彙負載是 HTML 轉義過的 JSON（`&quot;href&quot;:&quot;/en/guide/…`），先解開再找。
    const html = (await (await request.get(path)).text()).replaceAll('&amp;', '&').replaceAll('&quot;', '"');
    // code 的字元集同規則 8(b)／codex.spec（英文字母開頭的 ASCII）。每一個都要帶 /en/ 前綴，錨點要在英文詞彙頁上。
    const hrefs = [...html.matchAll(/(\/en)?\/guide\/keywords\/#([A-Za-z][A-Za-z0-9_-]*)/g)];
    expect(hrefs.length, path).toBeGreaterThan(0);
    for (const m of hrefs) {
      expect(m[1], `${path}: ${m[0]}`).toBe('/en');
      expect(anchors.has(m[2]!), `${path} → #${m[2]}`).toBe(true);
    }
  }
});

test('EN21. 英文詞彙頁在 320／280 寬不橫捲', async ({ page }) => {
  for (const width of [320, 280]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto(KW_EN);
    const [sw, iw] = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
    expect(sw, `@${width}`).toBeLessThanOrEqual(iw!);
  }
});

const RW_EN = '/en/rewards/';

test('EN22. /en/rewards/：lang、可收錄；整頁（含收起的分類、aria-label、圖的 alt）沒有漢字；下拉裡的入口標成目前分頁', async ({ page }) => {
  await page.goto(RW_EN);
  await expect(page).toHaveTitle('Random Dice 2 wiki | Rewards');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expectIndexable(page, RW_EN);
  const text = await allText(page);
  expect(text.match(new RegExp(`.{0,20}${HAN.source}.{0,20}`))?.[0]).toBeUndefined();
  // allText 不讀 alt：這頁有資料來的 alt（連勝撲滿的圖）。
  const alts = await page.locator('main img[alt]').evaluateAll(imgs => imgs.map(i => i.getAttribute('alt') ?? ''));
  expect(alts.filter(a => a !== '').length).toBeGreaterThan(0);
  expect(alts.filter(a => HAN.test(a))).toEqual([]);
  const link = page.locator('#site-nav .nav-menu-items a:text-is("Rewards")');
  await expect(link).toHaveAttribute('href', RW_EN);
  await expect(link).toHaveAttribute('aria-current', 'page');
});

test('EN23. 切換分類時讀屏那句是英文；繁中頁不帶英文樣板', async ({ page }) => {
  await page.goto(RW_EN);
  await page.locator('[data-reward-mode-option="arena-pass"]').click();
  await expect(page.locator('[data-reward-status]')).toHaveText('Switched to Arena Pass.');
  await page.goto('/rewards');
  await expect(page.locator('[data-rewards-page]')).not.toHaveAttribute('data-switched');
  await page.locator('[data-reward-mode-option="arena-pass"]').click();
  await expect(page.locator('[data-reward-status]')).toHaveText('已切換至競技場通行證。');
});

test('EN24. 英文獎勵頁在 320／280 寬不橫捲（每個分類都看）', async ({ page }) => {
  for (const width of [320, 280]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto(RW_EN);
    for (const id of await page.locator('[data-reward-mode-select] option').evaluateAll(os => os.map(o => (o as HTMLOptionElement).value))) {
      await page.locator('[data-reward-mode-select]').selectOption(id);
      const [sw, iw] = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
      expect(sw, `${id} @${width}`).toBeLessThanOrEqual(iw!);
    }
  }
});

const PROSE_EN = [['/en/', 'Home'], ['/en/guide/', 'Overview'], ['/en/about/', 'Contribute']] as const;

test('EN25. /en/、/en/guide/、/en/about/：lang、可收錄；整頁（含 aria-label）沒有漢字；首頁不嵌入繁中更新日誌', async ({ page }) => {
  for (const [path, title] of PROSE_EN) {
    await page.goto(path);
    await expect(page, path).toHaveTitle(`Random Dice 2 wiki | ${title}`);
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expectIndexable(page, path);
    const text = await allText(page);
    expect(text.match(new RegExp(`.{0,20}${HAN.source}.{0,20}`))?.[0], path).toBeUndefined();
  }
  await page.goto('/en/');
  await expect(page.locator('.log-entry')).toHaveCount(0);
  await expect(page.locator('.home-changelog a[href="/"]')).toHaveText('Update log (in Traditional Chinese)');
  await expect(page.locator('#site-nav a.brand')).toHaveAttribute('href', '/en/');
});

test('EN26. 英文首頁與總覽的入口：有英文版的連英文版，沒有的連繁中版並標 (in Chinese)；繁中頁不標', async ({ page }) => {
  await page.goto('/en/');
  await expect(page.locator('.home-cta a.btn-pri')).toHaveAttribute('href', '/en/tree/');
  await expect(page.locator('a.home-tree')).toHaveAttribute('href', '/en/tree/');
  await expect(page.locator('a.home-tree')).toHaveAttribute('aria-label', /^Prerequisite chain of [A-Za-z]/);
  const home = await page.locator('a.home-card').evaluateAll(as => as.map(a => [a.getAttribute('href'), a.querySelector('h2')!.textContent!.trim()]));
  expect(home).toEqual([['/en/board/', 'Board'], ['/en/sim/', 'Dice Tree Simulator'], ['/events/', 'Events (in Chinese)'], ['/en/guide/', 'Game Guide']]);
  await page.goto('/en/guide/');
  const cards = await page.locator('a.guide-card').evaluateAll(as => as.map(a => [a.getAttribute('href'), a.querySelector('h2')!.textContent!.trim()]));
  expect(cards.filter(([, t]) => t!.endsWith('(in Chinese)'))).toEqual([['/events/', 'Events (in Chinese)']]);
  for (const [href] of cards.filter(([h]) => h !== '/events/')) expect(href).toMatch(/^\/en\//);
  await expect(page.locator('a.guide-card .note').first()).toHaveText(/^Terms: \d+$/);
  for (const path of ['/', '/guide']) {
    await page.goto(path);
    await expect(page.locator('main')).not.toContainText('(in Chinese)');
  }
});

test('EN27. 英文 404 落在 dist/en/404.html（Cloudflare Pages 找最近一層目錄的 404.html），連結指向英文版；上線後仍是 noindex', async () => {
  // `serve dist` 對未知路徑只回根目錄的 404，這裡驗產物本身；正式站的行為要部署後 curl 驗。
  const html = readFileSync('dist/en/404.html', 'utf8');
  expect(html).toContain('<html lang="en"');
  // 英文上線後 404 仍不被收錄、不宣稱任何網址（同 seo.spec.ts 的 SEO-6）。
  expect(html).toContain('<meta name="robots" content="noindex">');
  expect(html).not.toContain('rel="canonical"');
  expect(html).not.toContain('rel="alternate"');
  expect(html).toContain('href="/en/tree/"');
  // 語言切換連繁中首頁（404 不是「一頁」，沒有對應的繁中版），它的「繁體中文」是唯一合法的漢字，先拿掉再掃。
  const sw = /<a class="nav-lang"[^>]*>[^<]*<\/a>/.exec(html)?.[0];
  expect(sw).toContain('href="/"');
  const body = html.replace(sw!, '').replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, '');
  expect(body.match(new RegExp(`.{0,20}${HAN.source}.{0,20}`))?.[0]).toBeUndefined();
});

test('EN28. 英文首頁、總覽、貢獻頁在 320／280 寬不橫捲', async ({ page }) => {
  for (const width of [320, 280]) {
    await page.setViewportSize({ width, height: 800 });
    for (const [path] of PROSE_EN) {
      await page.goto(path);
      const [sw, iw] = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
      expect(sw, `${path} @${width}`).toBeLessThanOrEqual(iw!);
    }
  }
});

// --- /en/board/ -------------------------------------------------------------

const BOARD_EN = '/en/board/';
/** 建置期塞進頁面的兩份隱藏資料：`label` 是繁中 join key（對 dice-stats.json 的列名），合法地含漢字。 */
const BOARD_PAYLOADS = '#board-stats, #board-offgame';
// 3003（Hex Bullet 系）在 data/offgame-effects.json 的 3203 有手寫樣板（規則 35(i)），「全滿」時明細會印出來。
const BOARD_DIE = '3003';

/** 整頁文字（排除兩份隱藏資料）加上 title 屬性與 img alt，allText 沒讀這兩樣。 */
async function boardHan(page: Page): Promise<string | undefined> {
  const text = await allText(page, BOARD_PAYLOADS);
  const attrs = await page.evaluate(() => [...document.querySelectorAll('[title], img[alt]')]
    .map(e => `${e.getAttribute('title') ?? ''} ${e.getAttribute('alt') ?? ''}`).join(' '));
  return `${text} ${attrs}`.match(new RegExp(`.{0,20}${HAN.source}.{0,20}`))?.[0];
}

test('EN29. /en/board/：lang、可收錄；整頁（含 aria-label、title、alt、收起的選擇網格）沒有漢字；導覽與入口連英文版', async ({ page }) => {
  await page.goto(BOARD_EN);
  await expect(page).toHaveTitle('Random Dice 2 wiki | Board');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expectIndexable(page, BOARD_EN);
  expect(await boardHan(page)).toBeUndefined();
  // 掃描真的讀到了東西：選擇網格 47 顆、名稱是英文。
  await expect(page.locator('#dice-picker .picker-dice')).toHaveCount(47);
  await expect(page.locator(`.picker-dice[data-dice-id="${BOARD_DIE}"] span`)).toHaveText(/^[A-Za-z]/);
  await expect(page.locator('#site-nav a', { hasText: 'Board' })).toHaveAttribute('href', BOARD_EN);
  await expect(page.locator('#offgame-nosave a')).toHaveAttribute('href', '/en/sim/');
  // 繁中頁不受影響。
  await page.goto('/board');
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-Hant');
  await expect(page.locator('h1')).toHaveText('骰盤');
});

test('EN30. /en/board/ 互動：數值卡片、局外加成明細、合作模式播報都沒有漢字', async ({ page }) => {
  await page.goto(BOARD_EN);
  await page.locator('#deck-row .deck-dice[data-slot="0"]').click();
  await page.locator(`.picker-dice[data-dice-id="${BOARD_DIE}"]`).click();
  for (let i = 1; i < 7; i++) await page.locator('#deck-row .pips-inc[data-slot="0"]').click();
  const src = await page.locator('#deck-row .deck-dice[data-slot="0"]').boundingBox();
  const dst = await page.locator('#board-grid .board-cell[data-index="6"]').boundingBox();
  await page.mouse.move(src!.x + src!.width / 2, src!.y + src!.height / 2);
  await page.mouse.down();
  await page.mouse.move(dst!.x + dst!.width / 2, dst!.y + dst!.height / 2, { steps: 12 });
  await page.mouse.up();
  await page.locator('#board-grid .board-cell[data-index="6"]').click();

  const card = page.locator('#dice-card');
  await expect(card).toBeVisible();
  const cardText = async () => ({
    title: await card.locator('.dice-card-title').innerText(),
    rows: await card.locator('dt, dd').allInnerTexts(),
    note: await card.locator('.dice-card-note').innerText(),
  });
  let c = await cardText();
  expect(c.title).toMatch(/^[A-Za-z].* · 7 dots · Power-Up Lv\.1$/);
  expect(c.rows).toContain('Attack Power');
  expect(c.rows.length).toBeGreaterThan(2);
  expect(JSON.stringify(c).match(HAN)).toBeNull();
  expect(c.note).toBe('Dice Tree bonuses (runes, passives) not included');

  await page.locator('#offgame-mode button[data-mode="max"]').click();
  await expect(page.locator('#offgame-mode button[data-mode="max"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#board-live')).toHaveText('Out-of-match bonuses: All maxed');
  c = await cardText();
  expect(JSON.stringify(c).match(HAN)).toBeNull();
  expect(c.note).toBe('Out-of-match bonuses: everything maxed');
  const detail = page.locator('#dice-detail');
  await expect(detail.locator('.detail-offgame li').first()).toBeVisible();
  // 手寫樣板那一條（3203）：英文樣板的句子出現在「局外」或「機制」清單。
  await expect(detail.locator('.detail-offgame li, .detail-mechanic li').filter({ hasText: /additional/ })).not.toHaveCount(0);
  expect((await detail.innerText()).match(HAN)).toBeNull();
  expect(await boardHan(page)).toBeUndefined();

  await page.locator('#board-coop-mode button[data-coop="on"]').click();
  await expect(page.locator('#board-live')).toHaveText('Switched to Co-op; teammate board added');
  await expect(page.locator('#partner-grid')).toBeVisible();
  expect(await boardHan(page)).toBeUndefined();
});

test('EN31. 英文骰盤頁在 320／280 寬不橫捲（對戰與合作模式）', async ({ page }) => {
  for (const width of [320, 280]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto(BOARD_EN);
    for (const coop of [false, true]) {
      if (coop) await page.locator('#board-coop-mode button[data-coop="on"]').click();
      const [sw, iw] = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
      expect(sw, `${coop ? 'coop' : 'pvp'} @${width}`).toBeLessThanOrEqual(iw!);
    }
  }
});

// --- 工具列同高、語言切換 ---------------------------------------------------

test('EN32. 1280 寬：英文、韓文 /tree 與 /sim 的工具列同高（兩頁都折成兩行），模式切換在同一個位置', async ({ page }) => {
  // 契約見 src/CLAUDE.md〈/tree ⇄ /sim 模式切換〉「桌機兩頁工具列同高」。英文字比較寬，兩頁在 1280 都折成兩行，
  // /sim 的列距原本比 /tree 小一階（--space-2 對 --space-3），兩頁差 4px，換頁時整條工具列跳一下。
  await page.setViewportSize({ width: 1280, height: 800 });
  const measure = async (path: string, toolbar: string) => {
    await page.goto(path);
    await ready(page);
    const tb = (await page.locator(toolbar).boundingBox())!;
    const ms = (await page.locator('.mode-switch').boundingBox())!;
    return { h: tb.height, x: ms.x, y: ms.y };
  };
  for (const lang of ['en', 'ko']) {
    const tree = await measure(`/${lang}/tree/`, '#toolbar');
    const sim = await measure(`/${lang}/sim/`, '#sim-toolbar');
    // 前提：兩頁都真的折行了（一行約 61px），否則量的是另一種情況。
    expect(tree.h, `/${lang}/tree/ 的工具列沒有折行，這條量不到它要量的`).toBeGreaterThan(90);
    expect(Math.abs(tree.h - sim.h), `工具列 /${lang}/tree/ ${tree.h}px、/${lang}/sim/ ${sim.h}px`).toBeLessThanOrEqual(0.5);
    expect(Math.abs(tree.x - sim.x), `${lang}：模式切換的 x 不同`).toBeLessThanOrEqual(0.5);
    expect(Math.abs(tree.y - sim.y), `${lang}：模式切換的 y 不同`).toBeLessThanOrEqual(0.5);
  }
});

/** [所在頁, 切換連結的目標, lang／hreflang, 連結的字（語言自稱）, 下拉開關的字（目前的語言）] */
const SWITCH = [
  ['/tree/', '/en/tree/', 'en', 'English', '中文'],
  ['/en/dice/', '/dice/', 'zh-Hant', '繁體中文', 'EN'],
  // 沒有英文版的頁連英文首頁。
  ['/events/', '/en/', 'en', 'English', '中文'],
  ['/events/rick-lab-2026/', '/en/', 'en', 'English', '中文'],
  ['/en/', '/', 'zh-Hant', '繁體中文', 'EN'],
  ['/', '/en/', 'en', 'English', '中文'],
  ['/tree/', '/ko/tree/', 'ko', '한국어', '中文'],
  ['/en/dice/', '/ko/dice/', 'ko', '한국어', 'EN'],
  ['/events/', '/ko/', 'ko', '한국어', '中文'],
  ['/ko/rewards/', '/rewards/', 'zh-Hant', '繁體中文', 'KO'],
  ['/ko/rewards/', '/en/rewards/', 'en', 'English', 'KO'],
  ['/tree/', '/fr/tree/', 'fr', 'Français', '中文'],
  ['/en/dice/', '/fr/dice/', 'fr', 'Français', 'EN'],
  ['/events/', '/fr/', 'fr', 'Français', '中文'],
  ['/fr/rewards/', '/rewards/', 'zh-Hant', '繁體中文', 'FR'],
  ['/fr/rewards/', '/ko/rewards/', 'ko', '한국어', 'FR'],
] as const;
/** 指名語言下拉裡的一條連結。 */
const switchTo = (lang: string) => `${LANG_SWITCH}[hreflang="${lang}"]`;
/** 打開語言下拉、按下其中一條。 */
async function pickLang(page: Page, lang: string) {
  await page.locator(LANG_MENU).click();
  await page.locator(switchTo(lang)).click();
}

test('EN33. 導覽列的語言切換：連同一頁的另一個語言（沒有就連那個語言的首頁），按下去就換過去', async ({ page }) => {
  // 名字＝看得見的字＋只給讀屏的「語言」（那一頁的語言寫的）。
  const NAMES: Record<string, string> = { 中文: '中文 語言', EN: 'EN Language', FR: 'FR Langue', KO: 'KO 언어' };
  for (const [from, to, lang, text, current] of SWITCH) {
    await page.goto(from);
    // 只有一個開關，寫目前的語言。
    const menu = page.locator(LANG_MENU);
    await expect(menu, from).toHaveCount(1);
    await expect(menu, from).toHaveText(NAMES[current]!);
    await expect(menu, from).toHaveAccessibleName(NAMES[current]!);
    await expect(page.locator(LANG_SWITCH), from).toHaveCount(3);
    // 收合的 <details> 裡的連結不在無障礙樹上（名字讀出來是空的），先展開。
    await menu.click();
    const sw = page.locator(switchTo(lang));
    await expect(sw, from).toHaveCount(1);
    await expect(sw, from).toHaveAttribute('href', to);
    await expect(sw, from).toHaveText(text);
    await expect(sw, from).toHaveAttribute('lang', lang);
    await expect(sw, from).toHaveAttribute('hreflang', lang);
    await expect(sw, from).toHaveAccessibleName(text);
    // 下拉在導覽列最右端、捲動盒外面（窄螢幕上不會被捲走）。
    expect(await sw.evaluate(el => {
      const details = el.closest('details')!;
      return details.classList.contains('nav-lang-menu') && details.parentElement!.id === 'site-nav' && !details.nextElementSibling;
    }), from).toBe(true);
  }
  // 真的按下去：繁中 → 英文 → 繁中，回到同一頁。
  await page.goto('/tree/');
  await pickLang(page, 'en');
  await page.waitForURL(/\/en\/tree\/$/);
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await pickLang(page, 'zh-Hant');
  await page.waitForURL(/\/tree\/$/);
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-Hant');
  expect(new URL(page.url()).pathname).toBe('/tree/');

  // 選取的節點來回帶著走；搜尋字（`q`，那個語言的名稱）不帶。
  await page.goto('/tree/?node=1001&q=火');
  await ready(page);
  await pickLang(page, 'en');
  await page.waitForURL(u => u.pathname === '/en/tree/');
  expect(new URL(page.url()).search).toBe('?node=1001');
  await ready(page);
  await expect(page.locator('#detail h2').first()).toHaveText(EN['1001']!.name);
  await pickLang(page, 'zh-Hant');
  await page.waitForURL(u => u.pathname === '/tree/');
  expect(new URL(page.url()).search).toBe('?node=1001');
  await ready(page);
  await expect(page.locator('#detail h2').first()).toHaveText(tree.nodes.find(n => n.id === '1001')!.name);

  // 詞條錨點來回帶著走（BURN 在第三個分類，看得見＝真的跳到它）。
  await page.goto('/en/guide/keywords/#BURN');
  await pickLang(page, 'zh-Hant');
  await page.waitForURL(u => u.pathname === '/guide/keywords/');
  expect(new URL(page.url()).hash).toBe('#BURN');
  await expect(page.locator('#BURN')).toBeVisible();
  await pickLang(page, 'en');
  await page.waitForURL(u => u.pathname === '/en/guide/keywords/');
  expect(new URL(page.url()).hash).toBe('#BURN');
  await expect(page.locator('#BURN')).toBeVisible();

  // 關閉：跟「遊戲介紹」同一支腳本（Base.astro 的 menus）。Esc 關掉、焦點回開關；點外面關掉；開另一個下拉時它收起來。
  await page.goto('/dice/');
  const lm = page.locator('#site-nav .nav-lang-menu');
  await page.locator(LANG_MENU).click();
  await expect(lm).toHaveAttribute('open', '');
  await page.keyboard.press('Escape');
  await expect(lm).not.toHaveAttribute('open');
  await expect(page.locator(LANG_MENU)).toBeFocused();
  await page.locator(LANG_MENU).click();
  await page.locator('main h1').click();
  await expect(lm).not.toHaveAttribute('open');
  await page.locator(LANG_MENU).click();
  await page.locator('#site-nav .nav-menu > summary').click();
  await expect(page.locator('#site-nav .nav-menu')).toHaveAttribute('open', '');
  await expect(lm).not.toHaveAttribute('open');

  // 沒有對應譯頁（連那個語言的首頁）時什麼都不帶。
  await page.goto('/events/?node=1001#x');
  await page.locator(switchTo('en')).dispatchEvent('pointerdown');
  await expect(page.locator(switchTo('en'))).toHaveAttribute('href', '/en/');
});

test('EN34. 語言下拉在 280–1280 都完整看得見、點得到，展開後的面板也在畫面內；導覽列一行、高度跟 1280 一樣（譯文頁 721 寬也是）', { tag: '@mobile' }, async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/dice/');
  const navH = (await page.locator('#site-nav').boundingBox())!.height;
  for (const width of [280, 320, 390, 720, 721, 832, 833, 960, 961, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    for (const path of ['/dice/', '/en/dice/', '/fr/dice/', '/ko/dice/']) {
      await page.goto(path);
      const at = `${path} @${width}`;
      const r = await page.evaluate(sel => {
        // 點中心那一點拿到的是它自己（或它裡面的東西），而且整個在畫面內。
        const reach = (el: Element) => {
          const b = el.getBoundingClientRect();
          const hit = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
          return b.width > 0 && b.left >= 0 && b.right <= document.documentElement.clientWidth && (hit === el || el.contains(hit));
        };
        const nav = document.getElementById('site-nav')!;
        const menu = document.querySelector(sel)!;
        return {
          navH: nav.getBoundingClientRect().height,
          rows: new Set([...nav.querySelectorAll('.nav-links > a, :scope > a, :scope > :is(.nav-menu, .nav-lang-menu) > summary')]
            .map(n => Math.round(n.getBoundingClientRect().top))).size,
          reach: reach(menu),
          updated: getComputedStyle(nav.querySelector('.nav-updated')!).display !== 'none',
          // 開關的右緣離導覽列內容區右緣多遠（它貼在最右端）。
          rightGap: nav.getBoundingClientRect().right - parseFloat(getComputedStyle(nav).paddingRight) - menu.getBoundingClientRect().right,
        };
      }, LANG_MENU);
      expect(r.reach, `${at}：語言下拉的開關不在畫面內或被蓋住`).toBe(true);
      expect(r.rows, `${at}：導覽列折成 ${r.rows} 列`).toBe(1);
      expect(Math.abs(r.navH - navH), `${at}：導覽列高 ${r.navH}px（1280 是 ${navH}px）`).toBeLessThan(0.5);
      // 「上次更新」：繁中 721 起顯示；譯文的字比較寬，52em（832px）以下藏起來才放得下（chrome.css）。
      const shown = width > 720 && (path === '/dice/' || (path === '/fr/dice/' ? width > 960 : width > 832));
      expect(r.updated, `${at}：「上次更新」${r.updated ? '顯示' : '隱藏'}`).toBe(shown);
      expect(Math.abs(r.rightGap), `${at}：語言下拉沒有貼在導覽列最右端（差 ${r.rightGap}px）`).toBeLessThan(1);

      // 展開：面板在導覽列最右端，往左長，不能伸出視窗（撐出橫捲）；每一條都點得到。
      await page.locator(LANG_MENU).click();
      await expect(page.locator(LANG_SWITCH).first(), at).toBeVisible();
      const open = await page.evaluate(sel => {
        const reach = (el: Element) => {
          const b = el.getBoundingClientRect();
          const hit = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
          return b.width > 0 && b.left >= 0 && b.right <= document.documentElement.clientWidth && (hit === el || el.contains(hit));
        };
        const panel = document.querySelector('#site-nav .nav-lang-items')!.getBoundingClientRect();
        return {
          inside: panel.left >= 0 && panel.right <= document.documentElement.clientWidth,
          overflow: document.documentElement.scrollWidth - window.innerWidth,
          reach: [...document.querySelectorAll(sel)].map(reach),
        };
      }, LANG_SWITCH);
      expect(open.inside, `${at}：展開的面板伸出視窗`).toBe(true);
      expect(open.overflow, `${at}：展開後整頁橫捲 ${open.overflow}px`).toBeLessThanOrEqual(0);
      expect(open.reach, `${at}：面板裡的連結點不到`).toEqual([true, true, true]);
    }
  }
});

test('EN36. 瀏覽器端的 JS 不帶譯文介面字典；/tree、/sim、/board 的譯文頁內嵌自己語言的那一份（#ui-dict）', async ({ page }) => {
  // 掃全部打包出的 JS：字典進了共用 chunk 的話，繁中讀者也要下載每一種語言（i18n.ts 的 DICT 註解）。
  // 短字串（`Dice`、`Nature`）本來就會在骰子名稱等資料裡出現，只看 12 字元以上的句子。
  const js = readdirSync('dist/_astro').filter(f => f.endsWith('.js')).map(f => readFileSync(`dist/_astro/${f}`, 'utf8')).join('\n');
  // 剛加進來的語言字典可以是空的（缺鍵退回繁中），句數只對全部語言加總要求，免得這條掃了個空。
  // 比對整個字串字面值（含引號）：`/board` 的腳本合法地帶著 board-i18n.ts 的每一種語言，那裡的長句可能包含字典裡的短句。
  const literal = (s: string) => ['"', "'", '`'].some(q => js.includes(`${q}${JSON.stringify(s).slice(1, -1)}${q}`));
  let scanned = 0;
  for (const lang of Object.keys(DICT).filter(l => l !== 'zh-Hant') as Lang[]) {
    const own = Object.values(DICT[lang]).filter(s => s.length >= 12);
    scanned += own.length;
    expect(own.filter(literal), lang).toEqual([]);
  }
  expect(scanned).toBeGreaterThan(50);
  for (const path of ['/en/tree/', '/en/sim/', '/en/board/', '/fr/tree/']) {
    await page.goto(path);
    const lang = path.split('/')[1];
    expect(JSON.parse(await page.locator('#ui-dict').textContent() ?? '').lang, path).toBe(lang);
  }
  // 繁中頁不內嵌（字典本來就在模組裡），HTML 不變。
  await page.goto('/tree/');
  await expect(page.locator('#ui-dict')).toHaveCount(0);
});
