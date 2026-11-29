import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';

/**
 * 版面級距的守門測試（2026-08-22）。
 *
 * 這一輪精緻化的起點就是「沒有級距」：半徑寫過 2/4/6/8/10px 五種、字級十種擠在
 * 0.78–1.05rem、間距九種。每一條單看都合理，湊起來就是每個元件對齊到不同的格線。
 * 把值換成 token 只解決當下；沒有這條測試，下一次「就這一個地方特別一點」就會把它漂回去。
 *
 * 規則：padding／margin／gap／border-radius／font-size 這幾個屬性的值裡，不准出現裸的
 * rem／px 數字，一律走 var(--space-*) / var(--r-*) / var(--fs-*)。
 * 例外只有兩類，而且都寫在下面的 ALLOWED 裡，逐條有理由：
 * - `0` 與 `auto`：不是尺寸，沒有級距可言。
 * - `em` 與 `%`：相對於元素自己的字級或尺寸，改成絕對級距反而是錯的。
 */
/**
 * 掃描名單（2026-08-26 拆檔後改成自動列舉）。
 *
 * ⚠️ 用 readdirSync 而不是 glob 套件：少一個會寫錯的東西。字串一律用 posix 斜線拼——
 * ALLOWED 的鍵要對得上，而 path.join() 在 Windows 會給反斜線；readdirSync 的
 * `recursive: true` 在 Windows 上回傳的路徑一樣是反斜線，下面用 replace 收斂掉。
 */
const STYLE_DIR = 'src/styles';
const CSS_FILES = readdirSync(STYLE_DIR)
  .filter(f => f.endsWith('.css')).sort().map(f => `${STYLE_DIR}/${f}`);

/**
 * .astro 掃描名單：遞迴列舉 `src/pages`（含 `guide/` 子目錄）與 `src/components`，
 * 挑出**內容含 `<style`** 的檔案，不是寫死幾個檔名。
 *
 * ⚠️ 2026-08-26 code review 抓到：原本這裡是寫死的三個檔（`tree.astro`／`about.astro`／
 * `sim.astro`）——那三個今天剛好是僅有帶 `<style>` 的頁面，但下一個人給 `board.astro`／
 * `dice.astro`／`DiceCard.astro` 之類隨便一個加一段 `<style>` 塞裸 px 進去，這條測試
 * 會安靜地全綠，而「擋裸 px」正是它唯一的存在理由。改成自動掃才不會漏。
 */
function astroFilesWithStyle(dir: string): string[] {
  return (readdirSync(dir, { recursive: true }) as string[])
    .filter(f => f.endsWith('.astro'))
    .map(f => `${dir}/${f.replace(/\\/g, '/')}`)
    .filter(f => readFileSync(f, 'utf8').includes('<style'));
}
const ASTRO_FILES = [
  ...astroFilesWithStyle('src/pages'),
  ...astroFilesWithStyle('src/components'),
  ...astroFilesWithStyle('src/layouts'),
].sort();
const FILES = [...CSS_FILES, ...ASTRO_FILES];
const TOKENS_FILE = `${STYLE_DIR}/tokens.css`;

const SIZED_PROPS = new Set([
  'padding', 'margin', 'gap', 'row-gap', 'column-gap', 'border-radius', 'font-size',
  'padding-top', 'padding-bottom', 'padding-left', 'padding-right',
  'margin-top', 'margin-bottom', 'margin-left', 'margin-right',
]);

/**
 * 允許留下的裸數值，`檔名 屬性: 值` 格式。
 * ⚠️ 要往這裡加東西之前先想一次：這個值真的不屬於任何一階嗎？多半的答案是「應該補一階
 * token」而不是「開一個例外」。
 */
const ALLOWED = [
  // .guide-swatch 的五格色票之間的縫。那不是版面間距，是一個 1.5rem×0.35rem 小色塊
  // 內部的視覺分隔，跟著色塊尺寸走而不是跟著頁面節奏走。
  'src/styles/components.css gap: 3px',
  // .sr-only 的 `margin: -1px`：視覺隱藏的固定寫法（1px 盒子往回縮 1px，讓它不佔任何空間，
  // 但仍留在無障礙樹裡）。它跟版面節奏無關，級距上也沒有負值這一階。
  'src/styles/base.css margin: -1px',
];

/** 裸的尺寸數值：帶 rem 或 px 單位的數字。`0` 沒有單位，不算。 */
const RAW = /^-?\d*\.?\d+(rem|px)$/;

