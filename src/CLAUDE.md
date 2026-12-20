# 頁面（各頁的契約）

頁面本體在 `src/pages/`、腳本在 `src/scripts/`、樣式在 `src/styles/`，三處都適用本檔；全站規則見 repo 根目錄 `CLAUDE.md`。
⚠️ 本檔不可搬進 `src/pages/`：Astro 會把那裡的 `.md` 建成公開頁面。
每條只留結論＋檔案指標＋守它的測試；成因與實測數字在該處的程式碼註解裡。

## 跨頁共通

- **「文字進得了 HTML」是靜態頁存在的理由**：多個檔位／模式的文字**全部輸出進 HTML**，切換只換顯示哪一段
  （純 CSS 或 `hidden`），不用 JS 換 `textContent`。`/dice` 數值面板、`/tactic` 模式、`/guide/keywords` 分類、
  `/rewards` 分類同一判準。
- **驗「只看得見一段」的斷言要加 `useInnerText: true`／量可見性**：`toHaveText` 預設讀 `textContent`，會把
  `display:none` 的其他段一起讀進來，而 `/攻擊力\s*150/` 這種樣式照樣通過（`tests/e2e/codex.spec.ts` 註解）。
- **`display: grid|flex` 的元素要自己補 `[hidden] { display: none }`**：作者樣式壓過 `[hidden]` 的預設值，
  少了它篩掉的項目仍在畫面上而計數已扣掉。現存：`.battle-item[hidden]`、`.dice-card[hidden]`、
  `.battle-group-head[hidden]`、`.battle-list[hidden]`。
- **來源長寬比不統一的圖一律 `object-fit: contain`**（`/board` 四個顯示點、`.battle-icon`）；改 `cover`
  CI 全綠而畫面裁角。唯一刻意用 `cover` 的是 `/events` 索引縮圖（`events.css` 註解）。
- **「遊戲介紹」下拉裡的頁（`/guide`／`/tactic`／`/boss`／`/rift-shop`／`/relic`／`/season`／`/events`／`/rewards`）都要列進
  `Base.astro` 的 `guideCurrent`**，否則下拉收合時導覽列零提示。B6 守。
- **畫面不印編號與內部 ID，但資料檔要留**：`id` 是錨點與 validate 規則的鍵，`gameId` 是對新版資料表的
  join key。T1b 量 `main` 的 `innerText`（屬性裡的 id 留著是對的）。
- **外觀用共用元件（`.btn`／`.seg`／`.step`／`.panel`）**，不要寫回 `#board-tools button`、`#sim-toolbar button`
  這種 id 選擇器——(1,0,1) 會安靜壓過 (0,1,0) 的共用 class。長相由 `board-look.spec.ts`、S30／S31 守。
- **跨頁過場（View Transitions）全站都開**：opt-in 是 `Base.astro` head 最前面的 inline `<style>`，包在
  `prefers-reduced-motion: no-preference` 裡（寫進打包出的外部 CSS 時 Chrome 常常跳過轉場）。root 不做動畫（`chrome.css`），
  頁面本身直接切，只有具名的元素會動；root 的 group 也要關。E2E `motion.spec.ts` 的 MO1、MO2、MO6、MO10 守。
  ⚠️ **過場期間整頁點不到**（長度 `--slide-ms`），所以頁內的互動（篩選、切換）不准用 View Transitions 做。
- **導覽列目前分頁的標記線有名字 `nav-marker`**（`chrome.css`，畫在 `::before`）：換頁時滑到新分頁，`--slide-ms`、`--e-out`（不回彈）。
  **同一頁只能有一個元素帶這個名字**，重複的話瀏覽器把整個過場中止而不報錯：下拉裡的項目不畫標記線（`content: none`，MO4）。
  視窗窄於門檻不命名（連結列開始橫捲，標記會畫到捲動盒外；繁中 `25em`、譯文的連結比較寬：英文與韓文 `29em`、法文 `34em`；連結列最後一條離語言切換最近，另一組較高的門檻 `28em`／`35em`／`41em`，`:lang(…)` 掛在 `#site-nav` 上，MO7）。首頁的標記在站名底下；404 沒有，進出它時標記直接出現或消失（`:only-child`，MO3）。上一頁／下一頁也有過場（MO5；bfcache 還原自動化量不到）。
- **`::view-transition-*` 的規則吃的是目的頁的樣式**：進出兩頁都要生效的規則放全站的 `chrome.css`，不放元件或頁面的 CSS
  （寫在元件裡，「離開」那一半不會生效，MO8）。長度與曲線只走 token（`tokens.test.ts` 守）。
- **導覽列的語言切換**（`Base.astro` 的 `.nav-lang-menu`，`langSwitchLinks()`）：導覽列最後面的子元素，一個原生 `<details>` 下拉，在 `.nav-links` 捲動盒外面
  （窄螢幕上一直看得到）。class 刻意不用 `.nav-menu`（那是「遊戲介紹」，`guideCurrent` 與許多測試綁它）；樣式在 `chrome.css` 跟它共用，面板（`.nav-lang-items`）改成右緣對齊，
  點外面／Esc 關閉走同一支腳本。`<summary>` 寫目前的語言（`EN`／`KO`／`中文`），名字是看得見的字＋`.sr-only` 的 `nav.language`（不用 `aria-label` 蓋掉看得見的字），**不帶 `aria-current`**（會命名 `nav-marker`，同頁兩個同名元素整個過場中止）。
  面板裡每個其他已上線語言一條 `.nav-lang` 連結，字是語言自稱全名（`English`／`한국어`／`繁體中文`，帶 `lang`、`hreflang`），不進 i18n 字典。目標是同一頁的另一個語言版本，沒有的話連那個語言的首頁（`/events/` → `/en/`；404 一律連首頁）；
  href 不帶查詢字串；連到同一頁時按下那一刻補上 `?node=` 與錨點（`data-same-page`，`Base.astro` 的腳本），其他參數（`q` 是那個語言的名稱）不帶。譯文頁上的「繁體中文」
  是唯一合法的漢字，`i18n.spec.ts`／`i18n-ko.spec.ts` 掃漢字時排除 `.nav-lang`。譯文導覽列比較寬：`.nav-updated` 在英文與韓文頁 `52em`、法文頁 `60em` 以下就藏起來（`chrome.css`，EN34、FR2），
  這時下拉自己帶 `margin-left: auto`（`.nav-updated + .nav-lang-menu`）貼到最右端。
  ≤720px 連結列還能往右捲時右緣淡出（`.nav-links[data-more]`，D21b）。
  EN33（開關的字、目標與點擊）、EN34（280–1280 開關看得見、點得到、貼右，展開的面板在視窗內、不橫捲）、D9／D13／D19／D21 守。
