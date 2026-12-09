import { test, expect, type Page } from './fixtures';

const ready = (page: Page) => page.waitForFunction(() => Boolean(window.__tree));
const openTools = async (page: Page) => {
  const fab = page.locator('#sim-fab-more');
  if (await fab.isVisible() && !(await page.locator('#sim-toolbar.is-open').count())) await fab.click();
};
const expectFrenchPresentation = async (page: Page) => {
  const remnants = await page.evaluate(() => {
    const excluded = 'script,style,pre,code,textarea,[translate="no"],[lang="zh-Hant"]';
    const han = /\p{Script=Han}/u;
    const found: string[] = [];
    const permitted = (element: Element) => !element.closest(excluded);
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode;
      if (node.parentElement && permitted(node.parentElement) && han.test(node.textContent ?? '')) {
        found.push(`text: ${(node.textContent ?? '').trim().slice(0, 100)}`);
      }
    }
    for (const element of document.body.querySelectorAll('*')) {
      if (!permitted(element)) continue;
      for (const name of ['title', 'aria-label', 'aria-description']) {
        const value = element.getAttribute(name);
        if (value && han.test(value)) found.push(`${name}: ${value.slice(0, 100)}`);
      }
    }
    return [...new Set(found)].slice(0, 30);
  });
  expect(remnants).toEqual([]);
};

test('FR runtime: tree search folds accents and keeps keyword references canonical', { tag: '@mobile' }, async ({ page }) => {
  await page.goto('/fr/tree/');
  await ready(page);
  await page.locator('#search').fill('feu');
  await expect.poll(() => page.evaluate(() => window.__tree.state().filteredOut.includes('1001'))).toBe(false);
  await page.locator('#search').fill('brulure');
  await expect.poll(() => page.evaluate(() => window.__tree.state().filteredOut.includes('1001'))).toBe(false);
  await page.locator('#search').clear();
  const fire = page.locator('.tree-a11y-node[data-id="1001"]');
  await fire.focus();
  await fire.press('Enter');
  await expect(page.locator('#detail')).toBeVisible();
  await page.locator('#detail [data-detail-awakening]').click();
  const keyword = page.locator('#detail .kw[data-term="燙傷"]');
  await expect(keyword).toBeVisible();
  await expect(keyword).toContainText('Brûlure');
  await keyword.click();
  await page.locator('#detail [data-detail-search="燙傷"]').click();
  await expect(page.locator('#search')).toHaveValue('燙傷');
  await expect(page).toHaveURL(/\/fr\/tree\/\?.*q=/);
  await expectFrenchPresentation(page);
});

test('FR runtime: sim totals and saved progress survive locale change', { tag: '@mobile' }, async ({ page }) => {
  await page.goto('/fr/sim/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await ready(page);
  const rune = page.locator('.tree-a11y-node[data-id="1201"]');
  await rune.focus();
  await rune.press('Enter');
  await expect.poll(() => page.evaluate(() => window.__tree.state().sim?.owned.includes('1201'))).toBe(true);
  await expect(page.locator('#sim-detail')).toContainText('Retirer ce nœud');
  await expect(page.locator('#sim-detail')).not.toContainText('下一級');
  const frenchCost = await page.locator('#sim-total').innerText();
  await page.goto('/sim/');
  await ready(page);
  await expect.poll(() => page.evaluate(() => window.__tree.state().sim?.owned.includes('1201'))).toBe(true);
  const chineseCost = await page.locator('#sim-total').innerText();
  expect(frenchCost.match(/[\d,]+/g)).toEqual(chineseCost.match(/[\d,]+/g));
  await page.goto('/fr/sim/');
  await ready(page);
  await openTools(page);
  await page.locator('#sim-image-toggle').click();
  await page.locator('#sim-export-compact').click();
  await expect(page.locator('#sim-image-dialog')).toBeVisible({ timeout: 15_000 });
  await expect.poll(() => page.locator('#sim-image-out').evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  await expectFrenchPresentation(page);
});

test('FR runtime: board uses canonical dice IDs and translates the generated stat card', { tag: '@mobile' }, async ({ page }) => {
  await page.goto('/fr/board/');
  await page.locator('#deck-row .deck-dice[data-slot="0"]').click();
  const fire = page.locator('.picker-dice[data-dice-id="1001"]');
  await expect(fire).toBeVisible();
  await fire.click();
  const from = (await page.locator('#deck-row .deck-dice[data-slot="0"]').boundingBox())!;
  const to = (await page.locator('#board-grid .board-cell[data-index="6"]').boundingBox())!;
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 12 });
  await page.mouse.up();
  const cell = page.locator('#board-grid .board-cell[data-index="6"]');
  await expect(cell.locator('img')).toBeVisible();
  await cell.click();
  await expect(page.locator('#dice-card')).toBeVisible();
  await expect(page.locator('#dice-card')).toContainText('Dé Feu');
  await expect(page.locator('#dice-card')).not.toContainText('火骰子');
  await page.locator('#board-export').click();
  await expect(page.locator('#board-export-out')).toBeVisible({ timeout: 15_000 });
  await expect.poll(() => page.locator('#board-export-img').evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  await expectFrenchPresentation(page);
});

test('FR runtime: hidden data payloads stay canonical and glossary links keep their term keys', { tag: '@mobile' }, async ({ page }) => {
  await page.goto('/dice/');
  const chineseTerms = JSON.parse((await page.locator('#codex-terms').textContent())!);
  await page.goto('/fr/dice/');
  const frenchTerms = JSON.parse((await page.locator('#codex-terms').textContent())!);
  expect(frenchTerms).toEqual(chineseTerms);
  const burn = page.locator('.dice-card a.kw-link[data-term="燙傷"]').first();
  await expect(burn).toBeVisible();
  await expect(burn).toContainText('Brûlure');
  await burn.click();
  await expect(page.locator('.card-term-view:visible')).toContainText('Brûlure');
  await expect(page.locator('.card-term-search:visible')).toHaveAttribute('href', /\/fr\/tree\/\?q=/);
  await expectFrenchPresentation(page);

  await page.goto('/board/');
  const chineseStats = JSON.parse((await page.locator('#board-stats').textContent())!);
  const chineseOffgame = JSON.parse((await page.locator('#board-offgame').textContent())!);
  await page.goto('/fr/board/');
  expect(JSON.parse((await page.locator('#board-stats').textContent())!)).toEqual(chineseStats);
  expect(JSON.parse((await page.locator('#board-offgame').textContent())!)).toEqual(chineseOffgame);
});