/**
 * 註解要先拿掉再掃：這個 repo 的註解裡經常引用舊的寫死數值（「舊版寫死 top: 3rem」之類），
 * 那是說明歷史，不是還活著的宣告，掃到會變成永遠修不好的假紅。
 */
function stripComments(src: string): string {
  // 用等長空白換掉，位移不變，:root 的範圍才還對得上。
  return src.replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, ' '));
}

/**
 * .astro 檔只留 `<style>` 區塊（其餘換成等長空白，位移不變）：frontmatter 與模板裡的 TS／HTML
 * 不是 CSS，而下面的正則允許跨行——`// 舊版 padding: 4px` 這種註解會一路吃到下一個 `;` 變成假紅。
 * 代價：模板的 `style={…}` 屬性不掃（目前只用來帶 `--i`、官方色這類動態值，不帶尺寸）。
 *
 * ⚠️ frontmatter 要先整段拿掉、`<style>` 只認行首：註解裡提到 `<style is:global>`（sim.astro 就有）
 * 的話，會被當成區塊開頭，從那裡一路到真的 `</style>` 全部當 CSS 掃。
 */
function cssOnly(file: string, src: string): string {
  if (!file.endsWith('.astro')) return src;
  const blank = (s: string) => s.replace(/[^\n]/g, ' ');
  const fm = /^---\n[\s\S]*?\n---\n/.exec(src);
  const body = fm ? blank(fm[0]) + src.slice(fm[0].length) : src;
  let out = '';
  let last = 0;
  for (const m of body.matchAll(/^([ \t]*<style\b[^>]*>)([\s\S]*?)(<\/style>)/gm)) {
    out += blank(body.slice(last, m.index! + m[1]!.length)) + m[2]!;
    last = m.index! + m[1]!.length + m[2]!.length;
  }
  return out + blank(body.slice(last));
}

/** 這個檔裡真正是 CSS 的部分，註解已拿掉。尺寸與過場兩條掃描共用。 */
const cssSource = (file: string) => stripComments(cssOnly(file, readFileSync(file, 'utf8')));

/** 一條宣告的結尾：`;` 或直接接 `}`（規則裡最後一條宣告不寫分號是合法 CSS）。 */
const DECL_END = String.raw`\s*(?:;|(?=\}))`;

function violations(file: string): string[] {
  const src = cssSource(file);
  // :root 本身就是級距的定義處，跳過。
  const root = /^:root \{[\s\S]*?^\}$/m.exec(src);
  const skip: [number, number] = root ? [root.index, root.index + root[0].length] : [-1, -1];

  const out: string[] = [];
  // 不綁行首：宣告寫成一行（`.x { padding: 1rem; }`）一樣要掃得到。
  for (const m of src.matchAll(new RegExp(String.raw`([a-z-]+):\s*([^;{}]+?)${DECL_END}`, 'g'))) {
    if (m.index !== undefined && m.index >= skip[0] && m.index < skip[1]) continue;
    const [, prop, value] = m;
    if (!SIZED_PROPS.has(prop!)) continue;
    if (value!.includes('var(') || value!.includes('calc(')) continue;
    if (value!.split(/\s+/).some(part => RAW.test(part))) out.push(`${file} ${prop}: ${value}`);
  }
  return out;
}