- **E2E 在關掉 JS 的 context 換頁後，點下一下之前先 `settleViewTransition(page)`**（`tests/e2e/probe.ts`，原因在該處）。
- **新增或移除一個頁面（含每場活動）要改 `tests/e2e/seo.spec.ts` 的 `PAGES`**：它跟 sitemap `<loc>` 完全相等比對。
- **量圖有沒有載到不要用 `naturalWidth`**（`loading="lazy"` 畫面外還沒載）；B5 逐個網址發請求。

## 首頁

主視覺（左文右圖）＋四張入口卡＋更新日誌。骰子樹與圖鑑是主視覺裡的兩顆按鈕（`.btn-pri` 給骰子樹），其餘入口是卡片。

- **骰子樹縮圖是建置期從樹的資料畫的 inline SVG**（`src/lib/home-tree.ts`），不是截圖也不是圖檔：遊戲改版加節點時
  自己跟上。亮著的前置鏈走 `computeSelection()`，示範節點寫在 `index.astro`。樞紐到起手骰的放射線不在 `edges` 裡，
  幾何那邊另外畫（`tests/lib/home-tree.test.ts` 守線段數）；樞紐與放射線不亮，跟 `/tree` 選了節點時一樣。
- 縮圖的連結是 `/tree/`，不帶 `?node=`（首頁不連出跟 canonical 不同的網址變體；ST4e 斷言的就是這個 href，要改兩邊一起改）。
  卡片裡沒有看得見的字（決策：縮圖底下不放說明文字），連結的名字由 `aria-label` 給（寫成「打開骰子樹」會跟旁邊的按鈕同名）。
- **縮圖的顏色**：底是凹下去的 `--surface-0`、純色不疊光暈；五系的點是分支色（`--branch` 的供應者列了 `.ht-nodes`）；
  **亮著的那條鏈是共用元件（`components.css`）裡唯一的金色**——它是畫布的縮影，跟 `/tree` 選取時同一個顏色。
  `tests/styles/gold.test.ts` 把這個檔裡的金色鎖在 `.ht-lit` 與 `.ht-nodes > .ht-on` 兩條規則，別的共用元件不准跟著用。
- 縮圖的選擇器寫 `.home-tree > svg`（直屬），卡片裡之後若放進別的 `<svg>` 才不會被撐成整張卡片寬。
- 入口卡張數固定，欄數直接寫（桌機一列、≤720px 兩欄），不用 `auto-fill`／`auto-fit`（理由在 `components.css`）。
  增減入口要一起改 `static.spec.ts` 的 `HOME_CTA`／`HOME_CARDS`。
- 高對比模式下**只有那張圖**（`.home-tree > svg`）`forced-color-adjust: none` 並自己帶深色的底（顏色就是內容），
  同畫布頁的做法。**不要排除整個連結**：焦點框會沿用站台的淺色，在淺色的系統主題上看不見。Chromium 本來就不動
  SVG 圖形的 fill／stroke，所以 ST4h 在它上面真正守的是圖的底色與焦點框是不是系統色。
- **動首頁上半部先看 `navigation.spec.ts` 點的是誰**：NAV 測「點外面關閉下拉」點的是更新日誌的標題；版本那一行在主視覺裡，
  下拉展開時被面板蓋住，不能拿來點。
- **英文版 `/en/` 是同一支頁面檔**（`src/pages/[...lang]/index.astro`，字在 `src/lib/pages-i18n.ts`）。**決策：更新日誌不翻**：英文首頁不嵌入日誌內容，只放一條連到繁中首頁的連結；
  入口卡連到還沒有英文版的頁面時（`localizedPath()` 回的是繁中網址）名稱後面標 `(in Chinese)`，`/guide` 的卡片同一判準。`/en/about/` 的內文是手寫短版 `src/components/about-en.md`（不翻 CONTRIBUTING.md）。`i18n.spec.ts` EN25–EN28。
- E2E：**ST4**（按鈕、入口卡、320／280 不橫捲）、**ST4e**（縮圖節點數對 `/tree`、亮著的鏈、桌機並排／手機上下）、
  **ST4f**（721–1000px 不擠壞；兩個 project 的視口都不在這一段）、**ST4g**（縮圖各部位的顏色）、**ST4h**（高對比）。

## /tree

選節點時畫布緩動平移把節點帶到水平中央，卡片貼在節點**正上方或正下方**（手機是底部抽屜，本段不適用）。
渲染在 `src/components/NodeDetail.ts`，擺位／堆疊／動畫／歷史在 `src/scripts/tree-canvas.ts`。

- **決策：擺上或擺下由 `sideLeastCovered()` 算，不要寫死一邊**——五個分支生長方向不同，寫死任一邊都有兩系
  前置鏈被整條蓋掉。高度上限用「卡片那一側到畫面邊緣」算（不是整窗），低於 `MIN_PANEL_H` 才換邊；置中多留
  `CENTER_SLACK` 吸收打字長高。
- **節點螢幕位置一律問 `tree.nodeScreenRect(id)`**（canvas 裡沒有節點元素）；畫布每動一幀經 `onViewChange()`
  重新定位卡片。
- 置中平移期間卡片釘在終點；`cancelCenterPan()` 只掛在真的會動畫布的路徑上。桌機卡片橫式兩欄
  （`.node-body > .col`／`.col.chain`），手機單欄。
- **畫布下方的「節點一覽」（`src/components/NodeIndex.astro`）是收合的 `<details>`，不是 `.sr-only`**（整頁文字幾乎都在這裡，看不見＝隱藏文字）。
  建置期讀 `tree-data` 輸出全部節點文字；展開後在自己的捲動盒裡捲，頁面不捲。它讓畫布矮一列：`/tree` 與 `/sim` 畫布不同高，
  兩頁「倍率相同」要比 px/unit（節點螢幕寬），不比 `__tree.scale()`（MS1／MS2）。SEO-9 守。
- **英文版 `/en/tree/` 是同一支頁面檔**（`src/pages/[...lang]/tree.astro`，契約在根目錄 `CLAUDE.md`〈多語言〉）。
  介面字串一律 `t(lang, …)`，瀏覽器端的 `lang` 讀 `<html lang>`（`docLang()`）；寫死的中文會原樣出現在英文頁（EN3 掃整頁）。
- E2E：**N**（置中＋垂直緊鄰）、**N2**（不蓋前置鏈）、**N3**（平移期間卡片不動）、**N4**（兩欄）、
  **N5**（Enter 也置中）、**N6**（打字與拖曳不壓到節點）。

