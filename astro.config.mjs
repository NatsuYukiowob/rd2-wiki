// Astro 站台設定。
// 純靜態產出（output: 'static'）：build:data 先產生 src/generated/tree.json 與
// public/assets 圖示資產，astro build 再把整站編譯進 dist/。
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import devEditor from './tools/dev-editor/integration.ts';
import { renameSync, rmdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { isUnlaunchedPath, translatedLangPaths } from './src/lib/i18n.ts';

// 譯文版 404：Astro 只把根目錄的 404 當特例（產出 `404.html`），`src/pages/[...lang]/404.astro` 的譯文版產出的是
// `en/404/index.html`。Cloudflare Pages 對未知路徑找的是最近一層目錄的 `404.html`，所以建置後搬過去。
const lang404 = {
  name: 'lang-404',
  hooks: {
    'astro:build:done': ({ dir }) => {
      for (const { params } of translatedLangPaths()) {
        const base = fileURLToPath(new URL(`${params.lang}/`, dir));
        renameSync(`${base}404/index.html`, `${base}404.html`);
        rmdirSync(`${base}404`);
      }
    },
  },
};

export default defineConfig({
  // `site` 同時餵三個地方：sitemap 裡的 <loc>、Base.astro 的 canonical 與 og:url。
  // 換網域（#27）時只改這一行，不要在版面裡再寫死一次。
  site: 'https://rd2wiki.org',
  output: 'static',
  // Astro 7 的預設改成 'jsx'（行內元素之間的空白會被吃掉）；固定 true 維持原本的 HTML 空白。
  compressHTML: true,
  // Astro 7 把 build.target 設成 esnext，CSS 壓縮器（lightningcss）沒有瀏覽器目標時會把 CSS 改寫成
  // 最新語法：`@media (max-width: 720px)` 變 `(width<=720px)`（Safari 16.4 以前不認，手機版規則整批失效）、
  // 丟掉 `-webkit-` 前綴。給它目標才會保留舊寫法並自動補前綴。tests/e2e/static.spec.ts 的 ST9 守這件事。
  vite: { build: { cssTarget: ['chrome107', 'edge107', 'firefox104', 'safari16'] } },
  // sitemap 的 filter 排除兩種：不在 `src/lib/i18n.ts` 的 `LAUNCHED_LANGS` 的語言頁（還沒上線，那些頁同時是 noindex；
  // 已上線的語言頁照收），以及下面講的譯文版 404（根目錄的 404 不在這裡排除，見下一段）。
  // ⚠️ 不要在這裡加排除 404：一開始寫了 `filter: page => !page.includes('/404')`，怕 404 頁被收進去——實測
  // （2026-08-22，@astrojs/sitemap 3.7.3）**拿掉 filter 產出的 <loc> 一樣只有三個**，
  // 404 是這個套件預設就排除的。那個 filter 是一行永遠為真的死碼，留著會讓下一個人
  // 以為「排除 404」是我們設定的功勞。`tests/e2e/seo.spec.ts` 的 SEO-2 仍然斷言 sitemap
  // 不含 404——那條守的是上游哪天改掉這個預設。
  // devEditor 只在 `astro dev` 生效（本機文字編輯器，見 CLAUDE.md），build 時是空操作。
  // 譯文版 404（`/en/404/`）不在套件的預設排除裡（它只認根目錄的 404 與 Astro i18n 設定的語言），而且建置後
  // 被 `lang404` 搬走、那個網址不存在：已上線語言的 `/<語言>/404/` 不排除的話會被收進 sitemap（SEO-2 會紅）。
  integrations: [sitemap({ filter: page => { const p = new URL(page).pathname; return !isUnlaunchedPath(p) && !/^\/[^/]+\/404\/$/.test(p); } }), devEditor(), lang404],
});
