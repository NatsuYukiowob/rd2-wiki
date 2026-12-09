import { test, expect } from './fixtures';
import { parseHTML } from 'linkedom';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

// Inspect the actual prerendered output, including collapsed details and labels.
// This catches missing translations even when Astro splits a source phrase into
// several text nodes. Code samples and deliberately canonical text are exempt.
test('FR static: every generated French page is translated before JavaScript runs', async () => {
  const missing: string[] = [];
  let pages = 0;
  async function check(directory: string): Promise<void> {
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      const file = join(directory, entry.name);
      if (entry.isDirectory()) { await check(file); continue; }
      if (!entry.name.endsWith('.html')) continue;
      pages++;
      const { document } = parseHTML(await readFile(file, 'utf8'));
      expect(document.documentElement.lang, file).toBe('fr');
      function walk(node: Node): void {
        if (node.nodeType === 3 && /\p{Script=Han}/u.test(node.textContent ?? '')) {
          missing.push(`${file}: ${(node.textContent ?? '').trim()}`);
        }
        if (node.nodeType === 1) {
          const element = node as Element;
          if (element.matches('script, style, pre, code, textarea, [translate="no"], [lang="zh-Hant"]')) return;
          for (const attribute of ['title', 'alt', 'placeholder', 'aria-label', 'aria-description', 'label']) {
            const value = element.getAttribute(attribute);
            if (value && /\p{Script=Han}/u.test(value)) missing.push(`${file} [${attribute}]: ${value}`);
          }
          if (element.matches('meta[name="description"], meta[property="og:description"]') && /\p{Script=Han}/u.test(element.getAttribute('content') ?? '')) {
            missing.push(`${file} [description]: ${element.getAttribute('content')}`);
          }
          if (element.matches('a[href^="/fr/"]')) {
            expect(new URL(element.getAttribute('href')!, 'https://example.com').pathname, file).not.toMatch(/\.(?:png|webp|jpg|svg|json)$/);
          }
        }
        for (const child of [...node.childNodes]) walk(child);
      }
      walk(document.documentElement as unknown as Node);
    }
  }
  await check('dist/fr');
  expect(pages).toBeGreaterThanOrEqual(21);
  expect(missing, 'Add translations for the actual rendered fragments').toEqual([]);
});

test('FR navigation: language switch preserves current query and anchor @mobile', async ({ page }) => {
  await page.goto('/fr/guide/keywords/?q=feu#burn');
  const target = page.locator('#site-nav .language-switch');
  await expect(target).toHaveAttribute('href', /\/guide\/keywords\/\?q=feu#burn$/);
  await page.evaluate(() => history.replaceState(null, '', '?q=vent#updated'));
  await target.focus();
  await expect(target).toHaveAttribute('href', /\/guide\/keywords\/\?q=vent#updated$/);
  await target.click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-Hant');
  await expect(page).toHaveURL(/\/guide\/keywords\/\?q=vent#updated$/);
});

test('FR layout: longer translated labels fit the viewport @mobile', async ({ page }) => {
  for (const route of ['/fr/', '/fr/tree/', '/fr/sim/', '/fr/board/', '/fr/dice/', '/fr/guide/keywords/', '/fr/rewards/']) {
    await page.goto(route);
    await page.evaluate(() => document.fonts.ready);
    const dimensions = await page.evaluate(() => ({
      width: innerWidth,
      content: document.documentElement.scrollWidth,
    }));
    expect(dimensions.content, route).toBeLessThanOrEqual(dimensions.width + 1);
    await expect(page.locator('#site-nav .language-switch')).toBeInViewport();
  }
});