### 詳情面板＝視圖堆疊

**決策：點 `#關鍵字`／「骰子覺醒」是同一張卡片裡左滑換頁，不是浮動彈出層，也不是自動搜尋**（舊的 `keywordSearch` 與雙用途 class `.kw-clickable` 已移除，搜尋改成詞彙頁上看得見的「搜尋 #X」按鈕；不要加回）（手機抽屜沒有彈出空間，換頁位置不變、
巢狀關鍵字同一機制）。事件全委派在 `#detail`（每次整段重寫 innerHTML）；**系統上一頁＝卡片返回鍵**（每推一層
`pushState`，網址不變）。以下每條都有 E2E **Z／Z2／Z3／Z4** 釘著，成因在 `tree-canvas.ts` 註解：

1. 退歷史一律走 `afterHistoryUnwind(run)`（`history.go()` 非同步，且每筆紀錄記著推入時的網址）。
2. 上一段動畫的收尾必須在決定 from／to 之前跑。
3. 換頁後 `focusView()`；E2E 驗「焦點所在視圖的**標題**」，不是「焦點在某張視圖裡」。
4. 面板重繪走 `resetViewStack()` → `afterHistoryUnwind(syncUrl, depth)`；**驗這件事一定要驗網址**，只驗
   `history.state` 深度看不出來。
5. 換節點用 `abortSlide()` 不是 `finishSlideNow()`，但 `panel-sliding` 一定要拿掉；驗它用**當下讀一次**的
   `getAttribute('class')`，不用重試型的 `not.toHaveClass()`。
6. 抽屜的 Esc 監聽要 `stopImmediatePropagation()`（`stopPropagation` 不夠）。

**換頁過渡不抖的五個條件**（Z4 逐條守）：`.sliding` 在量起始高度前掛上且只由 `slide()` 掛；`overflow: hidden`
常駐在 `.stack`；動畫幀同時 `positionPanel({ assumeHeight })`；餵給 `positionPanel` 的是**整張卡片**高度不是
`.stack` 的；終點高度用 `getBoundingClientRect().height` 不用 `offsetHeight`（整數化會越過落點，Z4 門檻 0.3px）。
驗這類事要**頁面內 rAF 逐幀取樣**，同時驗「不越過頭尾」與「逐格同方向」。`#detail` 兩軸 overflow 都要非
visible（`overflow-x: hidden` 明寫，`detail.css`）。

## /tree ⇄ /sim 模式切換

兩頁工具列最左邊的「瀏覽｜模擬」（`src/components/ModeSwitch.astro`）。仍是兩個網址，不是單頁。

- 按下時才組網址帶 `?node=`／`?view=cx,cy,ppu`（`src/lib/mode-switch.ts` 的 `wireModeLink()`，兩頁共用）。
  中心是**可視區**中心（/sim 桌機扣掉側欄，`visibleCenter()`），不是整個 host。落地頁套用後把 `view`
  （/sim 是兩個都）從網址拿掉。**不是網址分享**，/sim 的「刻意不做」不變。E2E `mode-switch.spec.ts` MS1–MS5。
- ⚠️ `/tree` 的 `view` 要在第一次 `applyFilter()` 之前讀（它的 `syncUrl()` 會改寫網址）；篩選（`branch`／`type`／`q`）
  離開時存 sessionStorage、帶 `view` 回來時補回（/sim 不認得它們）。
- ⚠️ **/sim 落地只選取、不走 `activate()`**：那條路徑遇到前置齊了的節點會直接取得、花資源（`arriveFromTree()`）。
  套視角前先 `vp.resize()` 對齊 host 實際尺寸：手機版剛載入時 controller 還沒量到抽屜搬家後的高度，套完會被它的 resize 推走。
- 模式切換的滑塊靠跨頁 View Transitions（opt-in 是全站的，見〈跨頁共通〉）。只命名滑塊與兩個文字（文字的 group 要疊在滑塊上，
  否則滑過去時字被蓋掉），曲線 `--e-spring`；導覽列的標記同時滑、用 `--e-out`（MO9）。手機不命名（/sim 的切換鈕收在 sheet 裡）。
  **只在這兩頁之間才滑**：進出這兩頁時只有一邊有這三個名字，舊的不畫、新的直接出現（`chrome.css` 的 `:only-child` 那幾條，MO8）。
  不要改回「去別頁時 `pageswap` 略過整個過場」：導覽列的標記會跟著不滑。
- `.seg` 的 hover／active 對 `<a>` 另列一條，**不要併成 `:is(button, a[href])`**：具體度會被抬高、壓過減少動態的覆寫（MS4）。
- **桌機兩頁工具列同高、切換鈕同一位置**：/sim 的內距與搜尋框高度對齊 `/tree`（sim.astro 桌機段）。英文在 1280 兩頁都折成兩行，
  `#sim-toolbar:is(:lang(en), :lang(fr), :lang(ko))` 的列距跟 `/tree` 同為 `--space-3`（只給譯文頁，繁中折行時的高度不動；EN32、FR3 守）。
  /sim 的搜尋框平常收成放大鏡、聚焦時用負 margin 浮蓋展開（工具列尺寸不隨狀態改變），1280 寬才放得下。
  `/tree` 的 `#search` 固定 `11rem`，1280 寬工具列一行（O4、P 守）。改其中一邊先在 1280 量兩頁 `#toolbar`／`#sim-toolbar` 高度。

## /dice 與 /guide

- **決策：`/dice` 只收骰子本體（`type === 'dice'`）**，符文／被動／支援不進圖鑑（不要改回）——它們是強化，
  混進網格會稀釋真正的骰子。
- **卡片圖是 3D 立體骰子圖（`data/dice3-icons/`，規則 30），不是節點圖**。`<img width/height>` 寫的是 CSS 方框
  （`src/lib/dice-icon.ts` 的 `DICE_CARD_ICON_PX`，與 `dice.css` 的 `3rem` 由 `tests/styles/dice-icon.test.ts` 比對），
  不是圖檔尺寸。縮圖上限走 `DICE3_ICON_TARGET_PX`，**不要沿用 `/board` 的 240**——這頁不在規則 12 的效能預算裡，
  漲了沒人會說話。
- **`/guide/keywords` 是全部詞彙一頁、上方按鈕切分類**；舊四頁由 `public/_redirects` 301 到 `?tab=<slug>`
  （`serve dist` 不讀 `_redirects`，只能在正式站驗；KW5 只驗產物）。站內 `#關鍵字` 一律連
  `/guide/keywords/#<code>`（譯文頁連 `/en/guide/keywords/#<code>`：`renderStaticText()`／`buildTermPayload()` 傳 `lang`），頁面腳本要從錨點反查分類（初次載入與 `hashchange` 都要）。
