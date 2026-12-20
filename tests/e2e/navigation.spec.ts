import { test, expect, watchPageErrors } from './fixtures';
import { settleViewTransition } from './probe';

for (const [width, height] of [[320, 568], [390, 844], [430, 932]]) {
  test(`NAV. ${width}×${height} 觸控、裁切、關閉與跳頁`, { tag: '@mobile' }, async ({ browser }, testInfo) => {
    const context = await browser.newContext({ baseURL: testInfo.project.use.baseURL, viewport: { width: width!, height: height! }, isMobile: true, hasTouch: true });
    // 自己開的 context 不在全域 pageerror 防線裡（見 fixtures.ts），這裡自己接。
    const pageErrors = watchPageErrors(context);
    const page = await context.newPage();
    await page.goto('/');
    const links = page.locator('.nav-links');
    const summary = page.locator('.nav-menu > summary');
    const details = page.locator('.nav-menu');
    const panel = page.locator('.nav-menu-items');
    await details.evaluate(n => {
      const events: string[] = [];
      (window as Window & { navEvents?: string[] }).navEvents = events;
      n.addEventListener('click', () => events.push(`click:${(n as HTMLDetailsElement).open}`));
      n.addEventListener('toggle', () => events.push(`toggle:${(n as HTMLDetailsElement).open}`));
    });
    // 這條要守的是「連結列捲過之後，下拉還在不在原位、點不點得到」。390 與 430 現在塞得下、捲不動，
    // 只有 320 還會溢出：那一格一定要真的捲過才開下拉，否則整條測試量不到它原本要量的情境。
    const overflowing = await links.evaluate(n => n.scrollWidth > n.clientWidth);
    if (width === 320) expect(overflowing, '320px 連結列應該塞不下（正向控制：塞得下的話換一個更窄的寬度）').toBe(true);
    await links.evaluate(n => { n.scrollLeft = n.scrollWidth; });
    if (overflowing) expect(await links.evaluate(n => n.scrollLeft), '連結列塞不下卻捲不動').toBeGreaterThan(0);
    await summary.tap();
    await expect(details).toHaveAttribute('open', '');
    const metrics = await panel.evaluate(menu => {
      const nav = document.querySelector('#site-nav')!;
      const links = document.querySelector('.nav-links')!;
      const r = menu.getBoundingClientRect();
      return { open: (menu.parentElement as HTMLDetailsElement).open,
        box: { x: r.x, y: r.y, width: r.width, height: r.height },
        nav: [nav.scrollWidth, nav.clientWidth, nav.scrollHeight, nav.clientHeight],
        links: [links.scrollWidth, links.clientWidth, links.scrollHeight, links.clientHeight],
        overflow: [getComputedStyle(nav).overflowX, getComputedStyle(nav).overflowY],
        position: getComputedStyle(menu).position,
        containingBlock: (menu as HTMLElement).offsetParent?.id,
        navPosition: getComputedStyle(nav).position,
        navZIndex: getComputedStyle(nav).zIndex,
        backdropFilter: getComputedStyle(nav).backdropFilter,
        events: (window as Window & { navEvents?: string[] }).navEvents,
        hits: [...menu.querySelectorAll('a')].every(a => { const b = a.getBoundingClientRect();
          return menu.contains(document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2)); }),
      };
    });
    expect(metrics.open && metrics.hits).toBe(true);
    expect(metrics.overflow).toEqual(['visible', 'visible']);
    expect(metrics.position).toBe('absolute');
    expect(metrics.containingBlock).toBe('site-nav');
    await testInfo.attach('navigation-metrics', { body: JSON.stringify(metrics, null, 2), contentType: 'application/json' });
    await expect(panel).toBeVisible();
    expect(metrics.box.y).toBeGreaterThan((await page.locator('#site-nav').boundingBox())!.height);
    await page.screenshot({ path: testInfo.outputPath('menu.png') });
    await page.keyboard.press('Escape');
    await expect(details).not.toHaveAttribute('open');
    await expect(summary).toBeFocused();
    // 使用首頁固定的非互動元素，而非猜測 viewport 底部座標（可能命中 GitHub 連結）。
    // 挑更新日誌的標題：它在主視覺下面，捲到視口底部時不會被展開的下拉面板蓋住
    // （版本段落在主視覺裡，就在面板正下方，點不到）。
    const outside = page.locator('.home-changelog .sec-title');
    await expect(outside).toHaveCount(1);
    await expect(outside.locator('a, button, input, select, textarea, [role="button"]')).toHaveCount(0);
    await outside.evaluate(n => n.scrollIntoView({ block: 'end' }));
    const homeUrl = page.url();
    await summary.tap();
    await expect(details).toHaveAttribute('open', '');
    await outside.tap();
    await expect(page).toHaveURL(homeUrl);
    await expect(details).not.toHaveAttribute('open');
    for (const href of ['/guide/', '/rewards/']) {
      await summary.tap();
      await panel.locator(`a[href="${href}"]`).tap();
      await expect(page).toHaveURL(new RegExp(`${href}$`));
    }
    expect(pageErrors, '頁面腳本丟出未捕捉的例外').toEqual([]);
    await context.close();
    const noJS = await browser.newContext({ baseURL: testInfo.project.use.baseURL, viewport: { width: width!, height: height! }, isMobile: true, hasTouch: true, javaScriptEnabled: false });
    const fallback = await noJS.newPage();
    await fallback.goto('/');
    await fallback.locator('.nav-menu > summary').tap();
    await expect(fallback.locator('.nav-menu')).toHaveAttribute('open', '');
    await fallback.locator('.nav-menu-items a[href="/guide/"]').tap();
    await expect(fallback).toHaveURL(/\/guide\/?$/);
    // 關掉 JS 時要自己等過場跑完才點下一下（原因見 settleViewTransition）。
    await settleViewTransition(fallback);
    await fallback.locator('.nav-menu > summary').tap();
    await fallback.locator('.nav-menu-items a[href="/rewards/"]').tap();
    await expect(fallback).toHaveURL(/\/rewards\/?$/);
    await noJS.close();
  });
}
