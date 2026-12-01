import type { Page } from '@playwright/test';

/**
 * 在頁面裡把一個 CSS 變數解析成瀏覽器正規化過的顏色字串，好跟 computed style 直接比。
 *
 * 抽出來共用：chrome.spec.ts 與 codex.spec.ts 原本各有一份逐字相同的實作。
 */
export async function resolveColor(page: Page, cssVar: string): Promise<string> {
  return page.evaluate(name => {
    const probe = document.createElement('span');
    probe.style.color = `var(${name})`;
    document.body.appendChild(probe);
    const c = getComputedStyle(probe).color;
    probe.remove();
    return c;
  }, cssVar);
}

/**
 * 進場動畫已經拿掉，`data-enter` 不會再出現，這支現在立刻通過。
 * 留著是因為量卡片幾何的測試都呼叫它；之後若再加任何「載入後才定型」的效果，等它收掉的動作放這裡。
 */
export async function settleEnter(page: Page): Promise<void> {
  await page.waitForFunction(() => !document.documentElement.hasAttribute('data-enter'),
    undefined, { timeout: 5000 });
}

/** CSS 的時間字串（`0.28s`／`280ms`）換成毫秒。 */
export const cssTimeMs = (value: string): number =>
  Math.round(parseFloat(value) * (value.trim().endsWith('ms') ? 1 : 1000));

/**
 * 動效 token 的 computed 值：`--slide-ms`（毫秒）、`--e-out`、`--e-spring`。
 *
 * ⚠️ 不能直接讀自訂屬性的原字串：建置會改寫它（`dist` 裡是 `--slide-ms:.28s`、
 * `--e-out:cubic-bezier(.22, 1, .36, 1)`），而 computed style 與 Web Animations 回的是
 * `0.28s`、`cubic-bezier(0.22, 1, 0.36, 1)`。跟 `resolveColor()` 同一招：掛到探針元素上讓瀏覽器解。
 */
export async function tokenTiming(page: Page): Promise<{ slideMs: number; out: string; spring: string }> {
  const raw = await page.evaluate(() => {
    const read = (easing: string) => {
      const probe = document.createElement('span');
      probe.style.transitionDuration = 'var(--slide-ms)';
      probe.style.transitionTimingFunction = `var(${easing})`;
      document.body.appendChild(probe);
      const cs = getComputedStyle(probe);
      const got = { duration: cs.transitionDuration, easing: cs.transitionTimingFunction };
      probe.remove();
      return got;
    };
    return { out: read('--e-out'), spring: read('--e-spring') };
  });
  return { slideMs: cssTimeMs(raw.out.duration), out: raw.out.easing, spring: raw.spring.easing };
}

/**
 * 等跨頁過場跑完（沒有過場就立刻回來）。
 *
 * 只有**關掉 JS 的 context** 需要：過場那 0.28 秒整頁蓋著快照、點不到東西，開著 JS 時 Playwright 的
 * 動作會自己重試到點得到為止；關掉 JS 時它第一次檢查落在過場中途就再也不恢復，一路卡到逾時
 * （實測 5/5）。真的使用者不受影響：關 JS、換頁 0.7 秒後用原始滑鼠點，跟開著 JS 一樣點得到。
 * `page.evaluate` 走 CDP，關掉 JS 也能用。
 */
export async function settleViewTransition(page: Page): Promise<void> {
  const running = () => page.evaluate(() => document.getAnimations()
    .some(a => (a.effect as KeyframeEffect | null)?.pseudoElement?.startsWith('::view-transition')));
  const pause = () => new Promise(resolve => setTimeout(resolve, 25));
  // 網址換了不代表過場開始了：新頁第一次繪製之前還沒有過場的動畫，這時就回去的話下一下照樣撞上。
  // 所以先等它出現（等不到＝這次換頁沒有過場），再等它消失。等待上限抓寬：慢的機器第一次繪製可能
  // 要好幾百毫秒，而等不到的代價只是這一次多等兩秒。
  const appearBy = Date.now() + 2000;
  while (!(await running()) && Date.now() < appearBy) await pause();
  const deadline = Date.now() + 5000;
  while (await running()) {
    if (Date.now() > deadline) throw new Error('跨頁過場 5 秒還沒跑完');
    await pause();
  }
}