- **英文版 `/en/guide/keywords/` 是同一支頁面檔**（`src/pages/[...lang]/guide/keywords.astro`）。詞條吃 `keywordsFor(lang)`；頁面字與分組／分類名稱的譯文在 `src/lib/guide-i18n.ts`
  （繁中組名只有 `glossary-groups.ts` 那一份）。譯文詞彙表把每個繁中詞都留成別名（退回繁中用），英文頁的詞條**不列這些別名**。
  「骰子樹有沒有用到」按英文節點文字算：官方英文標記的地方跟繁中不完全一樣，兩邊條數可以不同（例子在頁面註解）。KW2、KW3 兩個語言各跑一次，`i18n.spec.ts` EN19–EN21。
- **分類依據是官方色碼**（`keywords.json` 的 `color`，清單 `src/lib/glossary-groups.ts`）；頁面要註明分組不是
  本站判斷、只有組名是。沒見過的顏色 `buildGlossary()` 直接丟例外（不要放行）。算條數不要用 `index.byTerm.size`
  （別名指到同一筆）。
- **關鍵字顏色查 `index.byTerm` 不查 `displayGlossary()`**（後者不含別名）；`usedBy` 先把別名收斂成本尊再去重。
- **斷詞器只有一份**：`src/lib/markup.ts` 的 `renderTaggedText()`，差別由呼叫端傳 `renderTerm`。不要複製第二份。
- **卡片裡點 `#關鍵字` 就地換成解釋、不跳頁**：卡片高度不動（同列卡片會被推動）、不列出用到的節點（只給
  `/tree/?q=<詞>`）。解釋在建置期渲染進 `#codex-terms`，放在 `<div hidden>` 的文字內容裡，**不是
  `<script type="application/json">`**（`</a>` 會讓 Astro build 失敗）。
- 卡片本文包在 `.dice-card-main`，CSS **不可用 `.dice-card > header` 這種子代選擇器**；裁切靠 `.dice-card` 與
  `.card-term` 兩層 `overflow: hidden`（C3）。同時只准開一張卡片的詞彙層（`dice.astro` 的 `openCard`，C3c）。
  量過場要在動畫進行中取樣（收尾後 `transitionDuration` 恆為 `0s`）。
- **決策：數值面板是純 CSS（`.dice-stats:has(input:checked)` ＋ radio），不要改成 JS**（理由見 `DiceCard.astro`
  註解：文字進 HTML、不跳版、一組 radio 一個 Tab 停留點）。不變量：
  - radio `name` 帶節點 id（`stat-mode-${node.id}`），否則全頁變同一組。C10 守。
  - `@supports not (selector(:has(*)))` 只留基礎值、收掉檔位分頁。
  - 固定項目只印一份（`.stat-fixed`，`isFixed()`）。
  - 四個值疊在同一 grid 格（`.stat-v { display: inline-grid }` ＋ `grid-area: 1/1` ＋ `visibility`），**不可改回
    `display: none`**——那是數值格寬度穩定的唯一來源（切檔時數值左緣不跳、折不折行不隨檔位變）。**C8 掃全部卡片 × 四檔位**；量高度
    不要用 `toBe`（浮點尾數）。
- **數值面板的外觀**（class 名沿用 `stat-pill`／`stat-pills`，測試與腳本綁著，不改名）：
  - 一項一列：名稱靠左、數值靠右，沒有底、框、影子；名稱與數值都不折行（ST12、C8）。
  - 檔位是底線分頁（`.stat-tab`，骨子裡仍是那組 radio）：選中＝`--fg` 底線與字，沒選＝透明底線＋`--muted`。
    透明底線在高對比模式會被畫成實線，所以 `dice.css` 有自己的 `forced-colors` 區塊（C14–C16）。
  - 卡片分三段，分隔線只有兩條：`header` 的底線與 `.dice-stats` 的底線。**分頁列自己不畫軌道線**：窄卡片上「局內升級」會折到
    第二行，線畫在分頁列的話選中的底線就浮在半空。radio 的點擊範圍左右各多蓋半個間距（分頁之間不留死區）。
  - 「局內升級」按住時的 `+N` 小標**絕對定位**在目前檔位那個 `[data-m]` 的左邊，不佔版面：按住前後版面一個像素都不准動，
    也不准壓到同一列的名稱（C7b 掃全部卡片 × 四檔）。按住的判定在 `dice.astro` 的腳本，CSS `:active` 只是沒有 JS 時的後備。
- **篩選時卡片重排是 FLIP**：`src/lib/flip.ts` 的 `planFlip()` 算誰要動，`dice.astro` 的篩選腳本用 `Element.animate` 起動畫。
  視窗裡留下來的卡片滑到新位置、新出現的淡入、被篩掉的直接消失；`--slide-ms`、`--e-out` 從 token 讀（`tokens.test.ts` 守）；
  減少動態時與載入那一次不做。連按時只取消還在滑的，淡入讓它跑完（C23）。**決策：不用 View Transitions**（過場期間整頁點不到，連按篩選鈕第二下會被吃掉，
  卡片還會畫到沾頂的導覽列與篩選列上面）。四步的順序不能換：量舊位置（不先取消上一輪）→ 套用篩選 → 取消上一輪 → 量新位置、起動畫。
  C17–C22 守；C19 把上一輪凍在中途才量得出順序寫錯，C22 只在多欄版面量得到。
- **英文版 `/en/dice/` 是同一支頁面檔**（`src/pages/[...lang]/dice.astro`）。名稱、描述、詞彙表吃 `treeDataFor(lang)`／`keywordsFor(lang)`（`#關鍵字` 的鍵是譯名）；
  數值名稱、備註、數值格式、檔位名走 `src/lib/dice-i18n.ts`（建置期專用）。數值的計算（四檔反推、`levelStep()`）仍吃繁中原文，只有印出來時換字。
  頁面腳本要的「返回」「在骰子樹搜尋」與骰子樹網址由 `#codex-terms` 的 data 屬性帶，**只在譯文頁輸出**（繁中頁 HTML 不變，腳本缺值時用繁中原字）。
  E2E：`i18n.spec.ts` EN10–EN12；C7b、C8、ST12 兩個語言各跑一次。
