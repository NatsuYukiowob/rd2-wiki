/**
 * 從 `:root` 讀一個時間類的 CSS 變數，換算成毫秒。
 *
 * CLAUDE.md 明訂「動畫長度一律從 CSS 讀，JS 不寫第二份」——這支就是那個「一份」。
 * 2026-08-26 之前它有兩份逐字相同的複本（`src/scripts/tree-canvas.ts` 的 `cssMs()` 與
 * `src/pages/[...lang]/dice.astro` 的 `SLIDE_MS`）。
 *
 * ⚠️ **`s` 那條分支不是防禦性程式碼，是必要的**：Astro 的 CSS 壓縮會把
 * `--t-med: 200ms` 改寫成 `--t-med: .2s`。用裸的 `parseFloat` 讀會拿到
 * **0.2**，而不是 200——差三個數量級，而且**只在建置產物裡發生**，`astro dev` 不壓縮，
 * 本機開發完全看不出來。
 *
 * ⚠️ 不要為了「順便支援」而加上 `parseFloat` 的裸數字分支：無單位的時間值在 CSS 裡是
 * 無效的，讀到那種東西代表變數名打錯或值寫錯，退回 fallback 才是對的。
 *
 * @param name 變數名，含前置的兩個連字號（例：`'--t-med'`）。
 * @param fallback 讀不到或解析不出正數時的退路（沒有版面的環境如單元測試的 linkedom）。
 */
export function cssMs(name: string, fallback: number): number {
  if (typeof getComputedStyle !== 'function' || typeof document === 'undefined') return fallback;
  const raw = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return msFromCss(raw, fallback);
}

/**
 * 純字串版，方便單元測試直接餵值進來（`getComputedStyle` 在 linkedom 底下拿不到東西）。
 * ⚠️ 順序不能反：`'440ms'` 也是 `.endsWith('s')`，先判 `ms` 才不會被當成 440 秒。
 */
export function msFromCss(raw: string, fallback: number): number {
  const ms = raw.endsWith('ms') ? parseFloat(raw)
    : raw.endsWith('s') ? parseFloat(raw) * 1000
      : NaN;
  return Number.isFinite(ms) && ms > 0 ? ms : fallback;
}