describe('版面級距', () => {
  /**
   * 這條守的是**底下那條 var() 解析測試**（以及裸 px 那條）的掃描名單沒有漂移。
   *
   * ⚠️ 2026-08-26 code review 抓到：原本這裡是 `onDisk.filter(f => !FILES.includes(f))`，
   * 而 `onDisk` 重跑的是產生 `CSS_FILES` 的**同一個運算式**，`CSS_FILES ⊆ FILES`——
   * 這條斷言恆真，永遠不可能紅，唯一活著的守門只剩底下 `>= 9` 這個魔術數字。改成跟
   * 一份**寫死**的九個檔名對照：少一個（誤刪／改名）、多一個沒人知道的檔、或有人把
   * `CSS_FILES` 自己改回寫死清單卻漏掉一個，三種壞法都會紅。
   */
  const EXPECTED_CSS = [
    'base.css', 'battle.css', 'board.css', 'canvas.css', 'chrome.css', 'components.css',
    'content.css', 'detail.css', 'dice.css', 'events.css', 'rewards.css', 'tokens.css',
  ].map(f => `${STYLE_DIR}/${f}`).sort();

  it('掃描名單剛好是十二個 .css，一個不多一個不少', () => {
    const onDisk = readdirSync(STYLE_DIR)
      .filter(f => f.endsWith('.css')).sort().map(f => `${STYLE_DIR}/${f}`);
    expect(onDisk, 'src/styles 底下的 .css 集合跟預期的十二個檔對不上').toEqual(EXPECTED_CSS);
    expect(FILES).toContain(TOKENS_FILE);
  });

  it('padding／margin／gap／border-radius／font-size 一律走 token，不留裸數值', () => {
    const found = FILES.flatMap(violations).sort();
    expect(found).toEqual([...ALLOWED].sort());
  });

  it('每個 var(--token) 都真的定義得出來，不會靜靜地退回 initial', () => {
    // 打錯的 var() 名稱不會報錯，只會讓那條宣告變成 invalid at computed-value time，
    // 元件安靜地掉回預設值。這裡把所有被引用的名字跟 :root 的定義對一次。
    // ⚠️ 只讀 tokens.css，不要把九個檔合併起來當來源。下面那條正則是 `^\s{2}(--…):`，
    // 只認縮排兩格、不綁 :root 區塊——合併之後任何元件規則裡縮排兩格的自訂屬性
    // 都會被誤認成「:root 有定義」，這條規則就廢了。
    const tokens = stripComments(readFileSync(TOKENS_FILE, 'utf8'));
    const defined = new Set([...tokens.matchAll(/^\s{2}(--[a-z0-9-]+):/gm)].map(m => m[1]!));

    // 不在 :root、由執行期寫入或由元件自己設的變數，各自的來源寫在旁邊。
    const runtime = new Set([
      '--nav-h', // src/lib/nav-height.ts 量導覽列高度後寫進 documentElement
      '--chips-h', // src/scripts/tree-canvas.ts 量手機版底部分支列高度
      '--sim-panel-h', // src/scripts/sim.ts 量 /sim 手機版抽屜的實際高度（footer 與兩顆浮動鍵靠它讓位）
      '--sim-panel-user-h', // 同上：使用者把 /sim 手機版抽屜拖到的高度，存在 localStorage
      '--sim-panel-w', // sim.astro 自己在 body 上設：桌機側欄寬度，#sim-panel 與工具列的 max-width 共用
      '--sim-search-w', '--sim-search-open-w', // sim.astro 的桌機工具列：搜尋框收合／展開寬度，展開時的負 margin 由這兩個算
      '--branch', // .dice-card[data-branch=…] 自己設，見 components.css 的分支色條
      // 進場動畫的序號，由 Astro 在建置時寫成每張卡片的 inline style（index.astro／
      // guide/index.astro／DiceCard.astro）。⚠️ base.css 引用它時**一定要帶預設值**
      // （`var(--i, 0)`）：漏掉 --i 的卡片會讓整條 animation-delay 變成 invalid，
      // 那張卡片的 both 填充跟著失效，畫面上是「有一張卡片沒有淡入」——沒有任何東西會報錯。
      '--i',
    ]);

    const missing = new Set<string>();
    for (const file of FILES) {
      for (const m of stripComments(readFileSync(file, 'utf8')).matchAll(/var\((--[a-z0-9-]+)/g)) {
        const name = m[1]!;
        if (!defined.has(name) && !runtime.has(name)) missing.add(`${file} ${name}`);
      }
    }
    expect([...missing].sort()).toEqual([]);
  });

  /**
   * 同一個級距裡不准有兩個 token 撞值。
   *
   * 起因：PR ④ 把 `--r-sm` 從 6px 收到 4px，而 `--r-xs` 本來就是 4px——兩個名字一個值。
   * 那不是排版問題是**漂移來源**：之後有人要調「小徽章的圓角」時，兩個名字看起來都對，
   * 改哪一個都會有一半的地方沒跟上，而且沒有任何東西會說話。這個 repo 已經為了同一件事
   * 收掉過 `--panel`（一個面兩個名字）、`render.ts` 的第二份金色、`board-export.ts` 的
   * 六條 fallback。
   *
   * 只掃「級距」——一串刻意排成階梯的 token。顏色不在名單裡：`--surface-0` 跟 `--bg`
   * 將來真的可能刻意同值（見 tokens.css 裡 --surface-0 的說明）。
   */
  it('級距內不准有兩個 token 撞值', () => {
    // ⚠️ 一定要先 stripComments：底下的正則只認「縮排兩格的 --name:」，而這個檔的註解
    // 經常引用 token 名與舊值（`--r-sm` 收小那段就是），縮排剛好兩格的那一行會被當成
    // 一筆定義，變成永遠修不好的假紅。同檔上面那條掃裸數值的測試早就這麼做了。
    // （2026-08-26 code review 抓到；同一個檔的另外兩處讀 tokens.css 也一併補上。）
    const tokens = stripComments(readFileSync(TOKENS_FILE, 'utf8'));
    const defined = [...tokens.matchAll(/^\s{2}(--[a-z0-9-]+):\s*([^;]+);/gm)]
      .map(m => ({ name: m[1]!, value: m[2]!.trim() }));

    // 2026-08-26 PR ⑥ 補上 --t-（節奏）與 --e-（曲線）：三條曲線撞值等於「兩個名字同一條
    // 貝茲」，而 --e-spring 與 --e-out 撞在一起時 spec §2 決策 4（spring 只給狀態切換）
    // 就靜靜失效了，畫面上看起來只是「全部都不回彈」。
    const LADDERS = ['--r-', '--fs-', '--space-', '--shadow-', '--t-', '--e-'];
    const dupes: string[] = [];
    for (const prefix of LADDERS) {
      const group = defined.filter(t => t.name.startsWith(prefix));
      // 正向控制：級距不存在（改名／打錯前綴）時這條會紅，而不是安靜地掃了 0 個 token。
      expect(group.length, `級距 ${prefix}* 一個 token 都沒掃到——前綴過期了`).toBeGreaterThan(2);
      const seen = new Map<string, string>();
      for (const { name, value } of group) {
        const prev = seen.get(value);
        if (prev) dupes.push(`${prefix}*: ${prev} 與 ${name} 同為 ${value}`);
        else seen.set(value, name);
      }
    }
    expect(dupes).toEqual([]);
  });
});

/**
 * import 順序守門測試（2026-08-26，final-fix 補的）。
 *
 * `Base.astro` 那五行 `import '../styles/*.css'` 的順序就是層疊順序，調換會靜默改變
 * 全站樣式——唯一的防線本來只有旁邊那句註解。頁面級 CSS（`detail`／`canvas`／`dice`／
 * `board`）同理，必須寫在該頁 `import Base` 之後，否則頁面級 `<link>` 會排到 Base 的
 * `<link>` 前面、同具體度的規則反而輸掉（實測案例：`board.astro` 的 css import 搬到
 * `import Base` 之前重建，`/board` 的 `<style>` offset 1976 < Base `<link>` offset 5783，
 * 零錯誤零警告——這正是這條測試要接住的失效模式）。
 */
describe('import 順序＝層疊順序', () => {
  const BASE_FILE = 'src/layouts/Base.astro';

  it('Base.astro 五個 CSS import 的順序固定', () => {
    const src = readFileSync(BASE_FILE, 'utf8');
    const names = [...src.matchAll(/^import '\.\.\/styles\/([a-z]+\.css)';$/gm)].map(m => m[1]!);
    expect(names).toEqual([
      'tokens.css', 'base.css', 'chrome.css', 'content.css', 'components.css',
    ]);
  });

  it('頁面級 CSS import 都排在該頁 `import Base` 之後', () => {
    const pages: { file: string; css: string[] }[] = [
      { file: 'src/pages/tree.astro', css: ['detail.css', 'canvas.css'] },
      { file: 'src/pages/sim.astro', css: ['canvas.css'] },
      { file: 'src/pages/dice.astro', css: ['dice.css'] },
      { file: 'src/pages/board.astro', css: ['board.css'] },
      { file: 'src/pages/rewards.astro', css: ['rewards.css'] },
    ];
    for (const { file, css } of pages) {
      // Windows checkout 可能是 CRLF；只用 split('\n') 會讓每行尾端留著 `\r`，下面的整行
      // 字面值比對全部找不到，跟 import 順序本身無關。
      const lines = readFileSync(file, 'utf8').split(/\r?\n/);
      const baseLine = lines.findIndex(l => /^import Base from /.test(l));
      expect(baseLine, `${file} 找不到 import Base`).toBeGreaterThanOrEqual(0);
      for (const name of css) {
        // 行首錨定，不是子字串比對：`.includes()` 連 `// import '../styles/board.css';`
        // 這種整行被註解掉的 import 都會判定「找到了」——複審實測過，把 board.astro 的
        // css import 整行注解掉，這條測試原本仍然 5/5 全綠。跟上面 Base.astro 那條用
        // 同一種手法：比對整行字面值，註解掉之後那一行就不再等於這個字串。
        const cssLine = lines.findIndex(l => l === `import '../styles/${name}';`);
        expect(cssLine, `${file} 找不到 import '../styles/${name}'`).toBeGreaterThanOrEqual(0);
        expect(cssLine, `${file} 的 ../styles/${name} import 排在 import Base 之前`)
          .toBeGreaterThan(baseLine);
      }
    }
  });
});

/**
 * `board-export.ts` 的色票 fallback 不准跟 `tokens.css` 漂移（2026-08-26，PR ③ 補的）。
 *
 * `/board` 的分享圖是 canvas 畫的，顏色走 `cssVar('--bg', '#…')`：**執行期讀得到 token 時
 * 用 token，讀不到才用第二個參數**。所以 fallback 寫錯不會讓任何東西壞掉——分享圖在瀏覽器
 * 裡永遠是對的，只有在 `getComputedStyle` 不存在的環境（單元測試、SSR、未來某個 worker）
 * 才會露出舊配色。這正是「改了 token 卻沒人發現另一份色票沒跟上」的標準形狀：PR ③ 換掉
 * 九個 token 值時，這六條就是靠這條測試被抓出來的。
 *
 * ⚠️ 反例驗證（2026-08-26 實跑）：把 board-export.ts 的 `--bg` fallback 改回 `#2f2942`，
 * 這條立刻紅並指出 `--bg fallback #2f2942 ≠ tokens.css 的 --bg`。
 */
describe('board-export 的色票 fallback', () => {
  it('八條 fallback 跟 tokens.css 的值一字不差', () => {
    const tokens = stripComments(readFileSync(TOKENS_FILE, 'utf8'));
    // 只認縮排兩格的自訂屬性宣告，跟上面那條 var() 解析測試同一套規則。
    const defined = new Map(
      [...tokens.matchAll(/^\s{2}(--[a-z0-9-]+):\s*([^;]+);/gm)].map(m => [m[1]!, m[2]!.trim()]),
    );

    const src = readFileSync('src/scripts/board-export.ts', 'utf8');
    const pairs = [...src.matchAll(/cssVar\('(--[a-z0-9-]+)',\s*'([^']+)'\)/g)]
      .map(m => ({ token: m[1]!, fallback: m[2]! }));

    // 先確認真的抓到了：正則寫壞會讓 pairs 變空陣列，然後底下的迴圈一次都不跑、測試全綠。
    // 數量寫死也守另一個方向：多一條 cssVar() 沒被納入時同樣會紅（2026-08-26 code review
    // 抓到原本的訊息只講「正則過期」，把「新增了呼叫點」那半邊的成因指錯了）。
    expect(pairs.length, 'board-export.ts 的 cssVar(…) 呼叫數不是 8——正則過期，或新增／刪除了呼叫點').toBe(8);

    for (const { token, fallback } of pairs) {
      expect(defined.has(token), `tokens.css 沒有定義 ${token}`).toBe(true);
      expect(fallback, `${token} fallback ${fallback} ≠ tokens.css 的 ${defined.get(token)}`)
        .toBe(defined.get(token));
    }
  });
});

/**
 * 自架字型的兩條靜態守門（2026-08-26 PR ⑤）。
 *
 * 這兩件事壞掉時**畫面照樣能看**——瀏覽器找不到字型檔或解析不出字型名，都只會安靜地退回
 * 系統字型，不報錯、不影響版面以外的任何行為。E2E 的 D15 從瀏覽器那一端驗同一件事；
 * 這裡是靜態這一端，跑得快、而且在 `npm test` 就會紅，不必等到 e2e。
 */
describe('自架字型（Manrope）', () => {
  const BASE_FILE = `${STYLE_DIR}/base.css`;

  it('@font-face 指到的檔案真的在 public/ 底下', () => {
    const src = stripComments(readFileSync(BASE_FILE, 'utf8'));
    const urls = [...src.matchAll(/@font-face\s*\{[^}]*url\('([^']+)'\)/g)].map(m => m[1]!);
    // 先確認正則沒過期：抓到 0 條的話底下的迴圈一次都不跑，測試會安靜全綠。
    expect(urls, 'base.css 掃不到任何 @font-face 的 url()——正則過期，或字型被移走了').toHaveLength(1);
    for (const url of urls) {
      // ⚠️ 這條攔的是「路徑寫成 /assets/fonts/…」：`public/assets/` 整個在 .gitignore
      // （build:data 的產出目錄），字型放進去本機看得到、CI 與 Cloudflare 上是 404。
      expect(url.startsWith('/'), `${url} 不是絕對路徑，換頁之後會解析到不同的位置`).toBe(true);
      expect(existsSync(`public${url}`), `@font-face 指到 ${url}，但 public${url} 不存在`).toBe(true);
    }
  });

  /**
   * 體積上限。spec 給的門檻是 30KB（Yuki 2026-08-26 拍板：超過就不載這個字型）。
   * 這條攔的是「有人照 README 重跑 subset，但漏了 --unicodes 或 wght 裁切」——上游的完整
   * 拉丁 subset 約 33KB，直接放進來會過門檻而沒有任何東西說話。
   */
  it('出貨的 woff2 不超過 30KB', () => {
    const bytes = statSync('public/fonts/manrope-latin-500-800.woff2').size;
    expect(bytes, `字型檔 ${(bytes / 1024).toFixed(1)}KB 超過 30KB 門檻——`
      + '八成是重跑 subset 時漏了 --unicodes 或 varLib.instancer 那一步').toBeLessThanOrEqual(30 * 1024);
  });

  it('--font-num 是「Manrope ＋ --font 的全部成員」，中文才不會掉到瀏覽器預設', () => {
    const tokens = stripComments(readFileSync(TOKENS_FILE, 'utf8'));
    const defined = new Map(
      [...tokens.matchAll(/^\s{2}(--[a-z0-9-]+):\s*([^;]+);/gm)].map(m => [m[1]!, m[2]!.trim()]),
    );
    const split = (v: string) => v.split(',').map(x => x.trim());
    const font = defined.get('--font');
    const fontNum = defined.get('--font-num');
    expect(font, 'tokens.css 沒有 --font').toBeDefined();
    expect(fontNum, 'tokens.css 沒有 --font-num').toBeDefined();

    const face = stripComments(readFileSync(BASE_FILE, 'utf8'))
      .match(/@font-face\s*\{[^}]*font-family:\s*([^;]+);/)?.[1]!.trim();
    expect(split(fontNum!)[0], `--font-num 的第一順位（${split(fontNum!)[0]}）跟 @font-face 宣告的`
      + `字型名（${face}）對不起來，整個字型等於沒掛`).toBe(face);

    // ⚠️ Manrope 只做了拉丁 subset，沒有中文字。掛著 --font-num 的位置全是中英混排，所以後面**必須**原封不動
    // 接上 --font 的全部成員；只寫 `'Manrope', sans-serif` 的話中文會掉到瀏覽器預設 sans-serif，
    // 跟同一句話裡其他中文長得不一樣。
    expect(split(fontNum!).slice(1), '--font-num 後面接的不是 --font 的完整清單，中文會掉到瀏覽器預設')
      .toEqual(split(font!));
  });
});

/**
 * 過場曲線一律走 token（2026-08-26 PR ⑥）。
 *
 * PR ⑥ 之前全站的 `transition` 都寫著裸的 `ease`（或整個省略，等於 `ease`）。`ease` 是
 * 兩端都慢的曲線，在 90–200ms 這種短過場上起步會頓一下；三條 token 曲線各有明確用途
 * （見 tokens.css 的 --e-out／--e-in-out／--e-spring）。這條擋的是下一次「就這一個地方
 * 隨手寫個 ease」——那不會壞掉、不會有任何測試說話，只是那一個元件跟全站不同調。
 */
describe('過場曲線', () => {
  it('每一條 transition 都指名 token 曲線，不留裸的 ease', () => {
    const bad: string[] = [];
    let seen = 0;
    for (const file of FILES) {
      const src = cssSource(file);
      // 跨行比對：這個 repo 的多屬性 transition 是一個屬性一行的。
      for (const m of src.matchAll(new RegExp(String.raw`transition:\s*([^;{}]+?)${DECL_END}`, 'g'))) {
        const value = m[1]!.replace(/\s+/g, ' ').trim();
        if (value === 'none') continue;
        seen++;
        // 一條 transition 可以列很多個屬性，逗號切開之後每一段都要自己指名曲線。
        for (const part of value.split(',').map(v => v.trim()).filter(Boolean)) {
          if (!/var\(--(e-[a-z-]+|slide-ease)\)/.test(part)) bad.push(`${file}  ${part}`);
        }
      }
    }
    // 正向控制：正則過期時 seen 會變 0，底下的斷言就永遠成立。
    expect(seen, '一條 transition 都沒掃到——正則過期了').toBeGreaterThan(8);
    expect(bad).toEqual([]);
  });
});

/**
 * 進場動畫的三個常數不准散開（2026-08-26 PR ⑥）。
 *
 * 「夾住 stagger 上限」這件事牽到三個地方：CSS 的 `min(var(--i), var(--p-stagger-max))`、
 * Base.astro 移除 `data-enter` 的 setTimeout、以及 tokens.css 的定義。任何一邊自己寫死
 * 數字，畫面都還是好的——只有「最後幾張卡片還沒浮出來就被關掉動畫」這種很難察覺的症狀。
 */
describe('進場動畫的常數', () => {
  const BASE_CSS = `${STYLE_DIR}/base.css`;
  const LAYOUT = 'src/layouts/Base.astro';

  it('stagger 上限只有 tokens.css 一份，CSS 與 Base.astro 都是讀它', () => {
    const tokens = stripComments(readFileSync(TOKENS_FILE, 'utf8'));
    expect(tokens, 'tokens.css 沒有定義 --p-stagger-max').toMatch(/^\s{2}--p-stagger-max:/m);

    const base = stripComments(readFileSync(BASE_CSS, 'utf8'));
    // ⚠️ 不是找「有沒有提到 --p-stagger-max」，是找「延遲有沒有夾」——只寫
    // `calc(var(--i) * var(--p-stagger))` 一樣會過前一條斷言，但 /dice 最後一張要等 3.64 秒。
    expect(base, 'base.css 的 animation-delay 沒有夾上限，/dice 第 41 張要等 3.64 秒')
      .toMatch(/animation-delay:\s*calc\(\s*min\(\s*var\(--i[^)]*\),\s*var\(--p-stagger-max\)\s*\)/);

    // ⚠️ 只比對變數名，不要把讀取函式的名字寫死成 `cssNum(`——2026-08-26 把它換成
    // src/lib/css-ms.ts 的 cssMs/cssNumber 時這條就紅了，而它其實沒有壞。
    // 真正要守的是「這兩個值是從 CSS 讀的、不是在 JS 裡寫死數字」，所以比對的形狀是
    // 「某個函式呼叫帶著這個變數名」。
    const layout = readFileSync(LAYOUT, 'utf8');
    for (const name of ['--p-stagger-max', '--t-slow', '--p-stagger']) {
      expect(layout, `Base.astro 移除 data-enter 的時間沒有從 CSS 讀 ${name}`)
        .toMatch(new RegExp(`\\w+\\(\\s*'${name}'`));
    }
    // ⚠️ 時間類的那兩個一定要走 cssMs()：壓縮後的 CSS 是 `.44s` 不是 `440ms`，裸的
    // parseFloat 會讀成 0.44（見 src/lib/css-ms.ts 與 E2E 的 D17c）。
    for (const name of ['--t-slow', '--p-stagger']) {
      expect(layout, `Base.astro 讀 ${name} 沒有走 cssMs()`).toContain(`cssMs('${name}'`);
    }
  });

  it('base.css 引用 --i 一定要帶預設值', () => {
    // --i 是 inline style 給的，不在 :root。少了預設值時，沒拿到 --i 的元素會讓整條
    // animation-delay 變成 invalid at computed-value time，`both` 的填充跟著失效——
    // 畫面上是「有一張卡片沒有淡入」，不報錯、沒有任何測試會說話。
    const base = stripComments(readFileSync(BASE_CSS, 'utf8'));
    const refs = [...base.matchAll(/var\(--i([^)]*)\)/g)].map(m => m[1]!.trim());
    expect(refs.length, 'base.css 沒有引用 --i——進場 stagger 不見了').toBeGreaterThan(0);
    for (const r of refs) {
      expect(r, `base.css 有一處 var(--i) 沒帶預設值（寫成 var(--i, 0)）`).toMatch(/^,\s*\d+$/);
    }
  });

  it('模板不自己夾 index——夾的動作只在 CSS', () => {
    // 三個模板寫 --i 的地方各一個。夾在模板裡的話上限就有兩份，而且改 token 不會跟著動。
    for (const file of ['src/pages/index.astro', 'src/pages/guide/index.astro',
                        'src/components/DiceCard.astro']) {
      const src = readFileSync(file, 'utf8');
      expect(src, `${file} 沒有寫 --i，進場 stagger 會整頁同時浮出`).toContain('--i:');
      expect(src, `${file} 在模板裡夾了上限——那件事只准在 base.css 的 min() 做`)
        .not.toMatch(/Math\.min\([^)]*\)/);
    }
  });
});

/**
 * 石墨色階的對比下限。面與字的值是看著樣本挑的，之後微調很容易在不知不覺間把階梯擠平、
 * 或把次要文字壓到讀不清楚：`--muted` 疊在 `--surface-3`（hover／選中的面）上只比 4.5 高一點。
 * 這裡守三件事：面由暗到亮的順序、主文字對四個面、次要文字對四個面。
 * `--surface-0` 是凹進去的面，允許跟 `--bg` 同值，所以第一階用 ≤。
 */
describe('石墨色階的對比', () => {
  const tokens = stripComments(readFileSync(TOKENS_FILE, 'utf8'));
  const defined = new Map(
    [...tokens.matchAll(/^\s{2}(--[a-z0-9-]+):\s*([^;]+);/gm)].map(m => [m[1]!, m[2]!.trim()]),
  );
  /** WCAG 2 相對亮度；只吃 #rrggbb。 */
  const luminance = (token: string): number => {
    const hex = defined.get(token);
    expect(hex, `${token} 不是 #rrggbb（拿到 ${hex}）`).toMatch(/^#[0-9a-f]{6}$/i);
    const [r, g, b] = [1, 3, 5].map(i => parseInt(hex!.slice(i, i + 2), 16) / 255)
      .map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
  };
  const contrast = (a: string, b: string): number => {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (hi! + 0.05) / (lo! + 0.05);
  };
  const FACES = ['--bg', '--surface-1', '--surface-2', '--surface-3'];

  it('面由暗到亮：--surface-0 ≤ --bg < --surface-1 < --surface-2 < --surface-3', () => {
    expect(luminance('--surface-0'), '--surface-0 比 --bg 亮，凹進去的面變成凸出來的')
      .toBeLessThanOrEqual(luminance('--bg'));
    for (let i = 1; i < FACES.length; i++) {
      expect(luminance(FACES[i]!), `${FACES[i]} 沒有比 ${FACES[i - 1]} 亮`)
        .toBeGreaterThan(luminance(FACES[i - 1]!));
    }
  });

  it('--fg 對四個面都 ≥ 7', () => {
    for (const face of FACES) {
      expect(contrast('--fg', face), `--fg 疊在 ${face} 上`).toBeGreaterThanOrEqual(7);
    }
  });

  it('--muted 對四個面都 ≥ 4.5', () => {
    for (const face of FACES) {
      expect(contrast('--muted', face), `--muted 疊在 ${face} 上`).toBeGreaterThanOrEqual(4.5);
    }
  });

  // 骰盤格是擺在底板上的一格格槽：格子的底色對底板低於 1.1 時，整個盤看起來是一塊平板，
  // 空格在哪裡要靠裡面的骰子才看得出來。量的是 board.css 實際用到的 token，不是寫死兩個名字，
  // 所以底板或格子換 token 時這條會跟著量新的那一對。
  it('/board 骰盤格的每個底色對底板 ≥ 1.1', () => {
    const css = cssSource(`${STYLE_DIR}/board.css`);
    const plate = /#board-grid, #partner-grid \{[^}]*?background:\s*var\((--[a-z0-9-]+)\)/.exec(css)?.[1];
    const cell = /\.board-cell \{([^}]*)\}/.exec(css)?.[1] ?? '';
    const faces = new Set([...cell.matchAll(/background:[^;]*;/g)]
      .flatMap(d => [...d[0].matchAll(/var\((--[a-z0-9-]+)\)/g)].map(m => m[1]!)));
    expect(plate, '在 board.css 找不到 #board-grid 的底色 token').toBeDefined();
    expect(faces.size, '在 board.css 找不到 .board-cell 的底色 token').toBeGreaterThan(0);
    for (const face of faces) {
      expect(contrast(face, plate!), `${face}（骰盤格）疊在 ${plate}（底板）上`).toBeGreaterThanOrEqual(1.1);
    }
  });
});