- 圖鑑卡片是 `DiceCard.astro`，刻意不重用 `/tree` 的 `nodeViewHtml()`。這幾頁建置期直接讀 `data/`，不吃
  `tree.json` 的 gzip 預算。

## /board

內容不可索引，價值全在互動。**刻意不做（不要「順手補回」）**：戰鬥／機率模擬、合成、網址編碼、**寫入**
`localStorage`（`board.astro` 開頭同一份注解）。重整回到空骰盤、強化 Lv 回 1 是刻意的。局外加成**唯讀** `/sim` 的存檔。

- **數值卡片**：依「該格骰點 × 同種骰子的局內強化 Lv」算，參數從 `dice-stats.json` 四檔反推（`src/lib/dice-calc.ts`，
  規則 23(i) 守）。強化 Lv 以**骰子種類**為鍵（`spLevels`），不是槽位。開卡片不綁 click，在 `endDrag()` 判斷
  「從格子起手、沒超過位移門檻」；鍵盤走 `focusin`＋`:focus-visible`；卡片 `pointer-events: none`。
- **局外加成**：`#offgame-mode` 三段「不含｜我的 /sim｜全滿」；「我的 /sim」走 `/sim` 同一支 `deserializeSim()`
  （吃 `SaveContext`），建置期用 `src/lib/sim-save-lite.ts` 壓成索引編碼嵌進頁面。`/sim` 存檔換鍵名 → `/board`
  退回「不含」是預期。攻擊力格式照遊戲面板 `局內值 (+加成)`；「不含」且無盤面加成時卡片與一期逐字相同（單元測試釘住）。
  `/sim` 在頁面開著時改存檔會跟上但不自動切模式（B33）。
- **明細面板 `#dice-detail`**：寬桌機在骰盤右側、手機在最底。`.board-stage` 在手機是 `display: contents`（骰盤與
  工具列要參與 `.board-page` 的 flex `order`）；寬桌機面板 `contain: size`；`.detail-box` 用
  `max-height: min(100%, …)` 否則 sticky 失效（B32）。
- **盤面加成**：`src/lib/board-buffs.ts` 算，合進卡片同一個 `(+x)`（`bonusCardModel()` 的 `BoardBonus`）。不受局外
  「不含」影響，但盤面符文跟著模式。施加者數值一律讀施加者自己局外加成後的值（`rowValue()`）。隨機方向／種類的
  角標（`.cell-badge`）走 `cycleAt()`，**不可走 `renderBoard()`**（會收掉卡片）。
- **合作模式**：跨盤排序方向兩盤相反（隊友盤 ↓、我的盤 ↑），方向由呼叫端傳 `BuffInput.partner.crossDir`（**沒有預設**）；
  兩份傳同一值會有一盤靜靜不生效。排序疊加強化（4307）讀**施加者那一盤**的符文（客戶端取該格第一個施加者，
  兩盤都打到時順序靜態算不出、取本盤）。清空鈕在對戰模式只清我的盤（隊友盤保留到切回合作，B48b）。
  手機（觸控）版面只在合作模式顯示「隊友的隊伍」「我的隊伍」兩個 h2（`.board-page.coop`，B56）。
- **「產生分享圖」產生中用 `aria-disabled` 不用 `disabled`**（後者讓焦點掉回 `<body>`，B8f）；`.btn` 的停用外觀
  與 hover／按壓排除都涵蓋 `[aria-disabled='true']`（BL7）。
- **盤面的長相**（BL5、BL8、BL9 守）：格子是平的 `--surface-1` 加一圈 `--border`，底板 `--surface-0`。**框寬不能拿掉**：
  拖曳落點靠換框色，盤面尺寸也把那一像素算在內（B52 的首屏只剩一兩像素）。三種高亮各走一個管道，同一格可以同時成立：
  落點＝`border-color: --fg`＋`--surface-3` 的底；加成來源＝`box-shadow` 內框 `--muted`（比焦點框暗一階，兩圈疊在同一格時分得出來）；
  加成目標＝`outline` 虛線 `--bonus`（綠是「拿到加成」的意思，跟卡片的括號同一個）。**這一頁沒有金色**：骰點、角標、強化等級都是 `--fg`。
  ⚠️ **分享圖的格子、骰點、角標跟頁面用同一組 token，但沒有測試替你對**：改頁面的顏色要一起改 `board-export.ts`，
  它讀的 token 數量由 `tokens.test.ts` 鎖著（多一條少一條都紅）。
- **骰子圖是「純骰子圖」，跟節點圖平行的另一條資產路徑**：`data/board-icons/` ＋ `data/board-icons.json`，
  `npm run add-icon -- --board <id> <png>` 一次更新兩邊，`tools/lib/icons.ts` 的 `buildBoardIcon()` 轉 webp，規則 21 守；
  頁面查表走 `iconHashOf()`（`src/lib/dice-icon.ts`，少一筆就讓 build 失敗，/dice 同一支）。刻意不套
  `withGutter()`（那是 canvas 圖集取樣用的）。
- **四個顯示點**（`.board-cell img`／`.deck-dice img`／`.picker-dice img`／`.drag-ghost`）`object-fit: contain`，
  `tests/lib/board-image.test.ts` 讀 `board.css` 釘住。分享圖（`board-export.ts`）用 `src/lib/board-image.ts` 的
  `iconRect()` 等比置中；`imgW`／`imgH` 刻意必填；`ratio` 預設 0.78 與 `.board-cell img { width: 78% }` 由測試比對。
- `board.ts` 的 `diceMeta` 從 `#dice-picker` 的 `<img src>` 讀回，不維護第二份路徑。
- **英文版 `/en/board/` 是同一支頁面檔**（`src/pages/[...lang]/board.astro`）。靜態字串在 `src/lib/pages-i18n.ts` 的 `board.*`（建置期專用），瀏覽器端組出來的句子、aria-label、播報、卡片標題在 `src/lib/board-i18n.ts`
  （只准 board 的腳本與 lib import，腳本的 `lang` 讀 `<html lang>`）；頁面靜態標記裡跟執行期同一句的（空槽、空格的 aria-label、模式名稱）直接 `tb()`，不抄第二份。骰子名稱吃 `treeDataFor(lang)`
  （選擇網格的名稱就是 `diceMeta` 的來源）。卡片的列名與單位由 `localizeStatParams()` 在建置期換好，放進 `shown`，**`label` 仍是繁中、是對局外加成列與 `dice-stats.json` 的 join key**，所以
  `#board-stats`／`#board-offgame` 兩份隱藏資料合法地含漢字。局外加成的手寫說明樣板的譯文在 `data/locales/en/offgame-effects.json`（規則 35(i)，`namedEffects()` 第三個參數）；
  繁中頁傳 `undefined`，HTML 不變。EN29（整頁無漢字，掃描排除那兩份資料）、EN30（卡片、「全滿」的明細、合作播報）、EN31（320／280 不橫捲）守。

## /tactic 與 /boss

戰術與 Boss 都不是骰子樹節點，資料與圖示各走平行路徑（規則 24／25）。建置期直接讀 `data/`，`tree.json` 不變。
`/boss` 頁名是「怪物圖鑑」（1.1.3 起，URL 不改），分一般怪物／首領・一般／首領・困難／首領・地獄四組各一個 h2，條目名稱是 **h3**
（`/tactic` 是 h2，共用 `.battle-name` 所以字級不變）。
**lede 的數量從資料算**。B1／B1b 守。

- **決策：入口在「遊戲介紹」下拉，不在導覽列頂層**（它們是「遊戲有什麼」的說明，不是互動工具）。
- **決策：橫列清單不是卡片網格**（效果文字長度差很多，網格會讓同列高度參差）。
- **模式是三個原生 radio：合作一般／合作困難／對戰，預設合作一般，永遠單選**。可用與否只看 `availability`
  （`src/lib/tactics.ts` 的 `tacticMatches()`，頁面與腳本共用），選中模式寫進 `#tactic-page` 的 `data-mode`；
  兩段文本都進 HTML，CSS 看 `data-mode` 決定顯示哪段。卡片只印階段不印模式。T4、T5 守（T5 量可見性與可見條數）。
- **四個階段是獨立 checkbox 預設全選**；「全部」只在四個都勾時亮，按下去是全選時清空、否則全開
  （`toggleAllTacticStages()`），不是逐項反轉。T6 守。`#tactic-empty` 是篩到零筆的提示。
- **`69` 的子選項收在父卡裡的原生 `<details>`**，不另算筆數、沒有自己的階段；計數與篩選只看 `#tactic-list` 的
  直屬子項。T7 守。
- `.battle-icon` `object-fit: contain`，B5 守。
- **英文版 `/en/tactic/`、`/en/boss/`、`/en/rift-shop/` 是同一支頁面檔**（`src/pages/[...lang]/`）。名稱與效果吃 `localizeRecords()`
  （`src/lib/battle-i18n.ts`，譯文以 `id` 為鍵），頁面字與階段／階級／模式的名稱也在那一檔。**篩選與 CSS 吃的值（`value`、`data-stage`、
  `data-grade`、`kind`／`difficulty`）兩個語言都是繁中正本**，只換看得見的標籤；T5、T6、RS2 兩個語言各跑一次，`i18n.spec.ts` EN13–EN15。

## /rewards

**決策：純瀏覽——不追蹤個人進度、沒有勾選或輸入框、不寫 localStorage（不要補回來）。**

- 每個分類頂端印「全部領完可獲得」：`src/lib/rewards.ts` 的 `modeRewardTotals()` 建置期加總，拆固定貨幣與收藏型；
  收藏品照類別排、類內保留首次出現次序，多件才印 `×N`。重複性獎勵不印總計。
- **門檻由小到大**（`sortedRewardTiers()`，遊戲領取順序）。
- 分類切換：桌機左側按鈕、≤720px 原生 `<select>`，切同一個面板。**HTML 裡的面板全部不帶 `hidden`**（沒 JS 時全攤開，
  CSS 看 `.rewards-page[data-js]`）。RW9 守。
- **`RewardGrant.astro` 整段 `aria-hidden`**，讀屏數量靠外層：階段列 `<li aria-label>`、總計 `<dd>` 裡的 `.sr-only`。
  改版面兩條都要留。
- 單件收藏品不印「1」（`rewardAmountVisible()`），貨幣一律印數量。每日任務等 `<details>` 預設收起。
- 成就群組的表頭要用同寬 `margin-inline` 對齊清單多出的 `--space-2` 內距。RW8 守。
- 重複性獎勵最後一節是競技場商店（`repeatable.shop`，`RewardShopList.astro`）：商品｜價格｜每週限購三欄，計價貨幣只有一種（`priceKind`）。
  表頭 `aria-hidden`，價格與限購兩格各自帶 `.sr-only` 欄名。RW6 守（三欄同列、表頭對齊、不橫捲）。
- **英文版 `/en/rewards/` 是同一支頁面檔**（`src/pages/[...lang]/rewards.astro`）。遊戲文字用 `localizeRewards()`（`src/lib/rewards-i18n.ts`）把譯文套進整份資料，
  貨幣名稱由 `rewardDisplay(reward, lang)` 換；頁面字也在那一檔。合計以 `type:itemId` 分組、不看名稱，兩個語言算出同一份。
  可翻的欄位只有 `rewardTextSlots()` 一份（頁面、規則 35(h)、`build:data` 的缺譯清單共用）。
  ⚠️ 任務譯文以主表列號 id 為鍵：重匯時插一列會整段錯位，`tests/lib/rewards-i18n.test.ts` 用「同模式同名同譯」守。
  切換分類時讀屏那句由 `data-switched` 帶（只在譯文頁輸出）。RW1、RW8 兩個語言各跑一次，`i18n.spec.ts` EN22–EN24。

## /rift-shop

合作困難、地獄（Beta）與競技場的局內商店，依**階級**分三組，版面共用 `battle.css`、分組抄 `/boss`（規則 27）。

- **決策：模式篩選是四選一（全部／困難／地獄／競技場），不是複選**：共用卡同時屬於多種模式，複選會出現「取消困難畫面不變」與「全取消變空」（決策，不要改回 checkbox）。
  用共用元件 `.seg`（四顆 `<button aria-pressed>`），`rift.modeGroup` 是它的 `aria-label`；跟階級篩選是 AND。
- **價格逐條印**（同階級有不同價）；組標題印該組價格集合（`[...new Set()]`），**按模式各輸出一份**（`data-note-mode`），腳本只切換哪份看得見：合起來算的話，「困難」的標題會列出只有競技場卡才有的價格（RS7b 守）。
- **決策：權重只印在組標題**（同階級固定值）；`weight` 仍留在資料檔（規則 27(i) 的鍵）。
- 篩選選擇器要指名 `.battle-group-head[data-grade], .battle-list[data-grade]`，不能只寫 `[data-grade]`
  （每條 `.battle-item` 也帶 `data-grade`）。
- 討伐硬幣圖走 `currencyIcon('tacticcoin')`，不另寫 `<img>`。

## /relic

神器（局外養成）。最上面的圖示格照遊戲內「神器」畫面排（規則 32；`src/lib/relic.ts` 是整理數字的純函式）。

- **決策：圖示格欄數寫死（手機 4 欄＝遊戲內、桌機 6 欄），順序＝資料順序＝遊戲內順序**，不要改成 `auto-fill` 或重新排序。RL2 守。
- 圖示格只是頁內目錄（連到 `#r<id>`），內容在下面的橫列清單；逐級數值收在原生 `<details>`，**全部輸出進 HTML**（RL1 守）。
- 效果句裡的數值印「1 級～滿級」的範圍（`relicEffectRange()`）；不印遊戲內綠字的下一級增量。
- 數量、等級上限、累計一律從資料算，不寫進文案。抽取機率不收（客戶端表裡沒有）。
- **英文版 `/en/relic/` 是同一支頁面檔**（`src/pages/[...lang]/relic.astro`）。名稱、效果、`valueLabels`、通行證任務走 `localizeRecords()`；頁面字、獎勵名稱、單位走 `src/lib/relic-i18n.ts`。
  逐級表的單位從**繁中**效果句讀（`relicUnit()` 認的是繁中單位）再換成英文寫法，範圍符號英文用 `~`。圖示格的英文名可能比一格寬，`.relic-cell` 斷字。`i18n.spec.ts` EN16–EN18。
- ⚠️ 圖示 sprite 的編號不等於神器編號（客戶端對照表有交叉配的），換圖前看 `data/CLAUDE.md`。
- 最後一節「取得裂縫結晶」（覺醒之甕、神器通行證，規則 33）：甕的門檻是**累計**點數，表格多印一欄累計獎勵；
  「全部領完共多少」依獎勵種類分開加總（`rewardTotals()`，通行證的免費獎勵有金幣）。通行證售價不收（客戶端表裡沒有）。RL7 守。
  覺醒點數怎麼算那一句（合到 7 骰點得 1 點、一場最多 5 點、倍數遊玩相乘）是文案不是資料：依據是遊戲內說明文字與客戶端程式，表裡沒有這幾個數。

## /season

賽季時間表（規則 34）。⚠️ 遊戲繁中把兩種東西都叫「賽季N」：這頁是排行榜結算用的賽季（客戶端 `EraTable`），
**不是每月一期的骰子通行證**（`SeasonTable`）；lede 那句區分不要拿掉。

- 時間一律是資料檔寫的那個時區的牆上時間，時區在表格下方印一次（各季同一個）；不換算成讀者的時區（同 `/events` 的裁決）。
- 「賽季裡有什麼」那幾句是寫在頁面裡的文案，依據是客戶端字串，不是資料表；排行榜 ID 不上站。
- 英文版 `/en/season/` 同一支頁面檔，賽季名稱走 `localizeRecords('seasons', …)`，其他字在 `src/lib/relic-i18n.ts`。

## /events

`/events` 是索引（一場一張小卡），內容表在 `/events/<id>`（`src/pages/events/[id].astro`）。

- **決策：分頁不是就地展開**——`<details>` 收合只是視覺，索引會跟著每場活動變重。**EV2 守：索引頁 HTML 不准出現
  `<table>` 或任何一格內容。**
- 新增／移除活動要改 `seo.spec.ts` 的 `PAGES`（見跨頁共通）。
- 版面不知道每一欄的語意（通用表格），沒有篩選器，新活動只加資料。**資料出處不上站**（檔期只印日期）。
- `.event-table-wrap` 要有 `max-width`；窄螢幕捲的是表格容器自己且要 `tabindex="0"`（同 `/board` 的 B13）。EV8 守（自己撐寬一格再量）。
- 「同一欄有沒有圖」建置期算（`iconCols` → `.pad-icon`），不是 `:has()`。
- `<img width/height>` 從資料讀（`EventShot.width`／`height`），不寫死。索引縮圖 `alt=""`（裝飾）＋ `object-fit: cover`；
  內容頁同一張 `alt`＝圖說。

## /sim

逐顆解鎖、調等級，即時算核心／金幣／超越核心，對照玩家填的**持有資源**列出差額（輸入框 `sim-limit-*` 由 `sim.astro`
依 `MYTHIC_CORES` 產生，id 沿用舊名；`resourceGap()` 收 `SimHoldings`，`#sim-gap` 只列有填的）。

- **英文版 `/en/sim/` 是同一支頁面檔**（`src/pages/[...lang]/sim.astro`，契約同 /tree 的英文版）。計算（`buildSimContext()`、成本、能力彙總的分組）
  吃的是套上名稱層的資料，能力彙總以名稱分組，兩個語言必須切出同一組（`sim.test.ts`「能力彙總分組（譯文）」守，重產譯文時會紅）；存檔 `rd2-sim-v1` 兩個語言共用。
  文字報告與匯出圖跟著頁面語言（`simReport()`／`headerTotalLine()`／`compactSections()` 的 `lang`）。`i18n.spec.ts` 的 EN 系列守。
- **刻意不做**：戰鬥／機率模擬、骰子強度評分、網址編碼分享、分支點數統計。
- **決策：進度存 `localStorage['rd2-sim-v1']`**（與 `/board` 刻意不存相反）。格式改了就換鍵名，不寫遷移。
  另兩份：`rd2-wiki:sim-holdings`、`rd2-wiki:sim-panel-h`——**不要塞進 `rd2-sim-v1`**（`/board` 讀那份）。
  跨分頁靠 `storage` 事件、bfcache 靠 `pageshow`。S44／S45 守。
- **算術全在純函式層**（`src/lib/sim.ts`／`sim-io.ts`／`upgrade-tiers.ts`），`src/scripts/sim.ts` 只畫與翻事件；
  每個操作回傳新狀態，undo／redo 推整份狀態。`maxSelectableLevel()` 只查 `ctx.caps`——要改哪些節點能升級改
  `levelTableFor()`，兩頁一起跟上。
- **畫布與 `/tree` 共用 `mountCanvasTree(host, data, { obscurers })`，沒有「這是 /sim」的參數**（`obscurers` 各頁量自己的浮層，量法共用 `src/lib/canvas/obscurers.ts` 的 `visibleRects()`）。差異全部由 `setState({ sim })`（`SimPaint`）
  表達——**不要在 `painter.ts` 開分支，也不要在 `MountOptions` 加旗標**。`/tree` 專屬行為在 `tree-canvas.ts`。
- 狀態色與邊在 `src/lib/canvas/state.ts`（`nodeAlpha`／`edgeAlpha`／`edgeColor`）；`nodeAlpha()` 裡搜尋淡出要排在
  選取與未取得**前面**。等級牌是畫的，透明度吃 `nodeAlpha()` 不寫死 1；牌寬跟著字走（`BADGE_W` 是下限，「100/100」比它寬），
  左右內距只有 1，再大最擠的一對牌子會疊（S51 守）。
  牌上的字固定 12px、**不跟 `theme.labelPx`（瀏覽器字級設定）放大**（S51b 守根字級 20px）；節點名稱照樣跟著放大。
  底是 `--surface-3`（`--surface-1` 跟畫布底色分不開）。
- **決策：「可取得」的節點不發光不變亮**（會誤導成已取得）；下一步只由 `ready` 邊表達。
- **邊三階**：沒到手暗、兩端都在手上正常亮度（`edgeIsLinked`）、真的走過再加金色（`edgeWasUsed`，前者的子集）。
  `src/lib/sim.ts` 測試守包含關係，畫面由 S18 守。
- **可選初始骰子只能勾、不能在樹上點**，判準從資料推導（`unlockVia` 非 cost 非 default 且無 `unlockPaid`），不硬編 id。
  「一鍵點亮」遇到沒勾的初始骰子**一顆都不解**（`pathTo()` 回 `need: []`）。
- 能力彙總的分組判準是「這個名稱在整份資料裡跨不跨系」，不是目前解了哪幾顆；沒有 `growth` 的節點不硬湊數字。
- **決策：持有資源只算、不擋**（`applyState()` 不看持有量，差額只在 `renderTotals()` 畫進 `#sim-gap`）。不要加回擋操作。
  S6、S16 守。
- 點了還不能取得的節點，畫面仍要跟著 `selected` 重畫。S20 守。
- **拖曳等級滑桿時不可重建面板**：`input` 走 `applyState()` ＋ `updateLevelReadout()`，`change` 才推 undo 並完整重畫。
  驗要用**真滑鼠拖曳**（`fill()` ＋ `dispatchEvent('input')` 繞過這條路徑，S3 因此假綠過）：S17 真滑鼠、S17b 驗元素沒被換掉；手機觸控拖曳原生 range
  Playwright 驅動不了，只能真機驗。
- 焦點框畫在互動層（`painter.ts` 的 `focusRingPath()`，宣告形狀的近似框）；透明度走 `focusAlpha()` 不走
  `nodeAlpha()`，狀態造成的暗不吃掉焦點框。S15 ＋ `painter.test.ts` 守。
- **`#sim-toast` 是唯一的 `role="status"`，不可以用 `hidden` 收放**（清空 `textContent` ＋ CSS `:empty`）。S19 守；
  手機版浮在抽屜上緣之上（S26）。
- 鍵盤與讀屏：`aria-description`／`aria-current` 寫在 `sim.ts` 的 `syncButtons()`，**不動 `a11y.ts` 與 aria-label**
  （/tree 共用、也是 E2E 選取器）。S35／S38 守。
- 桌機側欄寬只有一份 `--sim-panel-w`（`#sim-panel` 寬與 `#sim-toolbar` `max-width` 都讀它，S36）；`fitAll()` 扣掉側欄（S37）。
- **匯出圖片**：內容版面 `src/lib/sim-image.ts`、畫圖 `src/scripts/sim-export-image.ts`；完整版直接呼叫 `drawStatic()`，
  狀態走 `simPaintFor()` ＋ `exportPaintState()`，**不要為匯出在 `painter.ts` 開分支**，走過的邊只改
  `src/lib/sim-paint.ts`。出圖前 `AssetStore.settled()`；像素要 < `IOS_MAX_CANVAS_AREA`（`sim-image.test.ts`）。S32–S34 守。
  匯出腳本自己畫的字（標題、分支小標、`Lv.`）不用金色（`gold.test.ts` 守）；完整版裡的金線是 `drawStatic()` 畫的前置鏈，留著。
- **E2E 挑節點挑「初始就可解鎖」那幾顆**（前置只有起始骰子），座標問 `window.__tree.nodeScreenRect(id)` 再用真滑鼠點；
  安全點擊區兩個方向都要算，且只扣現在真的看得見的遮蔽物（`sim.spec.ts` 註解）。

### /sim 手機版（≤720px）

畫布佔比由 **S24** 釘住（360／390／414 三視口）。

- **工具列＝從下緣升起的 sheet**，入口是右下兩顆浮動鍵（🔍 只升搜尋列、⋯ 升整份）；DOM 順序與桌機相同。**不准**改成
  `overflow-x: auto` 橫捲列。過場只掛在 `.is-open` 那一側（`visibility` 進 transition 過不了 `tokens.test.ts`）。
- `.sim-menu-body` `max-width` 夾到視口，手機版 `position: static` 就地展開。S25 守。
- **側欄＝可拖曳高度的抽屜**：下限是**量**把手的實際高度（不在 JS 寫第二份），上限 `panelMaxH()`（80dvh 且留得下浮動鍵，S40）。
  偏好存兩個值 `{h, open}`（`writePanelPref`），記憶體 `openPanelH` 與存檔分別驗。S27 守（含「收合 → 重整 → 展開」）。
  抽屜直接子項 `flex: none`；下內距放最後一個孩子。
- 選了節點撐到剛好露出主按鈕（`revealDetail()`），只長不縮、**不寫回偏好**；底下只留 `CTA_BOTTOM_GAP`，不加
  `panelMinH()`；夾到上限時用捲動補。**S26 在 375×568 掃全部節點**，不寫死 id。撐高後被選節點由 `revealSelected()` 用 `tree.visibleShift()` ＋
  `src/lib/canvas/animate-pan.ts` 挪開（S39）；系統撐出的高度不記成展開高度（`systemOpened`，S42）。
- 浮動鍵 `bottom` 綁 `--sim-panel-h`；**S27 用 `elementFromPoint` 驗點得到**，不是 `.click()` 沒 timeout。
- `#sim-scrim` 的 `z-index` 必須低於 `#sim-fabs`、高於抽屜。S29 守。
- 著作權在 ≤720px 由 `syncCredit()` 搬進抽屜最底；S12 驗「在抽屜裡、捲到底讀得到」（刻意推翻舊斷言，不是回歸）。
- **拖曳刻意不用 `setPointerCapture()`**，所以兩件事不能省：接 `pointercancel`（S28 用合成事件守）、`pointermove`／`pointerup`
  比對 `pointerId`。
- E2E 碰工具列控制項前先 `openTools(page)`；`tapNode()` 會自己 `closeTools()`。`chrome.spec.ts` 的 D18 取樣排除
  `#sim-sheet-close` 並先升起 sheet。
